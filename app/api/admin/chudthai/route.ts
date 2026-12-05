import { audit, db, now } from "@/lib/db";
import { body, imageUrl, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { isTeam, TEAMS } from "@/lib/teams";
import { readChudThai } from "@/lib/chudthai";

export const dynamic = "force-dynamic";
const REF = "meta/chudthai";

export const GET = route(async () => {
  await requireAdmin();
  const fs = await db();
  return json(readChudThai((await fs.doc(REF).get()).data()));
});

// { photos: {1: url, …}, winner: 1-4 | null, published }
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const photos: Record<string, string> = {};
  const raw = (b.photos ?? {}) as Record<string, unknown>;
  for (const t of TEAMS) { const u = imageUrl(raw[String(t.n)] ?? null); if (u) photos[String(t.n)] = u; }
  const winner = isTeam(b.winner) ? b.winner : null;
  const published = b.published === true;
  const fs = await db();
  const next = { photos, winner, published };
  await fs.doc(REF).set({ ...next, updated_at: now() });
  await audit(fs, "admin", "chudthai_save", { photos: Object.keys(photos).length, winner, published });
  return json(next);
});
