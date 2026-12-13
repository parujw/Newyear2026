import { db } from "@/lib/db";
import { partsFor, PART, SLICE } from "@/lib/upload";

export const dynamic = "force-dynamic";

// Files uploaded by organizers are stored in Firestore (big ones in 900 KB parts) and served here.
// Range requests are answered from just the parts needed, at most ~3.6 MB per answer (a Vercel response
// holds 4.5 MB), so a whole song streams to the <audio> player piece by piece.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("not found", { status: 404 });
  const fs = await db();
  const ref = fs.doc("assets/" + id);
  const a = (await ref.get()).data();
  if (!a) return new Response("not found", { status: 404 });
  const headers: Record<string, string> = {
    "Content-Type": String(a.content_type),
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  };
  const inline = typeof a.parts !== "number";
  const size: number = inline ? Buffer.from(a.bytes as Buffer).length : Number(a.size);
  const read = async (start: number, end: number): Promise<Buffer | null> => {
    if (inline) return Buffer.from(a.bytes as Buffer).subarray(start, end + 1);
    const { first, last } = partsFor(start, end);
    const snaps = await Promise.all(Array.from({ length: last - first + 1 }, (_, k) => ref.collection("parts").doc(String(first + k)).get()));
    if (snaps.some(s => !s.exists)) return null;
    const buf = Buffer.concat(snaps.map(s => Buffer.from(s.get("bytes") as Buffer)));
    return buf.subarray(start - first * PART, end - first * PART + 1);
  };

  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  const ranged = !!m && !!(m[1] || m[2]);
  if (!ranged && size <= SLICE) {
    const body = await read(0, size - 1);
    if (!body) return new Response("not found", { status: 404 });
    return new Response(new Uint8Array(body), { headers: { ...headers, "Content-Length": String(size) } });
  }
  let start = 0, end = size - 1;
  if (ranged) {
    start = m![1] ? Number(m![1]) : Math.max(0, size - Number(m![2]));
    end = m![1] && m![2] ? Math.min(Number(m![2]), size - 1) : size - 1;
  }
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } });
  end = Math.min(end, start + SLICE - 1); // big file: answer in pieces, the player asks for the rest
  const body = await read(start, end);
  if (!body) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(body), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(body.length) } });
}
