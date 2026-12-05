import { test } from "node:test";
import assert from "node:assert/strict";
import { checkVote, editChudThai, publicChudThai, readChudThai, scores, voterKey } from "../lib/chudthai.ts";

const url = (v: unknown) => (typeof v === "string" && v.startsWith("/art/") ? v : null);

test("defaults: 5 points per vote, somersault bonus 50, poll closed", () => {
  const c = readChudThai(undefined);
  assert.equal(c.votePoints, 5);
  assert.equal(c.bonuses[0].points, 50);
  assert.ok(!c.pollOpen && !c.published && !c.showScores);
});

test("scores = votes × points + bonuses", () => {
  let c = readChudThai(undefined);
  c = editChudThai(c, { bonuses: [{ ...c.bonuses[0], teams: [2, 2, 9] }], votePoints: "5" }, url);
  assert.deepEqual(c.bonuses[0].teams, [2]);
  const votes = [{ team: 1 }, { team: 1 }, { team: 2 }, { team: 3 }].map(v => ({ name: "x", unit: "รยย.", ...v }));
  const s = scores(c, votes);
  assert.deepEqual(s.map(x => x.total), [10, 55, 5, 0]);
  assert.equal(s[1].bonuses[0].label, c.bonuses[0].label);
  assert.equal(publicChudThai(c), null, "hidden until published");
  assert.equal(publicChudThai({ ...c, published: true }, s)!.scores, null, "scores hidden until shown");
  assert.equal(publicChudThai({ ...c, published: true, showScores: true }, s)!.scores!.length, 4);
  assert.equal(publicChudThai({ ...c, published: true }, s)!.rules, null, "rules and bonus missions stay secret until revealed");
  const early = publicChudThai({ ...c, rulesOpen: true }, s)!;
  assert.deepEqual(early.photos, {}, "revealing the rules does not publish the photos");
  assert.equal(early.rules!.bonuses[0].points, 50);
  assert.equal(editChudThai(c, { rules: " ก\r\nข " }, url).rules, "ก\nข");
});

test("edits change only the given keys; votes are checked", () => {
  const c = editChudThai(readChudThai(undefined), { photos: { 1: "/art/a.jpg", 2: "https://x" }, pollOpen: true }, url);
  assert.deepEqual(c.photos, { 1: "/art/a.jpg" });
  const d = editChudThai(c, { winner: 3 }, url);
  assert.ok(d.pollOpen && d.photos["1"] && d.winner === 3);
  assert.throws(() => checkVote({ name: "ก", unit: "รยย.", team: 1 }), /ชื่อ/);
  assert.throws(() => checkVote({ name: "สมชาย", unit: "บขย.", team: 1 }), /หน่วยงาน/);
  assert.throws(() => checkVote({ name: "สมชาย", unit: "ธม.", team: 5 }), /ทีม/);
  assert.deepEqual(checkVote({ name: "  แนน   โน๊ะ ", unit: "ธม.", team: "2" }), { name: "แนน โน๊ะ", unit: "ธม.", team: 2 });
  assert.equal(voterKey("แนน โน๊ะ", "ธม."), voterKey("แนนโน๊ะ", "ธม."), "spaces don't make a new name");
  assert.notEqual(voterKey("แนน", "ธม."), voterKey("แนน", "รยย."), "same nickname in another department is fine");
  assert.notEqual(voterKey("แนน", "ธม."), voterKey("แนนโน๊ะ", "ธม."));
});
