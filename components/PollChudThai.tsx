"use client";
import { useEffect, useState } from "react";
import { api, type ChudThaiRules } from "./api";
import { RulesBox } from "./ChudThaiGallery";
import { LiveGoat } from "./ui";

type Team = { n: number; name: string; color: string; photo: string };
type Poll = { open: boolean; units: string[]; teams: Team[]; rules: ChudThaiRules | null };

// /pollchudthai — other departments vote for the best Chud Thai team photo.
// Name + department are required; the same person voting again changes their vote.
export default function PollChudThai() {
  const [p, setP] = useState<Poll | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [team, setTeam] = useState<number | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [asked, setAsked] = useState(false); // name + department confirmed in the pop-up

  useEffect(() => {
    api<Poll>("/api/poll/chudthai").then(setP).catch(e => setErr(e instanceof Error ? e.message : "โหลดไม่สำเร็จ"));
    try { const s = JSON.parse(localStorage.getItem("pgoat:poll") || "{}"); if (s.name) setName(s.name); if (s.unit) setUnit(s.unit); } catch {}
  }, []);

  const submit = async () => {
    setBusy(true); setErr("");
    try {
      await api("/api/poll/chudthai", { json: { name, unit, team } });
      try { localStorage.setItem("pgoat:poll", JSON.stringify({ name, unit })); } catch {}
      setDone(team);
    } catch (e) { setErr(e instanceof Error ? e.message : "ส่งไม่สำเร็จ"); }
    finally { setBusy(false); }
  };

  if (!p) return <main className="poll poll--msg"><p>{err || "กำลังโหลด…"}</p></main>;
  const picked = p.teams.find(t => t.n === done);

  return (
    <main className="poll">
      <header className="poll__head">
        <LiveGoat size={64} hat="crown" mood="laugh" moveKind="sway" />
        <div>
          <span className="poll__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · บขย.</span>
          <h1>โหวตชุดไทย<br />ทีมไหนปังสุด</h1>
        </div>
      </header>

      {p.rules && !done ? <RulesBox r={p.rules} /> : null}
      {!p.open ? (
        <section className="poll__card"><h2>ตอนนี้ยังไม่เปิดโหวต</h2><p>รอทีมจัดงานเปิดโหวตแล้วกลับมาที่ลิงก์นี้อีกครั้ง</p></section>
      ) : done && picked ? (
        <section className="poll__card poll__done">
          <h2>ขอบคุณที่ร่วมโหวต!</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picked.photo} alt={"ทีม " + picked.n} />
          <p>คุณโหวตให้ <b style={{ color: picked.color }}>ทีม {picked.n}</b> · {picked.name}</p>
          <p className="poll__small">โหวตได้คนละ 1 ครั้ง ถ้าเปลี่ยนใจ โหวตใหม่ด้วยชื่อและหน่วยงานเดิมได้ (ระบบนับครั้งล่าสุด)</p>
          <button type="button" className="poll__btn poll__btn--ghost" onClick={() => setDone(null)}>เปลี่ยนโหวต</button>
        </section>
      ) : (
        <>
          <p className="poll__intro">แตะรูปที่ชอบที่สุด 1 ทีม แล้วกดโหวต</p>
          <div className="poll__grid">
            {p.teams.map(t => (
              <div key={t.n} className={"poll__team" + (team === t.n ? " is-on" : "")} style={{ ["--team" as string]: t.color }}>
                <button type="button" className="poll__pick" onClick={() => setTeam(t.n)} aria-pressed={team === t.n}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.photo} alt={"ทีม " + t.n} />
                  <span className="poll__cap"><b>ทีม {t.n}</b><small>{t.name}</small></span>
                  {team === t.n ? <span className="poll__check">เลือกแล้ว</span> : null}
                </button>
                <button type="button" className="poll__zoombtn" onClick={() => setZoom(t.photo)} aria-label={"ดูรูปทีม " + t.n + " ขนาดใหญ่"}>ดูรูปใหญ่</button>
              </div>
            ))}
          </div>
          {!p.teams.length ? <p className="poll__intro">ยังไม่มีรูปทีม</p> : null}
          <section className="poll__card poll__form">
            <p className="poll__who">โหวตในนาม <b>{name}</b> · {unit} <button type="button" onClick={() => setAsked(false)}>แก้ไข</button></p>
            <button type="button" className="poll__btn" disabled={busy || !team || name.trim().length < 2 || !unit} onClick={() => void submit()}>
              {busy ? "กำลังส่ง…" : team ? `โหวตให้ทีม ${team}` : "เลือกทีมก่อน"}
            </button>
            {err ? <p className="poll__err">{err}</p> : null}
            <p className="poll__small">ชื่อของคุณเห็นเฉพาะทีมจัดงาน ใช้ตรวจว่าโหวตคนละ 1 ครั้ง</p>
          </section>
        </>
      )}
      {p.open && !asked ? (
        <div className="poll__modal" role="dialog" aria-modal="true" aria-labelledby="poll-who">
          <form className="poll__card poll__form poll__dialog" onSubmit={e => { e.preventDefault(); if (name.trim().length >= 2 && unit) { setAsked(true); setErr(""); } }}>
            <h2 id="poll-who">ก่อนโหวต บอกเราหน่อย</h2>
            <p className="poll__small">กรอกชื่อและหน่วยงานก่อน แล้วเลือกทีมที่ชอบ · โหวตได้คนละ 1 ครั้ง</p>
            <label><span>ชื่อ-นามสกุล</span><input value={name} maxLength={60} autoComplete="name" autoFocus onChange={e => setName(e.target.value)} placeholder="เช่น สมชาย ใจดี" /></label>
            <label><span>หน่วยงาน</span>
              <select value={unit} onChange={e => setUnit(e.target.value)}>
                <option value="">— เลือกหน่วยงาน —</option>
                {p.units.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            <button type="submit" className="poll__btn" disabled={name.trim().length < 2 || !unit}>ไปเลือกทีม</button>
            <p className="poll__small">ชื่อของคุณเห็นเฉพาะทีมจัดงาน ใช้ตรวจว่าโหวตคนละ 1 ครั้ง</p>
          </form>
        </div>
      ) : null}
      {zoom ? (
        <button type="button" className="ctg__zoom" onClick={() => setZoom(null)} aria-label="ปิดรูป">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" />
        </button>
      ) : null}
    </main>
  );
}
