import type { DB } from "./db";
import type { Vote } from "./chudthai";

// Votes from /pollchudthai: collection chudthaiVotes, one doc per voter (name + department).
export async function listVotes(fs: DB): Promise<(Vote & { at: string | null })[]> {
  const snap = await fs.collection("chudthaiVotes").get();
  return snap.docs.map(d => {
    const x = d.data();
    return { name: String(x.name ?? ""), unit: String(x.unit ?? ""), team: Number(x.team), at: x.at?.toDate?.().toISOString?.() ?? null };
  });
}
