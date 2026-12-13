import { audit, db, listMembers, now } from "@/lib/db";
import { body, HttpError, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { cleanSlides, cleanSounds } from "@/lib/wrapped";

// Saves the whole meeting deck: { slides, open, sounds } (same shape as Wrapped).
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const fs = await db();
  const ids = new Set((await listMembers(fs)).map(m => m.id));
  let slides;
  try { slides = cleanSlides(b.slides, ids); } catch (e) { throw new HttpError(400, (e as Error).message); }
  const open = b.open === true;
  const sounds = cleanSounds(b.sounds);
  await fs.doc("meta/meeting").set({ slides, open, sounds, updated_at: now() });
  await audit(fs, "admin", "meeting_save", { slides: slides.length, open });
  return json({ slides, open, sounds });
});
