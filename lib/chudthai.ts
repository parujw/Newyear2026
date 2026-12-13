// Mission 1 · Chud Thai: organizers upload one photo per team, then publish them for everyone.
// Other departments vote at /pollchudthai (name + department, one vote per person). Score = votes × points
// per vote + bonus missions (e.g. someone doing a somersault in the photo). The points are set in Admin.
// Pure logic here so it can be unit-tested.
// (no imports: the unit tests load this file directly)
const TEAMS = [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }] as const;
const isTeam = (v: unknown): v is 1 | 2 | 3 | 4 => v === 1 || v === 2 || v === 3 || v === 4;

export const UNITS = ["รยย.", "ผคย.", "ผรย.", "พฮย.", "พคย.", "กยย.", "ธม."] as const;
export const isUnit = (v: unknown): v is (typeof UNITS)[number] => typeof v === "string" && (UNITS as readonly string[]).includes(v);

export type Bonus = { id: string; label: string; points: number; teams: number[] };
export type ChudThai = {
  photos: Record<string, string>;
  winner: number | null;
  published: boolean;   // members see the photos
  pollOpen: boolean;    // /pollchudthai accepts votes
  votePoints: number;   // points per vote
  bonuses: Bonus[];
  showScores: boolean;  // members see the scores
  rules: string;        // contest rules, shown once rulesOpen
  rulesOpen: boolean;   // rules + bonus missions revealed (on the day)
};
export type Vote = { name: string; unit: string; team: number };
export type Score = { team: number; votes: number; votePoints: number; bonus: number; total: number; bonuses: { label: string; points: number }[] };

// The real mission is typed in Admin (this repo is public, so the secret stays out of the code).
export const DEFAULT_BONUSES: Bonus[] = [{ id: "b1", label: "ภารกิจพิเศษ", points: 50, teams: [] }];
export const OLD_RULES = "ถ่ายรูปทีมในธีม Chud Thai ระหว่างเดินชมวัดอรุณ ทีมละ 1 รูป\nหน่วยงานอื่นร่วมโหวตรูปที่ชอบ คนละ 1 โหวต\nทำภารกิจพิเศษสำเร็จ ได้คะแนนเพิ่ม";
export const DEFAULT_RULES = "ถ่ายรูปทีมแพะในชุดไทย ระหว่างเดินชมวัดอรุณ ทีมละ 1 รูป\nธีม “ความงามที่จับต้องไม่ได้” และรูปต้องสื่อถึงชื่อทีมของตัวเอง\nหน่วยงานอื่นร่วมโหวตรูปที่ชอบ คนละ 1 โหวต\nทำภารกิจพิเศษสำเร็จ ได้คะแนนเพิ่ม";

const num = (v: unknown, d: number) => { const n = Number(v); return v !== "" && v !== null && Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n) : d; };

export function cleanBonuses(v: unknown): Bonus[] {
  if (!Array.isArray(v)) return [];
  const out: Bonus[] = [];
  const used = new Set<string>();
  for (const [k, x] of v.slice(0, 20).entries()) {
    if (!x || typeof x !== "object") continue;
    const b = x as Record<string, unknown>;
    const label = typeof b.label === "string" ? b.label.trim().slice(0, 100) : "";
    if (!label) continue;
    let id = typeof b.id === "string" && /^[a-z0-9]{1,12}$/.test(b.id) ? b.id : "b" + (k + 1);
    while (used.has(id)) id += "x";
    used.add(id);
    const teams = Array.isArray(b.teams) ? [...new Set(b.teams.map(Number).filter(isTeam))].sort() : [];
    out.push({ id, label, points: num(b.points, 0), teams });
  }
  return out;
}

export function readChudThai(raw: unknown): ChudThai {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const photos: Record<string, string> = {};
  for (const [k, v] of Object.entries((r.photos ?? {}) as Record<string, unknown>)) if (isTeam(Number(k)) && typeof v === "string" && v) photos[k] = v;
  return {
    photos,
    winner: isTeam(r.winner) ? (r.winner as number) : null,
    published: r.published === true,
    pollOpen: r.pollOpen === true,
    votePoints: num(r.votePoints, 5),
    bonuses: Array.isArray(r.bonuses) ? cleanBonuses(r.bonuses) : DEFAULT_BONUSES,
    showScores: r.showScores === true,
    rules: typeof r.rules === "string" ? r.rules : DEFAULT_RULES,
    rulesOpen: r.rulesOpen === true,
  };
}

// Applies an organizer edit; only the given keys change.
export function editChudThai(c: ChudThai, b: Record<string, unknown>, photoUrl: (v: unknown) => string | null): ChudThai {
  const next = { ...c };
  if (b.photos !== undefined) {
    const raw = (b.photos ?? {}) as Record<string, unknown>;
    next.photos = {};
    for (const t of TEAMS) { const u = photoUrl(raw[String(t.n)] ?? null); if (u) next.photos[String(t.n)] = u; }
  }
  if (b.winner !== undefined) next.winner = isTeam(b.winner) ? b.winner : null;
  for (const k of ["published", "pollOpen", "showScores", "rulesOpen"] as const) if (b[k] !== undefined) next[k] = b[k] === true;
  if (b.votePoints !== undefined) next.votePoints = num(b.votePoints, c.votePoints);
  if (b.bonuses !== undefined) next.bonuses = cleanBonuses(b.bonuses);
  if (typeof b.rules === "string") next.rules = b.rules.replace(/\r/g, "").trim().slice(0, 1500);
  return next;
}

// One vote per judge: a nickname + department votes once. A nickname already used in that department
// is refused (the judge adds a word to make it their own, e.g. แนน → แนนโน๊ะ). Spaces and case don't count.
export const voterKey = (name: string, unit: string) => unit + "|" + name.normalize("NFC").replace(/\s+/g, "").toLowerCase();
export const takenMessage = (name: string, unit: string) =>
  `ชื่อเล่น “${name}” ของ ${unit} โหวตไปแล้ว ถ้าคุณยังไม่ได้โหวต ให้เติมคำต่อท้ายชื่อเล่น เช่น แนน → แนนโน๊ะ`;

export function checkVoter(b: Record<string, unknown>): { name: string; unit: string } {
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim().slice(0, 30) : "";
  if (name.length < 2) throw new Error("กรอกชื่อเล่นก่อนโหวต");
  if (!isUnit(b.unit)) throw new Error("เลือกหน่วยงานก่อนโหวต");
  return { name, unit: b.unit };
}

export function checkVote(b: Record<string, unknown>): Vote {
  const who = checkVoter(b);
  const team = Number(b.team);
  if (!isTeam(team)) throw new Error("เลือกทีมที่ชอบก่อนโหวต");
  return { ...who, team };
}

export function scores(c: ChudThai, votes: Vote[]): Score[] {
  return TEAMS.map(t => {
    const n = votes.filter(v => v.team === t.n).length;
    const bs = c.bonuses.filter(b => b.teams.includes(t.n)).map(b => ({ label: b.label, points: b.points }));
    const bonus = bs.reduce((s, b) => s + b.points, 0);
    return { team: t.n, votes: n, votePoints: n * c.votePoints, bonus, total: n * c.votePoints + bonus, bonuses: bs };
  });
}

// What members see: nothing until published; scores only when the organizers show them.
// Rules + bonus missions only once revealed (the bonus missions are a surprise until the day).
export const publicRules = (c: ChudThai) =>
  c.rulesOpen ? { text: c.rules, votePoints: c.votePoints, bonuses: c.bonuses.map(b => ({ label: b.label, points: b.points })) } : null;

// What members see: photos once published, scores when shown, rules once revealed.
export const publicChudThai = (c: ChudThai, sc?: Score[]) =>
  c.published || c.rulesOpen
    ? { photos: c.published ? c.photos : {}, winner: c.published ? c.winner : null, scores: c.published && c.showScores && sc ? sc : null, rules: publicRules(c) }
    : null;
