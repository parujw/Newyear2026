import { isTeam } from "./teams";
import { solvedLine } from "./unlock";
import { getDrawState, getEvent, getMember, listMembers, publicMember, type DB, type MemberRow } from "./db";
import { HttpError } from "./http";
import { memberId } from "./auth";
import { publicChudThai, readChudThai, scores } from "./chudthai";
import { listVotes } from "./chudthaiVotes";

export async function requireMember(fs: DB): Promise<MemberRow> {
  const id = await memberId();
  if (!id) throw new HttpError(401, "กรุณาเลือกชื่อของคุณก่อน");
  const m = await getMember(fs, id);
  if (!m) throw new HttpError(401, "ไม่พบชื่อนี้ในรายชื่อแล้ว เลือกชื่อใหม่อีกครั้ง");
  return m;
}

export function tally(members: MemberRow[]) {
  const n = (f: (m: MemberRow) => boolean) => members.filter(f).length;
  return {
    total: members.length,
    opened: n(m => !!m.invite_opened_at),
    yes: n(m => m.rsvp === "yes"),
    no: n(m => m.rsvp === "no"),
    drawIn: n(m => m.draw_opt === "in"),
    drawOut: n(m => m.draw_opt === "out"),
    noReply: n(m => !m.rsvp),
    viewed: n(m => !!m.result_viewed_at),
  };
}

export async function counts(fs: DB) {
  return tally(await listMembers(fs));
}

// Everything the signed-in member's own screens need. Never includes anyone else's result.
export async function mePayload(fs: DB, m: MemberRow) {
  const [event, state, all, match, ct] = await Promise.all([getEvent(fs), getDrawState(fs), listMembers(fs), fs.doc("matches/" + m.id).get(), fs.doc("meta/chudthai").get()]);
  const receiver = (match.get("receiver_id") as string | undefined) ?? null;
  const c = tally(all);
  const ctData = readChudThai(ct.data());
  const team = isTeam(m.team) ? m.team : null;
  const teammates = team ? all.filter(x => x.team === team && x.id !== m.id).sort((a, b) => a.sort - b.sort).map(x => x.nickname) : [];
  // Live draw: everyone not opted out can draw now (unless organizers paused it); a past draw always shows.
  const drawn = !!receiver;
  const inDraw = drawn || m.draw_opt !== "out";
  const canReveal = drawn || (inDraw && state.phase === "open");
  return {
    member: {
      ...publicMember(m),
      inviteOpened: !!m.invite_opened_at,
      line: solvedLine(m.nickname),
      wish: m.wish ?? null,
      travel: m.travel ?? null,
      team,
      teammates,
      rsvp: m.rsvp,
      rsvpAt: m.rsvp_at,
      drawOpt: m.draw_opt,
      drawOptAt: m.draw_opt_at,
      resultViewed: !!m.result_viewed_at,
    },
    event,
    phase: state.phase,
    inDraw,
    drawn,
    // the organizers moved this member's result (someone withdrew): show a notice to look again
    receiverChanged: drawn && !!match.get("changed_at"),
    canReveal,
    counts: { total: c.total, yes: c.yes, drawIn: c.drawIn, replied: c.total - c.noReply, drawn: c.viewed },
    chudthai: publicChudThai(ctData, ctData.showScores ? scores(ctData, await listVotes(fs)) : undefined),
  };
}
