import { audit, db, drawSnapshot, getMember, listMembers, now } from "@/lib/db";
import { canLeave } from "@/lib/livedraw";
import { body, HttpError, json, route } from "@/lib/http";
import { mePayload, requireMember } from "@/lib/me";
import { cleanWish } from "@/lib/wish";
import { isTravel } from "@/lib/travel";
import { isTeam, TEAMS } from "@/lib/teams";
import { cryptoRandomInt } from "@/lib/derange";

// One endpoint for the member's own answers: open the invitation, RSVP, join the draw or not.
export const POST = route(async (req: Request) => {
  const fs = await db();
  const m = await requireMember(fs);
  const b = await body<{ type?: string; value?: string }>(req);
  const ref = fs.doc("members/" + m.id);

  if (b.type === "open") {
    if (!m.invite_opened_at) await ref.update({ invite_opened_at: now() });
  } else if (b.type === "team") {
    // Random goat team, balanced: one of the smallest teams. Drawn once; the team can change it in /admin.
    await fs.runTransaction(async tx => {
      const all = await listMembers(fs, tx);
      const me = all.find(x => x.id === m.id);
      if (!me || isTeam(me.team)) return;
      const size = (n: number) => all.filter(x => x.team === n).length;
      const min = Math.min(...TEAMS.map(t => size(t.n)));
      const pick = TEAMS.filter(t => size(t.n) === min);
      const team = pick[cryptoRandomInt(pick.length)].n;
      tx.update(ref, { team, team_at: now() });
      await audit(fs, "member:" + m.id, "team", { team }, tx);
    });
  } else if (b.type === "travel") {
    if (!isTravel(b.value)) throw new HttpError(400, "เลือกวิธีเดินทางก่อน");
    await ref.update({ travel: b.value, travel_at: now() });
    await audit(fs, "member:" + m.id, "travel", { value: b.value });
  } else if (b.type === "wish") {
    const wish = cleanWish(b.value);
    await ref.update({ wish, wish_at: now() });
    await audit(fs, "member:" + m.id, "wish", { value: wish });
  } else if (b.type === "rsvp") {
    if (b.value !== "yes" && b.value !== "no") throw new HttpError(400, "เลือกเข้าร่วมหรือไม่เข้าร่วม");
    await ref.update({ rsvp: b.value, rsvp_at: now() });
    await audit(fs, "member:" + m.id, "rsvp", { value: b.value });
  } else if (b.type === "draw") {
    if (b.value !== "in" && b.value !== "out") throw new HttpError(400, "เลือกร่วมจับฉลากหรือขอผ่าน");
    if (b.value === "in" && !m.wish) throw new HttpError(400, "บอกของที่อยากได้ก่อน (ไม่เกิน 3 คำ)");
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
