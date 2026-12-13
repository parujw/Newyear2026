// บขย. Wrapped additions (13 Dec): the hottest meeting (Sustainability Spark 2027), the room-booking
// champion, the hardest-working LINE stickers and the new Top songs list. Slide ids start with "sp".
// Sounds and sticker GIFs are not in this public repo: the organizers upload them in Admin.
import { blankSlide, type ListItem, type Slide, type Template } from "./wrapped";

const it = (title: string, sub = ""): ListItem => ({ title, sub, image: null });

// Meetings about Spark 2027 by topic: [topic, meetings, hours]. Totals 129 meetings, 164.9 hours.
export const SPARK_TOPICS: [string, number, number][] = [
  ["PMO / ติดตามความคืบหน้า", 38, 52.3],
  ["เสวนา / สัมมนา / Spark Talk", 19, 23.0],
  ["นิทรรศการ / บูธ", 15, 18.8],
  ["จัดจ้าง / TOR / งบประมาณ / Organizer", 13, 18.0],
  ["Kick-off", 11, 12.0],
  ["PR / สื่อสาร", 6, 11.0],
  ["กิจกรรม / Concert / Edutainment / UCO", 9, 8.5],
  ["ระบบลงทะเบียน / Logistics", 7, 6.5],
  ["อื่นๆ", 11, 14.8],
];
const meetings = SPARK_TOPICS.reduce((s, t) => s + t[1], 0);
const hours = Math.round(SPARK_TOPICS.reduce((s, t) => s + t[2], 0) * 10) / 10;

export const TOP_SONGS: ListItem[] = [
  it("Alarm 1 (6:00 AM)", "นาฬิกาปลุก iPhone"),
  it("Alarm 2 (6:03 AM)", "นาฬิกาปลุก iPhone · ขออีก 3 นาที"),
  it("Microsoft Teams", "เสียง ping · มีคนทักมาแล้ว"),
  it("PTT Plc. Head Office", "เสียงพี่เก๋"),
  it("LINE โทรเข้า", "เสียงเรียกเข้า LINE"),
];

export function sparkPack(idOf: (nickname: string) => string | undefined): Slide[] {
  const s = (id: string, template: Template, theme: number, f: Partial<Slide>): Slide => ({ ...blankSlide(template, id, theme), ...f });
  const fah = idOf("ฟ้า");
  return [
    s("sp01", "sentence", 2, { kicker: "ประชุมที่ hot ที่สุดแห่งปี", title: "Sustainability Spark 2027", stat: String(meetings), statLabel: "นัด", caption: `รวม ${hours} ชั่วโมง · ห้องประชุมจำหน้าเราได้แล้ว` }),
    s("sp02", "bars", 6, { title: "Spark 2027 ประชุมเรื่องอะไรบ้าง", kicker: "ชั่วโมงประชุมแยกตามหัวข้อ", caption: `รวม ${meetings} นัด · ${hours} ชั่วโมง`,
      items: SPARK_TOPICS.map(([t, n, h]) => it(t, `${h.toFixed(1)} ชม. · ${n} นัด`)) }),
    s("sp03", "award", 0, { kicker: "จองห้องประชุม rank 1 ของ บขย.", stat: "309", statLabel: "ครั้ง", caption: "ห้องโปรด: 1-1501 (42 ครั้ง) · 3-0104 (32) · 3-0107 (29)", memberIds: fah ? [fah] : [] }),
  ];
}
export const stickerSlide = (): Slide => ({
  ...blankSlide("stickers", "sp04", 7),
  title: "สติกเกอร์ไลน์ที่ทำงานหนักที่สุด", kicker: "ส่งแทนคำพูดมาทั้งปี", caption: "ตอบแชทงานได้ โดยไม่ต้องพิมพ์สักคำ",
  items: [it("สติกเกอร์ rank 1", "ตอบได้ทุกสถานการณ์"), it("ปวดหลังคับ", "หลังเลิกประชุมยาว")],
});

// Adds the new slides once (skips ids already in the deck):
//  sp01–sp03 after “นั่งประชุมไปทั้งหมด” (c02) if it is there, else before the closing slide;
//  the sticker slide takes the place of the old Top Word slide (“…พร้อมกับน้ำตา”, w04), which is hidden, not deleted;
//  the Top songs list (w05) gets the new five songs, or a new list is added if w05 is gone.
export function withSpark(slides: Slide[], idOf: (nickname: string) => string | undefined): Slide[] {
  const have = new Set(slides.map(x => x.id));
  let out = [...slides];
  const beforeOutro = () => (out.length && out[out.length - 1].template === "outro" ? out.length - 1 : out.length);
  const insert = (at: number, add: Slide[]) => { out = [...out.slice(0, at), ...add, ...out.slice(at)]; };

  const pack = sparkPack(idOf).filter(x => !have.has(x.id));
  if (pack.length) { const c = out.findIndex(x => x.id === "c02"); insert(c >= 0 ? c + 1 : beforeOutro(), pack); }

  if (!have.has("sp04")) {
    const w = out.findIndex(x => x.id === "w04");
    if (w >= 0) { out[w] = { ...out[w], hidden: true }; insert(w + 1, [stickerSlide()]); }
    else insert(beforeOutro(), [stickerSlide()]);
  }

  const songs = out.findIndex(x => x.id === "w05");
  const head = { title: "Top Songs ของ บขย.", kicker: "เสียงที่ได้ยินบ่อยที่สุดในปีนี้" };
  if (songs >= 0) out[songs] = { ...out[songs], ...head, template: "toplist", hidden: false, items: TOP_SONGS.map(x => ({ ...x })) };
  else if (!have.has("sp05")) insert(beforeOutro(), [{ ...blankSlide("toplist", "sp05", 1), ...head, items: TOP_SONGS.map(x => ({ ...x })) }]);
  return out;
}
