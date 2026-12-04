import { NextResponse } from "next/server";
import { audit, db, getMember, now } from "@/lib/db";
import { setMemberCookie } from "@/lib/auth";
import { body, HttpError, route, str } from "@/lib/http";
import { mePayload } from "@/lib/me";
import { checkUnlock, hasQuiz, lockedFor, LOCK_AFTER, LOCK_MINUTES } from "@/lib/unlock";

// Members sign in by picking their own name and answering their unlock question
// (typing the missing words of their line, so nobody opens a friend's invitation).
// Several wrong tries in a row lock that name for a few minutes.
export const POST = route(async (req: Request) => {
  const b = await body(req);
  const id = str(b.memberId, 20);
  if (!id) throw new HttpError(400, "เลือกชื่อของคุณก่อน");
  const fs = await db();
  const m = await getMember(fs, id);
  if (!m) throw new HttpError(404, "ไม่พบชื่อนี้ในรายชื่อ");
  const ref = fs.doc("members/" + m.id);
  if (hasQuiz(m.nickname)) {
    const wait = lockedFor(m);
    if (wait) throw new HttpError(429, `ตอบผิดหลายครั้ง ชื่อนี้ถูกล็อกไว้ ลองใหม่ในอีก ${wait} นาที`);
    const typed = Array.isArray(b.unlock) ? b.unlock.slice(0, 8).map(x => str(x, 40)) : null;
    if (!typed || typed.every(x => !x)) throw new HttpError(400, "ใส่รหัสปลดล็อกก่อน");
    if (!checkUnlock(m.nickname, typed)) {
      const fails = (m.pin_fails ?? 0) + 1;
      const lock = fails >= LOCK_AFTER;
      await ref.update(lock ? { pin_fails: 0, pin_locked_until: new Date(Date.now() + LOCK_MINUTES * 60_000) } : { pin_fails: fails });
      await audit(fs, "member:" + m.id, "unlock_miss", { typed, locked: lock });
      throw new HttpError(lock ? 429 : 400, lock
        ? `รหัสผิดอีกแล้ว! ชื่อนี้ถูกล็อก ${LOCK_MINUTES} นาที ถ้าเป็นชื่อคุณจริง ติดต่อทีมจัดงาน`
        : fails >= LOCK_AFTER - 1 ? "รหัสผิด! ผิดอีกครั้งชื่อนี้จะถูกล็อก" : "รหัสผิด! แพะยังงงอยู่ ลองใหม่อีกที");
    }
    await ref.update({ pin_fails: 0, pin_locked_until: null, ...(m.unlocked_at ? {} : { unlocked_at: now() }) });
    await audit(fs, "member:" + m.id, "unlock", {});
  }
  const res = NextResponse.json(await mePayload(fs, (await getMember(fs, id))!), { headers: { "Cache-Control": "no-store" } });
  setMemberCookie(res, id);
  return res;
});
