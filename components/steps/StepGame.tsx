"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, fullName, wishText, type PublicMember, type Reveal } from "../api";
import { Logo, Portrait, Sparkle } from "../Art";
import type { Ctx } from "../Journey";
import { sfx } from "../sound";
import { BigButton, LiveGoat, Marquee, StepHeader } from "../ui";

// ready → spinning (faces) → curtain (answer hidden, member taps) → opening (curtain parts) → result
type Mode = "ready" | "spinning" | "curtain" | "opening" | "result";

// Random faces for the slot, never the same face twice in a row. They do NOT end on the
// receiver: the answer stays behind the curtain.
function faces(pool: PublicMember[], n: number, after?: string): PublicMember[] {
  const seq: PublicMember[] = [];
  let last = after;
  for (let i = 0; i < n && pool.length; i++) {
    let pick = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1) while (pick.id === last) pick = pool[Math.floor(Math.random() * pool.length)];
    seq.push(pick); last = pick.id;
  }
  return seq;
}

const FAST = 65;          // ms per face while spinning at full speed
const MIN_FAST = 600;     // spin at least this long before braking, even if the server is quick

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

// Draws a shareable 1080×1350 card. Only the member's own result, on their own device.
async function makeCard(me: PublicMember, r: PublicMember): Promise<Blob | null> {
  const W = 1080, H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  if (!g) return null;
  try { await document.fonts?.load("700 80px Kanit"); } catch {}
  const bg = g.createRadialGradient(W / 2, 520, 80, W / 2, 620, 900);
  bg.addColorStop(0, "#9b3fd9"); bg.addColorStop(0.55, "#4a1689"); bg.addColorStop(1, "#1c0638");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // stage rays
  g.save(); g.translate(W / 2, 560); g.globalAlpha = 0.12; g.fillStyle = "#ffcf3f";
  for (let i = 0; i < 18; i++) { g.rotate((Math.PI * 2) / 18); g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -900); g.lineTo(60, -900); g.closePath(); g.fill(); }
  g.restore();
  g.textAlign = "center";
  g.fillStyle = "#ffcf3f"; g.font = "700 64px Kanit, sans-serif";
  g.fillText("ปีใหม่ พ. แพะ แบ๊ะๆ 2027", W / 2, 120, W - 80);
  g.fillStyle = "#ffffff"; g.font = "500 40px Kanit, sans-serif";
  g.fillText(fullName(me) + " ได้จับฉลากแลกของขวัญกับ", W / 2, 190, W - 80);
  // frame with bulbs
  const fx = 190, fy = 240, fw = 700, fh = 820;
  g.fillStyle = "#ffcf3f"; roundRect(g, fx - 26, fy - 26, fw + 52, fh + 52, 48); g.fill();
  g.fillStyle = "#2a0b52"; roundRect(g, fx, fy, fw, fh, 30); g.fill();
  for (let i = 0; i < 26; i++) {
    const t = i / 26, per = 2 * (fw + fh) + 104;
    let d = t * per, x = fx - 13, y = fy - 13;
    const w2 = fw + 26, h2 = fh + 26;
    if (d < w2) x += d; else if ((d -= w2) < h2) { x += w2; y += d; } else if ((d -= h2) < w2) { x += w2 - d; y += h2; } else { d -= w2; y += h2 - d; }
    g.fillStyle = i % 2 ? "#ffffff" : "#ff5fa8"; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
  }
  const src = r.art || r.photo;
  const im = src ? await loadImg(src) : null;
  g.save(); roundRect(g, fx + 20, fy + 20, fw - 40, fh - 40, 22); g.clip();
  if (im) {
    const s = Math.max((fw - 40) / im.width, (fh - 40) / im.height);
    const iw = im.width * s, ih = im.height * s;
    g.drawImage(im, fx + 20 + (fw - 40 - iw) / 2, fy + 20 + (fh - 40 - ih) / 4, iw, ih);
  } else {
    g.fillStyle = "#ffcf3f"; g.font = "800 320px Kanit, sans-serif"; g.fillText("พ.", W / 2, fy + fh / 2 + 110);
  }
  g.restore();
  g.fillStyle = "#ff5fa8"; roundRect(g, 120, 1110, W - 240, 130, 65); g.fill();
  g.fillStyle = "#ffffff"; g.font = "800 72px Kanit, sans-serif";
  g.fillText(fullName(r), W / 2, 1200, W - 280);
  g.fillStyle = "#ffcf3f"; g.font = "500 34px Kanit, sans-serif";
  g.fillText("ความลับ! ห้ามบอกใครจนถึงวันงาน", W / 2, 1300);
  return new Promise(res => cv.toBlob(b => res(b), "image/png"));
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// STEP 07 — the game show. Pressing the button draws on the server (once); this stages the reveal.
export function StepGame({ c }: { c: Ctx }) {
  const { me } = c;
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<Mode>("ready");
  const [data, setData] = useState<Reveal | null>(null);
  const [shown, setShown] = useState<PublicMember | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const roster = data?.roster ?? c.members;

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  const { celebrate, toast } = c;
  const land = useCallback((r: Reveal) => {
    setShown(r.receiver);
    setMode("result");
    sfx.boom(); sfx.fanfare();
    setTimeout(() => sfx.bleat(1.15), 250);
    celebrate({ fireworks: true, ms: 4000 });
  }, [celebrate]);

  // Curtain down: the answer is hidden and a drumroll keeps going until the member opens it.
  const dropCurtain = useCallback(() => {
    clear();
    setMode("curtain");
    sfx.whoosh();
    const roll = () => { sfx.drumroll(1.2); timers.current.push(setTimeout(roll, 1200)); };
    roll();
  }, []);

  // The member pulls the curtain: it parts over the receiver's face, then the name and fireworks.
  const openCurtain = useCallback(() => {
    if (!data) return;
    clear();
    setShown(data.receiver);
    setMode("opening");
    sfx.whoosh(); sfx.bleat(0.9);
    timers.current.push(setTimeout(() => land(data), reduce ? 500 : 1100));
  }, [data, land, reduce]);

  // One continuous spin: full speed from the moment the button is pressed (while the server
  // draws), then it brakes once and the curtain drops. About 2.5 s in total.
  const lastFace = useRef<string | undefined>(undefined);
  const show = useCallback((p: PublicMember, i: number) => { lastFace.current = p.id; setShown(p); sfx.tick(i); }, []);
  const pool = useCallback((list: PublicMember[]) => list.filter(p => p.id !== me.member.id), [me.member.id]);

  const runFast = useCallback((list: PublicMember[]) => {
    clear();
    setMode("spinning");
    const p = pool(list);
    if (!p.length) return;
    let i = 0;
    const step = () => {
      show(faces(p, 1, lastFace.current)[0], i++);
      timers.current.push(setTimeout(step, FAST));
    };
    step();
  }, [pool, show]);

  const brake = useCallback((r: Reveal) => {
    clear();
    setMode("spinning");
    const n = reduce ? 6 : 9;
    const seq = faces(pool(r.roster), n, lastFace.current);
    let t = 0;
    seq.forEach((p, i) => {
      t += FAST + 300 * Math.pow((i + 1) / n, 2.4);
      timers.current.push(setTimeout(() => show(p, i), t));
    });
    timers.current.push(setTimeout(dropCurtain, t + 250));
  }, [dropCurtain, pool, reduce, show]);

  // "ดูแอนิเมชันอีกครั้ง": a short fast run, then the same brake.
  const spin = useCallback((r: Reveal) => {
    runFast(r.roster);
    timers.current.push(setTimeout(() => brake(r), MIN_FAST));
  }, [brake, runFast]);

  // Returning after a refresh: show the same, already locked result straight away.
  // Runs once on mount only, so it never cuts into a spin started on this screen.
  const resumed = useRef(me.drawn);
  useEffect(() => {
    if (!resumed.current) return;
    let live = true;
    api<Reveal>("/api/me/reveal", { json: {} }).then(r => {
      if (!live) return;
      clear(); setData(r); setShown(r.receiver); setMode("result");
    }).catch(e => toast(e instanceof Error ? e.message : "โหลดผลไม่สำเร็จ"));
    return () => { live = false; };
  }, [toast]);

  async function start() {
    setBusy(true);
    const t0 = Date.now();
    runFast(c.members);
    try {
      const r = await api<Reveal>("/api/me/reveal", { json: {} });
      setData(r);
      const wait = Math.max(0, MIN_FAST - (Date.now() - t0));
      timers.current.push(setTimeout(() => brake(r), wait));
      void c.refresh();
    } catch (e) {
      clear(); setShown(null); setMode("ready");
      c.toast(e instanceof Error ? e.message : "เปิดผลไม่สำเร็จ");
      void c.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!data) return;
    setSaving(true);
    try {
      const blob = await makeCard(me.member, data.receiver);
      if (!blob) throw new Error("x");
      const file = new File([blob], "pgoat-2027-result.png", { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: "ปีใหม่ พ. แพะ แบ๊ะๆ 2027" }).catch(() => {});
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch {
      c.toast("บันทึกภาพไม่สำเร็จ ลองแคปหน้าจอแทนได้");
    } finally {
      setSaving(false);
    }
  }

  if (!me.inDraw) {
    return (
      <section className="game">
        <StepHeader n={7} title="เวทีจับฉลาก" />
        <p className="card waiting__msg">คุณเลือกไม่ร่วมแลกของขวัญ ถ้าเปลี่ยนใจกลับไปกด “พ.พร้อม!” ที่หน้ากติกาได้</p>
        <BigButton onClick={() => c.go(8)}>ไปหน้าสรุปงาน</BigButton>
      </section>
    );
  }

  const ringIdx = shown ? roster.findIndex(p => p.id === shown.id) : -1;

  return (
    <section className={"game game--" + mode}>
      <div className="game__top"><Logo compact /></div>
      <div className="game__stage">
        <div className="wheel" style={{ ["--n" as string]: roster.length }}>
          {roster.map((p, i) => (
            <div key={p.id} className={"wheel__seat" + (i === ringIdx && (mode === "spinning" || mode === "result") ? " is-hot" : "") + (p.id === me.member.id ? " is-me" : "")} style={{ ["--i" as string]: i }}>
              <Portrait art={p.art} photo={p.photo} alt="" />
            </div>
          ))}
        </div>
        <div className={"slot" + (mode === "spinning" ? " slot--spin" : "")}>
          <Marquee className={mode === "spinning" ? "bulbs--fast" : ""} />
          <div className="slot__win">
            {mode === "ready" ? (
              <div className="slot__idle">
                <span className="slot__q">?</span>
                <LiveGoat size={120} outfit="host" hat="crown" prop="mic" mood="wow" moveKind="dance" />
              </div>
            ) : shown ? (
              <Portrait art={shown.art} photo={shown.photo} alt={mode === "result" ? fullName(shown) : ""} className="portrait--slot" />
            ) : null}
            {mode === "curtain" || mode === "opening" ? (
              <button type="button" className={"curtain" + (mode === "opening" ? " is-open" : "")} onClick={openCurtain} disabled={mode === "opening"} aria-label="เปิดม่าน">
                <i /><i /><span className="curtain__q">?</span>
              </button>
            ) : null}
          </div>
          <div className="slot__name" aria-live="polite">
            {mode === "ready" ? "ผู้รับของขวัญของคุณคือ…"
              : mode === "spinning" ? "กำลังสุ่ม…"
              : mode === "curtain" ? "อยู่หลังม่านนี้…"
              : mode === "opening" ? "ตื่นเต้น…"
              : shown ? fullName(shown) : ""}
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {mode === "ready" ? (
          <motion.div key="ready" className="game__cta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {me.canReveal ? (
              <>
                <BigButton variant="pink" busy={busy} onClick={start} next={1} hint="เริ่มจับฉลาก" tap="แตะเพื่อเริ่มจับฉลาก">พ. พร้อมลุ้น!</BigButton>
                {me.receiverChanged ? <p className="note note--warn">มีเพื่อนถอนตัวจากการจับฉลาก ทีมจัดงานจึงปรับผู้รับของขวัญของคุณใหม่ กดดูชื่อล่าสุดได้เลย</p> : null}
                <p className="note">{me.drawn ? "คุณจับไปแล้ว กดเพื่อดูผลล่าสุดอีกครั้ง" : "กดแล้วระบบสุ่มทันที ไม่มีวันได้ตัวเอง ผลจะล็อกเป็นของคุณ"}</p>
              </>
            ) : (
              <>
                <p className="card waiting__msg">
                  ทีมงานพักการจับฉลากไว้ชั่วคราว ลองกดเช็กอีกครั้งในอีกสักครู่
                </p>
                <BigButton variant="ghost" onClick={() => void c.refresh()}>เช็กอีกครั้ง</BigButton>
              </>
            )}
          </motion.div>
        ) : mode === "curtain" ? (
          <motion.div key="curtain" className="game__cta" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <BigButton variant="pink" onClick={openCurtain} next={1} hint="เปิดม่าน" tap="แตะเพื่อเปิดม่าน">เปิดม่าน!</BigButton>
            <p className="note">ผู้รับของขวัญของคุณอยู่หลังม่านนี้ พร้อมแล้วกดเปิดเลย</p>
          </motion.div>
        ) : mode === "result" && data ? (
          <motion.div key="res" className="result card" initial={{ y: 40, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 140 }}>
            <p className="result__kicker"><Sparkle size={20} /> ยินดีด้วย! <Sparkle size={20} color="#ff5fa8" /></p>
            <h2 className={"result__name" + (fullName(data.receiver).length > 16 ? " is-long" : "")}>{fullName(data.receiver)}</h2>
            <p className="result__body">คือผู้รับของขวัญ พ. ของคุณ ห้ามบอกใครจนถึงวันงานนะ</p>
            <div className="result__wish">
              <span>ของที่ {data.receiver.nickname} อยากได้</span>
              <b>{data.wish ? wishText(data.wish) : "ยังไม่ได้บอก ลองกลับมาดูใหม่ภายหลังนะ"}</b>
            </div>
            <div className="result__btns">
              <BigButton busy={saving} onClick={save}>บันทึกภาพผลลัพธ์</BigButton>
              <BigButton variant="ghost" onClick={() => spin(data)}>ดูแอนิเมชันอีกครั้ง</BigButton>
              <BigButton variant="pink" onClick={() => c.go(8)} next={1} hint="ไปหน้าสรุปงาน" tap="แตะเพื่อไปหน้าสรุป">ไปหน้าสรุปงาน</BigButton>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
