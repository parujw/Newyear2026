import type { Metadata } from "next";
import Wrapped from "@/components/Wrapped";

export const metadata: Metadata = { title: "ประชุมฝ่าย บขย.", robots: { index: false } };

export default function MeetingPage() {
  return <Wrapped src="/api/meeting" brand="ประชุมฝ่าย บขย. · Wrap up 2026" />;
}
