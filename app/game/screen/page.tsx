import type { Metadata } from "next";
import GameScreen from "@/components/GameScreen";

export const metadata: Metadata = { title: "เกมจับแพะ (จอใหญ่) · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function GameScreenPage() {
  return <GameScreen />;
}
