"use client";
// /pollview — everyone follows the Chud Thai poll live on their phone: votes per team (big), who voted
// for which team, votes per department. No points or winner: those come on the big screen.
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

type Live = {
  open: boolean; total: number;
  teams: { n: number; name: string; color: string; photo: string | null; votes: number }[];
  units: { unit: string; votes: number }[];
  votes: { name: string; unit: string; team: number; at: string | null }[];
};
const time = (at: string | null) => (at ? new Date(at).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" }) : "");

export default function PollView() {
  const [d, setD] = useState<Live | null>(null);
  const [err, setErr] = useState(false);
  const [all, setAll] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () => fetch("/api/poll/chudthai/live", { cache: "no-store" }).then(r => r.json()).then(j => { if (!stop) { setD(j); setErr(false); } }).catch(() => setErr(true));
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 10000);
    return () => { stop = true; clearInterval(t); };
  }, []);
  if (!d) return <main className="pv"><p className="pv__wait">{err ? "โหลดไม่สำเร็จ กำลังลองใหม่…" : "กำลังโหลด…"}</p></main>;
  const max = Math.max(1, ...d.teams.map(t => t.votes));
  const shown = all ? d.votes : d.votes.slice(0, 15);
  return (
    <main className="pv">
      <header className="pv__head">
        <p className="pv__live"><span className={"pv__dot" + (d.open ? " is-on" : "")} />{d.open ? "LIVE · อัปเดตทุก 3 วินาที" : "ปิดโหวตแล้ว · รอประกาศผลบนจอใหญ่"}</p>
        <h1>ลุ้นผลโหวต<br />Chud Thai</h1>
        <p className="pv__total">โหวตแล้ว <motion.b key={d.total} initial={{ scale: 1.5 }} animate={{ scale: 1 }}>{d.total}</motion.b> คน</p>
        {d.open ? <a className="pv__go" href="/pollchudthai">ยังไม่ได้โหวต? ไปโหวตเลย →</a> : null}
      </header>

      <section className="pv__teams">
        {d.teams.map(t => (
          <motion.article key={t.n} layout className="pv__team" style={{ ["--team" as string]: t.color }}>
            <button type="button" className="pv__photo" onClick={() => t.photo && setZoom(t.photo)} aria-label={`ดูรูปทีม ${t.n}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {t.photo ? <img src={t.photo} alt="" /> : <span>{t.n}</span>}
            </button>
            <div className="pv__info">
              <b>ทีม {t.n}</b>
              <small>{t.name}</small>
              <div className="pv__track"><motion.i animate={{ width: (t.votes / max) * 100 + "%" }} transition={{ type: "spring", stiffness: 120, damping: 18 }} /></div>
            </div>
            <motion.strong key={t.votes} initial={{ scale: 1.7 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}>{t.votes}</motion.strong>
          </motion.article>
        ))}
      </section>

      {d.units.length ? <p className="pv__units">{d.units.map(u => <span key={u.unit}>{u.unit} <b>{u.votes}</b></span>)}</p> : null}

      <section className="pv__feed">
        <h2>ใครโหวตให้ใคร</h2>
        {d.votes.length ? (
          <ul>
            <AnimatePresence initial={false}>
              {shown.map(v => {
                const t = d.teams.find(x => x.n === v.team);
                return (
                  <motion.li key={v.unit + "|" + v.name} layout initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} style={{ ["--team" as string]: t?.color ?? "#fff" }}>
                    <span className="pv__who"><b>{v.name}</b><small>{v.unit}</small></span>
                    <span className="pv__to">→ ทีม {v.team}</span>
                    <small className="pv__at">{time(v.at)}</small>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        ) : <p className="pv__wait">ยังไม่มีใครโหวต</p>}
        {d.votes.length > 15 ? <button type="button" className="pv__more" onClick={() => setAll(a => !a)}>{all ? "ย่อ" : `ดูทั้งหมด ${d.votes.length} คน`}</button> : null}
      </section>
      <p className="pv__note">นับเฉพาะจำนวนโหวต · คะแนนพิเศษและทีมชนะ ประกาศบนจอใหญ่</p>

      {zoom ? (
        <div className="pv__zoom" onClick={() => setZoom(null)} role="dialog" aria-modal="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" />
        </div>
      ) : null}
    </main>
  );
}
