import { db, listMembers, publicMember } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";
import { isAdmin, memberId } from "@/lib/auth";
import { cleanSounds, starterSlides, type Wrapped } from "@/lib/wrapped";
import { withLinePack } from "@/lib/wrappedLine";
import { withSpark } from "@/lib/wrappedSpark";
import { finalOrder } from "@/lib/wrappedFinal";

export const dynamic = "force-dynamic";

async function loadWrapped(fs: Awaited<ReturnType<typeof db>>, idOf: (nickname: string) => string | undefined): Promise<Wrapped> {
  const d = (await fs.doc("meta/wrapped").get()).data();
  return d
    ? { slides: d.slides ?? [], open: d.open === true, sounds: cleanSounds(d.sounds) }
    : { slides: finalOrder(withSpark(withLinePack(starterSlides(), idOf), idOf)), open: false, sounds: cleanSounds(null) };
}

// The Wrapped deck for /presentation. Organizers always see it (hidden slides included);
// members only once the organizers switch on "open to members" (e.g. after the party).
export const GET = route(async () => {
  const fs = await db();
  const admin = await isAdmin();
  const rows = await listMembers(fs);
  const w = await loadWrapped(fs, n => rows.find(m => m.nickname === n)?.id);
  if (!admin) {
    if (!(await memberId())) throw new HttpError(401, "เปิดหน้านี้จากเครื่องทีมจัดงาน (เข้าระบบ Admin ก่อน)");
    if (!w.open) throw new HttpError(403, "ทีมงานยังไม่เปิดให้ดู Wrapped รอดูพร้อมกันในงานนะ");
  }
  const slides = admin ? w.slides : w.slides.filter(s => !s.hidden);
  const members = rows.map(publicMember);
  return json({ slides, open: w.open, sounds: w.sounds, admin, members });
});
