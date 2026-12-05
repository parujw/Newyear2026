import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PrPoster from "@/components/PrPoster";

export const metadata: Metadata = { title: "รูป PR · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

// Admin-only PR images (PNG) to post in the LINE group: /pr/game, /pr/chudthai.
export default async function PrPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (kind !== "game" && kind !== "chudthai") notFound();
  return <PrPoster kind={kind} />;
}
