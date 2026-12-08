import { audit, db, listMembers, now, publicMember } from "@/lib/db";
import { body, HttpError, json, route, str } from "@/lib/http";
import { requireMember } from "@/lib/me";
import { GameError, readGame, results, vote, type Game } from "@/lib/goatgame";
import { publicChudThai, readChudThai, scores } from "@/lib/chudthai";
import { listVotes } from "@/lib/chudthaiVotes";

async function chud(fs: Awaited<ReturnType<typeof db>>, raw: unknown) {
  const c = readChudThai(raw);
  return publicChudThai(c, c.published && c.showScores ? scores(c, await listVotes(fs)) : undefined);
}

export const dynamic = "force-dynamic";
const REF = "meta/goatgame";

// A player's own view of เกมจับแพะ. Only their own role: who the other goats are is shown
// to goats only (they play as one team); everyone else learns it at the reveal.
function view(g: Game, me: string, members: Awaited<ReturnType<typeof listMembers>>) {
  const inGame = g.players.includes(me);
  const isGoat = g.goats.includes(me);
  const name = (id: string) => members.find(m => m.id === id)?.nickname ?? "?";
  const started = g.phase !== "off";
  const res = g.phase === "revealed" ? results(g) : null;
  return {
    phase: g.phase,
    goatCount: g.goatCount,
    inGame,
    role: inGame && started ? (isGoat ? { goat: true, mission: g.missions[me] ?? "", partners: g.goats.filter(id => id !== me).map(name) } : { goat: false }) : null,
    seen: g.seen.includes(me),
    roleChanged: g.changed.includes(me), // someone left and this card changed: look again
    players: members.filter(m => g.players.includes(m.id)).map(publicMember),
    myVote: g.votes[me] ?? null,
    voted: Object.keys(g.votes).filter(id => g.players.includes(id)).length,
    total: g.players.length,
    result: res,
    iWon: res ? res.winners.includes(me) : null,
  };
}
const wrap = <T,>(f: () => Promise<T>) => f().catch(e => { if (e instanceof GameError) throw new HttpError(e.status, e.message); throw e; });

export const GET = route(async () => {
  const fs = await db();
  const m = await requireMember(fs);
  const [snap, members, ct] = await Promise.all([fs.doc(REF).get(), listMembers(fs), fs.doc("meta/chudthai").get()]);
  return json({ me: publicMember(m), ...view(readGame(snap.data()), m.id, members), chudthai: await chud(fs, ct.data()) });
});

// seen (opened the secret role card) · vote
export const POST = route(async (req: Request) => {
  const fs = await db();
  const m = await requireMember(fs);
  const b = await body(req);
  const action = str(b.action, 10);
  if (action !== "seen" && action !== "vote") throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");
  const out = await wrap(() => fs.runTransaction(async tx => {
    const ref = fs.doc(REF);
    const [snap, members] = [await tx.get(ref), await listMembers(fs, tx)];
    let g = readGame(snap.data());
    if (action === "seen") {
      if (g.phase !== "off" && g.players.includes(m.id) && (!g.seen.includes(m.id) || g.changed.includes(m.id))) {
        g = { ...g, seen: [...new Set([...g.seen, m.id])], changed: g.changed.filter(x => x !== m.id) };
        tx.update(ref, { seen: g.seen, changed: g.changed, updated_at: now() });
      }
    } else {
      g = vote(g, m.id, b.targets);
      tx.update(ref, { ["votes." + m.id]: g.votes[m.id], updated_at: now() });
      await audit(fs, "member:" + m.id, "game_vote", {}, tx); // who they voted for stays private
    }
    return view(g, m.id, members);
  }));
  return json(out);
});
