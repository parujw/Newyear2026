import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, current, defaultLucky, editLucky, isOldUntouchedDefault, pool, readLucky, renameV2, untouched, type Lucky } from "../lib/luckydraw.ts";

const ids = Array.from({ length: 18 }, (_, i) => "m" + i);
const rnd = (n: number) => Math.floor(Math.random() * n);
const T = "2026-12-31T20:00:00.000Z";

test("a full show: every prize goes to a different person, forfeits are redrawn and never come back", () => {
  for (let run = 0; run < 400; run++) {
    let l: Lucky = editLucky(defaultLucky(), { prizes: defaultLucky().prizes.slice(0, 12), excluded: ["m17"] }, ids);
    const gaveUp = new Set<string>();
    while (current(l) && pool(l, ids).length) {
      const p = current(l)!;
      const s = apply(l, { action: "spin", prizeId: p.id }, ids, rnd, T);
      assert.ok(s.winner && !gaveUp.has(s.winner) && s.winner !== "m17");
      // a second press of the clicker returns the same winner instead of drawing again
      assert.equal(apply(s.next, { action: "spin", prizeId: p.id }, ids, rnd, T).winner, s.winner);
      l = s.next;
      if (Math.random() < 0.25) {
        const f = apply(l, { action: "forfeit", prizeId: p.id }, ids, rnd, T);
        gaveUp.add(f.winner!);
        l = f.next;
        assert.equal(current(l)!.id, p.id, "the same prize is drawn again");
      } else {
        l = apply(l, { action: "claim", prizeId: p.id }, ids, rnd, T).next;
      }
    }
    const winners = l.prizes.flatMap(p => (p.winner ? [p.winner] : []));
    assert.equal(new Set(winners).size, winners.length, "nobody wins twice");
    for (const w of winners) assert.ok(!gaveUp.has(w) && w !== "m17");
  }
});

test("prizes are drawn in order, and an empty pool is refused", () => {
  let l = defaultLucky();
  assert.throws(() => apply(l, { action: "spin", prizeId: l.prizes[1].id }, ids, rnd, T), /ต้องสุ่ม/);
  assert.throws(() => apply(l, { action: "claim", prizeId: l.prizes[0].id }, ids, rnd, T), /ยังไม่ได้สุ่ม/);
  l = apply(l, { action: "spin", prizeId: l.prizes[0].id }, ["a"], rnd, T).next;
  l = apply(l, { action: "claim", prizeId: l.prizes[0].id }, ["a"], rnd, T).next;
  assert.throws(() => apply(l, { action: "spin", prizeId: l.prizes[1].id }, ["a"], rnd, T), /ไม่มีรายชื่อ/);
  assert.throws(() => apply(l, { action: "forfeit", prizeId: l.prizes[0].id }, ["a"], rnd, T), /รับรางวัลไปแล้ว/);
});

test("undo, restore and reset put people back in the pool", () => {
  let l = defaultLucky();
  const p = l.prizes[0].id;
  const s = apply(l, { action: "spin", prizeId: p }, ids, rnd, T);
  l = apply(s.next, { action: "forfeit", prizeId: p }, ids, rnd, T).next;
  assert.ok(!pool(l, ids).includes(s.winner!));
  l = apply(l, { action: "restore", memberId: s.winner! }, ids, rnd, T).next;
  assert.ok(pool(l, ids).includes(s.winner!));
  const s2 = apply(l, { action: "spin", prizeId: p }, ids, rnd, T);
  l = apply(s2.next, { action: "claim", prizeId: p }, ids, rnd, T).next;
  l = apply(l, { action: "undo", prizeId: p }, ids, rnd, T).next;
  assert.equal(l.prizes[0].status, "ready");
  assert.equal(pool(l, ids).length, 18);
  l = apply(apply(l, { action: "spin", prizeId: p }, ids, rnd, T).next, { action: "reset" }, ids, rnd, T).next;
  assert.ok(l.prizes.every(x => x.status === "ready" && !x.winner) && !l.forfeits.length);
});

test("editing keeps drawn results, adds/removes prizes, and checks amounts", () => {
  let l = defaultLucky();
  l = apply(l, { action: "spin", prizeId: l.prizes[0].id }, ids, rnd, T).next;
  const w = l.prizes[0].winner;
  const input = l.prizes.map(p => ({ id: p.id, name: p.name + "!", amount: "1,500", note: "" }));
  const e = editLucky(l, { prizes: [...input.slice(0, 5), { name: "รางวัลพิเศษ", amount: null }], excluded: ["m3", "nobody"] }, ids);
  assert.equal(e.prizes.length, 6);
  assert.equal(e.prizes[0].winner, w);
  assert.equal(e.prizes[0].amount, 1500);
  assert.equal(e.prizes[5].amount, null);
  assert.ok(e.prizes[5].id && e.prizes[5].status === "ready");
  assert.deepEqual(e.excluded, ["m3"]);
  assert.throws(() => editLucky(l, { prizes: input.slice(1) }, ids), /ยกเลิกผลก่อน/);
  assert.throws(() => editLucky(l, { prizes: [{ name: "x", amount: "-5" }] }, ids), /จำนวนเงิน/);
  assert.deepEqual(readLucky(JSON.parse(JSON.stringify(e))), e);
});

test("default prizes: 16 prizes, 14,000 บาท, drawn from the smallest to the big one", () => {
  const l = defaultLucky();
  assert.equal(l.prizes.length, 16);
  assert.equal(l.prizes.reduce((s, p) => s + (p.amount ?? 0), 0), 14000);
  const count = (a: number) => l.prizes.filter(p => p.amount === a).length;
  assert.deepEqual([count(3000), count(2000), count(1500), count(1000), count(500)], [1, 1, 1, 2, 11]);
  assert.equal(l.prizes[0].amount, 500);
  assert.equal(l.prizes[15].amount, 3000);
  assert.equal(l.prizes[15].name, "รางวัลที่ 1");
  assert.equal(l.prizes[0].name, "รางวัลที่ 5");
  const emoji: Lucky = { ...l, prizes: l.prizes.map(p => ({ ...p, name: ({ "รางวัลที่ 1": "🏆 รางวัลใหญ่", "รางวัลที่ 5": "🎁 รางวัลที่ 4" } as Record<string, string>)[p.name] ?? p.name })) };
  assert.deepEqual(renameV2(emoji).prizes.map(p => p.name), l.prizes.map(p => p.name));
  assert.ok(untouched(l));
  assert.equal(l.hide, "amount");
  assert.ok(!isOldUntouchedDefault(l));
  const old: Lucky = { ...l, prizes: Array.from({ length: 18 }, (_, k) => ({ ...l.prizes[0], id: "o" + k, name: `รางวัลที่ ${k + 1}`, amount: null })) };
  assert.ok(isOldUntouchedDefault(old));
  assert.ok(!isOldUntouchedDefault({ ...old, prizes: old.prizes.map((p, k) => (k ? p : { ...p, amount: 100 })) }));
  assert.equal(editLucky(l, { prizes: l.prizes, hide: "all" }, ids).hide, "all");
  assert.equal(editLucky(l, { prizes: l.prizes, hide: "bogus" }, ids).hide, "amount");
});

test("pool: people go in and out of the bowl any time, also mid-draw", () => {
  let l = defaultLucky();
  const t = "2026-12-31T00:00:00Z";
  const r0 = apply(l, { action: "pool", ids: ["m1", "m2", "ghost"], in: false }, ids, () => 0, t);
  assert.ok(r0.changed);
  l = r0.next;
  assert.deepEqual(l.excluded.sort(), ["m1", "m2"]);
  assert.ok(!apply(l, { action: "pool", ids: ["m1"], in: false }, ids, () => 0, t).changed, "already out");
  assert.throws(() => apply(l, { action: "pool", ids: ["ghost"], in: true }, ids, () => 0, t));
  // spin, then put m1 back in mid-draw: the next spin can pick m1
  l = apply(l, { action: "spin", prizeId: l.prizes[0].id }, ids, () => 0, t).next;
  assert.ok(!untouched(l));
  l = apply(l, { action: "claim", prizeId: l.prizes[0].id }, ids, () => 0, t).next;
  l = apply(l, { action: "pool", ids: ["m1"], in: true }, ids, () => 0, t).next;
  assert.ok(pool(l, ids).includes("m1") && !pool(l, ids).includes("m2"));
  // an edit without `excluded` keeps who is out
  assert.deepEqual(editLucky(l, { prizes: l.prizes }, ids).excluded, ["m2"]);
});
