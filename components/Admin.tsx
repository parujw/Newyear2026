"use client";
import { TRAVEL } from "@/lib/travel";
import { TEAMS } from "@/lib/teams";
import { SLICE } from "@/lib/upload";
import { useCallback, useEffect, useMemo, useState } from "react";
type DrawCheck = { ok: boolean; pool: number; drawn: number; left: number; selfMatches: number; duplicateReceivers: number };
import type { EventSettings, LibraryItem } from "@/lib/seed";
import { api, ApiError, fullName, type Phase } from "./api";
import { Portrait } from "./Art";
import { Goat } from "./Goat";
import { blankSlide, corporatePack, DEFAULT_BGM_LOOP_SEC, DEFAULT_SOUND_FILES, isTemplate, MAX_SLIDES, maxItems, NO_SOUNDS, TEMPLATES, THEMES, type Slide, type Sounds, type Template } from "@/lib/wrapped";
import { ping as testPing, playFile, ring as testRing, startMusic } from "./wrapSound";
import { COPILOT_PROMPTS } from "@/lib/copilot";
import { withLinePack } from "@/lib/wrappedLine";
import type { Forfeit, Hide, Prize as LuckyPrize } from "@/lib/luckydraw";

type AMember = {
  id: string; nickname: string; character: string; costume: string; photo: string | null; art: string | null;
  pin: string; token: string; sort: number; locked: boolean; wish: string | null; travel: string | null; team: number | null; unlockLine: string | null; unlockAnswers: string[] | null;
  inviteOpenedAt: string | null; rsvp: "yes" | "no" | null; rsvpAt: string | null;
  drawOpt: "in" | "out" | null; drawOptAt: string | null; resultViewedAt: string | null;
  matched: boolean; participant: boolean;
};
type BudgetRow = { id: string; kind: "income" | "plan" | "expense"; label: string; amount: number; category: string | null; note: string | null; spent_on: string | null; sort: number };
type AuditRow = { id: string; at: string; actor: string; action: string; detail: Record<string, unknown> | null };
type State = {
  members: AMember[];
  counts: { total: number; opened: number; yes: number; no: number; drawIn: number; drawOut: number; noReply: number; viewed: number };
  phase: Phase; check: DrawCheck;
  event: EventSettings; library: LibraryItem[]; uploads: { url: string; type: string; at: string }[];
  audit: AuditRow[]; budget: BudgetRow[];
};
type Tab = "overview" | "members" | "teams" | "event" | "draw" | "lucky" | "game" | "wrapped" | "meeting" | "mc" | "photos" | "budget" | "log";

const PHASE_TH: Record<Phase, string> = {
  open: "เปิดให้จับอยู่", closed: "พักการจับฉลาก", matched: "พักการจับฉลาก", revealing: "พักการจับฉลาก", ended: "พักการจับฉลาก",
};
const baht = (n: number) => n.toLocaleString("th-TH", { maximumFractionDigits: 2 }) + " บาท";
const when = (d: string | null) => (d ? new Date(d).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" }) : "—");

// Shrinks an image in the browser before upload (max 1000 px, JPEG; gallery photos keep 2560 px).
async function shrink(file: File, max = 1000): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
  cv.getContext("2d")?.drawImage(bmp, 0, 0, cv.width, cv.height);
  return new Promise(res => cv.toBlob(b => res(b ?? file), "image/jpeg", 0.86));
}
// Some phones give .m4a/.mp3 files no type; work it out from the name.
const typeOf = (f: File) => f.type || (/\.m4a$/i.test(f.name) ? "audio/mp4" : /\.mp3$/i.test(f.name) ? "audio/mpeg" : /\.gif$/i.test(f.name) ? "image/gif" : /\.mp4$/i.test(f.name) ? "video/mp4" : /\.mov$/i.test(f.name) ? "video/quicktime" : "");
async function send(fd: FormData): Promise<{ id?: string; url?: string }> {
  const r = await fetch("/api/admin/upload", { method: "POST", body: fd, credentials: "same-origin" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "อัปโหลดไม่สำเร็จ");
  return d;
}
// Photos are shrunk; GIFs (moving stickers) and sounds go up as they are. A big file (a whole song)
// goes up in slices, one request each.
async function upload(file: File, onProgress?: (pct: number) => void, maxPx = 1000): Promise<string> {
  const type = typeOf(file);
  if (type.startsWith("image/") && type !== "image/gif") {
    const fd = new FormData(); fd.append("file", await shrink(file, maxPx), "upload.jpg");
    return (await send(fd)).url!;
  }
  if (file.size <= SLICE) {
    const fd = new FormData(); fd.append("file", new Blob([file], { type }), file.name || "upload");
    return (await send(fd)).url!;
  }
  const total = Math.ceil(file.size / SLICE);
  let id = "";
  for (let k = 0; k < total; k++) {
    const fd = new FormData();
    fd.append("file", file.slice(k * SLICE, (k + 1) * SLICE), "part");
    Object.entries({ id, index: k, total, size: file.size, type }).forEach(([key, v]) => fd.append(key, String(v)));
    const d = await send(fd);
    id = d.id ?? id;
    onProgress?.(Math.round(((k + 1) / total) * 100));
    if (d.url) return d.url;
  }
  throw new Error("อัปโหลดไม่สำเร็จ");
}

export default function Admin() {
  const [st, setSt] = useState<State | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);

  const say = useCallback((t: string, bad = false) => { setMsg({ t, bad }); setTimeout(() => setMsg(null), 4000); }, []);
  const load = useCallback(async () => {
    try { setSt(await api<State>("/api/admin/state")); setAuthed(true); }
    catch (e) { if (e instanceof ApiError && e.status === 401) setAuthed(false); else say(e instanceof Error ? e.message : "โหลดไม่สำเร็จ", true); }
  }, [say]);
  useEffect(() => { void load(); }, [load]);

  // Runs an admin call, reports the outcome, reloads the dashboard.
  const run = useCallback(async (path: string, init: RequestInit & { json?: unknown }, ok?: string) => {
    try { await api(path, init); if (ok) say(ok); await load(); return true; }
    catch (e) { say(e instanceof Error ? e.message : "ไม่สำเร็จ", true); if (e instanceof ApiError && e.status === 401) setAuthed(false); return false; }
  }, [load, say]);

  if (authed === false) return <Login onIn={() => void load()} />;
  if (!st) return <div className="adm adm--boot">กำลังโหลด…</div>;

  const tabs: [Tab, string][] = [["overview", "ภาพรวม"], ["members", "สมาชิก"], ["teams", "ทีมแพะ"], ["event", "ข้อมูลงาน"], ["draw", "จับฉลาก"], ["lucky", "Lucky Draw"], ["game", "เกมจับแพะ · Chud Thai"], ["wrapped", "Wrapped 2026"], ["meeting", "ประชุมฝ่าย"], ["mc", "สคริปพิธีกร"], ["photos", "ประมวลภาพ"], ["budget", "งบประมาณ"], ["log", "Audit Log"]];
  return (
    <div className="adm">
      <header className="adm__bar">
        <div className="adm__brand"><Goat size={40} hat="crown" /><b>ปีใหม่ พ. แพะ แบ๊ะๆ 2027</b><span>ทีมจัดงาน</span></div>
        <nav className="adm__tabs">
          {tabs.map(([k, l]) => <button key={k} type="button" className={tab === k ? "is-on" : ""} onClick={() => setTab(k)}>{l}</button>)}
        </nav>
        <button type="button" className="abtn abtn--ghost" onClick={async () => { await fetch("/api/admin/logout", { method: "POST" }); setAuthed(false); }}>ออกจากระบบ</button>
      </header>
      <main className="adm__main">
        {tab === "overview" ? <Overview st={st} /> :
          tab === "members" ? <Members st={st} run={run} say={say} /> :
          tab === "teams" ? <Teams st={st} run={run} /> :
          tab === "event" ? <EventEditor st={st} run={run} say={say} /> :
          tab === "draw" ? <Draw st={st} run={run} /> :
          tab === "lucky" ? <LuckyEditor st={st} say={say} /> :
          tab === "game" ? <GameEditor st={st} say={say} /> :
          tab === "wrapped" ? <WrappedEditor key="wrapped" st={st} say={say} /> :
          tab === "meeting" ? <WrappedEditor key="meeting" kind="meeting" st={st} say={say} /> :
          tab === "mc" ? <McScript say={say} /> :
          tab === "photos" ? <PhotosEditor say={say} /> :
          tab === "budget" ? <Budget st={st} run={run} /> :
          <Log rows={st.audit} />}
      </main>
      {msg ? <div className={"toast" + (msg.bad ? " toast--bad" : "")} role="status">{msg.t}</div> : null}
    </div>
  );
}

function Login({ onIn }: { onIn: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [badLink, setBadLink] = useState(false);
  useEffect(() => {
    api<{ password: boolean }>("/api/admin/login").then(r => setHasPassword(r.password)).catch(() => {});
    const q = new URLSearchParams(location.search).get("e");
    if (q) { setBadLink(true); history.replaceState(null, "", "/admin"); }
  }, []);
  return (
    <div className="adm adm--login">
      <div className="acard login">
        <Goat size={110} outfit="suit" glasses="round" prop="laptop" />
        <h1>ทีมจัดงาน ปีใหม่ พ. แพะ แบ๊ะๆ</h1>
        {badLink ? <p className="aerr">ลิงก์ผู้ดูแลนี้ใช้ไม่ได้ ลองคัดลอกใหม่อีกครั้ง</p> : null}
        <p>เปิด <b>ลิงก์ผู้ดูแล</b> เพื่อเข้าหน้านี้ ไม่ต้องใช้รหัสผ่าน</p>
        <ol className="login__steps">
          <li>เปิด Firebase Console → Firestore Database</li>
          <li>เลือก collection <code>meta</code> → document <code>secret</code></li>
          <li>คัดลอกค่า <code>admin_link_path</code> (ขึ้นต้นด้วย /a/…) ต่อท้ายที่อยู่เว็บนี้ แล้วเปิดในเบราว์เซอร์</li>
        </ol>
        <p className="amuted">ลิงก์นี้ใช้ได้ 30 วันต่อเครื่อง ห้ามส่งในกลุ่ม LINE ที่มีผู้ร่วมงานคนอื่น ถ้าลิงก์หลุด ลบช่อง admin_key ใน Firestore แล้วระบบจะออกลิงก์ใหม่ให้</p>
        {hasPassword ? (
          <form className="login__pw" onSubmit={async e => {
            e.preventDefault(); setBusy(true); setErr("");
            try { await api("/api/admin/login", { json: { password: pw } }); onIn(); }
            catch (x) { setErr(x instanceof Error ? x.message : "เข้าสู่ระบบไม่สำเร็จ"); }
            finally { setBusy(false); }
          }}>
            <label className="afield"><span>หรือใช้รหัสผ่านผู้ดูแล</span>
              <input type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} />
            </label>
            {err ? <p className="aerr">{err}</p> : null}
            <button className="abtn" disabled={busy || !pw}>เข้าสู่ระบบ</button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

function Overview({ st }: { st: State }) {
  const c = st.counts;
  const tiles = [
    ["สมาชิกทั้งหมด", c.total], ["เปิดบัตรเชิญแล้ว", c.opened], ["ยืนยันเข้าร่วม", c.yes], ["ไม่เข้าร่วม", c.no],
    ["ร่วมจับฉลาก", c.total - c.drawOut], ["ไม่ร่วมจับฉลาก", c.drawOut], ["ยังไม่ตอบ", c.noReply], ["จับฉลากแล้ว", c.viewed],
  ] as const;
  return (
    <section>
      <h2>ภาพรวม</h2>
      <p className="amuted">สถานะจับฉลาก: <b className={"pill pill--" + st.phase}>{PHASE_TH[st.phase]}</b></p>
      <div className="tiles">{tiles.map(([l, n]) => <div key={l} className="tile"><b>{n}</b><span>{l}</span></div>)}</div>
      <h3>ยังไม่ตอบกลับ</h3>
      <p>{st.members.filter(m => !m.rsvp).map(m => m.nickname).join(", ") || "ตอบครบทุกคนแล้ว"}</p>
      <h3>ทีมแพะ</h3>
      <ul className="travelsum">
        {TEAMS.map(t => {
          const who = st.members.filter(m => m.team === t.n);
          return <li key={t.n}><b>ทีม {t.n} {t.name} ({who.length})</b> {who.map(m => m.nickname).join(", ") || "—"}</li>;
        })}
        <li><b>ยังไม่สุ่มทีม ({st.members.filter(m => !m.team).length})</b> {st.members.filter(m => !m.team).map(m => m.nickname).join(", ") || "—"}</li>
      </ul>
      <h3>การเดินทาง</h3>
      <ul className="travelsum">
        {(Object.keys(TRAVEL) as (keyof typeof TRAVEL)[]).map(k => {
          const who = st.members.filter(m => m.travel === k);
          return <li key={k}><b>{TRAVEL[k]} ({who.length})</b> {who.map(m => m.nickname).join(", ") || "—"}</li>;
        })}
        <li><b>ยังไม่ตอบ ({st.members.filter(m => !m.travel && m.rsvp !== "no").length})</b> {st.members.filter(m => !m.travel && m.rsvp !== "no").map(m => m.nickname).join(", ") || "—"}</li>
      </ul>
      <h3>ยังไม่เลือกเรื่องแลกของขวัญ</h3>
      <p>{st.members.filter(m => !m.drawOpt).map(m => m.nickname).join(", ") || "เลือกครบทุกคนแล้ว"}</p>
      <div className="arow">
        <a className="abtn" href="/admin/schedule" target="_blank" rel="noopener">ดาวน์โหลดกำหนดการ (PDF)</a>
        <a className="abtn abtn--ghost" href="/api/admin/export">ดาวน์โหลด CSV สถานะสมาชิก</a>
      </div>
    </section>
  );
}

type Run = (path: string, init: RequestInit & { json?: unknown }, ok?: string) => Promise<boolean>;

function ImagePick({ label, value, st, onPick, say }: {
  label: string; value: string | null; st: State; onPick: (url: string | null) => void; say: (t: string, bad?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => {
    const o: { url: string; label: string }[] = [];
    st.library.forEach(l => {
      o.push({ url: l.photo, label: `${l.id} ภาพจริง (${l.costume})` });
      if (l.character) o.push({ url: l.character, label: `${l.id} ภาพแต่งชุด ${l.costume}` });
    });
    st.uploads.forEach((u, i) => { if (!String(u.type).startsWith("audio/")) o.push({ url: u.url, label: `อัปโหลด #${st.uploads.length - i} (${when(u.at)})` }); });
    return o;
  }, [st]);
  return (
    <div className="imgpick">
      <span className="imgpick__l">{label}</span>
      <div className="imgpick__row">
        <div className="imgpick__thumb">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {value ? <img src={value} alt="" /> : <span>ไม่มีภาพ</span>}
        </div>
        <div className="imgpick__ctl">
          <select value={options.some(o => o.url === value) ? value ?? "" : ""} onChange={e => onPick(e.target.value || null)}>
            <option value="">— ไม่มีภาพ / เลือกจากคลัง —</option>
            {options.map(o => <option key={o.url} value={o.url}>{o.label}</option>)}
          </select>
          <label className="abtn abtn--ghost abtn--sm">
            {busy ? "กำลังอัปโหลด…" : "อัปโหลดภาพใหม่"}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (!f) return;
              setBusy(true);
              try { onPick(await upload(f)); } catch (x) { say(x instanceof Error ? x.message : "อัปโหลดไม่สำเร็จ", true); }
              finally { setBusy(false); }
            }} />
          </label>
        </div>
      </div>
    </div>
  );
}

// A short sound for one row of a Top songs list: upload, pick one already uploaded, listen, or remove.
function AudioPick({ value, st, onPick, say }: { value: string | null; st: State; onPick: (url: string | null) => void; say: (t: string, bad?: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const sounds = st.uploads.filter(u => String(u.type).startsWith("audio/"));
  return (
    <div className="apick">
      <select aria-label="เสียงของแถวนี้" value={sounds.some(u => u.url === value) ? value ?? "" : ""} onChange={e => onPick(e.target.value || null)}>
        <option value="">{value ? "เสียงที่ตั้งไว้" : "— ไม่มีเสียง —"}</option>
        {sounds.map((u, i) => <option key={u.url} value={u.url}>เสียงอัปโหลด #{sounds.length - i} ({when(u.at)})</option>)}
      </select>
      {value ? <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => { void new Audio(value).play().catch(() => say("เล่นไม่ได้", true)); }}>▶ ฟัง</button> : null}
      <label className="abtn abtn--ghost abtn--sm">{busy ? "กำลังอัปโหลด…" : "อัปโหลดเสียง"}
        <input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/ogg,audio/webm,.m4a,.mp3" hidden onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (!f) return;
          setBusy(true);
          try { onPick(await upload(f)); say("อัปโหลดเสียงแล้ว กด “บันทึกสไลด์” เพื่อเก็บ"); } catch (x) { say(x instanceof Error ? x.message : "อัปโหลดไม่สำเร็จ", true); }
          finally { setBusy(false); }
        }} />
      </label>
      {value ? <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => onPick(null)}>เอาเสียงออก</button> : null}
    </div>
  );
}

function Members({ st, run, say }: { st: State; run: Run; say: (t: string, bad?: boolean) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [nn, setNn] = useState("");
  const locked = false;
  const origin = typeof window === "undefined" ? "" : location.origin;
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); say("คัดลอกแล้ว"); } catch { say("คัดลอกไม่ได้ กดค้างที่ข้อความแล้วคัดลอกเอง", true); } };

  return (
    <section>
      <h2>สมาชิก ({st.members.length})</h2>
      <p className="amuted">เลือกภาพให้ตรงกับชื่อ: ภาพจริงอยู่ในคลัง s01–s18 · สมาชิกที่ยังไม่มีภาพจะแสดงเป็นป้าย “พ.” ระบบไม่สร้างใบหน้าขึ้นเอง</p>
      <form className="arow" onSubmit={async e => { e.preventDefault(); if (await run("/api/admin/members", { json: { nickname: nn } }, "เพิ่มสมาชิกแล้ว")) setNn(""); }}>
        <input placeholder="ชื่อเล่นสมาชิกใหม่" value={nn} onChange={e => setNn(e.target.value)} />
        <button className="abtn" disabled={!nn.trim()}>เพิ่มสมาชิก</button>
      </form>
      <div className="mlist">
        {st.members.map(m => (
          <article key={m.id} className={"mrow" + (open === m.id ? " is-open" : "")}>
            <button type="button" className="mrow__head" onClick={() => setOpen(open === m.id ? null : m.id)}>
              <Portrait art={m.art} photo={m.photo} alt="" className="portrait--xs" />
              <span className="mrow__name"><b>{m.nickname}</b><small>{fullName(m)}</small></span>
              <span className="mrow__pills">
                <i className={"pill " + (m.inviteOpenedAt ? "pill--ok" : "")}>{m.inviteOpenedAt ? "เปิดแล้ว" : "ยังไม่เปิด"}</i>
                <i className={"pill " + (m.rsvp === "yes" ? "pill--ok" : m.rsvp === "no" ? "pill--no" : "")}>{m.rsvp === "yes" ? "มางาน" : m.rsvp === "no" ? "ไม่มา" : "ยังไม่ตอบ"}</i>
                <i className={"pill " + (m.drawOpt === "in" ? "pill--ok" : m.drawOpt === "out" ? "pill--no" : "")}>{m.drawOpt === "in" ? "ร่วมจับ" : m.drawOpt === "out" ? "ไม่จับ" : "จับ?"}</i>
                {m.participant ? <i className="pill pill--gold">{m.resultViewedAt ? "ดูผลแล้ว" : "ใน Matching"}</i> : null}
              </span>
            </button>
            {open === m.id ? <MemberEdit m={m} st={st} run={run} say={say} copy={copy} origin={origin} drawLocked={locked} /> : null}
          </article>
        ))}
      </div>

      <MembersReset st={st} run={run} />

      <h3>เฉลยรหัสปลดล็อก</h3>
      <p className="amuted">ตอนเลือกชื่อ ทุกคนต้องพิมพ์คำที่หายไปในประโยคของตัวเอง (ช่องละคำ) ไว้ช่วยคนที่นึกไม่ออก · ระบบไม่สนเว้นวรรค และรับคำสะกดใกล้เคียงบางแบบ · ผิด 5 ครั้งติดกันชื่อนั้นถูกล็อก 5 นาที ปลดได้ในหน้าสมาชิก</p>
      <div className="atable-wrap">
        <table className="atable">
          <thead><tr><th>ชื่อ</th><th>เฉลย (ตามลำดับช่อง)</th><th>ประโยคเต็ม</th></tr></thead>
          <tbody>{st.members.map(m => (
            <tr key={m.id}><td>{m.nickname}{m.locked ? " (ล็อกอยู่)" : ""}</td><td><b>{m.unlockAnswers ? m.unlockAnswers.join(" · ") : "—"}</b></td><td>{m.unlockLine ?? "ไม่มีรหัส เข้าได้เลย"}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

function MemberEdit({ m, st, run, say, copy, origin, drawLocked }: {
  m: AMember; st: State; run: Run; say: (t: string, bad?: boolean) => void; copy: (t: string) => void; origin: string; drawLocked: boolean;
}) {
  const [f, setF] = useState({ nickname: m.nickname, character: m.character, costume: m.costume, photo: m.photo, art: m.art });
  const path = "/api/admin/members/" + m.id;
  const link = origin + "/i/" + m.token;
  const invite = `บัตรเชิญ ปีใหม่ พ. แพะ แบ๊ะๆ 2027 ของ ${m.nickname}\n${link}`;
  return (
    <div className="medit">
      <div className="agrid">
        <label className="afield"><span>ชื่อเล่น</span><input value={f.nickname} onChange={e => setF({ ...f, nickname: e.target.value })} /></label>
        <label className="afield"><span>ชื่อตัวละคร → แสดงเป็น “{fullName({ character: f.character, nickname: f.nickname })}”</span><input value={f.character} onChange={e => setF({ ...f, character: e.target.value })} /></label>
        <label className="afield"><span>ชุดธีม พ.</span><input value={f.costume} onChange={e => setF({ ...f, costume: e.target.value })} /></label>
      </div>
      <div className="agrid">
        <ImagePick label="ภาพจริง" value={f.photo} st={st} say={say} onPick={u => setF({ ...f, photo: u })} />
        <ImagePick label="ภาพแต่งชุด (ตัวละคร)" value={f.art} st={st} say={say} onPick={u => setF({ ...f, art: u })} />
      </div>
      <div className="arow">
        <button type="button" className="abtn" onClick={() => run(path, { method: "PATCH", json: f }, "บันทึกแล้ว")}>บันทึก</button>
      </div>
      {m.unlockAnswers ? (
        <p className="amuted">เฉลยรหัสปลดล็อก: <b>{m.unlockAnswers.join(" · ")}</b><br />“{m.unlockLine}”</p>
      ) : <p className="amuted">ไม่มีรหัสปลดล็อก (เข้าได้เลย)</p>}
      <WishEdit m={m} path={path} run={run} />
      <p className="amuted">การเดินทาง: <b>{m.travel && m.travel in TRAVEL ? TRAVEL[m.travel as keyof typeof TRAVEL] : "ยังไม่ตอบ"}</b></p>
      {m.locked ? (
        <div className="arow">
          <span className="amuted">ชื่อนี้ถูกล็อกเพราะตอบรหัสปลดล็อกผิดหลายครั้ง</span>
          <button type="button" className="abtn abtn--sm" onClick={() => run(path, { method: "PATCH", json: { unlock: true } }, "ปลดล็อกแล้ว")}>ปลดล็อกชื่อนี้</button>
        </div>
      ) : null}
      <div className="medit__access">
        <div className="medit__link"><span className="amuted">ลิงก์ส่วนตัว</span> <code>{link}</code></div>
        <div className="arow">
          <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => copy(invite)}>คัดลอกข้อความส่ง LINE</button>
          <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => confirm("ออกลิงก์ใหม่? ลิงก์เดิมจะใช้ไม่ได้") && run(path + "/reset-pin", { json: { what: "token" } }, "ออกลิงก์ใหม่แล้ว")}>ออกลิงก์ใหม่</button>
        </div>
      </div>
      <div className="arow">
        <label className="afield afield--inline"><span>แก้สถานะตอบรับ</span>
          <select value={m.rsvp ?? ""} onChange={e => run(path, { method: "PATCH", json: { rsvp: e.target.value || null } }, "บันทึกแล้ว")}>
            <option value="">ยังไม่ตอบ</option><option value="yes">เข้าร่วม</option><option value="no">ไม่เข้าร่วม</option>
          </select>
        </label>
        <label className="afield afield--inline"><span>ทีมแพะ</span>
          <select value={m.team ?? ""} onChange={e => run(path, { method: "PATCH", json: { team: e.target.value ? Number(e.target.value) : null } }, "บันทึกแล้ว")}>
            <option value="">ยังไม่สุ่ม</option>{TEAMS.map(t => <option key={t.n} value={t.n}>ทีม {t.n} {t.name}</option>)}
          </select>
        </label>
        <label className="afield afield--inline"><span>แก้สถานะจับฉลาก</span>
          <select disabled={drawLocked} value={m.drawOpt ?? ""} onChange={e => run(path, { method: "PATCH", json: { drawOpt: e.target.value || null } }, "บันทึกแล้ว")}>
            <option value="">ยังไม่ตอบ</option><option value="in">ร่วม</option><option value="out">ไม่ร่วม</option>
          </select>
        </label>
      </div>
      <p className="amuted">ตอบรับ {when(m.rsvpAt)} · เลือกจับฉลาก {when(m.drawOptAt)} · เปิดบัตร {when(m.inviteOpenedAt)}</p>
      <button type="button" className="abtn abtn--danger abtn--sm" onClick={() => confirm("ลบ " + m.nickname + " ออกจากระบบ?") && run(path, { method: "DELETE" }, "ลบแล้ว")}>ลบสมาชิก</button>
    </div>
  );
}

const lines = (s: string) => s.split("\n").map(x => x.trim()).filter(Boolean);

function EventEditor({ st, run, say }: { st: State; run: Run; say: (t: string, bad?: boolean) => void }) {
  const [e, setE] = useState<EventSettings>(st.event);
  const set = <K extends keyof EventSettings>(k: K, v: EventSettings[K]) => setE({ ...e, [k]: v });
  const imageKeys = [
    ...["travel", "temple", "meeting", "break", "opening", "dinner", "party"].map(s => ["scene_" + s, "ภาพช่วง " + s]),
    ...["goat", "costume", "lucky", "games", "gift"].map(a => ["activity_" + a, "ภาพกิจกรรม " + a]),
    ["finale", "ภาพทีมหน้าสุดท้าย"],
  ];
  return (
    <section>
      <h2>ข้อมูลงาน</h2>
      <p className="amuted"><a href="/pr/schedule" target="_blank" rel="noreferrer">ทำรูป PR กำหนดการ + กิจกรรม (PNG ส่งไลน์) ↗</a> · ใช้ข้อมูลที่บันทึกในหน้านี้</p>
      <p className="amuted">แก้แล้วกดบันทึก หน้าเว็บของทุกคนจะเปลี่ยนทันที ไม่ต้องแก้โค้ด</p>
      <div className="agrid">
        <label className="afield"><span>วันที่</span><input value={e.dateText} onChange={x => set("dateText", x.target.value)} /></label>
        <label className="afield"><span>สถานที่</span><input value={e.venue} onChange={x => set("venue", x.target.value)} /></label>
        <label className="afield"><span>ลิงก์แผนที่</span><input value={e.venueUrl} onChange={x => set("venueUrl", x.target.value)} /></label>
        <label className="afield"><span>ข้อความปิดรับสมัคร</span><input value={e.closeAtText} onChange={x => set("closeAtText", x.target.value)} /></label>
        <label className="afield"><span>ของขวัญขั้นต่ำ (บาท)</span><input type="number" min={0} value={e.minGift} onChange={x => set("minGift", Number(x.target.value))} /></label>
      </div>
      <label className="afield"><span>ประกาศ</span><textarea rows={2} value={e.announcement} onChange={x => set("announcement", x.target.value)} /></label>

      <h3>กำหนดการ <a className="abtn abtn--ghost abtn--sm" href="/admin/schedule" target="_blank" rel="noopener">ดาวน์โหลด PDF</a></h3>
      {e.schedule.map((s, i) => (
        <div key={i} className="arow">
          <input className="w-time" value={s.time} onChange={x => set("schedule", e.schedule.map((y, j) => j === i ? { ...y, time: x.target.value } : y))} />
          <input value={s.title} onChange={x => set("schedule", e.schedule.map((y, j) => j === i ? { ...y, title: x.target.value } : y))} />
          <select value={s.scene} onChange={x => set("schedule", e.schedule.map((y, j) => j === i ? { ...y, scene: x.target.value as typeof s.scene } : y))}>
            <option value="travel">เดินทาง</option><option value="dress">ชุดไทย</option><option value="mission">ภารกิจ</option><option value="temple">ไหว้พระ</option><option value="meeting">ประชุม</option><option value="break">พักเบรก</option><option value="opening">เปิดงาน</option><option value="dinner">อาหาร</option><option value="party">ปาร์ตี้</option>
          </select>
          <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => set("schedule", e.schedule.filter((_, j) => j !== i))}>ลบ</button>
        </div>
      ))}
      <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => set("schedule", [...e.schedule, { time: "", title: "", scene: "party" }])}>+ เพิ่มช่วงเวลา</button>

      <h3>กิจกรรม</h3>
      {e.activities.map((a, i) => (
        <div key={i} className="acard">
          <input value={a.title} onChange={x => set("activities", e.activities.map((y, j) => j === i ? { ...y, title: x.target.value } : y))} />
          <textarea rows={2} value={a.body} onChange={x => set("activities", e.activities.map((y, j) => j === i ? { ...y, body: x.target.value } : y))} />
          <label className="afield afield--inline"><input type="checkbox" checked={!!a.hidden} onChange={x => set("activities", e.activities.map((y, j) => j === i ? { ...y, hidden: x.target.checked } : y))} /> <span>ซ่อนกิจกรรมนี้ไว้ก่อน</span></label>
          <textarea rows={3} placeholder="รายการย่อย บรรทัดละรายการ" value={(a.items ?? []).join("\n")} onChange={x => set("activities", e.activities.map((y, j) => j === i ? { ...y, items: x.target.value.split("\n") } : y))} />
        </div>
      ))}

      <h3>กติกา (บรรทัดละข้อ · ใช้ {"{min}"} แทนราคาขั้นต่ำ)</h3>
      <textarea rows={8} value={e.rules.join("\n")} onChange={x => set("rules", x.target.value.split("\n"))} />
      <h3>ไอเดียของขวัญ (บรรทัดละรายการ)</h3>
      <textarea rows={5} value={e.giftExamples.join("\n")} onChange={x => set("giftExamples", x.target.value.split("\n"))} />

      <h3>ภาพประกอบหน้าเว็บ (ไม่บังคับ)</h3>
      <p className="amuted">ถ้าไม่ใส่ จะใช้ภาพแพะการ์ตูนที่วาดไว้แล้ว ห้ามใช้ภาพที่มีชื่อเขียนอยู่บนภาพ</p>
      <div className="agrid">
        {imageKeys.map(([k, l]) => (
          <ImagePick key={k} label={l} value={e.images[k] ?? null} st={st} say={say}
            onPick={u => { const im = { ...e.images }; if (u) im[k] = u; else delete im[k]; set("images", im); }} />
        ))}
      </div>
      <div className="asticky">
        <button type="button" className="abtn" onClick={() => run("/api/admin/event", {
          method: "PUT",
          json: {
            ...e,
            rules: lines(e.rules.join("\n")),
            giftExamples: lines(e.giftExamples.join("\n")),
            activities: e.activities.map(a => ({ ...a, items: lines((a.items ?? []).join("\n")) })),
          },
        }, "บันทึกข้อมูลงานแล้ว")}>บันทึกข้อมูลงาน</button>
        <button type="button" className="abtn abtn--ghost" onClick={() => setE(st.event)}>ยกเลิกการแก้ไข</button>
      </div>
    </section>
  );
}

// Danger zone on the members page: clear one member's answers, or everyone's (RESET + reason, audited).
function MembersReset({ st, run }: { st: State; run: Run }) {
  const [who, setWho] = useState("");
  const [reason, setReason] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const label = who === "all" ? "ทุกคน" : st.members.find(m => m.id === who)?.nickname ?? "";
  return (
    <div className="acard danger">
      <h3>Reset ข้อมูลสมาชิก</h3>
      <p>ล้างคำตอบของสมาชิก: การเปิดบัตรเชิญ, ล็อกรหัส, การตอบรับ, การเดินทาง, ทีมแพะ, ของที่อยากได้ และการเลือกร่วมจับฉลาก ให้กลับไปเริ่มใหม่ · <b>ไม่ลบผลจับฉลาก</b> (ใช้ Reset ในหน้าจับฉลาก) คนที่จับแล้วหรือมีคนจับได้แล้วจะยังอยู่ในการจับฉลาก · บันทึกลง Audit Log</p>
      <label className="afield"><span>Reset ของใคร</span>
        <select value={who} onChange={e => setWho(e.target.value)}>
          <option value="">— เลือก —</option>
          <option value="all">ทุกคน ({st.members.length} คน)</option>
          {st.members.map(m => <option key={m.id} value={m.id}>{m.nickname}</option>)}
        </select>
      </label>
      <label className="afield"><span>เหตุผล</span><input value={reason} onChange={e => setReason(e.target.value)} placeholder="เช่น ทดสอบระบบก่อนส่งลิงก์จริง" /></label>
      <label className="afield"><span>พิมพ์ RESET เพื่อยืนยัน</span><input value={confirmText} onChange={e => setConfirmText(e.target.value)} /></label>
      <button type="button" className="abtn abtn--danger" disabled={!who || confirmText !== "RESET" || !reason.trim()}
        onClick={async () => { if (await run("/api/admin/members/reset", { json: { who, reason, confirm: confirmText } }, "Reset ข้อมูลของ " + label + " แล้ว")) { setWho(""); setReason(""); setConfirmText(""); } }}>
        Reset ข้อมูล{label ? "ของ " + label : "สมาชิก"}
      </button>
    </div>
  );
}

// Goat teams back office: see the four teams, move or swap people, fill in or redraw, reset.
function Teams({ st, run }: { st: State; run: Run }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [reason, setReason] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const act = (action: string, ok: string, extra?: object) => run("/api/admin/teams", { json: { action, ...extra } }, ok);
  const none = st.members.filter(m => !m.team);
  const teamLabel = (n: number | null) => (n ? "ทีม " + n : "ไม่มีทีม");
  const who = (id: string) => st.members.find(m => m.id === id);
  const ok2 = () => { setReason(""); setConfirmText(""); };
  return (
    <section>
      <h2>ทีมแพะ</h2>
      <p className="amuted">สมาชิกกดสุ่มทีมเองในหน้า “กิจกรรมสุดพิเศษ” ระบบจัดให้แต่ละทีมมีคนเท่า ๆ กัน · ย้ายหรือสลับคนได้ที่นี่ ทุกครั้งบันทึกลง Audit Log</p>
      <div className="teamgrid">
        {TEAMS.map(t => {
          const ms = st.members.filter(m => m.team === t.n);
          return (
            <div key={t.n} className="acard teambox" style={{ ["--team" as string]: t.color }}>
              <h3><i>{t.n}</i> {t.name} <small>({ms.length})</small></h3>
              <ul>
                {ms.map(m => (
                  <li key={m.id}>
                    <span>{m.nickname}{m.rsvp === "no" ? " (ไม่มา)" : ""}</span>
                    <select aria-label={"ย้าย " + m.nickname} value={m.team ?? ""} onChange={e => void act("move", "ย้าย " + m.nickname + " แล้ว", { id: m.id, team: e.target.value ? Number(e.target.value) : null })}>
                      {TEAMS.map(x => <option key={x.n} value={x.n}>ทีม {x.n}</option>)}<option value="">เอาออกจากทีม</option>
                    </select>
                  </li>
                ))}
                {!ms.length ? <li className="amuted">ยังไม่มีใคร</li> : null}
              </ul>
            </div>
          );
        })}
      </div>
      <h3>ยังไม่มีทีม ({none.length})</h3>
      <p>{none.map(m => m.nickname + (m.rsvp === "no" ? " (ไม่มา)" : "")).join(", ") || "ทุกคนมีทีมแล้ว"}</p>
      <div className="arow">
        <button type="button" className="abtn" disabled={!none.some(m => m.rsvp !== "no")} onClick={() => void act("fill", "สุ่มทีมให้คนที่ยังไม่มีทีมแล้ว")}>สุ่มทีมให้คนที่ยังไม่มีทีม (ยกเว้นคนที่ตอบว่าไม่มา)</button>
      </div>

      <div className="acard">
        <h3>สลับทีม 2 คน</h3>
        <div className="arow">
          <select value={a} onChange={e => setA(e.target.value)}>
            <option value="">— คนที่ 1 —</option>{st.members.map(m => <option key={m.id} value={m.id}>{m.nickname} · {teamLabel(m.team)}</option>)}
          </select>
          <span>⇄</span>
          <select value={b} onChange={e => setB(e.target.value)}>
            <option value="">— คนที่ 2 —</option>{st.members.map(m => <option key={m.id} value={m.id}>{m.nickname} · {teamLabel(m.team)}</option>)}
          </select>
          <button type="button" className="abtn" disabled={!a || !b || a === b || (who(a)?.team ?? null) === (who(b)?.team ?? null)}
            onClick={async () => { if (await act("swap", "สลับ " + who(a)?.nickname + " กับ " + who(b)?.nickname + " แล้ว", { a, b })) { setA(""); setB(""); } }}>สลับ</button>
        </div>
      </div>

      <div className="acard danger">
        <h3>สุ่มใหม่ / Reset ทีม</h3>
        <p><b>สุ่มใหม่ทั้งหมด</b>: จัดทีมใหม่ให้ทุกคนที่มีทีมอยู่แล้ว (คนเท่า ๆ กัน) · <b>Reset ทีม</b>: ล้างทีมทุกคน ให้สมาชิกกดสุ่มเองใหม่ · บันทึกลง Audit Log</p>
        <label className="afield"><span>เหตุผล</span><input value={reason} onChange={e => setReason(e.target.value)} placeholder="เช่น จัดทีมใหม่ให้สมดุลชาย-หญิง" /></label>
        <label className="afield"><span>พิมพ์ RESET เพื่อยืนยัน</span><input value={confirmText} onChange={e => setConfirmText(e.target.value)} /></label>
        <div className="arow">
          <button type="button" className="abtn abtn--danger" disabled={confirmText !== "RESET" || !reason.trim() || !st.members.some(m => m.team)}
            onClick={async () => { if (await act("shuffle", "สุ่มทีมใหม่ทั้งหมดแล้ว", { confirm: confirmText, reason })) ok2(); }}>สุ่มใหม่ทั้งหมด</button>
          <button type="button" className="abtn abtn--danger" disabled={confirmText !== "RESET" || !reason.trim() || !st.members.some(m => m.team)}
            onClick={async () => { if (await act("reset", "Reset ทีมแล้ว", { confirm: confirmText, reason })) ok2(); }}>Reset ทีม</button>
        </div>
      </div>
    </section>
  );
}

function Draw({ st, run }: { st: State; run: Run }) {
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const act = (action: string, ok: string, extra?: object) => run("/api/admin/draw", { json: { action, ...extra } }, ok);
  const c = st.check;
  const live = st.phase === "open";
  const waiting = st.members.filter(m => m.drawOpt !== "out" && !m.matched);
  return (
    <section>
      <h2>ระบบจับฉลาก (จับสด)</h2>
      <p>สมาชิกกดจับได้ทันทีที่เข้ามา ระบบสุ่มจากคนที่ยังไม่มีใครจับได้ ไม่มีวันจับได้ตัวเอง และคนสุดท้ายจะไม่ค้าง</p>
      <p className="amuted">สถานะ: <b className={"pill pill--" + (live ? "open" : "closed")}>{live ? "เปิดให้จับอยู่" : "พักการจับฉลาก"}</b></p>
      <div className="tiles">
        <div className="tile"><b>{c.pool}</b><span>ร่วมจับฉลาก</span></div>
        <div className="tile"><b>{c.drawn}</b><span>จับแล้ว</span></div>
        <div className="tile"><b>{c.left}</b><span>ยังไม่จับ</span></div>
      </div>
      <div className="arow">
        {live
          ? <button type="button" className="abtn" onClick={() => confirm("พักการจับฉลาก? คนที่ยังไม่จับจะกดไม่ได้จนกว่าจะเปิดใหม่") && act("close", "พักการจับฉลากแล้ว")}>พักการจับฉลาก</button>
          : <button type="button" className="abtn abtn--pink" onClick={() => act("open", "เปิดให้จับฉลากแล้ว")}>เปิดให้จับฉลาก</button>}
        <a className="abtn abtn--ghost" href="/pr/wish" target="_blank" rel="noreferrer">สลิป “ใครอยากได้อะไร” (PNG ส่งไลน์) ↗</a>
        <a className="abtn abtn--ghost" href="/pr/schedule" target="_blank" rel="noreferrer">รูป PR กำหนดการ + กิจกรรม (PNG) ↗</a>
      </div>
      <h3>ยังไม่จับ</h3>
      <p>{waiting.map(m => m.nickname).join(", ") || "จับครบทุกคนแล้ว"}</p>

      <h3>ตรวจสอบผล (ไม่แสดงชื่อ)</h3>
      <ul className={"check " + (c.ok ? "check--ok" : "check--bad")}>
        <li>{c.ok ? "ถูกต้อง: ไม่มีใครจับได้ตัวเอง ไม่มีผู้รับซ้ำ" : "พบปัญหา! ควร Reset"}</li>
        <li>จับได้ตัวเอง: {c.selfMatches} · ผู้รับซ้ำ: {c.duplicateReceivers}</li>
      </ul>
      <p className="amuted">ระบบนี้ไม่แสดงว่าใครได้ใคร แม้แต่ผู้ดูแล สมาชิกแต่ละคนเห็นได้เฉพาะผลของตัวเอง</p>

      <Withdraw st={st} run={run} />

      <div className="acard danger">
        <h3>Reset ผลจับฉลาก</h3>
        <p>ลบผลที่จับไปแล้วทั้งหมด แล้วพักการจับฉลากไว้ (กดเปิดใหม่เมื่อพร้อม) บันทึกลง Audit Log</p>
        <label className="afield"><span>เหตุผล</span><input value={reason} onChange={e => setReason(e.target.value)} placeholder="เช่น มีสมาชิกขอถอนตัว" /></label>
        <label className="afield"><span>พิมพ์ RESET เพื่อยืนยัน</span><input value={confirmText} onChange={e => setConfirmText(e.target.value)} /></label>
        <button type="button" className="abtn abtn--danger" disabled={confirmText !== "RESET" || !reason.trim() || c.drawn === 0}
          onClick={async () => { if (await act("reset", "Reset แล้ว", { confirm: confirmText, reason })) { setConfirmText(""); setReason(""); } }}>Reset ผลจับฉลาก</button>
      </div>
    </section>
  );
}

// Take one person out of the gift draw after others drew (e.g. พี่ทวน won't join). Shows only whether
// someone had drawn them, never who. Swap someone else into their place, or re-draw for that person.
type DrawStatus = { inDraw: boolean; drew: boolean; taken: boolean };
// Organizers can tidy a member's wish, e.g. "เพื่อ สุข ภาพ" → "เพื่อสุขภาพ" (same 3-word rule).
function WishEdit({ m, path, run }: { m: { wish: string | null }; path: string; run: Run }) {
  const [w, setW] = useState(m.wish ?? "");
  useEffect(() => setW(m.wish ?? ""), [m.wish]);
  return (
    <div className="arow">
      <label className="afield" style={{ flex: 1 }}><span>ของที่อยากได้ (แก้แทนสมาชิกได้ · ไม่เกิน 3 คำ · เว้นว่าง = ล้าง)</span><input value={w} onChange={e => setW(e.target.value)} placeholder="ยังไม่กรอก" /></label>
      <button type="button" className="abtn abtn--sm" disabled={w.trim() === (m.wish ?? "")} onClick={() => run(path, { method: "PATCH", json: { wish: w } }, "บันทึกของที่อยากได้แล้ว")}>บันทึก</button>
    </div>
  );
}

function Withdraw({ st, run }: { st: State; run: Run }) {
  const inDraw = st.members.filter(m => m.participant);
  const [id, setId] = useState(() => inDraw.find(m => m.nickname === "ทวน")?.id ?? "");
  const [info, setInfo] = useState<DrawStatus | null>(null);
  const [mode, setMode] = useState<"swap" | "redraw">("swap");
  const [swap, setSwap] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const outside = st.members.filter(m => !m.participant && m.id !== id);
  const who = st.members.find(m => m.id === id);
  useEffect(() => {
    setInfo(null);
    if (!id) return;
    api<{ status: DrawStatus }>("/api/admin/draw", { json: { action: "status", id } }).then(d => setInfo(d.status)).catch(() => setInfo(null));
  }, [id, st]);
  const go = async () => {
    if (!who) return;
    const sw = mode === "swap" ? st.members.find(m => m.id === swap) : null;
    if (!confirm(sw ? `ถอน ${who.nickname} ออกจากการจับฉลาก แล้วให้ ${sw.nickname} เข้าแทนที่?` : `ถอน ${who.nickname} ออกจากการจับฉลาก แล้วสุ่มผู้รับใหม่ให้คนที่จับได้ ${who.nickname}?`)) return;
    setBusy(true); setMsg("");
    try {
      const r = await api<{ withdrawn: { nickname: string; swapIn: string | null; someoneHadThem: boolean; theyHadDrawn: boolean; changed: number } }>("/api/admin/draw", { json: { action: "withdraw", id, swapIn: sw?.id ?? null, reason } });
      const w = r.withdrawn;
      setMsg(`ถอน ${w.nickname} แล้ว` + (w.swapIn ? ` · ${w.swapIn} เข้าแทนที่` : "")
        + (w.someoneHadThem ? (w.swapIn ? ` · คนที่จับได้ ${w.nickname} จะเห็นชื่อ ${w.swapIn} แทน` : ` · สุ่มผู้รับใหม่ให้คนที่จับได้ ${w.nickname} แล้ว`) : ` · ยังไม่มีใครจับได้ ${w.nickname}`)
        + (w.changed > 1 ? ` (ต้องปรับผลเพิ่มอีก ${w.changed - 1} คนเพื่อไม่ให้ใครได้ตัวเอง)` : "")
        + " · คนที่ผลเปลี่ยนจะเห็นข้อความแจ้งในหน้าจับฉลาก");
      setReason(""); setSwap("");
      await run("/api/admin/state", { method: "GET" });
    } catch (e) { setMsg(e instanceof Error ? e.message : "ไม่สำเร็จ"); }
    finally { setBusy(false); }
  };
  return (
    <div className="acard">
      <h3>ถอนคนออกจากการจับฉลาก / สลับคนแทน</h3>
      <p className="amuted">ใช้ได้แม้มีคนจับไปแล้ว ระบบบอกแค่ว่า “มีคนจับได้คนนี้หรือยัง” ไม่บอกว่าใคร · คนอื่นผลเหมือนเดิม</p>
      <label className="afield"><span>คนที่จะถอน</span>
        <select value={id} onChange={e => setId(e.target.value)}><option value="">— เลือก —</option>{inDraw.map(m => <option key={m.id} value={m.id}>{m.nickname}</option>)}</select>
      </label>
      {who && info ? (
        <ul className="check">
          <li>{info.taken ? <b>มีคนจับได้ {who.nickname} แล้ว (1 คน · ไม่แสดงชื่อ)</b> : <>ยังไม่มีใครจับได้ {who.nickname}</>}</li>
          <li>{info.drew ? `${who.nickname} จับฉลากไปแล้ว` : `${who.nickname} ยังไม่ได้จับฉลาก`}</li>
        </ul>
      ) : null}
      {who ? (
        <>
          <div className="arow wd__mode">
            <label><input type="radio" checked={mode === "swap"} onChange={() => setMode("swap")} /> ให้คนอื่นเข้าแทน</label>
            <label><input type="radio" checked={mode === "redraw"} onChange={() => setMode("redraw")} /> ถอนออกเฉย ๆ (สุ่มผู้รับใหม่ให้คนที่จับได้)</label>
          </div>
          {mode === "swap" ? (
            <label className="afield"><span>คนที่เข้าแทน (คนที่ยังไม่ได้ร่วมจับฉลาก) · {info?.taken ? `คนที่จับได้ ${who.nickname} จะได้ซื้อของขวัญให้คนนี้แทน` : "เข้าร่วมแทนที่"}{info?.drew ? ` และรับผลที่ ${who.nickname} จับไว้ต่อ` : ""}</span>
              <select value={swap} onChange={e => setSwap(e.target.value)}><option value="">— เลือก —</option>{outside.map(m => <option key={m.id} value={m.id}>{m.nickname}</option>)}</select>
            </label>
          ) : null}
          {mode === "swap" && !outside.length ? <p className="amuted">ทุกคนร่วมจับฉลากอยู่แล้ว เพิ่มสมาชิกใหม่ในแท็บสมาชิกก่อน หรือเลือก “ถอนออกเฉย ๆ”</p> : null}
          <label className="afield"><span>เหตุผล (บันทึกลง Audit Log)</span><input value={reason} onChange={e => setReason(e.target.value)} placeholder="เช่น พี่ทวนไม่ร่วมจับฉลาก" /></label>
          <button type="button" className="abtn abtn--pink" disabled={busy || !reason.trim() || (mode === "swap" && !swap)} onClick={() => void go()}>
            {mode === "swap" ? "ถอน + สลับคนแทน" : "ถอนออกจากการจับฉลาก"}
          </button>
        </>
      ) : null}
      {msg ? <p className="note note--warn">{msg}</p> : null}
    </div>
  );
}

function Budget({ st, run }: { st: State; run: Run }) {
  const [f, setF] = useState({ kind: "expense", label: "", amount: "", category: "", note: "", spentOn: "" });
  const rows = st.budget;
  const sum = (k: string) => rows.filter(r => r.kind === k).reduce((a, r) => a + r.amount, 0);
  const income = sum("income"), plan = sum("plan"), spent = sum("expense");
  const plans = rows.filter(r => r.kind === "plan");
  const spentBy = (label: string) => rows.filter(r => r.kind === "expense" && r.category === label).reduce((a, r) => a + r.amount, 0);
  const KIND = { income: "รายรับ", plan: "แผนใช้จ่าย", expense: "ใช้จ่ายจริง" } as const;
  return (
    <section>
      <h2>งบประมาณ (เฉพาะทีมจัดงาน)</h2>
      <div className="tiles">
        <div className="tile"><b>{baht(income)}</b><span>รายรับรวม</span></div>
        <div className="tile"><b>{baht(plan)}</b><span>แผนใช้จ่าย</span></div>
        <div className="tile"><b>{baht(spent)}</b><span>ใช้จริงแล้ว</span></div>
        <div className={"tile" + (income - spent < 0 ? " tile--bad" : "")}><b>{baht(income - spent)}</b><span>คงเหลือ</span></div>
      </div>
      {income !== plan ? <p className="amuted">แผน{plan > income ? "เกิน" : "ต่ำกว่า"}รายรับ {baht(Math.abs(income - plan))}</p> : null}
      <h3>แผน vs ใช้จริง</h3>
      <table className="atable">
        <thead><tr><th>หมวด</th><th>แผน</th><th>ใช้จริง</th><th>เหลือ</th></tr></thead>
        <tbody>{plans.map(p => { const s = spentBy(p.label); return <tr key={p.id}><td>{p.label}</td><td>{baht(p.amount)}</td><td>{baht(s)}</td><td className={p.amount - s < 0 ? "neg" : ""}>{baht(p.amount - s)}</td></tr>; })}</tbody>
      </table>
      <h3>รายการทั้งหมด</h3>
      <table className="atable">
        <thead><tr><th>ประเภท</th><th>รายการ</th><th>จำนวน</th><th>หมวด / หมายเหตุ</th><th /></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id}>
              <td>{KIND[r.kind]}</td><td>{r.label}</td>
              <td><input className="w-num" type="number" defaultValue={r.amount} onBlur={e => Number(e.target.value) !== r.amount && run("/api/admin/budget/" + r.id, { method: "PATCH", json: { ...r, spentOn: r.spent_on, amount: Number(e.target.value) } }, "บันทึกแล้ว")} /></td>
              <td>{[r.category, r.note, r.spent_on].filter(Boolean).join(" · ")}</td>
              <td><button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => confirm("ลบรายการ " + r.label + "?") && run("/api/admin/budget/" + r.id, { method: "DELETE" }, "ลบแล้ว")}>ลบ</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <form className="acard" onSubmit={async e => {
        e.preventDefault();
        if (await run("/api/admin/budget", { json: { ...f, amount: Number(f.amount) } }, "เพิ่มรายการแล้ว")) setF({ ...f, label: "", amount: "", note: "" });
      }}>
        <h3>เพิ่มรายการ</h3>
        <div className="agrid">
          <label className="afield"><span>ประเภท</span><select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="expense">ใช้จ่ายจริง</option><option value="plan">แผนใช้จ่าย</option><option value="income">รายรับ</option></select></label>
          <label className="afield"><span>รายการ</span><input value={f.label} onChange={e => setF({ ...f, label: e.target.value })} /></label>
          <label className="afield"><span>จำนวน (บาท)</span><input type="number" min={0} value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
          {f.kind === "expense" ? (
            <label className="afield"><span>หมวดในแผน</span><select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}><option value="">—</option>{plans.map(p => <option key={p.id} value={p.label}>{p.label}</option>)}</select></label>
          ) : null}
          <label className="afield"><span>วันที่</span><input type="date" value={f.spentOn} onChange={e => setF({ ...f, spentOn: e.target.value })} /></label>
          <label className="afield"><span>หมายเหตุ</span><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
        </div>
        <button className="abtn" disabled={!f.label.trim() || f.amount === ""}>เพิ่ม</button>
      </form>
    </section>
  );
}

function Log({ rows }: { rows: AuditRow[] }) {
  return (
    <section>
      <h2>Audit Log (80 รายการล่าสุด)</h2>
      <table className="atable">
        <thead><tr><th>เวลา</th><th>ผู้ทำ</th><th>การกระทำ</th><th>รายละเอียด</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.id}><td>{when(r.at)}</td><td>{r.actor}</td><td>{r.action}</td><td className="mono">{r.detail ? JSON.stringify(r.detail) : ""}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

// ───────── Wrapped 2026 (slides for /presentation) ─────────
type Field = "kicker" | "title" | "stat" | "statLabel" | "caption" | "image" | "members" | "items" | "items2";
const FIELDS: Record<Template, Field[]> = {
  intro: ["kicker", "title", "caption"],
  topword: ["kicker", "title", "stat", "statLabel", "caption", "image"],
  toplist: ["title", "kicker", "items"],
  award: ["kicker", "members", "image", "stat", "statLabel", "caption"],
  quote: ["title", "members", "kicker", "image", "caption"],
  number: ["kicker", "stat", "statLabel", "caption"],
  photo: ["image", "kicker", "title", "caption"],
  sentence: ["kicker", "title", "stat", "statLabel", "caption"],
  phrases: ["title", "kicker", "items"],
  awards: ["title", "kicker", "items"],
  chat: ["title", "kicker", "members", "items", "caption"],
  song: ["kicker", "title", "image", "stat", "statLabel", "caption"],
  stickers: ["title", "kicker", "items", "caption"],
  bars: ["title", "kicker", "items", "caption"],
  outro: ["kicker", "title", "caption"],
  cover: ["kicker", "title", "members", "statLabel", "caption"],
  notice: ["kicker", "title", "statLabel", "members", "items", "caption"],
  section: ["kicker", "title", "caption", "items"],
  team: ["kicker", "title", "members", "items", "items2", "caption"],
};
function fieldLabel(t: Template, f: Field): string {
  const L: Partial<Record<Template, Partial<Record<Field, string>>>> = {
    topword: { kicker: "หัวข้อ (เช่น Top Word)", title: "คำติดปาก (โชว์ตัวใหญ่)", statLabel: "ข้อความต่อท้ายตัวเลข (เช่น ครั้งในปีนี้)" },
    toplist: { title: "หัวข้อลิสต์ (เช่น My Top Songs)", kicker: "บรรทัดรองใต้หัวข้อ", items: "รายการ (สูงสุด 5) · ใส่เสียงให้แถวไหนก็ได้ แล้วบนจอจะเปิดทีละแถวทุกครั้งที่กด → จากอันดับสุดท้ายไปอันดับ 1 พร้อมเล่นเสียง" },
    stickers: { title: "หัวข้อ (เช่น สติกเกอร์ไลน์ที่ทำงานหนักที่สุด)", kicker: "บรรทัดรองใต้หัวข้อ", items: "ภาพ (สูงสุด 4) · อัปโหลด GIF ได้ (ไม่เกิน 4 MB) ภาพจะขยับบนจอ", caption: "คำบรรยายปิดท้าย" },
    bars: { title: "หัวข้อ", kicker: "บรรทัดรองใต้หัวข้อ", items: "แถว (สูงสุด 10) · บรรทัดรองขึ้นต้นด้วยตัวเลขที่ใช้วัดความยาวแท่ง เช่น 52.3 ชม. · 38 นัด", caption: "สรุปใต้กราฟ" },
    award: { kicker: "ชื่อรางวัล (เช่น ส่งนัดประชุมมากที่สุด)", image: "รูป (ไม่ใส่ก็ได้ จะใช้รูปตัวละครของคนที่เลือก)", members: "ผู้ชนะ (เลือกได้หลายคน)" },
    quote: { title: "คำพูดโก๊ะ (พิมพ์ทีละตัวบนจอ)", members: "คนพูด", kicker: "หัวข้อเล็ก (ไม่ใส่ = คำพูดแห่งปี)", image: "รูป (ไม่ใส่ก็ได้ จะใช้รูปตัวละครของคนพูด)" },
    number: { kicker: "ข้อความบนตัวเลข (เช่น ทั้งปีพวกเราประชุมกันไป)", statLabel: "หน่วย (เช่น ชั่วโมง)" },
    photo: { image: "ภาพแห่งปี", title: "หัวเรื่องภาพ" },
    sentence: { kicker: "บรรทัดแรก (เช่น ปีนี้คุณ)", title: "บรรทัดต่อไป (เช่น ดื่มกาแฟไปทั้งหมด) · Enter เพื่อขึ้นบรรทัดใหม่", statLabel: "หน่วย (เช่น แก้ว)", caption: "มุกปิดท้าย" },
    phrases: { title: "หัวข้อ (เช่น Top 5 คำฮิตแห่งปี)", kicker: "บรรทัดรองใต้หัวข้อ", items: "5 วลี (บรรทัดรองใส่หรือไม่ใส่ก็ได้)" },
    awards: { title: "หัวข้อ (เช่น Corporate Awards)", kicker: "บรรทัดรองใต้หัวข้อ", items: "รางวัล (ชื่อรางวัล : ได้แก่ / คำอธิบาย) สูงสุด 5" },
    chat: { title: "ชื่อห้องแชท (แถบบนสุด เช่น ทริปเชียงใหม่)", kicker: "หัวข้อเล็กเหนือห้องแชท", members: "คนที่อยู่ฝั่งขวา (บับเบิลสีเขียว) เลือก 1 คน", items: "ข้อความ (สูงสุด 8) · บรรทัดรองใส่ “ชื่อเล่น · เวลา” เช่น เติ้ล · 09:12", caption: "คำบรรยายหลังข้อความครบ" },
    cover: { kicker: "บรรทัดบน (ชื่อการประชุม · วันที่)", title: "ชื่อเรื่องบนปก · Enter ขึ้นบรรทัดใหม่ (บรรทัดสุดท้ายเป็นสีเด่น)", members: "ประธานการประชุม (เลือก 1 คน)", statLabel: "ตำแหน่งเหนือชื่อ (เช่น ประธานการประชุม)", caption: "สถานที่ / เวลา" },
    section: { kicker: "เลขวาระ (เช่น วาระที่ 3.1)", title: "ชื่อวาระ (ตัวใหญ่)", caption: "บรรทัดรอง", items: "ลิงก์หน้าเว็บ (สูงสุด 3) · ช่องแรกชื่อปุ่ม ช่องสองลิงก์ เช่น /luckydraw, /chudthai/screen, /game/screen, /qr/vote, /presentation · ในไฟล์ PowerPoint กดลิงก์ได้" },
    notice: { kicker: "วาระ (เช่น วาระที่ 1)", title: "หัวข้อวาระ", statLabel: "บรรทัดใต้หัวข้อ (เช่น โดย ผจ. บขย.)", members: "รูปผู้แจ้ง (เลือก 1 คน หรือไม่เลือก)", items: "เรื่องแจ้งเพื่อทราบ (สูงสุด 6) · บรรทัดรองใส่รายละเอียด", caption: "หมายเหตุท้ายสไลด์" },
    team: { kicker: "วาระ (เช่น วาระที่ 2.1 · Progress และแผนปีหน้า)", title: "ชื่อทีม", members: "สมาชิกทีม", items: "Progress 2026 (สูงสุด 6) · บรรทัดรองใส่ตัวเลข/รายละเอียด", items2: "แผนปี 2027 (สูงสุด 6)", caption: "หมายเหตุท้ายสไลด์" },
    song: { kicker: "หัวข้อเล็ก (เช่น #1 เพลงที่ฟังมากที่สุด)", title: "ชื่อเพลง (ขึ้นบนปกด้วยถ้าไม่ใส่รูป)", image: "รูปปก (ไม่ใส่ก็ได้ จะทำปกสีให้)", stat: "เปิดฟังไปกี่…", statLabel: "หน่วย (เช่น วันในปี 2026)" },
  };
  const D: Record<Field, string> = {
    kicker: "หัวข้อเล็ก", title: "ข้อความหลัก (ตัวใหญ่)", stat: "ตัวเลข (นับขึ้นอัตโนมัติ เช่น 1,420)", statLabel: "หน่วย / ข้อความต่อท้ายตัวเลข",
    caption: "คำบรรยายขำๆ", image: "รูป", members: "เลือกคน", items: "รายการ (สูงสุด 5)", items2: "รายการชุดที่ 2",
  };
  return L[t]?.[f] ?? D[f];
}

// The same editor serves two decks: Wrapped 2026 (/presentation) and ประชุมฝ่าย (/meeting).
const DECKS = {
  wrapped: { get: "/api/wrapped", put: "/api/admin/wrapped", view: "/presentation", name: "Wrapped", title: "บขย. Wrapped 2026", file: "wrapped-2026", add: "award" as Template },
  meeting: { get: "/api/meeting", put: "/api/admin/meeting", view: "/meeting", name: "สไลด์ประชุม", title: "ประชุมฝ่าย บขย. · Wrap up 2026", file: "meeting-2026", add: "team" as Template },
};
function WrappedEditor({ st, say, kind = "wrapped" }: { st: State; say: (t: string, bad?: boolean) => void; kind?: keyof typeof DECKS }) {
  const deck = DECKS[kind];
  const [pptBusy, setPptBusy] = useState(false);
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState<Template>(deck.add);
  const [sounds, setSounds] = useState<Sounds>(NO_SOUNDS);
  const [upBusy, setUpBusy] = useState<"ring" | "ping" | "bgm" | null>(null);
  const [upPct, setUpPct] = useState(0);
  useEffect(() => {
    api<{ slides: Slide[]; open: boolean; sounds: Sounds }>(deck.get).then(d => { setSlides(d.slides); setOpen(d.open); setSounds(d.sounds ?? NO_SOUNDS); }).catch(e => say(e.message, true));
  }, [say, deck.get]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  if (!slides) return <div className="acard">กำลังโหลด…</div>;

  const change = (next: Slide[]) => { setSlides(next); setDirty(true); };
  const setSnd = (p: Partial<Sounds>) => { setSounds(x => ({ ...x, ...p })); setDirty(true); };

  // Import slides from a .json file: { slides: [{ template, theme, kicker, title, stat, statLabel, caption, people: ["ชื่อเล่น"], items: [{ title, sub }] }] }
  const importFile = async (f: File) => {
    try {
      const d = JSON.parse(await f.text());
      const arr: Record<string, unknown>[] = Array.isArray(d) ? d : Array.isArray(d?.slides) ? d.slides : [];
      if (!arr.length) throw new Error("ไม่พบสไลด์ในไฟล์");
      const byNick = new Map(st.members.map(m => [m.nickname, m.id]));
      const missing = new Set<string>();
      const stamp = Date.now().toString(36);
      const made = arr.map((r, k) => {
        const t = isTemplate(r.template) ? r.template : "sentence";
        const people = (Array.isArray(r.people) ? r.people : []) as string[];
        const memberIds = [...(Array.isArray(r.memberIds) ? r.memberIds as string[] : []), ...people.map(n => { const id = byNick.get(n); if (!id) missing.add(n); return id; })].filter((x): x is string => !!x);
        const txt = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? v.toLocaleString("en-US") : "");
        return {
          ...blankSlide(t, "i" + stamp + k, Number(r.theme) || 0),
          hidden: r.hidden === true,
          kicker: txt(r.kicker), title: txt(r.title), stat: txt(r.stat), statLabel: txt(r.statLabel), caption: txt(r.caption),
          memberIds,
          items: (Array.isArray(r.items) ? r.items : []).slice(0, maxItems(t)).map((it: { title?: unknown; sub?: unknown }) => ({ title: txt(it?.title), sub: txt(it?.sub), image: null })),
          ...(t === "team" ? { items2: (Array.isArray(r.items2) ? r.items2 : []).slice(0, maxItems(t)).map((it: { title?: unknown; sub?: unknown }) => ({ title: txt(it?.title), sub: txt(it?.sub), image: null })) } : {}),
        } as Slide;
      });
      if (slides.length + made.length > MAX_SLIDES) throw new Error(`รวมแล้วเกิน ${MAX_SLIDES} สไลด์ ลบสไลด์ที่ไม่ใช้ก่อน`);
      change([...slides, ...made]);
      say(`นำเข้า ${made.length} สไลด์แล้ว กด “บันทึกสไลด์” เพื่อเก็บ` + (missing.size ? ` · ไม่พบชื่อ: ${[...missing].join(", ")}` : ""), missing.size > 0);
    } catch (e) { say(e instanceof Error ? "นำเข้าไม่ได้: " + e.message : "นำเข้าไม่ได้", true); }
  };
  const exportFile = () => {
    const nick = new Map(st.members.map(m => [m.id, m.nickname]));
    const out = { slides: slides.map(({ id: _id, memberIds, ...rest }) => ({ ...rest, people: memberIds.map(i => nick.get(i)).filter(Boolean) })) };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
    a.download = deck.file + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const uploadSound = async (k: "ring" | "ping" | "bgm", f: File) => {
    setUpBusy(k); setUpPct(0);
    try { setSnd({ [k]: await upload(f, setUpPct) }); say("อัปโหลดเสียงแล้ว กด “บันทึกสไลด์” เพื่อเก็บ"); }
    catch (e) { say(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ", true); }
    finally { setUpBusy(null); }
  };
  const exportPptx = async () => {
    if (dirty && !confirm("ยังไม่ได้บันทึก ส่งออกฉบับที่แก้อยู่บนหน้านี้เลยไหม?")) return;
    setPptBusy(true);
    try {
      const { exportPptx: run } = await import("./pptx");
      await run(slides.filter(s => !s.hidden), st.members, deck.title, deck.file);
      say("ดาวน์โหลด PowerPoint แล้ว");
    } catch (e) { say(e instanceof Error ? "ส่งออก PowerPoint ไม่ได้: " + e.message : "ส่งออก PowerPoint ไม่ได้", true); }
    finally { setPptBusy(false); }
  };
  const upd = (k: number, p: Partial<Slide>) => change(slides.map((s, j) => (j === k ? { ...s, ...p } : s)));
  const move = (k: number, d: number) => { const a = [...slides]; const [x] = a.splice(k, 1); a.splice(k + d, 0, x); change(a); };
  const save = async (o = open) => {
    setBusy(true);
    try { const d = await api<{ slides: Slide[]; open: boolean; sounds: Sounds }>(deck.put, { method: "PUT", json: { slides, open: o, sounds } }); setSlides(d.slides); setOpen(d.open); setSounds(d.sounds); setDirty(false); say("บันทึก" + deck.name + "แล้ว"); return true; }
    catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", true); return false; }
    finally { setBusy(false); }
  };
  const visibleNo = (k: number) => slides.slice(0, k + 1).filter(s => !s.hidden).length;

  return (
    <>
      <section className="acard">
        <h2>{deck.title}</h2>
        {kind === "meeting"
          ? <p className="muted">สไลด์ประชุมฝ่ายสไตล์ Wrap up เปิดบนจอที่ <b>/meeting</b> (กด → หรือ Space เพื่อไปต่อ, F เต็มจอ) เรียงตามวาระ:
            หน้าปก (ประธาน พี่เก๋) → ประธานแจ้งเพื่อทราบ → Progress และแผนปีหน้าของแต่ละทีม → ปิดท้าย
            เติมหัวข้อของแต่ละทีมในช่อง Progress / แผนปีหน้า (ช่องที่ว่างจะขึ้นว่า “ทีมนำเสนอในที่ประชุม”) · กด “ดาวน์โหลด PowerPoint” เพื่อได้ไฟล์ .pptx ที่แก้ต่อได้</p>
          : <p className="muted">สไลด์สรุปปีสไตล์ Wrapped สำหรับเปิดบนจอในวันงาน ที่ <b>/presentation</b> (กด → หรือ Space เพื่อไปต่อ, F เต็มจอ, P เล่นอัตโนมัติ)
            ตัวเลข “???” คือที่ยังต้องเติม ใช้ Prompt Copilot ด้านล่างช่วยหาข้อมูล</p>}
        <div className="arow">
          <button type="button" className="abtn" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "กำลังบันทึก…" : dirty ? "บันทึกสไลด์" : "บันทึกแล้ว"}</button>
          <a className="abtn abtn--pink" href={deck.view} target="_blank" rel="noreferrer" onClick={e => { if (dirty && !confirm("ยังไม่ได้บันทึก เปิดดูฉบับที่บันทึกล่าสุดไหม?")) e.preventDefault(); }}>เปิด Presentation ↗</a>
          <button type="button" className="abtn abtn--ghost" disabled={pptBusy} onClick={() => void exportPptx()}>{pptBusy ? "กำลังทำไฟล์…" : "ดาวน์โหลด PowerPoint (.pptx)"}</button>
          <label className="acheck"><input type="checkbox" checked={open} disabled={busy} onChange={async e => { const v = e.target.checked; setOpen(v); if (!(await save(v))) setOpen(!v); }} /> เปิดให้สมาชิกที่เข้าระบบแล้วดูย้อนหลังได้ (ปิดไว้ก่อนวันงาน)</label>
        </div>
      </section>

      <section className="acard">
        <h3>เสียงประกอบ (สไตล์ MS Teams)</h3>
        <p className="muted">ทุกสไลด์มีเสียงแจ้งเตือนแชท สไลด์ “เพลงที่ฟังมากที่สุด” มีเสียงเรียกเข้าแบบ Teams และลิสต์มีเสียงป๊อปทีละบรรทัด
          สไลด์แชท LINE มีเสียงป๊อปทุกครั้งที่ข้อความเด้ง · ระบบมีไฟล์เสียงของงานติดมาแล้ว (แต่งขึ้นใหม่ ไม่ใช่ไฟล์ของ Microsoft หรือ LINE)
          · มีเพลงประกอบแนวปาร์ตี้ (แต่งขึ้นใหม่ วนได้ไม่สะดุด) เปิดคลอตลอดโชว์ และเบาลงเองตอนเสียงเรียกเข้า
          ถ้ามีไฟล์เสียงที่ชอบกว่า อัปโหลดแทนได้ (MP3/M4A/WAV ไม่เกิน 30 MB · เพลงพื้นหลังใส่ได้ทั้งเพลง วนเล่นทั้งเพลง และเบาลงเองแบบดีเจทุกครั้งที่มีเสียงอื่นดัง)
          · บนจอกด M เพื่อเปิด/ปิดเสียง · เบราว์เซอร์จะเริ่มมีเสียงหลังกดปุ่มหรือคีย์ครั้งแรก</p>
        <label className="acheck"><input type="checkbox" checked={sounds.on} onChange={e => setSnd({ on: e.target.checked })} /> เปิดเสียงเป็นค่าเริ่มต้น</label>
        <label className="acheck"><input type="checkbox" checked={sounds.music} onChange={e => setSnd({ music: e.target.checked })} /> เปิดเพลงประกอบตลอดการนำเสนอ (บนจอกด B เพื่อเปิด/ปิดเพลง)</label>
        <div className="arow">
          <b style={{ minWidth: 150 }}>ความดังเพลง</b>
          <input type="range" min={0} max={100} step={5} value={sounds.vol} onChange={e => setSnd({ vol: Number(e.target.value) })} aria-label="ความดังเพลงประกอบ" style={{ flex: "1 1 160px", maxWidth: 260 }} />
          <span className="muted">{sounds.vol}%</span>
        </div>
        {(["bgm", "ring", "ping"] as const).map(k => (
          <div key={k} className="arow">
            <b style={{ minWidth: 150 }}>{k === "bgm" ? "เพลงประกอบ (วนตลอด)" : k === "ring" ? "เสียงเรียกเข้า" : "เสียงแจ้งเตือนแชท"}</b>
            <span className="muted">{sounds[k] ? "ใช้ไฟล์ที่อัปโหลด" : "ใช้ไฟล์เสียงของงาน (" + DEFAULT_SOUND_FILES[k].split("/").pop() + ")"}</span>
            <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => {
              if (k === "bgm") {
                void startMusic(sounds.bgm ?? DEFAULT_SOUND_FILES.bgm, sounds.vol, sounds.bgm ? undefined : DEFAULT_BGM_LOOP_SEC)
                  .then(m => setTimeout(() => m?.stop(), 10000)).catch(() => say("เล่นไฟล์เพลงนี้ไม่ได้", true));
                return;
              }
              const stop = playFile(sounds[k] ?? DEFAULT_SOUND_FILES[k], false, k === "ring" ? () => testRing(2) : testPing);
              setTimeout(stop, 6000);
            }}>{k === "bgm" ? "▶ ทดลองฟัง 10 วิ" : "▶ ทดลองฟัง"}</button>
            <label className="abtn abtn--ghost abtn--sm">
              {upBusy === k ? `กำลังอัปโหลด…${upPct ? ` ${upPct}%` : ""}` : "อัปโหลดไฟล์เสียง"}
              <input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/ogg,audio/webm,.m4a,.mp3" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadSound(k, f); }} />
            </label>
            {sounds[k] ? <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => setSnd({ [k]: null })}>กลับไปใช้ไฟล์เสียงของงาน</button> : null}
          </div>
        ))}
      </section>

      <section className="acard">
        <h3>นำเข้า / สำรองสไลด์</h3>
        <p className="muted">นำเข้าไฟล์ .json เพื่อเพิ่มสไลด์ทีเดียวหลายอัน (เช่น ไฟล์สรุปจากแชท LINE) ชื่อคนในไฟล์ใช้ชื่อเล่นตามหน้าสมาชิก · ส่งออกเพื่อเก็บสำรองได้</p>
        <div className="arow">
          <label className="abtn abtn--ghost">นำเข้าไฟล์สไลด์ (.json)
            <input type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importFile(f); }} />
          </label>
          <button type="button" className="abtn abtn--ghost" onClick={exportFile}>ส่งออกสไลด์ (.json)</button>
        </div>
      </section>

      {slides.map((s, k) => (
        <section key={s.id} className={"acard wslide" + (s.hidden ? " is-hidden" : "")}>
          <div className="wslide__head">
            <b>#{k + 1}</b>
            <select value={s.template} onChange={e => upd(k, { template: e.target.value as Template })} aria-label="แบบสไลด์">
              {(Object.keys(TEMPLATES) as Template[]).map(t => <option key={t} value={t}>{TEMPLATES[t].label}</option>)}
            </select>
            <select value={s.theme} onChange={e => upd(k, { theme: Number(e.target.value) })} aria-label="โทนสี">
              {THEMES.map((t, j) => <option key={j} value={j}>สี: {t.name}</option>)}
            </select>
            <span className="wslide__sw" style={{ background: `linear-gradient(90deg, ${THEMES[s.theme].a}, ${THEMES[s.theme].b}, ${THEMES[s.theme].c})` }} aria-hidden />
            <span className="wslide__sp" />
            <button type="button" className="abtn abtn--ghost abtn--sm" disabled={k === 0} onClick={() => move(k, -1)} aria-label="เลื่อนขึ้น">↑</button>
            <button type="button" className="abtn abtn--ghost abtn--sm" disabled={k === slides.length - 1} onClick={() => move(k, 1)} aria-label="เลื่อนลง">↓</button>
            <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => upd(k, { hidden: !s.hidden })}>{s.hidden ? "แสดง" : "ซ่อน"}</button>
            {!s.hidden && !dirty ? <a className="abtn abtn--ghost abtn--sm" href={deck.view + "#" + visibleNo(k)} target="_blank" rel="noreferrer">ดู ↗</a> : null}
            <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => confirm("ลบสไลด์นี้?") && change(slides.filter((_, j) => j !== k))}>ลบ</button>
          </div>
          <p className="muted wslide__hint">{TEMPLATES[s.template].hint}{s.hidden ? " · ซ่อนอยู่ ไม่ขึ้นจอ" : ""}</p>
          <div className="wslide__grid">
            {FIELDS[s.template].map(f => {
              const label = fieldLabel(s.template, f);
              if (f === "image") return <ImagePick key={f} label={label} value={s.image} st={st} say={say} onPick={url => upd(k, { image: url })} />;
              if (f === "members") return (
                <div key={f} className="afield wslide__wide"><span>{label}</span>
                  <div className="wchips">
                    {st.members.map(m => {
                      const on = s.memberIds.includes(m.id);
                      return <button key={m.id} type="button" className={"wchip" + (on ? " is-on" : "")} aria-pressed={on}
                        onClick={() => upd(k, { memberIds: on ? s.memberIds.filter(x => x !== m.id) : [...s.memberIds, m.id] })}>{m.nickname}</button>;
                    })}
                  </div>
                </div>
              );
              if (f === "items" || f === "items2") return (
                <div key={f} className="afield wslide__wide"><span>{label}</span>
                  {Array.from({ length: maxItems(s.template) }, (_, j) => j).map(j => {
                    const list = (f === "items2" ? s.items2 : s.items) ?? [];
                    const it = list[j] ?? { title: "", sub: "", image: null };
                    const setIt = (p: Partial<typeof it>) => { const items = [...list]; while (items.length <= j) items.push({ title: "", sub: "", image: null }); items[j] = { ...it, ...p }; upd(k, { [f]: items }); };
                    return (
                      <div key={j} className="witem">
                        <b>{j + 1}</b>
                        <input placeholder={s.template === "awards" ? "ชื่อรางวัล" : s.template === "phrases" ? "วลี" : s.template === "chat" ? "ข้อความ" : s.template === "notice" ? "เรื่องที่แจ้ง" : s.template === "section" ? "ชื่อปุ่ม เช่น เปิด Lucky Draw" : s.template === "team" ? (f === "items2" ? "แผนงาน" : "ผลงาน") : "ชื่อรายการ"} value={it.title} maxLength={80} onChange={e => setIt({ title: e.target.value })} />
                        <input placeholder={s.template === "awards" ? "ได้แก่ / คำอธิบาย" : s.template === "chat" ? "ชื่อเล่น · 09:12" : s.template === "team" || s.template === "notice" ? "รายละเอียด / ตัวเลข" : s.template === "section" ? "ลิงก์ เช่น /luckydraw" : "บรรทัดรอง"} value={it.sub} maxLength={s.template === "team" || s.template === "notice" || s.template === "section" ? 160 : 80} onChange={e => setIt({ sub: e.target.value })} />
                        {s.template === "toplist" || s.template === "stickers" ? <ImagePick label="" value={it.image} st={st} say={say} onPick={url => setIt({ image: url })} /> : null}
                        {s.template === "toplist" ? <AudioPick value={it.audio ?? null} st={st} say={say} onPick={url => setIt({ audio: url })} /> : null}
                      </div>
                    );
                  })}
                </div>
              );
              const long = f === "title" || f === "caption";
              const max = { kicker: 80, title: 160, stat: 24, statLabel: 60, caption: 240 }[f];
              return (
                <label key={f} className={"afield" + (long ? " wslide__wide" : "")}><span>{label}</span>
                  {long
                    ? <textarea rows={2} maxLength={max} value={s[f]} onChange={e => upd(k, { [f]: e.target.value })} />
                    : <input maxLength={max} value={s[f]} onChange={e => upd(k, { [f]: e.target.value })} />}
                </label>
              );
            })}
          </div>
        </section>
      ))}

      <section className="acard">
        <div className="arow">
          <select value={add} onChange={e => setAdd(e.target.value as Template)} aria-label="แบบสไลด์ใหม่">
            {(Object.keys(TEMPLATES) as Template[]).map(t => <option key={t} value={t}>{TEMPLATES[t].label}</option>)}
          </select>
          <button type="button" className="abtn" disabled={slides.length >= MAX_SLIDES}
            onClick={() => change([...slides, blankSlide(add, "s" + Date.now().toString(36), slides.length % THEMES.length)])}>+ เพิ่มสไลด์</button>
          <button type="button" className="abtn abtn--ghost" disabled={slides.length + corporatePack().length > MAX_SLIDES}
            onClick={() => change([...slides, ...corporatePack("p" + Date.now().toString(36))])}>+ เพิ่มชุด Corporate Wrapped ภาษาไทย (13 สไลด์)</button>
          {(() => {
            const idOf = (n: string) => st.members.find(m => m.nickname === n)?.id;
            const add = withLinePack(slides, idOf).length - slides.length;
            return (
              <button type="button" className="abtn abtn--ghost" disabled={add === 0} title={add === 0 ? "มีสไลด์จาก LINE ครบแล้ว" : undefined}
                onClick={() => change(withLinePack(slides, idOf).slice(0, MAX_SLIDES))}>+ เพิ่มชุดจากแชท LINE{add ? ` (${add} สไลด์ที่ยังไม่มี)` : " (ครบแล้ว)"}</button>
            );
          })()}
          <button type="button" className="abtn" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "กำลังบันทึก…" : "บันทึกสไลด์"}</button>
        </div>
      </section>

      <section className="acard">
        <h2>Prompt สำหรับ Copilot องค์กร (หาข้อมูล บขย.)</h2>
        <p className="muted">คัดลอกไปวางใน Microsoft 365 Copilot (แท็บ Work) Copilot เห็นเฉพาะข้อมูลที่คนสั่งเปิดดูได้อยู่แล้ว
          จึงควรให้คนใน บขย. ที่อยู่ในแชทกลุ่มและนัดประชุมของฝ่ายเป็นคนรัน ตรวจตัวเลขก่อนขึ้นจอ และขออนุญาตเจ้าของคำพูดก่อนเอาคำพูดโก๊ะขึ้นจอ</p>
        {COPILOT_PROMPTS.map(p => (
          <details key={p.id} className="wprompt">
            <summary><b>{p.title}</b> <small>→ ใช้กับสไลด์: {p.template}</small></summary>
            <pre>{p.prompt}</pre>
            <button type="button" className="abtn abtn--sm" onClick={async () => {
              try { await navigator.clipboard.writeText(p.prompt); say("คัดลอก Prompt แล้ว"); } catch { say("คัดลอกไม่ได้ ลองเลือกข้อความแล้วกด Ctrl+C", true); }
            }}>คัดลอก Prompt</button>
          </details>
        ))}
      </section>
    </>
  );
}

// ───────── ประมวลภาพ (/photo): montage video + gallery ─────────
type PhotosData = { title: string; note: string; montages: { url: string; title: string; size: number }[]; items: { url: string; kind: "image" | "video"; caption: string }[] };
function PhotosEditor({ say }: { say: (t: string, bad?: boolean) => void }) {
  const [p, setP] = useState<PhotosData | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  useEffect(() => { api<PhotosData>("/api/photos").then(setP).catch(e => say(e.message, true)); }, [say]);
  if (!p) return <div className="acard">กำลังโหลด…</div>;
  const edit = (next: PhotosData) => { setP(next); setDirty(true); };
  const store = async (next: PhotosData, ok = "บันทึกแล้ว") => {
    try { const d = await api<PhotosData>("/api/admin/photos", { method: "PUT", json: next }); setP(d); setDirty(false); say(ok); }
    catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", true); }
  };
  const addMontage = async (f: File) => {
    setBusy("กำลังอัปโหลดวิดีโอ 0%");
    try {
      const url = await upload(f, pct => setBusy(`กำลังอัปโหลดวิดีโอ ${pct}%`));
      await store({ ...p, montages: [...p.montages, { url, title: "ประมวลภาพ", size: f.size }] }, "อัปโหลดวิดีโอแล้ว");
    } catch (e) { say(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ", true); }
    finally { setBusy(""); }
  };
  const addItems = async (files: File[]) => {
    const added: PhotosData["items"] = [];
    try {
      for (let k = 0; k < files.length; k++) {
        const f = files[k]; const video = typeOf(f).startsWith("video/");
        setBusy(`กำลังอัปโหลด ${k + 1}/${files.length}`);
        added.push({ url: await upload(f, pct => setBusy(`กำลังอัปโหลด ${k + 1}/${files.length} · ${pct}%`), 2560), kind: video ? "video" : "image", caption: "" });
      }
    } catch (e) { say(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ", true); }
    finally {
      setBusy("");
      if (added.length) await store({ ...p, items: [...p.items, ...added] }, `เพิ่ม ${added.length} ไฟล์แล้ว`);
    }
  };
  const move = <T,>(a: T[], k: number, d: number) => { const b = [...a]; const j = k + d; if (j < 0 || j >= b.length) return b; [b[k], b[j]] = [b[j], b[k]]; return b; };
  return (
    <section className="acard">
      <h2>ประมวลภาพ (หน้า /photo)</h2>
      <p className="muted">สมาชิกเปิด <a href="/photo" target="_blank" rel="noreferrer">/photo</a> ดูวิดีโอและดาวน์โหลดได้ (ต้องเปิดลิงก์ส่วนตัวก่อน คนนอกเข้าไม่ได้) · วิดีโอไม่เกิน 300 MB, MP4 เล่นได้ทุกเครื่อง</p>
      <div className="arow">
        <label className="afield" style={{ flex: 1 }}><span>หัวข้อ</span><input value={p.title} maxLength={120} onChange={e => edit({ ...p, title: e.target.value })} /></label>
        <label className="afield" style={{ flex: 2 }}><span>คำอธิบาย</span><input value={p.note} maxLength={300} onChange={e => edit({ ...p, note: e.target.value })} /></label>
      </div>
      {busy ? <p className="muted"><b>{busy}</b> · อย่าเพิ่งปิดหน้านี้</p> : null}

      <h3>วิดีโอประมวลภาพ</h3>
      {p.montages.map((m, k) => (
        <div key={m.url} className="arow" style={{ alignItems: "center" }}>
          <video src={m.url} controls preload="metadata" style={{ width: 260, borderRadius: 8, background: "#000" }} />
          <label className="afield" style={{ flex: 1 }}><span>ชื่อวิดีโอ</span><input value={m.title} maxLength={120} onChange={e => edit({ ...p, montages: p.montages.map((x, j) => (j === k ? { ...x, title: e.target.value } : x)) })} /></label>
          <span className="muted">{(m.size / 1048576).toFixed(1)} MB</span>
          <button type="button" className="abtn abtn--ghost" onClick={() => edit({ ...p, montages: move(p.montages, k, -1) })} disabled={!k}>↑</button>
          <button type="button" className="abtn abtn--ghost" onClick={() => confirm("เอาวิดีโอนี้ออกจากหน้า /photo?") && edit({ ...p, montages: p.montages.filter((_, j) => j !== k) })}>ลบ</button>
        </div>
      ))}
      <label className="abtn" style={{ display: "inline-flex" }}>
        + อัปโหลดวิดีโอ (MP4)
        <input type="file" accept="video/mp4,video/quicktime,.mp4,.mov" hidden disabled={!!busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void addMontage(f); }} />
      </label>

      <h3>รูปและคลิป ({p.items.length})</h3>
      <label className="abtn" style={{ display: "inline-flex" }}>
        + เพิ่มรูป / คลิป (เลือกหลายไฟล์ได้)
        <input type="file" accept="image/*,video/mp4,video/quicktime,.mp4,.mov" multiple hidden disabled={!!busy} onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) void addItems(fs); }} />
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10, marginTop: 12 }}>
        {p.items.map((x, k) => (
          <div key={x.url} style={{ display: "grid", gap: 4 }}>
            {x.kind === "image"
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={x.url} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8 }} />
              : <video src={x.url + "#t=0.5"} muted preload="metadata" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8, background: "#000" }} />}
            <input placeholder="คำบรรยาย (ไม่ใส่ก็ได้)" value={x.caption} maxLength={160} onChange={e => edit({ ...p, items: p.items.map((y, j) => (j === k ? { ...y, caption: e.target.value } : y)) })} />
            <div className="arow" style={{ gap: 4 }}>
              <button type="button" className="abtn abtn--ghost" disabled={!k} onClick={() => edit({ ...p, items: move(p.items, k, -1) })}>←</button>
              <button type="button" className="abtn abtn--ghost" disabled={k === p.items.length - 1} onClick={() => edit({ ...p, items: move(p.items, k, 1) })}>→</button>
              <button type="button" className="abtn abtn--ghost" onClick={() => edit({ ...p, items: p.items.filter((_, j) => j !== k) })}>ลบ</button>
            </div>
          </div>
        ))}
      </div>
      <div className="arow" style={{ position: "sticky", bottom: 0, background: "inherit", paddingTop: 10 }}>
        <button type="button" className="abtn" disabled={!dirty || !!busy} onClick={() => void store(p)}>{dirty ? "บันทึก" : "บันทึกแล้ว"}</button>
      </div>
    </section>
  );
}

// ───────── สคริปพิธีกร (male + female hosts) ─────────
function McScript({ say }: { say: (t: string, bad?: boolean) => void }) {
  const [v, setV] = useState<{ text: string; default: string } | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ text: string; default: string }>("/api/admin/mcscript").then(d => { setV(d); setText(d.text); }).catch(e => say(e.message, true)); }, [say]);
  if (!v) return <div className="acard">กำลังโหลด…</div>;
  const dirty = text !== v.text;
  const save = async (t = text) => {
    setBusy(true);
    try { const d = await api<{ text: string; default: string }>("/api/admin/mcscript", { method: "PUT", json: { text: t } }); setV(d); setText(d.text); say("บันทึกสคริปแล้ว"); }
    catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", true); }
    finally { setBusy(false); }
  };
  const print = () => {
    const w = window.open("", "_blank"); if (!w) return;
    const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    w.document.write(`<!doctype html><meta charset="utf-8"><title>สคริปพิธีกร</title><style>body{font:16px/1.7 "Sarabun","Leelawadee UI",sans-serif;margin:24px;white-space:pre-wrap}b{color:#7c3aed}</style>` +
      esc(text).replace(/^(ช\+ญ:|ช:|ญ:)/gm, "<b>$1</b>"));
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  };
  return (
    <section className="acard">
      <h2>สคริปพิธีกร (ชาย + หญิง)</h2>
      <p className="muted">เรียงตามสไลด์ประชุมฝ่าย: เปิดงาน → วาระ 1 → วาระ 2 Wrap up → วาระ 3 Special Activities → ปิดงาน · <b>ช</b> = พิธีกรชาย, <b>ญ</b> = พิธีกรหญิง, [ ] = สิ่งที่ต้องทำ
        · แก้ได้ตามใจแล้วกดบันทึก · สคริปไม่มีชื่อแพะหรือภารกิจลับ (ดูจากจอในวันงาน)</p>
      <div className="arow">
        <button type="button" className="abtn" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "กำลังบันทึก…" : dirty ? "บันทึกสคริป" : "บันทึกแล้ว"}</button>
        <button type="button" className="abtn abtn--ghost" onClick={print}>พิมพ์ / บันทึกเป็น PDF</button>
        <button type="button" className="abtn abtn--ghost" onClick={async () => { try { await navigator.clipboard.writeText(text); say("คัดลอกสคริปแล้ว"); } catch { say("คัดลอกไม่ได้", true); } }}>คัดลอกทั้งหมด</button>
        <button type="button" className="abtn abtn--ghost" disabled={text === v.default} onClick={() => confirm("กลับไปใช้สคริปต้นฉบับ? ข้อความที่แก้จะหาย") && setText(v.default)}>กลับไปใช้ต้นฉบับ</button>
      </div>
      <textarea className="mcscript" style={{ minHeight: "70vh", width: "100%" }} value={text} onChange={e => setText(e.target.value)} spellCheck={false} aria-label="สคริปพิธีกร" />
    </section>
  );
}

// ───────── Lucky Draw (prizes for /luckydraw) ─────────
type LuckyView = { prizes: LuckyPrize[]; excluded: string[]; forfeits: Forfeit[]; hide: Hide; pool: string[]; current: string | null; music: string | null };
type Draft = { id: string; name: string; amount: string; note: string };
const toDraft = (p: LuckyPrize): Draft => ({ id: p.id, name: p.name, amount: p.amount === null ? "" : String(p.amount), note: p.note });

function LuckyEditor({ st, say }: { st: State; say: (t: string, bad?: boolean) => void }) {
  const [v, setV] = useState<LuckyView | null>(null);
  const [rows, setRows] = useState<Draft[]>([]);
  const [hide, setHide] = useState<Hide>("amount");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const nick = (id: string | null) => st.members.find(m => m.id === id)?.nickname ?? "—";

  const take = (d: LuckyView, keepEdits = false) => {
    setV(d);
    if (!keepEdits) { setRows(d.prizes.map(toDraft)); setHide(d.hide); setDirty(false); }
  };
  const load = useCallback(async () => {
    try { take(await api<LuckyView>("/api/admin/luckydraw")); } catch (e) { say(e instanceof Error ? e.message : "โหลดไม่สำเร็จ", true); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);
  useEffect(() => { void load(); }, [load]);
  // results change on the big screen: refresh them while nothing is being edited here
  useEffect(() => {
    if (dirty) return;
    const t = setInterval(() => { api<LuckyView>("/api/admin/luckydraw").then(d => take(d)).catch(() => {}); }, 6000);
    return () => clearInterval(t);
  }, [dirty]);

  if (!v) return <section className="acard"><p>กำลังโหลด…</p></section>;
  const byId = new Map(v.prizes.map(p => [p.id, p]));
  const edit = (k: number, p: Partial<Draft>) => { setRows(r => r.map((x, j) => (j === k ? { ...x, ...p } : x))); setDirty(true); };
  const move = (k: number, d: number) => { setRows(r => { const a = [...r]; const [x] = a.splice(k, 1); a.splice(k + d, 0, x); return a; }); setDirty(true); };
  const save = async () => {
    setBusy(true);
    try {
      const d = await api<LuckyView>("/api/admin/luckydraw", { method: "PUT", json: { prizes: rows.map(r => ({ id: r.id || undefined, name: r.name, amount: r.amount.trim() === "" ? null : r.amount, note: r.note })), hide } });
      take(d); say("บันทึกรางวัลแล้ว");
    } catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", true); }
    finally { setBusy(false); }
  };
  const act = async (json: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try { take(await api<LuckyView>("/api/admin/luckydraw", { json }), dirty); say(ok); return true; }
    catch (e) { say(e instanceof Error ? e.message : "ไม่สำเร็จ", true); return false; }
    finally { setBusy(false); }
  };
  const claimed = v.prizes.filter(p => p.status === "claimed").length;
  const total = rows.reduce((s, r) => s + (Number(r.amount.replace(/[,\s]/g, "")) || 0), 0);
  const won = new Set(v.prizes.flatMap(p => (p.winner ? [p.winner] : [])));
  const gaveUp = new Set(v.forfeits.map(f => f.memberId));

  return (
    <>
      <section className="acard">
        <h2>Lucky Draw · สุ่มรางวัล</h2>
        <p className="muted">เปิด <b>/luckydraw</b> บนเครื่องที่ต่อจอ (เครื่องนี้ต้องเข้าระบบทีมจัดงานอยู่) แล้วให้หัวหน้ากดคลิกเกอร์:
          <b> → </b>เริ่มหมุน · หลังได้ผู้โชคดี <b>→</b> รับรางวัล / <b>←</b> สละสิทธิ์ (กด ← อีกครั้งเพื่อยืนยัน แล้วสุ่มรางวัลเดิมใหม่) · F เต็มจอ · M เสียง · B เพลง
          · หนึ่งคนได้รางวัลเดียว คนที่สละสิทธิ์จะไม่ถูกสุ่มอีก (คืนสิทธิ์ได้ด้านล่าง)</p>
        <div className="tiles">
          <div className="tile"><b>{v.prizes.length}</b><span>รางวัล</span></div>
          <div className="tile"><b>{claimed}</b><span>แจกแล้ว</span></div>
          <div className="tile"><b>{v.pool.length}</b><span>รายชื่อเหลือในโถ</span></div>
          <div className="tile"><b>{total ? total.toLocaleString("th-TH") : "—"}</b><span>เงินรางวัลรวม (บาท)</span></div>
        </div>
        <label className="afield" style={{ maxWidth: 520 }}><span>บนจอ ปิดไว้ให้ลุ้น (เปิดเผยตอนได้ผู้โชคดี · รายการสรุปโชว์ตอนจบ หรือกด L)</span>
          <select value={hide} onChange={e => { setHide(e.target.value as Hide); setDirty(true); }}>
            <option value="amount">ปิดจำนวนเงิน (แสดงชื่อรางวัล)</option>
            <option value="all">ปิดทั้งชื่อรางวัลและจำนวนเงิน</option>
            <option value="none">แสดงทั้งหมด</option>
          </select>
        </label>
        <div className="arow">
          <button type="button" className="abtn" disabled={busy || !dirty} onClick={() => void save()}>{busy ? "กำลังบันทึก…" : dirty ? "บันทึกรางวัล" : "บันทึกแล้ว"}</button>
          <a className="abtn abtn--pink" href="/luckydraw" target="_blank" rel="noreferrer" onClick={e => { if (dirty && !confirm("ยังไม่ได้บันทึก เปิดหน้าสุ่มด้วยข้อมูลล่าสุดที่บันทึกไว้ไหม?")) e.preventDefault(); }}>เปิดหน้าสุ่มรางวัล ↗</a>
          {dirty ? <button type="button" className="abtn abtn--ghost" onClick={() => take(v)}>ยกเลิกการแก้ไข</button> : null}
          <a className="abtn abtn--ghost" href="/pr/prizes" target="_blank" rel="noreferrer">รูปประกาศรางวัล (PNG) ↗</a>
        </div>
      </section>

      <section className="acard">
        <h3>เพลง Lucky Draw (เต็มเพลง)</h3>
        <p className="muted">อัปโหลดเพลงทั้งเพลง (เช่น Skibidi) MP3/M4A ไม่เกิน 30 MB · บนจอเล่นทั้งเพลงวนไปเรื่อยๆ เสียงเบาลงแบบดีเจตอนหมุนและประกาศผู้โชคดี · ไม่อัปโหลด = ใช้เพลงเดียวกับ Wrapped</p>
        <div className="arow" style={{ alignItems: "center" }}>
          {v.music ? <audio src={v.music} controls preload="none" style={{ maxWidth: 360 }} /> : <span className="muted">ยังไม่มี (ใช้เพลง Wrapped)</span>}
          <label className="abtn" style={{ display: "inline-flex" }}>
            {busy ? "กำลังอัปโหลด…" : v.music ? "เปลี่ยนเพลง" : "+ อัปโหลดเพลง"}
            <input type="file" accept="audio/*,.mp3,.m4a" hidden disabled={busy} onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              setBusy(true);
              try { const url = await upload(f, pct => say(`กำลังอัปโหลดเพลง ${pct}%`)); take(await api<LuckyView>("/api/admin/luckydraw", { method: "PUT", json: { music: url } }), dirty); say("อัปโหลดเพลง Lucky Draw แล้ว"); }
              catch (err) { say(err instanceof Error ? err.message : "อัปโหลดไม่สำเร็จ", true); }
              finally { setBusy(false); }
            }} />
          </label>
          {v.music ? <button type="button" className="abtn abtn--ghost" disabled={busy} onClick={async () => { if (!confirm("เอาเพลงนี้ออก แล้วกลับไปใช้เพลง Wrapped?")) return; take(await api<LuckyView>("/api/admin/luckydraw", { method: "PUT", json: { music: null } }), dirty); say("เอาเพลงออกแล้ว"); }}>เอาออก</button> : null}
        </div>
      </section>

      <section className="acard">
        <h3>รางวัล (เรียงตามลำดับที่จะสุ่ม)</h3>
        <p className="muted">ใส่จำนวนเงินทีหลังได้ ช่องเงินว่างไว้ = บนจอจะไม่แสดงจำนวนเงิน · รางวัลที่มีผู้ได้แล้วลบไม่ได้ ต้องยกเลิกผลก่อน</p>
        <div className="lprizes">
          {rows.map((r, k) => {
            const p = byId.get(r.id);
            return (
              <div key={r.id || "new" + k} className={"lprize" + (p?.id === v.current ? " is-cur" : "")}>
                <b className="lprize__no">{k + 1}</b>
                <input aria-label="ชื่อรางวัล" placeholder="ชื่อรางวัล" value={r.name} maxLength={80} onChange={e => edit(k, { name: e.target.value })} />
                <input aria-label="จำนวนเงิน (บาท)" placeholder="เงิน (ใส่ทีหลังได้)" inputMode="decimal" value={r.amount} onChange={e => edit(k, { amount: e.target.value })} />
                <input aria-label="หมายเหตุ" placeholder="หมายเหตุ (ไม่ใส่ก็ได้)" value={r.note} maxLength={120} onChange={e => edit(k, { note: e.target.value })} />
                <span className="lprize__who">
                  {p?.status === "claimed" ? <>✓ {nick(p.winner)}</> : p?.status === "drawn" ? <>รอตัดสิน: {nick(p.winner)}</> : p?.id === v.current ? "ถัดไป" : p ? "รอสุ่ม" : "ใหม่ (ยังไม่บันทึก)"}
                </span>
                <span className="lprize__act">
                  <button type="button" className="abtn abtn--ghost abtn--sm" disabled={k === 0} onClick={() => move(k, -1)} aria-label="เลื่อนขึ้น">↑</button>
                  <button type="button" className="abtn abtn--ghost abtn--sm" disabled={k === rows.length - 1} onClick={() => move(k, 1)} aria-label="เลื่อนลง">↓</button>
                  {p?.winner ? (
                    <button type="button" className="abtn abtn--ghost abtn--sm" disabled={busy || dirty} title={dirty ? "บันทึกการแก้ไขก่อน" : undefined} onClick={() => {
                      const why = prompt(`ยกเลิกผล “${p.name}” (${nick(p.winner)})? รางวัลจะกลับไปรอสุ่ม และ ${nick(p.winner)} กลับเข้าโถ\nใส่เหตุผล (บันทึกลง Audit Log):`);
                      if (why && why.trim()) void act({ action: "undo", prizeId: p.id, reason: why.trim() }, "ยกเลิกผลแล้ว");
                    }}>ยกเลิกผล</button>
                  ) : (
                    <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => { setRows(x => x.filter((_, j) => j !== k)); setDirty(true); }}>ลบ</button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <div className="arow">
          <button type="button" className="abtn abtn--ghost" disabled={rows.length >= 60} onClick={() => { setRows(x => [...x, { id: "", name: `รางวัลที่ ${x.length + 1}`, amount: "", note: "" }]); setDirty(true); }}>+ เพิ่มรางวัล</button>
        </div>
      </section>

      <section className="acard">
        <h3>รายชื่อในโถ ({v.pool.length} คน)</h3>
        <p className="muted">แตะชื่อเพื่อเอาออก/ใส่กลับได้ทันที ทุกเวลา แม้ระหว่างสุ่ม (ไม่ต้องกดบันทึก · การหมุนครั้งถัดไปใช้รายชื่อล่าสุด) · ✓ = ได้รางวัลแล้ว · ✕ = สละสิทธิ์</p>
        <div className="arow">
          <button type="button" className="abtn abtn--ghost abtn--sm" disabled={busy || !v.excluded.length} onClick={() => void act({ action: "pool", ids: v.excluded, in: true }, "ใส่ทุกคนกลับเข้าโถแล้ว")}>ใส่ทุกคน</button>
          {(() => {
            const no = st.members.filter(m => m.rsvp === "no" && !v.excluded.includes(m.id)).map(m => m.id);
            return <button type="button" className="abtn abtn--ghost abtn--sm" disabled={busy || !no.length} onClick={() => void act({ action: "pool", ids: no, in: false }, `เอาคนที่ตอบว่าไม่ไปออก ${no.length} คน`)}>เอาคนที่ตอบว่าไม่ไปออก{no.length ? ` (${no.length})` : ""}</button>;
          })()}
        </div>
        <div className="wchips">
          {st.members.map(m => {
            const out = v.excluded.includes(m.id);
            const tag = won.has(m.id) ? " ✓" : gaveUp.has(m.id) ? " ✕" : "";
            return (
              <button key={m.id} type="button" className={"wchip" + (out ? "" : " is-on")} aria-pressed={!out} disabled={busy} title={m.rsvp === "no" ? "ตอบว่าไม่ไปงาน" : undefined}
                onClick={() => void act({ action: "pool", ids: [m.id], in: out }, out ? `ใส่ ${m.nickname} เข้าโถแล้ว` : `เอา ${m.nickname} ออกจากโถแล้ว`)}>
                {m.nickname}{tag}{m.rsvp === "no" ? " (ไม่ไป)" : ""}
              </button>
            );
          })}
        </div>
        {v.forfeits.length ? (
          <>
            <h3>สละสิทธิ์</h3>
            <ul className="lforfeits">
              {v.forfeits.map((f, k) => (
                <li key={k}><b>{nick(f.memberId)}</b> สละ “{f.prizeName}” · {when(f.at)}
                  {!won.has(f.memberId) && v.forfeits.findIndex(x => x.memberId === f.memberId) === k
                    ? <button type="button" className="abtn abtn--ghost abtn--sm" disabled={busy} onClick={() => confirm(`คืนสิทธิ์ให้ ${nick(f.memberId)} กลับเข้าโถ?`) && void act({ action: "restore", memberId: f.memberId }, "คืนสิทธิ์แล้ว")}>คืนสิทธิ์</button>
                    : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      <section className="acard danger">
        <h3>เริ่มสุ่มใหม่ทั้งหมด</h3>
        <p className="muted">ล้างผู้ได้รางวัลและรายการสละสิทธิ์ทั้งหมด (รายชื่อรางวัลและจำนวนเงินยังอยู่) บันทึกลง Audit Log</p>
        <div className="arow">
          <label className="afield"><span>เหตุผล</span><input value={reason} onChange={e => setReason(e.target.value)} /></label>
          <label className="afield"><span>พิมพ์ RESET เพื่อยืนยัน</span><input value={confirmText} onChange={e => setConfirmText(e.target.value)} /></label>
          <button type="button" className="abtn abtn--danger" disabled={busy || confirmText !== "RESET" || !reason.trim()}
            onClick={async () => { if (await act({ action: "reset", confirm: confirmText, reason }, "ล้างผลการสุ่มแล้ว")) { setConfirmText(""); setReason(""); } }}>ล้างผลทั้งหมด</button>
        </div>
      </section>
    </>
  );
}

// ───────── เกมจับแพะ (/game) + Chud Thai team photos ─────────
type GResult = { tally: { id: string; votes: number }[]; goats: { id: string; mission: string; votes: number; caught: boolean }[]; allCaught: boolean; winners: string[] };
type GView = { phase: "off" | "playing" | "voting" | "revealed"; goatCount: number; missionList: string[]; players: string[]; seen: number; voted: number; result: GResult | null };
type CTBonus = { id: string; label: string; points: number; teams: number[] };
type CTScore = { team: number; votes: number; votePoints: number; bonus: number; total: number };
type CTState = { photos: Record<string, string>; winner: number | null; published: boolean; pollOpen: boolean; votePoints: number; bonuses: CTBonus[]; showScores: boolean; rules: string; rulesOpen: boolean; scores: CTScore[]; votes: { name: string; unit: string; team: number; at: string | null }[] };
const GPHASE: Record<GView["phase"], string> = { off: "ยังไม่เริ่ม", playing: "กำลังเล่น (แพะได้รับภารกิจแล้ว)", voting: "เปิดโหวต", revealed: "เฉลยแล้ว" };

// The organizers pick the goats themselves (default: เติ้ล and ไต้ฝุ่น). Before the game this starts it;
// mid-game the goats are swapped and everyone is asked to look at their card again.
function ChooseGoats({ players, st, nick, off, dirty, busy, act }: { players: string[]; st: State; nick: (id: string) => string; off: boolean; dirty: boolean; busy: boolean; act: (json: Record<string, unknown>, ok: string) => Promise<boolean> }) {
  const preset = ["เติ้ล", "ไต้ฝุ่น"].map(n => st.members.find(m => m.nickname === n)?.id).filter((x): x is string => !!x && players.includes(x));
  const [ids, setIds] = useState<string[]>(preset);
  return (
    <div className="acard">
      <h3>กำหนดแพะเอง</h3>
      <p className="muted">{off ? "เลือกแพะ แล้วกดเริ่มเกม (แทนการสุ่ม) · แพะแต่ละตัวได้ภารกิจลับแบบสุ่มจากรายการ" : "เปลี่ยนแพะระหว่างเกม แพะที่ยังเป็นแพะเก็บภารกิจเดิม แพะใหม่รับภารกิจของคนที่ไม่ได้เป็นแพะแล้ว · ผู้เล่นทุกคนจะเห็นข้อความให้เปิดการ์ดเช็กบทบาทใหม่"}
        · ทีมงานจะรู้ว่าใครเป็นแพะ</p>
      <div className="wchips">
        {players.map(id => {
          const on = ids.includes(id);
          return <button key={id} type="button" className={"wchip" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => setIds(x => (on ? x.filter(i => i !== id) : [...x, id]))}>{nick(id)}</button>;
        })}
      </div>
      <div className="arow">
        <button type="button" className="abtn abtn--pink" disabled={busy || !ids.length || ids.length > 3 || (off && dirty)} title={off && dirty ? "บันทึกการตั้งค่าก่อน" : undefined}
          onClick={async () => { if (confirm(`ให้ ${ids.map(nick).join(" และ ")} เป็นแพะ${off ? " แล้วเริ่มเกม" : ""}?`)) await act({ action: "goats", ids }, off ? "เริ่มเกมแล้ว แพะคือคนที่เลือก" : "เปลี่ยนแพะแล้ว"); }}>
          {off ? `เริ่มเกม · แพะ = ${ids.map(nick).join(", ") || "—"}` : `ตั้งแพะเป็น ${ids.map(nick).join(", ") || "—"}`}
        </button>
      </div>
    </div>
  );
}

// Take a player out after the game started (e.g. ฟิว can't come). If they were a goat, a random
// player becomes a goat in their place: the organizers are never told which happened.
function RemovePlayer({ players, nick, busy, act }: { players: string[]; nick: (id: string) => string; busy: boolean; act: (json: Record<string, unknown>, ok: string) => Promise<boolean> }) {
  const [id, setId] = useState("");
  const [reason, setReason] = useState("");
  return (
    <div className="acard">
      <h3>เอาชื่อออกจากเกม (คนที่ไม่ไปแล้ว)</h3>
      <p className="muted">ใช้ได้แม้เกมเริ่มแล้ว · ถ้าคนนี้เป็นแพะ ระบบจะสุ่มผู้เล่นอื่นมาเป็นแพะแทนพร้อมภารกิจเดิม (จำนวนแพะเท่าเดิม และระบบไม่บอกว่าเขาเป็นแพะหรือไม่) · ผู้เล่นทุกคนจะเห็นข้อความให้เปิดการ์ดเช็กใหม่ (ไม่มีใครเดาได้ว่าใครเปลี่ยน) · โหวตที่เลือกคนนี้ไว้จะถูกล้างให้โหวตใหม่</p>
      <div className="arow">
        <select value={id} onChange={e => setId(e.target.value)}><option value="">— เลือกคน —</option>{players.map(p => <option key={p} value={p}>{nick(p)}</option>)}</select>
        <input value={reason} onChange={e => setReason(e.target.value)} placeholder="เหตุผล เช่น ไม่ไปงานแล้ว" />
        <button type="button" className="abtn abtn--danger" disabled={busy || !id || !reason.trim()}
          onClick={async () => { if (confirm(`เอา ${nick(id)} ออกจากเกมจับแพะ?`) && await act({ action: "remove", id, reason }, `เอา ${nick(id)} ออกจากเกมแล้ว`)) { setId(""); setReason(""); } }}>เอาออกจากเกม</button>
      </div>
    </div>
  );
}

// ───────── เกมจับแพะ · หลักฐานภารกิจ (shown on /game/screen right after that goat is revealed) ─────────
type ProofItem = { member: string; url: string; kind: "image" | "video" | "miss"; caption: string };
function GoatProofEditor({ st, say }: { st: State; say: (t: string, bad?: boolean) => void }) {
  const [items, setItems] = useState<ProofItem[] | null>(null);
  const [who, setWho] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  useEffect(() => { api<{ items: ProofItem[] }>("/api/admin/goatproof").then(d => setItems(d.items)).catch(e => say(e.message, true)); }, [say]);
  if (!items) return <section className="acard"><p>กำลังโหลด…</p></section>;
  const nick = (id: string) => st.members.find(m => m.id === id)?.nickname ?? "?";
  const store = async (next: ProofItem[], ok = "บันทึกแล้ว") => {
    try { const d = await api<{ items: ProofItem[] }>("/api/admin/goatproof", { method: "PUT", json: { items: next } }); setItems(d.items); setDirty(false); say(ok); }
    catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", true); }
  };
  const add = async (files: File[]) => {
    if (!who) { say("เลือกก่อนว่าเป็นหลักฐานของใคร", true); return; }
    const added: ProofItem[] = [];
    try {
      for (let k = 0; k < files.length; k++) {
        const f = files[k]; const video = typeOf(f).startsWith("video/");
        setBusy(`กำลังอัปโหลด ${k + 1}/${files.length}`);
        const url = await upload(f, pct => setBusy(`กำลังอัปโหลด ${k + 1}/${files.length} · ${pct}%`), 2048);
        added.push({ member: who, url, kind: video ? "video" : "image", caption: video ? "Mission 2 · พูดภาษาโบราณ" : "Mission 1 · Photobomb" });
      }
    } catch (e) { say(e instanceof Error ? e.message : "อัปโหลดไม่สำเร็จ", true); }
    finally {
      setBusy("");
      if (added.length) await store([...items, ...added], `เพิ่มหลักฐาน ${added.length} ไฟล์แล้ว`);
    }
  };
  const move = (k: number, d: number) => { const b = [...items]; const j = k + d; if (j < 0 || j >= b.length) return; [b[k], b[j]] = [b[j], b[k]]; setItems(b); setDirty(true); };
  return (
    <section className="acard">
      <h3>หลักฐานภารกิจแพะ (โชว์บนจอใหญ่ตอนเฉลย)</h3>
      <p className="muted">อัปโหลดรูป/คลิปที่แพะทำภารกิจ · ภารกิจไหนทำไม่สำเร็จ กด “ภารกิจที่พลาด” แล้วแก้ชื่อภารกิจในช่องคำบรรยาย · ตอนเฉลยบน <b>/game/screen</b> พอเปิดการ์ดแพะคนนั้นแล้ว กด → จะโชว์หลักฐานต่อทันที (รูปที่คำบรรยายเหมือนกันขึ้นจอเดียวกัน คลิปเล่นพร้อมเสียง) · ไม่มีใครเห็นนอกจากผู้ดูแลจนกว่าจะเฉลย</p>
      <div className="arow" style={{ alignItems: "flex-end" }}>
        <label className="afield" style={{ maxWidth: 260 }}><span>หลักฐานของ</span>
          <select value={who} onChange={e => setWho(e.target.value)}>
            <option value="">— เลือกสมาชิก —</option>
            {st.members.map(m => <option key={m.id} value={m.id}>{m.nickname}</option>)}
          </select>
        </label>
        <label className="abtn" style={{ display: "inline-flex", opacity: who ? 1 : 0.5 }}>
          + เพิ่มรูป / คลิป (เลือกหลายไฟล์ได้)
          <input type="file" accept="image/*,video/mp4,video/quicktime,.mp4,.mov" multiple hidden disabled={!!busy} onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) void add(fs); }} />
        </label>
        <button type="button" className="abtn abtn--ghost" disabled={!who || !!busy} onClick={() => void store([...items, { member: who, url: "", kind: "miss", caption: "Mission 2 · พูดภาษาโบราณ" }], "เพิ่ม “ภารกิจพลาด” แล้ว")}>+ ภารกิจที่พลาด (ไม่มีไฟล์)</button>
      </div>
      {busy ? <p className="muted"><b>{busy}</b> · อย่าเพิ่งปิดหน้านี้</p> : null}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 10, marginTop: 12 }}>
        {items.map((x, k) => (
          <div key={x.url} style={{ display: "grid", gap: 4 }}>
            <b>{nick(x.member)}</b>
            {x.kind === "miss"
              ? <div style={{ width: "100%", aspectRatio: "1", borderRadius: 8, display: "grid", placeItems: "center", background: "#3a1530", color: "#ff8fb8", fontWeight: 800, fontSize: 28 }}>พลาด!</div>
              : x.kind === "image"
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={x.url} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8 }} />
              : <video src={x.url + "#t=0.5"} controls preload="metadata" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8, background: "#000" }} />}
            <input placeholder="คำบรรยาย" value={x.caption} maxLength={120} onChange={e => { setItems(items.map((y, j) => (j === k ? { ...y, caption: e.target.value } : y))); setDirty(true); }} />
            <div className="arow" style={{ gap: 4 }}>
              <button type="button" className="abtn abtn--ghost" disabled={!k} onClick={() => move(k, -1)}>←</button>
              <button type="button" className="abtn abtn--ghost" disabled={k === items.length - 1} onClick={() => move(k, 1)}>→</button>
              <button type="button" className="abtn abtn--ghost" onClick={() => confirm("ลบหลักฐานนี้?") && void store(items.filter((_, j) => j !== k), "ลบแล้ว")}>ลบ</button>
            </div>
          </div>
        ))}
      </div>
      {items.length ? <div className="arow"><button type="button" className="abtn" disabled={!dirty || !!busy} onClick={() => void store(items)}>{dirty ? "บันทึกคำบรรยาย / ลำดับ" : "บันทึกแล้ว"}</button></div> : null}
    </section>
  );
}

function GameEditor({ st, say }: { st: State; say: (t: string, bad?: boolean) => void }) {
  const [g, setG] = useState<GView | null>(null);
  const [count, setCount] = useState(2);
  const [players, setPlayers] = useState<string[]>([]);
  const [missions, setMissions] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const nick = (id: string) => st.members.find(m => m.id === id)?.nickname ?? "?";

  const take = (d: GView, keep = false) => {
    setG(d);
    if (!keep) { setCount(d.goatCount); setPlayers(d.players); setMissions(d.missionList.join("\n")); setDirty(false); }
  };
  const load = useCallback(async () => {
    try { take(await api<GView>("/api/admin/game")); } catch (e) { say(e instanceof Error ? e.message : "โหลดไม่สำเร็จ", true); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (dirty) return;
    const t = setInterval(() => { api<GView>("/api/admin/game").then(d => take(d)).catch(() => {}); }, 6000);
    return () => clearInterval(t);
  }, [dirty]);

  if (!g) return <section className="acard"><p>กำลังโหลด…</p></section>;
  const off = g.phase === "off";
  const save = async () => {
    setBusy(true);
    try { take(await api<GView>("/api/admin/game", { method: "PUT", json: { goatCount: count, players, missionList: missions.split("\n") } })); say("บันทึกการตั้งค่าเกมแล้ว"); return true; }
    catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", true); return false; }
    finally { setBusy(false); }
  };
  const act = async (json: Record<string, unknown>, ok: string) => {
    setBusy(true);
    try { take(await api<GView>("/api/admin/game", { json })); say(ok); return true; }
    catch (e) { say(e instanceof Error ? e.message : "ไม่สำเร็จ", true); return false; }
    finally { setBusy(false); }
  };
  const n = g.players.length;

  return (
    <>
      <section className="acard">
        <h2>เกมจับแพะ · สปายแพะ</h2>
        <p className="muted">ระบบสุ่ม <b>แพะ {g.goatCount} ตัว</b> จากผู้เล่น แต่ละตัวได้ภารกิจลับคนละข้อ ทุกคนเปิด <b>/game</b> บนมือถือแล้วเห็นแค่บทบาทของตัวเอง (แพะเห็นเพื่อนแพะด้วยกัน)
          · ท้ายงานเปิดโหวต ทุกคนเลือกผู้ต้องสงสัย {g.goatCount} คน · แพะที่ได้โหวตติดอันดับ {g.goatCount} คนแรก (เสมอกันที่เส้น = ถูกจับ) ถือว่าถูกจับ
          · <b>จับได้ครบ → ทุกคนยกเว้นแพะได้รางวัล</b> · <b>แพะตัวไหนรอด → แพะที่รอดได้รางวัล</b></p>
        <p className="muted">ทีมจัดงานก็ไม่เห็นว่าใครเป็นแพะจนกว่าจะกดเฉลย (เห็นแค่จำนวนคนที่เปิดดูบทบาท/โหวตแล้ว)</p>
        <p className="muted"><b>ลำดับที่แนะนำ:</b> กด “สุ่มแพะ + เริ่มเกม” ได้เลยตั้งแต่ก่อนวันงาน แล้วส่งลิงก์ <b>/game</b> (หรือรูป PR ด้านล่าง) ให้ทุกคนเปิดการ์ดดูบทบาท (ยังโหวตไม่ได้) · Mission 2 Chud Thai แยกอยู่หน้า <b>/chudthai</b> เปิดวันงาน · วันงานพิมพ์ <b>QR โหวตแพะ</b> (ลิงก์ /vote) ไปวางให้ทีมงานสแกน กด “เปิดโหวต” แล้ว “ปิดโหวต + เฉลย” บนจอใหญ่</p>
        <div className="tiles">
          <div className="tile"><b>{GPHASE[g.phase]}</b><span>สถานะ</span></div>
          <div className="tile"><b>{n}</b><span>ผู้เล่น</span></div>
          <div className="tile"><b>{off ? "—" : `${g.seen}/${n}`}</b><span>เปิดดูบทบาทแล้ว</span></div>
          <div className="tile"><b>{g.phase === "voting" || g.phase === "revealed" ? `${g.voted}/${n}` : "—"}</b><span>โหวตแล้ว</span></div>
        </div>
        <div className="arow">
          {off ? <button type="button" className="abtn" disabled={busy} onClick={async () => {
            if (dirty && !(await save())) return;
            if (confirm(`สุ่มแพะ ${count} ตัวจากผู้เล่น ${players.length} คน แล้วเริ่มเกม?\nหลังเริ่มแล้วแก้การตั้งค่าไม่ได้ (ต้อง Reset)`)) void act({ action: "start" }, "สุ่มแพะแล้ว เกมเริ่ม!");
          }}>สุ่มแพะ + เริ่มเกม</button> : null}
          {g.phase === "playing" ? <button type="button" className="abtn" disabled={busy} onClick={() => confirm("เปิดโหวตจับแพะ?") && void act({ action: "voting" }, "เปิดโหวตแล้ว")}>เปิดโหวต</button> : null}
          {g.phase === "voting" ? <button type="button" className="abtn abtn--pink" disabled={busy} onClick={() => confirm(`เฉลยตอนนี้? (โหวตแล้ว ${g.voted}/${n} คน) หลังเฉลยโหวตเพิ่มไม่ได้`) && void act({ action: "reveal" }, "เฉลยแล้ว")}>ปิดโหวต + เฉลย</button> : null}
          <a className="abtn abtn--ghost" href="/game/screen" target="_blank" rel="noreferrer">เปิดจอใหญ่ ↗</a>
          <a className="abtn abtn--ghost" href="/game" target="_blank" rel="noreferrer">หน้าการ์ด + กติกาจับแพะ /game ↗</a>
          <a className="abtn abtn--pink" href="/pr/game" target="_blank" rel="noreferrer">รูป PR “บทบาทคุณคืออะไร” (PNG) ↗</a>
          <a className="abtn abtn--ghost" href="/vote" target="_blank" rel="noreferrer">หน้าโหวต /vote ↗</a>
          <a className="abtn abtn--pink" href="/qr/vote" target="_blank" rel="noreferrer">พิมพ์ QR โหวตแพะ ↗</a>
          <a className="abtn abtn--ghost" href="/qr/game" target="_blank" rel="noreferrer">พิมพ์ QR การ์ด ↗</a>
        </div>
        {g.result ? (
          <div className="gadm__res">
            <p><b>{g.result.allCaught ? "จับแพะได้ครบ → ทุกคนยกเว้นแพะได้รางวัล" : "แพะรอด → แพะที่รอดได้รางวัล"}</b> ({g.result.winners.length} คน)</p>
            <ul>{g.result.goats.map(x => <li key={x.id}>แพะ <b>{nick(x.id)}</b> · {x.votes} โหวต · {x.caught ? "ถูกจับ" : "รอด"} · ภารกิจ: {x.mission}</li>)}</ul>
            <p className="muted">ผู้ได้รางวัล: {g.result.winners.map(nick).join(", ")}</p>
          </div>
        ) : null}
      </section>

      <GoatProofEditor st={st} say={say} />

      <section className="acard">
        <h3>ตั้งค่า {off ? "" : "(ล็อกแล้ว เพราะเกมเริ่มแล้ว)"}</h3>
        <label className="afield" style={{ maxWidth: 240 }}><span>จำนวนแพะ</span>
          <select value={count} disabled={!off} onChange={e => { setCount(Number(e.target.value)); setDirty(true); }}>
            <option value={1}>1 ตัว</option><option value={2}>2 ตัว</option><option value={3}>3 ตัว</option>
          </select>
        </label>
        <p className="muted">ผู้เล่น ({players.length} คน) · กดชื่อเพื่อเอาออก/ใส่กลับ · ค่าเริ่มต้น = ทุกคนที่ไม่ได้ตอบว่าไม่ไป</p>
        <div className="wchips">
          {st.members.map(m => {
            const on = players.includes(m.id);
            return (
              <button key={m.id} type="button" className={"wchip" + (on ? " is-on" : "")} aria-pressed={on} disabled={!off}
                onClick={() => { setPlayers(x => (on ? x.filter(i => i !== m.id) : [...x, m.id])); setDirty(true); }}>
                {m.nickname}{m.rsvp === "no" ? " (ไม่ไป)" : ""}
              </button>
            );
          })}
        </div>
        {g.phase !== "revealed" ? <ChooseGoats players={off ? players : g.players} st={st} nick={nick} off={off} dirty={dirty} busy={busy} act={act} /> : null}
        {!off && g.phase !== "revealed" ? <RemovePlayer players={g.players} nick={nick} busy={busy} act={act} /> : null}
        <label className="afield"><span>ภารกิจลับ (บรรทัดละ 1 ข้อ · แพะแต่ละตัวได้คนละข้อแบบสุ่ม)</span>
          <textarea rows={8} value={missions} disabled={!off} onChange={e => { setMissions(e.target.value); setDirty(true); }} />
        </label>
        <div className="arow">
          <button type="button" className="abtn" disabled={busy || !dirty || !off} onClick={() => void save()}>{dirty ? "บันทึกการตั้งค่า" : "บันทึกแล้ว"}</button>
          {dirty ? <button type="button" className="abtn abtn--ghost" onClick={() => take(g)}>ยกเลิกการแก้ไข</button> : null}
        </div>
      </section>

      <ChudThaiEditor say={say} />

      <section className="acard danger">
        <h3>Reset เกมจับแพะ</h3>
        <p className="muted">ล้างแพะ ภารกิจ และโหวตทั้งหมด กลับไปก่อนเริ่มเกม (การตั้งค่ายังอยู่) บันทึกลง Audit Log</p>
        <div className="arow">
          <label className="afield"><span>เหตุผล</span><input value={reason} onChange={e => setReason(e.target.value)} /></label>
          <label className="afield"><span>พิมพ์ RESET เพื่อยืนยัน</span><input value={confirmText} onChange={e => setConfirmText(e.target.value)} /></label>
          <button type="button" className="abtn abtn--danger" disabled={busy || confirmText !== "RESET" || !reason.trim()}
            onClick={async () => { if (await act({ action: "reset", confirm: confirmText, reason }, "Reset เกมแล้ว")) { setConfirmText(""); setReason(""); } }}>Reset เกม</button>
        </div>
      </section>
    </>
  );
}

function ChudThaiEditor({ say }: { say: (t: string, bad?: boolean) => void }) {
  const [c, setC] = useState<CTState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pts, setPts] = useState("5");
  const [bonuses, setBonuses] = useState<CTBonus[]>([]);
  const [rules, setRules] = useState("");
  const [dirty, setDirty] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");
  const [showVoters, setShowVoters] = useState(false);
  const take = (d: CTState, keep = false) => { setC(d); if (!keep) { setPts(String(d.votePoints)); setBonuses(d.bonuses); setRules(d.rules); setDirty(false); } };
  useEffect(() => { api<CTState>("/api/admin/chudthai").then(d => take(d)).catch(e => say(e instanceof Error ? e.message : "โหลดไม่สำเร็จ", true)); }, [say]);
  // votes come in from other departments: refresh while the scoring isn't being edited
  useEffect(() => {
    if (dirty) return;
    const t = setInterval(() => { api<CTState>("/api/admin/chudthai").then(d => take(d)).catch(() => {}); }, 8000);
    return () => clearInterval(t);
  }, [dirty]);
  if (!c) return <section className="acard"><p>กำลังโหลด…</p></section>;
  const save = async (patch: Partial<CTState>, ok: string) => {
    setBusy("save");
    try { take(await api<CTState>("/api/admin/chudthai", { method: "PUT", json: patch }), dirty && !("bonuses" in patch)); say(ok); return true; }
    catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", true); return false; }
    finally { setBusy(null); }
  };
  const editB = (k: number, p: Partial<CTBonus>) => { setBonuses(b => b.map((x, j) => (j === k ? { ...x, ...p } : x))); setDirty(true); };
  const best = Math.max(...c.scores.map(s => s.total));
  const pollUrl = typeof window !== "undefined" ? location.origin + "/pollchudthai" : "/pollchudthai";

  return (
    <>
      <section className="acard">
        <h3>Mission 2 · Chud Thai · รูปแต่ละทีม</h3>
        <p className="muted">อัปโหลดรูปทีมละ 1 รูป (บันทึกทันที) · กด <b>ประกาศ</b> แล้วทุกคนในงานจะเห็นรูปในหน้ากิจกรรมและหน้า /chudthai · จอประกาศ <b>/chudthai/screen</b> (หรือกด C ใน /game/screen): กติกา → รูปทุกทีม → คะแนน → ทีมชนะ กด → ทีละขั้น
          · ถ้าเลือกทีมชนะไว้ มือถือทุกคนจะเห็นป้าย “ชนะเลิศ” ทันที ถ้าอยากลุ้นบนจอ ให้เลือกตอนจะประกาศ</p>
        <div className="ctadm">
          {TEAMS.map(t => {
            const src = c.photos[String(t.n)];
            return (
              <div key={t.n} className="ctadm__team" style={{ borderColor: t.color }}>
                <b>ทีม {t.n}</b><small>{t.name}</small>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {src ? <img src={src} alt={"ทีม " + t.n} /> : <div className="ctadm__none">ยังไม่มีรูป</div>}
                <label className="abtn abtn--ghost abtn--sm">
                  {busy === "t" + t.n ? "กำลังอัปโหลด…" : src ? "เปลี่ยนรูป" : "อัปโหลดรูป"}
                  <input type="file" accept="image/*" hidden onChange={async e => {
                    const f = e.target.files?.[0]; e.target.value = "";
                    if (!f) return;
                    setBusy("t" + t.n);
                    try { const url = await upload(f); await save({ photos: { ...c.photos, [t.n]: url } }, `บันทึกรูปทีม ${t.n} แล้ว`); }
                    catch (err) { say(err instanceof Error ? err.message : "อัปโหลดไม่สำเร็จ", true); setBusy(null); }
                  }} />
                </label>
                {src ? <button type="button" className="abtn abtn--ghost abtn--sm" disabled={!!busy} onClick={() => { if (!confirm(`ลบรูปทีม ${t.n}?`)) return; const p = { ...c.photos }; delete p[String(t.n)]; void save({ photos: p }, "ลบรูปแล้ว"); }}>ลบรูป</button> : null}
                <label className="ctadm__win"><input type="radio" name="ctwin" checked={c.winner === t.n} disabled={!!busy} onChange={() => void save({ winner: t.n }, `ตั้งทีม ${t.n} เป็นทีมชนะ`)} /> ทีมชนะ</label>
              </div>
            );
          })}
        </div>
        <div className="arow">
          {c.winner ? <button type="button" className="abtn abtn--ghost" disabled={!!busy} onClick={() => void save({ winner: null }, "ล้างทีมชนะแล้ว")}>ยังไม่เลือกทีมชนะ</button> : null}
          {c.published
            ? <button type="button" className="abtn abtn--ghost" disabled={!!busy} onClick={() => void save({ published: false }, "ซ่อนรูปจากผู้ร่วมงานแล้ว")}>ซ่อนจากผู้ร่วมงาน</button>
            : <button type="button" className="abtn abtn--pink" disabled={!!busy || !Object.keys(c.photos).length} onClick={() => void save({ published: true }, "ประกาศแล้ว ทุกคนเห็นรูปแล้ว")}>ประกาศรูปให้ทุกคนในงานเห็น</button>}
          <span className="muted">{c.published ? "รูป: ประกาศแล้ว" : "รูป: ยังไม่ประกาศ"}</span>
        </div>
      </section>

      <section className="acard">
        <h3>โพลจากหน่วยงานอื่น · /pollchudthai</h3>
        <p className="muted">ส่งลิงก์นี้ให้หน่วยงานอื่น: <b>{pollUrl}</b> · กรรมการใส่ชื่อเล่นและเลือกหน่วยงาน (รยย. ผคย. ผรย. พฮย. พคย. กยย. ธม.) · ชื่อเล่น+หน่วยงานโหวตได้ครั้งเดียว ถ้าซ้ำระบบจะบอกว่าโหวตไปแล้ว ให้เติมคำต่อท้ายชื่อเล่น
          · หน้าโพลไม่แสดงผลโหวต · โพลใช้รูปที่อัปโหลดด้านบน (ไม่ต้องกดประกาศก่อน)</p>
        <div className="arow">
          {c.pollOpen
            ? <button type="button" className="abtn abtn--ghost" disabled={!!busy} onClick={() => confirm("ปิดโหวต?") && void save({ pollOpen: false }, "ปิดโหวตแล้ว")}>ปิดโหวต</button>
            : <button type="button" className="abtn abtn--pink" disabled={!!busy || !Object.keys(c.photos).length} onClick={() => void save({ pollOpen: true }, "เปิดโหวตแล้ว")}>เปิดโหวต</button>}
          <a className="abtn abtn--ghost" href="/pollchudthai" target="_blank" rel="noreferrer">เปิดหน้าโพล ↗</a>
          <a className="abtn abtn--ghost" href="/qr/poll" target="_blank" rel="noreferrer">พิมพ์ QR โพล ↗</a>
          <a className="abtn abtn--ghost" href="/chudthai/screen" target="_blank" rel="noreferrer">จอประกาศในห้องประชุม ↗</a>
          <a className="abtn abtn--ghost" href="/chudthai/result" target="_blank" rel="noreferrer">ประกาศผล (แซงจนชนะ) ↗</a>
          <a className="abtn abtn--ghost" href="/chudthai" target="_blank" rel="noreferrer">หน้ากติกา /chudthai ↗</a>
          <a className="abtn abtn--pink" href="/pr/chudthai" target="_blank" rel="noreferrer">รูป PR กติกา Chud Thai (PNG) ↗</a>
          <button type="button" className="abtn abtn--ghost" onClick={() => { void navigator.clipboard?.writeText(pollUrl).then(() => say("คัดลอกลิงก์แล้ว")); }}>คัดลอกลิงก์</button>
          <span className="muted">สถานะ: {c.pollOpen ? "เปิดโหวตอยู่" : "ปิดโหวต"} · โหวตทั้งหมด {c.votes.length} คน</span>
        </div>

        <h3>คะแนน</h3>
        <table className="atable ctscore">
          <thead><tr><th>ทีม</th><th>โหวต</th><th>คะแนนโหวต</th><th>โบนัส</th><th>รวม</th></tr></thead>
          <tbody>
            {c.scores.map(s => (
              <tr key={s.team} className={s.total === best && best > 0 ? "is-top" : ""}>
                <td><b style={{ color: TEAMS.find(t => t.n === s.team)?.color }}>ทีม {s.team}</b></td>
                <td>{s.votes}</td><td>{s.votePoints}</td><td>{s.bonus}</td><td><b>{s.total}</b>{s.total === best && best > 0 ? " ← นำ" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">โหวตแยกตามหน่วยงาน: {[...new Set(c.votes.map(v => v.unit))].map(u => `${u} ${c.votes.filter(v => v.unit === u).length}`).join(" · ") || "ยังไม่มี"}</p>

        <h3>กติกาและคะแนนพิเศษ</h3>
        <p className="muted">ตั้งไว้ล่วงหน้าได้ คนอื่นยังไม่เห็นจนกว่าจะกด <b>เปิดเผยกติกา</b> (วันงาน) · ภารกิจพิเศษเป็นความลับ พิมพ์ชื่อภารกิจจริงที่นี่ ไม่ได้อยู่ในโค้ด</p>
        <label className="afield"><span>กติกา (บรรทัดละ 1 ข้อ · ระบบเติม “โหวต 1 ครั้ง = X คะแนน” และรายการคะแนนพิเศษให้เอง)</span>
          <textarea rows={4} value={rules} onChange={e => { setRules(e.target.value); setDirty(true); }} />
        </label>
        <label className="afield" style={{ maxWidth: 220 }}><span>คะแนนต่อ 1 โหวต</span>
          <input inputMode="numeric" value={pts} onChange={e => { setPts(e.target.value); setDirty(true); }} />
        </label>
        <p className="muted">ภารกิจโบนัส: ติ๊กทีมที่ทำสำเร็จ</p>
        <div className="ctbonus">
          {bonuses.map((b, k) => (
            <div key={b.id || k} className="ctbonus__row">
              <input aria-label="ชื่อภารกิจ" value={b.label} maxLength={100} onChange={e => editB(k, { label: e.target.value })} />
              <input aria-label="คะแนน" inputMode="numeric" value={String(b.points)} onChange={e => editB(k, { points: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
              <span className="ctbonus__teams">
                {TEAMS.map(t => (
                  <label key={t.n}><input type="checkbox" checked={b.teams.includes(t.n)} onChange={e => editB(k, { teams: e.target.checked ? [...b.teams, t.n] : b.teams.filter(x => x !== t.n) })} /> ทีม {t.n}</label>
                ))}
              </span>
              <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => { setBonuses(x => x.filter((_, j) => j !== k)); setDirty(true); }}>ลบ</button>
            </div>
          ))}
        </div>
        <div className="arow">
          <button type="button" className="abtn abtn--ghost" disabled={bonuses.length >= 20} onClick={() => { setBonuses(x => [...x, { id: "", label: "ภารกิจใหม่", points: 10, teams: [] }]); setDirty(true); }}>+ เพิ่มภารกิจโบนัส</button>
          <button type="button" className="abtn" disabled={!!busy || !dirty} onClick={() => void save({ votePoints: Number(pts), bonuses, rules }, "บันทึกกติกาและคะแนนแล้ว")}>{dirty ? "บันทึกกติกาและคะแนน" : "บันทึกแล้ว"}</button>
          {dirty ? <button type="button" className="abtn abtn--ghost" onClick={() => take(c)}>ยกเลิกการแก้ไข</button> : null}
        </div>
        <div className="arow">
          {c.rulesOpen
            ? <button type="button" className="abtn abtn--ghost" disabled={!!busy} onClick={() => confirm("ซ่อนกติกาและคะแนนพิเศษอีกครั้ง?") && void save({ rulesOpen: false }, "ซ่อนกติกาแล้ว")}>ซ่อนกติกา</button>
            : <button type="button" className="abtn abtn--pink" disabled={!!busy || dirty} title={dirty ? "บันทึกก่อน" : undefined} onClick={() => confirm("เปิดเผยกติกาและคะแนนพิเศษให้ทุกคนเห็น (หน้ากิจกรรม, /chudthai, หน้าโพล)?") && void save({ rulesOpen: true }, "เปิดเผยกติกาแล้ว")}>เปิดเผยกติกา + คะแนนพิเศษ</button>}
          <span className="muted">สถานะ: {c.rulesOpen ? "ทุกคนเห็นกติกาแล้ว" : "ยังเป็นความลับ"}</span>
        </div>
        <div className="arow">
          <label className="ctadm__win"><input type="checkbox" checked={c.showScores} disabled={!!busy} onChange={e => void save({ showScores: e.target.checked }, e.target.checked ? "แสดงคะแนนให้คนในงานแล้ว" : "ซ่อนคะแนนแล้ว")} /> แสดงคะแนนให้คนในงานเห็น (ใต้รูปแต่ละทีม หลังประกาศรูปแล้ว)</label>
        </div>

        <div className="arow">
          <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => setShowVoters(x => !x)}>{showVoters ? "ซ่อนรายชื่อผู้โหวต" : `ดูรายชื่อผู้โหวต (${c.votes.length})`}</button>
        </div>
        {showVoters ? (
          <table className="atable">
            <thead><tr><th>เวลา</th><th>ชื่อเล่น</th><th>หน่วยงาน</th><th>โหวตให้</th></tr></thead>
            <tbody>{c.votes.map((v, k) => <tr key={k}><td>{when(v.at)}</td><td>{v.name}</td><td>{v.unit}</td><td>ทีม {v.team}</td></tr>)}</tbody>
          </table>
        ) : null}
      </section>

      <section className="acard danger">
        <h3>ล้างผลโหวต Chud Thai</h3>
        <p className="muted">ลบโหวตทั้งหมดจากหน้าโพล (รูปและการตั้งค่าคะแนนยังอยู่) บันทึกลง Audit Log</p>
        <div className="arow">
          <label className="afield"><span>เหตุผล</span><input value={reason} onChange={e => setReason(e.target.value)} /></label>
          <label className="afield"><span>พิมพ์ RESET เพื่อยืนยัน</span><input value={confirmText} onChange={e => setConfirmText(e.target.value)} /></label>
          <button type="button" className="abtn abtn--danger" disabled={!!busy || confirmText !== "RESET" || !reason.trim()} onClick={async () => {
            setBusy("clear");
            try { take(await api<CTState>("/api/admin/chudthai", { json: { action: "clearVotes", confirm: confirmText, reason } }), dirty); say("ล้างโหวตแล้ว"); setConfirmText(""); setReason(""); }
            catch (e) { say(e instanceof Error ? e.message : "ไม่สำเร็จ", true); }
            finally { setBusy(null); }
          }}>ล้างโหวตทั้งหมด</button>
        </div>
      </section>
    </>
  );
}
