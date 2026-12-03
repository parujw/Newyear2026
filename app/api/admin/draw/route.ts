import { allPairs, audit, db, getDrawState, listMembers, now } from "@/lib/db";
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
