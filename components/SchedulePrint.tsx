"use client";
import { useEffect, useState } from "react";
import type { EventSettings } from "@/lib/seed";
import { TRAVEL } from "@/lib/travel";
import { TEAMS } from "@/lib/teams";

type M = { id: string; nickname: string; rsvp: "yes" | "no" | null; travel: string | null; team: number | null };
type S = { members: M[]; event: EventSettings };

// Printable event schedule for the team (A4). Built from the live data, so it always matches what
// is in /admin. "บันทึกเป็น PDF" opens the browser's print dialog: choose "Save as PDF".
export default function SchedulePrint() {
  const [st, setSt] = useState<S | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/admin/state", { cache: "no-store" })
      .then(async r => { if (r.status === 401) throw new Error("login"); if (!r.ok) throw new Error("load"); setSt(await r.json()); })
      .catch(e => setErr(e.message));
  }, []);

  if (err) return <div className="sp sp--msg">{err === "login" ? <>ต้องเข้าสู่ระบบทีมงานก่อน · <a href="/admin">ไปหน้า Admin</a></> : "โหลดข้อมูลไม่สำเร็จ ลองรีเฟรช"}</div>;
  if (!st) return <div className="sp sp--msg">กำลังโหลด…</div>;

  const e = st.event;
  const coming = st.members.filter(m => m.rsvp !== "no");
  const by = (k: string) => coming.filter(m => m.travel === k);
  const noTravel = coming.filter(m => !m.travel);
  const printed = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
  const names = (ms: M[]) => ms.map(m => m.nickname).join(", ") || "—";

  return (
    <div className="sp">
      <div className="sp__bar">
        <a href="/admin">← กลับหน้า Admin</a>
        <button type="button" onClick={() => window.print()}>บันทึกเป็น PDF / พิมพ์</button>
        <span>ในหน้าต่างพิมพ์ เลือกปลายทาง “บันทึกเป็น PDF” (Save as PDF)</span>
      </div>

      <article className="sp__page">
        <header className="sp__head">
          <span className="sp__p">พ.</span>
          <div>
            <h1>กำหนดการ ปีใหม่ พ. แพะ แบ๊ะๆ 2027</h1>
            <p>ปาร์ตี้ปีใหม่ บขย. · {e.dateText}</p>
          </div>
        </header>

        <table className="sp__table">
          <thead><tr><th>เวลา</th><th>กิจกรรม</th></tr></thead>
          <tbody>{e.schedule.map((s, i) => <tr key={i}><td>{s.time}</td><td>{s.title}</td></tr>)}</tbody>
        </table>

        <section className="sp__box">
          <h2>สถานที่ประชุมและงานเลี้ยง</h2>
          <p><b>{e.venue}</b></p>
          {e.venueUrl ? <p className="sp__url">แผนที่: {e.venueUrl}</p> : null}
        </section>

        <section className="sp__box">
          <h2>การเดินทาง <small>(คนที่มางาน {coming.length} คน)</small></h2>
          <table className="sp__table sp__table--small">
            <tbody>
              {(Object.keys(TRAVEL) as (keyof typeof TRAVEL)[]).map(k => (
                <tr key={k}><td>{TRAVEL[k]}</td><td className="sp__n">{by(k).length}</td><td>{names(by(k))}</td></tr>
              ))}
              <tr><td>ยังไม่ตอบ</td><td className="sp__n">{noTravel.length}</td><td>{names(noTravel)}</td></tr>
            </tbody>
          </table>
        </section>

        <section className="sp__box">
          <h2>ทีมแพะ</h2>
          <table className="sp__table sp__table--small">
            <tbody>
              {TEAMS.map(t => {
                const ms = st.members.filter(m => m.team === t.n);
                return <tr key={t.n}><td>ทีม {t.n} {t.name}</td><td className="sp__n">{ms.length}</td><td>{names(ms)}</td></tr>;
              })}
            </tbody>
          </table>
        </section>

        <footer className="sp__foot">พิมพ์เมื่อ {printed} · ข้อมูลล่าสุดจากระบบ · เอกสารสำหรับทีมงาน</footer>
      </article>
    </div>
  );
}
