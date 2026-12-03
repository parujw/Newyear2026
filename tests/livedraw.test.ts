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
