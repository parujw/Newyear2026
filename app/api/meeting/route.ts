import { db, listMembers, publicMember } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";
import { isAdmin, memberId } from "@/lib/auth";
import { cleanSounds } from "@/lib/wrapped";
import { MEETING_SOUNDS, meetingDeck } from "@/lib/meeting";

export const dynamic = "force-dynamic";

// The department meeting deck for /meeting. Organizers always see it (hidden slides included);
// members only once the organizers switch on "open to members".
export const GET = route(async () => {
  const fs = await db();
  const admin = await isAdmin();
  const rows = await listMembers(fs);
  const d = (await fs.doc("meta/meeting").get()).data();
  const w = d
    ? { slides: d.slides ?? [], open: d.open === true, sounds: cleanSounds(d.sounds) }
    : { slides: meetingDeck(n => rows.find(m => m.nickname === n)?.id), open: false, sounds: MEETING_SOUNDS };
  if (!admin) {
    if (!(await memberId())) throw new HttpError(401, "เปิดหน้านี้จากเครื่องทีมจัดงาน (เข้าระบบ Admin ก่อน)");
    if (!w.open) throw new HttpError(403, "ทีมงานยังไม่เปิดให้ดูสไลด์ประชุม");
  }
  const slides = admin ? w.slides : w.slides.filter((s: { hidden?: boolean }) => !s.hidden);
  return json({ slides, open: w.open, sounds: w.sounds, admin, members: rows.map(publicMember) });
});
