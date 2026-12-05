import { db, listMembers, publicMember } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";
import { isAdmin, memberId } from "@/lib/auth";
import { cleanSounds, starterSlides, type Wrapped } from "@/lib/wrapped";

export const dynamic = "force-dynamic";

async function loadWrapped(fs: Awaited<ReturnType<typeof db>>): Promise<Wrapped> {
  const d = (await fs.doc("meta/wrapped").get()).data();
  return d ? { slides: d.slides ?? [], open: d.open === true, sounds: cleanSounds(d.sounds) } : { slides: starterSlides(), open: false, sounds: cleanSounds(null) };
}

// The Wrapped deck for /presentation. Organizers always see it (hidden slides included);
// members only once the organizers switch on "open to members" (e.g. after the party).
export const GET = route(async () => {
  const fs = await db();
  const admin = await isAdmin();
  const w = await loadWrapped(fs);
  if (!admin) {
    if (!(await memberId())) throw new HttpError(401, "เปิดหน้านี้จากเครื่องทีมจัดงาน (เข้าระบบ Admin ก่อน)");
    if (!w.open) throw new HttpError(403, "ทีมงานยังไม่เปิดให้ดู Wrapped รอดูพร้อมกันในงานนะ");
  }
  const slides = admin ? w.slides : w.slides.filter(s => !s.hidden);
  const members = (await listMembers(fs)).map(publicMember);
  return json({ slides, open: w.open, sounds: w.sounds, admin, members });
});
