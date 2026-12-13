// PowerPoint export for the Wrapped and meeting decks (Admin → "ดาวน์โหลด PowerPoint").
// Runs in the browser only (pptxgenjs is loaded on demand). Every slide is rebuilt from native, editable
// shapes in the same look as the on-screen show: dark base, soft colour blobs, a pill kicker, big bold title.
import type PptxGenJS from "pptxgenjs";
import { THEMES, type ListItem, type Slide } from "@/lib/wrapped";

type Person = { id: string; nickname: string; photo: string | null; art: string | null };
type Pres = PptxGenJS;
type Sl = ReturnType<Pres["addSlide"]>;

const W = 13.333, H = 7.5;
const FONT = "Leelawadee UI";
const hex = (c: string) => c.replace("#", "").toUpperCase();

async function dataUrl(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) return null;
    const b = await r.blob();
    return await new Promise(res => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = () => res(null); f.readAsDataURL(b); });
  } catch { return null; }
}

export async function exportPptx(slides: Slide[], members: Person[], title: string, file: string) {
  if (!slides.length) throw new Error("ไม่มีสไลด์ที่แสดงอยู่");
  const { default: Pptx } = await import("pptxgenjs");
  const pres = new Pptx();
  pres.layout = "LAYOUT_WIDE";
  pres.title = title;
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };

  const byId = new Map(members.map(m => [m.id, m]));
  // Download every picture once.
  const urls = new Set<string>();
  for (const s of slides) {
    if (s.image) urls.add(s.image);
    for (const it of [...s.items, ...(s.items2 ?? [])]) if (it.image) urls.add(it.image);
    for (const id of s.memberIds) { const m = byId.get(id); const u = m?.art ?? m?.photo; if (u) urls.add(u); }
  }
  const pics = new Map<string, string>();
  await Promise.all([...urls].map(async u => { const d = await dataUrl(u); if (d) pics.set(u, d); }));
  const pic = (u: string | null | undefined) => (u ? pics.get(u) ?? null : null);
  const faceOf = (id: string) => { const m = byId.get(id); return m ? pic(m.art ?? m.photo) : null; };

  slides.forEach((s, n) => {
    const th = THEMES[s.theme] ?? THEMES[0];
    const sl = pres.addSlide();
    sl.background = { color: hex(th.base) };
    // soft colour blobs (like the animated background)
    sl.addShape("ellipse", { x: -2.2, y: -2.4, w: 7.5, h: 7.5, fill: { color: hex(th.a), transparency: 72 }, line: { type: "none" } });
    sl.addShape("ellipse", { x: 8.6, y: 3.2, w: 7, h: 7, fill: { color: hex(th.b), transparency: 74 }, line: { type: "none" } });
    sl.addShape("ellipse", { x: 7.2, y: -3.4, w: 5, h: 5, fill: { color: hex(th.c), transparency: 82 }, line: { type: "none" } });
    sl.addText(title, { x: 0.4, y: 0.15, w: 8, h: 0.4, fontSize: 11, bold: true, color: "FFFFFF", transparency: 25, fontFace: FONT });
    sl.addText(`${n + 1} / ${slides.length}`, { x: W - 1.6, y: 0.15, w: 1.2, h: 0.4, fontSize: 11, color: "FFFFFF", transparency: 40, align: "right", fontFace: FONT });
    const people = s.memberIds.map(id => byId.get(id)).filter(Boolean) as Person[];
    const ctx = { sl, s, ink: hex(th.ink), a: hex(th.a), people, pic, faceOf };
    switch (s.template) {
      case "cover": cover(ctx); break;
      case "notice": notice(ctx); break;
      case "team": team(ctx); break;
      case "section": section(ctx); break;
      default: generic(ctx);
    }
  });
  await pres.writeFile({ fileName: file + ".pptx" });
}

type Ctx = { sl: Sl; s: Slide; ink: string; a: string; people: Person[]; pic: (u: string | null | undefined) => string | null; faceOf: (id: string) => string | null };

function pill(sl: Sl, text: string, x: number, y: number, center = false) {
  if (!text) return;
  const w = Math.min(10, 0.5 + text.length * 0.13);
  sl.addText(text, {
    x: center ? (W - w) / 2 : x, y, w, h: 0.5, fontSize: 15, bold: true, color: "FFFFFF", align: "center", valign: "middle", fontFace: FONT,
    shape: "roundRect", rectRadius: 0.25, fill: { color: "FFFFFF", transparency: 84 },
  });
}

function face(c: Ctx, id: string, x: number, y: number, d: number, label?: string) {
  const data = c.faceOf(id);
  c.sl.addShape("ellipse", { x: x - 0.05, y: y - 0.05, w: d + 0.1, h: d + 0.1, fill: { color: "FFFFFF" }, line: { type: "none" } });
  if (data) c.sl.addImage({ data, x, y, w: d, h: d, rounding: true, sizing: { type: "cover", w: d, h: d } });
  if (label) c.sl.addText(label, { x: x - 0.4, y: y + d + 0.05, w: d + 0.8, h: 0.35, fontSize: 12, color: "FFFFFF", align: "center", fontFace: FONT });
}

function cover(c: Ctx) {
  const { sl, s, ink } = c;
  pill(sl, s.kicker, 0, 1.0, true);
  const lines = s.title.split("\n").filter(Boolean);
  sl.addText(lines.map((l, k) => ({ text: l, options: { color: k === lines.length - 1 && lines.length > 1 ? ink : "FFFFFF", breakLine: k < lines.length - 1 } })),
    { x: 0.8, y: 1.7, w: W - 1.6, h: 2.8, fontSize: 60, bold: true, align: "center", valign: "middle", fontFace: FONT });
  const chair = c.people[0];
  if (chair || s.statLabel) {
    const bx = W / 2 - 2.4, by = 4.75;
    sl.addShape("roundRect", { x: bx, y: by, w: 4.8, h: 1.2, rectRadius: 0.6, fill: { color: "000000", transparency: 65 }, line: { type: "none" } });
    if (chair) face(c, chair.id, bx + 0.15, by + 0.12, 0.96);
    sl.addText([
      ...(s.statLabel ? [{ text: s.statLabel, options: { fontSize: 13, color: "FFFFFF", breakLine: true } }] : []),
      ...(chair ? [{ text: "พี่" + chair.nickname, options: { fontSize: 26, bold: true, color: ink } }] : []),
    ], { x: bx + 1.3, y: by, w: 3.4, h: 1.2, valign: "middle", fontFace: FONT });
  }
  if (s.caption) sl.addText(s.caption, { x: 1, y: 6.2, w: W - 2, h: 0.6, fontSize: 18, color: "FFFFFF", align: "center", fontFace: FONT });
}

function head(c: Ctx, withChair: boolean) {
  const { sl, s } = c;
  let x = 0.7;
  if (withChair && c.people[0]) { face(c, c.people[0].id, 0.7, 0.75, 1.3); x = 2.3; }
  pill(sl, s.kicker, x, 0.75);
  sl.addText(s.title, { x, y: 1.3, w: W - x - 0.6, h: 0.95, fontSize: 38, bold: true, color: "FFFFFF", valign: "middle", fontFace: FONT });
}

function notice(c: Ctx) {
  const { sl, s } = c;
  head(c, true);
  const x0 = c.people[0] ? 2.3 : 0.7;
  const by = s.statLabel.trim() || (c.people[0] ? "โดย พี่" + c.people[0].nickname : "");
  if (by) sl.addText(by, { x: x0, y: 2.2, w: W - x0 - 0.6, h: 0.45, fontSize: 16, color: "FFFFFF", fontFace: FONT });
  const rows = s.items.filter(x => x.title || x.sub);
  const top = 2.85, gap = 0.1, h = Math.min(0.85, (7.0 - top - gap * (rows.length - 1)) / Math.max(1, rows.length));
  rows.forEach((it, k) => {
    const y = top + k * (h + gap);
    sl.addShape("roundRect", { x: 0.7, y, w: W - 1.4, h, rectRadius: 0.15, fill: { color: "000000", transparency: 62 }, line: { type: "none" } });
    sl.addShape("rect", { x: 0.7, y, w: 0.1, h, fill: { color: c.ink }, line: { type: "none" } });
    sl.addText([
      { text: it.title, options: { fontSize: 20, bold: true, color: "FFFFFF", breakLine: !!it.sub } },
      ...(it.sub ? [{ text: it.sub, options: { fontSize: 13, color: "FFFFFF", transparency: 20 } }] : []),
    ], { x: 1.0, y, w: W - 2, h, valign: "middle", fontFace: FONT });
  });
}

function team(c: Ctx) {
  const { sl, s, ink } = c;
  pill(sl, s.kicker, 0.7, 0.75);
  sl.addText(s.title, { x: 0.7, y: 1.3, w: 6.5, h: 0.95, fontSize: 38, bold: true, color: "FFFFFF", valign: "middle", fontFace: FONT });
  const d = 0.95, step = 1.2;
  c.people.slice(0, 6).forEach((p, k, arr) => face(c, p.id, W - 0.7 - (arr.length - k) * step + (step - d), 0.8, d, p.nickname));
  const col = (label: string, list: ListItem[], x: number, color: string) => {
    const y = 2.65, w = (W - 1.4 - 0.3) / 2, h = (s.caption ? 4.0 : 4.45);
    sl.addShape("roundRect", { x, y, w, h, rectRadius: 0.15, fill: { color: "000000", transparency: 62 }, line: { type: "none" } });
    sl.addShape("rect", { x, y, w, h: 0.08, fill: { color }, line: { type: "none" } });
    sl.addText(label, { x: x + 0.3, y: y + 0.2, w: w - 0.6, h: 0.55, fontSize: 22, bold: true, color, fontFace: FONT });
    const rows = list.filter(x => x.title || x.sub);
    sl.addText(rows.length
      ? rows.flatMap((it, k) => [
        { text: it.title, options: { bullet: true, fontSize: 16, bold: true, color: "FFFFFF", breakLine: true, paraSpaceBefore: k ? 6 : 0 } },
        ...(it.sub ? [{ text: it.sub, options: { fontSize: 12, color: "DDDDDD", indentLevel: 1, breakLine: true } }] : []),
      ])
      : [{ text: "ทีมนำเสนอในที่ประชุม", options: { fontSize: 15, italic: true, color: "BBBBBB" } }],
    { x: x + 0.3, y: y + 0.8, w: w - 0.6, h: h - 1.0, valign: "top", fontFace: FONT });
  };
  col("Progress 2026", s.items, 0.7, c.a);
  col("แผนปี 2027", s.items2 ?? [], 0.7 + (W - 1.4 - 0.3) / 2 + 0.3, ink);
  if (s.caption) sl.addText(s.caption, { x: 0.7, y: 6.75, w: W - 1.4, h: 0.45, fontSize: 14, color: "FFFFFF", fontFace: FONT });
}

// หน้าคั่นวาระ: agenda number, big title, and clickable links (they open the website from PowerPoint).
function section(c: Ctx) {
  const { sl, s, ink } = c;
  if (s.kicker) {
    const w = Math.min(6, 0.8 + s.kicker.length * 0.2);
    sl.addText(s.kicker, { x: (W - w) / 2, y: 1.2, w, h: 0.7, fontSize: 24, bold: true, color: hex(THEMES[s.theme]?.base ?? "#000000"), align: "center", valign: "middle", fontFace: FONT,
      shape: "roundRect", rectRadius: 0.35, fill: { color: ink } });
  }
  sl.addText(s.title, { x: 0.8, y: 2.1, w: W - 1.6, h: 1.9, fontSize: 60, bold: true, color: "FFFFFF", align: "center", valign: "middle", fontFace: FONT });
  if (s.caption) sl.addText(s.caption, { x: 1, y: 4.05, w: W - 2, h: 0.6, fontSize: 20, color: "FFFFFF", align: "center", fontFace: FONT });
  const links = s.items.filter(x => x.title && /^(\/|https:\/\/)/.test(x.sub));
  const bw = 3.9, gap = 0.35, total = links.length * bw + (links.length - 1) * gap;
  links.forEach((l, k) => {
    const url = l.sub.startsWith("/") ? location.origin + l.sub : l.sub;
    const x = (W - total) / 2 + k * (bw + gap);
    sl.addText([{ text: l.title + "  ↗", options: { hyperlink: { url, tooltip: url } } }], {
      x, y: 5.0, w: bw, h: 0.8, fontSize: 20, bold: true, color: "FFFFFF", align: "center", valign: "middle", fontFace: FONT,
      shape: "roundRect", rectRadius: 0.4, fill: { color: c.a, transparency: 15 },
    });
    sl.addText(url.replace(/^https?:\/\//, ""), { x, y: 5.85, w: bw, h: 0.35, fontSize: 11, color: "DDDDDD", align: "center", fontFace: FONT });
  });
}

// Every Wrapped template: kicker, big title, the number, a list, the picture or faces, a caption.
function generic(c: Ctx) {
  const { sl, s, ink } = c;
  const img = c.pic(s.image) ?? (c.people[0] ? c.faceOf(c.people[0].id) : null);
  const items = s.items.filter(x => x.title || x.sub);
  const side = !!img || items.length > 0;
  const tw = side ? 6.6 : W - 1.6, tx = side ? 0.7 : 0.8, align = side ? "left" : "center";
  let y = 1.1;
  if (s.kicker && s.template !== "sentence") { pill(sl, s.kicker, tx, y, !side); y += 0.75; }
  const t = s.template === "sentence" ? [s.kicker, s.title].filter(Boolean).join("\n") : s.title;
  if (t) { sl.addText(t, { x: tx, y, w: tw, h: 2.2, fontSize: t.length > 60 ? 30 : 44, bold: true, color: "FFFFFF", align, valign: "middle", fontFace: FONT }); y += 2.3; }
  if (s.stat || s.statLabel) { sl.addText([{ text: s.stat, options: { fontSize: 54, bold: true, color: ink } }, { text: s.statLabel ? "  " + s.statLabel : "", options: { fontSize: 22, color: "FFFFFF" } }], { x: tx, y, w: tw, h: 1.1, align, valign: "middle", fontFace: FONT }); y += 1.2; }
  if (c.people.length && s.template !== "outro") sl.addText(c.people.map(p => p.nickname).join(" · "), { x: tx, y, w: tw, h: 0.6, fontSize: 22, bold: true, color: ink, align, fontFace: FONT });
  if (s.caption) sl.addText(s.caption, { x: tx, y: 6.2, w: tw, h: 0.8, fontSize: 16, color: "FFFFFF", align, valign: "top", fontFace: FONT });
  if (items.length) {
    const top = 1.0, gap = 0.1, h = Math.min(0.9, (6.6 - gap * (items.length - 1)) / items.length);
    items.forEach((it, k) => {
      const yy = top + k * (h + gap), x = 7.6, w = W - x - 0.6;
      sl.addShape("roundRect", { x, y: yy, w, h, rectRadius: 0.12, fill: { color: "000000", transparency: 60 }, line: { type: "none" } });
      sl.addText(String(k + 1), { x, y: yy, w: 0.6, h, fontSize: 20, bold: true, color: c.a, align: "center", valign: "middle", fontFace: FONT });
      const p = c.pic(it.image);
      if (p) sl.addImage({ data: p, x: x + 0.6, y: yy + 0.08, w: h - 0.16, h: h - 0.16, sizing: { type: "cover", w: h - 0.16, h: h - 0.16 } });
      const tx2 = x + 0.65 + (p ? h : 0);
      sl.addText([{ text: it.title, options: { fontSize: 15, bold: true, color: "FFFFFF", breakLine: !!it.sub } }, ...(it.sub ? [{ text: it.sub, options: { fontSize: 11, color: "DDDDDD" } }] : [])],
        { x: tx2, y: yy, w: x + w - tx2 - 0.1, h, valign: "middle", fontFace: FONT });
    });
  } else if (img) {
    sl.addImage({ data: img, x: 8.1, y: 1.3, w: 4.4, h: 4.4, rounding: c.people.length > 0 && !s.image, sizing: { type: "cover", w: 4.4, h: 4.4 } });
  }
  if (s.template === "outro" && c.people.length) {
    c.people.slice(0, 10).forEach((p, k) => face(c, p.id, 0.8 + k * 1.2, 4.9, 0.9, p.nickname));
  }
}
