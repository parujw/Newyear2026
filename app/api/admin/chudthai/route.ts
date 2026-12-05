import { audit, db, now } from "@/lib/db";
import { body, HttpError, imageUrl, json, route, str } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { editChudThai, readChudThai, scores } from "@/lib/chudthai";
import { listVotes } from "@/lib/chudthaiVotes";

export const dynamic = "force-dynamic";
const REF = "meta/chudthai";

async function view(fs: Awaited<ReturnType<typeof db>>) {
  const [c, votes] = await Promise.all([fs.doc(REF).get().then(s => readChudThai(s.data())), listVotes(fs)]);
  return { ...c, scores: scores(c, votes), votes: votes.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")) };
}

export const GET = route(async () => {
  await requireAdmin();
  return json(await view(await db()));
});

// Any of: photos, winner, published, pollOpen, votePoints, bonuses, showScores
export const PUT = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  const fs = await db();
  const ref = fs.doc(REF);
  const next = editChudThai(readChudThai((await ref.get()).data()), b, imageUrl);
  await ref.set({ ...next, updated_at: now() });
  await audit(fs, "admin", "chudthai_save", { changed: Object.keys(b).join(","), photos: Object.keys(next.photos).length, winner: next.winner, published: next.published, pollOpen: next.pollOpen });
  return json(await view(fs));
});

// Clear all poll votes (RESET + reason)
export const POST = route(async (req: Request) => {
  await requireAdmin();
  const b = await body(req);
  if (str(b.action, 20) !== "clearVotes") throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");
  if (str(b.confirm, 20) !== "RESET") throw new HttpError(400, "พิมพ์คำว่า RESET เพื่อยืนยัน");
  const reason = str(b.reason, 300);
  if (!reason) throw new HttpError(400, "ใส่เหตุผลก่อน (บันทึกลง Audit Log)");
  const fs = await db();
  const snap = await fs.collection("chudthaiVotes").get();
  const batch = fs.batch();
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
  await audit(fs, "admin", "chudthai_clear_votes", { votes: snap.size, reason });
  return json(await view(fs));
});
