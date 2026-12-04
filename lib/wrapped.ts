// บขย. Wrapped 2026: an animated year-in-review deck shown on the big screen at the party
// (/presentation). The organizers fill the slides in /admin → "Wrapped 2026". Stored in meta/wrapped.

export const TEMPLATES = {
  intro: { label: "เปิดเรื่อง", hint: "ชื่อโชว์ใหญ่ๆ เปิดการนำเสนอ" },
  topword: { label: "Top Word (คำติดปาก)", hint: "คำโชว์ใหญ่ + ตัวเลข เช่น “ได้ค่ะ…” พูดไป 1,420 ครั้ง" },
  toplist: { label: "Top 5 (ลิสต์อันดับ)", hint: "ลิสต์ 5 อันดับ ไล่ขนาดเล็กลง เช่น เพลงประจำปี = นาฬิกาปลุก" },
  award: { label: "รางวัล (ใคร…มากที่สุด)", hint: "เผยตัวผู้ชนะ + ตัวเลขนับขึ้น เช่น ส่งนัดประชุมมากที่สุด" },
  quote: { label: "คำพูดโก๊ะ", hint: "คำพูดเด็ดของเพื่อนพนักงาน พร้อมรูปคนพูด" },
  number: { label: "ตัวเลขใหญ่", hint: "ตัวเลขเดียวเต็มจอ เช่น ชั่วโมงประชุมรวมทั้งปี" },
  photo: { label: "ภาพแห่งปี", hint: "รูปเต็มๆ พร้อมคำบรรยาย" },
  outro: { label: "ปิดท้าย", hint: "รวมทุกคนที่ได้รางวัล + คำขอบคุณ" },
} as const;
export type Template = keyof typeof TEMPLATES;
export const isTemplate = (v: unknown): v is Template => typeof v === "string" && v in TEMPLATES;

// Colour moods: three blob colours over a dark base.
export const THEMES = [
  { name: "เขียวมิ้นต์", base: "#0c0c14", a: "#1ed760", b: "#7c3aed", c: "#f9e04b", ink: "#7dffb0" },
  { name: "ชมพูพีช", base: "#1a0710", a: "#ff4f8b", b: "#ff9b54", c: "#6c2bd9", ink: "#ffb3cf" },
  { name: "ฟ้าไฟฟ้า", base: "#06101e", a: "#2d7dff", b: "#39e5ff", c: "#c03bff", ink: "#9fe2ff" },
  { name: "ทองแพะ", base: "#160b02", a: "#ffcf3f", b: "#ff5f2e", c: "#ff2e88", ink: "#ffe07a" },
  { name: "ม่วงราตรี", base: "#0f0622", a: "#a64dff", b: "#ff2e88", c: "#3fe0c5", ink: "#d9b3ff" },
  { name: "ส้มมะนาว", base: "#0d1204", a: "#c6ff3d", b: "#ff7a1a", c: "#14b8a6", ink: "#e3ff8f" },
] as const;

export type ListItem = { title: string; sub: string; image: string | null };
export type Slide = {
  id: string;
  template: Template;
  theme: number;
  hidden: boolean;
  kicker: string;   // small heading, e.g. "Top Word" / "รางวัล" / category name
  title: string;    // the big text (word, quote, list header…)
  stat: string;     // number to count up, e.g. "1,420"
  statLabel: string; // unit after the number, e.g. "ครั้งในปีนี้"
  caption: string;  // the joke line under it
  image: string | null;
  memberIds: string[];
  items: ListItem[];
};
export type Wrapped = { slides: Slide[]; open: boolean };

export const MAX_SLIDES = 40;

export function blankSlide(template: Template, id: string, theme = 0): Slide {
  return { id, template, theme, hidden: false, kicker: "", title: "", stat: "", statLabel: "", caption: "", image: null, memberIds: [], items: [] };
}

// Example deck so the organizers see every template; "???" marks numbers still to be filled.
export function starterSlides(): Slide[] {
  const s = (id: string, template: Template, theme: number, f: Partial<Slide>): Slide => ({ ...blankSlide(template, id, theme), ...f });
  return [
    s("w01", "intro", 4, { kicker: "บขย. Wrapped", title: "ปี 2026 ของพวกเรา", caption: "ย้อนดูปีที่ผ่านมา แบบที่ไม่มีใครอยากให้ย้อน" }),
    s("w02", "number", 2, { kicker: "ทั้งปีพวกเราประชุมกันไป", stat: "???", statLabel: "ชั่วโมง", caption: "ถ้าเอาไปนอน ก็คงได้นอนครบทุกคน" }),
    s("w03", "award", 0, { kicker: "ส่งนัดประชุมมากที่สุด", stat: "???", statLabel: "นัด", caption: "ปฏิทินทุกคนเป็นของคุณ" }),
    s("w04", "topword", 0, { kicker: "Top Word", title: "ได้ค่ะ…", stat: "???", statLabel: "ครั้งในปีนี้", caption: "พร้อมกับน้ำตาอีกเท่านั้นรอบ" }),
    s("w05", "toplist", 1, {
      kicker: "เพลงที่ฟังบ่อยที่สุดของ บขย.", title: "My Top Songs",
      items: [
        { title: "Alarm 1 (6:00 AM)", sub: "นาฬิกาปลุก", image: null },
        { title: "Alarm 2 (6:03 AM)", sub: "นาฬิกาปลุก", image: null },
        { title: "เสียงแจ้งเตือน Teams", sub: "Microsoft", image: null },
        { title: "“เข้าประชุมได้ไหมคะ”", sub: "เสียงในหัว", image: null },
        { title: "Alarm 5 (6:15 AM)", sub: "นาฬิกาปลุก", image: null },
      ],
    }),
    s("w06", "quote", 3, { title: "เดี๋ยวขอเช็กก่อนนะคะ", caption: "ผ่านไป 3 เดือน ยังเช็กอยู่" }),
    s("w07", "photo", 5, { kicker: "ภาพแห่งปี", title: "โมเมนต์ที่ไม่มีใครลืม", caption: "ใส่ภาพเด็ดของปีได้ที่หน้า Admin" }),
    s("w08", "outro", 4, { kicker: "ขอบคุณทุกคน", title: "ปีหน้าแบ๊ะกันใหม่!", caption: "บขย. Wrapped 2026" }),
  ];
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const IMG = /^(\/art\/[a-z0-9/_-]+\.(jpg|jpeg|png|webp)|\/api\/assets\/[0-9a-f-]{36})$/i;
const img = (v: unknown) => (typeof v === "string" && IMG.test(v) ? v : null);

// Cleans whatever the admin form sends. Unknown members/images are dropped, text is capped.
export function cleanSlides(input: unknown, memberIds: Set<string>): Slide[] {
  if (!Array.isArray(input)) throw new Error("รูปแบบสไลด์ไม่ถูกต้อง");
  if (input.length > MAX_SLIDES) throw new Error(`ใส่ได้ไม่เกิน ${MAX_SLIDES} สไลด์`);
  const seen = new Set<string>();
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    let id = str(r.id, 40).replace(/[^a-z0-9_-]/gi, "") || "s" + i;
    while (seen.has(id)) id += "x";
    seen.add(id);
    const theme = Number(r.theme);
    return {
      id,
      template: isTemplate(r.template) ? r.template : "topword",
      theme: Number.isInteger(theme) && theme >= 0 && theme < THEMES.length ? theme : 0,
      hidden: r.hidden === true,
      kicker: str(r.kicker, 80),
      title: str(r.title, 160),
      stat: str(r.stat, 24),
      statLabel: str(r.statLabel, 60),
      caption: str(r.caption, 240),
      image: img(r.image),
      memberIds: (Array.isArray(r.memberIds) ? r.memberIds : []).filter((m): m is string => typeof m === "string" && memberIds.has(m)).slice(0, 12),
      items: (Array.isArray(r.items) ? r.items : []).slice(0, 5).map(it => {
        const o = (it ?? {}) as Record<string, unknown>;
        return { title: str(o.title, 80), sub: str(o.sub, 80), image: img(o.image) };
      }),
    };
  });
}

// "1,420" → 1420 for the count-up; anything that is not a plain number is shown as typed.
export function statNumber(s: string): number | null {
  if (!/^\d[\d,]*(\.\d+)?$/.test(s)) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}
