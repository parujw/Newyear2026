import { NextResponse } from "next/server";
import { db, getMember } from "@/lib/db";
import { setMemberCookie } from "@/lib/auth";
import { body, HttpError, route, str } from "@/lib/http";
import { mePayload } from "@/lib/me";

// Members sign in by picking their own name; there is no personal PIN.
export const POST = route(async (req: Request) => {
  const b = await body(req);
  const id = str(b.memberId, 20);
  if (!id) throw new HttpError(400, "เลือกชื่อของคุณก่อน");
  const fs = await db();
  const m = await getMember(fs, id);
  if (!m) throw new HttpError(404, "ไม่พบชื่อนี้ในรายชื่อ");
  const res = NextResponse.json(await mePayload(fs, m), { headers: { "Cache-Control": "no-store" } });
  setMemberCookie(res, id);
  return res;
});
