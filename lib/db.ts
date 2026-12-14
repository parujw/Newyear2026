import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { FieldValue, getFirestore, Timestamp, type DocumentData, type Firestore, type Transaction } from "firebase-admin/firestore";
import { DEFAULT_EVENT, SEED_BUDGET, SEED_MEMBERS, type EventSettings } from "./seed";
import { MAX_SLIDES, type Slide } from "./wrapped";
import { LINE_CHAT_IDS, withLinePack } from "./wrappedLine";
import { withSpark } from "./wrappedSpark";
import { finalOrder } from "./wrappedFinal";
import { BREAK_ID, breakSlide, meetingV2 } from "./meeting";
import { advance, readGame, setGoats } from "./goatgame";
import { DEFAULT_RULES, OLD_RULES } from "./chudthai";
import { defaultLucky, isOldUntouchedDefault, readLucky, RENAME_V2, renameV2, untouched } from "./luckydraw";

// Firestore layout
//   members/{m01..}        one member (PIN, token, answers)
//   meta/event             event settings shown to members
//   meta/draw              { phase }   open = members can draw now, closed = paused by organizers
//   matches/{giverId}      { receiver_id }   — only the server reads these
//   receivers/{receiverId} { giver_id }      — exists to make each receiver unique (create() fails on a duplicate)
//   auditLog/{auto}        { at, actor, action, detail }
//   budget/{auto}          { kind, label, amount, category, note, spent_on, sort }
//   assets/{uuid}          { content_type, bytes | parts, size, created_at } — organizer uploads (≤ 4 MB; over 900 KB split into assets/{uuid}/parts/{k})

declare global {
  // eslint-disable-next-line no-var
  var __fsReady: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __sessionSecret: string | undefined;
  // eslint-disable-next-line no-var
  var __adminKey: string | undefined;
}

export class ConfigError extends Error {}
export type DB = Firestore;
export type Phase = "open" | "closed" | "matched" | "revealing" | "ended";

function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  // 1) FIREBASE_SERVICE_ACCOUNT (JSON) for hosts outside Google, e.g. Vercel or local dev with a real project
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (sa) {
    let parsed: { project_id?: string; client_email?: string; private_key?: string };
    try {
      parsed = JSON.parse(sa.trim().startsWith("{") ? sa : Buffer.from(sa, "base64").toString());
    } catch {
      throw new ConfigError("FIREBASE_SERVICE_ACCOUNT is not valid JSON");
    }
    return initializeApp({ credential: cert(parsed as never), projectId: parsed.project_id });
  }
  // 2) Firebase App Hosting / Cloud Run: credentials and project come from the environment.
  // 3) Emulator: FIRESTORE_EMULATOR_HOST + GCLOUD_PROJECT.
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (!projectId && !process.env.FIREBASE_CONFIG) {
    throw new ConfigError("Firebase is not configured (set FIREBASE_SERVICE_ACCOUNT, or deploy on Firebase App Hosting)");
  }
  return initializeApp(projectId ? { projectId } : undefined);
}

function store(): Firestore {
  const a = app();
  const fs = getFirestore(a);
  return fs;
}

export function randomPin(): string {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return String(b[0] % 10000).padStart(4, "0");
}
export function randomToken(): string {
  const b = new Uint8Array(12);
  globalThis.crypto.getRandomValues(b);
  return Buffer.from(b).toString("base64url");
}

// First run: create settings, the draw state, the 17 members and the budget, all in one transaction.
async function seed(fs: Firestore) {
  await fs.runTransaction(async tx => {
    const drawRef = fs.doc("meta/draw");
    if ((await tx.get(drawRef)).exists) return;
    tx.create(drawRef, { phase: "open", participants: [], generated_at: null, updated_at: FieldValue.serverTimestamp() });
    tx.set(fs.doc("meta/event"), { value: DEFAULT_EVENT, updated_at: FieldValue.serverTimestamp() });
    SEED_MEMBERS.forEach((m, i) => {
      const id = "m" + String(i + 1).padStart(2, "0");
      tx.create(fs.doc("members/" + id), {
        nickname: m.nickname, character_name: m.character, costume: "", photo_url: null, character_url: m.art,
        pin: randomPin(), token: randomToken(), sort: i + 1, pin_fails: 0, pin_locked_until: null,
        invite_opened_at: null, rsvp: null, rsvp_at: null, draw_opt: null, draw_opt_at: null, result_viewed_at: null,
        created_at: FieldValue.serverTimestamp(),
      });
    });
    SEED_BUDGET.forEach((r, i) => tx.create(fs.collection("budget").doc(), { kind: r.kind, label: r.label, amount: r.amount, category: null, note: null, spent_on: null, sort: i }));
  });
}

// Server-only keys, made once and kept in meta/secret (browsers can't read Firestore):
//   session      signs cookies (SESSION_SECRET env wins if set)
//   admin_key    the secret admin link /a/<admin_key>; organizers copy it from the Firebase Console
async function loadSecret(fs: Firestore) {
  const ref = fs.doc("meta/secret");
  const rand = (n: number) => { const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b); return Buffer.from(b).toString("base64url"); };
  const v = await fs.runTransaction(async tx => {
    const cur = (await tx.get(ref)).data() ?? {};
    const next = { session: (cur.session as string) || rand(48), admin_key: (cur.admin_key as string) || rand(18) };
    if (next.session !== cur.session || next.admin_key !== cur.admin_key) {
      tx.set(ref, { ...next, admin_link_path: "/a/" + next.admin_key, note: "เปิด <เว็บไซต์>/a/<admin_key> เพื่อเข้าหน้าทีมจัดงาน ลบ admin_key เพื่อออกลิงก์ใหม่", updated_at: FieldValue.serverTimestamp() }, { merge: true });
    }
    return next;
  });
  globalThis.__sessionSecret = v.session;
  globalThis.__adminKey = v.admin_key;
}

export function sessionSecret(): string | undefined {
  return process.env.SESSION_SECRET || globalThis.__sessionSecret;
}
export function adminKey(): string | undefined {
  return globalThis.__adminKey;
}

// One-time changes to a database that already exists (a fresh one gets them from the seed).
// Each runs once, in a transaction (reads first, then writes), and is recorded in meta/migrations.
type Migration = { id: string; run: (fs: Firestore, tx: Transaction) => Promise<void> };

function logSystem(fs: Firestore, tx: Transaction, action: string, detail: Record<string, unknown>) {
  tx.set(fs.collection("auditLog").doc(), { at: FieldValue.serverTimestamp(), actor: "system", action, detail });
}

// Add a member from SEED_MEMBERS after launch. If someone with that nickname already exists
// (e.g. added in /admin) they are not added again; only an empty portrait, and the admin
// default character "พ่อ", are filled in.
function addMember(id: string, nickname: string): Migration {
  return {
    id,
    run: async (fs, tx) => {
      const all = await listMembers(fs, tx);
      const s = SEED_MEMBERS.find(m => m.nickname === nickname)!;
      const cur = all.find(m => m.nickname === nickname);
      if (cur) {
        const set: Record<string, unknown> = {};
        if (!cur.character_url) set.character_url = s.art;
        if (!cur.character_name || cur.character_name === "พ่อ") set.character_name = s.character;
        if (Object.keys(set).length) {
          tx.update(fs.doc("members/" + cur.id), set);
          logSystem(fs, tx, "member_edit", { id: cur.id, fields: Object.keys(set), migration: id });
        }
        return;
      }
      const next = Math.max(0, ...all.map(m => (/^m\d+$/.test(m.id) ? Number(m.id.slice(1)) : 0))) + 1;
      const mid = "m" + String(next).padStart(2, "0");
      tx.create(fs.doc("members/" + mid), {
        nickname: s.nickname, character_name: s.character, costume: "", photo_url: null, character_url: s.art,
        pin: randomPin(), token: randomToken(), sort: Math.max(0, ...all.map(m => m.sort)) + 1, pin_fails: 0, pin_locked_until: null,
        invite_opened_at: null, rsvp: null, rsvp_at: null, draw_opt: null, draw_opt_at: null, result_viewed_at: null,
        created_at: FieldValue.serverTimestamp(),
      });
      logSystem(fs, tx, "member_add", { id: mid, nickname: s.nickname, migration: id });
    },
  };
}

// Overwrite some event settings (keeps everything else organizers edited in /admin).
function setEvent(id: string, patch: Partial<EventSettings>): Migration {
  return {
    id,
    run: async (fs, tx) => {
      const ev = await getEvent(fs, tx);
      tx.set(fs.doc("meta/event"), { value: { ...ev, ...patch }, updated_at: FieldValue.serverTimestamp() }, { merge: true });
      logSystem(fs, tx, "event_edit", { fields: Object.keys(patch), migration: id });
    },
  };
}

// Give members (matched by nickname) the character name and portrait in SEED_MEMBERS: all of
// them, or only the nicknames listed. Members added in /admin that are not in SEED_MEMBERS are left alone.
function setCast(id: string, only?: string[]): Migration {
  return {
    id,
    run: async (fs, tx) => {
      const all = await listMembers(fs, tx);
      for (const s of SEED_MEMBERS.filter(m => !only || only.includes(m.nickname))) {
        const cur = all.find(m => m.nickname === s.nickname);
        if (!cur || (cur.character_name === s.character && cur.character_url === s.art)) continue;
        tx.update(fs.doc("members/" + cur.id), { character_name: s.character, character_url: s.art });
        logSystem(fs, tx, "member_edit", {
          id: cur.id, fields: ["character_name", "character_url"], migration: id,
          before: { character_name: cur.character_name, character_url: cur.character_url },
        });
      }
    },
  };
}

// Rename "แพะ พาเฮ" → "แพะ แบ๊ะๆ" in the announcement, only if organizers haven't changed it.
const renameAnnouncement: Migration = {
  id: "2026-12-03-rename-baeh",
  run: async (fs, tx) => {
    const ev = await getEvent(fs, tx);
    if (!ev.announcement.includes("แพะพาเฮ")) return;
    tx.set(fs.doc("meta/event"), { value: { ...ev, announcement: ev.announcement.replaceAll("แพะพาเฮ", "แพะแบ๊ะๆ") }, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "event_edit", { fields: ["announcement"], migration: "2026-12-03-rename-baeh" });
  },
};

// Best Costume → Mission Chud Thai, hide the team games for now, keep only rules 1, 2 and 7.
const missionChudThai: Migration = {
  id: "2026-12-04-chud-thai-rules",
  run: async (fs, tx) => {
    const ev = await getEvent(fs, tx);
    const def = (k: string) => DEFAULT_EVENT.activities.find(a => a.key === k)!;
    const activities = ev.activities.map(a =>
      a.key === "costume" ? { ...a, title: def("costume").title, body: def("costume").body, items: [] }
      : a.key === "games" ? { ...a, hidden: true } : a);
    tx.set(fs.doc("meta/event"), { value: { ...ev, activities, rules: DEFAULT_EVENT.rules }, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "event_edit", { fields: ["activities", "rules"], migration: "2026-12-04-chud-thai-rules" });
  },
};

// Activities become Mission 1–3 (Chud Thai photo contest, Lucky Draw, Gift Exchange).
const missions: Migration = {
  id: "2026-12-04-missions",
  run: async (fs, tx) => {
    const ev = await getEvent(fs, tx);
    const def = (k: string) => DEFAULT_EVENT.activities.find(a => a.key === k);
    const activities = ev.activities.map(a => {
      const d = a.key === "games" ? null : def(a.key);
      return d ? { ...a, title: d.title, body: d.body, items: [] } : a;
    });
    tx.set(fs.doc("meta/event"), { value: { ...ev, activities }, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "event_edit", { fields: ["activities"], migration: "2026-12-04-missions" });
  },
};

// Add the LINE-group slides to a Wrapped deck the organizers already saved (a new deck gets them from the starter).
const lineWrapped: Migration = {
  id: "2026-12-05-line-wrapped",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/wrapped");
    const d = (await tx.get(ref)).data();
    const all = await listMembers(fs, tx);
    if (!d) return;
    const slides = (d.slides ?? []) as Slide[];
    const next = withLinePack(slides, n => all.find(m => m.nickname === n)?.id);
    if (next.length === slides.length) return;
    tx.set(ref, { slides: next.slice(0, MAX_SLIDES), updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "wrapped_save", { migration: "2026-12-05-line-wrapped", added: next.length - slides.length });
  },
};
const lineChat: Migration = {
  id: "2026-12-05-line-chat",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/wrapped");
    const d = (await tx.get(ref)).data();
    const all = await listMembers(fs, tx);
    if (!d) return;
    const slides = (d.slides ?? []) as Slide[];
    if (slides.some(x => x.template === "chat")) return; // chat slides were already imported by hand
    const next = withLinePack(slides, n => all.find(m => m.nickname === n)?.id, id => LINE_CHAT_IDS.has(id));
    if (next.length === slides.length) return;
    tx.set(ref, { slides: next.slice(0, MAX_SLIDES), updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "wrapped_save", { migration: "2026-12-05-line-chat", added: next.length - slides.length });
  },
};

// Lucky draw: replace the first plain 18-prize list with the budget tiers, if it was never touched.
const luckyTiers: Migration = {
  id: "2026-12-05-lucky-tiers",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/luckydraw");
    const d = (await tx.get(ref)).data();
    if (!d || !isOldUntouchedDefault(readLucky(d))) return;
    const l = readLucky(d);
    tx.set(ref, { ...defaultLucky(), excluded: l.excluded, updated_at: FieldValue.serverTimestamp() });
    logSystem(fs, tx, "lucky_edit", { migration: "2026-12-05-lucky-tiers" });
  },
};

// New prize list (16 prizes, 14,000 บาท). Applied only if nothing has been drawn yet; who is left out
// of the bowl and what the screen hides stay as they are.
const luckyPrizes2: Migration = {
  id: "2026-12-13-lucky-prizes-v2",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/luckydraw");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    const l = readLucky(d);
    if (!untouched(l)) return;
    tx.set(ref, { ...l, prizes: defaultLucky().prizes, updated_at: FieldValue.serverTimestamp() });
    logSystem(fs, tx, "lucky_edit", { migration: "2026-12-13-lucky-prizes-v2" });
  },
};

// Prize names รางวัลที่ 1–5 (were emoji names). Names only: winners and results stay as they are.
const luckyNames: Migration = {
  id: "2026-12-13-lucky-names",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/luckydraw");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    const l = readLucky(d);
    if (!l.prizes.some(p => RENAME_V2[p.name])) return;
    tx.set(ref, { prizes: renameV2(l).prizes, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "lucky_edit", { migration: "2026-12-13-lucky-names" });
  },
};

// Mission 2 (Chud Thai): team photo, theme “ความงามที่จับต้องไม่ได้”, and it must show the team's name.
// Text the organizers wrote themselves is kept; only the old default wording is replaced.
const chudThaiTheme: Migration = {
  id: "2026-12-13-chudthai-theme",
  run: async (fs, tx) => {
    const ev = await getEvent(fs, tx);
    const ref = fs.doc("meta/chudthai");
    const ct = (await tx.get(ref)).data();
    const body = DEFAULT_EVENT.activities.find(a => a.key === "costume")!.body;
    const activities = ev.activities.map(a => (a.key === "costume" && /ความงามที่จับต้องไม่ได้/.test(a.body) && !/ชื่อทีม/.test(a.body) ? { ...a, body } : a));
    tx.set(fs.doc("meta/event"), { value: { ...ev, activities }, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    if (ct && (typeof ct.rules !== "string" || ct.rules === OLD_RULES)) tx.set(ref, { rules: DEFAULT_RULES, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "event_edit", { fields: ["activities", "chudthai.rules"], migration: "2026-12-13-chudthai-theme" });
  },
};

// เกมจับแพะ: the goats are เติ้ล and ไต้ฝุ่น (the organizers' choice). Only if the game is running;
// before it starts the Admin "กำหนดแพะเอง" card has them preselected.
const presetGoats: Migration = {
  id: "2026-12-13-goats-tle-typhoon",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/goatgame");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    const g = readGame(d);
    if (g.phase !== "playing" && g.phase !== "voting") return;
    const all = await listMembers(fs, tx);
    const ids = ["เติ้ล", "ไต้ฝุ่น"].map(n => all.find(m => m.nickname === n)?.id).filter((x): x is string => !!x && g.players.includes(x));
    if (ids.length !== 2) return;
    const next = setGoats(g, ids, n => Math.floor(Math.random() * n));
    if (next === g) return;
    tx.set(ref, { ...next, updated_at: FieldValue.serverTimestamp() });
    logSystem(fs, tx, "game_goats", { migration: "2026-12-13-goats-tle-typhoon" });
  },
};

// 13 Dec, evening: the goats are เติ้ล + ทวน (organizers' card), both with the two Wat Arun missions; every
// role has been handed out, so no one is asked to look again, and voting opens.
export const GOAT_MISSION = "Mission 1 · Photobomb: ไป photobomb ทีมที่ทำภารกิจถ่ายรูปอยู่ · Mission 2 · ใส่ชุดไทยแล้ว ภาษาต้องย้อนยุค: พูดภาษาโบราณกับทีม Gen Z ลงในสตอรี่";
const goatsVoting: Migration = {
  id: "2026-12-13-goats-tle-tuan-voting",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/goatgame");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    let g = readGame(d);
    if (g.phase === "revealed") return;
    const all = await listMembers(fs, tx);
    const ids = ["เติ้ล", "ทวน"].map(n => all.find(m => m.nickname === n)?.id).filter((x): x is string => !!x && g.players.includes(x));
    if (ids.length !== 2) return;
    g = setGoats(g, ids, n => Math.floor(Math.random() * n));
    g = { ...g, missions: Object.fromEntries(ids.map(id => [id, GOAT_MISSION])), changed: [] };
    if (g.phase === "playing") g = advance(g, "voting");
    tx.set(ref, { ...g, updated_at: FieldValue.serverTimestamp() });
    logSystem(fs, tx, "game_goats", { migration: "2026-12-13-goats-tle-tuan-voting" });
  },
};

// Wrapped: hottest meeting (Spark 2027), room-booking champion, LINE stickers, new Top songs (lib/wrappedSpark.ts).
const wrappedSpark: Migration = {
  id: "2026-12-13-wrapped-spark",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/wrapped");
    const d = (await tx.get(ref)).data();
    const all = await listMembers(fs, tx);
    if (!d) return;
    const slides = (d.slides ?? []) as Slide[];
    const next = withSpark(slides, n => all.find(m => m.nickname === n)?.id);
    tx.set(ref, { slides: next.slice(0, MAX_SLIDES), updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "wrapped_save", { migration: "2026-12-13-wrapped-spark", added: next.length - slides.length });
  },
};

// Wrapped final running order (lib/wrappedFinal.ts): hide five slides, Spark + น้องฟ้า first, LINE last.
const wrappedFinal: Migration = {
  id: "2026-12-13-wrapped-final-order",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/wrapped");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    const slides = finalOrder((d.slides ?? []) as Slide[]);
    tx.set(ref, { slides, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "wrapped_save", { migration: "2026-12-13-wrapped-final-order" });
  },
};

// Wrapped: “รอด 100%” opens the show with the new line, LINE Awards hidden (finalOrder, run again).
const wrappedOpener: Migration = {
  id: "2026-12-13-wrapped-opener",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/wrapped");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    tx.set(ref, { slides: finalOrder((d.slides ?? []) as Slide[]).slice(0, MAX_SLIDES), updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "wrapped_save", { migration: "2026-12-13-wrapped-opener" });
  },
};

// ประชุมฝ่าย: new agenda (cover → วาระ 1 → วาระ 2 Wrap up → วาระ 3 รางวัล with links); typed notices kept.
// วาระ 3.1 (mt12): add the /chudthai/result link next to the screen link; the rest of the deck is untouched.
const resultLink: Migration = {
  id: "2026-12-14-chudthai-result-link",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/meeting");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    const slides = (d.slides ?? []) as Slide[];
    const i = slides.findIndex(x => x.id === "mt12");
    if (i < 0 || (slides[i].items ?? []).some(x => x.sub === "/chudthai/result") || (slides[i].items ?? []).length >= 3) return;
    const next = slides.map((x, k) => (k === i ? { ...x, items: [...(x.items ?? []), { title: "ประกาศผล · แซงจนชนะ", sub: "/chudthai/result", image: null }] } : x));
    tx.set(ref, { slides: next, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "meeting_save", { migration: "2026-12-14-chudthai-result-link" });
  },
};

// After วาระ 3.3 (mt14): a "พักเบรกกันก่อน · ทานข้าวร่วมกัน" slide; the rest of the deck is untouched.
const meetingBreak: Migration = {
  id: "2026-12-14-meeting-break",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/meeting");
    const d = (await tx.get(ref)).data();
    if (!d) return;
    const slides = (d.slides ?? []) as Slide[];
    const i = slides.findIndex(x => x.id === "mt14");
    if (i < 0 || slides.some(x => x.id === BREAK_ID)) return;
    tx.set(ref, { slides: [...slides.slice(0, i + 1), breakSlide(), ...slides.slice(i + 1)], updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "meeting_save", { migration: "2026-12-14-meeting-break" });
  },
};

const meetingAgenda: Migration = {
  id: "2026-12-13-meeting-agenda-v2",
  run: async (fs, tx) => {
    const ref = fs.doc("meta/meeting");
    const d = (await tx.get(ref)).data();
    const all = await listMembers(fs, tx);
    if (!d) return;
    const slides = meetingV2((d.slides ?? []) as Slide[], n => all.find(m => m.nickname === n)?.id);
    tx.set(ref, { slides, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "meeting_save", { migration: "2026-12-13-meeting-agenda-v2" });
  },
};

// Mission 1 is now the goat game (its own card, links to /game); Chud Thai, Lucky Draw and Gift Exchange
// move to Missions 2–4. Organizer-edited text is kept; only the "Mission N ·" prefix changes.
const goatMission: Migration = {
  id: "2026-12-05-goat-mission-1",
  run: async (fs, tx) => {
    const ev = await getEvent(fs, tx);
    const n: Record<string, number> = { costume: 2, lucky: 3, gift: 4 };
    const renum = (a: (typeof ev.activities)[number]) => (n[a.key] ? { ...a, title: a.title.replace(/^Mission\s*\d+\s*·\s*/, `Mission ${n[a.key]} · `) } : a);
    const goat = DEFAULT_EVENT.activities.find(a => a.key === "goat")!;
    const activities = [...(ev.activities.some(a => a.key === "goat") ? [] : [goat]), ...ev.activities.map(renum)];
    tx.set(fs.doc("meta/event"), { value: { ...ev, activities }, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    logSystem(fs, tx, "event_edit", { fields: ["activities"], migration: "2026-12-05-goat-mission-1" });
  },
};

const MIGRATIONS: Migration[] = [
  addMember("2026-12-03-add-fiw-v2", "ฟิว"),
  setEvent("2026-12-03-date-schedule", { dateText: DEFAULT_EVENT.dateText, schedule: DEFAULT_EVENT.schedule }),
  setCast("2026-12-03-new-cast"),
  setCast("2026-12-03-new-cast-3", ["แนน", "พัตเตอร์"]),
  renameAnnouncement,
  setEvent("2026-12-04-trip-schedule", { venue: DEFAULT_EVENT.venue, venueUrl: DEFAULT_EVENT.venueUrl, venuePhoto: DEFAULT_EVENT.venuePhoto, schedule: DEFAULT_EVENT.schedule }),
  missionChudThai,
  missions,
  setCast("2026-12-04-guanyin", ["อุ่น"]),
  lineWrapped,
  lineChat,
  luckyTiers,
  goatMission,
  luckyPrizes2,
  wrappedSpark,
  luckyNames,
  chudThaiTheme,
  presetGoats,
  wrappedFinal,
  wrappedOpener,
  meetingAgenda,
  { ...wrappedOpener, id: "2026-12-13-wrapped-closing" }, // hide ln15, end on “ขอบคุณตัวปังทุกคน”
  { ...meetingAgenda, id: "2026-12-13-meeting-agenda-v3" }, // วาระ 3 = Special Activities 3.1–3.5
  goatsVoting,
  resultLink,
  meetingBreak,
];

async function migrate(fs: Firestore) {
  const ref = fs.doc("meta/migrations");
  for (const mg of MIGRATIONS) {
    await fs.runTransaction(async tx => {
      const done: string[] = (await tx.get(ref)).data()?.done ?? [];
      if (done.includes(mg.id)) return;
      await mg.run(fs, tx);
      tx.set(ref, { done: [...done, mg.id] }, { merge: true });
    });
  }
}

export async function db(): Promise<Firestore> {
  const fs = store();
  if (!globalThis.__fsReady) {
    globalThis.__fsReady = seed(fs).then(() => migrate(fs)).then(() => loadSecret(fs)).catch(e => {
      globalThis.__fsReady = undefined;
      throw e;
    });
  }
  await globalThis.__fsReady;
  return fs;
}

// Firestore Timestamps → Date so the rest of the app (and JSON output) stays the same.
export function plain<T>(d: DocumentData): T {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) o[k] = v instanceof Timestamp ? v.toDate() : v;
  return o as T;
}

export async function getEvent(fs: Firestore, tx?: Transaction): Promise<EventSettings> {
  const ref = fs.doc("meta/event");
  const s = tx ? await tx.get(ref) : await ref.get();
  return { ...DEFAULT_EVENT, ...((s.data()?.value as Partial<EventSettings>) ?? {}) };
}

export type DrawState = { phase: Phase; participants: string[]; generated_at: Date | null };
export async function getDrawState(fs: Firestore, tx?: Transaction): Promise<DrawState> {
  const ref = fs.doc("meta/draw");
  const s = tx ? await tx.get(ref) : await ref.get();
  const d = plain<Partial<DrawState>>(s.data() ?? {});
  return { phase: d.phase ?? "open", participants: d.participants ?? [], generated_at: d.generated_at ?? null };
}

export function audit(fs: Firestore, actor: string, action: string, detail: Record<string, unknown> = {}, tx?: Transaction) {
  const ref = fs.collection("auditLog").doc();
  const row = { at: FieldValue.serverTimestamp(), actor, action, detail };
  if (tx) { tx.set(ref, row); return Promise.resolve(); }
  return ref.set(row).then(() => undefined);
}

export type MemberRow = {
  id: string; nickname: string; character_name: string; costume: string;
  photo_url: string | null; character_url: string | null; pin: string; token: string; sort: number;
  pin_fails: number; pin_locked_until: Date | null;
  invite_opened_at: Date | null; unlocked_at?: Date | null; wish?: string | null; wish_at?: Date | null; travel?: string | null; travel_at?: Date | null; team?: number | null; team_at?: Date | null; rsvp: "yes" | "no" | null; rsvp_at: Date | null;
  draw_opt: "in" | "out" | null; draw_opt_at: Date | null; result_viewed_at: Date | null;
};

function toMember(id: string, d: DocumentData): MemberRow {
  return { id, ...plain<Omit<MemberRow, "id">>(d) };
}

export async function getMember(fs: Firestore, id: string, tx?: Transaction): Promise<MemberRow | null> {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return null;
  const ref = fs.doc("members/" + id);
  const s = tx ? await tx.get(ref) : await ref.get();
  return s.exists ? toMember(s.id, s.data()!) : null;
}

// Short in-process cache for hot, public reads (the free Firestore read quota ran out on the night
// with ~30 phones polling). Each serverless instance keeps its own copy for a few seconds.
const memo = new Map<string, { at: number; p: Promise<unknown> }>();
export function cached<T>(key: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.p as Promise<T>;
  const p = fn();
  p.catch(() => memo.delete(key));
  memo.set(key, { at: Date.now(), p });
  return p;
}

const CACHE_ON = () => !process.env.FIRESTORE_EMULATOR_HOST;
async function readMembers(fs: Firestore, tx?: Transaction): Promise<MemberRow[]> {
  const q = fs.collection("members");
  const snap = tx ? await tx.get(q) : await q.get();
  return snap.docs.map(d => toMember(d.id, d.data())).sort((a, b) => a.sort - b.sort || a.nickname.localeCompare(b.nickname, "th"));
}
export async function listMembers(fs: Firestore, tx?: Transaction): Promise<MemberRow[]> {
  if (tx || !CACHE_ON()) return readMembers(fs, tx);
  return cached("members", 30000, () => readMembers(fs));
}
export const cacheOn = CACHE_ON;

export async function memberByToken(fs: Firestore, token: string): Promise<MemberRow | null> {
  const snap = await fs.collection("members").where("token", "==", token).limit(1).get();
  return snap.empty ? null : toMember(snap.docs[0].id, snap.docs[0].data());
}

export async function receiverOf(fs: Firestore, giverId: string, tx?: Transaction): Promise<string | null> {
  const ref = fs.doc("matches/" + giverId);
  const s = tx ? await tx.get(ref) : await ref.get();
  return (s.data()?.receiver_id as string | undefined) ?? null;
}

export async function allPairs(fs: Firestore, tx?: Transaction): Promise<{ giver: string; receiver: string }[]> {
  const q = fs.collection("matches");
  const snap = tx ? await tx.get(q) : await q.get();
  return snap.docs.map(d => ({ giver: d.id, receiver: d.data().receiver_id as string }));
}

export const now = () => FieldValue.serverTimestamp();

// What any visitor may see about a member: no PIN, token, statuses or results.
export function publicMember(m: Pick<MemberRow, "id" | "nickname" | "character_name" | "costume" | "photo_url" | "character_url">) {
  return { id: m.id, nickname: m.nickname, character: m.character_name, costume: m.costume, photo: m.photo_url, art: m.character_url };
}

// Who is in the live draw right now. Everyone not opted out takes part.
export async function drawSnapshot(fs: Firestore, tx?: Transaction) {
  const [members, pairs] = await Promise.all([listMembers(fs, tx), allPairs(fs, tx)]);
  return {
    members,
    pairs,
    pool: members.filter(m => m.draw_opt !== "out").map(m => m.id),
    drew: new Set(pairs.map(p => p.giver)),
    taken: new Set(pairs.map(p => p.receiver)),
  };
}
