"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type Me, type PublicMember } from "./api";
import { Confetti, type ConfettiHandle } from "./Confetti";
import { setSound, soundOn } from "./sound";
import { Toast } from "./ui";
import { GuideCard, NextPointer } from "./Guide";
import { StepWho } from "./steps/StepWho";
import { StepInvite } from "./steps/StepInvite";
import { StepProgram } from "./steps/StepProgram";
import { StepActivities } from "./steps/StepActivities";
import { StepRules } from "./steps/StepRules";
import { StepWaiting } from "./steps/StepWaiting";
import { StepGame } from "./steps/StepGame";
import { StepFinale } from "./steps/StepFinale";

export type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
const STEP_KEY = "pgoat:step";

// Where a returning member lands, based on what they already answered on the server.
function resumeStep(me: Me): Step {
  if (me.drawn || me.member.drawOpt === "in") return 7;
  if (me.member.drawOpt) return 6;
  if (me.member.rsvp) return 3;
  return 2;
}

export type Ctx = {
  me: Me;
  members: PublicMember[];
  go: (s: Step) => void;
  act: (type: "open" | "wish" | "travel" | "team" | "rsvp" | "draw", value?: string) => Promise<boolean>;
  refresh: () => Promise<void>;
  patch: (fn: (m: Me) => Me) => void; // optimistic local update, the server answer replaces it

  toast: (m: string) => void;
  celebrate: (o?: { fireworks?: boolean; ms?: number }) => void;
  logout: () => Promise<void>;
};

export default function Journey() {
  const [members, setMembers] = useState<PublicMember[] | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [booting, setBooting] = useState(true);
  const [sending, setSending] = useState(0);
  const [bootError, setBootError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [sound, setSoundState] = useState(true);
  const confetti = useRef<ConfettiHandle>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMsg(null), 3600);
  }, []);

  const go = useCallback((s: Step) => {
    setStep(s);
    try { sessionStorage.setItem(STEP_KEY, String(s)); } catch {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const boot = useCallback(async () => {
    setBooting(true); setBootError(null);
    try {
      const pub = await api<{ members: PublicMember[] }>("/api/public");
      setMembers(pub.members);
      try {
        const m = await api<Me>("/api/me");
        setMe(m);
        let saved: Step | null = null;
        try { const v = Number(sessionStorage.getItem(STEP_KEY)); if (v >= 2 && v <= 8) saved = v as Step; } catch {}
        setStep(saved ?? resumeStep(m));
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 401)) throw e;
        setMe(null); setStep(1);
      }
    } catch (e) {
      setBootError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    setSoundState(soundOn());
    void boot();
    const q = new URLSearchParams(location.search).get("e");
    if (q === "link") toast("ลิงก์บัตรเชิญนี้ใช้ไม่ได้แล้ว เลือกชื่อของคุณแทนได้เลย");
    if (q) history.replaceState(null, "", "/");
  }, [boot, toast]);

  const refresh = useCallback(async () => {
    try { setMe(await api<Me>("/api/me")); } catch (e) { if (e instanceof ApiError && e.status === 401) { setMe(null); setStep(1); } }
  }, []);

  const act = useCallback(async (type: "open" | "wish" | "travel" | "team" | "rsvp" | "draw", value?: string) => {
    setSending(n => n + 1);
    // Show the choice right away; the server answer replaces it (or a refresh undoes it).
    const key = type === "rsvp" ? "rsvp" : type === "travel" ? "travel" : type === "draw" ? "drawOpt" : null;
    const optimistic = !!key && !!value;
    if (optimistic) setMe(m => m ? { ...m, member: { ...m.member, [key!]: value } } as Me : m);
    try {
      setMe(await api<Me>("/api/me/action", { json: { type, value } }));
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
      if (optimistic || (e instanceof ApiError && e.status === 409)) void refresh();
      return false;
    } finally {
      setSending(n => n - 1);
    }
  }, [toast, refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    try { sessionStorage.removeItem(STEP_KEY); } catch {}
    setMe(null); setStep(1);
  }, []);

  const patch = useCallback((fn: (m: Me) => Me) => setMe(m => (m ? fn(m) : m)), []);

  // Load every portrait once up front so the draw spin never shows blank faces.
  useEffect(() => {
    members?.forEach(m => { const src = m.art || m.photo; if (src) { const im = new Image(); im.src = src; } });
  }, [members]);

  const celebrate = useCallback((o?: { fireworks?: boolean; ms?: number }) => confetti.current?.burst(o), []);

  const ctx: Ctx | null = me && members ? { me, members, go, act, refresh, patch, toast, celebrate, logout } : null;

  return (
    <div className="app">
      <div className="stagebg" aria-hidden>
        <div className="stagebg__beam stagebg__beam--l" />
        <div className="stagebg__beam stagebg__beam--r" />
      </div>
      <button
        type="button"
        className="soundbtn"
        aria-pressed={sound}
        onClick={() => { const v = !sound; setSound(v); setSoundState(v); }}
      >
        {sound ? "เสียง: เปิด" : "เสียง: ปิด"}
      </button>

      {booting ? (
        <div className="boot"><div className="boot__p">พ.</div><p>กำลังเรียกแพะมารวมตัว…</p></div>
      ) : bootError ? (
        <div className="boot">
          <div className="boot__p">พ.</div>
          <p>{bootError}</p>
          <button type="button" className="bigbtn bigbtn--gold" onClick={() => void boot()}><span>ลองอีกครั้ง</span></button>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.main
            key={step}
            className={"step step--" + step}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            transition={{ duration: 0.35 }}
          >
            {ctx && step > 1 ? <GuideCard step={step} me={ctx.me} /> : null}
            {step === 1 || !ctx ? (
              <StepWho
                members={members ?? []}
                onIn={(m) => { setMe(m); go(2); }}
                toast={toast}
                resumeName={me?.member.nickname}
              />
            ) : step === 2 ? <StepInvite c={ctx} />
              : step === 3 ? <StepProgram c={ctx} />
              : step === 4 ? <StepActivities c={ctx} />
              : step === 5 ? <StepRules c={ctx} />
              : step === 6 ? <StepWaiting c={ctx} />
              : step === 7 ? <StepGame c={ctx} />
              : <StepFinale c={ctx} />}
          </motion.main>
        </AnimatePresence>
      )}

      {ctx && step > 1 ? (
        <nav className="dots" aria-label="ขั้นตอน">
          {([2, 3, 4, 5, 6, 7, 8] as Step[]).map(s => (
            <button
              key={s}
              type="button"
              className={"dots__dot" + (s === step ? " is-on" : "")}
              aria-label={"ไปขั้นตอนที่ " + s}
              aria-current={s === step ? "step" : undefined}
              disabled={s === 7 && !ctx.me.inDraw}
              onClick={() => go(s)}
            />
          ))}
        </nav>
      ) : null}
      {!booting && !bootError ? <NextPointer step={step} /> : null}
      <Confetti ref={confetti} />
      <AnimatePresence>
        {sending > 0 ? (
          <motion.div key="sending" className="sending" role="status" aria-live="polite"
            initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
            <span className="spinner" aria-hidden /> กำลังส่งข้อมูลไปยังระบบ…
          </motion.div>
        ) : null}
      </AnimatePresence>
      <Toast msg={msg} />
    </div>
  );
}
