"use client";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";

export type Quiz = { parts: string[] };

// "รหัสปลดล็อก" on the sign-in screen: the member's famous line with a typing box in each blank.
// No hints or choices: they have to find the words themselves. The server checks the answer;
// a wrong one shakes the card (the typed words stay, so a typo is easy to fix).
export function UnlockCard({ name, quiz, onSubmit, onBack }: {
  name: string; quiz: Quiz; onSubmit: (typed: string[]) => Promise<boolean>; onBack: () => void;
}) {
  const n = quiz.parts.length - 1;
  const [vals, setVals] = useState<string[]>(() => Array(n).fill(""));
  const [busy, setBusy] = useState(false);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const shake = useAnimationControls();
  const reduce = useReducedMotion();
  const ready = vals.every(v => v.trim());

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    const ok = await onSubmit(vals.map(v => v.trim()));
    if (ok) return; // the envelope opens; this card goes away
    setBusy(false);
    if (!reduce) void shake.start({ x: [0, -12, 12, -8, 8, 0], transition: { duration: 0.45 } });
    refs.current[0]?.focus();
  }

  return (
    <motion.form className="unlock" animate={shake} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} onSubmit={submit}
      data-next="1" data-done={ready ? "1" : "0"} data-hint="ใส่รหัสปลดล็อก" data-tap="พิมพ์คำที่หายไปตรงนี้">
      <div className="unlock__head">
        <span className="unlock__lock" aria-hidden />
        <div>
          <b>รหัสปลดล็อก · {name}</b>
          <span>พิสูจน์ว่าเป็นตัวจริง! พิมพ์คำที่หายไปในประโยคของคุณ ช่องละคำ</span>
        </div>
      </div>
      <p className="unlock__line">
        “{quiz.parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < n ? (
              <input
                ref={el => { refs.current[i] = el; }}
                className="unlock__box"
                value={vals[i]}
                size={Math.max(4, vals[i].length + 1)}
                maxLength={40}
                placeholder={n > 1 ? `ช่อง ${i + 1}` : "พิมพ์ตรงนี้"}
                aria-label={`คำที่หายไป ช่องที่ ${i + 1} จาก ${n}`}
                autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                enterKeyHint={i < n - 1 ? "next" : "go"}
                disabled={busy}
                onChange={e => setVals(v => v.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={e => { if (e.key === "Enter" && i < n - 1) { e.preventDefault(); refs.current[i + 1]?.focus(); } }}
              />
            ) : null}
          </span>
        ))}”
      </p>
      <button type="submit" className="unlock__go" disabled={!ready || busy}>
        {busy ? "กำลังตรวจรหัส…" : ready ? "ปลดล็อก!" : n > 1 ? `พิมพ์ให้ครบ ${n} ช่องก่อน` : "พิมพ์คำที่หายไปก่อน"}
      </button>
      <p className="unlock__tip">นึกไม่ออก? ไปถามทีมงานได้ · ไม่ต้องสนเว้นวรรค</p>
      <button type="button" className="unlock__back" disabled={busy} onClick={onBack}>ไม่ใช่ชื่อฉัน เลือกชื่อใหม่</button>
    </motion.form>
  );
}
