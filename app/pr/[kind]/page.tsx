import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PrPoster from "@/components/PrPoster";
import WishSlip from "@/components/WishSlip";
import SchedulePoster from "@/components/SchedulePoster";
import PrizePoster from "@/components/PrizePoster";

export const metadata: Metadata = { title: "รูป PR · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

// Admin-only PR images (PNG) to post in the LINE group: /pr/game, /pr/chudthai, /pr/wish (who wants what), /pr/schedule, /pr/prizes.
export default async function PrPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (kind === "wish") return <WishSlip />;
  if (kind === "schedule") return <SchedulePoster />;
  if (kind === "prizes") return <PrizePoster />;
  if (kind !== "game" && kind !== "chudthai") notFound();
  return <PrPoster kind={kind} />;
}
