import { createHash } from "node:crypto";
import { audit, db, now } from "@/lib/db";
import { body, HttpError, json, route } from "@/lib/http";
import { checkVote, checkVoter, publicRules, readChudThai, takenMessage, UNITS, voterKey } from "@/lib/chudthai";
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

const docId = (name: string, unit: string) => createHash("sha256").update(voterKey(name, unit)).digest("hex").slice(0, 32);

// action "check": is this nickname + department still free? (asked in the pop-up, before choosing a team)
// otherwise: cast the vote. Each nickname + department votes once; a taken one is refused.
export const POST = route(async (req: Request) => {
  const b = await body(req);
  const fs = await db();
  if (b.action === "check") {
    let w;
    try { w = checkVoter(b); } catch (e) { throw new HttpError(400, (e as Error).message); }
    const taken = (await fs.doc("chudthaiVotes/" + docId(w.name, w.unit)).get()).exists;
    if (taken) throw new HttpError(409, takenMessage(w.name, w.unit));
    return json({ ok: true });
  }
  let v;
  try { v = checkVote(b); } catch (e) { throw new HttpError(400, (e as Error).message); }
  const ref = fs.doc("chudthaiVotes/" + docId(v.name, v.unit));
  await fs.runTransaction(async tx => {
    const [c, old] = [readChudThai((await tx.get(fs.doc("meta/chudthai"))).data()), await tx.get(ref)];
    if (!c.pollOpen) throw new HttpError(409, "ตอนนี้ปิดโหวตแล้ว");
    if (old.exists) throw new HttpError(409, takenMessage(v.name, v.unit));
    if (!c.photos[String(v.team)]) throw new HttpError(400, "ทีมนี้ยังไม่มีรูป");
    tx.set(ref, { ...v, at: now() });
    await audit(fs, "poll", "chudthai_vote", { unit: v.unit }, tx);
  });
  return json({ ok: true, team: v.team });
});
