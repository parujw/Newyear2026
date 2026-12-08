import { allPairs, audit, db, drawSnapshot, getDrawState, listMembers, now } from "@/lib/db";
import { cryptoRandomInt } from "@/lib/derange";
import { withdraw } from "@/lib/livedraw";
import { body, HttpError, json, route, str } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";

// Live draw controls: open (members draw the moment they press), pause, and reset.
// Each change runs in one Firestore transaction that reads meta/draw first.
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const action = str(b.action, 20);
  const fs = await db();
  const drawRef = fs.doc("meta/draw");

  const result = await fs.runTransaction(async tx => {
    // reads first (Firestore rule), writes after
    const st = await getDrawState(fs, tx);
    const pairs = await allPairs(fs, tx);

    if (action === "open" || action === "close") {
      const to = action === "open" ? "open" : "closed";
      if (st.phase === to) throw new HttpError(409, to === "open" ? "เปิดจับฉลากอยู่แล้ว" : "พักการจับฉลากอยู่แล้ว");
      tx.update(drawRef, { phase: to, updated_at: now() });
      await audit(fs, "admin", action === "open" ? "draw_open" : "draw_pause", { from: st.phase }, tx);
      return { phase: to };
    }

    // Is this member in the draw, have they drawn, has someone drawn them? (never who)
    if (action === "status") {
      const id = str(b.id, 64);
      const s = await drawSnapshot(fs, tx);
      const m = s.members.find(x => x.id === id);
      if (!m) throw new HttpError(404, "ไม่พบสมาชิก");
      return { status: { inDraw: s.pool.includes(id) || s.drew.has(id) || s.taken.has(id), drew: s.drew.has(id), taken: s.taken.has(id) } };
    }

    // Take one member out after people drew. swapIn: a member not in the draw takes their place;
    // none: whoever had drawn them gets a new random receiver. Admin never learns who that was.
    if (action === "withdraw") {
      const id = str(b.id, 64);
      const swapId = str(b.swapIn, 64) || null;
      const reason = str(b.reason, 300);
      if (!reason) throw new HttpError(400, "ใส่เหตุผลก่อน (บันทึกลง Audit Log)");
      const s = await drawSnapshot(fs, tx);
      const m = s.members.find(x => x.id === id);
      const sw = swapId ? s.members.find(x => x.id === swapId) : null;
      if (!m) throw new HttpError(404, "ไม่พบสมาชิก");
      if (swapId && !sw) throw new HttpError(404, "ไม่พบคนที่จะมาแทน");
      let r;
      try { r = withdraw(s.pool, s.pairs, id, swapId, cryptoRandomInt); } catch (e) { throw new HttpError(409, (e as Error).message); }
      // Write each match / receiver doc once: set if it is in the new result, delete if it is gone.
      const oldBy = new Map(s.pairs.map(p => [p.giver, p.receiver]));
      const newBy = new Map(r.pairs.map(p => [p.giver, p.receiver]));
      const oldRecv = new Map(s.pairs.map(p => [p.receiver, p.giver]));
      const newRecv = new Map(r.pairs.map(p => [p.receiver, p.giver]));
      for (const g of new Set([...oldBy.keys(), ...newBy.keys()])) {
        const to = newBy.get(g);
        if (!to) tx.delete(fs.doc("matches/" + g));
        else if (to !== oldBy.get(g)) tx.set(fs.doc("matches/" + g), { receiver_id: to, created_at: now(), changed_at: now() });
      }
      for (const rc of new Set([...oldRecv.keys(), ...newRecv.keys()])) {
        const by = newRecv.get(rc);
        if (!by) tx.delete(fs.doc("receivers/" + rc));
        else if (by !== oldRecv.get(rc)) tx.set(fs.doc("receivers/" + rc), { giver_id: by, created_at: now() });
      }
      tx.update(fs.doc("members/" + id), { draw_opt: "out", draw_opt_at: now() });
      if (sw) tx.update(fs.doc("members/" + sw.id), { draw_opt: "in", draw_opt_at: now(), result_viewed_at: null });
      await audit(fs, "admin", "draw_withdraw", { id, nickname: m.nickname, swapIn: sw?.nickname ?? null, someoneHadThem: r.hadGiver, theyHadDrawn: r.hadPick, changed: r.changed, reason }, tx);
      return { withdrawn: { nickname: m.nickname, swapIn: sw?.nickname ?? null, someoneHadThem: r.hadGiver, theyHadDrawn: r.hadPick, changed: r.changed } };
    }

    if (action === "reset") {
      if (str(b.confirm, 20) !== "RESET") throw new HttpError(400, "พิมพ์คำว่า RESET เพื่อยืนยัน");
      const reason = str(b.reason, 300);
      if (!reason) throw new HttpError(400, "ใส่เหตุผลการ Reset ก่อน (บันทึกลง Audit Log)");
      const viewed = (await listMembers(fs, tx)).filter(m => m.result_viewed_at);
      const receivers = await tx.get(fs.collection("receivers"));
      for (const p of pairs) tx.delete(fs.doc("matches/" + p.giver));
      for (const r of receivers.docs) tx.delete(r.ref);
      for (const m of viewed) tx.update(fs.doc("members/" + m.id), { result_viewed_at: null });
      // Paused after a reset, so organizers can check the list before everyone draws again.
      tx.update(drawRef, { phase: "closed", participants: [], generated_at: null, updated_at: now() });
      await audit(fs, "admin", "draw_reset", { from: st.phase, removedPairs: pairs.length, reason }, tx);
      return { phase: "closed" };
    }

    throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");
  });
  return json({ ok: true, ...result });
});
