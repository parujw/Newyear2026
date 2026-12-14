import { db } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";
import { isAdmin, memberId } from "@/lib/auth";
import { cleanPhotos } from "@/lib/photos";

export const dynamic = "force-dynamic";

// /photo: members (their own link) and organizers only.
export const GET = route(async () => {
  const admin = await isAdmin();
  if (!admin && !(await memberId())) throw new HttpError(401, "เปิดลิงก์ส่วนตัวที่ทีมงานส่งให้ก่อน แล้วค่อยกลับมาหน้านี้");
  const fs = await db();
  return json({ ...cleanPhotos((await fs.doc("meta/photos").get()).data()), admin });
});
