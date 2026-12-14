import type { Metadata } from "next";
import PhotoPage from "@/components/PhotoPage";

export const metadata: Metadata = { title: "ประมวลภาพ · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };

export default function Photo() {
  return <PhotoPage />;
}
