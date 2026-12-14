"use client";
// /chudthai/result — the Chud Thai Award announcement on the big screen, Wrapped-style (organizers only).
// → steps through: title · each team's photo with the people who voted for it · the count, replayed vote by
// vote in the order they came in so teams overtake each other · bonus missions · the winner.
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TEAMS } from "@/lib/teams";
import { api, ApiError } from "./api";
import { Confetti, type ConfettiHandle } from "./Confetti";
import { sfx } from "./sound";

type Vote = { name: string; unit: string; team: number; at: string | null };
type CT = {
  photos: Record<string, string>; winner: number | null; votePoints: number;
  scores: { team: number; votes: number; votePoints: number; bonus: number; total: number; bonuses: { label: string; points: number }[] }[];
  votes: Vote[];
};
type Step = "title" | "photo" | "race" | "bonus" | "winner";

export default function ChudThaiResult() {
  const [live, setLive] = useState<CT | null>(null);
  const [snap, setSnap] = useState<CT | null>(null); // frozen once the count starts
  const [err, setErr] = useState<number | null>(null);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(0);   // votes counted so far in the race
  const [bonusN, setBonusN] = useState(0); // bonus awards added so far
  const boom = useRef<ConfettiHandle>(null);

  const load = useCallback(async () => {
    try { setLive(await api<CT>("/api/admin/chudthai")); setErr(null); }
    catch (e) { setErr(e instanceof ApiError ? e.status : 0); }
  }, []);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [load]);

  const d = snap ?? live;
  const teams = useMemo(() => TEAMS.filter(t => d?.photos[String(t.n)]), [d]);
  const steps = useMemo<{ kind: Step; team?: number }[]>(
    () => [{ kind: "title" }, ...teams.map(t => ({ kind: "photo" as const, team: t.n })), { kind: "race" }, { kind: "bonus" }, { kind: "winner" }],
    [teams],
  );
  const step = steps[Math.min(i, steps.length - 1)];

  // Votes oldest first: the race replays them in the order they came in.
  const order = useMemo(() => [...(d?.votes ?? [])].sort((a, b) => (a.at ?? "").localeCompare(b.at ?? "")), [d]);
  const awards = useMemo(() => (d?.scores ?? []).flatMap(s => s.bonuses.map(b => ({ team: s.team, ...b }))), [d]);
  const pts = useMemo(() => {
    const p = new Map<number, { votes: number; bonus: number }>(teams.map(t => [t.n, { votes: 0, bonus: 0 }]));
    for (const v of order.slice(0, shown)) { const x = p.get(v.team); if (x) x.votes++; }
    for (const a of awards.slice(0, bonusN)) { const x = p.get(a.team); if (x) x.bonus += a.points; }
    return p;
  }, [teams, order, shown, awards, bonusN]);
  const vp = d?.votePoints ?? 1;
  const total = (n: number) => { const x = pts.get(n)!; return x.votes * vp + x.bonus; };
  const ranked = [...teams].sort((a, b) => total(b.n) - total(a.n) || a.n - b.n);
  const final = (d?.scores ?? []).filter(s => teams.some(t => t.n === s.team)).sort((a, b) => b.total - a.total);
  // The top score wins; the winner picked in Admin only settles a tie at the top.
  const top = final.filter(s => s.total === final[0]?.total);
  const winner = top.length === 1 ? top[0].team : top.some(s => s.team === d?.winner) ? d!.winner : null;

  // Race: one vote at a time, the whole count in about 14 seconds.
  useEffect(() => {
    if (step.kind !== "race" || shown >= order.length) return;
    const ms = Math.max(90, Math.min(900, 14000 / Math.max(1, order.length)));
    const t = setTimeout(() => { setShown(s => s + 1); sfx.tick(shown); if (shown + 1 === order.length) setTimeout(() => sfx.chime(), 300); }, shown === 0 ? 1200 : ms);
    return () => clearTimeout(t);
  }, [step.kind, shown, order.length]);
  // Bonus: one award every 2 seconds.
  useEffect(() => {
    if (step.kind !== "bonus" || bonusN >= awards.length) return;
    const t = setTimeout(() => { setBonusN(n => n + 1); sfx.boom(); }, bonusN === 0 ? 1400 : 2200);
    return () => clearTimeout(t);
  }, [step.kind, bonusN, awards.length]);

  const go = useCallback((dir: 1 | -1) => {
    const n = Math.max(0, Math.min(steps.length - 1, i + dir));
    if (n === i) return;
    const k = steps[n].kind;
    if (dir === 1) {
      if (k === "race") { setSnap(live); setShown(0); setBonusN(0); sfx.drumroll(1.2); }
      else if (k === "bonus") { setShown(order.length); sfx.whoosh(); }
      else if (k === "winner") { setShown(order.length); setBonusN(awards.length); sfx.drumroll(1.6); setTimeout(() => { sfx.fanfare(); boom.current?.burst({ ms: 6000 }); }, 1700); }
      else sfx.whoosh();
    } else if (steps[n].kind !== "race" && steps[n].kind !== "bonus" && n < steps.findIndex(s => s.kind === "race")) setSnap(null);
    setI(n);
  }, [i, steps, live, order.length, awards.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === "f" || k === "F") { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); return; }
      if (k === "ArrowRight" || k === "PageDown" || k === " " || k === "Enter") { e.preventDefault(); go(1); }
      if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  if (err === 401) return <main className="gs gs--msg"><b>หน้านี้สำหรับทีมจัดงาน</b><p>เปิดลิงก์ผู้ดูแลบนเครื่องนี้ก่อน แล้วกลับมาที่หน้านี้</p></main>;
  if (!d) return <main className="gs gs--msg"><p>{err !== null ? "โหลดไม่สำเร็จ กำลังลองใหม่…" : "กำลังโหลด…"}</p></main>;
  if (!teams.length) return <main className="gs gs--msg"><b>ยังไม่มีรูปทีม</b><p>อัปโหลดรูปทีมในหน้าผู้ดูแล → Chud Thai</p></main>;

  const tOf = (n: number) => TEAMS.find(t => t.n === n)!;
  const max = Math.max(1, ...teams.map(t => total(t.n)));
  const cur = step.kind === "race" ? order[shown - 1] : null;
  const award = step.kind === "bonus" ? awards[bonusN - 1] : null;

  return (
    <main className="cr" onClick={() => go(1)}>
      <Confetti ref={boom} />
      <AnimatePresence mode="wait">
        {step.kind === "title" ? (
          <motion.section key="title" className="cr__title" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -40 }}>
            <motion.p className="cr__kicker" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>Mission 2 · ณ วัดอรุณ</motion.p>
            <h1>ประกาศผล<br /><span>Chud Thai Award</span></h1>
            <motion.p className="cr__sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>{teams.length} ทีม · {d.votes.length} เสียงโหวตจากหน่วยงานอื่น</motion.p>
            <div className="cr__strip">
              {teams.map((t, k) => (
                // eslint-disable-next-line @next/next/no-img-element
                <motion.img key={t.n} src={d.photos[String(t.n)]} alt="" style={{ borderColor: t.color }} initial={{ opacity: 0, y: 60, rotate: (k % 2 ? 6 : -6) }} animate={{ opacity: 1, y: 0, rotate: (k % 2 ? 3 : -3) }} transition={{ delay: 1 + k * 0.2, type: "spring", stiffness: 120, damping: 12 }} />
              ))}
            </div>
          </motion.section>
        ) : step.kind === "photo" ? (
          <PhotoSlide key={"p" + step.team} t={tOf(step.team!)} src={d.photos[String(step.team)]} votes={order.filter(v => v.team === step.team)} />
        ) : step.kind === "winner" ? (
          <motion.section key="win" className="cr__win" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {winner ? (() => {
              const t = tOf(winner); const s = final.find(x => x.team === winner);
              return (
                <>
                  <motion.p className="cr__kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }}>Chud Thai Award 2026 · ชนะเลิศ</motion.p>
                  <motion.div className="cr__winPhoto" style={{ ["--team" as string]: t.color }} initial={{ scale: 0.3, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: 1.7, type: "spring", stiffness: 90, damping: 11 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.photos[String(winner)]} alt={"ทีม " + winner} />
                  </motion.div>
                  <motion.h1 style={{ color: t.color }} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.3 }}>ทีม {t.n}</motion.h1>
                  <motion.p className="cr__winName" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.6 }}>{t.name}</motion.p>
                  {s ? <motion.p className="cr__winPts" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 3, type: "spring" }}><b>{s.total}</b> คะแนน</motion.p> : null}
                </>
              );
            })() : (
              <>
                <h1 className="cr__tie">เสมอกัน!</h1>
                <p className="cr__sub">เลือกทีมชนะในหน้าผู้ดูแล → Chud Thai แล้วกด → อีกครั้ง</p>
              </>
            )}
          </motion.section>
        ) : (
          <motion.section key="race" className="cr__race" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <h2>{step.kind === "race" ? "นับคะแนนโหวต" : "คะแนนภารกิจพิเศษ"}</h2>
            <p className="cr__count">
              {step.kind === "race"
                ? <>นับแล้ว <b>{shown}</b> / {order.length} เสียง · เสียงละ {vp} คะแนน</>
                : awards.length ? <>ภารกิจพิเศษ <b>{bonusN}</b> / {awards.length}</> : <>ไม่มีคะแนนพิเศษ</>}
            </p>
            <div className="cr__board">
              {ranked.map((t, k) => {
                const v = total(t.n);
                const lead = k === 0 && v > 0 && (ranked.length < 2 || v > total(ranked[1].n));
                return (
                  <motion.div key={t.n} layout transition={{ layout: { type: "spring", stiffness: 260, damping: 26 } }} className={"cr__row" + (lead ? " is-lead" : "")} style={{ ["--team" as string]: t.color }}>
                    <span className="cr__rank">{k + 1}</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.photos[String(t.n)]} alt="" />
                    <div className="cr__bar">
                      <motion.i animate={{ width: Math.max(2, (v / max) * 100) + "%" }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
                      <span className="cr__label">ทีม {t.n} · {t.name}</span>
                    </div>
                    <motion.strong key={v} initial={{ scale: 1.5 }} animate={{ scale: 1 }}>{v}</motion.strong>
                  </motion.div>
                );
              })}
            </div>
            <div className="cr__ticker">
              <AnimatePresence mode="popLayout">
                {cur ? (
                  <motion.p key={"v" + shown} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} style={{ ["--team" as string]: tOf(cur.team).color }}>
                    {cur.name} <small>{cur.unit}</small> → <b>ทีม {cur.team}</b>
                  </motion.p>
                ) : award ? (
                  <motion.p key={"b" + bonusN} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} style={{ ["--team" as string]: tOf(award.team).color }}>
                    <b>ทีม {award.team}</b> · {award.label} <b>+{award.points}</b>
                  </motion.p>
                ) : step.kind === "race" && shown >= order.length ? (
                  <motion.p key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>นับครบแล้ว! กด → ต่อ</motion.p>
                ) : null}
              </AnimatePresence>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      <p className="cr__foot">→ ถัดไป · ← ย้อน · F เต็มจอ</p>
    </main>
  );
}

function PhotoSlide({ t, src, votes }: { t: (typeof TEAMS)[number]; src: string; votes: Vote[] }) {
  return (
    <motion.section className="cr__photo" style={{ ["--team" as string]: t.color }} initial={{ opacity: 0, x: 80 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -80 }} transition={{ type: "spring", stiffness: 90, damping: 18 }}>
      <motion.div className="cr__frame" initial={{ scale: 0.85, rotate: -4 }} animate={{ scale: 1, rotate: -1.5 }} transition={{ type: "spring", stiffness: 80, damping: 12 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={"ทีม " + t.n} />
      </motion.div>
      <div className="cr__side">
        <motion.p className="cr__kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>ผลงานทีม</motion.p>
        <motion.h2 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>ทีม {t.n}</motion.h2>
        <motion.p className="cr__name" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>{t.name}</motion.p>
        {votes.length ? (
          <>
            <motion.p className="cr__fans" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>เสียงเชียร์จาก</motion.p>
            <ul className="cr__chips">
              {votes.slice(0, 24).map((v, k) => (
                <motion.li key={v.unit + v.name} initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.2 + k * 0.12, type: "spring" }}>{v.name} <small>{v.unit}</small></motion.li>
              ))}
              {votes.length > 24 ? <li>+{votes.length - 24} คน</li> : null}
            </ul>
          </>
        ) : null}
      </div>
    </motion.section>
  );
}
