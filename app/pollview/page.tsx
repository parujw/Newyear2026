import type { Metadata } from "next";
import PollView from "@/components/PollView";

export const metadata: Metadata = { title: "ลุ้นผลโหวตชุดไทย · สด", robots: { index: false } };

export default function PollViewPage() {
  return <PollView />;
}
