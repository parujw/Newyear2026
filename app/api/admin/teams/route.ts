import { audit, db, listMembers, now } from "@/lib/db";
import { body, HttpError, json, route, str } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { isTeam } from "@/lib/teams";
import { dealTeams, pickTeam, sizesOf } from "@/lib/teamassign";

// Back office for the goat teams:
//  move    { id, team }        put one member in a team (team null = no team)
//  swap    { a, b }            swap the teams of two members
//  fill    {}                  draw a team for everyone without one (balanced, not answered "no")
//  shuffle { confirm, reason } redraw everyone who has a team, from scratch (balanced)
//  reset   { confirm, reason } clear every team; members draw again on the activities page
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const action = str(b.action, 20);
  const fs = await db();
  const result = await fs.runTransaction(async tx => {
    const all = await listMembers(fs, tx);
    const byId = (id: unknown) => {
      const m = all.find(x => x.id === id);
      if (!m) throw new HttpError(404, "ไม่พบสมาชิก");
      return m;
    };
    const set = (id: string, team: number | null) => tx.update(fs.doc("members/" + id), { team, team_at: team ? now() : null });
    const sure = () => {
      if (str(b.confirm, 20) !== "RESET") throw new HttpError(400, "พิมพ์คำว่า RESET เพื่อยืนยัน");
      const reason = str(b.reason, 300);
      if (!reason) throw new HttpError(400, "ใส่เหตุผลก่อน (บันทึกลง Audit Log)");
      return reason;
    };

    if (action === "move") {
      const m = byId(b.id);
      if (b.team !== null && !isTeam(b.team)) throw new HttpError(400, "ทีมไม่ถูกต้อง");
      set(m.id, b.team as number | null);
      await audit(fs, "admin", "team_move", { id: m.id, from: m.team ?? null, to: b.team }, tx);
      return { moved: 1 };
    }
    if (action === "swap") {
      const a = byId(b.a), c = byId(b.b);
      if (a.id === c.id) throw new HttpError(400, "เลือกสองคนที่ต่างกัน");
      if ((a.team ?? null) === (c.team ?? null)) throw new HttpError(400, "สองคนนี้อยู่ทีมเดียวกันอยู่แล้ว");
      set(a.id, c.team ?? null); set(c.id, a.team ?? null);
      await audit(fs, "admin", "team_swap", { a: a.id, b: c.id, aTo: c.team ?? null, bTo: a.team ?? null }, tx);
      return { moved: 2 };
    }
    if (action === "fill") {
      const sizes = sizesOf(all);
      const todo = all.filter(m => !isTeam(m.team) && m.rsvp !== "no");
      if (!todo.length) throw new HttpError(409, "ทุกคนที่มางานมีทีมแล้ว");
      for (const m of todo) { const t = pickTeam(sizes); sizes[t] = (sizes[t] ?? 0) + 1; set(m.id, t); }
      await audit(fs, "admin", "team_fill", { count: todo.length }, tx);
      return { moved: todo.length };
    }
    if (action === "shuffle") {
      const reason = sure();
      const ids = all.filter(m => isTeam(m.team)).map(m => m.id);
      if (!ids.length) throw new HttpError(409, "ยังไม่มีใครมีทีม");
      for (const [id, t] of dealTeams(ids)) set(id, t);
      await audit(fs, "admin", "team_shuffle", { count: ids.length, reason }, tx);
      return { moved: ids.length };
    }
    if (action === "reset") {
      const reason = sure();
      const had = all.filter(m => m.team);
      for (const m of had) set(m.id, null);
      await audit(fs, "admin", "team_reset", { count: had.length, reason }, tx);
      return { moved: had.length };
    }
    throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");
  });
  return json({ ok: true, ...result });
});
