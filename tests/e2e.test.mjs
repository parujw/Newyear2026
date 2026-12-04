// End-to-end API test against a running server with a fresh database.
//   E2E_BASE_URL=http://localhost:3100 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=demo-pgoat node --test tests/e2e.test.mjs
// Skipped when E2E_BASE_URL is not set. It changes data: never point it at the real event.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.E2E_BASE_URL;
const EMU = process.env.FIRESTORE_EMULATOR_HOST;
const PROJECT = process.env.GCLOUD_PROJECT || "demo-pgoat";

// The admin link key lives in Firestore meta/secret; read it straight from the emulator.
async function adminKey() {
  const r = await fetch(`http://${EMU}/v1/projects/${PROJECT}/databases/(default)/documents/meta/secret`, { headers: { Authorization: "Bearer owner" } });
  const d = await r.json();
  return d.fields.admin_key.stringValue;
}

function client() {
  let cookie = "";
  return async function call(path, { json, method, raw } = {}) {
    const res = await fetch(BASE + path, {
      method: method ?? (json !== undefined ? "POST" : "GET"),
      headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
      body: json !== undefined ? JSON.stringify(json) : undefined,
      redirect: "manual",
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const kv = c.split(";")[0];
      const name = kv.split("=")[0];
      cookie = [...cookie.split("; ").filter(x => x && !x.startsWith(name + "=")), kv].join("; ");
    }
    if (raw) return res;
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
}

test("full flow: invite → rsvp → opt in → live draw", { skip: !BASE || !EMU }, async () => {
  const admin = client();
  assert.equal((await admin("/api/admin/state")).status, 401);
  await client()("/api/public"); // first request creates the keys
  const bad = await admin("/a/wrong-key-1234567890", { raw: true });
  assert.ok((bad.headers.get("location") || "").includes("e=link"));
  assert.equal((await admin("/api/admin/state")).status, 401);
  assert.equal((await admin("/api/admin/login", { json: { password: "x" } })).status, 403);
  const ok = await admin("/a/" + (await adminKey()), { raw: true });
  assert.ok([302, 303, 307].includes(ok.status));
  let st = (await admin("/api/admin/state")).data;
  assert.equal(st.members.length, 18);
  assert.equal(st.phase, "open");

  const pub = (await client()("/api/public")).data;
  assert.equal(pub.members.length, 18);
  for (const m of pub.members) assert.ok(!("pin" in m) && !("token" in m), "public list leaks secrets");

  // an unknown name is refused; picking a real name signs in (no PIN)
  assert.equal((await client()("/api/auth/login", { json: { memberId: "nobody" } })).status, 404);

  // sign everyone in: 12 join the draw, 3 opt out, 2 stay silent (silent people are still in the draw)
  const people = [];
  for (const [i, m] of st.members.entries()) {
    const c = client();
    // signing in by name needs the unlock words (typed, one per blank); the personal link skips it
    let r;
    if (i % 2) {
      const q = (await client()("/api/auth/quiz?memberId=" + m.id)).data;
      assert.ok(q.quiz && q.quiz.parts.length === m.unlockAnswers.length + 1 && !JSON.stringify(q).includes("answers"));
      assert.equal((await c("/api/auth/login", { json: { memberId: m.id } })).status, 400);
      assert.equal((await c("/api/auth/login", { json: { memberId: m.id, unlock: m.unlockAnswers.map(() => "ผิดแน่ๆ") } })).status, 400);
      assert.equal((await c("/api/me")).status, 401);
      r = await c("/api/auth/login", { json: { memberId: m.id, unlock: m.unlockAnswers.map(a => " " + a + " ") } });
    } else {
      r = await c("/i/" + m.token, { raw: true }).then(x => ({ status: x.status }));
    }
    assert.ok([200, 302, 303, 307].includes(r.status), "login " + m.nickname + " " + r.status);
    const me = await c("/api/me");
    assert.equal(me.status, 200);
    assert.equal(me.data.member.id, m.id);
    if (i < 15) {
      const t1 = (await c("/api/me/action", { json: { type: "team" } })).data.member.team;
      assert.ok([1, 2, 3, 4].includes(t1));
      assert.equal((await c("/api/me/action", { json: { type: "team" } })).data.member.team, t1, "team is drawn once");
      assert.equal((await c("/api/me/action", { json: { type: "travel", value: "bus" } })).status, 400);
      assert.equal((await c("/api/me/action", { json: { type: "travel", value: ["own", "van_ptt", "van_arun"][i % 3] } })).data.member.travel, ["own", "van_ptt", "van_arun"][i % 3]);
      if (i < 12) {
        assert.equal((await c("/api/me/action", { json: { type: "draw", value: "in" } })).status, 400); // wish first
        assert.equal((await c("/api/me/action", { json: { type: "wish", value: "a b c d" } })).status, 400); // max 3 words
        assert.equal((await c("/api/me/action", { json: { type: "wish", value: "ของ แต่ง บ้าน" } })).data.member.wish, "ของ แต่ง บ้าน");
      }
      assert.equal((await c("/api/me/action", { json: { type: "rsvp", value: i === 3 ? "no" : "yes" } })).status, 200);
      assert.equal((await c("/api/me/action", { json: { type: "draw", value: i < 12 ? "in" : "out" } })).status, 200);
    }
    people.push({ m, c, inPool: !(i >= 12 && i < 15) });
  }
  // teams stay balanced (sizes differ by at most one)
  {
    const ms = (await admin("/api/admin/state")).data.members;
    const sizes = [1, 2, 3, 4].map(n => ms.filter(x => x.team === n).length);
    assert.equal(sizes.reduce((a, b) => a + b, 0), 15);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, "teams " + sizes);
  }
  // five wrong unlock tries lock the name; the team can unlock it in /admin
  {
    const m = st.members[17], c = client();
    const codes = [];
    for (let k = 0; k < 5; k++) codes.push((await c("/api/auth/login", { json: { memberId: m.id, unlock: m.unlockAnswers.map(() => "x" + k) } })).status);
    assert.deepEqual(codes, [400, 400, 400, 400, 429]);
    assert.equal((await c("/api/auth/login", { json: { memberId: m.id, unlock: m.unlockAnswers } })).status, 429);
    assert.ok((await admin("/api/admin/state")).data.members.find(x => x.id === m.id).locked);
    assert.equal((await admin("/api/admin/members/" + m.id, { method: "PATCH", json: { unlock: true } })).status, 200);
    assert.equal((await c("/api/auth/login", { json: { memberId: m.id, unlock: m.unlockAnswers } })).status, 200);
  }
  const pool = people.filter(p => p.inPool);
  assert.equal(pool.length, 15);

  // organizers can pause the live draw
  assert.equal((await admin("/api/admin/draw", { json: { action: "close" } })).status, 200);
  assert.equal((await people[0].c("/api/me/reveal", { json: {} })).status, 409);
  assert.equal((await admin("/api/admin/draw", { json: { action: "open" } })).status, 200);

  // opted-out members can't draw
  assert.equal((await people[12].c("/api/me/reveal", { json: {} })).status, 403);

  // everyone in the pool draws right away; half of them at the same moment
  const received = new Map();
  const draw = async p => {
    const r = await p.c("/api/me/reveal", { json: {} });
    assert.equal(r.status, 200, p.m.nickname + " " + JSON.stringify(r.data));
    assert.equal(r.data.first, true);
    assert.notEqual(r.data.receiver.id, p.m.id, "drew self");
    assert.ok(!JSON.stringify(r.data).includes('"giver'), "reveal leaks others");
    return [p, r.data.receiver.id];
  };
  const results = [...await Promise.all(pool.slice(0, 7).map(draw))];
  for (const p of pool.slice(7)) results.push(await draw(p));
  for (const [p, rid] of results) {
    assert.ok(!received.has(rid), "duplicate receiver");
    received.set(rid, p.m.id);
    const again = await p.c("/api/me/reveal", { json: {} });
    assert.equal(again.data.receiver.id, rid, "result changed on refresh");
    assert.equal(again.data.first, false);
  }
  assert.equal(received.size, 15);
  assert.deepEqual([...received.keys()].sort(), pool.map(p => p.m.id).sort(), "every participant receives exactly once");

  // after drawing (or being drawn) you can't leave
  assert.equal((await pool[0].c("/api/me/action", { json: { type: "draw", value: "out" } })).status, 409);

  st = (await admin("/api/admin/state")).data;
  assert.equal(st.check.ok, true);
  assert.equal(st.check.drawn, 15);
  assert.equal(st.check.left, 0);
  assert.ok(!JSON.stringify(st).includes("receiver_id"), "admin state leaks who-got-whom");

  // reset needs the word RESET and a reason
  assert.equal((await admin("/api/admin/draw", { json: { action: "reset", confirm: "reset", reason: "x" } })).status, 400);
  assert.equal((await admin("/api/admin/draw", { json: { action: "reset", confirm: "RESET" } })).status, 400);
  assert.equal((await admin("/api/admin/draw", { json: { action: "reset", confirm: "RESET", reason: "ทดสอบระบบ" } })).status, 200);
  st = (await admin("/api/admin/state")).data;
  assert.equal(st.phase, "closed");
  assert.equal(st.check.drawn, 0);
  assert.ok(st.audit.some(a => a.action === "draw_reset" && a.detail.reason === "ทดสอบระบบ"));

  // CSV export, budget, event edit
  const csv = await admin("/api/admin/export", { raw: true });
  assert.equal(csv.status, 200);
  assert.ok((await csv.text()).includes("ชื่อเล่น"));
  const b = await admin("/api/admin/budget", { json: { kind: "expense", label: "มัดจำสถานที่", amount: 5000, category: "สถานที่และอาหาร" } });
  assert.equal(b.status, 200);
  const ev = await admin("/api/admin/event", { method: "PUT", json: { venue: "ห้องประชุมใหญ่" } });
  assert.equal(ev.status, 200);
  assert.equal((await people[1].c("/api/me")).data.event.venue, "ห้องประชุมใหญ่");
  // members can't call admin APIs
  assert.equal((await people[1].c("/api/admin/state")).status, 401);
});
