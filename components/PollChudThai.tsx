"use client";
import { useEffect, useState } from "react";
import { api, ApiError, type ChudThaiRules } from "./api";
import { RulesBox } from "./ChudThaiGallery";
import { LiveGoat } from "./ui";

type Team = { n: number; name: string; color: string; photo: string };
type Poll = { open: boolean; units: string[]; teams: Team[]; rules: ChudThaiRules | null };

// /pollchudthai — judges from other departments vote for the best Chud Thai team photo.
// Nickname + department first (pop-up); each nickname + department votes once. A taken nickname is
// refused before choosing a team, and the judge adds a word to it (แนน → แนนโน๊ะ).
export default function PollChudThai() {
  const [p, setP] = useState<Poll | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [team, setTeam] = useState<number | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [asked, setAsked] = useState(false); // nickname + department accepted in the pop-up
  const [checking, setChecking] = useState(false);
  const [popErr, setPopErr] = useState("");

  useEffect(() => {
    api<Poll>("/api/poll/chudthai").then(setP).catch(e => setErr(e instanceof Error ? e.message : "โหลดไม่สำเร็จ"));
    try { const s = JSON.parse(localStorage.getItem("pgoat:poll") || "{}"); if (s.unit) setUnit(s.unit); } catch {}
  }, []);

  const submit = async () => {
    setBusy(true); setErr("");
    try {
      await api("/api/poll/chudthai", { json: { name, unit, team } });
      try { localStorage.setItem("pgoat:poll", JSON.stringify({ unit })); } catch {}
      setDone(team);
    } catch (e) {
      const m = e instanceof Error ? e.message : "ส่งไม่สำเร็จ";
      // someone took this nickname meanwhile: back to the pop-up to add a word
      if (e instanceof ApiError && e.status === 409 && m.includes("โหวตไปแล้ว")) { setPopErr(m); setAsked(false); } else setErr(m);
    }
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
          <p className="poll__small">กรรมการ “{name}” · {unit} โหวตแล้ว (โหวตได้คนละ 1 ครั้ง)</p>
          <button type="button" className="poll__btn poll__btn--ghost" onClick={() => { setDone(null); setTeam(null); setName(""); setAsked(false); }}>กรรมการท่านอื่นโหวตต่อในเครื่องนี้</button>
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
            <p className="poll__who">กรรมการ <b>{name}</b> · {unit} <button type="button" onClick={() => setAsked(false)}>แก้ไข</button></p>
            <button type="button" className="poll__btn" disabled={busy || !team || name.trim().length < 2 || !unit} onClick={() => void submit()}>
              {busy ? "กำลังส่ง…" : team ? `โหวตให้ทีม ${team}` : "เลือกทีมก่อน"}
            </button>
            {err ? <p className="poll__err">{err}</p> : null}
            <p className="poll__small">ชื่อเล่นของคุณเห็นเฉพาะทีมจัดงาน</p>
          </section>
        </>
      )}
      {p.open && !asked ? (
        <div className="poll__modal" role="dialog" aria-modal="true" aria-labelledby="poll-who">
          <form className="poll__card poll__form poll__dialog" onSubmit={async e => {
            e.preventDefault();
            if (name.trim().length < 2 || !unit) return;
            setChecking(true); setPopErr("");
            try { await api("/api/poll/chudthai", { json: { action: "check", name, unit } }); setAsked(true); setErr(""); }
            catch (x) { setPopErr(x instanceof Error ? x.message : "ตรวจชื่อไม่สำเร็จ ลองใหม่"); }
            finally { setChecking(false); }
          }}>
            <span className="poll__badge">คุณได้รับสิทธิ์เป็นกรรมการ</span>
            <h2 id="poll-who">ร่วมตัดสิน Chud Thai</h2>
            <p className="poll__small">ใส่ชื่อเล่นและเลือกหน่วยงาน แล้วเลือกทีมที่ชอบที่สุด 1 ทีม · กรรมการ 1 ท่าน โหวตได้ 1 ครั้ง</p>
            <label><span>ชื่อเล่น</span><input value={name} maxLength={30} autoComplete="nickname" autoFocus onChange={e => { setName(e.target.value); setPopErr(""); }} placeholder="เช่น แนน" /></label>
            <label><span>หน่วยงาน</span>
              <select value={unit} onChange={e => { setUnit(e.target.value); setPopErr(""); }}>
                <option value="">— เลือกหน่วยงาน —</option>
                {p.units.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            {popErr ? <p className="poll__err" role="alert">{popErr}</p> : null}
            <button type="submit" className="poll__btn" disabled={checking || name.trim().length < 2 || !unit}>{checking ? "กำลังตรวจชื่อ…" : "ไปเลือกทีม"}</button>
            <p className="poll__small">ชื่อเล่นซ้ำกับคนในหน่วยงานเดียวกันที่โหวตไปแล้วไม่ได้ ถ้าซ้ำให้เติมคำต่อท้าย เช่น แนน → แนนโน๊ะ</p>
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
