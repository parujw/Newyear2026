import { audit, db, now } from "@/lib/db";
import { body, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { cleanPhotos } from "@/lib/photos";

export const dynamic = "force-dynamic";

// Admin → ประมวลภาพ: saves the montage list and the gallery for /photo.
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const p = cleanPhotos(await body(req));
  const fs = await db();
  await fs.doc("meta/photos").set({ ...p, updated_at: now() });
  await audit(fs, "admin", "photos_save", { montages: p.montages.length, items: p.items.length });
  return json(p);
});
