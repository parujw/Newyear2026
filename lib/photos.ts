// /photo: the day's montage video(s) and the photo & clip gallery, for members to watch and download.
// The organizers upload everything in Admin → ประมวลภาพ; stored in meta/photos (files in assets/…).
// No imports: unit tests load this file directly.
export type Montage = { url: string; title: string; size: number };
export type PhotoItem = { url: string; kind: "image" | "video"; caption: string };
export type Photos = { title: string; note: string; montages: Montage[]; items: PhotoItem[] };

export const PHOTO_TITLE = "ประมวลภาพ ปีใหม่ พ. แพะ แบ๊ะๆ 2027";
export const PHOTO_NOTE = "14 ธันวาคม 2569 · ChudThai at Wat Arun และปาร์ตี้ปีใหม่ บขย.";
const ASSET = /^\/api\/assets\/[0-9a-f-]{36}$/;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function cleanPhotos(raw: unknown): Photos {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
  const montages = list(r.montages)
    .filter(m => typeof m.url === "string" && ASSET.test(m.url))
    .slice(0, 10)
    .map(m => ({ url: m.url as string, title: txt(m.title, 120) || "ประมวลภาพ", size: Number.isFinite(Number(m.size)) ? Math.max(0, Math.round(Number(m.size))) : 0 }));
  const items = list(r.items)
    .filter(m => typeof m.url === "string" && ASSET.test(m.url))
    .slice(0, 600)
    .map(m => ({ url: m.url as string, kind: m.kind === "video" ? "video" as const : "image" as const, caption: txt(m.caption, 160) }));
  return { title: txt(r.title, 120) || PHOTO_TITLE, note: txt(r.note, 300) || (r.note === "" ? "" : PHOTO_NOTE), montages, items };
}
