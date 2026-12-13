// Final running order for the party (organizers' request, 13 Dec):
//  - opens with “2026: รอด 100% พลังเหลือ 0%” + “แต่วันนี้มาเติมพลังกัน …”; LINE Awards hidden
//  - hidden (kept, can be shown again in Admin): "ทั้งปีพวกเราประชุมกันไป ??? ชั่วโมง", "ส่งนัดประชุมมากที่สุด",
//    "โมเมนต์ที่ไม่มีใครลืม", the LINE intro "SM & PMO Department" and "นักเขียนนิยายประจำกรุ๊ป"
//  - opening slide → Sustainability Spark 2027 (sp01, sp02) and น้องฟ้า (sp03) → the rest
//  - every LINE slide (ln…) at the end, just before the closing slide ("ปีหน้าแบ๊ะกันใหม่!")
import type { Slide } from "./wrapped"; // type only: this file is loaded by the unit tests as-is

// Opening slide: “2026: รอด 100% พลังเหลือ 0%” … but tonight we recharge.
export const OPENER_CAPTION = "แต่วันนี้มาเติมพลังกัน ย้อนไปดูวันวานในปีนี้พร้อมกันเลยยยยยยยยยยย";
const isOpener = (s: Slide) => /รอด 100%/.test(s.title);

const HIDE_IDS = new Set(["w02", "w03", "w04", "w07", "ln01", "ln14", "ln15", "ln16"]); // ln15: Top 5 คำตอบยอดฮิต, ln16: LINE Awards // w04: old Top Word, replaced by the stickers slide
const HIDE_TEXT = [/ทั้งปีพวกเราประชุมกันไป/, /ส่งนัดประชุมมากที่สุด/, /โมเมนต์ที่ไม่มีใครลืม/, /^SM & PMO Department$/, /นักเขียนนิยายประจำกรุ๊ป/];
const EARLY = ["sp01", "sp02", "sp03"];
// The show ends on a big “ขอบคุณตัวปังทุกคน” over everyone's faces (the old title moves to the caption).
export const CLOSING_TITLE = "ขอบคุณตัวปังทุกคน";
const closing = (s: Slide): Slide => (s.title === CLOSING_TITLE ? s : { ...s, kicker: "", title: CLOSING_TITLE, caption: s.title.replace(/\n/g, " ") || s.caption });

export function finalOrder(input: Slide[]): Slide[] {
  let slides = input;
  if (!slides.some(isOpener)) slides = [{ id: "c01", template: "intro", theme: 7, hidden: false, kicker: "บขย. Corporate Wrapped", title: "2026: รอด 100% พลังเหลือ 0%", stat: "", statLabel: "", caption: OPENER_CAPTION, image: null, memberIds: [], items: [] }, ...slides];
  const hide = (s: Slide) => HIDE_IDS.has(s.id) || HIDE_TEXT.some(r => r.test(s.kicker) || r.test(s.title));
  const all = slides.map(s => (isOpener(s) ? { ...s, hidden: false, caption: OPENER_CAPTION } : hide(s) ? { ...s, hidden: true } : s));
  const isLine = (s: Slide) => s.id.startsWith("ln");
  const outro = all.filter(s => s.template === "outro" && !isLine(s)).map(closing);
  const rest = all.filter(s => !(s.template === "outro" && !isLine(s)));
  const early = EARLY.map(id => rest.find(s => s.id === id)).filter((s): s is Slide => !!s);
  const line = rest.filter(s => isLine(s) && !early.includes(s));
  const middle = rest.filter(s => !isLine(s) && !early.includes(s));
  // “รอด 100% พลังเหลือ 0%” opens the show; any other opening slide is hidden (kept in Admin)
  const k = middle.findIndex(isOpener);
  const opening = middle.splice(k, 1);
  const others = middle.map(s => (s.template === "intro" && !s.hidden ? { ...s, hidden: true } : s));
  return [...opening, ...early, ...others, ...line, ...outro];
}
