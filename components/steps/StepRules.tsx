"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { GiftBox } from "../Art";
import type { Ctx } from "../Journey";
import { sfx } from "../sound";
import { BigButton, LiveGoat, StepHeader } from "../ui";

// STEP 05 — gift exchange rules, then opt in (and go straight to the draw) or out.
export function StepRules({ c }: { c: Ctx }) {
  const { event, member, drawn } = c.me;
  const [busy, setBusy] = useState<"in" | "out" | null>(null);
  const [words, setWords] = useState<string[]>(() => {
    const w = (member.wish ?? "").split(" ").filter(Boolean);
    return [w[0] ?? "", w[1] ?? "", w[2] ?? ""];
  });
  const wish = words.map(w => w.trim().replace(/\s+/g, "")).filter(Boolean).join(" ");
  const wishChanged = wish !== (member.wish ?? "");

  async function saveWish() {
    if (!wish) { c.toast("กรอกของที่อยากได้อย่างน้อย 1 คำ"); return false; }
    if (!wishChanged) return true;
    const ok = await c.act("wish", wish);
    if (ok) c.toast("บันทึกของที่อยากได้แล้ว");
    return ok;
  }
  const money = event.minGift.toLocaleString("th-TH");

  async function choose(v: "in" | "out") {
    if (v === "in") {
      if (!wish) { c.toast("บอกของที่อยากได้ก่อน (ไม่เกิน 3 คำ)"); document.getElementById("wish-1")?.focus(); return; }
      if (!(await saveWish())) return;
      // Go to the stage straight away; the answer is saved in the background.
      sfx.bleat(1.1); sfx.fanfare(); c.celebrate({ ms: 1500 }); c.toast("ไปจับฉลากกันเลย!");
      c.patch(m => ({ ...m, inDraw: true, canReveal: m.drawn || m.phase === "open", member: { ...m.member, drawOpt: "in" } }));
      c.go(7);
      if (!(await c.act("draw", "in"))) { await c.refresh(); c.go(5); }
      return;
    }
    setBusy(v);
    const ok = await c.act("draw", v);
    setBusy(null);
    if (!ok) return;
    c.toast("บันทึกแล้ว ไม่ร่วมแลกของขวัญรอบนี้");
  }

  return (
    <section className="rules">
      <StepHeader n={5} kicker={"ขั้นต่ำ " + money + " บาท"} title="กติกาแลกของขวัญ พ." />
      <div className="rules__hero">
        <LiveGoat size={110} outfit="tux" prop="gift" glasses="round" moveKind="hop" />
        <motion.div animate={{ rotate: [-3, 3, -3], y: [0, -6, 0] }} transition={{ duration: 1.6, repeat: Infinity }}><GiftBox size={120} /></motion.div>
        <LiveGoat size={110} hat="party" prop="sign" mood="wink" moveKind="sway" flip />
      </div>
      <ol className="rules__list card">
        {event.rules.map((r, i) => (
          <motion.li key={i} initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }}>
            <span className="rules__n">{i + 1}</span>
            <span>{r.replaceAll("{min}", money)}</span>
          </motion.li>
        ))}
      </ol>
      <div className="card ideas">
        <h3>ไอเดียของขวัญ พ.</h3>
        <ul className="ideas__chips">{event.giftExamples.map(g => <li key={g}>{g}</li>)}</ul>
      </div>

      <div className="card wishcard" data-next="1" data-done={member.wish && !wishChanged ? "1" : "0"} data-hint="กรอกของที่อยากได้" data-tap="พิมพ์ของที่อยากได้ตรงนี้">
        <h3>ของที่อยากได้</h3>
        <p className="note">ไม่เกิน 3 คำ ช่องละคำ เช่น “ของ · แต่ง · บ้าน” คนที่จับได้ชื่อคุณจะเห็นคำนี้</p>
        <div className="wish__boxes">
          {words.map((w, i) => (
            <input key={i} id={"wish-" + (i + 1)} value={w} maxLength={20} placeholder={["ของ", "แต่ง", "บ้าน"][i]}
              aria-label={`ของที่อยากได้ คำที่ ${i + 1}`} autoComplete="off" enterKeyHint={i < 2 ? "next" : "done"}
              onChange={e => setWords(ws => ws.map((x, j) => (j === i ? e.target.value.replace(/\s+/g, "") : x)))}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (i < 2) document.getElementById("wish-" + (i + 2))?.focus(); else void saveWish(); } }} />
          ))}
        </div>
        {member.wish || member.drawOpt || drawn ? (
          <button type="button" className="wish__save" disabled={!wish || !wishChanged} onClick={() => void saveWish()}>
            {wishChanged ? "บันทึก" : "บันทึกแล้ว"}
          </button>
        ) : null}
      </div>

      <div className="card optin">
        <h3>จะร่วมแลกของขวัญไหม?</h3>
        {!drawn ? (
          <>
            <p className="note">กด “พ.พร้อม!” แล้วไปจับฉลากได้ทันที</p>
            <div className="choice" data-next="2" data-done={member.drawOpt ? "1" : "0"} data-hint="เลือกร่วมแลกของขวัญ" data-tap="เลือกตรงนี้">
              <button type="button" className={"choice__btn" + (member.drawOpt === "in" ? " is-on" : "")} disabled={!!busy} onClick={() => choose("in")}>
                <b>พ.พร้อม!</b><span>ร่วมจับฉลากแลกของขวัญ</span>
              </button>
              <button type="button" className={"choice__btn choice__btn--no" + (member.drawOpt === "out" ? " is-on" : "")} disabled={!!busy} onClick={() => choose("out")}>
                <b>ขอผ่าน</b><span>ไม่ร่วมแลกของขวัญรอบนี้</span>
              </button>
            </div>
          </>
        ) : (
          <p className="optin__closed">
            คุณจับฉลากแล้ว · ดูผลของคุณได้ที่เวทีจับฉลาก
          </p>
        )}
      </div>
      <BigButton onClick={() => c.go(member.drawOpt === "in" || drawn ? 7 : 8)} variant={member.drawOpt ? "gold" : "ghost"} next={member.drawOpt || drawn ? 3 : undefined} hint={drawn ? "ดูผลจับฉลาก" : "ไปขั้นต่อไป"} tap="แตะเพื่อไปต่อ">
        {drawn ? "ดูผลจับฉลากของฉัน" : member.drawOpt === "in" ? "ไปจับฉลาก" : "ข้ามไปหน้าสรุป"}
      </BigButton>
    </section>
  );
}
