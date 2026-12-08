"use client";
import type { EventSettings } from "@/lib/seed";

export type PublicMember = { id: string; nickname: string; character: string; costume: string; photo: string | null; art: string | null };
export type Phase = "open" | "closed" | "matched" | "revealing" | "ended";
export type Me = {
  member: PublicMember & {
    inviteOpened: boolean; line: string | null; wish: string | null; travel: "own" | "van_ptt" | "van_arun" | null; team: 1 | 2 | 3 | 4 | null; teammates: string[]; rsvp: "yes" | "no" | null; rsvpAt: string | null;
    drawOpt: "in" | "out" | null; drawOptAt: string | null; resultViewed: boolean;
  };
  event: EventSettings;
  phase: Phase;
  inDraw: boolean;
  drawn: boolean;
  receiverChanged?: boolean;
  canReveal: boolean;
  counts: { total: number; yes: number; drawIn: number; replied: number; drawn: number };
  chudthai?: ChudThaiPublic | null;
};
export type ChudThaiScore = { team: number; votes: number; votePoints: number; bonus: number; total: number; bonuses: { label: string; points: number }[] };
export type ChudThaiRules = { text: string; votePoints: number; bonuses: { label: string; points: number }[] };
export type ChudThaiPublic = { photos: Record<string, string>; winner: number | null; scores: ChudThaiScore[] | null; rules: ChudThaiRules | null };
export type Reveal = { first: boolean; receiver: PublicMember; wish: string | null; roster: PublicMember[] };

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      method: init?.method ?? (init?.json !== undefined ? "POST" : "GET"),
      headers: init?.json !== undefined ? { "Content-Type": "application/json" } : init?.headers,
      body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, "เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || "ระบบขัดข้อง ลองใหม่อีกครั้ง");
  return data as T;
}

// "พ. " + character + nickname, e.g. character "พ่อ" + nickname "เก๋" → "พ. พ่อเก๋".
// If the character already ends with the nickname (older data), it isn't added twice.
export const fullName = (m: { character: string; nickname: string }) => {
  const c = m.character.trim(), n = m.nickname.trim();
  if (n && c.endsWith(n)) return "พ. " + c;
  return "พ. " + c + (c.includes(" ") ? " " : "") + n; // "พงษ์สิทธิ์ คำภีร์ ปั้น", not "…คำภีร์ปั้น"
};

// Wishes are typed one word per box ("เพื่อ · สุข · ภาพ"). Thai doesn't space words, so join Thai
// pieces for display ("เพื่อสุขภาพ"); spaces next to other scripts stay ("power bank").
export const wishText = (w: string) => w.replace(/([฀-๿]) +(?=[฀-๿])/g, "$1");
