"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, fullName, type ChudThaiPublic, type PublicMember } from "./api";
import { Portrait } from "./Art";
import { Goat } from "./Goat";
import { Confetti, type ConfettiHandle } from "./Confetti";
import { sfx } from "./sound";
import { LiveGoat } from "./ui";
import { StepWho } from "./steps/StepWho";

type Result = { tally: { id: string; votes: number }[]; goats: { id: string; mission: string; votes: number; caught: boolean }[]; allCaught: boolean; winners: string[] };
type View = {
  me: PublicMember;
  phase: "off" | "playing" | "voting" | "revealed";
  goatCount: number;
  inGame: boolean;
  role: { goat: true; mission: string; partners: string[] } | { goat: false } | null;
  seen: boolean;
  roleChanged?: boolean;
  players: PublicMember[];
  myVote: string[] | null;
  voted: number;
  total: number;
  result: Result | null;
  iWon: boolean | null;
  chudthai: ChudThaiPublic | null;
};

// /game — เกมจับแพะ + Chud Thai on each member's phone. Each phone shows only its own role.
// /vote — the goat vote on the day (its own link / QR code), same data.
export default function GoatGame({ mode = "game" }: { mode?: "game" | "vote" }) {
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState<{ status: number; msg: string } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [pick, setPick] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const boom = useRef<ConfettiHandle>(null);
  const celebrated = useRef(false);

  const load = useCallback(async () => {
    try { const d = await api<View>("/api/game"); setV(d); setErr(null); }
    catch (e) { setErr({ status: e instanceof ApiError ? e.status : 0, msg: e instanceof Error ? e.message : "โหลดไม่สำเร็จ" }); }
  }, []);
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (v?.myVote && !pick.length) setPick(v.myVote); }, [v?.myVote, pick.length]);
  useEffect(() => {
    if (v?.phase === "revealed" && v.iWon && !celebrated.current) { celebrated.current = true; sfx.fanfare(); boom.current?.burst({ ms: 4000 }); }
  }, [v?.phase, v?.iWon]);

  if (err && !v) {
    return (
      <main className={"gg" + (err.status === 401 ? "" : " gg--msg")}>
        {err.status === 401 ? null : <Goat size={120} mood="wow" />}
        {err.status === 401 ? <SignIn onIn={() => void load()} /> : <><h1>โหลดเกมไม่สำเร็จ</h1><p>{err.msg}</p><button type="button" className="gg__btn" onClick={() => void load()}>ลองใหม่</button></>}
      </main>
    );
  }
  if (!v) return <main className="gg gg--msg"><p>กำลังโหลด…</p></main>;

  // POST replies carry the game view only (no profile / Chud Thai): keep the rest
  const merge = (d: Partial<View>) => setV(p => (p ? { ...p, ...d } : p));
  const others = v.players.filter(p => p.id !== v.me.id);
  const byId = new Map(v.players.map(p => [p.id, p]));
  const flip = () => {
    const next = !flipped;
    setFlipped(next);
    if (next) { sfx.whoosh(); if (!v.seen || v.roleChanged) api<Partial<View>>("/api/game", { json: { action: "seen" } }).then(merge).catch(() => {}); }
  };
  const toggle = (id: string) => {
    sfx.tap();
    setPick(p => (p.includes(id) ? p.filter(x => x !== id) : p.length >= v.goatCount ? [...p.slice(1), id] : [...p, id]));
  };
  const submit = async () => {
    setBusy(true); setNote("");
    try { merge(await api<Partial<View>>("/api/game", { json: { action: "vote", targets: pick } })); sfx.chime(); setNote("ส่งโหวตแล้ว แก้ได้จนกว่าจะเฉลย"); }
    catch (e) { setNote(e instanceof Error ? e.message : "ส่งไม่สำเร็จ"); }
    finally { setBusy(false); }
  };
  const goatLabel = `${v.goatCount} ตัว`;

  return (
    <main className="gg">
      <Confetti ref={boom} />
      <header className="gg__head">
        <LiveGoat size={64} hat="cap" mood="wink" moveKind="sway" />
        <div>
          <span className="gg__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · Mission 1</span>
          <h1>{mode === "vote" ? "โหวตจับแพะ" : "เกมจับแพะ"}</h1>
        </div>
      </header>

      {v.phase === "off" ? (
        <section className="gg__card">
          <h2>เกมยังไม่เริ่ม</h2>
          <p>รอทีมจัดงานกดเริ่ม แล้วหน้านี้จะแสดงบทบาทลับของคุณเอง</p>
          <Rules n={v.goatCount} />
        </section>
      ) : !v.inGame ? (
        <section className="gg__card">
          <h2>รอบนี้คุณไม่ได้อยู่ในเกม</h2>
          <p>ถ้าคิดว่าผิด บอกทีมจัดงานได้เลย ยังดูผลตอนเฉลยได้ที่หน้านี้</p>
        </section>
      ) : null}

      {mode === "game" && v.inGame && (v.phase === "playing" || v.phase === "voting") && v.role ? (
        <section className="gg__rolewrap">
          {v.roleChanged && !flipped ? <p className="gg__note gg__note--warn">มีเพื่อนออกจากเกม แตะการ์ดเพื่อเช็กบทบาทของคุณอีกครั้ง (อาจเปลี่ยนหรือไม่เปลี่ยนก็ได้)</p> : null}
          <p className="gg__hint">{flipped ? "ดูเสร็จแล้วแตะการ์ดเพื่อปิด" : "แตะการ์ดเพื่อดูบทบาทลับ · อย่าให้ใครเห็นจอ!"}</p>
          <button type="button" className={"gg__role" + (flipped ? " is-open" : "") + (flipped && v.role.goat ? " is-goat" : "")} onClick={flip} aria-label={flipped ? "ปิดบทบาท" : "เปิดดูบทบาท"}>
            <span className="gg__face gg__face--back">
              <Goat size={110} hat="party" mood="wow" />
              <b>บทบาทลับของ {v.me.nickname}</b>
              <small>แตะเพื่อเปิด</small>
            </span>
            <span className="gg__face gg__face--front">
              {v.role.goat ? (
                <>
                  <span className="gg__tag gg__tag--goat">คุณคือแพะ!</span>
                  <Goat size={96} mood="wink" hat="cap" />
                  <b className="gg__mission-k">ภารกิจลับ</b>
                  <span className="gg__mission">{v.role.mission}</span>
                  {v.role.partners.length ? <small>แพะอีก {v.role.partners.length} ตัว: <b>{v.role.partners.join(", ")}</b> (ช่วยกันเนียนนะ)</small> : null}
                  <small>ทำภารกิจให้สำเร็จโดยไม่ถูกจับได้ ถ้ารอดตอนโหวต แพะได้รางวัล</small>
                </>
              ) : (
                <>
                  <span className="gg__tag">คุณคือคนจับแพะ</span>
                  <Goat size={96} mood="happy" prop="flag" />
                  <span className="gg__mission">มีแพะแฝงตัวอยู่ {goatLabel} แต่ละตัวมีภารกิจลับ สังเกตว่าใครทำตัวแปลก ๆ</span>
                  <small>ถ้าทุกคนช่วยกันโหวตจับแพะได้ครบ ทุกคนที่ไม่ใช่แพะได้รางวัล</small>
                </>
              )}
            </span>
          </button>
        </section>
      ) : null}

      {mode === "game" && v.phase === "playing" && v.inGame ? (
        <section className="gg__card gg__card--slim"><p>ยังไม่เปิดโหวต เก็บความลับไว้ให้ดี วันงานทีมจัดงานจะเปิดโหวต แล้วหน้านี้จะให้เลือกผู้ต้องสงสัย {goatLabel}</p></section>
      ) : null}

      {mode === "game" && v.phase === "voting" && v.inGame ? (
        <section className="gg__card gg__go">
          <h2>เปิดโหวตจับแพะแล้ว!</h2>
          <p>{v.myVote ? "คุณโหวตแล้ว แก้โหวตได้จนกว่าจะเฉลย" : `เลือกผู้ต้องสงสัย ${v.goatCount} คน`}</p>
          <a className="gg__btn" href="/vote">{v.myVote ? "ดู / แก้โหวต" : "ไปโหวต"}</a>
        </section>
      ) : null}

      {mode === "vote" && v.inGame && v.phase === "playing" ? (
        <section className="gg__card"><h2>ยังไม่เปิดโหวต</h2><p>ทีมจัดงานจะเปิดโหวตวันงาน แล้วสแกน QR นี้อีกครั้ง</p><a className="gg__link" href="/game">ดูบทบาทลับของคุณ →</a></section>
      ) : null}

      {mode === "vote" && v.phase === "voting" && v.inGame ? (
        <section className="gg__card">
          <h2>โหวตจับแพะ</h2>
          <p>เลือก <b>{v.goatCount}</b> คนที่คิดว่าเป็นแพะ ({pick.length}/{v.goatCount}) · โหวตแล้ว {v.voted}/{v.total} คน</p>
          <div className="gg__pick">
            {others.map(p => (
              <button key={p.id} type="button" className={"gg__who" + (pick.includes(p.id) ? " is-on" : "")} onClick={() => toggle(p.id)} aria-pressed={pick.includes(p.id)}>
                <Portrait art={p.art} photo={p.photo} alt={fullName(p)} className="portrait--sm" />
                <span>{p.nickname}</span>
              </button>
            ))}
          </div>
          <button type="button" className="gg__btn" disabled={busy || pick.length !== v.goatCount} onClick={() => void submit()}>
            {busy ? "กำลังส่ง…" : v.myVote ? "แก้โหวต" : "ส่งโหวต"}
          </button>
          {note ? <p className="gg__note">{note}</p> : v.myVote ? <p className="gg__note">โหวตแล้ว: {v.myVote.map(id => byId.get(id)?.nickname).join(", ")}</p> : null}
        </section>
      ) : null}

      {v.phase === "revealed" && v.result ? <Reveal v={v} r={v.result} byId={byId} /> : null}

      {mode === "game" && v.phase !== "off" && v.phase !== "revealed" ? (
        <section className="gg__card"><h2>กติกาจับแพะ</h2><Rules n={v.goatCount} /></section>
      ) : null}

      {mode === "game" ? (
        <section className={"gg__card gg__next" + (v.chudthai ? "" : " is-locked")}>
          <span className="gg__kicker">Mission ต่อไป</span>
          {v.chudthai
            ? <><h2>Mission 2 · Chud Thai เปิดแล้ว!</h2><a className="gg__btn" href="/chudthai">ดูกติกา Chud Thai</a></>
            : <><h2>Mission 2 · รอก่อนนะ</h2><p>จะเปิดเผยในวันงาน</p></>}
        </section>
      ) : null}
    </main>
  );
}

// Signing in right here (QR codes lead straight to /vote): pick your name + answer your unlock words.
function SignIn({ onIn }: { onIn: () => void }) {
  const [members, setMembers] = useState<PublicMember[]>([]);
  const [msg, setMsg] = useState("");
  useEffect(() => { api<{ members: PublicMember[] }>("/api/public").then(d => setMembers(d.members)).catch(() => setMsg("โหลดรายชื่อไม่สำเร็จ ลองใหม่อีกครั้ง")); }, []);
  const toast = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 4000); };
  return (
    <>
      <p className="gg__hint">เลือกชื่อของคุณก่อน (ครั้งเดียวต่อเครื่อง)</p>
      <StepWho members={members} onIn={onIn} toast={toast} />
      {msg ? <div className="toast" role="status">{msg}</div> : null}
    </>
  );
}

function Rules({ n }: { n: number }) {
  return (
    <ol className="gg__rules">
      <li>ระบบสุ่ม <b>แพะ {n} ตัว</b> แฝงอยู่ในหมู่เรา แต่ละตัวได้ภารกิจลับ</li>
      <li>ทุกคนเห็นแค่บทบาทของตัวเองบนมือถือ</li>
      <li>ท้ายงานทุกคนโหวตเลือกผู้ต้องสงสัย {n} คน</li>
      <li>จับแพะได้ครบ → <b>ทุกคนยกเว้นแพะได้รางวัล</b> · แพะตัวไหนรอด → <b>แพะที่รอดได้รางวัล</b></li>
    </ol>
  );
}

function Reveal({ v, r, byId }: { v: View; r: Result; byId: Map<string, PublicMember> }) {
  const max = Math.max(1, ...r.tally.map(t => t.votes));
  return (
    <section className="gg__card gg__reveal">
      <h2>{r.allCaught ? "จับแพะได้ครบ!" : "แพะรอด!"}</h2>
      <p className="gg__outcome">{r.allCaught ? "ทุกคนที่ไม่ใช่แพะได้รางวัล" : `แพะที่รอดได้รางวัล: ${r.goats.filter(g => !g.caught).map(g => byId.get(g.id)?.nickname).join(", ")}`}</p>
      {v.iWon ? <p className="gg__won">คุณได้รางวัล! ไปรับกับทีมจัดงานได้เลย</p> : null}
      <div className="gg__goats">
        <AnimatePresence>
          {r.goats.map((g, i) => {
            const m = byId.get(g.id);
            return (
              <motion.div key={g.id} className={"gg__goat" + (g.caught ? " is-caught" : " is-free")} initial={{ opacity: 0, y: 30, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.2 + i * 0.35 }}>
                {m ? <Portrait art={m.art} photo={m.photo} alt={fullName(m)} className="portrait--md" /> : null}
                <b>{m?.nickname ?? "?"}{g.id === v.me.id ? " (คุณ)" : ""}</b>
                <span className="gg__stamp">{g.caught ? "ถูกจับ" : "รอด"}</span>
                <small>ภารกิจ: {g.mission}</small>
                <small>{g.votes} โหวต</small>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <h3>คะแนนโหวต</h3>
      <ul className="gg__tally">
        {r.tally.filter(t => t.votes > 0).map(t => (
          <li key={t.id} className={r.goats.some(g => g.id === t.id) ? "is-goat" : ""}>
            <span>{byId.get(t.id)?.nickname ?? "?"}</span>
            <i style={{ width: (t.votes / max) * 100 + "%" }} />
            <b>{t.votes}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
