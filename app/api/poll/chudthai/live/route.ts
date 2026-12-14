import { cached, cacheOn, db } from "@/lib/db";
import { json, route } from "@/lib/http";
import { readChudThai } from "@/lib/chudthai";
import { listVotes } from "@/lib/chudthaiVotes";
import { TEAMS } from "@/lib/teams";

export const dynamic = "force-dynamic";

// /pollview (public, organizers' choice on 14 Dec): live vote count per team and who voted for which
// team. Vote counts only: no points, bonuses or winner (those are announced on the big screen).
export const GET = route(async () => json(await (cacheOn() ? cached("pollview", 8000, live) : live())));

async function live() {
  const fs = await db();
  const [c, votes] = await Promise.all([fs.doc("meta/chudthai").get().then(s => readChudThai(s.data())), listVotes(fs)]);
  votes.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  const units = [...new Set(votes.map(v => v.unit))].map(u => ({ unit: u, votes: votes.filter(v => v.unit === u).length })).sort((a, b) => b.votes - a.votes);
  return {
    open: c.pollOpen,
    total: votes.length,
    teams: TEAMS.map(t => ({ n: t.n, name: t.name, color: t.color, photo: c.photos[String(t.n)] ?? null, votes: votes.filter(v => v.team === t.n).length })),
    units,
    votes: votes.slice(0, 200),
  };
}
