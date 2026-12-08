// Live draw: each member draws the moment they press the button, from the people nobody has drawn yet.
//
// pool   everyone taking part (not opted out)
// drew   members who already drew (givers done)
// taken  members someone already drew (receivers done)
//
// Givers left and receivers left are always the same size. With 2+ left, a full no-self
// matching of the rest always exists (each giver can take anyone but themself). The only
// dead end is one giver left whose only receiver left is themself, so a pick is allowed
// unless it would leave exactly that.

const stuck = (left: string[], open: string[]) => left.length === 1 && open.length === 1 && left[0] === open[0];

export function candidates(pool: readonly string[], drew: ReadonlySet<string>, taken: ReadonlySet<string>, me: string): string[] {
  if (!pool.includes(me) || drew.has(me)) return [];
  const left = pool.filter(p => !drew.has(p) && p !== me);
  const open = pool.filter(p => !taken.has(p));
  return open.filter(r => r !== me && !stuck(left, open.filter(x => x !== r)));
}

// Can this member leave the pool (opt out / be deleted) without breaking the draw?
export function canLeave(pool: readonly string[], drew: ReadonlySet<string>, taken: ReadonlySet<string>, id: string): boolean {
  if (drew.has(id) || taken.has(id)) return false;
  if (!pool.includes(id)) return true;
  const left = pool.filter(p => p !== id && !drew.has(p));
  const open = pool.filter(p => p !== id && !taken.has(p));
  return !stuck(left, open);
}

export type DrawPair = { giver: string; receiver: string };

// Takes one member out of the live draw after people may already have drawn (e.g. someone can't come).
// Everyone else keeps their result, except the one person who had drawn them:
//   swapIn set  → that member (not in the draw yet) takes their place: whoever drew `out` now has
//                 swapIn, and swapIn inherits `out`'s own pick (or draws later, like everyone else).
//   swapIn null → `out` just leaves; whoever drew them gets a new random receiver from the people
//                 nobody has drawn yet (same rules as a normal draw), and `out`'s own pick is freed.
// The organizers never learn who that person was: the server picks, and only the count is returned.
export function withdraw(pool: readonly string[], pairs: readonly DrawPair[], out: string, swapIn: string | null, rand: (n: number) => number) {
  const giver = pairs.find(p => p.receiver === out)?.giver ?? null;
  const pick = pairs.find(p => p.giver === out)?.receiver ?? null;
  if (!pool.includes(out) && !giver && !pick) throw new Error("คนนี้ไม่ได้อยู่ในการจับฉลาก");
  let next: DrawPair[];
  let nextPool: string[];
  let changed = giver ? 1 : 0; // results that change for people other than `out` / swapIn
  if (swapIn) {
    if (swapIn === out) throw new Error("เลือกคนที่จะมาแทนเป็นคนอื่น");
    if (pool.includes(swapIn) || pairs.some(p => p.giver === swapIn || p.receiver === swapIn)) throw new Error("คนที่จะมาแทนต้องยังไม่ได้ร่วมจับฉลาก");
    nextPool = pool.map(p => (p === out ? swapIn : p));
    if (!pool.includes(out)) nextPool.push(swapIn);
    next = pairs.map(p => ({ giver: p.giver === out ? swapIn : p.giver, receiver: p.receiver === out ? swapIn : p.receiver }));
  } else {
    nextPool = pool.filter(p => p !== out);
    next = pairs.filter(p => p.giver !== out && p.receiver !== out);
    if (giver && giver !== out) {
      const c = candidates(nextPool, new Set(next.map(p => p.giver)), new Set(next.map(p => p.receiver)), giver);
      if (c.length) next.push({ giver, receiver: c[rand(c.length)] });
      else {
        // Dead end (e.g. they had drawn each other and everyone else is done): swap with one random
        // other pair A→B, giving giver→B and A→giver. Two results change instead of one.
        const others = next.filter(p => p.giver !== giver && p.receiver !== giver);
        if (!others.length) throw new Error("สุ่มผู้รับใหม่ไม่ได้ ให้เลือกคนอื่นมาแทน");
        const o = others[rand(others.length)];
        next = next.filter(p => p !== o).concat({ giver, receiver: o.receiver }, { giver: o.giver, receiver: giver });
        changed = 2;
      }
    }
  }
  // `out` leaving can strand the last person still to draw (their only name left is their own):
  // one random existing giver A→B gets them instead (A→them), and B is left for them to draw.
  {
    const lft = nextPool.filter(p => !next.some(x => x.giver === p));
    const opn = nextPool.filter(p => !next.some(x => x.receiver === p));
    if (stuck(lft, opn)) {
      const l = lft[0];
      const others = next.filter(p => p.giver !== l && p.receiver !== l);
      if (!others.length) throw new Error("ถอนตอนนี้ไม่ได้ เพื่อนที่เหลือจะจับไม่ได้ ให้เลือกคนอื่นมาแทน");
      const o = others[rand(others.length)];
      next = next.map(p => (p === o ? { giver: o.giver, receiver: l } : p));
      changed += 1;
    }
  }
  // Same guarantees as a normal draw: nobody has themself, no receiver twice, and the rest can still finish.
  const recv = new Set(next.map(p => p.receiver));
  if (next.some(p => p.giver === p.receiver) || recv.size !== next.length || next.some(p => !nextPool.includes(p.giver) || !nextPool.includes(p.receiver))) throw new Error("ผลจับฉลากไม่ถูกต้อง ยกเลิกการเปลี่ยน");
  const left = nextPool.filter(p => !next.some(x => x.giver === p));
  const open = nextPool.filter(p => !recv.has(p));
  if (left.length !== open.length || stuck(left, open)) throw new Error("ถอนตอนนี้ไม่ได้ เพื่อนที่เหลือจะจับไม่ได้ ให้เลือกคนอื่นมาแทน");
  return { pool: nextPool, pairs: next, giver, hadGiver: !!giver, hadPick: !!pick, changed };
}
