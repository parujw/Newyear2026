"use client";
import { toPng } from "html-to-image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import { Goat } from "./Goat";
import { embedFonts } from "./PrPoster";

const W = 1080;
type P = { id: string; name: string; amount: number | null };
type Tier = { name: string; amount: number | null; count: number };

// Same name + amount → one line "× N", biggest first (the draw itself goes smallest first).
export function tiers(prizes: P[]): Tier[] {
  const out: Tier[] = [];
  for (const p of prizes) {
    const t = out.find(x => x.name === p.name && x.amount === p.amount);
    if (t) t.count++; else out.push({ name: p.name, amount: p.amount, count: 1 });
  }
  return out.reverse().sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1));
}
const baht = (n: number) => n.toLocaleString("th-TH");
// "🏆 รางวัลใหญ่" → icon "🏆", label "รางวัลใหญ่"
const split = (name: string) => {
  const m = name.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  return m ? { icon: m[1], label: m[2] || name } : { icon: "", label: name };
};

// /pr/prizes — the Lucky Draw prize list as a PNG to announce in LINE. Reads the prizes set in Admin.
export default function PrizePoster() {
  const [prizes, setPrizes] = useState<P[] | null>(null);
  const [err, setErr] = useState<number | string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vw, setVw] = useState(1080);
  const [h, setH] = useState(1350);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => setVw(window.innerWidth);
    fit(); window.addEventListener("resize", fit);
    api<{ prizes: P[] }>("/api/admin/luckydraw").then(d => setPrizes(d.prizes)).catch(e => setErr(e instanceof ApiError ? e.status : e instanceof Error ? e.message : "โหลดไม่สำเร็จ"));
    return () => window.removeEventListener("resize", fit);
  }, []);
  useLayoutEffect(() => { if (ref.current) setH(Math.max(1350, ref.current.scrollHeight)); }, [prizes]);

  if (err === 401) return <main className="gs gs--msg"><b>หน้านี้สำหรับทีมจัดงาน</b><p>เปิดลิงก์ผู้ดูแลบนเครื่องนี้ก่อน แล้วกลับมาที่หน้านี้</p></main>;
  if (err !== null) return <main className="gs gs--msg"><p>โหลดไม่สำเร็จ: {String(err)}</p></main>;
  if (!prizes) return <main className="gs gs--msg"><p>กำลังโหลด…</p></main>;

  const scale = Math.min(1, (vw - 32) / W);
  const list = tiers(prizes);
  const total = prizes.reduce((s, p) => s + (p.amount ?? 0), 0);
  const save = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      await document.fonts.ready;
      const fontEmbedCSS = await embedFonts().catch(() => undefined);
      const url = await toPng(ref.current, { width: W, height: h, pixelRatio: 1, cacheBust: true, fontEmbedCSS, style: { transform: "none" } });
      const a = document.createElement("a"); a.href = url; a.download = "pr-prizes.png"; a.click();
    } catch (e) { alert("สร้างรูปไม่สำเร็จ: " + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };

  return (
    <main className="pr">
      <div className="pr__bar">
        <button type="button" className="abtn abtn--pink" disabled={busy} onClick={() => void save()}>{busy ? "กำลังสร้างรูป…" : "ดาวน์โหลด PNG"}</button>
        <span>{W}×{h} px · แก้รางวัลได้ที่แท็บ Lucky Draw</span>
      </div>
      <div className="pr__stage" style={{ width: W * scale, height: h * scale }}>
        <div ref={ref} className="prz" style={{ minHeight: 1350, transform: `scale(${scale})` }}>
          <p className="prp__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · บขย.</p>
          <h1>ประกาศรางวัล</h1>
          <div className="prz__sub"><span>Lucky Draw</span></div>
          <ol className="prz__list">
            {list.map((t, i) => {
              const sp = split(t.name);
              const label = sp.label;
              const icon = sp.icon || (["🏆", "🥇", "🥈", "🥉", "🎁"][i] ?? "🎁");
              return (
                <li key={i} className={i === 0 ? "is-top" : ""}>
                  <span className="prz__icon">{icon}</span>
                  <span className="prz__name">{label}</span>
                  <b className="prz__amt">{t.amount !== null ? <>{baht(t.amount)}<small> บาท</small></> : "ลุ้นบนเวที"}</b>
                  <span className="prz__n">{t.count} รางวัล</span>
                </li>
              );
            })}
          </ol>
          <div className="prz__total">รวม <b>{prizes.length}</b> รางวัล{total ? <> · เงินรางวัลรวม <b>{baht(total)}</b> บาท</> : null}</div>
          <div className="prz__foot">
            <Goat size={170} hat="party" mood="wink" prop="gift" />
            <ul>
              <li>สุ่มสดบนจอในงาน จากรางวัลเล็กไปรางวัลใหญ่</li>
              <li>หนึ่งคนได้หนึ่งรางวัล ต้องอยู่ในงานตอนสุ่ม</li>
              <li>มาให้ทัน แล้วมาลุ้นด้วยกัน!</li>
            </ul>
          </div>
        </div>
      </div>
    </main>
  );
}
