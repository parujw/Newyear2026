"use client";
import { toPng } from "html-to-image";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import { Goat } from "./Goat";

type GameV = { goatCount: number; phase: string };
type CtV = { rules: string; votePoints: number; bonuses: { label: string; points: number }[]; rulesOpen: boolean };
const W = 1080, H = 1350;
const FONTS = "https://fonts.googleapis.com/css2?family=Kanit:wght@500;700;800;900&family=Sarabun:wght@400;600&display=swap";

// The PNG needs the web fonts inside it. Google's stylesheet is cross-origin, so html-to-image can't read it:
// fetch it here and inline the Thai + Latin font files as data URLs.
let fontCss: Promise<string> | null = null;
export const embedFonts = () => (fontCss ??= (async () => {
  const css = await (await fetch(FONTS)).text();
  const blocks = css.split(/(?=\/\* )/).filter(b => /^\/\* (thai|latin) \*\//.test(b));
  const out = await Promise.all(blocks.map(async b => {
    const m = b.match(/url\((https:[^)]+)\)/);
    if (!m) return b;
    const blob = await (await fetch(m[1])).blob();
    const data = await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(blob); });
    return b.replace(m[1], data);
  }));
  return out.join("\n");
})());

// PR images for the organizers (1080×1350 PNG for LINE / Facebook). Admin only: the Chud Thai one can
// carry the secret bonus missions, so it reads the admin API.
export default function PrPoster({ kind }: { kind: "game" | "chudthai" }) {
  const [game, setGame] = useState<GameV | null>(null);
  const [ct, setCt] = useState<CtV | null>(null);
  const [err, setErr] = useState<number | string | null>(null);
  const [bonus, setBonus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(0.5);
  const [host, setHost] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHost(window.location.host);
    const fit = () => setScale(Math.min(1, (window.innerWidth - 32) / W, (window.innerHeight - 140) / H));
    fit(); window.addEventListener("resize", fit);
    const load = kind === "game"
      ? api<GameV>("/api/admin/game").then(setGame)
      : api<CtV>("/api/admin/chudthai").then(d => { setCt(d); setBonus(d.rulesOpen); });
    load.catch(e => setErr(e instanceof ApiError ? e.status : e instanceof Error ? e.message : "โหลดไม่สำเร็จ"));
    return () => window.removeEventListener("resize", fit);
  }, [kind]);

  if (err === 401) return <main className="gs gs--msg"><b>หน้านี้สำหรับทีมจัดงาน</b><p>เปิดลิงก์ผู้ดูแลบนเครื่องนี้ก่อน แล้วกลับมาที่หน้านี้</p></main>;
  if (err !== null) return <main className="gs gs--msg"><p>โหลดไม่สำเร็จ: {String(err)}</p></main>;
  if (!game && !ct) return <main className="gs gs--msg"><p>กำลังโหลด…</p></main>;

  const save = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      await document.fonts.ready;
      const fontEmbedCSS = await embedFonts().catch(() => undefined);
      const url = await toPng(ref.current, { width: W, height: H, pixelRatio: 1, cacheBust: true, fontEmbedCSS, style: { transform: "none" } });
      const a = document.createElement("a");
      a.href = url; a.download = kind === "game" ? "pr-mission1-goat.png" : "pr-mission2-chudthai.png"; a.click();
    } catch (e) { alert("สร้างรูปไม่สำเร็จ: " + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };
  const path = kind === "game" ? "/game" : "/chudthai";

  return (
    <main className="pr">
      <div className="pr__bar">
        <button type="button" className="abtn abtn--pink" disabled={busy} onClick={() => void save()}>{busy ? "กำลังสร้างรูป…" : "ดาวน์โหลด PNG"}</button>
        {ct ? (
          <label className="pr__opt"><input type="checkbox" checked={bonus} onChange={e => setBonus(e.target.checked)} /> ใส่คะแนนพิเศษ{ct.rulesOpen ? "" : " (ยังเป็นความลับ! ส่งวันงานเท่านั้น)"}</label>
        ) : null}
        <span>1080×1350 px สำหรับโพสต์ LINE / Facebook · อีกแบบ: <a href={kind === "game" ? "/pr/chudthai" : "/pr/game"}>{kind === "game" ? "/pr/chudthai" : "/pr/game"}</a></span>
      </div>
      <div className="pr__stage" style={{ width: W * scale, height: H * scale }}>
        <div ref={ref} className={"prp prp--" + kind} style={{ transform: `scale(${scale})` }}>
          <p className="prp__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · บขย.</p>
          <span className="prp__pill">MISSION {kind === "game" ? 1 : 2}</span>
          {kind === "game" && game ? (
            <>
              <h1>เกมจับแพะ</h1>
              <h2>บทบาทของคุณคืออะไร?</h2>
              <div className="prp__art prp__art--goat">
                <Goat size={190} hat="cap" mood="wink" />
                <div className="prp__card">?</div>
                <Goat size={190} hat="party" mood="wow" prop="flag" />
              </div>
              <ol className="prp__rules">
                <li>มี <b>แพะ {game.goatCount} ตัว</b> แฝงอยู่ในหมู่เรา แต่ละตัวมีภารกิจลับ</li>
                <li>เปิดการ์ดดูบทบาทของคุณ <b>อย่าให้ใครเห็นจอ!</b></li>
                <li>วันงานโหวตจับแพะ {game.goatCount} คน</li>
                <li>จับครบ → คนจับแพะได้รางวัล · แพะรอด → แพะได้รางวัล</li>
              </ol>
            </>
          ) : ct ? (
            <>
              <h1>Chud Thai</h1>
              <h2>กติกาประกวดรูปทีม</h2>
              <div className="prp__art"><img src="/art/chudthai-rules.jpg" alt="" /></div>
              <ul className="prp__rules prp__rules--ct">
                {ct.rules.split("\n").filter(Boolean).map((l, k) => <li key={k}>{l}</li>)}
                <li>โหวต 1 ครั้ง = <b>{ct.votePoints} คะแนน</b></li>
              </ul>
              {bonus && ct.bonuses.length ? <div className="prp__bonus">{ct.bonuses.map((b, k) => <span key={k}>{b.label} <b>+{b.points}</b></span>)}</div> : null}
            </>
          ) : null}
          <div className="prp__foot">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="prp__qr" src={"/api/qr?p=" + path} alt="" />
            <div>
              <b>{kind === "game" ? "สแกนเปิดการ์ดลับของคุณ" : "สแกนดูกติกาและคะแนน"}</b>
              <span>{host}{path}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
