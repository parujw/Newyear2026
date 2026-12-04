// "รหัสปลดล็อก": before RSVPing, each member fills the blanks (xxx) in their own famous line by
// picking one of three answers. The correct index stays on the server; the client only gets the
// line with blanks and the choices (and the solved line once they got it right).
// Lines are matched to members by nickname. A member without a line (added later in /admin) has no gate.

type Quiz = { text: string; choices: string[][]; answer: number };

const QUIZ: Record<string, Quiz> = {
  "เก๋": { text: "มันอิ่มxxxจนล้นออกปาก xxxยังไม่ได้เลยเดี๋ยวมันไหลออกทางหู",
    choices: [["ข้าวเหนียวหมูปิ้ง", "กระโดดตบ"], ["ความสุข", "นอนตะแคง"], ["น้ำพริกปลาร้า", "ตีลังกา"]], answer: 1 },
  "เติ้ล": { text: "ลิลลี่ ยูจะบังxxxทำไม We'll never know ตอนนั้นช่าหน้าตาเป็นไง ไม่มีใครทราบ เพราะลิลลี่บังxxx",
    choices: [["แพะ", "แพะ"], ["พระจันทร์", "พระอาทิตย์"], ["พี่", "พี่"]], answer: 2 },
  "แตง": { text: "บีโหวตคริสออกเลย แล้วให้เด็กคริสอยู่ ให้เค้าxxxเพื่ออนาคตเค้าได้มั้ยล่ะ แล้วต่อจากนี้ให้เค้าสู้เพื่อเค้าเองได้มั้ยล่ะ",
    choices: [["พยายาม"], ["แพลงก์กิ้ง"], ["พับนกกระดาษ"]], answer: 0 },
  "ทวน": { text: "แผนของพี่คือทำให้xxxมึน",
    choices: [["พี่ตูน"], ["ชี"], ["แพะ"]], answer: 1 },
  "ไต้ฝุ่น": { text: "ดีใจก็xxxนี้ เสียใจก็xxxนี้",
    choices: [["ท่า", "ท่า"], ["เพลง", "เพลง"], ["หน้า", "หน้า"]], answer: 2 },
  "พฤกษ์": { text: "เกล้า ตลบไปข้างหลังสำหรับใส่หมวก คืนนี้ฉันมีxxx",
    choices: [["บิน"], ["ประชุมฝ่าย"], ["ไลฟ์ขายของ"]], answer: 0 },
  "ปลา": { text: "รู้ไหม ใครฆ่าอารยา xxx ไม่ได้ฆ่า",
    choices: [["พะยูน"], ["พยูน"], ["พี่แพะ"]], answer: 1 },
  "ตัง": { text: "แบงค์พันเธอมันใหญ่เท่าxxxหรอ มันใหญ่กว่าคนอื่นหรอ",
    choices: [["ฝาหม้อ"], ["จอ LED หน้าสยาม"], ["ฝาบ้าน"]], answer: 2 },
  "เมษ์": { text: "ฉันจะเอาxxx xxx xxx และก็xxx",
    choices: [["ใบนี้", "ใบนี้", "ใบนี้", "ใบนี้"], ["ใบเตย", "ใบบัว", "ใบกะเพรา", "ใบเสร็จ"], ["อันนี้", "อันนั้น", "อันโน้น", "อันไหน"]], answer: 0 },
  "แนน": { text: "xxxยิงมัน",
    choices: [["แคทวูแมน"], ["แคทเธอรีน"], ["แคทรียา"]], answer: 1 },
  "อุ่น": { text: "ไพลินชอบกินxxxนะคะ แล้วก็ชอบกินxxxด้วยค่ะ",
    choices: [["ส้มตำปูปลาร้า", "กล้วยแขก"], ["สตรอว์เบอร์รี", "มะม่วง"], ["สับปะรด", "กล้วย"]], answer: 2 },
  "อลัน": { text: "บางอย่างก็แบรนด์ บางอย่างก็xxx",
    choices: [["แพลตตินัม"], ["แพลงก์ตอน"], ["พลาสติก"]], answer: 0 },
  "วัลย์": { text: "ชื่อxxxวงเศวต หรือวงสเว๊ตอะไรเนี่ย",
    choices: [["เรณู"], ["เรยา"], ["เรนเจอร์"]], answer: 1 },
  "ปั้น": { text: "xxxจะกินวันนี้ xxxเซาะมาหื้อแล้ว เอาไปแกง",
    choices: [["ข้อย", "ข้อย"], ["แพะ", "แพะ"], ["เฮา", "เฮา"]], answer: 2 },
  "พัตเตอร์": { text: "xxxก็คือxxx xxxก็คือxxx น้อยกว่าคำเดียว ก็ต่ำกว่าหนึ่งขั้น",
    choices: [["เฟย", "เฟย", "กุ้ยเฟย", "กุ้ยเฟย"], ["เฝอ", "เฝอ", "ก๋วยเตี๋ยว", "ก๋วยเตี๋ยว"], ["เฟย", "เฟย", "ฮองเฮา", "ฮองเฮา"]], answer: 0 },
  "อ้อน": { text: "พ่อแท้ ๆ ของxxxก็คือxxxเอง",
    choices: [["กิ๊บ", "ลุง"], ["กิ๊บ", "ป้า"], ["กิ๊ฟ", "พี่แพะ"]], answer: 1 },
  "ฟ้า": { text: "xxxอยู่ข้างพี่xxxนะคะ",
    choices: [["นก", "ติ๊ก"], ["หนู", "ตา"], ["นก", "ตา"]], answer: 2 },
  "ฟิว": { text: "ตายแล้ว xxxหรอคะ ชอบมากเลยค่ะจังหวะนี้",
    choices: [["ชะชะช่า"], ["ช้าช้าช่า"], ["ชะชะซ่าส์"]], answer: 0 },
};

export function quizFor(nickname: string): Quiz | null {
  return QUIZ[nickname] ?? null;
}

function fill(q: Quiz, i: number) {
  let k = 0;
  return q.text.replace(/xxx/g, () => q.choices[i][k++] ?? "");
}

export type UnlockView = { parts: string[]; choices: string[][]; solved: string | null };

// What the member's screen gets: the line split around the blanks, the choices, and the full line
// only once they've unlocked.
export function unlockView(nickname: string, unlocked: boolean): UnlockView | null {
  const q = quizFor(nickname);
  if (!q) return null;
  return { parts: q.text.split("xxx"), choices: q.choices, solved: unlocked ? fill(q, q.answer) : null };
}

export function checkUnlock(nickname: string, choice: number): boolean {
  const q = quizFor(nickname);
  return !q || q.answer === choice;
}
