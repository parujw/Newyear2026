import { test } from "node:test";
import assert from "node:assert/strict";
import { advance, configure, defaultGame, readGame, results, setGoats, start, vote } from "../lib/goatgame.ts";

const ids = Array.from({ length: 18 }, (_, i) => "m" + i);
const rnd = (n: number) => Math.floor(Math.random() * n);

test("start picks distinct goats from the players, each with a different mission", () => {
  for (let run = 0; run < 500; run++) {
    const n = 1 + (run % 3);
    const g = start(configure(defaultGame(), { goatCount: n, players: ids.slice(0, 12) }, ids), rnd);
    assert.equal(g.goats.length, n);
    assert.equal(new Set(g.goats).size, n);
    assert.ok(g.goats.every(id => g.players.includes(id)));
    assert.equal(new Set(Object.values(g.missions)).size, n);
  }
  assert.throws(() => start(configure(defaultGame(), { goatCount: 3, players: ids.slice(0, 6) }, ids), rnd), /ผู้เล่นน้อยเกินไป/);
  assert.throws(() => configure(defaultGame(), { goatCount: 4 }, ids), /จำนวนแพะ/);
});

test("voting rules and phases", () => {
  let g = start(configure(defaultGame(), { goatCount: 2, players: ids }, ids), rnd);
  assert.throws(() => vote(g, "m0", ["m1", "m2"]), /ยังไม่เปิดโหวต/);
  assert.throws(() => advance(g, "revealed"), /เปิดโหวตก่อน/);
  assert.throws(() => configure(g, { goatCount: 3 }, ids), /เริ่มแล้ว/);
  g = advance(g, "voting");
  assert.throws(() => vote(g, "m0", ["m1"]), /ให้ครบ 2/);
  assert.throws(() => vote(g, "m0", ["m0", "m1"]), /ตัวเอง/);
  assert.throws(() => vote(g, "m0", ["m1", "x"]), /ไม่ได้อยู่ในเกม/);
  assert.throws(() => vote(g, "x", ["m1", "m2"]), /ไม่ได้อยู่ในเกม/);
  g = vote(g, "m0", ["m1", "m2"]);
  g = vote(g, "m0", ["m3", "m4"]); // changing a vote replaces it
  assert.deepEqual(g.votes.m0, ["m3", "m4"]);
  assert.deepEqual(readGame(JSON.parse(JSON.stringify(g))), g);
});

test("results: all goats caught → everyone else wins; a goat that escapes wins", () => {
  const base = { ...defaultGame(), phase: "voting" as const, goatCount: 2, players: ["a", "b", "c", "d", "e", "f"], goats: ["a", "b"], missions: { a: "x", b: "y" } };
  const caught = results({ ...base, votes: { c: ["a", "b"], d: ["a", "b"], e: ["a", "c"], f: ["b", "d"], a: ["c", "d"], b: ["c", "e"] } });
  // a 3, b 3, c 4, d 2, e 1 → top two lines: c 4, then 3 (a and b tie at the line → both caught)
  assert.ok(caught.allCaught);
  assert.deepEqual(caught.winners.sort(), ["c", "d", "e", "f"]);
  const escaped = results({ ...base, votes: { c: ["a", "d"], d: ["a", "c"], e: ["a", "c"], f: ["a", "c"] } });
  assert.ok(!escaped.allCaught);
  assert.deepEqual(escaped.goats.map(x => [x.id, x.caught]), [["a", true], ["b", false]]);
  assert.deepEqual(escaped.winners, ["b"]);
  const none = results({ ...base, votes: {} });
  assert.deepEqual(none.winners.sort(), ["a", "b"], "no votes: the goats escape");
});

test("removing a player mid-game keeps the goat count and hides whether they were a goat", async () => {
  const { removePlayer } = await import("../lib/goatgame.ts");
  const rnd = (n: number) => Math.floor(Math.random() * n);
  for (let run = 0; run < 500; run++) {
    const base = { ...defaultGame(), goatCount: 2, players: Array.from({ length: 9 }, (_, i) => "p" + i) };
    let g = start(base, rnd);
    const out = g.players[rnd(g.players.length)];
    const wasGoat = g.goats.includes(out);
    g = advance(g, "voting");
    const voter = g.players.find(p => p !== out)!;
    g = vote(g, voter, g.players.filter(p => p !== voter).slice(0, 2));
    const before = g;
    const r = removePlayer(g, out, rnd);
    assert.ok(!r.players.includes(out));
    assert.equal(r.goats.length, 2);
    assert.ok(!r.goats.includes(out));
    assert.ok(r.goats.every(x => r.players.includes(x) && r.missions[x]));
    assert.equal(r.missions[out], undefined);
    assert.deepEqual(r.changed, r.players, "everyone gets the notice");
    if (!wasGoat) assert.deepEqual(r.goats, before.goats);
    if (before.votes[voter].includes(out)) assert.equal(r.votes[voter], undefined); else assert.deepEqual(r.votes[voter], before.votes[voter]);
  }
  const g = start({ ...defaultGame(), goatCount: 1, players: ["a", "b", "c"] }, () => 0);
  assert.throws(() => removePlayer(g, "a", () => 0), /น้อยเกินไป/);
});

test("setGoats: the organizers choose the goats, before or during the game", () => {
  const players = Array.from({ length: 10 }, (_, i) => "p" + i);
  const base = { ...defaultGame(), players, missionList: ["m1", "m2", "m3"] };
  const r0 = () => 0;
  const g1 = setGoats(base, ["p3", "p7"], r0);
  assert.equal(g1.phase, "playing");
  assert.deepEqual(g1.goats, ["p3", "p7"]);
  assert.equal(g1.goatCount, 2);
  assert.ok(g1.missions.p3 && g1.missions.p7 && g1.missions.p3 !== g1.missions.p7);
  // mid-game: p3 stays (keeps their mission), p1 takes p7's mission; everyone is told to look again
  const g2 = setGoats({ ...g1, seen: ["p3"], votes: { p0: ["p5"] } }, ["p3", "p1"], r0);
  assert.deepEqual(g2.goats, ["p3", "p1"]);
  assert.equal(g2.missions.p3, g1.missions.p3);
  assert.equal(g2.missions.p1, g1.missions.p7);
  assert.ok(!("p7" in g2.missions));
  assert.deepEqual(g2.changed, players);
  assert.deepEqual(g2.votes, { p0: ["p5"] });
  assert.equal(setGoats(g2, ["p1", "p3"], r0), g2, "same goats: nothing changes");
  assert.throws(() => setGoats(g2, ["nobody"], r0));
  assert.throws(() => setGoats(g2, [], r0));
  assert.throws(() => setGoats({ ...g2, phase: "revealed" }, ["p2"], r0));
});
