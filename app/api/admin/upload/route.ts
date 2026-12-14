import { randomUUID } from "node:crypto";
import { audit, db, now } from "@/lib/db";
import { HttpError, json, route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { AUDIO_TYPES, IMAGE_TYPES, MAX_AUDIO, MAX_IMAGE, MAX_VIDEO, PART, SLICE, VIDEO_TYPES } from "@/lib/upload";

// Organizer uploads: images (member photos, costume portraits, page illustrations, animated GIF stickers)
// videos (the photo montage, clips for /photo) and sounds (a whole song for the Wrapped music, short sound effects). Photos are shrunk in the browser;
// GIFs and sounds are sent as they are. Stored in Firestore, served at /api/assets/<id>:
//   assets/{id}               { content_type, size, parts, created_at }   (small files: bytes inline)
//   assets/{id}/parts/{k}     { bytes }  — 900 KB each, in order
// Files bigger than one request come as slices (form fields: id, index, total, size, type), each slice
// = 4 parts; the asset appears once its last slice is stored.
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof Blob)) throw new HttpError(400, "เลือกไฟล์ก่อน");
  const sliced = form!.get("total") !== null;
  const type = sliced ? String(form!.get("type") ?? "") : file.type;
  const size = sliced ? Number(form!.get("size")) : file.size;
  const audio = AUDIO_TYPES.includes(type);
  const video = VIDEO_TYPES.includes(type);
  if (!audio && !video && !IMAGE_TYPES.includes(type)) throw new HttpError(400, "รองรับเฉพาะภาพ JPG, PNG, WebP, GIF เสียง MP3, M4A, WAV, OGG หรือวิดีโอ MP4, MOV");
  if (!Number.isInteger(size) || size <= 0) throw new HttpError(400, "ขนาดไฟล์ไม่ถูกต้อง");
  if (size > (video ? MAX_VIDEO : audio ? MAX_AUDIO : MAX_IMAGE)) throw new HttpError(413, video ? "วิดีโอใหญ่เกิน 300 MB" : audio ? "ไฟล์เสียงใหญ่เกิน 30 MB ลองแปลงเป็น MP3 128 kbps" : "ไฟล์ภาพใหญ่เกิน 4 MB ลองย่อก่อน");
  const bytes = Buffer.from(await file.arrayBuffer());
  const fs = await db();

  if (!sliced) {
    if (bytes.length > SLICE) throw new HttpError(413, "ไฟล์ใหญ่ ต้องส่งเป็นช่วงๆ (รีเฟรชหน้า Admin แล้วลองใหม่)");
    const id = randomUUID();
    const ref = fs.doc("assets/" + id);
    if (bytes.length <= PART) await ref.create({ content_type: type, bytes, size: bytes.length, created_at: now() });
    else {
      const b = fs.batch();
      const parts = Math.ceil(bytes.length / PART);
      for (let k = 0; k < parts; k++) b.create(ref.collection("parts").doc(String(k)), { bytes: bytes.subarray(k * PART, (k + 1) * PART) });
      b.create(ref, { content_type: type, parts, size: bytes.length, created_at: now() });
      await b.commit();
    }
    await audit(fs, "admin", "upload", { id, size: bytes.length });
    return json({ url: "/api/assets/" + id });
  }

  const index = Number(form!.get("index"));
  const total = Number(form!.get("total"));
  if (!Number.isInteger(total) || total !== Math.ceil(size / SLICE) || !Number.isInteger(index) || index < 0 || index >= total) throw new HttpError(400, "ลำดับช่วงไฟล์ไม่ถูกต้อง");
  const expect = index < total - 1 ? SLICE : size - SLICE * (total - 1);
  if (bytes.length !== expect) throw new HttpError(400, "ขนาดช่วงไฟล์ไม่ถูกต้อง");
  const given = String(form!.get("id") ?? "");
  if (index > 0 && !/^[0-9a-f-]{36}$/.test(given)) throw new HttpError(400, "ไม่พบไฟล์ที่กำลังอัปโหลด");
  const id = index === 0 ? randomUUID() : given;
  const ref = fs.doc("assets/" + id);
  const b = fs.batch();
  for (let k = 0; k * PART < bytes.length; k++) b.set(ref.collection("parts").doc(String(index * 4 + k)), { bytes: bytes.subarray(k * PART, (k + 1) * PART) });
  if (index === total - 1) b.create(ref, { content_type: type, parts: Math.ceil(size / PART), size, created_at: now() });
  await b.commit();
  if (index < total - 1) return json({ id });
  await audit(fs, "admin", "upload", { id, size });
  return json({ id, url: "/api/assets/" + id });
});
