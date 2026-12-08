import { audit, db, drawSnapshot, getMember, listMembers } from "@/lib/db";
import { canLeave } from "@/lib/livedraw";
import { body, HttpError, imageUrl, json, route, str } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { isTeam } from "@/lib/teams";
import { cleanWish } from "@/lib/wish";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  await requireAdmin();
  const { id } = await ctx.params;
  const b = await body(req);
  const fs = await db();
  await fs.runTransaction(async tx => {
    const cur = await getMember(fs, id, tx);
    if (!cur) throw new HttpError(404, "ไม่พบสมาชิก");
    const set: Record<string, unknown> = {};
    if ("nickname" in b) {
      const v = str(b.nickname, 40);
      if (!v) throw new HttpError(400, "ชื่อเล่นว่างไม่ได้");
      if (v !== cur.nickname && (await listMembers(fs, tx)).some(m => m.nickname === v)) throw new HttpError(409, "มีชื่อเล่นนี้อยู่แล้ว");
      set.nickname = v;
    }
    if ("character" in b) { const v = str(b.character, 60); if (!v) throw new HttpError(400, "ชื่อตัวละครว่างไม่ได้"); set.character_name = v; }
    if ("costume" in b) set.costume = str(b.costume, 80);
    // organizers can tidy a wish (e.g. "เพื่อ สุข ภาพ" → "เพื่อสุขภาพ"); empty clears it
    if ("wish" in b) set.wish = typeof b.wish === "string" && !b.wish.trim() ? null : cleanWish(b.wish);
    if ("photo" in b) set.photo_url = imageUrl(b.photo);
    if ("art" in b) set.character_url = imageUrl(b.art);
    if ("sort" in b && Number.isInteger(b.sort)) set.sort = b.sort;
    if ("pin" in b) { const p = str(b.pin, 4); if (!/^\d{4}$/.test(p)) throw new HttpError(400, "PIN ต้องเป็นตัวเลข 4 หลัก"); set.pin = p; set.pin_fails = 0; set.pin_locked_until = null; }
    if ("unlock" in b) { set.pin_fails = 0; set.pin_locked_until = null; }
    if ("team" in b) { if (b.team !== null && !isTeam(b.team)) throw new HttpError(400, "ทีมไม่ถูกต้อง"); set.team = b.team; set.team_at = b.team ? new Date() : null; }
    if ("rsvp" in b) { if (![null, "yes", "no"].includes(b.rsvp as never)) throw new HttpError(400, "สถานะไม่ถูกต้อง"); set.rsvp = b.rsvp; set.rsvp_at = b.rsvp ? new Date() : null; }
    if ("drawOpt" in b) {
      if (![null, "in", "out"].includes(b.drawOpt as never)) throw new HttpError(400, "สถานะไม่ถูกต้อง");
      const s = await drawSnapshot(fs, tx);
      if (s.drew.has(id) || s.taken.has(id)) throw new HttpError(409, "คนนี้จับฉลากแล้วหรือมีคนจับได้แล้ว เปลี่ยนไม่ได้ ต้อง Reset ก่อน");
      if (b.drawOpt === "out" && !canLeave(s.pool, s.drew, s.taken, id)) throw new HttpError(409, "ถอนตอนนี้ไม่ได้ เพื่อนที่เหลือจะจับไม่ได้");
      set.draw_opt = b.drawOpt; set.draw_opt_at = b.drawOpt ? new Date() : null;
    }
    if (!Object.keys(set).length) throw new HttpError(400, "ไม่มีอะไรให้บันทึก");
    tx.update(fs.doc("members/" + id), set);
    const logged: Record<string, unknown> = { id, fields: Object.keys(set) };
    if ("drawOpt" in b) logged.drawOpt = b.drawOpt;
    if ("rsvp" in b) logged.rsvp = b.rsvp;
    if ("team" in b) logged.team = b.team;
    await audit(fs, "admin", "member_edit", logged, tx);
  });
  return json({ ok: true });
});

export const DELETE = route(async (_req: Request, ctx: Ctx) => {
  await requireAdmin();
  const { id } = await ctx.params;
  const fs = await db();
  await fs.runTransaction(async tx => {
    const s = await drawSnapshot(fs, tx);
    if (!canLeave(s.pool, s.drew, s.taken, id)) throw new HttpError(409, "สมาชิกคนนี้อยู่ในผลจับฉลากแล้ว (หรือลบแล้วคนที่เหลือจะจับไม่ได้) ต้อง Reset ก่อนลบ");
    const m = await getMember(fs, id, tx);
    if (!m) throw new HttpError(404, "ไม่พบสมาชิก");
    tx.delete(fs.doc("members/" + id));
    await audit(fs, "admin", "member_delete", { id, nickname: m.nickname }, tx);
  });
  return json({ ok: true });
});
