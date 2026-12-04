import { db, getMember } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";
import { lockedFor, unlockView } from "@/lib/unlock";

// The unlock question for a name on the sign-in screen (line with blanks + choices; never the answer).
export const GET = route(async (req: Request) => {
  const id = new URL(req.url).searchParams.get("memberId") ?? "";
  const fs = await db();
  const m = id ? await getMember(fs, id) : null;
  if (!m) throw new HttpError(404, "ไม่พบชื่อนี้ในรายชื่อ");
  return json({ quiz: unlockView(m.nickname), lockedFor: lockedFor(m) });
});
