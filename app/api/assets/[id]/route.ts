import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Files uploaded by organizers are stored in Firestore (big ones in parts) and served here.
// Supports Range requests so browsers (Safari especially) can play and seek audio.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("not found", { status: 404 });
  const fs = await db();
  const ref = fs.doc("assets/" + id);
  const a = (await ref.get()).data();
  if (!a) return new Response("not found", { status: 404 });
  let body: Buffer;
  if (typeof a.parts === "number") {
    const snaps = await Promise.all(Array.from({ length: a.parts }, (_, k) => ref.collection("parts").doc(String(k)).get()));
    if (snaps.some(s => !s.exists)) return new Response("not found", { status: 404 });
    body = Buffer.concat(snaps.map(s => Buffer.from(s.get("bytes") as Buffer)));
  } else body = Buffer.from(a.bytes as Buffer);
  const headers: Record<string, string> = {
    "Content-Type": String(a.content_type),
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    const size = body.length;
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
    start = Math.max(0, start); end = Math.max(start, end);
    return new Response(new Uint8Array(body.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(new Uint8Array(body), { headers: { ...headers, "Content-Length": String(body.length) } });
}
