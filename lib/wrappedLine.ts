// บขย. Wrapped from the team's LINE group "SM & PMO Department" (5 Jun – 4 Dec 2026, 1,829 messages).
// Only counts and nicknames are kept here, no message text (the repo is public). Slide ids start with "ln".
// Sample messages for the LINE-style "chat" slides are imported privately in Admin (JSON import).
import { blankSlide, type ListItem, type Slide, type Template } from "./wrapped";

type Extra = Partial<Slide> & { people?: string[] };

export function linePack(idOf: (nickname: string) => string | undefined): Slide[] {
  const s = (n: number, template: Template, theme: number, f: Extra): Slide => {
    const { people = [], ...rest } = f;
    return { ...blankSlide(template, "ln" + String(n).padStart(2, "0"), theme), ...rest, memberIds: people.map(idOf).filter((x): x is string => !!x) };
  };
  const it = (title: string, sub = ""): ListItem => ({ title, sub, image: null });
  return [
    s(1, "intro", 7, { kicker: "Wrapped จากกรุ๊ป LINE", title: "SM & PMO Department", caption: "5 มิ.ย. – 4 ธ.ค. 2026 · ทุกข้อความถูกนับแล้ว" }),
    s(2, "number", 6, { kicker: "ปีนี้กรุ๊ปเราคุยกันไป", stat: "1,829", statLabel: "ข้อความ", caption: "ใน 118 วัน · รูป 406 รูป · สติกเกอร์ 210 ตัว" }),
    s(3, "award", 0, { kicker: "ตัวพ่อแห่งกรุ๊ปไลน์", stat: "369", statLabel: "ข้อความ", caption: "แชร์ลิงก์อีก 30 ลิงก์ ถามคำถามอีก 26 ข้อ", people: ["เติ้ล"] }),
    s(4, "award", 5, { kicker: "ช่างภาพประจำกรุ๊ป", stat: "74", statLabel: "รูป", caption: "ไม่มีรูป = ไม่ได้ไป", people: ["เติ้ล"] }),
    s(5, "award", 3, { kicker: "ราชาสติกเกอร์", stat: "53", statLabel: "สติกเกอร์", caption: "ตอบด้วยสติกเกอร์ ประหยัดคำพูด แต่ไม่ประหยัดความน่ารัก", people: ["ไต้ฝุ่น"] }),
    s(6, "award", 4, { kicker: "นกฮูกแห่ง บขย.", stat: "02:11", statLabel: "น. ข้อความดึกที่สุด", caption: "คืนวันที่ 25 ก.ย. ทริปเชียงใหม่ ยังไม่นอน", people: ["อลัน"] }),
    s(7, "award", 8, { kicker: "นกตื่นเช้า", stat: "06:17", statLabel: "น. ข้อความเช้าที่สุด", caption: "กรุ๊ปยังไม่ตื่น แต่พี่ตื่นแล้ว", people: ["เติ้ล"] }),
    s(8, "sentence", 6, { kicker: "ปีนี้มีคนกด", title: "“ยกเลิกข้อความ” ไปทั้งหมด", stat: "30", statLabel: "ครั้ง", caption: "แชมป์คือ อลัน 19 ครั้ง · พิมพ์แล้วคิดใหม่ คิดแล้วลบอีก" }),
    s(9, "sentence", 7, { kicker: "ปีนี้กรุ๊ปเรา", title: "หัวเราะ 555 ไปทั้งหมด", stat: "52", statLabel: "ครั้ง", caption: "แชมป์ขำง่าย: อลัน 13 ครั้ง · ไต้ฝุ่นตามมาติดๆ 12 ครั้ง" }),
    s(10, "sentence", 8, { kicker: "ปีนี้กรุ๊ปเรา", title: "พิมพ์ “ขอบคุณ” ไปทั้งหมด", stat: "112", statLabel: "ครั้ง", caption: "คนขอบคุณเยอะที่สุด: พี่เก๋ 19 ครั้ง" }),
    s(11, "sentence", 2, { kicker: "วันที่แชทเดือดที่สุด", title: "24 ก.ย. · Town Hall เชียงใหม่", stat: "111", statLabel: "ข้อความ", caption: "เครื่องลง รอกระเป๋า แวะร้านกาแฟ ครบทุกฟีล" }),
    s(12, "sentence", 0, { kicker: "กรุ๊ปคึกที่สุดตอน", title: "9 โมงเช้า วันศุกร์", stat: "414", statLabel: "ข้อความในวันศุกร์", caption: "ศุกร์นี้ขอเคลียร์ให้จบก่อนเลิกงาน" }),
    s(13, "sentence", 4, { kicker: "@All ถูกเรียกไป", stat: "49", statLabel: "ครั้ง", caption: "คนที่กด @ บ่อยที่สุด: เติ้ล 40 ครั้ง" }),
    s(14, "award", 1, { kicker: "นักเขียนนิยายประจำกรุ๊ป", stat: "1,400", statLabel: "ตัวอักษรในข้อความเดียว", caption: "ยาวกว่าอีเมลประจำปี", people: ["พัตเตอร์"] }),
    s(15, "phrases", 7, { kicker: "ข้อความสั้นที่ส่งซ้ำมากที่สุดในกรุ๊ป", title: "Top 5 คำตอบยอดฮิต", items: [it("ขอบคุณครับ", "9 ครั้ง"), it("5555", "ขำแบบมาตรฐาน"), it("ขอบคุณค่า", "4 ครั้ง"), it("Done ka · Done kub", "งานเสร็จ ไม่ต้องพูดเยอะ"), it("เรียบร้อยครับ", "3 ครั้ง")] }),
    s(16, "awards", 3, { kicker: "รางวัลจากกรุ๊ป SM & PMO", title: "LINE Awards", items: [it("สายแชร์ลิงก์", "เติ้ล · 30 ลิงก์"), it("สายแชทวันหยุด", "เติ้ล · 71 ข้อความเสาร์-อาทิตย์"), it("สายขอบคุณ", "พี่เก๋ · 19 ครั้ง"), it("สายคุยเรื่องกิน", "เติ้ล · 10 ข้อความ"), it("สาย 555", "อลัน · 13 ครั้ง")] }),
  ];
}


// Add the LINE slides that are missing (optionally only some ids): after the last LINE slide already
// in the deck, else just before the closing slide (or at the end).
export function withLinePack(slides: Slide[], idOf: (nickname: string) => string | undefined, only?: (id: string) => boolean): Slide[] {
  const have = new Set(slides.map(x => x.id));
  const pack = linePack(idOf).filter(x => !have.has(x.id) && (!only || only(x.id)));
  if (!pack.length) return slides;
  let at = -1;
  slides.forEach((x, k) => { if (x.id.startsWith("ln")) at = k; });
  const end = at >= 0 ? at + 1 : slides.length && slides[slides.length - 1].template === "outro" ? slides.length - 1 : slides.length;
  return [...slides.slice(0, end), ...pack, ...slides.slice(end)];
}
