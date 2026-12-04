import { HttpError } from "./http";

// "ของที่อยากได้": at most 3 short words, e.g. "ของ แต่ง บ้าน". Shown to whoever draws you.
export const WISH_WORDS = 3;
export const WISH_WORD_MAX = 20;

export function cleanWish(v: unknown): string {
  if (typeof v !== "string") throw new HttpError(400, "บอกของที่อยากได้ก่อน");
  const words = v.replace(/[\u0000-\u001f<>]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) throw new HttpError(400, "บอกของที่อยากได้ก่อน (ไม่เกิน 3 คำ)");
  if (words.length > WISH_WORDS) throw new HttpError(400, "ของที่อยากได้ใส่ได้ไม่เกิน 3 คำ");
  if (words.some(w => w.length > WISH_WORD_MAX)) throw new HttpError(400, "แต่ละคำยาวไม่เกิน 20 ตัวอักษร");
  return words.join(" ");
}
