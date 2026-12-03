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
