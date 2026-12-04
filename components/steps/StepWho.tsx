"use client";
import { motion, useReducedMotion } from "framer-motion";
import { useMemo, useState } from "react";
import { api, ApiError, fullName, type Me, type PublicMember } from "../api";
import { UnlockCard, type Quiz } from "../Unlock";
import { Envelope, Logo, Portrait, Sparkle } from "../Art";
import { Goat } from "../Goat";
import { sfx } from "../sound";
import { BigButton, GoatParade, LiveGoat } from "../ui";

// STEP 01 — Who are you? Pick a nickname and open the envelope.
export function StepWho({ members, onIn, toast, resumeName }: {
  members: PublicMember[]; onIn: (m: Me) => void; toast: (m: string) => void; resumeName?: string;
}) {
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<Me | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const reduce = useReducedMotion();
  const faces = useMemo(() => members.filter(m => m.art || m.photo), [members]);
  const crowd = faces.length ? [...faces, ...faces].slice(0, Math.max(12, faces.length)) : [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!id) return toast("เลือกชื่อเล่นของคุณก่อน");
    setBusy(true);
    try {
      // Ask for the name's unlock question first (so nobody opens a friend's invitation).
      const q = await api<{ quiz: Quiz | null; lockedFor: number }>("/api/auth/quiz?memberId=" + encodeURIComponent(id));
      if (q.lockedFor) { toast(`ชื่อนี้ถูกล็อกไว้ เพราะตอบรหัสผิดหลายครั้ง ลองใหม่ในอีก ${q.lockedFor} นาที`); setBusy(false); return; }
      if (q.quiz) { setQuiz(q.quiz); setBusy(false); return; }
      await signIn();
    } catch (err) {
      toast(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
      setBusy(false);
    }
  }

  async function unlock(typed: string[]) {
    try {
      await signIn(typed);
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
      if (err instanceof ApiError && err.status === 429) setQuiz(null);
      return false;
    }
  }

  async function signIn(typed?: string[]) {
    {
      const me = await api<Me>("/api/auth/login", { json: { memberId: id, unlock: typed } });
      sfx.fanfare();
      const opened = api<Me>("/api/me/action", { json: { type: "open" } }).catch(() => me); // runs during the animation
      setOpening(me);
      sfx.whoosh();
      setTimeout(() => sfx.bleat(1), 900);
      setTimeout(() => sfx.bleat(1.25), 1300);
      setTimeout(() => { void opened.then(onIn); }, reduce ? 400 : 3200);
    }
  }

  return (
    <section className="who">
      <div className="who__crowd" aria-hidden>
        {crowd.length ? (
          <div className="who__ring">
            {crowd.map((m, i) => (
              <motion.div
                key={m.id + i}
                className="who__face"
                style={{ ["--i" as string]: i, ["--n" as string]: crowd.length }}
                animate={reduce ? {} : { y: [0, -8, 0] }}
                transition={{ duration: 2 + (i % 4) * 0.3, repeat: Infinity, delay: i * 0.12 }}
              >
                <Portrait art={m.art} photo={m.photo} alt="" />
              </motion.div>
            ))}
          </div>
        ) : null}
        <div className="who__goats">
          <LiveGoat size={120} outfit="tux" glasses="round" prop="gift" moveKind="hop" />
          <LiveGoat size={150} hat="crown" outfit="host" prop="mic" mood="laugh" moveKind="dance" delay={0.2} />
          <LiveGoat size={120} hat="party" prop="envelope" mood="wink" moveKind="sway" delay={0.4} flip />
        </div>
      </div>

      <div className="who__title">
        <Sparkle size={30} /><Logo /><Sparkle size={22} color="#ff5fa8" />
      </div>

      {quiz ? (
        <UnlockCard name={members.find(m => m.id === id)?.nickname ?? ""} quiz={quiz} onSubmit={unlock} onBack={() => { setQuiz(null); setId(""); }} />
      ) : <form className="card who__form" onSubmit={submit}>
        <h1 className="who__q">“จดหมายเชิญฉบับนี้เป็นของใคร?”</h1>
        {resumeName ? <p className="note">ยินดีต้อนรับกลับ {resumeName}</p> : null}
        <label className="field" data-next="1" data-done={id ? "1" : "0"} data-hint="เลือกชื่อของคุณ" data-tap="แตะเพื่อเลือกชื่อของคุณ">
          <span>ชื่อเล่นของคุณ</span>
          <select id="who-name" value={id} onChange={e => setId(e.target.value)} required>
            <option value="">— เลือกชื่อ —</option>
            {members.map(m => <option key={m.id} value={m.id}>{m.nickname}</option>)}
          </select>
        </label>
        <BigButton type="submit" busy={busy} next={2} hint="เปิดบัตรเชิญ" tap="แตะเพื่อเปิดบัตรเชิญ">เปิดบัตรเชิญ</BigButton>
        <p className="note">เลือกชื่อของตัวเองนะ ต้องตอบรหัสปลดล็อกให้ถูกด้วย ห้ามแอบเปิดของเพื่อน!</p>
      </form>}

      {opening ? (
        <div className="opening" role="dialog" aria-label="กำลังเปิดบัตรเชิญ">
          <motion.div initial={{ scale: 0.6, y: 80, rotate: -6 }} animate={{ scale: 1, y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 120 }}>
            <Envelope open>
              <div className="opening__letter">
                <span>บัตรเชิญของ</span>
                <b>{fullName(opening.member)}</b>
              </div>
            </Envelope>
          </motion.div>
          {!reduce ? <GoatParade count={7} speed={4.5} /> : null}
          <motion.div className="opening__goat" initial={{ y: 200 }} animate={{ y: 0 }} transition={{ delay: 0.8, type: "spring" }}>
            <Goat size={110} hat="party" mood="laugh" prop="flag" />
          </motion.div>
        </div>
      ) : null}
    </section>
  );
}
