"use client";
import { motion } from "framer-motion";
import { useEffect } from "react";
import { Portrait } from "../Art";
import type { Ctx } from "../Journey";
import { BigButton, GoatParade, LiveGoat, StepHeader } from "../ui";

const STATUS: Record<string, string> = {
  open: "เวทีเปิดอยู่! จับฉลากได้เลย",
  closed: "ทีมงานพักการจับฉลากไว้ชั่วคราว",
  matched: "ทีมงานพักการจับฉลากไว้ชั่วคราว",
  revealing: "ทีมงานพักการจับฉลากไว้ชั่วคราว",
  ended: "ทีมงานพักการจับฉลากไว้ชั่วคราว",
};

// STEP 06 — the lobby: who has answered and drawn. Polls every 20 s in case organizers pause or resume.
export function StepWaiting({ c }: { c: Ctx }) {
  const { counts, phase, inDraw, canReveal } = c.me;
  const { refresh } = c;
  useEffect(() => {
    const t = setInterval(() => void refresh(), 20000);
    return () => clearInterval(t);
  }, [refresh]);

  const stats = [
    { n: counts.total, l: "สมาชิกทั้งหมด" },
    { n: counts.replied, l: "ตอบกลับแล้ว" },
    { n: counts.yes, l: "ยืนยันเข้าร่วมงาน" },
    { n: counts.drawn, l: "จับฉลากแล้ว" },
  ];

  return (
    <section className="waiting">
      <StepHeader n={6} kicker={STATUS[phase]} title="ห้องรอลุ้น" />
      <div className="waiting__stage">
        <div className="waiting__crowd">
          {c.members.filter(m => m.art || m.photo).slice(0, 10).map((m, i) => (
            <motion.div key={m.id} className="waiting__face" animate={{ y: [0, -6, 0] }} transition={{ duration: 1.6, delay: i * 0.1, repeat: Infinity }}>
              <Portrait art={m.art} photo={m.photo} alt="" />
            </motion.div>
          ))}
        </div>
        <div className="waiting__goats">
          <LiveGoat size={96} prop="coffee" mood="wink" moveKind="sway" />
          <LiveGoat size={120} outfit="host" hat="crown" prop="mic" mood="laugh" moveKind="dance" />
          <LiveGoat size={96} prop="cards" moveKind="hop" flip />
        </div>
      </div>
      <div className="stats">
        {stats.map(s => (
          <div key={s.l} className="stat">
            <motion.b key={s.n} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{s.n}</motion.b>
            <span>{s.l}</span>
          </div>
        ))}
      </div>
      {inDraw ? (
        canReveal ? (
          <BigButton onClick={() => c.go(7)} variant="pink" next={1} hint="ไปเวทีจับฉลาก" tap="แตะเพื่อไปจับฉลาก">{c.me.drawn ? "ดูผลจับฉลากของฉัน" : "ขึ้นเวทีจับฉลากเลย"}</BigButton>
        ) : (
          <p className="card waiting__msg">ทีมงานพักการจับฉลากไว้ชั่วคราว หน้านี้จะอัปเดตเองเมื่อเปิดอีกครั้ง</p>
        )
      ) : (
        <p className="card waiting__msg">รอบนี้คุณไม่ได้ร่วมแลกของขวัญ แต่ยังมาเชียร์และร่วมกิจกรรมอื่นได้เต็มที่</p>
      )}
      <BigButton variant="ghost" onClick={() => c.go(8)} next={inDraw ? undefined : 1} hint="ไปหน้าสรุป">ไปหน้าสรุปงาน</BigButton>
      <GoatParade count={4} speed={16} />
    </section>
  );
}
