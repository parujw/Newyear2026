// เกมจับแพะ (/game): a few secret "goats" (spies) hide among the players, each with a secret mission.
// Every player sees only their own role. At the end everyone votes; goats with the most votes are caught.
// All goats caught → everyone except the goats wins. Any goat who escapes wins.
// Stored in meta/goatgame. Nobody (not even the organizers) sees who the goats are before the reveal.
// Pure logic here so it can be unit-tested.

export type GamePhase = "off" | "playing" | "voting" | "revealed";
export type Game = {
  phase: GamePhase;
  goatCount: number;
  missionList: string[];
  players: string[];               // member ids in the game
  goats: string[];                 // secret until revealed
  missions: Record<string, string>; // goat id → mission
  seen: string[];                  // players who opened their role
  votes: Record<string, string[]>; // voter id → suspects
  changed: string[];               // players whose role card changed (someone left): show a notice
};
export type Result = {
  tally: { id: string; votes: number }[]; // everyone, most votes first
  goats: { id: string; mission: string; votes: number; caught: boolean }[];
  allCaught: boolean;
  winners: string[];                // who gets a prize
};

export const MIN_GOATS = 1;
export const MAX_GOATS = 3;

export const DEFAULT_MISSIONS = [
  "ทำให้คนอื่นพูดคำว่า “แบ๊ะ” ให้ได้ 3 คน",
  "ชวนคนอย่างน้อย 4 คนถ่ายเซลฟี่ด้วยกัน โดยไม่บอกเหตุผล",
  "ชนแก้วกับคนให้ครบ 8 คน พร้อมพูดว่า “ปีหน้าแบ๊ะกันเอาทุกคน!”",
  "ตอบทุกคำถามด้วย “Done kub / Done ka” ให้ได้ 5 ครั้ง",
  "ชมคนอื่นด้วยคำที่ขึ้นต้นด้วย พ. ให้ได้ 5 คน เช่น “พ.เพอร์เฟกต์”",
  "ทำให้ใครสักคนเล่าเรื่องน้ำท่วมปีนี้ให้ฟัง",
  "ถามคนอื่นว่า “ปีหน้าธีมแต่งกายอะไรดี” ให้ได้ 4 คน",
  "แอบพูดคำว่า “สาธุ” ในวงสนทนาให้ได้ 3 ครั้งโดยไม่มีใครทัก",
];

export class GameError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export function defaultGame(): Game {
  return { phase: "off", goatCount: 2, missionList: DEFAULT_MISSIONS, players: [], goats: [], missions: {}, seen: [], votes: {}, changed: [] };
}

const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export function readGame(raw: unknown): Game {
  if (!raw || typeof raw !== "object") return defaultGame();
  const r = raw as Record<string, unknown>;
  const phase: GamePhase = r.phase === "playing" || r.phase === "voting" || r.phase === "revealed" ? r.phase : "off";
  const n = Number(r.goatCount);
  const missions: Record<string, string> = {};
  for (const [k, v] of Object.entries((r.missions ?? {}) as Record<string, unknown>)) if (typeof v === "string") missions[k] = v;
  const votes: Record<string, string[]> = {};
  for (const [k, v] of Object.entries((r.votes ?? {}) as Record<string, unknown>)) votes[k] = strs(v);
  const list = strs(r.missionList);
  return {
    phase,
    goatCount: Number.isInteger(n) && n >= MIN_GOATS && n <= MAX_GOATS ? n : 2,
    missionList: list.length ? list : DEFAULT_MISSIONS,
    players: strs(r.players), goats: strs(r.goats), missions, seen: strs(r.seen), votes, changed: strs(r.changed),
  };
}

// Organizers' settings, only while the game has not started.
export function configure(g: Game, input: { goatCount?: unknown; missionList?: unknown; players?: unknown }, memberIds: string[]): Game {
  if (g.phase !== "off") throw new GameError(409, "เกมเริ่มแล้ว แก้การตั้งค่าไม่ได้ (Reset ก่อน)");
  const n = Number(input.goatCount ?? g.goatCount);
  if (!Number.isInteger(n) || n < MIN_GOATS || n > MAX_GOATS) throw new GameError(400, `จำนวนแพะต้องเป็น ${MIN_GOATS}–${MAX_GOATS} ตัว`);
  const missionList = input.missionList === undefined ? g.missionList : strs(input.missionList).map(s => s.trim().slice(0, 160)).filter(Boolean).slice(0, 30);
  const ids = new Set(memberIds);
  const players = input.players === undefined ? g.players : [...new Set(strs(input.players).filter(id => ids.has(id)))];
  return { ...g, goatCount: n, missionList: missionList.length ? missionList : DEFAULT_MISSIONS, players };
}

// Picks the goats and hands each one a different mission. `rand(n)` → whole number 0..n-1.
export function start(g: Game, rand: (n: number) => number): Game {
  if (g.phase !== "off") throw new GameError(409, "เกมเริ่มไปแล้ว");
  if (g.players.length < g.goatCount * 2 + 1) throw new GameError(400, `ผู้เล่นน้อยเกินไป ต้องมีอย่างน้อย ${g.goatCount * 2 + 1} คน`);
  const pool = [...g.players];
  const goats: string[] = [];
  for (let i = 0; i < g.goatCount; i++) goats.push(pool.splice(rand(pool.length), 1)[0]);
  const list = [...g.missionList];
  const missions: Record<string, string> = {};
  for (const id of goats) missions[id] = list.length ? list.splice(rand(list.length), 1)[0] : DEFAULT_MISSIONS[0];
  return { ...g, phase: "playing", goats, missions, seen: [], votes: {}, changed: [] };
}

// Someone can't come any more (e.g. ฟิว): take them out, even mid-game. If they were a goat, a random
// non-goat player becomes a goat in their place with the same mission, so the number of goats stays and
// the organizers can't tell from the outside whether they were one. Votes that named them are cleared
// so those voters vote again. Everyone left is asked to look at their card again. Not after the reveal.
export function removePlayer(g: Game, id: string, rand: (n: number) => number): Game {
  if (!g.players.includes(id)) throw new GameError(404, "คนนี้ไม่ได้อยู่ในเกม");
  if (g.phase === "revealed") throw new GameError(409, "เฉลยไปแล้ว เอาชื่อออกไม่ได้");
  const players = g.players.filter(p => p !== id);
  if (g.phase === "off") return { ...g, players };
  if (players.length < g.goatCount * 2 + 1) throw new GameError(409, `ผู้เล่นจะเหลือน้อยเกินไป (ต้องมีอย่างน้อย ${g.goatCount * 2 + 1} คน)`);
  let goats = g.goats;
  const missions = { ...g.missions };
  if (goats.includes(id)) {
    const pool = players.filter(p => !goats.includes(p));
    const sub = pool[rand(pool.length)];
    goats = goats.map(x => (x === id ? sub : x));
    missions[sub] = missions[id] ?? DEFAULT_MISSIONS[0];
  }
  delete missions[id];
  const votes: Record<string, string[]> = {};
  for (const [voter, ts] of Object.entries(g.votes)) if (voter !== id && !ts.includes(id)) votes[voter] = ts;
  // Everyone left gets "look at your card again", goat replaced or not, so nobody can tell from who
  // got the notice whether the person who left was a goat.
  return { ...g, players, goats, missions, seen: g.seen.filter(p => p !== id), votes, changed: players };
}

// The organizers choose the goats themselves (e.g. เติ้ล and ไต้ฝุ่น). Before the game it starts the game
// with these goats; mid-game it swaps them in, keeping the missions already handed out (a goat who stays
// keeps theirs), and everyone is asked to look at their card again. Not after the reveal.
export function setGoats(g: Game, ids: string[], rand: (n: number) => number): Game {
  if (g.phase === "revealed") throw new GameError(409, "เฉลยไปแล้ว เปลี่ยนแพะไม่ได้");
  const want = [...new Set(ids)];
  if (!want.length || want.length > 3) throw new GameError(400, "เลือกแพะ 1–3 คน");
  if (want.some(id => !g.players.includes(id))) throw new GameError(400, "แพะต้องเป็นผู้เล่นในเกม");
  if (g.players.length < want.length * 2 + 1) throw new GameError(400, `ผู้เล่นน้อยเกินไป ต้องมีอย่างน้อย ${want.length * 2 + 1} คน`);
  if (g.phase === "off") {
    const list = [...g.missionList];
    const missions: Record<string, string> = {};
    for (const id of want) missions[id] = list.length ? list.splice(rand(list.length), 1)[0] : DEFAULT_MISSIONS[0];
    return { ...g, phase: "playing", goatCount: want.length, goats: want, missions, seen: [], votes: {}, changed: [] };
  }
  const same = want.length === g.goats.length && want.every(id => g.goats.includes(id));
  if (same) return g;
  const spare = g.goats.filter(id => !want.includes(id)).map(id => g.missions[id]).filter(Boolean);
  const used = new Set(Object.values(g.missions));
  const fresh = g.missionList.filter(m => !used.has(m));
  const missions: Record<string, string> = {};
  for (const id of want) missions[id] = g.missions[id] ?? spare.shift() ?? (fresh.length ? fresh.splice(rand(fresh.length), 1)[0] : DEFAULT_MISSIONS[0]);
  return { ...g, goatCount: want.length, goats: want, missions, changed: [...g.players] };
}

export function advance(g: Game, to: "voting" | "revealed"): Game {
  if (to === "voting" && g.phase !== "playing") throw new GameError(409, "ต้องเริ่มเกมก่อนจึงจะเปิดโหวตได้");
  if (to === "revealed" && g.phase !== "voting") throw new GameError(409, "ต้องเปิดโหวตก่อนจึงจะเฉลยได้");
  return { ...g, phase: to };
}

export function vote(g: Game, voter: string, targets: unknown): Game {
  if (g.phase !== "voting") throw new GameError(409, g.phase === "revealed" ? "เฉลยไปแล้ว" : "ยังไม่เปิดโหวต");
  if (!g.players.includes(voter)) throw new GameError(403, "คุณไม่ได้อยู่ในเกมนี้");
  const t = [...new Set(strs(targets))];
  if (t.length !== g.goatCount) throw new GameError(400, `เลือกผู้ต้องสงสัยให้ครบ ${g.goatCount} คน`);
  if (t.includes(voter)) throw new GameError(400, "โหวตตัวเองไม่ได้");
  if (!t.every(id => g.players.includes(id))) throw new GameError(400, "มีชื่อที่ไม่ได้อยู่ในเกม");
  return { ...g, votes: { ...g.votes, [voter]: t } };
}

// A goat is caught when it is among the most-voted players: its votes reach the goatCount-th highest
// count (ties at that line count as caught) and it got at least one vote.
export function results(g: Game): Result {
  const count = new Map(g.players.map(id => [id, 0]));
  for (const [voter, ts] of Object.entries(g.votes)) {
    if (!g.players.includes(voter)) continue;
    for (const t of ts) if (count.has(t)) count.set(t, count.get(t)! + 1);
  }
  const tally = [...count].map(([id, votes]) => ({ id, votes })).sort((a, b) => b.votes - a.votes);
  const line = tally[Math.min(g.goatCount, tally.length) - 1]?.votes ?? 0;
  const goats = g.goats.map(id => {
    const v = count.get(id) ?? 0;
    return { id, mission: g.missions[id] ?? "", votes: v, caught: v > 0 && v >= line };
  });
  const allCaught = goats.length > 0 && goats.every(x => x.caught);
  const winners = allCaught ? g.players.filter(id => !g.goats.includes(id)) : goats.filter(x => !x.caught).map(x => x.id);
  return { tally, goats, allCaught, winners };
}
