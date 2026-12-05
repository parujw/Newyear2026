import type { Metadata } from "next";
import GoatGame from "@/components/GoatGame";

export const metadata: Metadata = { title: "โหวตจับแพะ · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function VotePage() {
  return <GoatGame mode="vote" />;
}
