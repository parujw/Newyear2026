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
  return async function call(path, { json, form, method, raw, headers = {} } = {}) {
    const res = await fetch(BASE + path, {
      method: method ?? (json !== undefined || form ? "POST" : "GET"),
      headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : form,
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
  // team back office: swap, move, shuffle (balanced), reset needs RESET + reason, fill
  {
    const T = (x) => admin("/api/admin/teams", { json: x });
    const ms = () => admin("/api/admin/state").then(r => r.data.members);
    let all = await ms();
    const [p1, p2] = [all.find(x => x.team === 1), all.find(x => x.team === 2)];
    assert.equal((await T({ action: "swap", a: p1.id, b: p2.id })).status, 200);
    all = await ms();
    assert.equal(all.find(x => x.id === p1.id).team, 2); assert.equal(all.find(x => x.id === p2.id).team, 1);
    assert.equal((await T({ action: "swap", a: p1.id, b: p1.id })).status, 400);
    assert.equal((await T({ action: "move", id: p1.id, team: 9 })).status, 400);
    assert.equal((await T({ action: "move", id: p1.id, team: 1 })).status, 200);
    assert.equal((await T({ action: "shuffle", confirm: "RESET" })).status, 400);
    assert.equal((await T({ action: "shuffle", confirm: "RESET", reason: "ทดสอบ" })).status, 200);
    all = await ms();
    const sz = [1, 2, 3, 4].map(n => all.filter(x => x.team === n).length);
    assert.equal(sz.reduce((x, y) => x + y, 0), 15); assert.ok(Math.max(...sz) - Math.min(...sz) <= 1, "shuffle " + sz);
    assert.equal((await T({ action: "reset", confirm: "reset", reason: "x" })).status, 400);
    assert.equal((await T({ action: "reset", confirm: "RESET", reason: "ทดสอบ" })).status, 200);
    assert.ok((await ms()).every(x => !x.team));
    assert.equal((await T({ action: "fill" })).status, 200);
    all = await ms();
    assert.ok(all.filter(x => x.rsvp !== "no").every(x => x.team) && all.filter(x => x.rsvp === "no").every(x => !x.team));
    assert.ok((await admin("/api/admin/state")).data.audit.some(x => x.action === "team_reset" && x.detail.reason === "ทดสอบ"));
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

  // someone withdraws after everyone drew (e.g. พี่ทวน): admin sees only that someone had them, never who
  {
    const t = pool[3], sub = people[12];
    const g = received.get(t.m.id);
    const tPick = results.find(([p]) => p === t)[1];
    const giver = pool.find(p => p.m.id === g);
    const bystander = results.find(([p, rid]) => p !== t && p !== giver && rid !== t.m.id);
    const sres = await admin("/api/admin/draw", { json: { action: "status", id: t.m.id } });
    assert.deepEqual(sres.data.status, { inDraw: true, drew: true, taken: true });
    assert.ok(!JSON.stringify(sres.data).includes(g), "status leaks the giver");
    assert.equal((await admin("/api/admin/draw", { json: { action: "withdraw", id: t.m.id, swapIn: sub.m.id } })).status, 400, "needs a reason");
    assert.equal((await admin("/api/admin/draw", { json: { action: "withdraw", id: t.m.id, swapIn: pool[5].m.id, reason: "x" } })).status, 409, "swap-in must be outside the draw");
    assert.equal((await people[1].c("/api/admin/draw", { json: { action: "withdraw", id: t.m.id, reason: "x" } })).status, 401);
    const w = await admin("/api/admin/draw", { json: { action: "withdraw", id: t.m.id, swapIn: sub.m.id, reason: "ทวนไม่ร่วมจับฉลาก" } });
    assert.equal(w.status, 200, JSON.stringify(w.data));
    assert.equal(w.data.withdrawn.someoneHadThem, true);
    assert.ok(!JSON.stringify(w.data).includes(g), "withdraw leaks the giver");
    assert.equal((await giver.c("/api/me/reveal", { json: {} })).data.receiver.id, sub.m.id, "giver now has the swap-in");
    assert.equal((await giver.c("/api/me")).data.receiverChanged, true);
    const sr = (await sub.c("/api/me/reveal", { json: {} })).data;
    assert.equal(sr.receiver.id, tPick, "swap-in inherits the pick");
    assert.equal((await bystander[0].c("/api/me/reveal", { json: {} })).data.receiver.id, bystander[1], "others keep their result");
    assert.equal((await bystander[0].c("/api/me")).data.receiverChanged, false);
    assert.equal((await t.c("/api/me")).data.drawn, false);
    st = (await admin("/api/admin/state")).data;
    assert.equal(st.check.ok, true); assert.equal(st.check.drawn, 15); assert.equal(st.check.pool, 15);
    // and plain withdraw: whoever had them gets a new random person
    const w2 = await admin("/api/admin/draw", { json: { action: "withdraw", id: sub.m.id, reason: "ทดสอบถอนเฉย ๆ" } });
    assert.equal(w2.status, 200, JSON.stringify(w2.data));
    const nr = (await giver.c("/api/me/reveal", { json: {} })).data.receiver.id;
    assert.notEqual(nr, sub.m.id); assert.notEqual(nr, giver.m.id);
    st = (await admin("/api/admin/state")).data;
    assert.equal(st.check.ok, true); assert.equal(st.check.drawn, 14); assert.equal(st.check.pool, 14); assert.equal(st.check.left, 0);
    const logs = st.audit.filter(a => a.action === "draw_withdraw");
    assert.equal(logs.length, 2);
    assert.ok(!JSON.stringify(logs).includes(g), "audit leaks the giver");
    // organizers can tidy a wish ("เพื่อ สุข ภาพ" → "เพื่อสุขภาพ"), same 3-word rule
    assert.equal((await admin("/api/admin/members/" + pool[0].m.id, { method: "PATCH", json: { wish: "เพื่อสุขภาพ" } })).status, 200);
    assert.equal((await pool[0].c("/api/me")).data.member.wish, "เพื่อสุขภาพ");
    assert.equal((await admin("/api/admin/members/" + pool[0].m.id, { method: "PATCH", json: { wish: "ก ข ค ง" } })).status, 400);
    assert.equal((await people[2].c("/api/admin/members/" + pool[0].m.id, { method: "PATCH", json: { wish: "x" } })).status, 401);
    st = (await admin("/api/admin/state")).data;
  }

  // reset needs the word RESET and a reason
  assert.equal((await admin("/api/admin/draw", { json: { action: "reset", confirm: "reset", reason: "x" } })).status, 400);
  assert.equal((await admin("/api/admin/draw", { json: { action: "reset", confirm: "RESET" } })).status, 400);
  assert.equal((await admin("/api/admin/draw", { json: { action: "reset", confirm: "RESET", reason: "ทดสอบระบบ" } })).status, 200);
  st = (await admin("/api/admin/state")).data;
  assert.equal(st.phase, "closed");
  assert.equal(st.check.drawn, 0);
  assert.ok(st.audit.some(a => a.action === "draw_reset" && a.detail.reason === "ทดสอบระบบ"));

  // member reset: one member, then everyone (RESET + reason), answers cleared, audited
  {
    const R = (x) => admin("/api/admin/members/reset", { json: x });
    const one = people[0];
    assert.equal((await R({ who: one.m.id, confirm: "RESET" })).status, 400);
    assert.equal((await R({ who: one.m.id, confirm: "RESET", reason: "ทดสอบคนเดียว" })).status, 200);
    const me1 = (await one.c("/api/me")).data.member;
    assert.ok(!me1.rsvp && !me1.travel && !me1.team && !me1.wish && !me1.inviteOpened);
    assert.ok((await people[1].c("/api/me")).data.member.rsvp, "others untouched");
    assert.equal((await R({ who: "all", confirm: "RESET", reason: "ทดสอบทุกคน" })).status, 200);
    const st2 = (await admin("/api/admin/state")).data;
    assert.ok(st2.members.every(m => !m.rsvp && !m.travel && !m.team && !m.wish));
    assert.ok(st2.audit.some(a => a.action === "members_reset" && a.detail.who === "all"));
  }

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

  // Wrapped 2026: organizers only until it is opened to members; hidden slides never reach members
  assert.equal((await client()("/api/wrapped")).status, 401);
  assert.equal((await people[1].c("/api/wrapped")).status, 403);
  assert.equal((await people[1].c("/api/admin/wrapped", { method: "PUT", json: { slides: [], open: true } })).status, 401);
  const w0 = (await admin("/api/wrapped")).data;
  assert.ok(w0.admin && w0.slides.length >= 8 && w0.members.length === 18);
  const tle = w0.members.find(m => m.nickname === "เติ้ล");
  assert.ok(w0.slides.some(s => s.id.startsWith("ln") && s.memberIds.includes(tle.id)), "starter deck includes the LINE slides");
  const slides = w0.slides.map((s, k) => ({ ...s, hidden: k === 1, memberIds: s.template === "award" ? [w0.members[0].id, "nobody"] : s.memberIds, image: s.template === "photo" ? "https://evil.example/x.jpg" : s.image }));
  const saved = await admin("/api/admin/wrapped", { method: "PUT", json: { slides, open: true } });
  assert.equal(saved.status, 200);
  const award = saved.data.slides.find(s => s.template === "award");
  assert.deepEqual(award.memberIds, [w0.members[0].id], "unknown members are dropped");
  assert.equal(saved.data.slides.find(s => s.template === "photo").image, null, "outside images are dropped");
  const seen = await people[1].c("/api/wrapped");
  assert.equal(seen.status, 200);
  assert.equal(seen.data.slides.length, slides.length - 1);
  assert.ok(!seen.data.slides.some(s => s.hidden));
  assert.equal((await admin("/api/admin/wrapped", { method: "PUT", json: { slides: Array(61).fill(slides[0]), open: false } })).status, 400);
  const snd = await admin("/api/admin/wrapped", { method: "PUT", json: { slides, open: true, sounds: { ring: "https://evil.example/a.mp3", ping: null, on: false } } });
  assert.deepEqual(snd.data.sounds, { ring: null, ping: null, bgm: null, on: false, music: true, vol: 35 }, "outside sound files are dropped");

  // ประชุมฝ่าย: same privacy as Wrapped; default deck = cover → วาระ 1 (ผจ.) → วาระ 2 Wrap up → วาระ 3 Special Activities → 5 dividers → (hidden teams) → close
  assert.equal((await client()("/api/meeting")).status, 401);
  assert.equal((await people[1].c("/api/meeting")).status, 403);
  assert.equal((await people[1].c("/api/admin/meeting", { method: "PUT", json: { slides: [], open: true } })).status, 401);
  const m0 = (await admin("/api/meeting")).data;
  assert.deepEqual(m0.slides.map(s => s.template), ["cover", "notice", "section", "notice", ...Array(6).fill("section"), "team", "team", "team", "team", "outro"]);
  assert.equal(m0.slides[0].memberIds.length, 0, "cover: just the title and venue");
  assert.match(m0.slides[0].title, /ประชุมฝ่าย/);
  assert.equal(m0.slides[1].statLabel, "โดย ผจ. บขย.");
  assert.ok(m0.slides[2].items.some(i => i.sub === "/presentation"), "วาระ 2 links to Wrapped");
  assert.equal(m0.slides[3].title, "Special Activities");
  assert.deepEqual(m0.slides.slice(4, 10).map(s => s.title), ["ChudThai Award at Wat Arun", "ภารกิจตามหาแพะ", "มอบรางวัลพิเศษ", "พักเบรกกันก่อน", "Gift Exchange", "Lucky Draw"]);
  assert.equal(m0.slides[7].caption, "ทานข้าวร่วมกัน", "a break after 3.3");
  assert.ok(m0.slides[9].items.some(i => i.sub === "/luckydraw"));
  const teams = m0.slides.filter(s => s.template === "team");
  assert.ok(teams.every(s => s.hidden), "team slides kept but hidden");
  assert.deepEqual(teams.map(s => s.title), ["ทีม DX", "ทีม Carbon Credit", "ทีม Advocacy", "ทีม LO/KM"]);
  const nick = id => m0.members.find(m => m.id === id)?.nickname;
  assert.deepEqual(m0.slides[1].memberIds.map(nick), ["เก๋"]);
  assert.deepEqual(teams[3].memberIds.map(nick), ["เติ้ล", "วัลย์", "ปั้น", "พัตเตอร์"]);
  assert.equal(m0.sounds.music, false, "no party music in the meeting by default");
  const ti = m0.slides.indexOf(teams[0]);
  const mslides = m0.slides.map((s, k) => (k === ti ? { ...s, items: [{ title: "Dashboard ใหม่", sub: "ใช้งานจริงแล้ว", image: null }], items2: [{ title: "ขยายผลปี 2027", sub: "", image: null }] } : k === 3 ? { ...s, hidden: true } : s));
  const msaved = await admin("/api/admin/meeting", { method: "PUT", json: { slides: mslides, open: true } });
  assert.equal(msaved.status, 200);
  assert.equal(msaved.data.slides[ti].items2[0].title, "ขยายผลปี 2027");
  const mseen = (await people[1].c("/api/meeting")).data;
  assert.equal(mseen.slides.length, mslides.filter(s => !s.hidden).length);
  assert.ok((await admin("/api/admin/state")).data.audit.some(a => a.action === "meeting_save"));
  // /photo: members and organizers only; only our own uploaded files are kept
  assert.equal((await client()("/api/photos")).status, 401);
  assert.equal((await people[1].c("/api/photos")).status, 200);
  assert.equal((await people[1].c("/api/admin/photos", { method: "PUT", json: {} })).status, 401);
  const ph = await admin("/api/admin/photos", { method: "PUT", json: { montages: [{ url: "https://evil.example/a.mp4", title: "x" }], items: [] } });
  assert.equal(ph.status, 200);
  assert.equal(ph.data.montages.length, 0);
  // สคริปพิธีกร: organizers only
  assert.equal((await people[1].c("/api/admin/mcscript")).status, 401);
  // goat mission proof is admin only (it says who the goat is)
  assert.equal((await people[1].c("/api/admin/goatproof")).status, 401);
  assert.equal((await people[1].c("/api/admin/goatproof", { method: "PUT", json: { items: [] } })).status, 401);
  assert.deepEqual((await admin("/api/admin/goatproof", { method: "PUT", json: { items: [{ member: people[1].id ?? "x", url: "https://evil.example/a.jpg" }] } })).data.items, []);
  const mc0 = (await admin("/api/admin/mcscript")).data;
  assert.match(mc0.text, /วาระที่ 3/);
  assert.ok(!/ไต้ฝุ่น|เติ้ล/.test(mc0.text), "no goat names in the MC script");
  const mc1 = await admin("/api/admin/mcscript", { method: "PUT", json: { text: mc0.text + "\nช: ทดสอบ" } });
  assert.equal(mc1.status, 200);
  assert.match((await admin("/api/admin/mcscript")).data.text, /ช: ทดสอบ$/);

  // Wrapped additions: Spark 2027 meetings, room-booking champion, stickers in place of the old Top Word, new Top songs
  const deckIds = w0.slides.map(s => s.id);
  for (const id of ["sp01", "sp02", "sp03", "sp04"]) assert.ok(deckIds.includes(id), "deck has " + id);
  assert.deepEqual(deckIds.slice(1, 4), ["sp01", "sp02", "sp03"], "Spark + ฟ้า right after the opening slide");
  assert.ok(deckIds.findIndex(id => id.startsWith("ln")) > deckIds.indexOf("w07") && w0.slides[w0.slides.length - 1].template === "outro", "LINE slides at the end, before the close");
  for (const id of ["ln01", "ln14", "w03", "w07"]) assert.ok(w0.slides.find(s => s.id === id).hidden, id + " hidden");
  assert.ok(w0.slides.find(s => s.id === "w04").hidden && deckIds.indexOf("sp04") === deckIds.indexOf("w04") + 1, "stickers replace the old Top Word slide");
  assert.equal(w0.slides.find(s => s.id === "sp01").stat, "129");
  assert.equal(w0.slides.find(s => s.id === "sp02").items.length, 9);
  assert.deepEqual(w0.slides.find(s => s.id === "sp03").memberIds, [w0.members.find(m => m.nickname === "ฟ้า").id]);
  assert.deepEqual(w0.slides.find(s => s.id === "w05").items.map(x => x.title), ["Alarm 1 (6:00 AM)", "Alarm 2 (6:03 AM)", "Microsoft Teams", "PTT Plc. Head Office", "LINE โทรเข้า"]);

  // uploads: big sounds are split into parts and served whole or by range; GIFs keep their type
  const up = (who, bytes, type, name) => { const f = new FormData(); f.append("file", new Blob([bytes], { type }), name); return who("/api/admin/upload", { form: f }); };
  const big = new Uint8Array(2_100_000).map((_, k) => (k * 7 + (k >> 9)) & 255);
  assert.equal((await up(people[1].c, big, "audio/mpeg", "a.mp3")).status, 401);
  assert.equal((await up(admin, new Uint8Array(4_300_000), "audio/mpeg", "a.mp3")).status, 413);
  const song = await up(admin, big, "audio/mpeg", "song.mp3");
  assert.equal(song.status, 200);
  const whole = await admin(song.data.url, { raw: true });
  assert.equal(whole.headers.get("content-type"), "audio/mpeg");
  assert.deepEqual(new Uint8Array(await whole.arrayBuffer()), big, "parts are joined back in order");
  const part = await admin(song.data.url, { raw: true, headers: { range: "bytes=921590-921609" } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), `bytes 921590-921609/${big.length}`);
  assert.deepEqual(new Uint8Array(await part.arrayBuffer()), big.subarray(921590, 921610));
  // a whole song (8 MB) goes up in slices of 4 parts and is served in pieces of at most one slice
  const SL = 4 * 900 * 1024;
  const song8 = new Uint8Array(8_000_000).map((_, k) => (k * 13 + (k >> 11)) & 255);
  const total = Math.ceil(song8.length / SL);
  let sid = "", surl = "";
  for (let k = 0; k < total; k++) {
    const f = new FormData();
    f.append("file", new Blob([song8.subarray(k * SL, (k + 1) * SL)]), "part");
    for (const [key, v] of Object.entries({ id: sid, index: k, total, size: song8.length, type: "audio/mpeg" })) f.append(key, String(v));
    const r = await admin("/api/admin/upload", { form: f });
    assert.equal(r.status, 200, "slice " + k);
    sid = r.data.id; surl = r.data.url ?? "";
    assert.equal(!!surl, k === total - 1, "the file appears after its last slice");
  }
  const badSlice = new FormData(); badSlice.append("file", new Blob([new Uint8Array(10)]), "part");
  for (const [key, v] of Object.entries({ index: 0, total, size: song8.length, type: "audio/mpeg" })) badSlice.append(key, String(v));
  assert.equal((await admin("/api/admin/upload", { form: badSlice })).status, 400, "a slice of the wrong size is refused");
  const first = await admin(surl, { raw: true });
  assert.equal(first.status, 206);
  assert.equal(first.headers.get("content-range"), `bytes 0-${SL - 1}/${song8.length}`);
  const tail = await admin(surl, { raw: true, headers: { range: `bytes=${song8.length - 5000}-` } });
  assert.deepEqual(new Uint8Array(await tail.arrayBuffer()), song8.subarray(song8.length - 5000));
  const midR = await admin(surl, { raw: true, headers: { range: "bytes=3686000-3687000" } });
  assert.deepEqual(new Uint8Array(await midR.arrayBuffer()), song8.subarray(3686000, 3687001), "across two slices");
  const gif = await up(admin, new Uint8Array([71, 73, 70, 56, 57, 97, 1, 0, 1, 0, 0, 0, 0, 59]), "image/gif", "s.gif");
  assert.equal((await admin(gif.data.url, { raw: true })).headers.get("content-type"), "image/gif");
  const withSound = slides.map(s => (s.id === "w05" ? { ...s, items: s.items.map((x, k) => ({ ...x, audio: k === 0 ? song.data.url : k === 1 ? "https://evil.example/a.mp3" : null })) } : s.id === "sp04" ? { ...s, items: [{ ...s.items[0], image: gif.data.url }] } : s));
  const ws = (await admin("/api/admin/wrapped", { method: "PUT", json: { slides: withSound, open: true } })).data;
  const w5 = ws.slides.find(s => s.id === "w05");
  assert.equal(w5.items[0].audio, song.data.url);
  assert.ok(!w5.items[1].audio, "outside sound files are dropped");
  assert.equal(ws.slides.find(s => s.id === "sp04").items[0].image, gif.data.url);

  // lucky draw: organizers only; 18 prizes to start; nobody wins twice; give-ups are redrawn
  assert.equal((await people[1].c("/api/admin/luckydraw")).status, 401);
  assert.equal((await people[1].c("/api/admin/luckydraw", { json: { action: "spin", prizeId: "p01" } })).status, 401);
  let ld = (await admin("/api/admin/luckydraw")).data;
  assert.equal(ld.prizes.length, 16);
  assert.equal(ld.prizes[0].name, "รางวัลที่ 5");
  assert.equal(ld.prizes[15].name, "รางวัลที่ 1");
  assert.equal(ld.prizes.reduce((s, p) => s + p.amount, 0), 14000, "prize tiers");
  assert.equal(ld.hide, "amount");
  assert.equal(ld.pool.length, 18);
  assert.ok(ld.members.every(m => !("pin" in m) && !("token" in m)));
  const edited = await admin("/api/admin/luckydraw", { method: "PUT", json: { prizes: [...ld.prizes.slice(0, 3).map((p, k) => ({ ...p, amount: String((k + 1) * 1000) })), { name: "รางวัลใหญ่", amount: "10,000" }], excluded: [st.members[0].id] } });
  assert.equal(edited.status, 200);
  ld = edited.data;
  assert.deepEqual(ld.prizes.map(p => p.amount), [1000, 2000, 3000, 10000]);
  assert.equal(ld.pool.length, 17);
  const s1 = await admin("/api/admin/luckydraw", { json: { action: "spin", prizeId: ld.prizes[0].id } });
  assert.equal(s1.status, 200);
  assert.notEqual(s1.data.winner, st.members[0].id, "people left out are never drawn");
  assert.equal((await admin("/api/admin/luckydraw", { json: { action: "spin", prizeId: ld.prizes[0].id } })).data.winner, s1.data.winner, "a double press keeps the same winner");
  assert.equal((await admin("/api/admin/luckydraw", { json: { action: "claim", prizeId: ld.prizes[0].id } })).status, 200);
  const s2 = await admin("/api/admin/luckydraw", { json: { action: "spin", prizeId: ld.prizes[1].id } });
  const gaveUp = s2.data.winner;
  const f = await admin("/api/admin/luckydraw", { json: { action: "forfeit", prizeId: ld.prizes[1].id } });
  assert.equal(f.data.current, ld.prizes[1].id, "the same prize is drawn again");
  assert.ok(!f.data.pool.includes(gaveUp) && !f.data.pool.includes(s1.data.winner));
  // in/out of the bowl any time, mid-draw: everyone but one person out → the spin must pick that person
  const keep = st.members.find(m => ![gaveUp, s1.data.winner, st.members[0].id].includes(m.id)).id;
  const others = st.members.map(m => m.id).filter(id => id !== keep);
  const po = await admin("/api/admin/luckydraw", { json: { action: "pool", ids: others, in: false } });
  assert.equal(po.status, 200);
  assert.deepEqual(po.data.pool, [keep]);
  assert.equal((await admin("/api/admin/luckydraw", { json: { action: "spin", prizeId: ld.prizes[1].id } })).data.winner, keep);
  assert.equal((await admin("/api/admin/luckydraw", { json: { action: "undo", prizeId: ld.prizes[1].id, reason: "ทดสอบ" } })).status, 200);
  const back = await admin("/api/admin/luckydraw", { json: { action: "pool", ids: others.filter(id => id !== st.members[0].id), in: true } });
  assert.ok(back.data.pool.length > 1 && !back.data.pool.includes(st.members[0].id));
  assert.equal((await people[1].c("/api/admin/luckydraw", { json: { action: "pool", ids: [keep], in: false } })).status, 401);
  const s3 = await admin("/api/admin/luckydraw", { json: { action: "spin", prizeId: ld.prizes[1].id } });
  assert.ok(![gaveUp, s1.data.winner, st.members[0].id].includes(s3.data.winner));
  assert.equal((await admin("/api/admin/luckydraw", { method: "PUT", json: { prizes: ld.prizes.slice(1), excluded: [] } })).status, 409, "a prize with a winner cannot be removed");
  assert.equal((await admin("/api/admin/luckydraw", { json: { action: "undo", prizeId: ld.prizes[0].id } })).status, 400, "undo needs a reason");
  assert.equal((await admin("/api/admin/luckydraw", { json: { action: "reset", confirm: "RESET" } })).status, 400, "reset needs a reason");
  const rs = await admin("/api/admin/luckydraw", { json: { action: "reset", confirm: "RESET", reason: "ทดสอบ" } });
  assert.ok(rs.data.prizes.every(p => p.status === "ready") && rs.data.forfeits.length === 0);
  const log = (await admin("/api/admin/state")).data.audit.map(a => a.action);
  for (const a of ["lucky_edit", "lucky_spin", "lucky_claim", "lucky_forfeit", "lucky_reset", "lucky_pool"]) assert.ok(log.includes(a), "audit " + a);

  // เกมจับแพะ: each player sees only their own role; organizers don't see the goats before the reveal
  assert.equal((await people[1].c("/api/admin/game")).status, 401);
  const ids = people.map(p => p.m.id);
  assert.equal((await admin("/api/admin/game", { method: "PUT", json: { goatCount: 2, players: ids } })).status, 200);
  assert.equal((await people[0].c("/api/game")).data.phase, "off");
  const started = await admin("/api/admin/game", { json: { action: "start" } });
  assert.equal(started.status, 200);
  assert.ok(!("goats" in started.data) && !("missions" in started.data) && started.data.result === null, "no goats in the organizers' view");
  assert.equal((await admin("/api/admin/game", { method: "PUT", json: { goatCount: 3 } })).status, 409);
  const views = await Promise.all(people.map(p => p.c("/api/game")));
  const goatIds = views.flatMap((v, k) => (v.data.role?.goat ? [ids[k]] : []));
  assert.equal(goatIds.length, 2);
  for (const v of views) {
    assert.ok(!("goats" in v.data) && v.data.result === null);
    if (v.data.role.goat) assert.equal(v.data.role.partners.length, 1);
    else assert.ok(!JSON.stringify(v.data).includes("mission"), "a catcher never sees missions or goats");
  }
  assert.equal((await people[0].c("/api/game", { json: { action: "vote", targets: ids.slice(1, 3) } })).status, 409, "no voting before it opens");
  assert.equal((await people[0].c("/api/game", { json: { action: "seen" } })).data.seen, true);
  assert.equal((await admin("/api/admin/game")).data.seen, 1);
  await admin("/api/admin/game", { json: { action: "voting" } });
  // everyone votes for the two goats (goats vote for two others)
  // /vote: a guest phone picks "who are you" (ids[0]) from the dropdown; the name can't be used twice
  const guest = client();
  const gpub = await guest("/api/game/vote");
  assert.equal(gpub.status, 200);
  assert.ok(!JSON.stringify(gpub.data).includes("mission") && gpub.data.result === null && !("votes" in gpub.data), "no roles or votes on /vote");
  const t0 = goatIds.includes(ids[0]) ? ids.filter(x => !goatIds.includes(x)).slice(0, 2) : goatIds;
  assert.equal((await guest("/api/game/vote", { json: { voter: ids[0], targets: [ids[0], ids[1]] } })).status, 400, "not yourself");
  assert.equal((await guest("/api/game/vote", { json: { voter: ids[0], targets: t0 } })).status, 200);
  assert.deepEqual((await guest("/api/game/vote")).data.done, [ids[0]]);
  assert.equal((await client()("/api/game/vote", { json: { voter: ids[0], targets: t0 } })).status, 409, "name already voted");
  assert.equal((await people[0].c("/api/game/vote", { json: { voter: ids[0], targets: t0 } })).status, 200, "the owner can change it");
  for (const [k, p] of people.entries()) {
    if (!k) continue;
    const t = goatIds.includes(ids[k]) ? ids.filter(x => !goatIds.includes(x)).slice(0, 2) : goatIds;
    assert.equal((await p.c("/api/game", { json: { action: "vote", targets: t } })).status, 200);
  }
  const mid = await admin("/api/admin/game");
  assert.equal(mid.data.voted, people.length);
  assert.equal(mid.data.result, null);
  const rev = await admin("/api/admin/game", { json: { action: "reveal" } });
  assert.ok(rev.data.result.allCaught);
  assert.deepEqual([...rev.data.result.goats.map(g => g.id)].sort(), [...goatIds].sort());
  const mine = (await people[0].c("/api/game")).data;
  assert.equal(mine.iWon, !goatIds.includes(ids[0]));
  assert.equal((await admin("/api/admin/game", { json: { action: "reset", confirm: "RESET" } })).status, 400, "reset needs a reason");
  assert.equal((await admin("/api/admin/game", { json: { action: "reset", confirm: "RESET", reason: "ทดสอบ" } })).data.phase, "off");

  // organizers pick the goats themselves (e.g. เติ้ล + ไต้ฝุ่น): starts the game with exactly those goats
  {
    const pick = [ids[2], ids[5]];
    assert.equal((await people[1].c("/api/admin/game", { json: { action: "goats", ids: pick } })).status, 401);
    assert.equal((await admin("/api/admin/game", { json: { action: "goats", ids: [] } })).status, 400);
    assert.equal((await admin("/api/admin/game", { json: { action: "goats", ids: ["nobody"] } })).status, 400);
    const g1 = await admin("/api/admin/game", { json: { action: "goats", ids: pick } });
    assert.equal(g1.status, 200);
    assert.equal(g1.data.phase, "playing");
    const vs = await Promise.all(people.map(p => p.c("/api/game")));
    assert.deepEqual(vs.flatMap((v, k) => (v.data.role?.goat ? [ids[k]] : [])).sort(), [...pick].sort());
    // mid-game swap: one goat stays (and keeps the mission), the other is replaced
    const keep = vs[2].data.role.mission;
    const g2 = await admin("/api/admin/game", { json: { action: "goats", ids: [ids[2], ids[7]] } });
    assert.equal(g2.status, 200);
    const after = await Promise.all(people.map(p => p.c("/api/game")));
    assert.deepEqual(after.flatMap((v, k) => (v.data.role?.goat ? [ids[k]] : [])).sort(), [ids[2], ids[7]].sort());
    assert.equal(after[2].data.role.mission, keep);
    assert.ok((await admin("/api/admin/state")).data.audit.some(a => a.action === "game_goats"));
    await admin("/api/admin/game", { json: { action: "reset", confirm: "RESET", reason: "ทดสอบเลือกแพะ" } });
  }

  // someone can't come (e.g. ฟิว): admin takes them out mid-game; a goat is replaced, the count stays
  {
    await admin("/api/admin/game", { json: { action: "start" } });
    const vs = await Promise.all(people.map(p => p.c("/api/game")));
    const goatsNow = vs.flatMap((v, k) => (v.data.role?.goat ? [ids[k]] : []));
    const out = goatsNow[0];
    assert.equal((await admin("/api/admin/game", { json: { action: "remove", id: out } })).status, 400, "needs a reason");
    assert.equal((await people[1].c("/api/admin/game", { json: { action: "remove", id: out, reason: "x" } })).status, 401);
    const rm = await admin("/api/admin/game", { json: { action: "remove", id: out, reason: "ไม่ไปงานแล้ว" } });
    assert.equal(rm.status, 200, JSON.stringify(rm.data));
    assert.ok(!rm.data.players.includes(out));
    assert.ok(!("goats" in rm.data) && !JSON.stringify(rm.data).includes("mission\":"), "admin still can't see goats");
    const after = await Promise.all(people.map(p => p.c("/api/game")));
    const goatsAfter = after.flatMap((v, k) => (v.data.role?.goat ? [ids[k]] : []));
    assert.equal(goatsAfter.length, 2, "same number of goats");
    assert.ok(!goatsAfter.includes(out));
    assert.equal(after[ids.indexOf(out)].data.inGame, false);
    const sub = goatsAfter.find(x => x !== goatsNow[1]);
    const subView = after[ids.indexOf(sub)].data;
    assert.equal(subView.roleChanged, true);
    assert.ok(subView.role.mission);
    await people[ids.indexOf(sub)].c("/api/game", { json: { action: "seen" } });
    assert.equal((await people[ids.indexOf(sub)].c("/api/game")).data.roleChanged, false);
    const log = (await admin("/api/admin/state")).data.audit.find(x => x.action === "game_remove");
    assert.ok(log && log.detail.reason === "ไม่ไปงานแล้ว" && !JSON.stringify(log).includes("goat\":"), "audit says nothing about goats");
    assert.equal((await admin("/api/admin/game", { json: { action: "reset", confirm: "RESET", reason: "ทดสอบ" } })).data.phase, "off");
    await admin("/api/admin/game", { method: "PUT", json: { players: ids } });
  }

  // Chud Thai photos: hidden from members until published; only app image urls
  assert.equal((await people[1].c("/api/admin/chudthai", { method: "PUT", json: { published: true } })).status, 401);
  assert.equal((await admin("/api/admin/chudthai", { method: "PUT", json: { photos: { 1: "https://evil.example/x.jpg" } } })).status, 400);
  const photo = "/api/assets/00000000-0000-4000-8000-000000000000";
  assert.equal((await admin("/api/admin/chudthai", { method: "PUT", json: { photos: { 1: photo }, winner: 1, published: false } })).status, 200);
  assert.equal((await people[0].c("/api/me")).data.chudthai, null);
  assert.equal((await fetch(BASE + "/api/chudthai").then(r => r.json())).chudthai, null, "/chudthai stays locked until published or revealed");
  await admin("/api/admin/chudthai", { method: "PUT", json: { photos: { 1: photo }, winner: 1, published: true } });
  assert.deepEqual((await people[0].c("/api/me")).data.chudthai, { photos: { 1: photo }, winner: 1, scores: null, rules: null });
  assert.deepEqual((await fetch(BASE + "/api/chudthai").then(r => r.json())).chudthai, { photos: { 1: photo }, winner: 1, scores: null, rules: null });

  // /pollchudthai: other departments vote with name + department; votes and names stay private
  const outsider = client();
  assert.equal((await outsider("/api/poll/chudthai")).data.open, false);
  assert.equal((await outsider("/api/poll/chudthai", { json: { name: "สมชาย ใจดี", unit: "ธม.", team: 1 } })).status, 409, "closed");
  await admin("/api/admin/chudthai", { method: "PUT", json: { pollOpen: true } });
  const pg = (await outsider("/api/poll/chudthai")).data;
  assert.ok(pg.open && pg.units.length === 7 && pg.teams.length === 1 && !JSON.stringify(pg).includes("votes"));
  assert.equal((await outsider("/api/poll/chudthai", { json: { name: "สมชาย ใจดี", unit: "บขย.", team: 1 } })).status, 400, "unit must be in the list");
  assert.equal((await outsider("/api/poll/chudthai", { json: { name: "สมชาย ใจดี", unit: "ธม.", team: 2 } })).status, 400, "team without a photo");
  assert.equal((await outsider("/api/poll/chudthai", { json: { name: "สมชาย ใจดี", unit: "ธม.", team: 1 } })).status, 200);
  const again = await outsider("/api/poll/chudthai", { json: { name: "สมชายใจดี", unit: "ธม.", team: 1 } });
  assert.equal(again.status, 409, "a nickname + department votes once");
  assert.match(again.data.error, /โหวตไปแล้ว/);
  assert.equal((await outsider("/api/poll/chudthai", { json: { action: "check", name: "สมชาย ใจดี", unit: "ธม." } })).status, 409);
  assert.equal((await outsider("/api/poll/chudthai", { json: { action: "check", name: "สมชาย ใจดี", unit: "รยย." } })).status, 200, "same nickname, other department");
  assert.equal((await outsider("/api/poll/chudthai", { json: { name: "สมหญิง", unit: "รยย.", team: 1 } })).status, 200);
  // /pollview: public live count + who voted for which team; never points or the winner
  const live = await outsider("/api/poll/chudthai/live");
  assert.equal(live.status, 200);
  assert.equal(live.data.total, 2);
  assert.equal(live.data.teams.find(t => t.n === 1).votes, 2);
  assert.deepEqual(live.data.votes.map(v => v.name).sort(), ["สมชาย ใจดี", "สมหญิง"]);
  assert.ok(!/points|bonus|total"|winner|score/i.test(JSON.stringify(live.data).replace(/"total":\d+/, "")), "no scores on /pollview");
  let ctv = (await admin("/api/admin/chudthai")).data;
  assert.equal(ctv.votes.length, 2);
  assert.equal(ctv.scores[0].total, 10, "2 votes × 5");
  ctv = (await admin("/api/admin/chudthai", { method: "PUT", json: { bonuses: [{ ...ctv.bonuses[0], teams: [1] }], showScores: true } })).data;
  assert.equal(ctv.scores[0].total, 60, "somersault bonus +50");
  assert.ok(ctv.pollOpen && ctv.photos["1"], "partial edits keep the rest");
  const ctMine = (await people[0].c("/api/me")).data.chudthai;
  assert.equal(ctMine.scores[0].total, 60);
  assert.ok(!JSON.stringify(ctMine).includes("สมชาย"), "voter names stay with the organizers");
  assert.equal(ctMine.rules, null);
  assert.equal((await outsider("/api/poll/chudthai")).data.rules, null, "bonus missions stay secret");
  await admin("/api/admin/chudthai", { method: "PUT", json: { rulesOpen: true, rules: "กติกาวันงาน" } });
  assert.equal((await people[0].c("/api/me")).data.chudthai.rules.text, "กติกาวันงาน");
  assert.equal((await outsider("/api/poll/chudthai")).data.rules.bonuses[0].points, 50);
  assert.equal((await admin("/api/admin/chudthai", { json: { action: "clearVotes", confirm: "RESET" } })).status, 400);
  assert.equal((await admin("/api/admin/chudthai", { json: { action: "clearVotes", confirm: "RESET", reason: "ทดสอบ" } })).data.votes.length, 0);
  const log2 = (await admin("/api/admin/state")).data.audit.map(a => a.action);
  for (const a of ["game_config", "game_start", "game_vote", "game_reveal", "game_reset", "chudthai_save", "chudthai_vote", "chudthai_clear_votes"]) assert.ok(log2.includes(a), "audit " + a);
});
