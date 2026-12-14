import { test } from "node:test";
import assert from "node:assert/strict";
import { barValue, blankSlide, cleanSlides, maxItems, playlistSteps } from "../lib/wrapped.ts";

const A = "/api/assets/00000000-0000-4000-8000-000000000001";

test("Top songs are counted down row by row, with or without sounds", () => {
  const s = { ...blankSlide("toplist", "t"), items: [{ title: "a", sub: "", image: null }, { title: "b", sub: "", image: null, audio: A }, { title: "", sub: "", image: null }] };
  assert.equal(playlistSteps(s), 2);
  assert.equal(playlistSteps({ ...s, items: s.items.map(x => ({ ...x, audio: null })) }), 2);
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

test("final running order: “รอด 100%” opens, Spark + ฟ้า next, hidden slides kept, LINE just before the close", async () => {
  const { finalOrder, OPENER_CAPTION, CLOSING_TITLE } = await import("../lib/wrappedFinal.ts");
  const ids = ["w01", "w02", "w03", "w04", "sp04", "w05", "w06", "w07", "ln01", "ln02", "ln14", "ln15", "ln16", "sp01", "sp02", "sp03", "w08"];
  const deck = ids.map(id => blankSlide(id === "w01" ? "intro" : id === "w08" ? "outro" : "sentence", id));
  const out = finalOrder(deck);
  assert.deepEqual(out.map(s => s.id), ["c01", "sp01", "sp02", "sp03", "w01", "w02", "w03", "w04", "sp04", "w05", "w06", "w07", "ln01", "ln02", "ln14", "ln15", "ln16", "w08"]);
  assert.equal(out[0].caption, OPENER_CAPTION);
  assert.equal(out.at(-1)!.title, CLOSING_TITLE);
  assert.deepEqual(out.filter(s => s.hidden).map(s => s.id).sort(), ["ln01", "ln14", "ln15", "ln16", "w01", "w02", "w03", "w04", "w07"]);
  // run twice = same result
  assert.deepEqual(finalOrder(out).map(s => s.id + s.hidden + s.title + s.caption), out.map(s => s.id + s.hidden + s.title + s.caption));
  assert.equal(playlistSteps({ template: "toplist", items: [{ title: "a", sub: "", image: null }, { title: "b", sub: "", image: null }] }), 2, "Top songs always count down");
});

test("quiz reveal: question slides take one press, lists one press per row", async () => {
  const { slideSteps, titleIsQuestion } = await import("../lib/wrapped.ts");
  const rows = (n: number) => Array.from({ length: n }, (_, k) => ({ title: "r" + k, sub: "x", image: null }));
  assert.equal(slideSteps(blankSlide("sentence", "a")), 1);
  assert.equal(slideSteps(blankSlide("award", "a")), 1);
  assert.equal(slideSteps({ ...blankSlide("phrases", "a"), items: rows(5) }), 5);
  assert.equal(slideSteps({ ...blankSlide("awards", "a"), items: rows(4) }), 4);
  assert.equal(slideSteps(blankSlide("intro", "a")), 0);
  assert.equal(slideSteps(blankSlide("team", "a")), 0);
  assert.equal(titleIsQuestion("ดื่มกาแฟไปทั้งหมด"), true);
  assert.equal(titleIsQuestion(""), true);
  assert.equal(titleIsQuestion("Sustainability Spark 2027"), false, "the meeting name is the answer");
});

test("photos: only our own uploaded files, captions trimmed", async () => {
  const { cleanPhotos, PHOTO_TITLE } = await import("../lib/photos.ts");
  const id = "/api/assets/0f8b2a3c-1111-4222-8333-444455556666";
  const p = cleanPhotos({ montages: [{ url: id, title: "  วิดีโอ  ", size: 1234.6 }, { url: "https://evil.example/x.mp4" }], items: [{ url: id, kind: "video", caption: "a\n  b" }, { url: "javascript:alert(1)", kind: "image" }] });
  assert.equal(p.title, PHOTO_TITLE);
  assert.deepEqual(p.montages, [{ url: id, title: "วิดีโอ", size: 1235 }]);
  assert.deepEqual(p.items, [{ url: id, kind: "video", caption: "a b" }]);
});

test("Goat mission proof: only uploaded files of real members; photos with one caption share a slide", async () => {
  const { cleanProofs, proofSlides } = await import("../lib/goatproof.ts");
  const B = A.replace(/1$/, "2"), C = A.replace(/1$/, "3");
  const items = cleanProofs({ items: [
    { member: "m1", url: A, kind: "image", caption: "Photobomb" },
    { member: "m1", url: B, kind: "image", caption: " Photobomb " },
    { member: "m1", url: C, kind: "video", caption: "ภาษาโบราณ" },
    { member: "nobody", url: A, kind: "image" },
    { member: "m1", url: "https://evil.example/x.jpg" },
  ] }, ["m1"]);
  assert.equal(items.length, 3);
  assert.deepEqual(proofSlides(items).map(s => s.length), [2, 1]);
  const miss = cleanProofs({ items: [{ member: "m1", kind: "miss", caption: "ภาษาโบราณ", url: "https://evil.example" }, { member: "m1", kind: "miss", caption: " " }] }, ["m1"]);
  assert.deepEqual(miss, [{ member: "m1", url: "", kind: "miss", caption: "ภาษาโบราณ" }]);
});

test("Lucky Draw song: only an uploaded file; set or cleared without touching the prizes", async () => {
  const { defaultLucky, editLucky, readLucky } = await import("../lib/luckydraw.ts");
  const l = defaultLucky();
  const a = editLucky(l, { music: A }, []);
  assert.equal(a.music, A);
  assert.deepEqual(a.prizes, l.prizes);
  assert.equal(editLucky(a, { music: "https://evil.example/x.mp3" }, []).music, null);
  assert.equal(readLucky({ ...a, music: "javascript:1" }).music, null);
});
