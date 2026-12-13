// Final running order for the party (organizers' request, 13 Dec):
//  - hidden (kept, can be shown again in Admin): "ทั้งปีพวกเราประชุมกันไป ??? ชั่วโมง", "ส่งนัดประชุมมากที่สุด",
//    "โมเมนต์ที่ไม่มีใครลืม", the LINE intro "SM & PMO Department" and "นักเขียนนิยายประจำกรุ๊ป"
//  - opening slide → Sustainability Spark 2027 (sp01, sp02) and น้องฟ้า (sp03) → the rest
//  - every LINE slide (ln…) at the end, just before the closing slide ("ปีหน้าแบ๊ะกันใหม่!")
import type { Slide } from "./wrapped";

const HIDE_IDS = new Set(["w02", "w03", "w04", "w07", "ln01", "ln14"]); // w04: old Top Word, replaced by the stickers slide
const HIDE_TEXT = [/ทั้งปีพวกเราประชุมกันไป/, /ส่งนัดประชุมมากที่สุด/, /โมเมนต์ที่ไม่มีใครลืม/, /^SM & PMO Department$/, /นักเขียนนิยายประจำกรุ๊ป/];
const EARLY = ["sp01", "sp02", "sp03"];

export function finalOrder(slides: Slide[]): Slide[] {
  const hide = (s: Slide) => HIDE_IDS.has(s.id) || HIDE_TEXT.some(r => r.test(s.kicker) || r.test(s.title));
  const all = slides.map(s => (hide(s) ? { ...s, hidden: true } : s));
  const isLine = (s: Slide) => s.id.startsWith("ln");
  const outro = all.filter(s => s.template === "outro" && !isLine(s));
  const rest = all.filter(s => !outro.includes(s));
  const early = EARLY.map(id => rest.find(s => s.id === id)).filter((s): s is Slide => !!s);
  const line = rest.filter(s => isLine(s) && !early.includes(s));
  const middle = rest.filter(s => !isLine(s) && !early.includes(s));
  // the opening slide stays first (the first visible intro that is not a LINE slide)
  const k = middle.findIndex(s => s.template === "intro" && !s.hidden);
  const opening = k >= 0 ? middle.splice(k, 1) : [];
  return [...opening, ...early, ...middle, ...line, ...outro];
}
