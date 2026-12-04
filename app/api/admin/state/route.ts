import { answersFor, solvedLine } from "@/lib/unlock";
import { allPairs, db, getDrawState, getEvent, listMembers, plain } from "@/lib/db";
import { json, route } from "@/lib/http";
import { tally } from "@/lib/me";
import { requireAdmin } from "@/lib/admin";
import { LIBRARY } from "@/lib/seed";

export const dynamic = "force-dynamic";

// Everything the dashboard shows. Who-got-whom is NOT included: only a validity check.
export const GET = route(async () => {
  await requireAdmin();
  const fs = await db();
  const [members, event, state, pairs, auditSnap, budgetSnap, assetSnap] = await Promise.all([
    listMembers(fs),
    getEvent(fs),
    getDrawState(fs),
    allPairs(fs),
    fs.collection("auditLog").orderBy("at", "desc").limit(80).get(),
    fs.collection("budget").get(),
    fs.collection("assets").select("content_type", "created_at").orderBy("created_at", "desc").limit(100).get(),
  ]);
  const givers = new Set(pairs.map(p => p.giver));
  // Live-draw health without names: how many drew, and that nobody drew themself or a taken person.
  const pool = members.filter(m => m.draw_opt !== "out").map(m => m.id);
  const recv = new Map<string, number>();
  for (const p of pairs) recv.set(p.receiver, (recv.get(p.receiver) ?? 0) + 1);
  const selfMatches = pairs.filter(p => p.giver === p.receiver).length;
  const duplicateReceivers = [...recv.values()].filter(n => n > 1).length;
  const check = { ok: selfMatches === 0 && duplicateReceivers === 0, pool: pool.length, drawn: pairs.length, left: pool.filter(id => !givers.has(id)).length, selfMatches, duplicateReceivers };
  const KIND = { income: 0, plan: 1, expense: 2 } as Record<string, number>;
  const budget = budgetSnap.docs
    .map(d => ({ id: d.id, ...plain<{ kind: string; label: string; amount: number; category: string | null; note: string | null; spent_on: string | null; sort: number }>(d.data()) }))
    .sort((a, b) => KIND[a.kind] - KIND[b.kind] || (a.sort ?? 0) - (b.sort ?? 0));
  return json({
    members: members.map(m => ({
      id: m.id, nickname: m.nickname, character: m.character_name, costume: m.costume,
      photo: m.photo_url, art: m.character_url, pin: m.pin, token: m.token, sort: m.sort,
      locked: !!m.pin_locked_until && m.pin_locked_until > new Date(),
      wish: m.wish ?? null, travel: m.travel ?? null, team: m.team ?? null, unlockLine: solvedLine(m.nickname), unlockAnswers: answersFor(m.nickname), inviteOpenedAt: m.invite_opened_at, rsvp: m.rsvp, rsvpAt: m.rsvp_at,
      drawOpt: m.draw_opt, drawOptAt: m.draw_opt_at, resultViewedAt: m.result_viewed_at,
      matched: givers.has(m.id), participant: m.draw_opt !== "out" || givers.has(m.id),
    })),
    counts: tally(members),
    phase: state.phase,
    check,
    event,
    library: LIBRARY,
    uploads: assetSnap.docs.map(a => ({ url: "/api/assets/" + a.id, type: a.get("content_type"), at: plain<{ created_at: Date }>(a.data()).created_at })),
    audit: auditSnap.docs.map(a => ({ id: a.id, ...plain<{ at: Date; actor: string; action: string; detail: unknown }>(a.data()) })),
    budget,
  });
});
