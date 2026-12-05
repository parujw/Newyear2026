import { createHash } from "node:crypto";
import { audit, db, now } from "@/lib/db";
import { body, HttpError, json, route } from "@/lib/http";
import { checkVote, publicRules, readChudThai, UNITS, voterKey } from "@/lib/chudthai";
import { TEAMS } from "@/lib/teams";

export const dynamic = "force-dynamic";

// Public poll for other departments. Shows the team photos; never shows votes or scores.
export const GET = route(async () => {
  const fs = await db();
  const c = readChudThai((await fs.doc("meta/chudthai").get()).data());
  return json({
    open: c.pollOpen,
    units: UNITS,
    rules: publicRules(c),
    teams: TEAMS.filter(t => c.photos[String(t.n)]).map(t => ({ n: t.n, name: t.name, color: t.color, photo: c.photos[String(t.n)] })),
  });
});

export const POST = route(async (req: Request) => {
  const b = await body(req);
  let v;
  try { v = checkVote(b); } catch (e) { throw new HttpError(400, (e as Error).message); }
  const fs = await db();
  const id = createHash("sha256").update(voterKey(v.name, v.unit)).digest("hex").slice(0, 32);
  await fs.runTransaction(async tx => {
    const ref = fs.doc("chudthaiVotes/" + id);
    const [c, old] = [readChudThai((await tx.get(fs.doc("meta/chudthai"))).data()), await tx.get(ref)];
    if (!c.pollOpen) throw new HttpError(409, "ตอนนี้ปิดโหวตแล้ว");
    if (!c.photos[String(v.team)]) throw new HttpError(400, "ทีมนี้ยังไม่มีรูป");
    tx.set(ref, { ...v, at: now() });
    await audit(fs, "poll", "chudthai_vote", { unit: v.unit, changed: old.exists }, tx);
  });
  return json({ ok: true, team: v.team });
});
