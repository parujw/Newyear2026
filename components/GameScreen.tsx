"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { TEAMS } from "@/lib/teams";
import { api, ApiError, fullName, type PublicMember } from "./api";
import { Portrait } from "./Art";
import { Goat } from "./Goat";
import { Confetti, type ConfettiHandle } from "./Confetti";
import { sfx } from "./sound";
import { LiveGoat } from "./ui";
import { proofSlides, type Proof } from "@/lib/goatproof";

type Result = { tally: { id: string; votes: number }[]; goats: { id: string; mission: string; votes: number; caught: boolean }[]; allCaught: boolean; winners: string[] };
type GameView = { phase: "off" | "playing" | "voting" | "revealed"; goatCount: number; players: string[]; seen: number; voted: number; result: Result | null; members: PublicMember[] };
type CT = { photos: Record<string, string>; winner: number | null; published: boolean; rules: string; votePoints: number; bonuses: { label: string; points: number }[]; scores: { team: number; votes: number; votePoints: number; bonus: number; total: number }[]; votes: { name: string; unit: string; team: number; at: string | null }[]; pollOpen: boolean };

// Chud Thai live board: votes coming in from other departments — who (name · department) voted for which
// team, and how many votes each team has so far. No points, bonuses or winner here (that comes later).
function LiveVotes({ ct }: { ct: CT }) {
  const total = ct.votes.length;
  const count = (n: number) => ct.votes.filter(v => v.team === n).length;
  const max = Math.max(1, ...TEAMS.map(t => count(t.n)));
  const units = [...new Set(ct.votes.map(v => v.unit))].map(u => [u, ct.votes.filter(v => v.unit === u).length] as const).sort((a, b) => b[1] - a[1]);
  const time = (at: string | null) => (at ? new Date(at).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }) : "");
  return (
    <div className="gs__live">
      <div className="gs__liveBoard">
        <p className="gs__liveTop"><span className={"gs__dot" + (ct.pollOpen ? " is-on" : "")} />{ct.pollOpen ? "กำลังโหวต · อัปเดตสด" : "ปิดโหวตแล้ว"} · ทั้งหมด <b>{total}</b> โหวต</p>
        {TEAMS.map(t => {
          const c = count(t.n); const src = ct.photos[String(t.n)];
          return (
            <div key={t.n} className="gs__liveRow" style={{ ["--team" as string]: t.color }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {src ? <img src={src} alt="" /> : <span className="gs__liveNo">{t.n}</span>}
              <div className="gs__liveName"><b>ทีม {t.n}</b><span>{t.name}</span>
                <div className="gs__liveTrack"><motion.i animate={{ width: (c / max) * 100 + "%" }} transition={{ type: "spring", stiffness: 120, damping: 18 }} /></div>
              </div>
              <motion.strong key={c} initial={{ scale: 1.6, color: "#fff" }} animate={{ scale: 1, color: t.color }}>{c}</motion.strong>
            </div>
          );
        })}
        {units.length ? <p className="gs__liveUnits">{units.map(([u, n]) => <span key={u}>{u} <b>{n}</b></span>)}</p> : null}
      </div>
      <div className="gs__feed">
        <h2>ใครโหวตให้ใคร</h2>
        {total ? (
          <ul>
            <AnimatePresence initial={false}>
              {ct.votes.slice(0, 12).map(v => {
                const t = TEAMS.find(x => x.n === v.team);
                return (
                  <motion.li key={v.unit + v.name} layout initial={{ opacity: 0, x: 60, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0 }} style={{ ["--team" as string]: t?.color ?? "#fff" }}>
                    <span className="gs__who"><b>{v.name}</b><small>{v.unit}</small></span>
                    <span className="gs__arrow">→</span>
                    <span className="gs__to">ทีม {v.team}</span>
                    <small className="gs__at">{time(v.at)}</small>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        ) : <p className="gs__sub">ยังไม่มีใครโหวต สแกน QR เพื่อร่วมโหวตได้เลย</p>}
        {total > 12 ? <p className="gs__more">และอีก {total - 12} คน</p> : null}
        {ct.pollOpen ? (
          <div className="gs__liveQr">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/api/qr?p=/pollchudthai" alt="QR โหวตชุดไทย" /><span>สแกนเพื่อร่วมโหวต<br /><b>/pollchudthai</b></span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// /game/screen — big screen for the organizers' laptop.
// → / Space: next reveal step · ← back · C: Chud Thai photos · F: full screen.
// /chudthai/screen opens straight on Chud Thai (start = "chud").
export default function GameScreen({ start = "game" }: { start?: "game" | "chud" }) {
  const [g, setG] = useState<GameView | null>(null);
  const [ct, setCt] = useState<CT | null>(null);
  const [err, setErr] = useState<number | null>(null);
  const [mode, setMode] = useState<"game" | "chud">(start);
  const [step, setStep] = useState(0);     // reveal: 0 = title, then slides[step - 1] (goat, its proof, …, outcome)
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [ctStep, setCtStep] = useState(0); // chud thai: 0 = rules, 1 = photos, 2 = live votes, 3 = scores, 4 = winner
  const boom = useRef<ConfettiHandle>(null);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api<GameView>("/api/admin/game"), api<CT>("/api/admin/chudthai")]);
      setG(a); setCt(b); setErr(null);
      if (a.phase === "revealed") api<{ items: Proof[] }>("/api/admin/goatproof").then(d => setProofs(d.items)).catch(() => {});
    } catch (e) { setErr(e instanceof ApiError ? e.status : 0); }
  }, []);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 2500); return () => clearInterval(t); }, [load]);

  const goats = g?.result?.goats ?? [];
  // Each goat's card, then the proof of their mission (photos / clips from Admin), then the outcome.
  type Slide = { kind: "goat"; k: number } | { kind: "proof"; k: number; items: Proof[] } | { kind: "end" };
  const slides: Slide[] = [
    ...goats.flatMap((x, i): Slide[] => [{ kind: "goat", k: i + 1 }, ...proofSlides(proofs.filter(p => p.member === x.id)).map(items => ({ kind: "proof" as const, k: i + 1, items }))]),
    { kind: "end" },
  ];
  const last = slides.length;
  const cur = step ? slides[step - 1] : null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === "f" || k === "F") { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); return; }
      if (k === "c" || k === "C") { setMode(m => (m === "chud" ? "game" : "chud")); setCtStep(0); sfx.whoosh(); return; }
      const fwd = k === "ArrowRight" || k === "PageDown" || k === " " || k === "Enter";
      const back = k === "ArrowLeft" || k === "PageUp";
      if (!fwd && !back) return;
      e.preventDefault();
      if (mode === "chud") {
        if (fwd && ctStep === 0) { setCtStep(1); sfx.whoosh(); }
        else if (fwd && ctStep === 1) { setCtStep(2); sfx.whoosh(); }
        else if (fwd && ctStep === 2) { setCtStep(3); sfx.drumroll(1); }
        else if (fwd && ctStep === 3 && ct?.winner) { setCtStep(4); sfx.fanfare(); boom.current?.burst({ ms: 4000 }); }
        if (back && ctStep > 0) setCtStep(ctStep - 1);
        return;
      }
      if (g?.phase !== "revealed") return;
      if (fwd && step < last) {
        const s = step + 1;
        setStep(s);
        const sl = slides[s - 1];
        if (sl.kind === "goat") { sfx.drumroll(1.2); setTimeout(() => (goats[sl.k - 1].caught ? sfx.boom() : sfx.chime()), 1200); }
        else if (sl.kind === "proof") { if (sl.items[0].kind === "miss") { sfx.whoosh(); setTimeout(() => sfx.boom(), 800); } else sfx.whoosh(); }
        else { sfx.fanfare(); boom.current?.burst({ ms: 5000 }); }
      }
      if (back && step > 0) setStep(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, ctStep, ct?.winner, g?.phase, step, last, goats, slides]);

  if (err === 401) return <main className="gs gs--msg"><b>หน้านี้สำหรับทีมจัดงาน</b><p>เปิดลิงก์ผู้ดูแลบนเครื่องนี้ก่อน แล้วกลับมาที่หน้านี้</p></main>;
  if (!g) return <main className="gs gs--msg"><p>{err !== null ? "โหลดไม่สำเร็จ กำลังลองใหม่…" : "กำลังโหลด…"}</p></main>;
  const byId = new Map(g.members.map(m => [m.id, m]));
  const n = g.players.length;

  return (
    <main className="gs" onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))}>
      <Confetti ref={boom} />
      {mode === "chud" ? (
        <section className="gs__chud">
          <h1>Mission 2 · Chud Thai</h1>
          {ctStep === 0 && ct ? (
            <div className="gs__rulesWrap">
            <motion.img className="gs__rulesArt" src="/art/chudthai-rules.jpg" alt="" initial={{ opacity: 0, rotate: -8, scale: 0.7 }} animate={{ opacity: 1, rotate: -3, scale: 1 }} transition={{ type: "spring", stiffness: 120, damping: 12 }} />
            <motion.div className="gs__rules" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
              <h2>กติกา</h2>
              <ul>{ct.rules.split("\n").filter(Boolean).map((l, k) => <motion.li key={k} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + k * 0.25 }}>{l}</motion.li>)}</ul>
              <p>โหวต 1 ครั้ง = <b>{ct.votePoints}</b> คะแนน</p>
              {ct.bonuses.length ? <>
                <h2>คะแนนพิเศษ</h2>
                <ul className="gs__bonus">{ct.bonuses.map((b, k) => <motion.li key={k} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1 + k * 0.4, type: "spring" }}>{b.label} <b>+{b.points}</b></motion.li>)}</ul>
              </> : null}
            </motion.div>
            </div>
          ) : ctStep === 2 && ct ? <LiveVotes ct={ct} /> : !ct || !Object.keys(ct.photos).length ? <p className="gs__sub">ยังไม่มีรูปทีม อัปโหลดในหน้าผู้ดูแล</p> : (
            <div className={"gs__teams" + (ctStep > 1 ? " is-final" : "")}>
              {TEAMS.map((t, i) => {
                const src = ct.photos[String(t.n)];
                const win = ctStep === 4 && ct.winner === t.n;
                const sc = ct.scores?.find(x => x.team === t.n);
                return (
                  <motion.figure key={t.n} className={"gs__team" + (win ? " is-win" : ctStep === 4 ? " is-dim" : "")} style={{ ["--team" as string]: t.color }}
                    initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0, scale: win ? 1.06 : 1 }} transition={{ delay: ctStep > 1 ? 0 : i * 0.25 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {src ? <img src={src} alt={"ทีม " + t.n} /> : <div className="gs__nophoto">ยังไม่มีรูป</div>}
                    <figcaption><b>ทีม {t.n}</b><span>{t.name}</span>{ctStep >= 3 && sc ? <motion.strong className="gs__pts" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3 + i * 0.35, type: "spring" }}>{sc.total} คะแนน<small>โหวต {sc.votes} = {sc.votePoints}{sc.bonus ? ` · โบนัส +${sc.bonus}` : ""}</small></motion.strong> : null}{win ? <em>ชนะเลิศ!</em> : null}</figcaption>
                  </motion.figure>
                );
              })}
            </div>
          )}
          <p className="gs__keys">{ctStep === 0 ? "→ ดูรูปทุกทีม · " : ctStep === 1 ? "→ ผลโหวตสด · " : ctStep === 2 ? "→ ดูคะแนน · " : ctStep === 3 && ct?.winner ? "→ ประกาศทีมชนะ · " : ""}C เกมจับแพะ</p>
        </section>
      ) : g.phase !== "revealed" ? (
        <section className="gs__wait">
          <LiveGoat size={170} hat="cap" mood="wink" moveKind="sway" />
          <h1>เกมจับแพะ</h1>
          {g.phase === "off" ? (
            <p className="gs__sub">มีแพะ {g.goatCount} ตัวกำลังจะแฝงตัวเข้ามา · เปิด <b>/game</b> บนมือถือเพื่อดูบทบาทลับของคุณ</p>
          ) : g.phase === "playing" ? (
            <>
              <p className="gs__sub">มี <b>แพะ {g.goatCount} ตัว</b> แฝงอยู่ในหมู่เรา {n} คน · แต่ละตัวมีภารกิจลับ</p>
              <Meter label="เปิดดูบทบาทแล้ว" a={g.seen} b={n} />
            </>
          ) : (
            <>
              <p className="gs__sub">เปิดโหวตแล้ว! สแกน QR เลือกผู้ต้องสงสัย {g.goatCount} คน</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="gs__qr" src="/api/qr?p=/vote" alt="QR โหวตจับแพะ" />
              <Meter label="โหวตแล้ว" a={g.voted} b={n} />
            </>
          )}
          <p className="gs__rule">จับได้ครบ → ทุกคนยกเว้นแพะได้รางวัล · แพะรอด → แพะได้รางวัล</p>
        </section>
      ) : (
        <section className="gs__reveal">
          <AnimatePresence mode="wait">
            {step === 0 ? (
              <motion.div key="t" className="gs__wait" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                <Goat size={180} mood="wow" hat="party" />
                <h1>ใครคือแพะ?</h1>
                <p className="gs__sub">โหวตครบแล้ว {g.voted}/{n} คน · กด → เพื่อเฉลยทีละตัว</p>
              </motion.div>
            ) : cur?.kind === "goat" ? (
              <GoatCard key={"g" + step} k={cur.k} n={goats.length} x={goats[cur.k - 1]} m={byId.get(goats[cur.k - 1].id)} />
            ) : cur?.kind === "proof" ? (
              <ProofSlide key={"p" + step} items={cur.items} m={byId.get(goats[cur.k - 1].id)} />
            ) : (
              <motion.div key="end" className="gs__end" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}>
                <h1>{g.result!.allCaught ? "จับแพะได้ครบ!" : "แพะรอด!"}</h1>
                <p className="gs__sub">{g.result!.allCaught ? "รางวัลเป็นของทุกคน ยกเว้นแพะ" : "รางวัลเป็นของแพะที่รอด"} · {g.result!.winners.length} คน</p>
                <div className="gs__winners">
                  {g.result!.winners.map((id, i) => {
                    const m = byId.get(id);
                    return m ? (
                      <motion.div key={id} className="gs__winner" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 + i * 0.06 }}>
                        <Portrait art={m.art} photo={m.photo} alt={fullName(m)} className="portrait--sm" />
                        <span>{m.nickname}</span>
                      </motion.div>
                    ) : null;
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}
      <p className="gs__foot">→ ถัดไป · ← ย้อน · C Chud Thai · F เต็มจอ</p>
    </main>
  );
}

function Meter({ label, a, b }: { label: string; a: number; b: number }) {
  return (
    <div className="gs__meter">
      <div className="gs__bar"><i style={{ width: (b ? (a / b) * 100 : 0) + "%" }} /></div>
      <b>{label} {a}/{b}</b>
    </div>
  );
}

function GoatCard({ k, n, x, m }: { k: number; n: number; x: Result["goats"][number]; m?: PublicMember }) {
  return (
    <motion.div className={"gs__goat" + (x.caught ? " is-caught" : " is-free")} initial={{ opacity: 0, rotateY: 90 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
      <span className="gs__count">แพะตัวที่ {k}/{n}</span>
      {m ? <Portrait art={m.art} photo={m.photo} alt={fullName(m)} className="portrait--xl" /> : null}
      <h2>{m ? fullName(m) : "?"}</h2>
      <p className="gs__mission">ภารกิจลับ: {x.mission}</p>
      <motion.span className="gs__stamp" initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.2, type: "spring", stiffness: 300, damping: 14 }}>
        {x.caught ? `ถูกจับ! (${x.votes} โหวต)` : `รอด! (${x.votes} โหวต)`}
      </motion.span>
    </motion.div>
  );
}

// Proof of a goat's mission: the photos side by side, or the clip (plays with sound; click it to pause
// without moving on).
function ProofSlide({ items, m }: { items: Proof[]; m?: PublicMember }) {
  const video = items[0].kind === "video";
  if (items[0].kind === "miss") return (
    <motion.div className="gs__proof gs__proof--miss" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <p className="gs__proofHead">ภารกิจ · <b>{m ? m.nickname : "แพะ"}</b></p>
      {m ? <Portrait art={m.art} photo={m.photo} alt={fullName(m)} className="portrait--xl" /> : null}
      <h2>{items[0].caption}</h2>
      <motion.span className="gs__missStamp" initial={{ scale: 3, opacity: 0, rotate: -20 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ delay: 0.8, type: "spring", stiffness: 300, damping: 14 }}>พลาด!</motion.span>
    </motion.div>
  );
  return (
    <motion.div className="gs__proof" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 120, damping: 16 }}>
      <p className="gs__proofHead">หลักฐานภารกิจ · <b>{m ? m.nickname : "แพะ"}</b></p>
      {items[0].caption ? <h2>{items[0].caption}</h2> : null}
      <div className={"gs__proofMedia" + (video ? " is-video" : "")} data-n={items.length}>
        {video ? (
          <video src={items[0].url} autoPlay controls playsInline onClick={e => e.stopPropagation()} />
        ) : items.map((x, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <motion.img key={x.url} src={x.url} alt="" initial={{ opacity: 0, y: 40, rotate: i % 2 ? 4 : -4 }} animate={{ opacity: 1, y: 0, rotate: i % 2 ? 1.5 : -1.5 }} transition={{ delay: 0.3 + i * 0.5, type: "spring", stiffness: 110, damping: 13 }} />
        ))}
      </div>
    </motion.div>
  );
}
