"use client";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useState } from "react";
import type { Ctx } from "./Journey";
import { sfx } from "./sound";

const LETTERS = ["A", "B", "C", "D"];

// "รหัสปลดล็อก": the member's famous line with blanks. Pick A/B/C to preview the words in the
// blanks, then press ปลดล็อก. The server checks the answer; a wrong one shakes and clears.
export function UnlockCard({ c }: { c: Ctx }) {
  const u = c.me.member.unlock!;
  const [pick, setPick] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const shake = useAnimationControls();
  const reduce = useReducedMotion();

  async function submit() {
    if (pick === null || busy) return;
    setBusy(true);
    const ok = await c.act("unlock", String(pick));
    setBusy(false);
    if (ok) {
      sfx.fanfare();
      c.celebrate({ fireworks: true, ms: 1600 });
      c.toast("ปลดล็อกแล้ว! ตอบรับบัตรเชิญได้เลย");
    } else {
      setPick(null);
      if (!reduce) void shake.start({ x: [0, -12, 12, -8, 8, 0], transition: { duration: 0.45 } });
    }
  }

  const words = pick === null ? null : u.choices[pick];
  return (
    <motion.div className="unlock" animate={shake} data-next="1" data-hint="ใส่รหัสปลดล็อก" data-tap="เลือกคำตอบตรงนี้">
      <div className="unlock__head">
        <span className="unlock__lock" aria-hidden />
        <div>
          <b>รหัสปลดล็อก</b>
          <span>เติมคำที่หายไปให้ถูก แล้วบัตรเชิญจะเปิดให้ตอบรับ</span>
        </div>
      </div>
      <p className="unlock__line">
        “{u.parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < u.parts.length - 1 ? <span className={"unlock__blank" + (words ? " is-filled" : "")}>{words ? words[i] : "xxx"}</span> : null}
          </span>
        ))}”
      </p>
      <div className="unlock__choices" role="radiogroup" aria-label="เลือกคำตอบ">
        {u.choices.map((ws, i) => (
          <button key={i} type="button" role="radio" aria-checked={pick === i} disabled={busy}
            className={"unlock__opt" + (pick === i ? " is-on" : "")} onClick={() => { sfx.tap(); setPick(i); }}>
            <i>{LETTERS[i]}</i>
            <span>{ws.join(" / ")}</span>
          </button>
        ))}
      </div>
      <button type="button" className="unlock__go" disabled={pick === null || busy} onClick={() => void submit()}>
        {busy ? "กำลังตรวจรหัส…" : pick === null ? "เลือก A, B หรือ C ก่อน" : "ปลดล็อก!"}
      </button>
    </motion.div>
  );
}
