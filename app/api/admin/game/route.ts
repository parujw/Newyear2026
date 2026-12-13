import { randomInt } from "node:crypto";
import { audit, db, listMembers, now, publicMember } from "@/lib/db";
import { body, HttpError, json, route, str } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { advance, configure, defaultGame, GameError, readGame, removePlayer, results, setGoats, start, type Game } from "@/lib/goatgame";

export const dynamic = "force-dynamic";
const REF = "meta/goatgame";

// Organizers run the game but, like everyone else, do not see who the goats are until the reveal:
// before that only counts are returned.
function view(g: Game, members: Awaited<ReturnType<typeof listMembers>>) {
  const revealed = g.phase === "revealed";
  return {
    phase: g.phase,
    goatCount: g.goatCount,
    missionList: g.missionList,
    players: g.players,
    seen: g.seen.filter(id => g.players.includes(id)).length,
    voted: Object.keys(g.votes).filter(id => g.players.includes(id)).length,
    result: revealed ? results(g) : null,
    members: members.map(m => ({ ...publicMember(m), rsvp: m.rsvp })),
  };
}
const wrap = <T,>(f: () => Promise<T>) => f().catch(e => { if (e instanceof GameError) throw new HttpError(e.status, e.message); throw e; });
const defaultPlayers = (members: Awaited<ReturnType<typeof listMembers>>) => members.filter(m => m.rsvp !== "no").map(m => m.id);

export const GET = route(async () => {
  await requireAdmin();
  const fs = await db();
  const [snap, members] = await Promise.all([fs.doc(REF).get(), listMembers(fs)]);
  const g = snap.exists ? readGame(snap.data()) : { ...defaultGame(), players: defaultPlayers(members) };
  return json(view(g, members));
});

// Settings: number of goats, missions, who plays. Only before the game starts.
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const fs = await db();
  const out = await wrap(() => fs.runTransaction(async tx => {
    const ref = fs.doc(REF);
    const [snap, members] = [await tx.get(ref), await listMembers(fs, tx)];
    const g = configure(readGame(snap.data()), b, members.map(m => m.id));
    tx.set(ref, { ...g, updated_at: now() });
    await audit(fs, "admin", "game_config", { goats: g.goatCount, players: g.players.length, missions: g.missionList.length }, tx);
    return view(g, members);
  }));
  return json(out);
});

// start (draw the goats) · goats (the organizers choose them) · voting · reveal · remove · reset
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const action = str(b.action, 10);
  let reason = "";
  if (action === "reset") {
    if (str(b.confirm, 20) !== "RESET") throw new HttpError(400, "พิมพ์คำว่า RESET เพื่อยืนยัน");
    reason = str(b.reason, 300);
    if (!reason) throw new HttpError(400, "ใส่เหตุผลการ Reset ก่อน (บันทึกลง Audit Log)");
  } else if (action === "remove") {
    reason = str(b.reason, 300);
    if (!reason) throw new HttpError(400, "ใส่เหตุผลก่อน (บันทึกลง Audit Log)");
  } else if (action === "goats") {
    reason = str(b.reason, 300);
  } else if (action !== "start" && action !== "voting" && action !== "reveal") throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");
  const fs = await db();
  const out = await wrap(() => fs.runTransaction(async tx => {
    const ref = fs.doc(REF);
    const [snap, members] = [await tx.get(ref), await listMembers(fs, tx)];
    let g = snap.exists ? readGame(snap.data()) : { ...defaultGame(), players: defaultPlayers(members) };
    if (action === "start") g = start(g, n => randomInt(n));
    else if (action === "voting") g = advance(g, "voting");
    else if (action === "reveal") g = advance(g, "revealed");
    else if (action === "remove") g = removePlayer(g, str(b.id, 64), n => randomInt(n));
    else if (action === "goats") g = setGoats(g, (Array.isArray(b.ids) ? b.ids : []).filter((x): x is string => typeof x === "string"), n => randomInt(n));
    else g = { ...g, phase: "off", goats: [], missions: {}, seen: [], votes: {}, changed: [] };
    tx.set(ref, { ...g, updated_at: now() });
    const detail: Record<string, unknown> = { players: g.players.length, goats: g.goatCount };
    if (reason) detail.reason = reason;
    // never whether they were a goat
    if (action === "remove") detail.removed = members.find(m => m.id === str(b.id, 64))?.nickname ?? str(b.id, 64);
    if (action === "reveal") {
      const r = results(g);
      const nick = (id: string) => members.find(m => m.id === id)?.nickname ?? id;
      Object.assign(detail, { goatNames: r.goats.map(x => nick(x.id)), allCaught: r.allCaught, winners: r.winners.length });
    }
    await audit(fs, "admin", "game_" + action, detail, tx);
    return view(g, members);
  }));
  return json(out);
});
