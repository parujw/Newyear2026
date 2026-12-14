// Lucky draw (/luckydraw): prizes drawn one at a time on the big screen, slot-machine style.
// A person can win at most once. The winner either takes the prize or gives it up; giving it up puts the
// prize back for a redraw and keeps that person out of later rounds (organizers can put them back).
// Stored in one Firestore doc, meta/luckydraw. Pure logic here so it can be unit-tested.

export type PrizeStatus = "ready" | "drawn" | "claimed";
export type Prize = { id: string; name: string; amount: number | null; note: string; winner: string | null; status: PrizeStatus; at: string | null };
export type Forfeit = { memberId: string; prizeId: string; prizeName: string; at: string };
// hide: what the big screen keeps secret until the winner is shown (the summary is shown at the end).
export type Hide = "none" | "amount" | "all";
// music: the song for /luckydraw (Admin → Lucky Draw, e.g. the whole Skibidi song); null = the Wrapped song.
export type Lucky = { prizes: Prize[]; excluded: string[]; forfeits: Forfeit[]; hide: Hide; music: string | null };
const ASSET = /^\/api\/assets\/[0-9a-f-]{36}$/;
const music = (v: unknown) => (typeof v === "string" && ASSET.test(v) ? v : null);
const isHide = (v: unknown): v is Hide => v === "none" || v === "amount" || v === "all";

export const MAX_PRIZES = 60;
export const DEFAULT_PRIZES = 18;

export class LuckyError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const newId = (k: number) => "p" + Date.now().toString(36) + k.toString(36) + Math.random().toString(36).slice(2, 6);

// 16 prizes, 14,000 บาท, drawn from รางวัลที่ 5 up to รางวัลที่ 1:
//   ที่ 5: 500 × 11 · ที่ 4: 1,000 × 2 · ที่ 3: 1,500 × 1 · ที่ 2: 2,000 × 1 · ที่ 1: 3,000 × 1
export const DEFAULT_TIERS: [name: string, amount: number, count: number][] = [
  ["รางวัลที่ 5", 500, 11], ["รางวัลที่ 4", 1000, 2], ["รางวัลที่ 3", 1500, 1], ["รางวัลที่ 2", 2000, 1], ["รางวัลที่ 1", 3000, 1],
];
// The 13 Dec list first had emoji names; they become รางวัลที่ 1–5 (renaming only, results stay).
export const RENAME_V2: Record<string, string> = {
  "🎁 รางวัลที่ 4": "รางวัลที่ 5", "🥉 รางวัลที่ 3": "รางวัลที่ 4", "🥈 รางวัลที่ 2": "รางวัลที่ 3", "🥇 รางวัลที่ 1": "รางวัลที่ 2", "🏆 รางวัลใหญ่": "รางวัลที่ 1",
};
export const renameV2 = (l: Lucky): Lucky => ({ ...l, prizes: l.prizes.map(p => (RENAME_V2[p.name] ? { ...p, name: RENAME_V2[p.name] } : p)) });
export function defaultLucky(): Lucky {
  const prizes: Prize[] = [];
  for (const [name, amount, count] of DEFAULT_TIERS) {
    for (let i = 0; i < count; i++) prizes.push({ id: "p" + String(prizes.length + 1).padStart(2, "0"), name, amount, note: "", winner: null, status: "ready", at: null });
  }
  return { prizes, excluded: [], forfeits: [], hide: "amount", music: null };
}

// The first version started with 18 plain "รางวัลที่ N" prizes and no amounts. If nobody has changed
// them or drawn yet, they can be swapped for the budget tiers above.
export function isOldUntouchedDefault(l: Lucky): boolean {
  return l.prizes.length === DEFAULT_PRIZES && !l.forfeits.length
    && l.prizes.every((p, k) => p.name === `รางวัลที่ ${k + 1}` && p.amount === null && !p.note && !p.winner);
}

// Nothing drawn yet (no winner, nobody gave a prize up): the prize list can still be replaced wholesale.
export const untouched = (l: Lucky) => !l.forfeits.length && l.prizes.every(p => !p.winner);

// Reads whatever is stored, dropping anything malformed.
export function readLucky(raw: unknown): Lucky {
  if (!raw || typeof raw !== "object") return defaultLucky();
  const r = raw as Record<string, unknown>;
  const prizes = (Array.isArray(r.prizes) ? r.prizes : []).flatMap((x): Prize[] => {
    const p = (x ?? {}) as Record<string, unknown>;
    if (typeof p.id !== "string") return [];
    const status: PrizeStatus = p.status === "drawn" || p.status === "claimed" ? p.status : "ready";
    const winner = typeof p.winner === "string" && status !== "ready" ? p.winner : null;
    return [{ id: p.id, name: typeof p.name === "string" ? p.name : "", amount: typeof p.amount === "number" ? p.amount : null, note: typeof p.note === "string" ? p.note : "", winner, status: winner ? status : "ready", at: typeof p.at === "string" ? p.at : null }];
  });
  const excluded = (Array.isArray(r.excluded) ? r.excluded : []).filter((x): x is string => typeof x === "string");
  const forfeits = (Array.isArray(r.forfeits) ? r.forfeits : []).flatMap((x): Forfeit[] => {
    const f = (x ?? {}) as Record<string, unknown>;
    return typeof f.memberId === "string" ? [{ memberId: f.memberId, prizeId: String(f.prizeId ?? ""), prizeName: String(f.prizeName ?? ""), at: String(f.at ?? "") }] : [];
  });
  return { prizes, excluded, forfeits, hide: isHide(r.hide) ? r.hide : "amount", music: music(r.music) };
}

// Who can still be drawn: in the member list, not left out, not a winner already, not someone who gave a prize up.
export function pool(l: Lucky, memberIds: string[]): string[] {
  const out = new Set([...l.excluded, ...l.forfeits.map(f => f.memberId), ...l.prizes.flatMap(p => (p.winner ? [p.winner] : []))]);
  return memberIds.filter(id => !out.has(id));
}

// The prize on stage: the first one not yet handed out.
export const current = (l: Lucky) => l.prizes.find(p => p.status !== "claimed") ?? null;

const findPrize = (l: Lucky, id: unknown) => {
  const p = l.prizes.find(x => x.id === id);
  if (!p) throw new LuckyError(404, "ไม่พบรางวัลนี้");
  return p;
};
const withPrize = (l: Lucky, id: string, patch: Partial<Prize>): Lucky => ({ ...l, prizes: l.prizes.map(p => (p.id === id ? { ...p, ...patch } : p)) });

export type Act =
  | { action: "spin"; prizeId: string }
  | { action: "claim"; prizeId: string }
  | { action: "forfeit"; prizeId: string }
  | { action: "undo"; prizeId: string }
  | { action: "restore"; memberId: string }
  | { action: "pool"; ids: string[]; in: boolean }
  | { action: "reset" };

// Applies one action. `rand(n)` returns a whole number 0..n-1. Repeating a spin or a decision
// (a double press on the clicker) gives the same answer instead of drawing again.
export function apply(l: Lucky, act: Act, memberIds: string[], rand: (n: number) => number, nowIso: string): { next: Lucky; winner?: string; changed: boolean } {
  switch (act.action) {
    case "spin": {
      const p = findPrize(l, act.prizeId);
      if (p.status === "drawn") return { next: l, winner: p.winner!, changed: false };
      if (p.status === "claimed") throw new LuckyError(409, "รางวัลนี้มีผู้รับไปแล้ว");
      const c = current(l);
      if (c && c.id !== p.id) throw new LuckyError(409, `ต้องสุ่ม “${c.name}” ก่อน`);
      const left = pool(l, memberIds);
      if (!left.length) throw new LuckyError(409, "ไม่มีรายชื่อเหลือให้สุ่มแล้ว");
      const w = left[rand(left.length)];
      return { next: withPrize(l, p.id, { winner: w, status: "drawn", at: nowIso }), winner: w, changed: true };
    }
    case "claim": {
      const p = findPrize(l, act.prizeId);
      if (p.status === "claimed") return { next: l, winner: p.winner!, changed: false };
      if (p.status !== "drawn") throw new LuckyError(409, "ยังไม่ได้สุ่มรางวัลนี้");
      return { next: withPrize(l, p.id, { status: "claimed", at: nowIso }), winner: p.winner!, changed: true };
    }
    case "forfeit": {
      const p = findPrize(l, act.prizeId);
      if (p.status === "ready") return { next: l, changed: false };
      if (p.status !== "drawn") throw new LuckyError(409, "รับรางวัลไปแล้ว ถ้าจะเปลี่ยนให้ยกเลิกผลในหน้า Admin");
      const f: Forfeit = { memberId: p.winner!, prizeId: p.id, prizeName: p.name, at: nowIso };
      return { next: { ...withPrize(l, p.id, { winner: null, status: "ready", at: null }), forfeits: [...l.forfeits, f] }, winner: p.winner!, changed: true };
    }
    case "undo": {
      const p = findPrize(l, act.prizeId);
      if (p.status === "ready") return { next: l, changed: false };
      return { next: withPrize(l, p.id, { winner: null, status: "ready", at: null }), winner: p.winner!, changed: true };
    }
    case "restore": {
      if (!l.forfeits.some(f => f.memberId === act.memberId)) return { next: l, changed: false };
      return { next: { ...l, forfeits: l.forfeits.filter(f => f.memberId !== act.memberId) }, changed: true };
    }
    // Put people in or take them out of the bowl, any time (also mid-draw). Winners keep their prize;
    // taking a winner out only matters if their result is undone later.
    case "pool": {
      const known = new Set(memberIds);
      const ids = act.ids.filter(id => known.has(id));
      if (!ids.length) throw new LuckyError(404, "ไม่พบรายชื่อนี้");
      const set = new Set(l.excluded);
      for (const id of ids) { if (act.in) set.delete(id); else set.add(id); }
      const excluded = [...set];
      const changed = excluded.length !== l.excluded.length || excluded.some(id => !l.excluded.includes(id));
      return { next: changed ? { ...l, excluded } : l, changed };
    }
    case "reset":
      return { next: { ...l, prizes: l.prizes.map(p => ({ ...p, winner: null, status: "ready" as const, at: null })), forfeits: [] }, changed: true };
  }
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// The admin's edit of the prize list and who is left out. Results already drawn stay attached to their
// prize (matched by id); a prize that has a winner cannot be removed until its result is undone.
export function editLucky(l: Lucky, input: { prizes?: unknown; excluded?: unknown; hide?: unknown; music?: unknown }, memberIds: string[]): Lucky {
  if (input.prizes === undefined && "music" in input) return { ...l, music: music(input.music) };
  if (!Array.isArray(input.prizes)) throw new LuckyError(400, "รูปแบบรายการรางวัลไม่ถูกต้อง");
  if (input.prizes.length > MAX_PRIZES) throw new LuckyError(400, `ใส่ได้ไม่เกิน ${MAX_PRIZES} รางวัล`);
  const old = new Map(l.prizes.map(p => [p.id, p]));
  const seen = new Set<string>();
  const prizes = input.prizes.map((raw, k): Prize => {
    const r = (raw ?? {}) as Record<string, unknown>;
    let id = typeof r.id === "string" && /^[a-z0-9]{1,40}$/i.test(r.id) ? r.id : "";
    if (!id || seen.has(id)) id = newId(k);
    seen.add(id);
    const name = text(r.name, 80) || `รางวัลที่ ${k + 1}`;
    const n = typeof r.amount === "number" ? r.amount : typeof r.amount === "string" && r.amount.trim() ? Number(r.amount.replace(/[,\s]/g, "")) : null;
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > 10_000_000)) throw new LuckyError(400, `จำนวนเงินของ “${name}” ไม่ถูกต้อง`);
    const was = old.get(id);
    return { id, name, amount: n === null ? null : Math.round(n * 100) / 100, note: text(r.note, 120), winner: was?.winner ?? null, status: was?.status ?? "ready", at: was?.at ?? null };
  });
  const kept = new Set(prizes.map(p => p.id));
  const lost = l.prizes.find(p => p.winner && !kept.has(p.id));
  if (lost) throw new LuckyError(409, `“${lost.name}” มีผู้ได้รางวัลแล้ว ยกเลิกผลก่อนจึงจะลบได้`);
  const ids = new Set(memberIds);
  // Who is in the bowl is changed live with the "pool" action; an edit without `excluded` keeps it as is.
  const excluded = input.excluded === undefined ? l.excluded
    : [...new Set((Array.isArray(input.excluded) ? input.excluded : []).filter((x): x is string => typeof x === "string" && ids.has(x)))];
  return { ...l, prizes, excluded, hide: isHide(input.hide) ? input.hide : l.hide };
}
