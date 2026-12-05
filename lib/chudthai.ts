// Mission 1 · Chud Thai: organizers upload one photo per team, then publish them for everyone.
import { isTeam } from "./teams";

export type ChudThai = { photos: Record<string, string>; winner: number | null; published: boolean };

export function readChudThai(raw: unknown): ChudThai {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const photos: Record<string, string> = {};
  for (const [k, v] of Object.entries((r.photos ?? {}) as Record<string, unknown>)) if (isTeam(Number(k)) && typeof v === "string" && v) photos[k] = v;
  return { photos, winner: isTeam(r.winner) ? (r.winner as number) : null, published: r.published === true };
}

// What members see: nothing until published.
export const publicChudThai = (c: ChudThai) => (c.published ? { photos: c.photos, winner: c.winner } : null);
