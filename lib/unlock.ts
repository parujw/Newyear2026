// "รหัสปลดล็อก": to sign in, each member types the missing words (xxx) of their own famous line,
// one box per blank. No choices are given: they have to find the line themselves. The answers stay
// on the server (and in /admin so the team can help); the sign-in screen only gets the line with blanks.
// Lines are matched to members by nickname. A member without a line (added later in /admin) has no gate.
//
// Each blank lists accepted spellings; the first one is the official answer. Checking ignores spaces,
// case and a few common Thai typing differences (see norm()).

type Quiz = { text: string; answers: string[][] };

const QUIZ: Record<string, Quiz> = {
  "เก๋": { text: "มันอิ่มxxxจนล้นออกปาก xxxยังไม่ได้เลยเดี๋ยวมันไหลออกทางหู", answers: [["ความสุข"], ["นอนตะแคง"]] },
  "เติ้ล": { text: "ลิลลี่ ยูจะบังxxxทำไม We'll never know ตอนนั้นช่าหน้าตาเป็นไง ไม่มีใครทราบ เพราะลิลลี่บังxxx", answers: [["พี่"], ["พี่"]] },
  "แตง": { text: "บีโหวตคริสออกเลย แล้วให้เด็กคริสอยู่ ให้เค้าxxxเพื่ออนาคตเค้าได้มั้ยล่ะ แล้วต่อจากนี้ให้เค้าสู้เพื่อเค้าเองได้มั้ยล่ะ", answers: [["พยายาม"]] },
  "ทวน": { text: "แผนของพี่คือทำให้xxxมึน", answers: [["ชี"]] },
  "ไต้ฝุ่น": { text: "ดีใจก็xxxนี้ เสียใจก็xxxนี้", answers: [["หน้า"], ["หน้า"]] },
  "พฤกษ์": { text: "เกล้า ตลบไปข้างหลังสำหรับใส่หมวก คืนนี้ฉันมีxxx", answers: [["บิน"]] },
  "ปลา": { text: "รู้ไหม ใครฆ่าอารยา xxx ไม่ได้ฆ่า", answers: [["พยูน", "พะยูน"]] },
  "ตัง": { text: "แบงค์พันเธอมันใหญ่เท่าxxxหรอ มันใหญ่กว่าคนอื่นหรอ", answers: [["ฝาบ้าน"]] },
  "เมษ์": { text: "ฉันจะเอาxxx xxx xxx และก็xxx", answers: [["ใบนี้"], ["ใบนี้"], ["ใบนี้"], ["ใบนี้"]] },
  "แนน": { text: "xxxยิงมัน", answers: [["แคทเธอรีน", "แคทเทอรีน", "แคทรีน", "catherine"]] },
  "อุ่น": { text: "ไพลินชอบกินxxxนะคะ แล้วก็ชอบกินxxxด้วยค่ะ", answers: [["สับปะรด", "สัปปะรด", "สับปะรส"], ["กล้วย"]] },
  "อลัน": { text: "บางอย่างก็แบรนด์ บางอย่างก็xxx", answers: [["แพลตตินัม", "แพลทินัม", "แพลตินัม", "แพลตตินั่ม", "platinum"]] },
  "วัลย์": { text: "ชื่อxxxวงเศวต หรือวงสเว๊ตอะไรเนี่ย", answers: [["เรยา"]] },
  "ปั้น": { text: "xxxจะกินวันนี้ xxxเซาะมาหื้อแล้ว เอาไปแกง", answers: [["เฮา"], ["เฮา"]] },
  "พัตเตอร์": { text: "xxxก็คือxxx xxxก็คือxxx น้อยกว่าคำเดียว ก็ต่ำกว่าหนึ่งขั้น", answers: [["เฟย"], ["เฟย"], ["กุ้ยเฟย"], ["กุ้ยเฟย"]] },
  "อ้อน": { text: "พ่อแท้ ๆ ของxxxก็คือxxxเอง", answers: [["กิ๊บ", "กิ๊ฟ"], ["ป้า"]] },
  "ฟ้า": { text: "xxxอยู่ข้างพี่xxxนะคะ", answers: [["นก"], ["ตา"]] },
  "ฟิว": { text: "ตายแล้ว xxxหรอคะ ชอบมากเลยค่ะจังหวะนี้", answers: [["ชะชะช่า", "ชะชะช่ะ", "ชาชาช่า", "chachacha"]] },
};

function quizFor(nickname: string): Quiz | null {
  return QUIZ[nickname] ?? null;
}

export function hasQuiz(nickname: string): boolean {
  return !!quizFor(nickname);
}

// Lenient compare: no spaces/zero-width chars/punctuation, lower case, "ํา" → "ำ", "เเ" → "แ".
function norm(s: string): string {
  return s.normalize("NFC").toLowerCase()
    .replace(/[\s​-‍﻿'".,!?ๆ-]/g, "")
    .replace(/ํา/g, "ำ")
    .replace(/เเ/g, "แ");
}

function fill(q: Quiz) {
  let k = 0;
  return q.text.replace(/xxx/g, () => q.answers[k++]?.[0] ?? "");
}

export type UnlockView = { parts: string[] };

// What the sign-in screen gets: the line split around the blanks (one input per blank).
export function unlockView(nickname: string): UnlockView | null {
  const q = quizFor(nickname);
  return q ? { parts: q.text.split("xxx") } : null;
}

// The full line: for the member's own invitation once signed in, and for /admin.
export function solvedLine(nickname: string): string | null {
  const q = quizFor(nickname);
  return q ? fill(q) : null;
}

// Official answers, one per blank (admin only).
export function answersFor(nickname: string): string[] | null {
  const q = quizFor(nickname);
  return q ? q.answers.map(a => a[0]) : null;
}

export function checkUnlock(nickname: string, typed: unknown): boolean {
  const q = quizFor(nickname);
  if (!q) return true;
  if (!Array.isArray(typed) || typed.length !== q.answers.length) return false;
  return q.answers.every((ok, i) => typeof typed[i] === "string" && ok.some(a => norm(a) === norm(typed[i] as string)));
}

export const LOCK_AFTER = 5; // wrong tries in a row
export const LOCK_MINUTES = 5;

// Minutes left on a lock after too many wrong tries (0 = not locked).
export function lockedFor(m: { pin_locked_until: Date | null }): number {
  const t = m.pin_locked_until ? new Date(m.pin_locked_until).getTime() - Date.now() : 0;
  return t > 0 ? Math.ceil(t / 60_000) : 0;
}
