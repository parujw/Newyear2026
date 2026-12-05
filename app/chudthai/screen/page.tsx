import type { Metadata } from "next";
import GameScreen from "@/components/GameScreen";

export const metadata: Metadata = { title: "Chud Thai (จอประกาศ) · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function ChudThaiScreenPage() {
  return <GameScreen start="chud" />;
}
