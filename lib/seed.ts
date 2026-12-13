// Seed data and the bundled art library. Everything here can be changed later in /admin.

export type LibraryItem = { id: string; photo: string; character: string | null; costume: string };

// One entry per reference photo that was sent. `character` is the costume portrait made from
// that photo; null means it has not been made yet (the site then shows the real photo in a
// costume frame). Which photo belongs to which member is matched by an organizer in /admin.
export const LIBRARY: LibraryItem[] = [
  { id: "s01", photo: "/art/photos/p01.jpg", character: "/art/characters/c01.jpg", costume: "พ่อมด" },
  { id: "s02", photo: "/art/photos/p02.jpg", character: "/art/characters/c02.jpg", costume: "พิธีกรเกมโชว์" },
  { id: "s03", photo: "/art/photos/p03.jpg", character: "/art/characters/c03.jpg", costume: "พ่อครัว" },
  { id: "s04", photo: "/art/photos/p04.jpg", character: "/art/characters/c04.jpg", costume: "พ่อค้าตลาดน้ำ" },
  { id: "s05", photo: "/art/photos/p05.jpg", character: "/art/characters/c05.jpg", costume: "พยาบาล" },
  { id: "s06", photo: "/art/photos/p06.jpg", character: "/art/characters/c06.jpg", costume: "พระเอกลิเก" },
  { id: "s07", photo: "/art/photos/p07.jpg", character: "/art/characters/c07.jpg", costume: "พนักงานดับเพลิง" },
  { id: "s08", photo: "/art/photos/p08.jpg", character: "/art/characters/c08.jpg", costume: "พรรณไม้" },
  { id: "s09", photo: "/art/photos/p09.jpg", character: "/art/characters/c09.jpg", costume: "พ่อบ้าน" },
  { id: "s10", photo: "/art/photos/p10.jpg", character: "/art/characters/c10.jpg", costume: "พนักงานต้อนรับบนเครื่องบิน" },
  { id: "s11", photo: "/art/photos/p11.jpg", character: "/art/characters/c11.jpg", costume: "พรานป่า" },
  { id: "s12", photo: "/art/photos/p12.jpg", character: "/art/characters/c12.jpg", costume: "พญานาค" },
  { id: "s13", photo: "/art/photos/p13.jpg", character: "/art/characters/c13.jpg", costume: "พิซซ่า" },
  { id: "s14", photo: "/art/photos/p14.jpg", character: "/art/characters/c14.jpg", costume: "พริก" },
  { id: "s15", photo: "/art/photos/p15.jpg", character: "/art/characters/c15.jpg", costume: "พนักงานพร้อมพัก" },
  { id: "s16", photo: "/art/photos/p16.jpg", character: "/art/characters/c16.jpg", costume: "พนักงานส่งพัสดุ" },
  { id: "s17", photo: "/art/photos/p17.jpg", character: "/art/characters/c17.jpg", costume: "พ่อค้าแพะ" },
  { id: "s18", photo: "/art/photos/p18.jpg", character: "/art/characters/c18.jpg", costume: "แพนด้า" },
  { id: "s19", photo: "/art/photos/p19.jpg", character: "/art/characters/c19.jpg", costume: "พ่อครัว" },
  // Second set of costumes (3 Dec 2026). Same photo numbers; files in /art/characters/v2/.
  { id: "v17", photo: "/art/photos/p17.jpg", character: "/art/characters/v2/c17.jpg", costume: "ร็อกสตาร์ (พี่เสก)" },
  { id: "v16", photo: "/art/photos/p16.jpg", character: "/art/characters/v2/c16.jpg", costume: "พระถังซัมจั๋ง" },
  { id: "v10", photo: "/art/photos/p10.jpg", character: "/art/characters/v2/c10.jpg", costume: "พยาบาล" },
  { id: "v06", photo: "/art/photos/p06.jpg", character: "/art/characters/v2/c06.jpg", costume: "โพไซดอน" },
  { id: "v07", photo: "/art/photos/p07.jpg", character: "/art/characters/v2/c07.jpg", costume: "แพะ" },
  { id: "v12", photo: "/art/photos/p12.jpg", character: "/art/characters/v2/c12.jpg", costume: "พยากรณ์อากาศ" },
  { id: "v08", photo: "/art/photos/p08.jpg", character: "/art/characters/v2/c08.jpg", costume: "พจมาน" },
  { id: "v02", photo: "/art/photos/p02.jpg", character: "/art/characters/v2/c02.jpg", costume: "ผู้พิพากษา" },
  { id: "v14", photo: "/art/photos/p14.jpg", character: "/art/characters/v2/c14.jpg", costume: "พาวเวอร์พัฟเกิร์ล (ชมพู)" },
  { id: "v11", photo: "/art/photos/p11.jpg", character: "/art/characters/v2/c11.jpg", costume: "พิลาทิส" },
  { id: "v13", photo: "/art/photos/p13.jpg", character: "/art/characters/v2/c13.jpg", costume: "พาวเวอร์พัฟเกิร์ล (ฟ้า)" },
  { id: "v04", photo: "/art/photos/p04.jpg", character: "/art/characters/v2/c04.jpg", costume: "เพนกวิน" },
  { id: "v05", photo: "/art/photos/p05.jpg", character: "/art/characters/v2/c05.jpg", costume: "พริตตี้มอเตอร์โชว์" },
  { id: "v09", photo: "/art/photos/p09.jpg", character: "/art/characters/v2/c09.jpg", costume: "นักร้องเพื่อชีวิต (พงษ์สิทธิ์)" },
  { id: "v01", photo: "/art/photos/p01.jpg", character: "/art/characters/v2/c01.jpg", costume: "พาวเวอร์พัฟเกิร์ล (เขียว)" },
  { id: "v15", photo: "/art/photos/p15.jpg", character: "/art/characters/v2/c15.jpg", costume: "พญานาค" },
  { id: "v18", photo: "/art/photos/p18.jpg", character: "/art/characters/v2/c18.jpg", costume: "พะยูน" },
  { id: "v19", photo: "/art/photos/p19.jpg", character: "/art/characters/v2/c19.jpg", costume: "พระเอกลิเก" },
  // Third set (3 Dec 2026), made from clearer face photos in art-sources/. Files in /art/characters/v3/.
  { id: "w11", photo: "/art/photos/p11.jpg", character: "/art/characters/v3/c11.jpg", costume: "แพทย์" },
  { id: "w13", photo: "/art/photos/p13.jpg", character: "/art/characters/v3/c13.jpg", costume: "พระแม่กวนอิม" },
  { id: "w01", photo: "/art/photos/p01.jpg", character: "/art/characters/v3/c01.jpg", costume: "พม่า โป๊ะทานาคา" },
];

// Who wears which costume portrait, and their character names (second set, 3 Dec 2026).
// Shown as "พ. " + character + nickname, e.g. "พ. พี่เสกเก๋". The first set (c01–c19) is kept
// in LIBRARY and listed in CAST.md. The live database gets this set through the "new-cast"
// migration in lib/db.ts.
export const SEED_MEMBERS: { nickname: string; character: string; art: string | null }[] = [
  { nickname: "เก๋", character: "พี่เสก", art: "/art/characters/v2/c17.jpg" },
  { nickname: "เติ้ล", character: "พระถังซัมจั๋ง", art: "/art/characters/v2/c16.jpg" },
  { nickname: "แตง", character: "พยาบาล", art: "/art/characters/v2/c10.jpg" },
  { nickname: "ทวน", character: "โพไซดอน", art: "/art/characters/v2/c06.jpg" },
  { nickname: "ไต้ฝุ่น", character: "แพะ", art: "/art/characters/v2/c07.jpg" },
  { nickname: "พฤกษ์", character: "พยากรณ์อากาศ", art: "/art/characters/v2/c12.jpg" },
  { nickname: "ปลา", character: "พจมาน", art: "/art/characters/v2/c08.jpg" },
  { nickname: "ตัง", character: "พิพากษา", art: "/art/characters/v2/c02.jpg" },
  { nickname: "เมษ์", character: "พาวเวอร์พัฟเกิร์ล", art: "/art/characters/v2/c14.jpg" },
  { nickname: "แนน", character: "แพทย์", art: "/art/characters/v3/c11.jpg" },
  { nickname: "อุ่น", character: "พระแม่กวนอิม", art: "/art/characters/v3/c13.jpg" },
  { nickname: "อลัน", character: "เพนกวิน", art: "/art/characters/v2/c04.jpg" },
  { nickname: "วัลย์", character: "พริตตี้", art: "/art/characters/v2/c05.jpg" },
  { nickname: "ปั้น", character: "พงษ์สิทธิ์ คำภีร์", art: "/art/characters/v2/c09.jpg" },
  { nickname: "พัตเตอร์", character: "พม่า", art: "/art/characters/v3/c01.jpg" },
  { nickname: "อ้อน", character: "พญานาค", art: "/art/characters/v2/c15.jpg" },
  { nickname: "ฟ้า", character: "พะยูน", art: "/art/characters/v2/c18.jpg" },
  { nickname: "ฟิว", character: "พระเอกลิเก", art: "/art/characters/v2/c19.jpg" },
];

export type ScheduleItem = { time: string; title: string; scene: "travel" | "dress" | "mission" | "temple" | "meeting" | "break" | "opening" | "dinner" | "party" };
export type Activity = { key: "goat" | "costume" | "lucky" | "games" | "gift"; title: string; body: string; items?: string[]; hidden?: boolean };

export type EventSettings = {
  dateText: string;
  venue: string;
  venueUrl: string; // map link for the venue (empty: no link)
  venuePhoto: string; // photo of the venue (empty: none)
  announcement: string;
  schedule: ScheduleItem[];
  activities: Activity[];
  rules: string[];
  minGift: number;
  giftExamples: string[];
  closeAtText: string;
  images: Record<string, string>; // optional overrides for page illustrations (asset urls)
};

export const DEFAULT_EVENT: EventSettings = {
  dateText: "14 ธันวาคม 2569",
  venue: "Singkaln Isan Izakaya อารีย์",
  venueUrl: "https://share.google/q1h77PJa9rMVBTwWS",
  venuePhoto: "/art/venue.jpg",
  announcement: "ปีนี้แพะแบ๊ะๆ! แต่งตัวธีม พ. มาให้สุด เตรียมของขวัญ พ. ไว้แลก แล้วมาลุ้นรางวัลด้วยกัน",
  schedule: [
    { time: "12.00 น.", title: "นัดขึ้นรถตู้ ณ ลานเข็มทิศ ปตท.", scene: "travel" },
    { time: "13.00 น.", title: "พบกันที่วัดอรุณ และเปลี่ยนชุดไทย ณ ร้าน TBC", scene: "dress" },
    { time: "13.30 น.", title: "เดินชมวัดอรุณ และทำ Mission พิเศษ", scene: "mission" },
    { time: "14.00 น.", title: "เปลี่ยนและคืนชุดไทย", scene: "dress" },
    { time: "14.30 น.", title: "ข้ามฟากไปท่าเตียน เดินชมย่านเมืองเก่า และสักการะพระที่วัดโพธิ์", scene: "temple" },
    { time: "16.00 น.", title: "เดินทางไปอารีย์", scene: "travel" },
    { time: "17.00 น.", title: "ประชุมฝ่าย ณ ร้าน Singkaln Isan Izakaya อารีย์", scene: "meeting" },
    { time: "18.00 น.", title: "รับประทานอาหาร และเริ่มกิจกรรมสานสัมพันธ์", scene: "opening" },
  ],
  activities: [
    { key: "goat", title: "Mission 1 · เกมจับแพะ", body: "มีแพะแฝงตัวอยู่ในหมู่เรา แต่ละตัวมีภารกิจลับ เปิดการ์ดดูบทบาทของคุณ เนียนให้สุด แล้ววันงานมาโหวตจับแพะกัน" },
    {
      key: "costume",
      title: "Mission 2 · Chud Thai",
      body: "ระหว่างเดินชมวัดอรุณ ให้แต่ละทีมแพะถ่ายรูปทีมในชุดไทย ธีม “ความงามที่จับต้องไม่ได้” และต้องสื่อถึงชื่อทีมของตัวเอง (กติกาและคะแนนพิเศษเปิดวันงาน)",
    },
    { key: "lucky", title: "Mission 3 · Lucky Draw", body: "ลุ้นรางวัลสุดพิเศษจากพี่ๆ สุดน่ารัก" },
    {
      key: "games",
      title: "เกมสานสามัคคี",
      hidden: true, // not announced yet
      body: "4 ส่วนงานแข่งกันแบบไม่มีใครยอมใคร",
      items: ["Horse Racing — เกมแข่งม้า", "Doraemon Card Game — เกมการ์ดโดราเอมอน", "SPARK Racing Challenge — เกมขับรถ"],
    },
    { key: "gift", title: "Mission 4 · Gift Exchange", body: "จับฉลากแลกของขวัญธีม พ. ทุกคนจะได้ชื่อผู้รับของขวัญของตัวเองแบบลับเฉพาะ" },
  ],
  rules: [
    "ของขวัญมูลค่าไม่ต่ำกว่า {min} บาท",
    "ของขวัญต้องขึ้นต้นด้วย พ.",
    "เก็บชื่อผู้รับเป็นความลับจนถึงวันงาน",
  ],
  minGift: 500,
  giftExamples: ["พัดลม", "พาวเวอร์แบงก์", "พรม", "พันธุ์ไม้", "พิซซ่า", "พวงกุญแจ", "พระเครื่อง", "พาไปพักผ่อน (Travel Voucher)"],
  closeAtText: "ปิดรับสมัคร 12 ธันวาคม 2569",
  images: {},
};

export const SEED_BUDGET = [
  { kind: "income", label: "ผจ.บขย.", amount: 15000 },
  { kind: "income", label: "ผจก.ส่วน 4 ท่าน × 5,000", amount: 20000 },
  { kind: "plan", label: "สถานที่และอาหาร", amount: 15000 },
  { kind: "plan", label: "Lucky Draw", amount: 15000 },
  { kind: "plan", label: "Best Costume", amount: 3000 },
  { kind: "plan", label: "เกมสานสามัคคี", amount: 2000 },
] as const;
