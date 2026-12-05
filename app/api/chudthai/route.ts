import { db } from "@/lib/db";
import { json, route } from "@/lib/http";
import { publicChudThai, readChudThai, scores } from "@/lib/chudthai";
import { listVotes } from "@/lib/chudthaiVotes";

export const dynamic = "force-dynamic";

// Mission 2 · Chud Thai page (/chudthai): rules once revealed, photos once published,
// scores only when the organizers show them. Nothing before that.
export const GET = route(async () => {
  const fs = await db();
  const c = readChudThai((await fs.doc("meta/chudthai").get()).data());
  const sc = c.published && c.showScores ? scores(c, await listVotes(fs)) : undefined;
  return json({ chudthai: publicChudThai(c, sc) });
});
