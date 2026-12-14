import type { Metadata } from "next";
import ChudThaiResult from "@/components/ChudThaiResult";

export const metadata: Metadata = { title: "ประกาศผล Chud Thai Award · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function ChudThaiResultPage() {
  return <ChudThaiResult />;
}
