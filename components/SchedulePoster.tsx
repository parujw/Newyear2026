"use client";
import { toPng } from "html-to-image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { EventSettings } from "@/lib/seed";
import { api, ApiError } from "./api";
import { Goat } from "./Goat";
import { embedFonts } from "./PrPoster";

const W = 1080;

// /pr/schedule — schedule + missions in one PNG to repost in LINE for people who forgot.
// Everything comes from the event info the organizers edit in Admin; hidden activities stay hidden.
export default function SchedulePoster() {
  const [ev, setEv] = useState<EventSettings | null>(null);
  const [err, setErr] = useState<number | string | null>(null);
  const [acts, setActs] = useState(true);
  const [busy, setBusy] = useState(false);
  const [vw, setVw] = useState(1080);
  const [h, setH] = useState(1350);
  const [host, setHost] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setHost(window.location.host);
    const fit = () => setVw(window.innerWidth);
    fit(); window.addEventListener("resize", fit);
    api<{ event: EventSettings }>("/api/admin/state").then(d => setEv(d.event)).catch(e => setErr(e instanceof ApiError ? e.status : e instanceof Error ? e.message : "โหลดไม่สำเร็จ"));
    return () => window.removeEventListener("resize", fit);
  }, []);
  // the poster grows with the schedule: measure it, at least 1350 (4:5)
  useLayoutEffect(() => { if (ref.current) setH(Math.max(1350, ref.current.scrollHeight)); }, [ev, acts]);

  if (err === 401) return <main className="gs gs--msg"><b>หน้านี้สำหรับทีมจัดงาน</b><p>เปิดลิงก์ผู้ดูแลบนเครื่องนี้ก่อน แล้วกลับมาที่หน้านี้</p></main>;
  if (err !== null) return <main className="gs gs--msg"><p>โหลดไม่สำเร็จ: {String(err)}</p></main>;
  if (!ev) return <main className="gs gs--msg"><p>กำลังโหลด…</p></main>;

  const scale = Math.min(1, (vw - 32) / W);
  const missions = ev.activities.filter(a => !a.hidden);
  const save = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      await document.fonts.ready;
      const fontEmbedCSS = await embedFonts().catch(() => undefined);
      const url = await toPng(ref.current, { width: W, height: h, pixelRatio: 1, cacheBust: true, fontEmbedCSS, style: { transform: "none" } });
      const a = document.createElement("a"); a.href = url; a.download = "pr-schedule.png"; a.click();
    } catch (e) { alert("สร้างรูปไม่สำเร็จ: " + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };

  return (
    <main className="pr">
      <div className="pr__bar">
        <button type="button" className="abtn abtn--pink" disabled={busy} onClick={() => void save()}>{busy ? "กำลังสร้างรูป…" : "ดาวน์โหลด PNG"}</button>
        <label className="pr__opt"><input type="checkbox" checked={acts} onChange={e => setActs(e.target.checked)} /> ใส่กิจกรรม (Mission)</label>
        <span>{W}×{h} px · แก้กำหนดการ/กิจกรรมได้ที่แท็บ “ข้อมูลงาน”</span>
      </div>
      <div className="pr__stage" style={{ width: W * scale, height: h * scale }}>
        <div ref={ref} className="sch" style={{ minHeight: 1350, transform: `scale(${scale})` }}>
          <p className="prp__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · บขย.</p>
          <h1>กำหนดการ</h1>
          <div className="sch__date"><span>{ev.dateText}</span></div>
          <p className="sch__lead">ใครลืม ดูตรงนี้! เซฟเก็บไว้ได้เลย</p>
          <ol className="sch__time">
            {ev.schedule.map((s, i) => <li key={i}><b>{s.time}</b><span>{s.title}</span></li>)}
          </ol>
          {acts && missions.length ? (
            <>
              <h2>กิจกรรม</h2>
              <div className="sch__acts">
                {missions.map(a => {
                  const [k, ...rest] = a.title.split(" · ");
                  const t = rest.length ? rest.join(" · ") : k;
                  return (
                    <div key={a.key} className={"sch__act sch__act--" + a.key}>
                      {rest.length ? <span className="sch__mk">{k}</span> : null}
                      <b>{t}</b>
                      <p>{a.body}</p>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
          <div className="sch__foot">
            <Goat size={150} hat="party" mood="wink" prop="gift" />
            <ul>
              <li>ของขวัญขึ้นต้นด้วย <b>พ.</b> ขั้นต่ำ <b>{ev.minGift} บาท</b></li>
              <li>มาให้ตรงเวลา แล้วมาลุ้นด้วยกัน!</li>
              <li>รายละเอียดทั้งหมด: <b>{host}</b></li>
            </ul>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="sch__qr" src="/api/qr?p=/" alt="" />
          </div>
        </div>
      </div>
    </main>
  );
}
