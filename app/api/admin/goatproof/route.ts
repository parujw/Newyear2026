import { audit, db, listMembers, now } from "@/lib/db";
import { body, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { cleanProofs } from "@/lib/goatproof";

export const dynamic = "force-dynamic";
const REF = "meta/goatproof";

// Admin → เกมจับแพะ → หลักฐานภารกิจ (shown on /game/screen after each goat is revealed)
export const GET = route(async () => {
  await requireAdmin();
  const fs = await db();
  const ids = (await listMembers(fs)).map(m => m.id);
  return json({ items: cleanProofs((await fs.doc(REF).get()).data(), ids) });
});

export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const fs = await db();
  const items = cleanProofs(await body(req), (await listMembers(fs)).map(m => m.id));
  await fs.doc(REF).set({ items, updated_at: now() });
  await audit(fs, "admin", "goatproof_save", { items: items.length });
  return json({ items });
});
