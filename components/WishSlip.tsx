"use client";
import { toPng } from "html-to-image";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, wishText } from "./api";
import { Portrait } from "./Art";
import { embedFonts } from "./PrPoster";

type M = { id: string; nickname: string; art: string | null; photo: string | null; wish: string | null; participant: boolean; sort: number };
type St = { members: M[]; event: { minGift?: number } };
const W = 1080;

// /pr/wish — a receipt-style slip of "ใครอยากได้อะไร" to post in the LINE group (PNG, admin only).
// Only names and wishes: never who drew whom.
export default function WishSlip() {
  const [st, setSt] = useState<St | null>(null);
  const [err, setErr] = useState<number | string | null>(null);
  const [onlyDraw, setOnlyDraw] = useState(true);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  const [vw, setVw] = useState(1080);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fit = () => setVw(window.innerWidth);
    fit(); window.addEventListener("resize", fit);
    api<St>("/api/admin/state").then(setSt).catch(e => setErr(e instanceof ApiError ? e.status : e instanceof Error ? e.message : "โหลดไม่สำเร็จ"));
    return () => window.removeEventListener("resize", fit);
  }, []);

  if (err === 401) return <main className="gs gs--msg"><b>หน้านี้สำหรับทีมจัดงาน</b><p>เปิดลิงก์ผู้ดูแลบนเครื่องนี้ก่อน แล้วกลับมาที่หน้านี้</p></main>;
  if (err !== null) return <main className="gs gs--msg"><p>โหลดไม่สำเร็จ: {String(err)}</p></main>;
  if (!st) return <main className="gs gs--msg"><p>กำลังโหลด…</p></main>;

  const list = st.members.filter(m => (!onlyDraw || m.participant) && (!hideEmpty || m.wish)).sort((a, b) => a.sort - b.sort);
  const rows = Math.ceil(list.length / 2);
  const H = Math.max(1350, 470 + rows * 128 + 190);
  const scale = Math.min(1, (vw - 32) / W);
  const filled = list.filter(m => m.wish).length;

  const save = async () => {
    if (!ref.current) return;
    setBusy(true);
    try {
      await document.fonts.ready;
      const fontEmbedCSS = await embedFonts().catch(() => undefined);
      const url = await toPng(ref.current, { width: W, height: H, pixelRatio: 1, cacheBust: true, fontEmbedCSS, style: { transform: "none" } });
      const a = document.createElement("a"); a.href = url; a.download = "slip-wishlist.png"; a.click();
    } catch (e) { alert("สร้างรูปไม่สำเร็จ: " + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };

  return (
    <main className="pr">
      <div className="pr__bar">
        <button type="button" className="abtn abtn--pink" disabled={busy || !list.length} onClick={() => void save()}>{busy ? "กำลังสร้างรูป…" : "ดาวน์โหลด PNG"}</button>
        <label className="pr__opt"><input type="checkbox" checked={onlyDraw} onChange={e => setOnlyDraw(e.target.checked)} /> เฉพาะคนร่วมจับฉลาก</label>
        <label className="pr__opt"><input type="checkbox" checked={hideEmpty} onChange={e => setHideEmpty(e.target.checked)} /> ซ่อนคนที่ยังไม่กรอก</label>
        <button type="button" className="abtn abtn--ghost" onClick={() => setEditing(!editing)}>{editing ? "เสร็จ" : "แก้คำที่สมาชิกกรอก"}</button>
        <span>{W}×{H} px · กรอกแล้ว {filled}/{list.length} คน</span>
      </div>
      {editing ? (
        <div className="wsl__edit">
          <p className="amuted">แก้แล้วกด Enter หรือคลิกออก บันทึกลงระบบทันที (คนที่จับได้ก็เห็นคำใหม่) เช่น “เพื่อ สุข ภาพ” → “เพื่อสุขภาพ”{note ? " · " + note : ""}</p>
          {list.map(m => (
            <label key={m.id} className="afield"><span>{m.nickname}</span>
              <input defaultValue={m.wish ?? ""} placeholder="ยังไม่กรอก" onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
                onBlur={async e => {
                  const v = e.currentTarget.value.trim();
                  if (v === (m.wish ?? "")) return;
                  try {
                    await api("/api/admin/members/" + m.id, { method: "PATCH", json: { wish: v } });
                    const clean = v ? v.split(/\s+/).join(" ") : null;
                    setSt(s => (s ? { ...s, members: s.members.map(x => (x.id === m.id ? { ...x, wish: clean } : x)) } : s));
                    setNote("บันทึก " + m.nickname + " แล้ว");
                  } catch (er) { setNote(m.nickname + ": " + (er instanceof Error ? er.message : "บันทึกไม่สำเร็จ")); }
                }} />
            </label>
          ))}
        </div>
      ) : null}
      <div className="pr__stage" style={{ width: W * scale, height: H * scale }}>
        <div ref={ref} className="wsl" style={{ height: H, transform: `scale(${scale})` }}>
          <div className="wsl__paper">
            <p className="wsl__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · Gift Exchange</p>
            <h1>สลิปของที่อยากได้</h1>
            <p className="wsl__sub">จับได้ใคร ดูตรงนี้แล้วไปหา “พ.” มาให้ถูกใจ</p>
            <div className="wsl__meta"><span>รายการ {list.length} คน</span><span>ขั้นต่ำ {st.event.minGift ?? 500} บาท · ต้องขึ้นต้นด้วย พ.</span></div>
            <ol className="wsl__list">
              {list.map((m, i) => (
                <li key={m.id}>
                  <span className="wsl__no">{String(i + 1).padStart(2, "0")}</span>
                  <Portrait art={m.art} photo={m.photo} alt="" className="wsl__face" />
                  <span className="wsl__txt"><b>{m.nickname}</b><em className={m.wish ? "" : "is-empty"}>{m.wish ? wishText(m.wish) : "ยังไม่บอก · เซอร์ไพรส์เลย!"}</em></span>
                </li>
              ))}
            </ol>
            <div className="wsl__total"><span>รวมความอยากได้</span><b>{filled} รายการ</b></div>
            <p className="wsl__foot">ขอบคุณที่ใช้บริการ พ. แพะ แบ๊ะๆ · เก็บชื่อผู้รับเป็นความลับจนถึงวันงาน</p>
          </div>
        </div>
      </div>
    </main>
  );
}
