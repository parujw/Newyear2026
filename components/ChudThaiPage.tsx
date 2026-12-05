"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type ChudThaiPublic } from "./api";
import { ChudThaiGallery } from "./ChudThaiGallery";
import { LiveGoat } from "./ui";

// /chudthai — Mission 2 rules (its own page, apart from the goat game at /game).
// Locked until the organizers reveal the rules on the day.
export default function ChudThaiPage() {
  const [ct, setCt] = useState<ChudThaiPublic | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try { setCt((await api<{ chudthai: ChudThaiPublic | null }>("/api/chudthai")).chudthai); setErr(""); }
    catch (e) { setErr(e instanceof Error ? e.message : "โหลดไม่สำเร็จ"); }
  }, []);
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 10000); return () => clearInterval(t); }, [load]);

  return (
    <main className="gg">
      <header className="gg__head">
        <LiveGoat size={64} hat="cap" mood="happy" moveKind="sway" />
        <div>
          <span className="gg__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · Mission 2</span>
          <h1>กติกา Chud Thai</h1>
        </div>
      </header>
      {ct === undefined ? <section className="gg__card"><p>{err || "กำลังโหลด…"}</p></section>
        : ct === null ? (
          <section className="gg__card gg__locked">
            <img src="/art/chudthai-rules.jpg" alt="แพะในชุดไทยโพสท่าหน้าวัดอรุณ" />
            <h2>Mission 2 ยังเป็นความลับ</h2>
            <p>กติกาและคะแนนพิเศษจะเปิดในวันงาน ตอนนี้โฟกัส Mission 1 เกมจับแพะก่อน</p>
            <a className="gg__link" href="/game">← ไป Mission 1 · ดูบทบาทลับของคุณ</a>
          </section>
        ) : (
          <section className="gg__card"><ChudThaiGallery ct={ct} /><a className="gg__link" href="/game">← Mission 1 · เกมจับแพะ</a></section>
        )}
    </main>
  );
}
