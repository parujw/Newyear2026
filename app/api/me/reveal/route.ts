import { audit, db, drawSnapshot, getDrawState, getMember, now, publicMember, receiverOf } from "@/lib/db";
import { cryptoRandomInt } from "@/lib/derange";
import { candidates } from "@/lib/livedraw";
import { HttpError, json, route } from "@/lib/http";
import { memberId } from "@/lib/auth";

// Live draw. The first press picks the receiver on the server, at random from the people
// nobody has drawn yet, and saves it. Every later press returns the same person.
// Returns ONLY the signed-in member's own receiver; the animation on the client is just a show.
export const POST = route(async () => {
  const fs = await db();
  const id = await memberId();
  if (!id) throw new HttpError(401, "กรุณาเลือกชื่อของคุณก่อน");
  const res = await fs.runTransaction(async tx => {
    // reads first (Firestore rule), writes after
    const m = await getMember(fs, id, tx);
    if (!m) throw new HttpError(401, "ไม่พบชื่อนี้ในรายชื่อแล้ว เลือกชื่อใหม่อีกครั้ง");
    const st = await getDrawState(fs, tx);
    const had = await receiverOf(fs, m.id, tx);
    const snap = await drawSnapshot(fs, tx);
    const ref = fs.doc("members/" + m.id);
    if (had) {
      if (!m.result_viewed_at) tx.update(ref, { result_viewed_at: now() });
      return { first: false, receiverId: had, snap };
    }
    if (st.phase !== "open") throw new HttpError(409, "ทีมจัดงานพักการจับฉลากไว้ชั่วคราว ลองใหม่อีกครั้งนะ");
    if (m.draw_opt === "out") throw new HttpError(403, "คุณเลือกไม่ร่วมแลกของขวัญ ถ้าเปลี่ยนใจให้กด “พ.พร้อม!” ในหน้ากติกาก่อน");
    const pick = candidates(snap.pool, snap.drew, snap.taken, m.id);
    if (!pick.length) throw new HttpError(409, "ยังไม่มีชื่อให้จับ ต้องมีผู้ร่วมแลกของขวัญอย่างน้อย 2 คน");
    const receiverId = pick[cryptoRandomInt(pick.length)];
    // create() fails if the doc exists: one draw per giver, and one giver per receiver.
    tx.create(fs.doc("matches/" + m.id), { receiver_id: receiverId, created_at: now() });
    tx.create(fs.doc("receivers/" + receiverId), { giver_id: m.id, created_at: now() });
    tx.update(ref, { result_viewed_at: now(), ...(m.draw_opt === "in" ? {} : { draw_opt: "in", draw_opt_at: now() }) });
    await audit(fs, "member:" + m.id, "draw", { left: pick.length }, tx);
    return { first: true, receiverId, snap };
  });
  const roster = res.snap.members.filter(r => res.snap.pool.includes(r.id) || r.id === res.receiverId);
  const receiver = roster.find(r => r.id === res.receiverId);
  if (!receiver) throw new HttpError(500, "ข้อมูลผู้รับไม่ครบ ติดต่อทีมจัดงาน");
  return json({ first: res.first, receiver: publicMember(receiver), wish: receiver.wish ?? null, roster: roster.map(publicMember) });
});
