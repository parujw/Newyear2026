"use client";
// /photo: watch the day's montage and download it, plus every photo and clip the organizers put up.
// Files are served from /api/assets/<id> in pieces (a big video comes back ~3.6 MB per request), so a
// download fetches the pieces one after another with a progress bar, then saves the whole file.
import { useEffect, useState } from "react";
import type { Photos, PhotoItem } from "@/lib/photos";

type Data = Photos & { admin: boolean };
const mb = (n: number) => (n / 1048576).toFixed(n > 100 * 1048576 ? 0 : 1) + " MB";

async function fetchWhole(url: string, onPct: (p: number) => void): Promise<Blob> {
  const parts: Blob[] = [];
  let start = 0, total = -1, type = "";
  for (;;) {
    const r = await fetch(url, { headers: { Range: `bytes=${start}-` }, credentials: "same-origin" });
    if (!r.ok) throw new Error("ดาวน์โหลดไม่สำเร็จ ลองใหม่อีกครั้ง");
    type = r.headers.get("Content-Type") || type;
    const b = await r.blob();
    if (r.status === 200) { onPct(100); return b; }
    parts.push(b);
    const m = /\/(\d+)$/.exec(r.headers.get("Content-Range") || "");
    total = m ? Number(m[1]) : start + b.size;
    start += b.size;
    onPct(Math.round((start / total) * 100));
    if (start >= total || !b.size) break;
  }
  return new Blob(parts, { type });
}

function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const extOf = (type: string, kind: string) => (/png/.test(type) ? "png" : /gif/.test(type) ? "gif" : /webp/.test(type) ? "webp" : /quicktime/.test(type) ? "mov" : /webm/.test(type) ? "webm" : kind === "video" ? "mp4" : "jpg");

// One download button: progress while fetching, then saves; on phones that can, also offers "save to Photos".
function Download({ url, name, kind, label, small }: { url: string; name: string; kind: "image" | "video"; label: string; small?: boolean }) {
  const [pct, setPct] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState("");
  const go = async () => {
    setErr(""); setPct(0);
    try {
      const b = await fetchWhole(url, setPct);
      const f = new File([b], `${name}.${extOf(b.type, kind)}`, { type: b.type });
      save(f, f.name);
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [f] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) setFile(f);
    } catch (e) { setErr(e instanceof Error ? e.message : "ดาวน์โหลดไม่สำเร็จ"); }
    finally { setPct(null); }
  };
  if (file) return (
    <button type="button" className={"ph__btn" + (small ? " ph__btn--sm" : "")} onClick={() => navigator.share({ files: [file] }).catch(() => {})}>
      บันทึกลงคลังภาพ / แชร์
    </button>
  );
  return (
    <>
      <button type="button" className={"ph__btn" + (small ? " ph__btn--sm" : "")} disabled={pct !== null} onClick={() => void go()}>
        {pct !== null ? `กำลังดาวน์โหลด ${pct}%` : label}
        {pct !== null ? <span className="ph__bar" style={{ width: pct + "%" }} /> : null}
      </button>
      {err ? <span className="ph__err">{err}</span> : null}
    </>
  );
}

export default function PhotoPage() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/photos", { cache: "no-store", credentials: "same-origin" })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "โหลดไม่สำเร็จ"); setD(j); })
      .catch(e => setErr(e.message));
  }, []);
  useEffect(() => {
    if (open === null || !d) return;
    const n = d.items.length;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      else if (e.key === "ArrowRight") setOpen(k => (k === null ? k : (k + 1) % n));
      else if (e.key === "ArrowLeft") setOpen(k => (k === null ? k : (k - 1 + n) % n));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, d]);

  if (err) return <main className="ph"><div className="ph__empty"><h1>ประมวลภาพ</h1><p>{err}</p><a className="ph__btn" href="/">กลับหน้าหลัก</a></div></main>;
  if (!d) return <main className="ph"><div className="ph__empty"><p>กำลังโหลด…</p></div></main>;
  const cur: PhotoItem | null = open !== null ? d.items[open] ?? null : null;
  const photos = d.items.filter(x => x.kind === "image").length, clips = d.items.length - photos;

  return (
    <main className="ph">
      <header className="ph__head">
        <p className="ph__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027</p>
        <h1>{d.title}</h1>
        {d.note ? <p className="ph__note">{d.note}</p> : null}
      </header>

      {d.montages.length ? d.montages.map((m, k) => (
        <section key={m.url} className="ph__montage">
          {d.montages.length > 1 || m.title !== "ประมวลภาพ" ? <h2>{m.title}</h2> : null}
          <video className="ph__video" src={m.url + "#t=2.5"} controls playsInline preload="metadata" />
          <div className="ph__row">
            <Download url={m.url} name={`newyear-2027-montage${k ? "-" + (k + 1) : ""}`} kind="video" label={`ดาวน์โหลดวิดีโอ${m.size ? ` (${mb(m.size)})` : ""}`} />
          </div>
        </section>
      )) : (
        <section className="ph__montage ph__montage--wait"><p>กำลังตัดต่อวิดีโอประมวลภาพ เดี๋ยวกลับมาดูกันนะ</p></section>
      )}

      {d.items.length ? (
        <section className="ph__gallery">
          <h2>รูปและคลิปทั้งหมด <small>{photos ? `${photos} รูป` : ""}{photos && clips ? " · " : ""}{clips ? `${clips} คลิป` : ""}</small></h2>
          <p className="ph__hint">แตะรูปเพื่อดูใหญ่และดาวน์โหลด</p>
          <div className="ph__grid">
            {d.items.map((x, k) => (
              <button key={x.url} type="button" className="ph__tile" onClick={() => setOpen(k)} aria-label={x.caption || `รูปที่ ${k + 1}`}>
                {x.kind === "image"
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={x.url} alt="" loading="lazy" />
                  : <><video src={x.url + "#t=0.5"} muted playsInline preload="metadata" /><span className="ph__play">▶</span></>}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {cur ? (
        <div className="ph__box" role="dialog" aria-modal="true" onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}>
          <button type="button" className="ph__x" onClick={() => setOpen(null)} aria-label="ปิด">✕</button>
          <div className="ph__stage">
            {cur.kind === "image"
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={cur.url} alt={cur.caption} />
              : <video key={cur.url} src={cur.url} controls autoPlay playsInline />}
          </div>
          <div className="ph__bar2">
            <button type="button" className="ph__nav" onClick={() => setOpen((open! - 1 + d.items.length) % d.items.length)} aria-label="ก่อนหน้า">‹</button>
            <div className="ph__meta">
              {cur.caption ? <p>{cur.caption}</p> : null}
              <Download key={cur.url} url={cur.url} name={`newyear-2027-${String(open! + 1).padStart(3, "0")}`} kind={cur.kind} label={cur.kind === "video" ? "ดาวน์โหลดคลิป" : "ดาวน์โหลดรูป"} small />
            </div>
            <button type="button" className="ph__nav" onClick={() => setOpen((open! + 1) % d.items.length)} aria-label="ถัดไป">›</button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
