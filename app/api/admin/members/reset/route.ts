import { audit, db, drawSnapshot, listMembers } from "@/lib/db";
import { body, HttpError, json, route, str } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";

// Reset members' answers (one member, or everyone), like the draw reset: type RESET and give a
// reason, which goes to the Audit Log. Clears: invitation opened, unlock lock, RSVP, travel, team,
// gift wish and the draw opt-in. Draw results are NOT touched (use the draw reset for those):
// someone who has already drawn, or been drawn, keeps their draw opt-in.
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  if (str(b.confirm, 20) !== "RESET") throw new HttpError(400, "พิมพ์คำว่า RESET เพื่อยืนยัน");
  const reason = str(b.reason, 300);
  if (!reason) throw new HttpError(400, "ใส่เหตุผลการ Reset ก่อน (บันทึกลง Audit Log)");
  const who = str(b.who, 40);
  if (!who) throw new HttpError(400, "เลือกสมาชิก หรือทุกคน");
  const fs = await db();
  const res = await fs.runTransaction(async tx => {
    const [all, snap] = await Promise.all([listMembers(fs, tx), drawSnapshot(fs, tx)]);
    const targets = who === "all" ? all : all.filter(m => m.id === who);
    if (!targets.length) throw new HttpError(404, "ไม่พบสมาชิก");
    let keptDraw = 0;
    for (const m of targets) {
      const inDraw = snap.drew.has(m.id) || snap.taken.has(m.id);
      if (inDraw) keptDraw++;
      tx.update(fs.doc("members/" + m.id), {
        invite_opened_at: null, unlocked_at: null, pin_fails: 0, pin_locked_until: null,
        rsvp: null, rsvp_at: null, travel: null, travel_at: null, team: null, team_at: null,
        wish: null, wish_at: null,
        ...(inDraw ? {} : { draw_opt: null, draw_opt_at: null }),
      });
    }
    await audit(fs, "admin", "members_reset", { who, count: targets.length, keptDraw, reason }, tx);
    return { count: targets.length, keptDraw };
  });
  return json({ ok: true, ...res });
});
