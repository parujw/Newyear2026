import { randomInt } from "node:crypto";
import { audit, db, listMembers, now, publicMember } from "@/lib/db";
import { body, HttpError, json, route, str } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { apply, current, editLucky, LuckyError, pool, readLucky, type Act, type Lucky } from "@/lib/luckydraw";

// Lucky draw for the big screen. Organizers only: the screen runs on the organizers' laptop
// (the boss presses the clicker there), so every call needs the admin session.
const REF = "meta/luckydraw";

function view(l: Lucky, members: Awaited<ReturnType<typeof listMembers>>) {
  const ids = members.map(m => m.id);
  return {
    ...l,
    pool: pool(l, ids),
    current: current(l)?.id ?? null,
    members: members.map(m => ({ ...publicMember(m), rsvp: m.rsvp })),
  };
}

const wrap = <T,>(f: () => Promise<T>) => f().catch(e => { if (e instanceof LuckyError) throw new HttpError(e.status, e.message); throw e; });

export const GET = route(async () => {
  await requireAdmin();
  const fs = await db();
  const [snap, members] = await Promise.all([fs.doc(REF).get(), listMembers(fs)]);
  return json(view(readLucky(snap.data()), members));
});

// Edit prizes (names, amounts, order, add/remove) and who is left out of the draw.
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const fs = await db();
  const out = await wrap(() => fs.runTransaction(async tx => {
    const ref = fs.doc(REF);
    const [snap, members] = [await tx.get(ref), await listMembers(fs, tx)];
    const next = editLucky(readLucky(snap.data()), b, members.map(m => m.id));
    tx.set(ref, { ...next, updated_at: now() });
    await audit(fs, "admin", "lucky_edit", { prizes: next.prizes.length, excluded: next.excluded.length }, tx);
    return view(next, members);
  }));
  return json(out);
});

// spin · claim · forfeit (from the screen) · undo · restore · reset (from Admin)
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const action = str(b.action, 20);
  let act: Act;
  let reason = "";
  if (action === "spin" || action === "claim" || action === "forfeit") act = { action, prizeId: str(b.prizeId, 60) };
  else if (action === "undo") {
    reason = str(b.reason, 300);
    if (!reason) throw new HttpError(400, "ใส่เหตุผลการยกเลิกผลก่อน (บันทึกลง Audit Log)");
    act = { action, prizeId: str(b.prizeId, 60) };
  } else if (action === "restore") act = { action, memberId: str(b.memberId, 60) };
  else if (action === "pool") {
    const ids = (Array.isArray(b.ids) ? b.ids : [b.memberId]).filter((x): x is string => typeof x === "string").slice(0, 200);
    act = { action, ids, in: b.in === true };
  }
  else if (action === "reset") {
    if (str(b.confirm, 20) !== "RESET") throw new HttpError(400, "พิมพ์คำว่า RESET เพื่อยืนยัน");
    reason = str(b.reason, 300);
    if (!reason) throw new HttpError(400, "ใส่เหตุผลการ Reset ก่อน (บันทึกลง Audit Log)");
    act = { action };
  } else throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");

  const fs = await db();
  const out = await wrap(() => fs.runTransaction(async tx => {
    const ref = fs.doc(REF);
    const [snap, members] = [await tx.get(ref), await listMembers(fs, tx)];
    const l = readLucky(snap.data());
    const r = apply(l, act, members.map(m => m.id), n => randomInt(n), new Date().toISOString());
    if (r.changed) {
      tx.set(ref, { ...r.next, updated_at: now() });
      const nick = (id?: string) => members.find(m => m.id === id)?.nickname ?? id;
      const prize = "prizeId" in act ? l.prizes.find(p => p.id === act.prizeId)?.name : undefined;
      const detail = { prize, winner: nick(r.winner), member: "memberId" in act ? nick(act.memberId) : act.action === "pool" ? act.ids.map(nick).join(", ") : undefined,
        in: act.action === "pool" ? act.in : undefined, reason: reason || undefined };
      await audit(fs, "admin", "lucky_" + action, Object.fromEntries(Object.entries(detail).filter(([, v]) => v !== undefined)), tx);
    }
    return { ...view(r.next, members), winner: r.winner ?? null };
  }));
  return json(out);
});
