"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { Me } from "./api";
import type { Step } from "./Journey";

// Step-by-step guidance for people who don't know what to do next:
//  • GuideCard: a "ขั้นที่ n จาก 7 · ต้องทำ: …" box at the top of each step.
//  • NextPointer: finds the step's next action (an element with data-next; lowest number first,
//    skipping disabled ones and ones marked data-done="1"). While it is off screen a floating pill
//    says "เลื่อนลง…" and scrolls to it when tapped; once it is on screen it pulses and shows a
//    "แตะตรงนี้" bubble (text from data-tap).

const LABEL: Record<Exclude<Step, 1>, string> = {
  2: "บัตรเชิญ", 3: "กำหนดการ", 4: "กิจกรรม", 5: "กติกาแลกของขวัญ", 6: "ห้องรอลุ้น", 7: "จับฉลาก", 8: "สรุปงาน",
};

function task(step: Exclude<Step, 1>, me: Me): string {
  const { member, drawn, inDraw, canReveal } = me;
  switch (step) {
    case 2: return member.rsvp
      ? "ตอบรับแล้ว! เลื่อนลงแล้วกดปุ่มสีทอง “ไปดูกันว่ามีอะไรบ้าง”"
      : "เลื่อนลงแล้วกดตอบรับว่าจะมางานไหม จากนั้นกดปุ่มสีทองเพื่อไปต่อ";
    case 3: return member.travel || member.rsvp === "no" ? "ดูกำหนดการวันงาน แล้วเลื่อนลงล่างสุดกดปุ่มสีทองเพื่อไปต่อ"
      : "ดูกำหนดการ แล้วเลื่อนลงเลือกว่าจะ “เอารถไปเอง” หรือ “ไปรถตู้” จากนั้นกดปุ่มสีทองเพื่อไปต่อ";
    case 4: return member.team || member.rsvp === "no" ? "ดูภารกิจทั้ง 3 แล้วเลื่อนลงล่างสุดกดปุ่มสีทองเพื่อไปต่อ"
      : "กด “สุ่มทีมของฉัน!” เพื่อเข้าทีมแพะ แล้วดูภารกิจทั้ง 3 จากนั้นกดปุ่มสีทองเพื่อไปต่อ";
    case 5: return drawn ? "คุณจับฉลากแล้ว เลื่อนลงกดปุ่มด้านล่างเพื่อดูผลของคุณ"
      : member.drawOpt === "in" ? "เลื่อนลงแล้วกด “ไปจับฉลาก”"
      : member.drawOpt === "out" ? "คุณเลือกไม่ร่วมแลกของขวัญ เปลี่ยนใจกด “พ.พร้อม!” ได้ หรือกดปุ่มด้านล่างไปหน้าสรุป"
      : !member.wish ? "อ่านกติกา แล้วกรอก “ของที่อยากได้” ไม่เกิน 3 คำ จากนั้นกด “พ.พร้อม!” เพื่อไปจับฉลาก (ไม่ร่วมกด “ขอผ่าน”)"
      : "อ่านกติกา แล้วเลื่อนลงกด “พ.พร้อม!” เพื่อไปจับฉลาก (ไม่ร่วมกด “ขอผ่าน”)";
    case 6: return !inDraw ? "รอบนี้คุณไม่ได้ร่วมแลกของขวัญ กดปุ่มด้านล่างไปหน้าสรุปได้เลย"
      : canReveal ? (drawn ? "กดปุ่มสีชมพูเพื่อดูผลจับฉลากของคุณ" : "กดปุ่มสีชมพูเพื่อขึ้นเวทีจับฉลาก")
      : "ทีมงานพักการจับฉลากไว้ รอสักครู่ หน้านี้จะอัปเดตเอง";
    case 7: return drawn
      ? "คุณจับแล้ว กด “พ. พร้อมลุ้น!” เพื่อดูผลอีกครั้ง แล้วกดบันทึกภาพเก็บไว้"
      : "1) กด “พ. พร้อมลุ้น!”  2) รอวงล้อหมุน  3) กด “เปิดม่าน!” ดูว่าได้ใคร";
    case 8: return "ครบทุกขั้นแล้ว! เจอกันวันงาน · ย้อนดูบัตรเชิญหรือผลจับฉลากได้จากปุ่มด้านล่าง";
  }
}

export function GuideCard({ step, me }: { step: Step; me: Me }) {
  if (step === 1) return null;
  // Same numbering as the "STEP 0n" headers (step 1 is choosing your name).
  const n = step, total = 8;
  return (
    <div className="guide" role="note">
      <div className="guide__top">
        <span className="guide__n">ขั้นที่ {n} จาก {total}</span>
        <span className="guide__label">{LABEL[step]}</span>
      </div>
      <div className="guide__bar" aria-hidden><i style={{ width: `${(n / total) * 100}%` }} /></div>
      <p className="guide__task"><b>ต้องทำ:</b> {task(step, me)}</p>
    </div>
  );
}

function findNext(root: ParentNode): HTMLElement | null {
  const els = Array.from(root.querySelectorAll<HTMLElement>("[data-next]")).filter(el =>
    el.dataset.done !== "1" && !(el as HTMLButtonElement).disabled && el.getAttribute("aria-disabled") !== "true" && el.offsetParent !== null);
  els.sort((a, b) => Number(a.dataset.next) - Number(b.dataset.next));
  return els[0] ?? null;
}

export function NextPointer({ step }: { step: Step }) {
  const reduce = useReducedMotion();
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [below, setBelow] = useState<boolean | null>(null); // null: on screen
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Re-find the next action whenever the page changes (answers, draw modes…).
  useEffect(() => {
    setReady(false);
    const app = document.querySelector(".app");
    if (!app) return;
    const scan = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setTarget(findNext(app)), 150); };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(app, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled", "data-done", "data-next"] });
    const t = setTimeout(() => setReady(true), 1200); // let the step animate in first
    return () => { mo.disconnect(); clearTimeout(timer.current); clearTimeout(t); };
  }, [step]);

  // Track whether it is on screen; pulse it when it is.
  useEffect(() => {
    document.querySelectorAll(".is-next").forEach(el => el !== target && el.classList.remove("is-next"));
    if (!target) { setBelow(null); return; }
    const io = new IntersectionObserver(([e]) => {
      const on = e.isIntersecting;
      target.classList.toggle("is-next", on);
      setBelow(on ? null : e.boundingClientRect.top > 0);
    }, { threshold: 0.6 });
    io.observe(target);
    return () => { io.disconnect(); target.classList.remove("is-next"); };
  }, [target]);

  // Stay out of the way: hide while the user scrolls, come back once they stop,
  // and tuck away after a while so it never sits on top of what they read.
  const [idle, setIdle] = useState(true);
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 1400); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); clearTimeout(t); };
  }, []);
  useEffect(() => { setTucked(false); }, [target, step]);
  const visible = !!(ready && target && below !== null && idle);
  useEffect(() => {
    if (!visible || tucked) return;
    const t = setTimeout(() => setTucked(true), 6000);
    return () => clearTimeout(t);
  }, [visible, tucked]);

  const show = visible;
  const hint = target?.dataset.hint || "ไปต่อ";
  return (
    <AnimatePresence>
      {show ? (
        <motion.button
          type="button"
          className={"nextpill" + (tucked ? " is-tucked" : "")}
          aria-label={(below ? "เลื่อนลง" : "เลื่อนขึ้น") + "เพื่อ" + hint}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          onClick={() => target!.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" })}
        >
          <motion.span className="nextpill__arrow" aria-hidden animate={reduce ? {} : { y: below ? [0, 5, 0] : [0, -5, 0] }} transition={{ duration: 0.9, repeat: Infinity }}>
            {below ? "↓" : "↑"}
          </motion.span>
          {tucked ? null : <span className="nextpill__txt">{below ? "เลื่อนลง" : "เลื่อนขึ้น"}เพื่อ{hint}</span>}
        </motion.button>
      ) : null}
    </AnimatePresence>
  );
}
