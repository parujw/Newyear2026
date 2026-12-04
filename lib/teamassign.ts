import { cryptoRandomInt } from "./derange";
import { TEAMS, type TeamNo } from "./teams";

// One of the smallest teams, at random (keeps the four teams balanced).
export function pickTeam(sizes: Record<number, number>): TeamNo {
  const min = Math.min(...TEAMS.map(t => sizes[t.n] ?? 0));
  const pick = TEAMS.filter(t => (sizes[t.n] ?? 0) === min);
  return pick[cryptoRandomInt(pick.length)].n;
}

export function sizesOf(members: { team?: number | null }[]): Record<number, number> {
  const s: Record<number, number> = {};
  for (const m of members) if (m.team) s[m.team] = (s[m.team] ?? 0) + 1;
  return s;
}

// Shuffle ids (Fisher–Yates with crypto randomness), then deal them round-robin into teams 1–4
// starting from a random team: sizes differ by at most one.
export function dealTeams(ids: string[]): Map<string, TeamNo> {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) { const j = cryptoRandomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  const start = cryptoRandomInt(TEAMS.length);
  return new Map(a.map((id, i) => [id, TEAMS[(start + i) % TEAMS.length].n]));
}
