import type { Metadata } from "next";
import SchedulePrint from "@/components/SchedulePrint";

export const metadata: Metadata = { title: "กำหนดการ · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function SchedulePage() {
  return <SchedulePrint />;
}
