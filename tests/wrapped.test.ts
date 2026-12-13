import { test } from "node:test";
import assert from "node:assert/strict";
import { barValue, blankSlide, cleanSlides, maxItems, playlistSteps } from "../lib/wrapped.ts";

const A = "/api/assets/00000000-0000-4000-8000-000000000001";

test("Top songs with sounds are played row by row; without sounds they are a plain list", () => {
  const s = { ...blankSlide("toplist", "t"), items: [{ title: "a", sub: "", image: null }, { title: "b", sub: "", image: null, audio: A }, { title: "", sub: "", image: null }] };
  assert.equal(playlistSteps(s), 2);
  assert.equal(playlistSteps({ ...s, items: s.items.map(x => ({ ...x, audio: null })) }), 0);
  assert.equal(playlistSteps({ ...s, template: "awards" }), 0);
});

test("bar length comes from the first number of the second line", () => {
  assert.equal(barValue("52.3 ชม. · 38 นัด"), 52.3);
  assert.equal(barValue("1,200 ครั้ง"), 1200);
  assert.equal(barValue("ไม่มีตัวเลข"), 0);
});

test("item sounds: only uploaded files are kept; stickers and bars keep their own row limits", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, k) => ({ title: "r" + k, sub: "", image: null, audio: k ? "https://evil.example/x.mp3" : A }));
  const [t, b, st] = cleanSlides([
    { ...blankSlide("toplist", "t"), items: rows(7) },
    { ...blankSlide("bars", "b"), items: rows(12) },
    { ...blankSlide("stickers", "s"), items: rows(6) },
  ], new Set());
  assert.equal(t.items.length, 5);
  assert.equal(t.items[0].audio, A);
  assert.ok(!("audio" in t.items[1]));
  assert.equal(b.items.length, maxItems("bars"));
  assert.equal(st.items.length, maxItems("stickers"));
});

test("meeting team slides keep a second list (next year's plan) with longer detail lines", () => {
  const long = "x".repeat(200);
  const [t, a] = cleanSlides([
    { ...blankSlide("team", "t"), memberIds: ["m1"], items: [{ title: "ผลงาน", sub: long, image: null }], items2: Array(9).fill({ title: "แผน", sub: "", image: "https://evil.example/a.png" }) },
    { ...blankSlide("award", "a"), items2: [{ title: "x", sub: "", image: null }] },
  ], new Set(["m1"]));
  assert.equal(t.items[0].sub.length, 160);
  assert.equal(t.items2?.length, maxItems("team"));
  assert.equal(t.items2?.[0].image, null);
  assert.ok(!("items2" in a), "only team slides keep a second list");
});
