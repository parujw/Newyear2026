import type { Metadata } from "next";
import LuckyDraw from "@/components/LuckyDraw";

export const metadata: Metadata = { title: "Lucky Draw · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function LuckyDrawPage() {
  return <LuckyDraw />;
}
