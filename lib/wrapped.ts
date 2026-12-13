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
  sentence: { label: "ประโยค + ตัวเลข", hint: "เช่น “ปีนี้คุณดื่มกาแฟไปทั้งหมด” 312 แก้ว แล้วต่อด้วยมุกปิดท้าย" },
  phrases: { label: "Top 5 คำฮิต (กล่องเรืองแสง)", hint: "5 วลีติดปากในกล่องนีออน เช่น ได้ยินเสียงไหมคะ" },
  awards: { label: "รางวัลแห่งปี (หลายรางวัล)", hint: "รายชื่อรางวัลขำๆ เผยทีละบรรทัด เช่น MVP of the Year: คนที่รับจบทุกงาน" },
  chat: { label: "แชท LINE (ข้อความเด้งทีละอัน)", hint: "ข้อความเด้งขึ้นทีละบับเบิลแบบห้องแชท LINE · ใส่ชื่อคนส่ง · เวลา ในบรรทัดรอง" },
  song: { label: "เพลงที่ฟังมากที่สุด (ปกอัลบั้ม)", hint: "ปกอัลบั้ม + แผ่นเสียง เช่น #1 เสียงเรียกเข้า Teams" },
  stickers: { label: "สติกเกอร์ / GIF (ภาพใหญ่เรียงกัน)", hint: "ภาพใหญ่ 1–4 ภาพ เด้งขึ้นทีละภาพ เช่น สติกเกอร์ไลน์ที่ทำงานหนักที่สุด (อัปโหลด GIF ได้)" },
  bars: { label: "กราฟแท่ง (สถิติหลายหมวด)", hint: "แท่งยาวตามตัวเลขแรกในบรรทัดรอง เช่น “52.3 ชม. · 38 นัด” สูงสุด 10 แถว" },
  cover: { label: "หน้าปก (ประชุม)", hint: "ชื่อการประชุมตัวใหญ่ + รูปประธาน เช่น ประชุมฝ่าย บขย. · ประธาน พี่เก๋" },
  notice: { label: "เรื่องแจ้งเพื่อทราบ", hint: "หัวข้อ + รูปผู้แจ้ง + หัวข้อย่อยเผยทีละข้อ เช่น ประธานแจ้งเพื่อทราบ" },
  section: { label: "หน้าคั่นวาระ + ลิงก์เว็บ", hint: "หน้าคั่น เช่น วาระที่ 3.1 ประกาศรางวัลชุดไทย · ใส่ลิงก์หน้าเว็บที่จะเปิดต่อ (กดได้ทั้งบนจอและใน PowerPoint)" },
  team: { label: "ทีม: Progress + แผนปีหน้า", hint: "ชื่อทีม + รูปสมาชิก · ซ้าย Progress ปีนี้ · ขวา แผนปีหน้า (อย่างละ 6 ข้อ)" },
  outro: { label: "ปิดท้าย", hint: "รวมทุกคนที่ได้รางวัล + คำขอบคุณ" },
} as const;
export type Template = keyof typeof TEMPLATES;
export const isTemplate = (v: unknown): v is Template => typeof v === "string" && v in TEMPLATES;

// Colour moods: three blob colours over a dark base. "rings" adds neon rainbow arcs (corporate-wrapped look).
export type Theme = { name: string; base: string; a: string; b: string; c: string; ink: string; rings?: boolean };
export const THEMES: Theme[] = [
  { name: "เขียวมิ้นต์", base: "#0c0c14", a: "#1ed760", b: "#7c3aed", c: "#f9e04b", ink: "#7dffb0" },
  { name: "ชมพูพีช", base: "#1a0710", a: "#ff4f8b", b: "#ff9b54", c: "#6c2bd9", ink: "#ffb3cf" },
  { name: "ฟ้าไฟฟ้า", base: "#06101e", a: "#2d7dff", b: "#39e5ff", c: "#c03bff", ink: "#9fe2ff" },
  { name: "ทองแพะ", base: "#160b02", a: "#ffcf3f", b: "#ff5f2e", c: "#ff2e88", ink: "#ffe07a" },
  { name: "ม่วงราตรี", base: "#0f0622", a: "#a64dff", b: "#ff2e88", c: "#3fe0c5", ink: "#d9b3ff" },
  { name: "ส้มมะนาว", base: "#0d1204", a: "#c6ff3d", b: "#ff7a1a", c: "#14b8a6", ink: "#e3ff8f" },
  { name: "รุ้งนีออน (ม่วง)", base: "#1b1b20", a: "#7c5cff", b: "#9be15d", c: "#ff5f6d", ink: "#a99bff", rings: true },
  { name: "รุ้งนีออน (เขียว)", base: "#1b1b20", a: "#9be15d", b: "#7c5cff", c: "#3fd0ff", ink: "#c4f25a", rings: true },
  { name: "มะนาวฟ้า", base: "#121212", a: "#c4f25a", b: "#3fe0f0", c: "#121212", ink: "#d4f75c" },
];

// audio: a short sound for this row (Top songs): the rows are then revealed one per click, last rank first,
// and each plays its sound.
export type ListItem = { title: string; sub: string; image: string | null; audio?: string | null };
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
  items2?: ListItem[]; // second list: "team" = next year's plan
};
// Sounds for the show. null = the sound files that ship with the site (public/sounds).
// bgm = background music for the whole show; music = it starts on its own; vol = music volume 0–100.
export type Sounds = { ring: string | null; ping: string | null; bgm: string | null; on: boolean; music: boolean; vol: number };
export const NO_SOUNDS: Sounds = { ring: null, ping: null, bgm: null, on: true, music: true, vol: 35 };
// Original sounds made for this site (not Microsoft's or LINE's audio).
export const DEFAULT_SOUND_FILES = { ring: "/sounds/ring-call.mp3", ping: "/sounds/ping-chat.mp3", pop: "/sounds/ping-pop.mp3", bgm: "/sounds/bgm-party.mp3" } as const;
// The site's own party loop is exactly 16 bars at 124 BPM, so it can loop without a gap.
export const DEFAULT_BGM_LOOP_SEC = (60 / 124) * 4 * 16;
export const maxItems = (t: Template) => (t === "chat" ? 8 : t === "bars" ? 10 : t === "stickers" ? 4 : t === "team" || t === "notice" ? 7 : t === "section" ? 3 : 5);
// Rows revealed one per click (each with its sound): a Top 5 list where at least one row has a sound.
export const playlistSteps = (s: Pick<Slide, "template" | "items">) =>
  s.template === "toplist" && s.items.filter(x => x.title).length > 1 ? s.items.filter(x => x.title).length : 0;
// "Hide, then reveal" (the show is a quiz): a slide first shows only its question with "???"; the next
// press reveals the answer. Lists are revealed one row per press. Returns how many presses a slide takes
// before the show moves on.
const REVEAL_ONCE = new Set<string>(["sentence", "award", "number", "topword", "quote", "bars", "stickers"]);
export function slideSteps(s: Pick<Slide, "template" | "items">): number {
  if (s.template === "toplist") return playlistSteps(s);
  if (s.template === "phrases" || s.template === "awards") return s.items.filter(x => x.title || x.sub).length;
  return REVEAL_ONCE.has(s.template) ? 1 : 0;
}
// A "sentence" slide keeps its second line in the question when that line leads into the number
// ("ปีนี้คุณ / ดื่มกาแฟไปทั้งหมด / ??? แก้ว"); otherwise the second line is the answer
// ("ประชุมที่ hot ที่สุดแห่งปี / ??? → Sustainability Spark 2027").
export const titleIsQuestion = (title: string) => !title.trim() || /(ทั้งหมด|ไป|ถูกเรียกไป)\s*$/.test(title.trim());
// Bar length for the "bars" slide: the first number in the row's second line ("52.3 ชม. · 38 นัด" → 52.3).
export const barValue = (sub: string) => { const m = sub.replace(/,/g, "").match(/\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };
export type Wrapped = { slides: Slide[]; open: boolean; sounds: Sounds };
const AUDIO = /^\/api\/assets\/[0-9a-f-]{36}$/;
export function cleanSounds(v: unknown): Sounds {
  const o = (v ?? {}) as Record<string, unknown>;
  const a = (x: unknown) => (typeof x === "string" && AUDIO.test(x) ? x : null);
  const vol = Number(o.vol);
  return { ring: a(o.ring), ping: a(o.ping), bgm: a(o.bgm), on: o.on !== false, music: o.music !== false, vol: Number.isFinite(vol) && o.vol !== null && o.vol !== "" ? Math.round(Math.min(100, Math.max(0, vol))) : NO_SOUNDS.vol };
}

export const MAX_SLIDES = 60;

export function blankSlide(template: Template, id: string, theme = 0): Slide {
  return { id, template, theme, hidden: false, kicker: "", title: "", stat: "", statLabel: "", caption: "", image: null, memberIds: [], items: [] };
}

// A Thai "corporate wrapped" deck; "???" marks numbers the team still has to find (see lib/copilot.ts).
export function corporatePack(prefix = "c"): Slide[] {
  const s = (n: number, template: Template, theme: number, f: Partial<Slide>): Slide => ({ ...blankSlide(template, prefix + String(n).padStart(2, "0"), theme), ...f });
  const it = (title: string, sub = ""): ListItem => ({ title, sub, image: null });
  return [
    s(1, "intro", 7, { kicker: "บขย. Corporate Wrapped", title: "2026: รอด 100% พลังเหลือ 0%", caption: "ขอบคุณกาแฟที่แบกหลังพวกเรามาทั้งปี" }),
    s(2, "sentence", 6, { kicker: "ปีนี้พวกเรา", title: "นั่งประชุมไปทั้งหมด", stat: "???", statLabel: "นาที", caption: "…ที่ส่งเป็นอีเมลฉบับเดียวก็ได้" }),
    s(3, "number", 6, { kicker: "อายุองค์กรของ บขย.", stat: "???", statLabel: "ปี", caption: "ประชุมใหญ่ไป ??? รอบ หลังขอลาพักร้อนแล้ว" }),
    s(4, "sentence", 8, { kicker: "ปีนี้คุณ", title: "ทำตัวยุ่งไปทั้งหมด", stat: "???", statLabel: "ชั่วโมง", caption: "สถานะ Teams แดงตลอด แต่ใจยังเขียว" }),
    s(5, "sentence", 8, { kicker: "ปีนี้คุณ", title: "“ห๊ะ” ไปทั้งหมด", stat: "???", statLabel: "ครั้ง", caption: "ได้ยินแล้ว แค่ขอเวลาประมวลผล" }),
    s(6, "sentence", 8, { kicker: "ปีนี้คุณ", title: "ดื่มกาแฟไปทั้งหมด", stat: "???", statLabel: "แก้ว", caption: "เลือดในตัวเป็นอเมริกาโน่ไปแล้วครึ่งหนึ่ง" }),
    s(7, "sentence", 8, { kicker: "ปีนี้คุณ", title: "แก้งานไปทั้งหมด", stat: "???", statLabel: "ครั้ง", caption: "final_จริง_ล่าสุด_v7_ใช้อันนี้.xlsx" }),
    s(8, "phrases", 7, {
      title: "Top 5 คำฮิตแห่งปี", kicker: "วลีที่ บขย. เปิดซ้ำมากที่สุด",
      items: [it("ได้ยินเสียงไหมคะ"), it("เห็นจอไหมคะ"), it("ขอเช็กกับทีมก่อนนะคะ"), it("งานนี้ด่วนไหมคะ"), it("ตามที่ส่งเมลไปนะคะ")],
    }),
    s(9, "sentence", 6, { kicker: "หัวหน้าชวนให้ลองใช้ AI", title: "", stat: "???", statLabel: "ครั้ง", caption: "…แต่ยืนยันว่าไม่มีใครถูกแทนที่ (เนอะ)" }),
    s(10, "song", 2, { kicker: "#1 เพลงที่ฟังมากที่สุด", title: "เสียงเรียกเข้า Teams", stat: "???", statLabel: "วันในปี 2026", caption: "ฟังครบ 100% ในเวลางาน และอีกนิดหลังเลิกงาน" }),
    s(11, "toplist", 1, {
      title: "เพลงฮิตประจำ บขย.", kicker: "เพลงที่ร้องในใจระหว่างประชุม",
      items: [it("ย้ายไม่ย้าย", "เพลงประจำคนรอคำสั่ง"), it("ว่าไงคนเก่ง", "เพลงประจำคนรับงานเพิ่ม"), it("ฉันไม่ใช่หุ่นยนต์", "เพลงประจำบ่ายวันศุกร์"), it("อยากเป็นเศรษฐี", "เพลงประจำวันก่อนเงินเดือนออก"), it("เจ้านายคะ", "เพลงประจำตอนขอลา")],
    }),
    s(12, "awards", 4, {
      title: "Corporate Awards", kicker: "รางวัลแห่งปีของ บขย.",
      items: [
        it("MVP of the Year", "คนที่รับจบทุกงาน"),
        it("Best Performance", "สถานะ Teams แดงตลอดเวลา"),
        it("Best Supporting Actor", "“รับทราบค่ะ” ทั้งที่ยังไม่เข้าใจ"),
        it("Best Picture", "วันที่ระบบล่มทั้งตึก"),
        it("Biggest Fear", "“ขอประชุมด่วนนะคะ”"),
      ],
    }),
    s(13, "outro", 7, { kicker: "ขอบคุณที่รอดมาด้วยกัน", title: "2027 แบ๊ะกันต่อ!", caption: "บขย. Corporate Wrapped 2026" }),
  ];
}

// Example deck so the organizers see every template; "???" marks numbers still to be filled.
export function starterSlides(): Slide[] {
  const s = (id: string, template: Template, theme: number, f: Partial<Slide>): Slide => ({ ...blankSlide(template, id, theme), ...f });
  const pack = corporatePack();
  return [
    pack[0],
    pack[1],
    s("w03", "award", 0, { kicker: "ส่งนัดประชุมมากที่สุด", stat: "???", statLabel: "นัด", caption: "ปฏิทินทุกคนเป็นของคุณ" }),
    s("w04", "topword", 0, { kicker: "Top Word", title: "ได้ค่ะ…", stat: "???", statLabel: "ครั้งในปีนี้", caption: "พร้อมกับน้ำตาอีกเท่านั้นรอบ" }),
    ...pack.slice(2, 11),
    s("w05", "toplist", 1, {
      kicker: "เพลงที่ฟังบ่อยที่สุดตอนเช้า", title: "My Top Songs",
      items: [
        { title: "Alarm 1 (6:00 AM)", sub: "นาฬิกาปลุก", image: null },
        { title: "Alarm 2 (6:03 AM)", sub: "นาฬิกาปลุก", image: null },
        { title: "Alarm 3 (6:06 AM)", sub: "นาฬิกาปลุก", image: null },
        { title: "Alarm 4 (6:10 AM)", sub: "นาฬิกาปลุก", image: null },
        { title: "Alarm 5 (6:15 AM)", sub: "นาฬิกาปลุก · ตื่นจริง", image: null },
      ],
    }),
    pack[11],
    s("w06", "quote", 3, { title: "เดี๋ยวขอเช็กก่อนนะคะ", caption: "ผ่านไป 3 เดือน ยังเช็กอยู่" }),
    s("w07", "photo", 5, { kicker: "ภาพแห่งปี", title: "โมเมนต์ที่ไม่มีใครลืม", caption: "ใส่ภาพเด็ดของปีได้ที่หน้า Admin" }),
    pack[12],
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
    const long = r.template === "team" || r.template === "notice" || r.template === "section";
    return {
      id,
      template: isTemplate(r.template) ? r.template : "topword",
      theme: Number.isInteger(theme) && theme >= 0 && theme < THEMES.length ? theme : 0,
      hidden: r.hidden === true,
      kicker: str(r.kicker, 80),
      title: str(r.title, 160).replace(/\r/g, ""),
      stat: str(r.stat, 24),
      statLabel: str(r.statLabel, 60),
      caption: str(r.caption, 240),
      image: img(r.image),
      memberIds: (Array.isArray(r.memberIds) ? r.memberIds : []).filter((m): m is string => typeof m === "string" && memberIds.has(m)).slice(0, 12),
      // meeting slides carry longer detail lines
      items: (Array.isArray(r.items) ? r.items : []).slice(0, maxItems(isTemplate(r.template) ? r.template : "topword")).map(it => {
        const o = (it ?? {}) as Record<string, unknown>;
        const audio = typeof o.audio === "string" && AUDIO.test(o.audio) ? o.audio : null;
        return { title: str(o.title, 80), sub: str(o.sub, long ? 160 : 80), image: img(o.image), ...(audio ? { audio } : {}) };
      }),
      ...(r.template === "team" ? { items2: (Array.isArray(r.items2) ? r.items2 : []).slice(0, maxItems("team")).map(it => {
        const o = (it ?? {}) as Record<string, unknown>;
        return { title: str(o.title, 80), sub: str(o.sub, 160), image: null };
      }) } : {}),
    };
  });
}

// "1,420" → 1420 for the count-up; anything that is not a plain number is shown as typed.
export function statNumber(s: string): number | null {
  if (!/^\d[\d,]*(\.\d+)?$/.test(s)) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}
