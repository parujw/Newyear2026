import { audit, db, drawSnapshot, getMember, now } from "@/lib/db";
import { canLeave } from "@/lib/livedraw";
import { body, HttpError, json, route } from "@/lib/http";
import { mePayload, requireMember } from "@/lib/me";
import { checkUnlock, quizFor } from "@/lib/unlock";

// One endpoint for the member's own answers: open the invitation, RSVP, join the draw or not.
export const POST = route(async (req: Request) => {
  const fs = await db();
  const m = await requireMember(fs);
  const b = await body<{ type?: string; value?: string }>(req);
  const ref = fs.doc("members/" + m.id);

  if (b.type === "open") {
    if (!m.invite_opened_at) await ref.update({ invite_opened_at: now() });
  } else if (b.type === "unlock") {
    const i = Number(b.value);
    if (!m.unlocked_at) {
      if (!checkUnlock(m.nickname, i)) {
        await audit(fs, "member:" + m.id, "unlock_miss", { choice: i });
        throw new HttpError(400, "รหัสผิด! แพะยังงงอยู่ ลองใหม่อีกที");
      }
      await ref.update({ unlocked_at: now() });
      await audit(fs, "member:" + m.id, "unlock", {});
    }
  } else if (b.type === "rsvp") {
    if (!m.unlocked_at && quizFor(m.nickname)) throw new HttpError(403, "ปลดล็อกรหัสก่อน แล้วค่อยตอบรับนะ");
    if (b.value !== "yes" && b.value !== "no") throw new HttpError(400, "เลือกเข้าร่วมหรือไม่เข้าร่วม");
    await ref.update({ rsvp: b.value, rsvp_at: now() });
    await audit(fs, "member:" + m.id, "rsvp", { value: b.value });
  } else if (b.type === "draw") {
    if (b.value !== "in" && b.value !== "out") throw new HttpError(400, "เลือกร่วมจับฉลากหรือขอผ่าน");
    // Checked in one transaction with the live draw, so leaving can't strand the people still to draw.
    await fs.runTransaction(async tx => {
      const s = await drawSnapshot(fs, tx);
      if (s.drew.has(m.id)) throw new HttpError(409, "คุณจับฉลากไปแล้ว เปลี่ยนไม่ได้ ติดต่อทีมจัดงาน");
      if (b.value === "out" && !canLeave(s.pool, s.drew, s.taken, m.id)) {
        throw new HttpError(409, s.taken.has(m.id) ? "มีเพื่อนจับได้ชื่อคุณแล้ว ถอนตัวไม่ได้ ติดต่อทีมจัดงาน" : "ตอนนี้ถอนตัวไม่ได้ เพราะเพื่อนที่เหลือจะจับไม่ได้ ติดต่อทีมจัดงาน");
      }
      tx.update(ref, { draw_opt: b.value, draw_opt_at: now() });
      await audit(fs, "member:" + m.id, "draw_opt", { value: b.value }, tx);
    });
  } else {
    throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");
  }
  return json(await mePayload(fs, (await getMember(fs, m.id))!));
});
