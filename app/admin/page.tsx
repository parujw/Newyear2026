import type { Metadata } from "next";
import Admin from "@/components/Admin";

export const metadata: Metadata = { title: "ทีมจัดงาน · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function AdminPage() {
  return <Admin />;
}
