import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, canLeave } from "../lib/livedraw.ts";

const ids = (n: number) => Array.from({ length: n }, (_, i) => "m" + i);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

test("live draw always finishes: no self, no repeats, everyone gives and receives", () => {
  for (let run = 0; run < 3000; run++) {
    const pool = ids(2 + (run % 16));
    const drew = new Set<string>(), taken = new Set<string>();
    for (const me of shuffle(pool)) {
      const c = candidates(pool, drew, taken, me);
      assert.ok(c.length > 0, `stuck: ${pool.length} people`);
      assert.ok(!c.includes(me));
      const r = c[Math.floor(Math.random() * c.length)];
      assert.ok(!taken.has(r));
      drew.add(me); taken.add(r);
    }
    assert.equal(drew.size, pool.length);
    assert.equal(taken.size, pool.length);
  }
});

test("opting out mid-draw never strands the rest", () => {
  for (let run = 0; run < 3000; run++) {
    let pool = ids(3 + (run % 10));
    const drew = new Set<string>(), taken = new Set<string>();
    for (;;) {
      const todo = pool.filter(p => !drew.has(p));
      if (!todo.length) break;
      const leaver = shuffle(pool).find(p => canLeave(pool, drew, taken, p));
      if (leaver && Math.random() < 0.15) { pool = pool.filter(p => p !== leaver); continue; }
      const me = todo[Math.floor(Math.random() * todo.length)];
      const c = candidates(pool, drew, taken, me);
      if (pool.length < 2) { assert.equal(c.length, 0); break; }
      assert.ok(c.length > 0);
      const r = c[Math.floor(Math.random() * c.length)];
      drew.add(me); taken.add(r);
    }
    if (pool.length >= 2) assert.equal(taken.size, pool.length);
  }
});

test("two people get each other; nobody can draw twice", () => {
  const pool = ["a", "b"];
  assert.deepEqual(candidates(pool, new Set(), new Set(), "a"), ["b"]);
  assert.deepEqual(candidates(pool, new Set(["a"]), new Set(["b"]), "a"), []);
  assert.deepEqual(candidates(["a"], new Set(), new Set(), "a"), []);
});

test("the last-two trap: a must take b when b is the only other one left", () => {
  // x,y done (x→y? no: x→a, y→x). left: a,b. open: y,b. If a took y, b would be left with only b.
  const pool = ["x", "y", "a", "b"];
  const c = candidates(pool, new Set(["x", "y"]), new Set(["a", "x"]), "a");
  assert.deepEqual(c, ["b"]);
});

test("withdraw after people drew keeps the draw valid (swap in or re-draw)", async () => {
  const { withdraw } = await import("../lib/livedraw.ts");
  const rnd = (n: number) => Math.floor(Math.random() * n);
  for (let run = 0; run < 3000; run++) {
    const pool = ids(3 + (run % 12));
    const drew = new Set<string>(), taken = new Set<string>();
    const pairs: { giver: string; receiver: string }[] = [];
    const k = run % (pool.length + 1);
    for (const me of shuffle(pool).slice(0, k)) {
      const c = candidates(pool, drew, taken, me);
      const r = c[rnd(c.length)];
      drew.add(me); taken.add(r); pairs.push({ giver: me, receiver: r });
    }
    const out = pool[rnd(pool.length)];
    const swap = run % 2 ? "new" : null;
    let res;
    try { res = withdraw(pool, pairs, out, swap, rnd); } catch { assert.ok(!swap && pool.length === 3, "only a tiny re-draw may refuse"); continue; }
    assert.ok(!res.pool.includes(out));
    if (swap) assert.ok(res.pool.includes("new"));
    // others keep their pick; at most `changed` results move (normally only whoever had `out`)
    const moved = pairs.filter(p => p.giver !== out && p.receiver !== out && !res.pairs.some(x => x.giver === p.giver && x.receiver === p.receiver)).length;
    assert.ok(moved <= res.changed && res.changed <= 2, `moved ${moved}, changed ${res.changed}`);
    assert.ok(!res.pairs.some(p => p.giver === p.receiver));
    assert.equal(res.hadGiver, taken.has(out));
    // and the rest can still finish
    const d = new Set(res.pairs.map(p => p.giver)), t = new Set(res.pairs.map(p => p.receiver));
    for (const me of shuffle(res.pool).filter(p => !d.has(p))) {
      const c = candidates(res.pool, d, t, me);
      assert.ok(c.length > 0, "stuck after withdraw");
      const r = c[rnd(c.length)]; d.add(me); t.add(r);
    }
    assert.equal(t.size, res.pool.length);
  }
  assert.throws(() => withdraw(["a", "b", "c"], [], "a", "b", rnd), /ยังไม่ได้ร่วม/);
});
