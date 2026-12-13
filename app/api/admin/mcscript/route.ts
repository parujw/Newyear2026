import { audit, db, now } from "@/lib/db";
import { body, HttpError, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { DEFAULT_MC_SCRIPT } from "@/lib/mcScript";

export const dynamic = "force-dynamic";

// The hosts' script (Admin → สคริปพิธีกร). Organizers only.
export const GET = route(async () => {
  await requireAdmin();
  const fs = await db();
  const d = (await fs.doc("meta/mcscript").get()).data();
  return json({ text: typeof d?.text === "string" ? d.text : DEFAULT_MC_SCRIPT, edited: !!d, default: DEFAULT_MC_SCRIPT });
});

export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  if (typeof b.text !== "string") throw new HttpError(400, "ไม่มีข้อความ");
  const text = b.text.replace(/\r/g, "").slice(0, 30000);
  const fs = await db();
  await fs.doc("meta/mcscript").set({ text, updated_at: now() });
  await audit(fs, "admin", "mcscript_save", { chars: text.length });
  return json({ text, edited: true, default: DEFAULT_MC_SCRIPT });
});
