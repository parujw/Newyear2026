import type { Metadata } from "next";
import PollChudThai from "@/components/PollChudThai";

export const metadata: Metadata = { title: "โหวตชุดไทย · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function PollChudThaiPage() {
  return <PollChudThai />;
}
