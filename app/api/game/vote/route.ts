import { audit, cached, cacheOn, db, listMembers, now, publicMember } from "@/lib/db";
import { body, HttpError, json, route, str } from "@/lib/http";
import { memberId } from "@/lib/auth";
import { GameError, readGame, results, vote } from "@/lib/goatgame";

export const dynamic = "force-dynamic";
const REF = "meta/goatgame";

// /vote on the day: anyone scanning the QR picks "who are you" from a dropdown, then votes. No roles or
// votes here: only who has voted already (so a name can't be used twice) and, after the reveal, the result.
export const GET = route(async () => {
  const fs = await db();
  const read = () => fs.doc(REF).get().then(s => s.data());
  const [data, members, me] = await Promise.all([cacheOn() ? cached("goatgame", 4000, read) : read(), listMembers(fs), memberId()]);
  const g = readGame(data);
  const done = Object.keys(g.votes).filter(id => g.players.includes(id));
  return json({
    phase: g.phase,
    goatCount: g.goatCount,
    players: members.filter(m => g.players.includes(m.id)).map(publicMember),
    done,
    total: g.players.length,
    me: me && g.players.includes(me) ? me : null,
    myVote: me ? g.votes[me] ?? null : null,
    result: g.phase === "revealed" ? results(g) : null,
  });
});

// One vote per name. A name that already voted can only change its vote from that person's own
// signed-in phone (their invitation link).
export const POST = route(async (req: Request) => {
  const fs = await db();
  const b = await body(req);
  const voter = str(b.voter, 40);
  const me = await memberId();
  const g = await fs.runTransaction(async tx => {
    const ref = fs.doc(REF);
    let g = readGame((await tx.get(ref)).data());
    if (g.votes[voter] && voter !== me) throw new HttpError(409, "ชื่อนี้โหวตไปแล้ว ถ้าจะแก้โหวต ให้เปิดจากมือถือของเจ้าของชื่อ");
    try { g = vote(g, voter, b.targets); } catch (e) { if (e instanceof GameError) throw new HttpError(e.status, e.message); throw e; }
    tx.update(ref, { ["votes." + voter]: g.votes[voter], updated_at: now() });
    await audit(fs, "member:" + voter, "game_vote", { via: "vote_page", by: me === voter ? "self" : me ? "member:" + me : "guest" }, tx);
    return g;
  });
  return json({ ok: true, myVote: g.votes[voter], done: Object.keys(g.votes).filter(id => g.players.includes(id)) });
});
