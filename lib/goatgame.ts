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
  return { phase: "off", goatCount: 2, missionList: DEFAULT_MISSIONS, players: [], goats: [], missions: {}, seen: [], votes: {} };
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
    players: strs(r.players), goats: strs(r.goats), missions, seen: strs(r.seen), votes,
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
  return { ...g, phase: "playing", goats, missions, seen: [], votes: {} };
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
