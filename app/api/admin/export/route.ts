import { db, listMembers } from "@/lib/db";
import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { TRAVEL, isTravel } from "@/lib/travel";
import { teamName } from "@/lib/teams";

export const dynamic = "force-dynamic";

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }) : "");
const cell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s; // keep spreadsheet formulas from running
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// Response status per member as CSV (opens in Excel; UTF-8 BOM keeps Thai readable). No draw results.
export const GET = route(async () => {
  await requireAdmin();
  const fs = await db();
  const rows = await listMembers(fs);
  const head = ["Member ID", "ชื่อเล่น", "ชื่อตัวละคร", "เปิดบัตรเชิญ", "ตอบรับเข้าร่วมงาน", "เวลาตอบรับ", "การเดินทาง", "ทีมแพะ", "ของที่อยากได้", "จับฉลาก", "เวลาเลือกจับฉลาก", "จับฉลากแล้ว", "เวลาจับฉลาก"];
  const lines = rows.map(m => [
    m.id, m.nickname, "พ. " + m.character_name, fmt(m.invite_opened_at),
    m.rsvp === "yes" ? "เข้าร่วม" : m.rsvp === "no" ? "ไม่เข้าร่วม" : "ยังไม่ตอบ", fmt(m.rsvp_at),
    isTravel(m.travel) ? TRAVEL[m.travel] : "ยังไม่ตอบ", teamName(m.team) ?? "", m.wish ?? "",
    m.draw_opt === "in" ? "ร่วม" : m.draw_opt === "out" ? "ไม่ร่วม" : "ยังไม่ตอบ", fmt(m.draw_opt_at),
    m.result_viewed_at ? "ใช่" : "", fmt(m.result_viewed_at),
  ].map(cell).join(","));
  const csv = "﻿" + [head.map(cell).join(","), ...lines].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="p-goat-2027-rsvp.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
