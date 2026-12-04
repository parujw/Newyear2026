import type { Metadata } from "next";
import Wrapped from "@/components/Wrapped";

export const metadata: Metadata = { title: "บขย. Wrapped 2026", robots: { index: false } };

export default function PresentationPage() {
  return <Wrapped />;
}
