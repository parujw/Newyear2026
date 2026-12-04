import { audit, db, listMembers, now } from "@/lib/db";
import { body, HttpError, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { cleanSlides } from "@/lib/wrapped";

// Saves the whole Wrapped deck: { slides, open }.
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const fs = await db();
  const ids = new Set((await listMembers(fs)).map(m => m.id));
  let slides;
  try { slides = cleanSlides(b.slides, ids); } catch (e) { throw new HttpError(400, (e as Error).message); }
  const open = b.open === true;
  await fs.doc("meta/wrapped").set({ slides, open, updated_at: now() });
  await audit(fs, "admin", "wrapped_save", { slides: slides.length, open });
  return json({ slides, open });
});
