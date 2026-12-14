// Goat mission proof: photos/clips of a goat doing their secret mission, uploaded by the organizers in
// Admin → เกมจับแพะ and played on /game/screen right after that goat is revealed. Stored in meta/goatproof.
// Admin only: the proof says who the goat is. No imports: unit tests load this file directly.
// kind "miss": a mission the goat did not pull off (no file; the screen shows a "พลาด!" stamp).
export type Proof = { member: string; url: string; kind: "image" | "video" | "miss"; caption: string };

const ASSET = /^\/api\/assets\/[0-9a-f-]{36}$/;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function cleanProofs(raw: unknown, memberIds: string[]): Proof[] {
  const items = raw && typeof raw === "object" ? (raw as { items?: unknown }).items : null;
  return (Array.isArray(items) ? items : [])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .filter(x => typeof x.member === "string" && memberIds.includes(x.member))
    .filter(x => (x.kind === "miss" ? !!txt(x.caption, 120) : typeof x.url === "string" && ASSET.test(x.url)))
    .slice(0, 40)
    .map(x => (x.kind === "miss"
      ? { member: x.member as string, url: "", kind: "miss" as const, caption: txt(x.caption, 120) }
      : { member: x.member as string, url: x.url as string, kind: x.kind === "video" ? "video" as const : "image" as const, caption: txt(x.caption, 120) }));
}

// Slides for one goat: photos with the same caption that follow each other share a slide (up to 4);
// each clip gets its own.
export function proofSlides(items: Proof[]): Proof[][] {
  const out: Proof[][] = [];
  for (const x of items) {
    const last = out[out.length - 1];
    if (x.kind === "image" && last && last[0].kind === "image" && last[0].caption === x.caption && last.length < 4) last.push(x);
    else out.push([x]);
  }
  return out;
}
