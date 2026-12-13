import { randomUUID } from "node:crypto";
import { audit, db, now } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/wav", "audio/x-wav", "audio/ogg", "audio/webm"];
const MAX = 4 * 1024 * 1024;   // a request to Vercel carries at most 4.5 MB
const PART = 900 * 1024;       // a Firestore document holds at most 1 MiB, so bigger files are split

// Organizer uploads: images (member photos, costume portraits, page illustrations, animated GIF stickers)
// and sounds (Wrapped music and sound effects). The browser shrinks photos to ≤1000 px JPEG before sending
// (GIFs are sent as they are so they keep moving). Stored in Firestore, served at /api/assets/<id>:
// assets/{id} holds the file, or for files over 900 KB the parts are in assets/{id}/parts/{0,1,…}.
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) throw new HttpError(400, "เลือกไฟล์ก่อน");
  if (!TYPES.includes(file.type)) throw new HttpError(400, "รองรับเฉพาะภาพ JPG, PNG, WebP, GIF หรือเสียง MP3, M4A, WAV, OGG");
  if (file.size > MAX) throw new HttpError(413, file.type.startsWith("audio/") ? "ไฟล์เสียงใหญ่เกิน 4 MB ลองตัดให้สั้นลง หรือแปลงเป็น MP3 128 kbps" : "ไฟล์ใหญ่เกิน 4 MB ลองย่อก่อน");
  const bytes = Buffer.from(await file.arrayBuffer());
  const fs = await db();
  const id = randomUUID();
  const ref = fs.doc("assets/" + id);
  if (bytes.length <= PART) {
    await ref.create({ content_type: file.type, bytes, size: bytes.length, created_at: now() });
  } else {
    const b = fs.batch();
    const parts = Math.ceil(bytes.length / PART);
    for (let k = 0; k < parts; k++) b.create(ref.collection("parts").doc(String(k)), { bytes: bytes.subarray(k * PART, (k + 1) * PART) });
    b.create(ref, { content_type: file.type, parts, size: bytes.length, created_at: now() });
    await b.commit();
  }
  await audit(fs, "admin", "upload", { id, size: file.size });
  return json({ url: "/api/assets/" + id });
});
