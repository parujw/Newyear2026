"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Forfeit, Hide, Prize } from "@/lib/luckydraw";
import { DEFAULT_BGM_LOOP_SEC, DEFAULT_SOUND_FILES } from "@/lib/wrapped";
import { api, type PublicMember } from "./api";
import { Confetti, type ConfettiHandle } from "./Confetti";
import { setSound as setSfx, sfx } from "./sound";
import { setSoundEnabled, startMusic, unlock, type Music } from "./wrapSound";

// Admin → Lucky Draw → หมายเหตุ holds who presents the prize: "มอบโดย …" on the screen.
const giver = (note: string) => (/^\s*(มอบ|ผู้มอบ)/.test(note) ? note.trim() : "มอบโดย " + note.trim());

type Member = PublicMember & { rsvp: "yes" | "no" | null };
type View = { prizes: Prize[]; excluded: string[]; forfeits: Forfeit[]; hide: Hide; pool: string[]; current: string | null; members: Member[]; winner?: string | null; music?: string | null };
type Phase = "idle" | "spinning" | "reveal" | "confirm";

const SPIN_MIN_MS = 2300;   // spin at full speed at least this long
const TOP_SPEED = 22;       // names per second
const ROWS = 5;             // names visible in the window (the middle one wins)

const face = (m?: Member) => (m ? m.art ?? m.photo : null);
const baht = (n: number | null) => (n === null ? "" : "฿" + n.toLocaleString("en-US", { maximumFractionDigits: 2 }));
const mod = (a: number, n: number) => ((a % n) + n) % n;
function shuffled<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

// Lucky draw on the big screen. One button runs the whole show, so a presentation clicker works:
//   → / PageDown / Space / Enter: start the spin · after the reveal: the winner takes the prize, next prize
//   ← / PageUp: the winner gives the prize up (press ← again to confirm, → to cancel), then redraw
//   F full screen · M all sound · B music · L prize list · R who is in the bowl for the next spins
export default function LuckyDraw() {
  const [data, setData] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [winner, setWinner] = useState<string | null>(null);
  const [reel, setReel] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [sound, setSound] = useState(true);
  const [music, setMusic] = useState(true);
  const [showList, setShowList] = useState(false); // the prize summary is for the end; L shows it any time
  const [showBowl, setShowBowl] = useState(false); // R: choose who is in the bowl for the next spins
  const busy = useRef(false);
  const conf = useRef<ConfettiHandle>(null);
  const musicRef = useRef<Music | null>(null);
  const mode = useRef<{ k: "idle" } | { k: "hold" } | { k: "spin"; t0: number } | { k: "land"; from: number; to: number; t0: number; dur: number; done: () => void }>({ k: "idle" });
  const posRef = useRef(0);
  const lastTick = useRef({ row: 0, at: 0 });

  const say = (t: string) => { setToast(t); setTimeout(() => setToast(null), 4500); };
  const load = useCallback(async () => {
    try { const d = await api<View>("/api/admin/luckydraw"); setData(d); setErr(null); return d; }
    catch (e) { setErr(e instanceof Error ? e.message : "โหลดไม่สำเร็จ"); return null; }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const byId = useMemo(() => new Map((data?.members ?? []).map(m => [m.id, m])), [data]);
  useEffect(() => { document.querySelector(".ld__li.is-cur")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [data?.current]);
  const prize = data?.prizes.find(p => p.id === data.current) ?? null;
  const prizeNo = prize && data ? data.prizes.indexOf(prize) + 1 : 0;

  // After a reload in the middle of a reveal, show that reveal again (no new spin).
  useEffect(() => {
    if (!data || phase !== "idle") return;
    if (prize?.status === "drawn" && prize.winner) { mode.current = { k: "hold" }; setWinner(prize.winner); setPhase("reveal"); }
  }, [data, prize, phase]);

  // The names on the reel: everyone still in the draw, in a random order, refreshed while idle.
  const poolKey = data?.pool.join(",") ?? "";
  useEffect(() => {
    if (phase !== "idle" || !data) return;
    const p = data.pool.length ? data.pool : data.members.map(m => m.id);
    setReel(shuffled(p.length === 1 ? [p[0], p[0], p[0]] : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolKey, phase === "idle"]);

  // Keep the screen in step with edits made in Admin while nothing is happening.
  useEffect(() => {
    if (phase !== "idle") return;
    const t = setInterval(() => { if (!busy.current) void load(); }, 8000);
    return () => clearInterval(t);
  }, [phase, load]);

  // Reel motion: a slow drift while idle, full speed while spinning, then an ease-out onto the winner.
  useEffect(() => {
    let raf = 0; let prev = performance.now();
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000); prev = t;
      const m = mode.current;
      let p = posRef.current;
      if (m.k === "hold") { /* stays on the winner until the decision */ }
      else if (m.k === "idle") p += dt * 0.6;
      else if (m.k === "spin") p += dt * TOP_SPEED * Math.min(1, (t - m.t0) / 500);
      else {
        const e = Math.min(1, (t - m.t0) / m.dur);
        p = m.from + (m.to - m.from) * (1 - Math.pow(1 - e, 3));
        if (e >= 1) { p = m.to; const done = m.done; mode.current = { k: "hold" }; posRef.current = p; done(); }
      }
      posRef.current = p;
      const row = Math.round(p);
      if (row !== lastTick.current.row && (m.k === "spin" || m.k === "land") && t - lastTick.current.at > 45) { sfx.tick(row); lastTick.current = { row, at: t }; }
      setPos(p);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Music for the whole draw; quieter during the fanfare.
  useEffect(() => { setSoundEnabled(sound); setSfx(sound); }, [sound]);
  useEffect(() => {
    const go = () => unlock();
    window.addEventListener("pointerdown", go); window.addEventListener("keydown", go);
    return () => { window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
  }, []);
  // The Lucky Draw song (Admin → Lucky Draw, e.g. the whole Skibidi song), else the Wrapped song; whole song looped.
  const [bgm, setBgm] = useState<{ url: string | null; vol: number } | null>(null);
  useEffect(() => {
    fetch("/api/wrapped", { cache: "no-store", credentials: "same-origin" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setBgm({ url: d?.sounds?.bgm ?? null, vol: d?.sounds?.vol ?? 35 }))
      .catch(() => setBgm({ url: null, vol: 35 }));
  }, []);
  const song = data ? data.music ?? bgm?.url ?? null : undefined;
  useEffect(() => {
    if (!sound || !music || !bgm || song === undefined) return;
    let cancelled = false; let m: Music | null = null;
    const vol = Math.max(10, Math.round(bgm.vol * 0.8));
    (song ? startMusic(song, vol) : Promise.reject(new Error("none")))
      .catch(() => startMusic(DEFAULT_SOUND_FILES.bgm, 28, DEFAULT_BGM_LOOP_SEC))
      .then(x => { if (cancelled) x?.stop(); else { m = x; musicRef.current = x; } })
      .catch(() => {});
    return () => { cancelled = true; m?.stop(); musicRef.current = null; };
  }, [sound, music, bgm, song]);

  const start = useCallback(async () => {
    if (!data || !prize || phase !== "idle" || busy.current) return;
    if (prize.status !== "ready") return;
    if (!data.pool.length) { say("ไม่มีรายชื่อเหลือให้สุ่มแล้ว (ดูที่ Admin → Lucky Draw)"); return; }
    busy.current = true;
    const names = reel;
    setPhase("spinning");
    musicRef.current?.duck(true);
    const t0 = performance.now();
    mode.current = { k: "spin", t0 };
    sfx.drumroll(4.2);
    try {
      const d = await api<View>("/api/admin/luckydraw", { json: { action: "spin", prizeId: prize.id } });
      const w = d.winner!;
      await new Promise(r => setTimeout(r, Math.max(0, SPIN_MIN_MS - (performance.now() - t0))));
      // land on the next copy of the winner at least ~18 names ahead, keeping the speed continuous
      let list = names;
      if (!list.includes(w)) { list = [...names, w]; setReel(list); }
      const from = posRef.current;
      let to = Math.ceil(from + 18);
      while (list[mod(to, list.length)] !== w) to++;
      const dur = (3 * (to - from) / TOP_SPEED) * 1000;
      await new Promise<void>(done => { mode.current = { k: "land", from, to, t0: performance.now(), dur, done }; });
      setData(d); setWinner(w); setPhase("reveal");
      sfx.boom(); setTimeout(() => sfx.fanfare(), 150);
      conf.current?.burst({ fireworks: true, ms: 4500 });
      setTimeout(() => musicRef.current?.duck(false), 3500);
    } catch (e) {
      mode.current = { k: "idle" };
      musicRef.current?.duck(false);
      setPhase("idle");
      say(e instanceof Error ? e.message : "สุ่มไม่สำเร็จ");
      void load();
    } finally { busy.current = false; }
  }, [data, prize, phase, reel, load]);

  const decide = useCallback(async (action: "claim" | "forfeit") => {
    if (!prize || busy.current) return;
    busy.current = true;
    try {
      const d = await api<View>("/api/admin/luckydraw", { json: { action, prizeId: prize.id } });
      setData(d); setWinner(null); setPhase("idle"); mode.current = { k: "idle" };
      if (action === "claim") sfx.chime(); else sfx.whoosh();
      const next = d.prizes.find(p => p.id === d.current);
      if (action === "claim" && !next) conf.current?.burst({ fireworks: true, ms: 6000 });
    } catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ"); void load(); }
    finally { busy.current = false; }
  }, [prize, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      const fwd = ["ArrowRight", "PageDown", " ", "Enter", "ArrowDown"].includes(k);
      const back = ["ArrowLeft", "PageUp", "Backspace", "ArrowUp"].includes(k);
      if (fwd || back) e.preventDefault();
      if (fwd) {
        if (phase === "idle") void start();
        else if (phase === "reveal") void decide("claim");
        else if (phase === "confirm") setPhase("reveal");
      } else if (back) {
        if (phase === "reveal") setPhase("confirm");
        else if (phase === "confirm") void decide("forfeit");
      } else if (k.toLowerCase() === "f") toggleFull();
      else if (k.toLowerCase() === "m") setSound(v => !v);
      else if (k.toLowerCase() === "b") setMusic(v => !v);
      else if (k.toLowerCase() === "l") setShowList(v => !v);
      else if (k.toLowerCase() === "r") setShowBowl(v => !v);
      else if (k === "Escape" && showBowl) setShowBowl(false);
      else if (k === "Escape" && phase === "confirm") setPhase("reveal");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, start, decide, showBowl]);

  // In / out of the bowl, any time except during a spin; the next spin uses the new list.
  const bowl = useCallback(async (json: Record<string, unknown>) => {
    if (busy.current) return;
    busy.current = true;
    try { setData(await api<View>("/api/admin/luckydraw", { json })); }
    catch (e) { say(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ"); }
    finally { busy.current = false; }
  }, []);

  if (err && !data) return <div className="ld ld--msg"><div><b>Lucky Draw</b><p>{err}</p><a href="/admin">ไปหน้า Admin</a></div></div>;
  if (!data) return <div className="ld ld--msg"><span className="spinner" aria-hidden /></div>;

  const claimed = data.prizes.filter(p => p.status === "claimed").length;
  const hideAmt = data.hide !== "none";
  const hideName = data.hide === "all";
  const w = winner ? byId.get(winner) : undefined;
  const redraw = prize ? data.forfeits.filter(f => f.prizeId === prize.id).length : 0;
  const base = Math.floor(pos);
  const rows = reel.length ? Array.from({ length: ROWS + 2 }, (_, j) => base - Math.floor(ROWS / 2) - 1 + j) : [];

  return (
    <div className={"ld ld--" + phase}>
      <div className="ld__bg" aria-hidden><span /><span /><span /></div>
      <Confetti ref={conf} />

      <header className="ld__top">
        <b className="ld__brand">Lucky Draw · ปีใหม่ พ. แพะ แบ๊ะๆ 2027</b>
        <span className="ld__count">แจกแล้ว {claimed} / {data.prizes.length} รางวัล · เหลือในโถ {data.pool.length} คน</span>
      </header>

      {prize ? (
        <>
          <AnimatePresence mode="wait">
            <motion.div key={prize.id + redraw} className="ld__prize" initial={{ opacity: 0, y: -30, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20 }} transition={{ type: "spring", stiffness: 200, damping: 18 }}>
              <span className="ld__no">รางวัลลำดับที่ {prizeNo} จาก {data.prizes.length}{redraw ? ` · สุ่มใหม่ครั้งที่ ${redraw}` : ""}</span>
              <h1>{hideName ? "รางวัลปริศนา" : prize.name + setOf(data.prizes, prize)}</h1>
              {hideAmt ? <p className="ld__amount ld__amount--secret" aria-label="เงินรางวัล เปิดเผยหลังได้ผู้โชคดี">฿ ? , ? ? ?</p>
                : prize.amount !== null ? <p className="ld__amount">{baht(prize.amount)}</p> : null}
              {prize.note ? <p className="ld__giver">{giver(prize.note)}</p> : null}
            </motion.div>
          </AnimatePresence>

          <div className="ld__machine">
            <div className="ld__marquee" aria-hidden>{Array.from({ length: 22 }, (_, k) => <i key={k} style={{ ["--k" as string]: k }} />)}</div>
            <div className="ld__cab">
              <div className="ld__window" aria-live="off">
                {rows.map(i => {
                  const m = byId.get(reel[mod(i, reel.length)]);
                  const off = i - pos;
                  const near = Math.abs(off) < 0.5;
                  return (
                    <div key={i} className={"ld__row" + (near && (phase === "reveal" || phase === "confirm") ? " is-mid" : "")} style={{ transform: `translateY(${off * 100}%)`, opacity: Math.max(0, 1 - Math.abs(off) * 0.28) }}>
                      <span className="ld__face">{face(m) ? <img src={face(m)!} alt="" /> : <i>{m?.nickname.slice(0, 1)}</i>}</span>
                      <b>{m?.nickname ?? ""}</b>
                    </div>
                  );
                })}
                <span className="ld__line" aria-hidden><i>▶</i><i>◀</i></span>
              </div>
              <button type="button" className="ld__lever" onClick={() => void start()} disabled={phase !== "idle"} aria-label="เริ่มหมุน"><span /></button>
            </div>
            <div className="ld__base">
              {phase === "idle" ? <button type="button" className="ld__go" onClick={() => void start()}>เริ่มหมุน <small>(กด → หรือคลิกเกอร์)</small></button> : null}
              {phase === "spinning" ? <span className="ld__go ld__go--wait">กำลังหมุน…</span> : null}
            </div>
          </div>
        </>
      ) : (
        <Finale data={data} byId={byId} />
      )}

      {showList ? <aside className="ld__list" aria-label="รายการรางวัล">
        {data.prizes.map((p, k) => {
          const m = p.winner ? byId.get(p.winner) : undefined;
          const open = p.status === "claimed";
          return (
            <div key={p.id} className={"ld__li" + (p.id === data.current ? " is-cur" : "") + (p.status === "claimed" ? " is-done" : "")}>
              <span className="ld__lino">{k + 1}</span>
              <span className="ld__liname">{hideName && !open ? "รางวัลปริศนา" : p.name}{p.amount !== null && (open || !hideAmt) ? <small>{baht(p.amount)}</small> : null}</span>
              <span className="ld__liwho">{p.status === "claimed" && m ? m.nickname : p.id === data.current ? "กำลังสุ่ม" : ""}{p.note ? <small>{giver(p.note)}</small> : null}</span>
            </div>
          );
        })}
      </aside> : null}

      <AnimatePresence>
        {(phase === "reveal" || phase === "confirm") && w && prize ? (
          <motion.div className="ld__win" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
            <motion.div className="ld__card" initial={{ scale: 0.4, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 14 }}>
              <p className="ld__wk">ผู้โชคดี</p>
              <span className="ld__wface">{face(w) ? <img src={face(w)!} alt="" /> : null}</span>
              <h2>{w.nickname}</h2>
              {w.character ? <p className="ld__wchar">{w.character}</p> : null}
              <motion.div className="ld__wprize" initial={{ opacity: 0, rotateX: 90, scale: 0.6 }} animate={{ opacity: 1, rotateX: 0, scale: 1 }}
                transition={{ delay: hideAmt ? 1.1 : 0.3, type: "spring", stiffness: 180, damping: 12 }}>
                <span>ได้รับ {prize.name}</span>
                {prize.amount !== null ? <b>{baht(prize.amount)}</b> : null}
                {prize.note ? <em className="ld__wgiver">{giver(prize.note)}</em> : null}
              </motion.div>
              {phase === "reveal" ? (
                <div className="ld__btns">
                  <button type="button" className="ld__btn ld__btn--no" onClick={() => setPhase("confirm")}>✕ สละสิทธิ์ <small>(←)</small></button>
                  <button type="button" className="ld__btn ld__btn--yes" onClick={() => void decide("claim")}>✓ รับรางวัล <small>(→)</small></button>
                </div>
              ) : (
                <div className="ld__confirm">
                  <p>ยืนยันว่า <b>{w.nickname}</b> สละสิทธิ์? รางวัลนี้จะสุ่มใหม่ และ {w.nickname} จะไม่อยู่ในรอบต่อไป</p>
                  <div className="ld__btns">
                    <button type="button" className="ld__btn" onClick={() => setPhase("reveal")}>ยกเลิก <small>(→)</small></button>
                    <button type="button" className="ld__btn ld__btn--no" onClick={() => void decide("forfeit")}>ยืนยันสละสิทธิ์ <small>(← อีกครั้ง)</small></button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <nav className="ld__ctl" aria-label="ควบคุม">
        <button type="button" className={sound ? "is-on" : ""} onClick={() => setSound(v => !v)} title="เสียงทั้งหมด (M)">{sound ? "เสียง: เปิด" : "เสียง: ปิด"}</button>
        <button type="button" className={music && sound ? "is-on" : ""} disabled={!sound} onClick={() => setMusic(v => !v)} title="เพลง (B)">{music ? "♫ เพลง: เปิด" : "♫ เพลง: ปิด"}</button>
        <button type="button" className={showList ? "is-on" : ""} onClick={() => setShowList(v => !v)} title="รายการรางวัล (L)">รายการ</button>
        <button type="button" className={showBowl ? "is-on" : ""} onClick={() => setShowBowl(v => !v)} title="เลือกคนที่จะสุ่มรอบถัดไป (R)">รายชื่อในโถ ({data.pool.length})</button>
        <button type="button" onClick={toggleFull} title="เต็มจอ (F)">เต็มจอ</button>
        <a href="/admin">Admin</a>
      </nav>
      {showBowl ? <Bowl data={data} spinning={phase === "spinning"} act={bowl} close={() => setShowBowl(false)} /> : null}
      {toast ? <div className="ld__toast" role="status">{toast}</div> : null}
    </div>
  );
}

// Who goes into the next spins: tap a name to take them out or put them back. Winners are out already
// (one prize each); people who gave a prize up can be put back in here.
function Bowl({ data, spinning, act, close }: { data: View; spinning: boolean; act: (json: Record<string, unknown>) => void; close: () => void }) {
  const won = new Map(data.prizes.flatMap(p => (p.winner ? [[p.winner, p.name] as const] : [])));
  const gaveUp = new Set(data.forfeits.map(f => f.memberId));
  const out = data.members.filter(m => data.excluded.includes(m.id)).map(m => m.id);
  const no = data.members.filter(m => m.rsvp === "no" && !data.excluded.includes(m.id) && !won.has(m.id)).map(m => m.id);
  return (
    <aside className="ld__bowl" aria-label="รายชื่อในโถ">
      <div className="ld__bowlhead">
        <b>รายชื่อในโถ · สุ่มรอบถัดไป <span>{data.pool.length} คน</span></b>
        <button type="button" onClick={close} aria-label="ปิด">✕</button>
      </div>
      <p className="ld__bowlhint">{spinning ? "กำลังหมุนอยู่ แก้ได้หลังหมุนเสร็จ" : "แตะชื่อเพื่อเอาออก / ใส่กลับ มีผลกับการหมุนครั้งถัดไปทันที"}</p>
      <div className="ld__bowlbtns">
        <button type="button" disabled={spinning || !out.length} onClick={() => act({ action: "pool", ids: out, in: true })}>ใส่ทุกคน</button>
        <button type="button" disabled={spinning || !no.length} onClick={() => act({ action: "pool", ids: no, in: false })}>เอาคนที่ไม่มาออก{no.length ? ` (${no.length})` : ""}</button>
      </div>
      <div className="ld__chips">
        {data.members.map(m => {
          const prize = won.get(m.id);
          const quit = !prize && gaveUp.has(m.id);
          const inBowl = data.pool.includes(m.id);
          const state = prize ? "won" : quit ? "quit" : inBowl ? "in" : "out";
          return (
            <button key={m.id} type="button" className={"ld__chip is-" + state} disabled={spinning || !!prize} aria-pressed={inBowl}
              title={prize ? `ได้ ${prize} แล้ว` : quit ? "สละสิทธิ์ แตะเพื่อคืนสิทธิ์" : inBowl ? "แตะเพื่อเอาออก" : "แตะเพื่อใส่กลับ"}
              onClick={() => act(quit ? { action: "restore", memberId: m.id } : { action: "pool", ids: [m.id], in: !inBowl })}>
              <span className="ld__face">{face(m) ? <img src={face(m)!} alt="" /> : <i>{m.nickname.slice(0, 1)}</i>}</span>
              <b>{m.nickname}</b>
              <small>{prize ? "✓ " + prize : quit ? "✕ สละสิทธิ์" : inBowl ? "อยู่ในโถ" : "ไม่สุ่ม"}</small>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function Finale({ data, byId }: { data: View; byId: Map<string, Member> }) {
  if (!data.prizes.length) return <div className="ld__prize"><h1>ยังไม่มีรางวัล</h1><p className="ld__note">เพิ่มรางวัลได้ที่ Admin → Lucky Draw</p></div>;
  return (
    <motion.div className="ld__finale" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
      <h1>ผู้โชคดีทั้งหมด</h1>
      {(() => { const t = data.prizes.reduce((s, p) => s + (p.status === "claimed" && p.amount ? p.amount : 0), 0); return t ? <p className="ld__note">เงินรางวัลรวม {baht(t)} · {data.prizes.filter(p => p.status === "claimed").length} รางวัล</p> : null; })()}
      <div className="ld__grid">
        {data.prizes.map((p, k) => {
          const m = p.winner ? byId.get(p.winner) : undefined;
          return (
            <motion.div key={p.id} className="ld__gi" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + k * 0.06 }}>
              <span className="ld__face">{face(m) ? <img src={face(m)!} alt="" /> : null}</span>
              <b>{m?.nickname ?? "—"}</b>
              <small>{p.name}{p.amount !== null ? " · " + baht(p.amount) : ""}</small>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

// "(2/4)" when several prizes share a name, e.g. four of รางวัลที่ 5.
function setOf(all: Prize[], p: Prize): string {
  const same = all.filter(x => x.name === p.name);
  return same.length > 1 ? ` (${same.indexOf(p) + 1}/${same.length})` : "";
}

function toggleFull() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}
