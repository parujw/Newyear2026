"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { barValue, DEFAULT_BGM_LOOP_SEC, DEFAULT_SOUND_FILES, playlistSteps, slideSteps, statNumber, THEMES, titleIsQuestion, type Slide, type Sounds } from "@/lib/wrapped";
import type { PublicMember } from "./api";
import { alarm, ping, playFile, pop, preload, reveal, ring, setSoundEnabled, startMusic, unlock, type Music } from "./wrapSound";

type Data = { slides: Slide[]; members: PublicMember[]; admin: boolean; open: boolean; sounds?: Sounds };
const AUTO_MS = 9000;

// บขย. Wrapped 2026, the year-in-review show for the big screen.
// → / Space / click: next · ← : back · F: full screen · P: auto-play · M: all sound · B: music · Home: start
export default function Wrapped({ src = "/api/wrapped", brand = "บขย. Wrapped 2026" }: { src?: string; brand?: string } = {}) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false);
  const [idle, setIdle] = useState(false);
  const [sound, setSound] = useState(true);
  const [music, setMusic] = useState(true);
  const musicRef = useRef<Music | null>(null);
  const idleT = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    fetch(src, { cache: "no-store", credentials: "same-origin" })
      .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "โหลดไม่สำเร็จ"); return d as Data; })
      .then(d => {
        const slides = d.slides.filter(s => !s.hidden);
        setData({ ...d, slides });
        setSound(d.sounds?.on !== false);
        setMusic(d.sounds?.music !== false);
        const h = Number(location.hash.slice(1));
        if (h >= 1 && h <= slides.length) setI(h - 1);
      })
      .catch(e => setErr(e.message));
  }, [src]);

  const n = data?.slides.length ?? 0;
  // A Top songs list with sounds is played row by row: each "next" reveals one more row (and plays it)
  // before moving on to the next slide.
  const [sub, setSub] = useState(0);
  const steps = data?.slides[i] ? slideSteps(data.slides[i]) : 0;
  useEffect(() => { setSub(0); }, [i]);
  // "ta-da" on every reveal (Top songs rows play their own sound instead)
  useEffect(() => {
    if (sub > 0 && sound && data?.slides[i]?.template !== "toplist") reveal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sub]);
  const go = useCallback((d: number) => {
    if (d > 0 && sub < steps) { setSub(sub + 1); return; }
    setI(x => Math.max(0, Math.min(n - 1, x + d)));
  }, [n, sub, steps]);
  useEffect(() => { if (n) history.replaceState(null, "", "#" + (i + 1)); }, [i, n]);
  useEffect(() => {
    const onHash = () => { const h = Number(location.hash.slice(1)); if (h >= 1 && h <= n) setI(h - 1); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [n]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); go(1); }
      else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); go(-1); }
      else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(n - 1);
      else if (e.key.toLowerCase() === "f") toggleFull();
      else if (e.key.toLowerCase() === "p") setAuto(a => !a);
      else if (e.key.toLowerCase() === "m") setSound(v => !v);
      else if (e.key.toLowerCase() === "b") setMusic(v => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, n]);

  useEffect(() => {
    if (!auto || i >= n - 1) return;
    const t = setTimeout(() => go(1), AUTO_MS);
    return () => clearTimeout(t);
  }, [auto, i, n, go]);

  useEffect(() => { setSoundEnabled(sound); }, [sound]);

  // Background music through the whole show. It starts with the first click or key press (browser rule),
  // fades in, gets quiet while the ringtone plays, and B turns it off/on.
  useEffect(() => {
    const go = () => unlock();
    window.addEventListener("pointerdown", go); window.addEventListener("keydown", go);
    return () => { window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
  }, []);
  const bgm = data?.sounds?.bgm ?? null;
  const vol = data?.sounds?.vol ?? 35;
  useEffect(() => {
    if (!data || !sound || !music) return;
    let cancelled = false;
    let m: Music | null = null;
    const url = bgm ?? DEFAULT_SOUND_FILES.bgm;
    startMusic(url, vol, bgm ? undefined : DEFAULT_BGM_LOOP_SEC)
      .catch(() => (bgm ? startMusic(DEFAULT_SOUND_FILES.bgm, vol, DEFAULT_BGM_LOOP_SEC) : null))
      .then(x => { if (cancelled) x?.stop(); else { m = x ?? null; musicRef.current = m; } })
      .catch(() => {});
    return () => { cancelled = true; m?.stop(); musicRef.current = null; };
  }, [!!data, sound, music, bgm, vol]);
  // Teams-style sounds: the #1-song slide rings like an incoming call, every other slide gets a chat "ping".
  const cur = data?.slides[i];
  useEffect(() => {
    if (!cur || !sound) return;
    const files = data?.sounds;
    // every sound effect dips the music by itself (DJ-style), see wrapSound.ts
    if (cur.template === "song") {
      const t = setTimeout(() => { stop = playFile(files?.ring ?? DEFAULT_SOUND_FILES.ring, false, () => ring(3)); }, 500);
      let stop = () => {};
      return () => { clearTimeout(t); stop(); };
    }
    if (cur.template === "chat") return; // the chat bubbles make their own sounds
    const t = setTimeout(() => { playFile(files?.ping ?? DEFAULT_SOUND_FILES.ping, false, ping); }, 250);
    return () => clearTimeout(t);
  }, [cur, sound, data?.sounds]);

  const wake = () => { setIdle(false); clearTimeout(idleT.current); idleT.current = setTimeout(() => setIdle(true), 2500); };
  useEffect(() => { wake(); return () => clearTimeout(idleT.current); }, []);

  const byId = useMemo(() => new Map((data?.members ?? []).map(m => [m.id, m])), [data]);

  if (err) return <div className="wr wr--msg"><div><b>{brand}</b><p>{err}</p><a href="/admin">ไปหน้า Admin</a></div></div>;
  if (!data) return <div className="wr wr--msg"><span className="spinner" aria-hidden /></div>;
  if (!n) return <div className="wr wr--msg"><div><b>ยังไม่มีสไลด์</b><p>เพิ่มสไลด์ได้ที่หน้า Admin</p><a href="/admin">ไปหน้า Admin</a></div></div>;

  const s = data.slides[i];
  const th = THEMES[s.theme] ?? THEMES[0];
  const featured = uniq(data.slides.flatMap(x => (["award", "quote", "team", "cover"].includes(x.template) ? x.memberIds : []))).map(id => byId.get(id)).filter(Boolean) as PublicMember[];

  return (
    <div
      className={"wr" + (idle ? " is-idle" : "") + (th.rings ? " has-rings" : "")}
      style={{ ["--base" as string]: th.base, ["--a" as string]: th.a, ["--b" as string]: th.b, ["--c" as string]: th.c, ["--ink" as string]: th.ink }}
      onMouseMove={wake}
      onClick={e => { if (!(e.target as HTMLElement).closest("button,a")) go(e.clientX < window.innerWidth * 0.25 ? -1 : 1); }}
    >
      <div className="wr__bg" aria-hidden>
        <span className="wr__blob wr__blob--a" /><span className="wr__blob wr__blob--b" /><span className="wr__blob wr__blob--c" />
        {th.rings ? <><span className="wr__arc wr__arc--top" /><span className="wr__arc wr__arc--bot" /></> : null}
        <span className="wr__grain" />
      </div>

      <div className="wr__bars" aria-hidden>
        {data.slides.map((x, k) => (
          <span key={x.id} className="wr__bar">
            <span className={"wr__fill" + (k < i ? " is-done" : k === i ? (auto ? " is-run" : " is-done") : "")} style={k === i && auto ? { animationDuration: AUTO_MS + "ms" } : undefined} key={k === i ? "run" + i + auto : "f"} />
          </span>
        ))}
      </div>
      <div className="wr__brand" aria-hidden>{brand}</div>

      <div className="wr__stage">
        <AnimatePresence mode="wait">
          <motion.section
            key={s.id + i}
            className={"wr__slide wr__slide--" + s.template}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.25 } }}
            transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <Fit>
              <SlideBody s={s} people={s.memberIds.map(id => byId.get(id)).filter(Boolean) as PublicMember[]} featured={featured} all={data.members}
                sub={sub} />
            </Fit>
          </motion.section>
        </AnimatePresence>
      </div>

      <nav className="wr__ctl" aria-label="ควบคุมการนำเสนอ">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} aria-label="ย้อนกลับ">←</button>
        <span>{i + 1} / {n}</span>
        <button type="button" onClick={() => go(1)} disabled={i === n - 1} aria-label="ถัดไป">→</button>
        <button type="button" className={auto ? "is-on" : ""} onClick={() => setAuto(a => !a)} title="เล่นอัตโนมัติ (P)">{auto ? "❚❚" : "▶"} อัตโนมัติ</button>
        <button type="button" className={sound ? "is-on" : ""} onClick={() => setSound(v => !v)} title="เปิด/ปิดเสียงทั้งหมด (M)">{sound ? "เสียง: เปิด" : "เสียง: ปิด"}</button>
        <button type="button" className={music && sound ? "is-on" : ""} disabled={!sound} onClick={() => setMusic(v => !v)} title="เปิด/ปิดเพลงประกอบ (B)">{music ? "♫ เพลง: เปิด" : "♫ เพลง: ปิด"}</button>
        <button type="button" onClick={toggleFull} title="เต็มจอ (F)">เต็มจอ</button>
        {data.admin ? <a href="/admin">Admin</a> : null}
      </nav>
    </div>
  );
}

// Shrinks a slide that would not fit the screen (a long title on a phone, a tall chart on a TV), so nothing
// is ever cut off. Slides that fit are left at full size.
function Fit({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = ref.current; const box = el?.parentElement;
    if (!el || !box) return;
    const measure = () => {
      const cs = getComputedStyle(box);
      const h = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const need = Math.max(el.offsetHeight / h, el.scrollWidth / Math.max(1, el.clientWidth), el.offsetWidth / w);
      const next = need > 1.01 ? Math.max(0.45, 1 / need) : 1;
      setK(x => (Math.abs(x - next) > 0.01 ? next : x));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el); ro.observe(box);
    const t = [300, 1200, 2500, 4500].map(ms => setTimeout(measure, ms));
    return () => { ro.disconnect(); t.forEach(clearTimeout); };
  }, [children]);
  return <div ref={ref} className="wr__fit" style={k < 1 ? { transform: `scale(${k})` } : undefined}>{children}</div>;
}

function toggleFull() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}
const uniq = <T,>(a: T[]) => [...new Set(a)];
const face = (m: PublicMember) => m.art ?? m.photo;

function SlideBody({ s, people, featured, all, sub }: { s: Slide; people: PublicMember[]; featured: PublicMember[]; all: PublicMember[]; sub: number }) {
  const open = sub > 0;
  switch (s.template) {
    case "intro": return <Intro s={s} />;
    case "topword": return <TopWord s={s} open={open} />;
    case "toplist": return playlistSteps(s) ? <Playlist s={s} sub={sub} /> : <TopList s={s} />;
    case "stickers": return <Stickers s={s} open={open} />;
    case "bars": return <Bars s={s} open={open} />;
    case "award": return <Award s={s} people={people} open={open} />;
    case "quote": return <Quote s={s} people={people} open={open} />;
    case "number": return <BigNumber s={s} open={open} />;
    case "photo": return <Photo s={s} />;
    case "sentence": return <Sentence s={s} open={open} />;
    case "phrases": return <Phrases s={s} sub={sub} />;
    case "awards": return <Awards s={s} sub={sub} />;
    case "chat": return <Chat s={s} me={people[0]} all={all} />;
    case "song": return <Song s={s} />;
    case "outro": return <Outro s={s} people={all.length ? all : featured} />;
    case "cover": return <Cover s={s} people={people} />;
    case "notice": return <Notice s={s} people={people} />;
    case "team": return <Team s={s} people={people} />;
    case "section": return <Section s={s} />;
  }
}

const rise = (delay: number) => ({ initial: { opacity: 0, y: 40 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] as const } });

// Thai needs grapheme splitting so vowels and tone marks stay with their consonant.
function graphemes(t: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? [...new Seg("th", { granularity: "grapheme" }).segment(t)].map(x => x.segment) : [...t];
}

function Letters({ text, delay = 0, step = 0.035, className }: { text: string; delay?: number; step?: number; className?: string }) {
  // Words stay whole (no wrapping in the middle of "Teams"); each grapheme still animates on its own.
  let k = 0;
  const words = text.split(/(\s+)/);
  return (
    <span className={className} aria-label={text}>
      {words.map((w, wi) => /^\s+$/.test(w) ? " " : (
        <span key={wi} className="wr__word-nb" aria-hidden>
          {graphemes(w).map(c => {
            const d = delay + k++ * step;
            return (
              <motion.span key={k} className="wr__ch" initial={{ opacity: 0, y: "0.6em", rotate: 8 }} animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ delay: d, type: "spring", stiffness: 380, damping: 18 }}>{c}</motion.span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

function Typed({ text, delay = 0, cps = 22 }: { text: string; delay?: number; cps?: number }) {
  const g = useMemo(() => graphemes(text), [text]);
  const [k, setK] = useState(0);
  useEffect(() => {
    setK(0);
    let t: ReturnType<typeof setInterval>;
    const start = setTimeout(() => { t = setInterval(() => setK(x => (x >= g.length ? x : x + 1)), 1000 / cps); }, delay * 1000);
    return () => { clearTimeout(start); clearInterval(t); };
  }, [g, delay, cps]);
  return <span aria-label={text}><span aria-hidden>{g.slice(0, k).join("")}</span><span className="wr__caret" aria-hidden /></span>;
}

function CountUp({ value, delay = 0, ms = 1600 }: { value: string; delay?: number; ms?: number }) {
  const target = statNumber(value);
  const [v, setV] = useState(target === null ? value : "0");
  useEffect(() => {
    if (target === null) { setV(value); return; }
    const dec = (value.split(".")[1] ?? "").length;
    let raf = 0; let t0 = 0;
    const tick = (t: number) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      setV((target * e).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    const st = setTimeout(() => { raf = requestAnimationFrame(tick); }, delay * 1000);
    return () => { clearTimeout(st); cancelAnimationFrame(raf); };
  }, [value, target, delay, ms]);
  return <span className="wr__num">{v}</span>;
}

// Small "pop" as each row of a list lands.
function usePops(delays: number[]) {
  const key = delays.join(",");
  useEffect(() => {
    const ts = key.split(",").filter(Boolean).map(d => setTimeout(pop, Number(d) * 1000));
    return () => ts.forEach(clearTimeout);
  }, [key]);
}

function Img({ src, className }: { src: string | null; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className={className} /> : null;
}

function Intro({ s }: { s: Slide }) {
  return (
    <>
      <motion.div className="wr__ring" aria-hidden initial={{ scale: 0.3, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ duration: 1.2, ease: "easeOut" }}>2026</motion.div>
      {s.kicker ? <motion.p className="wr__kicker" {...rise(0.2)}>{s.kicker}</motion.p> : null}
      <h1 className="wr__mega"><Letters text={s.title} delay={0.5} /></h1>
      {s.caption ? <motion.p className="wr__cap" {...rise(1.4)}>{s.caption}</motion.p> : null}
    </>
  );
}

// "???" shown in place of the answer until the presenter reveals it.
function Mystery({ delay = 0.6, big = false }: { delay?: number; big?: boolean }) {
  return (
    <motion.div className={"wr__qmark" + (big ? " wr__qmark--big" : "")} aria-label="ยังไม่เฉลย" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
      transition={{ delay, type: "spring", stiffness: 180, damping: 12 }}>
      <span>???</span><small>กด → เพื่อเฉลย</small>
    </motion.div>
  );
}

function TopWord({ s, open }: { s: Slide; open: boolean }) {
  return (
    <>
      {s.kicker ? <motion.p className="wr__head" {...rise(0.3)}>{s.kicker}</motion.p> : null}
      {!open ? <Mystery delay={0.7} big /> : (
        <>
          {s.image ? (
            <motion.div className="wr__pic wr__pic--sq" initial={{ opacity: 0, rotate: -8, scale: 0.7 }} animate={{ opacity: 1, rotate: -3, scale: 1 }} transition={{ type: "spring", stiffness: 160, damping: 14 }}>
              <Img src={s.image} />
            </motion.div>
          ) : null}
          <motion.h1 className="wr__word" initial={{ opacity: 0, scale: 2.2, filter: "blur(18px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} transition={{ delay: 0.1, type: "spring", stiffness: 140, damping: 13 }}>
            {s.title}
          </motion.h1>
          {s.stat || s.statLabel ? (
            <motion.p className="wr__line" {...rise(0.8)}>
              คุณพูดคำนี้ไปแล้ว <b><CountUp value={s.stat} delay={0.9} /></b> {s.statLabel}
            </motion.p>
          ) : null}
          {s.caption ? <motion.p className="wr__cap" {...rise(1.8)}>{s.caption}</motion.p> : null}
        </>
      )}
    </>
  );
}

// Big pictures side by side (moving GIF stickers welcome), popping in one by one.
function Stickers({ s, open }: { s: Slide; open: boolean }) {
  const items = s.items.filter(x => x.title || x.image);
  usePops(open ? items.map((_, k) => 0.3 + k * 0.8) : []);
  return (
    <>
      {s.kicker ? <motion.p className="wr__kicker" {...rise(0.05)}>{s.kicker}</motion.p> : null}
      <motion.h1 className="wr__head wr__head--ink" {...rise(0.25)}>{s.title}</motion.h1>
      {!open ? <Mystery delay={0.7} big /> : (
        <>
          <div className="wr__stickers" style={{ ["--n" as string]: Math.max(1, items.length) }}>
            {items.map((it, k) => (
              <motion.figure key={k} className="wr__sticker" initial={{ opacity: 0, scale: 0.3, rotate: k % 2 ? 14 : -14, y: 60 }} animate={{ opacity: 1, scale: 1, rotate: k % 2 ? 2 : -2, y: 0 }}
                transition={{ delay: 0.2 + k * 0.8, type: "spring", stiffness: 200, damping: 11 }}>
                <span className="wr__stkno">#{k + 1}</span>
                <span className="wr__stkpic">{it.image ? <Img src={it.image} /> : <i aria-hidden>?</i>}</span>
                {it.title ? <figcaption><b>{it.title}</b>{it.sub ? <small>{it.sub}</small> : null}</figcaption> : null}
              </motion.figure>
            ))}
          </div>
          {s.caption ? <motion.p className="wr__cap" {...rise(0.5 + items.length * 0.8)}>{s.caption}</motion.p> : null}
        </>
      )}
    </>
  );
}

// Horizontal bars, longest = the biggest first number in the rows' second lines.
function Bars({ s, open }: { s: Slide; open: boolean }) {
  const items = s.items.filter(x => x.title);
  const max = Math.max(1, ...items.map(x => barValue(x.sub)));
  const top = items.reduce((b, x, k) => (barValue(x.sub) > barValue(items[b]?.sub ?? "") ? k : b), 0);
  return (
    <>
      <motion.h1 className="wr__head wr__head--ink" {...rise(0.1)}>{s.title}</motion.h1>
      {s.kicker ? <motion.p className="wr__sub" {...rise(0.3)}>{s.kicker}</motion.p> : null}
      {!open ? <Mystery delay={0.6} big /> : (
        <>
          <div className="wr__bars2" style={{ ["--rows" as string]: items.length }}>
            {items.map((it, k) => (
              <motion.div key={k} className={"wr__brow" + (k === top ? " is-top" : "")} {...rise(0.1 + k * 0.12)}>
                <span className="wr__blabel">{it.title}</span>
                <span className="wr__btrack">
                  <motion.span className="wr__bfill" initial={{ width: 0 }} animate={{ width: `${(barValue(it.sub) / max) * 100}%` }} transition={{ delay: 0.4 + k * 0.12, duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }} />
                  <motion.span className="wr__bval" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 + k * 0.12 }}>{it.sub}</motion.span>
                </span>
              </motion.div>
            ))}
          </div>
          {s.caption ? <motion.p className="wr__cap" {...rise(1.4 + items.length * 0.12)}>{s.caption}</motion.p> : null}
        </>
      )}
    </>
  );
}

function TopList({ s }: { s: Slide }) {
  const items = s.items.filter(x => x.title);
  usePops(items.map((_, k) => 0.8 + k * 0.45));
  return (
    <>
      <motion.h1 className="wr__head wr__head--ink" {...rise(0.1)}>{s.title || "Top 5"}</motion.h1>
      {s.kicker ? <motion.p className="wr__sub" {...rise(0.3)}>{s.kicker}</motion.p> : null}
      <ol className="wr__list">
        {items.map((it, k) => (
          <motion.li key={k} className="wr__row" style={{ ["--k" as string]: k }}
            initial={{ opacity: 0, x: 120 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.7 + k * 0.45, type: "spring", stiffness: 200, damping: 20 }}>
            <span className="wr__rank">{k + 1}</span>
            <span className="wr__tile">{it.image ? <Img src={it.image} /> : <i aria-hidden>♪</i>}</span>
            <span className="wr__rowtext"><b>{it.title}</b>{it.sub ? <small>{it.sub}</small> : null}</span>
          </motion.li>
        ))}
      </ol>
    </>
  );
}

// Top songs counted down: every "next" reveals the next row up (5 → 1) and plays its sound (if it has one)
// while the background music goes quiet. Tap a shown row to play it again.
function Playlist({ s, sub }: { s: Slide; sub: number }) {
  const items = s.items.filter(x => x.title);
  const [again, setAgain] = useState(0);
  const playing = sub > 0 ? items.length - sub : -1;
  useEffect(() => { items.forEach(x => x.audio && preload(x.audio)); }, [items]);
  useEffect(() => {
    const row = playing >= 0 ? items[playing] : null;
    if (!row) return;
    // no file (or it can't play): a built-in sound that fits the row
    const fb = (): (() => void) | void => {
      const t = row.title.toLowerCase();
      if (/alarm|ปลุก/.test(t)) return alarm();
      if (/line|call|โทร/.test(t)) return ring(2);
      return playFile(DEFAULT_SOUND_FILES.ping, false, ping, 1);
    };
    let stop: () => void = () => {};
    const t = setTimeout(() => { stop = row.audio ? playFile(row.audio, false, fb, 1) : (fb() || (() => {})); }, 300);
    return () => { clearTimeout(t); stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, again]);
  return (
    <>
      <motion.h1 className="wr__head wr__head--ink" {...rise(0.1)}>{s.title || "Top Songs"}</motion.h1>
      {s.kicker ? <motion.p className="wr__sub" {...rise(0.3)}>{s.kicker}</motion.p> : null}
      <ol className="wr__list">
        {items.map((it, k) => {
          const shown = k >= items.length - sub;
          return (
            <li key={k} className={"wr__row wr__prow" + (shown ? " is-shown" : "") + (k === playing ? " is-playing" : "")} style={{ ["--k" as string]: k }}>
              <span className="wr__rank">{k + 1}</span>
              <AnimatePresence mode="wait" initial={false}>
                {shown ? (
                  <motion.button key="on" type="button" className="wr__prowbtn" onClick={() => (k === playing ? setAgain(a => a + 1) : undefined)} title={k === playing ? "เล่นอีกครั้ง" : undefined}
                    initial={{ opacity: 0, x: 120, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 18 }}>
                    <span className="wr__tile">{it.image ? <Img src={it.image} /> : <i aria-hidden>♪</i>}{k === playing ? <span className="wr__eq" aria-hidden><i /><i /><i /><i /></span> : null}</span>
                    <span className="wr__rowtext"><b>{it.title}</b>{it.sub ? <small>{it.sub}</small> : null}</span>
                  </motion.button>
                ) : (
                  <motion.span key="off" className="wr__prowbtn wr__prow--hid" exit={{ opacity: 0 }}>
                    <span className="wr__tile"><i aria-hidden>?</i></span>
                    <span className="wr__rowtext"><b>• • •</b></span>
                  </motion.span>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Award({ s, people, open }: { s: Slide; people: PublicMember[]; open: boolean }) {
  const pics = s.image ? [s.image] : people.map(face).filter(Boolean) as string[];
  const names = people.map(p => p.nickname).join(" · ");
  return (
    <>
      <motion.p className="wr__kicker" {...rise(0.1)}>รางวัล</motion.p>
      <motion.h2 className="wr__q" {...rise(0.3)}>{s.kicker || "ใครคือที่สุดแห่งปี"}</motion.h2>
      <div className="wr__winners">
        {!open ? (
          <motion.div className="wr__face wr__face--q" aria-label="ยังไม่เฉลย" initial={{ opacity: 0, scale: 0.4, rotate: -20 }} animate={{ opacity: 1, scale: 1, rotate: -4 }}
            transition={{ delay: 0.6, type: "spring", stiffness: 200, damping: 12 }}><span>?</span></motion.div>
        ) : (pics.length ? pics : [null]).slice(0, 4).map((src, k) => (
          <motion.div key={k} className="wr__face" initial={{ opacity: 0, scale: 0, rotate: 160 }} animate={{ opacity: 1, scale: 1, rotate: k % 2 ? 4 : -4 }}
            transition={{ delay: 0.05 + k * 0.18, type: "spring", stiffness: 220, damping: 12 }}>
            {src ? <Img src={src} /> : <span>?</span>}
          </motion.div>
        ))}
      </div>
      {!open ? <motion.p className="wr__qhint" {...rise(1)}>กด → เพื่อเฉลย</motion.p> : (
        <>
          {names ? <h1 className="wr__name"><Letters text={names} delay={0.4} step={0.05} /></h1> : null}
          {s.stat ? <motion.p className="wr__line" {...rise(0.9)}><b className="wr__big"><CountUp value={s.stat} delay={1} /></b> {s.statLabel}</motion.p> : null}
          {s.caption ? <motion.p className="wr__cap" {...rise(1.8)}>{s.caption}</motion.p> : null}
        </>
      )}
    </>
  );
}

// The quote types itself; who said it stays hidden until the reveal.
function Quote({ s, people, open }: { s: Slide; people: PublicMember[]; open: boolean }) {
  const who = people[0];
  const src = s.image ?? (who ? face(who) : null);
  const typed = 0.8 + graphemes(s.title).length / 22 + 0.3;
  return (
    <>
      <motion.span className="wr__mark" aria-hidden initial={{ opacity: 0, scale: 0.2, rotate: -30 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 160, damping: 10 }}>“</motion.span>
      <motion.p className="wr__kicker" {...rise(0.2)}>{s.kicker || "คำพูดแห่งปี"}</motion.p>
      <blockquote className="wr__quote"><Typed text={s.title} delay={0.8} /></blockquote>
      {!open ? (who || src ? <motion.p className="wr__qhint" {...rise(typed)}>ใครพูด? · กด → เพื่อเฉลย</motion.p> : null) : (
        <>
          {who || src ? (
            <motion.div className="wr__by" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1, type: "spring", stiffness: 200, damping: 12 }}>
              {src ? <span className="wr__avatar"><Img src={src} /></span> : null}
              {who ? <b>— {people.map(p => p.nickname).join(", ")}</b> : null}
            </motion.div>
          ) : null}
          {s.caption ? <motion.p className="wr__cap" {...rise(0.8)}>{s.caption}</motion.p> : null}
        </>
      )}
    </>
  );
}

function BigNumber({ s, open }: { s: Slide; open: boolean }) {
  return (
    <>
      {s.kicker ? <motion.p className="wr__head" {...rise(0.2)}>{s.kicker}</motion.p> : null}
      {!open ? <Mystery delay={0.6} big /> : (
        <>
          <motion.div className="wr__giant" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.05, type: "spring", stiffness: 120, damping: 14 }}>
            <CountUp value={s.stat || "0"} delay={0.1} ms={2000} />
          </motion.div>
          {s.statLabel ? <motion.p className="wr__unit" {...rise(0.9)}>{s.statLabel}</motion.p> : null}
          {s.caption ? <motion.p className="wr__cap" {...rise(2)}>{s.caption}</motion.p> : null}
        </>
      )}
    </>
  );
}

function Photo({ s }: { s: Slide }) {
  return (
    <div className="wr__photo">
      <motion.figure className="wr__polaroid" initial={{ opacity: 0, y: 80, rotate: 10 }} animate={{ opacity: 1, y: 0, rotate: -3 }} transition={{ type: "spring", stiffness: 110, damping: 14 }}>
        {s.image ? <Img src={s.image} className="wr__kb" /> : <span className="wr__nopic">ใส่ภาพที่หน้า Admin</span>}
      </motion.figure>
      <div className="wr__phototext">
        {s.kicker ? <motion.p className="wr__kicker" {...rise(0.6)}>{s.kicker}</motion.p> : null}
        <h1 className="wr__title"><Letters text={s.title} delay={0.9} /></h1>
        {s.caption ? <motion.p className="wr__cap" {...rise(1.8)}>{s.caption}</motion.p> : null}
      </div>
    </div>
  );
}

function Outro({ s, people }: { s: Slide; people: PublicMember[] }) {
  return (
    <>
      {people.length ? (
        <div className="wr__collage" aria-hidden>
          {people.slice(0, 24).map((p, k) => (
            <motion.span key={p.id} className="wr__mini" initial={{ opacity: 0, scale: 0, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: 0.2 + k * 0.08, type: "spring", stiffness: 260, damping: 14 }}>
              <Img src={face(p)} /><small>{p.nickname}</small>
            </motion.span>
          ))}
        </div>
      ) : null}
      {s.kicker ? <motion.p className="wr__kicker" {...rise(0.4 + people.length * 0.08)}>{s.kicker}</motion.p> : null}
      <h1 className="wr__mega"><Letters text={s.title} delay={0.7 + people.length * 0.08} /></h1>
      {s.caption ? <motion.p className="wr__cap" {...rise(1.6 + people.length * 0.08)}>{s.caption}</motion.p> : null}
    </>
  );
}

// ประชุมฝ่าย: the cover, with the chair.
function Cover({ s, people }: { s: Slide; people: PublicMember[] }) {
  const chair = people[0];
  return (
    <div className="wr__mcover">
      {s.kicker ? <motion.p className="wr__kicker" {...rise(0.2)}>{s.kicker}</motion.p> : null}
      <h1 className="wr__mega wr__mega--cover">{s.title.split("\n").map((l, k) => <span key={k} className="wr__cline"><Letters text={l} delay={0.5 + k * 0.6} /></span>)}</h1>
      {chair || s.statLabel ? (
        <motion.div className="wr__chair" {...rise(1.6)}>
          {chair && face(chair) ? <span className="wr__avatar"><Img src={face(chair)} /></span> : null}
          <span>{s.statLabel ? <small>{s.statLabel}</small> : null}{chair ? <b>{chairName(chair)}</b> : null}</span>
        </motion.div>
      ) : null}
      {s.caption ? <motion.p className="wr__cap" {...rise(2.2)}>{s.caption}</motion.p> : null}
    </div>
  );
}
const chairName = (m: PublicMember) => "พี่" + m.nickname;

// ประธานแจ้งเพื่อทราบ: the chair's notices, one card each (nothing below the title when there are none).
function Notice({ s, people }: { s: Slide; people: PublicMember[] }) {
  const items = s.items.filter(x => x.title || x.sub);
  const chair = people[0];
  const by = s.statLabel.trim() || (chair ? `โดย ${chairName(chair)}` : "");
  usePops(items.map((_, k) => 0.9 + k * 0.3));
  return (
    <div className={"wr__notice" + (items.length ? "" : " is-solo")}>
      <div className="wr__nhead">
        {chair && face(chair) ? <motion.span className="wr__avatar" {...rise(0.1)}><Img src={face(chair)} /></motion.span> : null}
        <div>
          {s.kicker ? <motion.p className="wr__kicker" {...rise(0.15)}>{s.kicker}</motion.p> : null}
          <h1 className="wr__title"><Letters text={s.title} delay={0.3} /></h1>
          {by ? <motion.p className="wr__sub" {...rise(0.6)}>{by}</motion.p> : null}
        </div>
      </div>
      {items.length ? (
        <ol className="wr__nlist">
          {items.map((it, k) => (
            <motion.li key={k} initial={{ opacity: 0, x: 80 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.8 + k * 0.3, type: "spring", stiffness: 200, damping: 20 }}>
              <span className="wr__boxt">{it.title}{it.sub ? <small>{it.sub}</small> : null}</span>
            </motion.li>
          ))}
        </ol>
      ) : null}
      {s.caption ? <motion.p className="wr__cap" {...rise(1 + items.length * 0.3)}>{s.caption}</motion.p> : null}
    </div>
  );
}

// หน้าคั่นวาระ: agenda number, big title, and buttons that open the page for this part of the evening.
export const safeLink = (u: string) => (/^\/[a-z0-9/_#?=&.-]*$/i.test(u) || /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null);
function Section({ s }: { s: Slide }) {
  const links = s.items.filter(x => x.title && safeLink(x.sub));
  return (
    <div className="wr__section">
      {s.kicker ? <motion.p className="wr__snum" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 180, damping: 12 }}>{s.kicker}</motion.p> : null}
      <h1 className="wr__mega"><Letters text={s.title} delay={0.3} /></h1>
      {s.caption ? <motion.p className="wr__cap" {...rise(0.9)}>{s.caption}</motion.p> : null}
      {links.length ? (
        <motion.div className="wr__slinks" {...rise(1.2)}>
          {links.map((l, k) => <a key={k} className="wr__slink" href={safeLink(l.sub)!} target="_blank" rel="noreferrer">{l.title} ↗</a>)}
        </motion.div>
      ) : null}
    </div>
  );
}

// One team: members, this year's progress and next year's plan side by side.
function Team({ s, people }: { s: Slide; people: PublicMember[] }) {
  const a = s.items.filter(x => x.title || x.sub);
  const b = (s.items2 ?? []).filter(x => x.title || x.sub);
  const col = (label: string, list: typeof a, delay: number, alt: boolean) => (
    <motion.div className={"wr__tcol" + (alt ? " is-alt" : "")} {...rise(delay)}>
      <h3>{label}</h3>
      <ul>
        {list.length ? list.map((it, k) => (
          <motion.li key={k} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delay + 0.3 + k * 0.25 }}>
            <b>{it.title}</b>{it.sub ? <small>{it.sub}</small> : null}
          </motion.li>
        )) : <li className="is-empty">ทีมนำเสนอในที่ประชุม</li>}
      </ul>
    </motion.div>
  );
  return (
    <div className="wr__team">
      <div className="wr__thead">
        <div>
          {s.kicker ? <motion.p className="wr__kicker" {...rise(0.1)}>{s.kicker}</motion.p> : null}
          <h1 className="wr__title"><Letters text={s.title} delay={0.25} /></h1>
        </div>
        <div className="wr__tpeople">
          {people.map((p, k) => (
            <motion.span key={p.id} className="wr__mini" initial={{ opacity: 0, scale: 0, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: 0.5 + k * 0.12, type: "spring", stiffness: 260, damping: 14 }}>
              <Img src={face(p)} /><small>{p.nickname}</small>
            </motion.span>
          ))}
        </div>
      </div>
      <div className="wr__tcols">
        {col("Progress 2026", a, 0.9, false)}
        {col("แผนปี 2027", b, 1.3, true)}
      </div>
      {s.caption ? <motion.p className="wr__cap" {...rise(2)}>{s.caption}</motion.p> : null}
    </div>
  );
}

// "ปีนี้คุณดื่มกาแฟไปทั้งหมด ??? แก้ว" → reveal "312 แก้ว";
// "ประชุมที่ hot ที่สุดแห่งปี ???" → reveal "Sustainability Spark 2027 · 129 นัด".
function Sentence({ s, open }: { s: Slide; open: boolean }) {
  const split = (t: string) => t.split("\n").map(x => x.trim()).filter(Boolean);
  const keep = titleIsQuestion(s.title);
  const q = [...split(s.kicker), ...(keep ? split(s.title) : [])];
  const a = keep ? [] : split(s.title);
  return (
    <div className="wr__sentence">
      {q.map((l, k) => <motion.p key={"q" + k} className="wr__sline" {...rise(0.2 + k * 0.35)}>{l}</motion.p>)}
      {!open ? <Mystery delay={0.4 + q.length * 0.35} big /> : (
        <>
          {a.map((l, k) => (
            <motion.p key={"a" + k} className="wr__sline wr__sline--ans" initial={{ opacity: 0, scale: 1.6, filter: "blur(14px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={{ delay: 0.05 + k * 0.3, type: "spring", stiffness: 150, damping: 14 }}>{l}</motion.p>
          ))}
          {s.stat || s.statLabel ? (
            <motion.p className="wr__sstat" initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 + a.length * 0.3, type: "spring", stiffness: 170, damping: 12 }}>
              <CountUp value={s.stat} delay={0.2 + a.length * 0.3} /> {s.statLabel}
            </motion.p>
          ) : null}
          {s.caption ? <motion.p className="wr__cap wr__cap--white" {...rise(1.3 + a.length * 0.3)}>{s.caption}</motion.p> : null}
        </>
      )}
    </div>
  );
}

// Five glowing boxes, like a "most played" list of catch-phrases. Counted down: each press reveals the
// next box up (5 → 1).
function Phrases({ s, sub }: { s: Slide; sub: number }) {
  const items = s.items.filter(x => x.title);
  return (
    <>
      <motion.h1 className="wr__neon" {...rise(0.1)}>{s.title || "Top 5 คำฮิต"}</motion.h1>
      {s.kicker ? <motion.p className="wr__sub" {...rise(0.3)}>{s.kicker}</motion.p> : null}
      <ol className="wr__boxes">
        {items.map((it, k) => {
          const shown = k >= items.length - sub;
          return (
            <motion.li key={k} className={"wr__box" + (k % 2 ? " is-alt" : "") + (shown ? "" : " is-q")}
              initial={{ opacity: 0, y: 30, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.5 + k * 0.12, type: "spring", stiffness: 220, damping: 18 }}>
              <span className="wr__boxn">{k + 1}</span>
              <AnimatePresence mode="wait" initial={false}>
                {shown
                  ? <motion.span key="a" className="wr__boxt" initial={{ opacity: 0, rotateX: -90 }} animate={{ opacity: 1, rotateX: 0 }} transition={{ duration: 0.45 }}>{it.title}{it.sub ? <small>{it.sub}</small> : null}</motion.span>
                  : <motion.span key="q" className="wr__boxt" exit={{ opacity: 0 }}>???</motion.span>}
              </AnimatePresence>
            </motion.li>
          );
        })}
      </ol>
    </>
  );
}

// "Corporate Awards" / "LINE Awards": the award names first; each press reveals who won the next one.
function Awards({ s, sub }: { s: Slide; sub: number }) {
  const items = s.items.filter(x => x.title || x.sub);
  return (
    <>
      <motion.h1 className="wr__neon" {...rise(0.1)}>{s.title || "รางวัลแห่งปี"}</motion.h1>
      {s.kicker ? <motion.p className="wr__sub" {...rise(0.3)}>{s.kicker}</motion.p> : null}
      <ul className="wr__awards">
        {items.map((it, k) => (
          <motion.li key={k} initial={{ opacity: 0, rotateX: -90 }} animate={{ opacity: 1, rotateX: 0 }} transition={{ delay: 0.5 + k * 0.15, duration: 0.6, ease: "easeOut" }}>
            <b>{it.title}</b>
            <AnimatePresence mode="wait" initial={false}>
              {k < sub
                ? <motion.span key="a" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 220, damping: 18 }}>{it.sub}</motion.span>
                : <motion.span key="q" className="wr__awq" exit={{ opacity: 0 }}>???</motion.span>}
            </AnimatePresence>
          </motion.li>
        ))}
      </ul>
    </>
  );
}

// "#1 most listened song": an album cover with a record sliding out.
function Song({ s }: { s: Slide }) {
  return (
    <div className="wr__song">
      <div className="wr__album">
        <motion.span className="wr__vinyl" aria-hidden initial={{ x: 0, rotate: 0 }} animate={{ x: "42%", rotate: 360 }}
          transition={{ x: { delay: 0.9, duration: 0.9, ease: "easeOut" }, rotate: { delay: 0.9, duration: 6, ease: "linear", repeat: Infinity } }} />
        <motion.div className="wr__cover" initial={{ opacity: 0, scale: 0.6, rotate: -12 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 150, damping: 14 }}>
          {s.image ? <Img src={s.image} /> : <span className="wr__covertxt">{s.title}</span>}
        </motion.div>
      </div>
      <div className="wr__songtext">
        {s.kicker ? <motion.p className="wr__kicker" {...rise(0.5)}>{s.kicker}</motion.p> : null}
        <h1 className="wr__title"><Letters text={s.title} delay={0.8} /></h1>
        {s.stat || s.statLabel ? (
          <motion.p className="wr__line" {...rise(1.6)}>เปิดฟังไป <b><CountUp value={s.stat} delay={1.7} /></b> {s.statLabel}</motion.p>
        ) : null}
        {s.caption ? <motion.p className="wr__cap" {...rise(2.4)}>{s.caption}</motion.p> : null}
      </div>
    </div>
  );
}

// LINE-style group chat: bubbles bounce in one by one, each after a short "typing…" bubble.
// Item: title = message, sub = "nickname · 09:12". Messages from the slide's first chosen member sit on the right (green).
const CHAT_START = 0.9, CHAT_STEP = 1.05, CHAT_TYPING = 0.45;
function Chat({ s, me, all }: { s: Slide; me?: PublicMember; all: PublicMember[] }) {
  const msgs = s.items.filter(x => x.title).map(it => {
    const [who = "", time = ""] = it.sub.split("·").map(x => x.trim());
    const m = all.find(p => p.nickname === who);
    return { text: it.title, who, time, pic: m ? face(m) : null, mine: !!me && who === me.nickname };
  });
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const ts = msgs.map((_, k) => setTimeout(() => {
      setShown(k + 1);
      playFile(DEFAULT_SOUND_FILES.pop, false, pop, 0.7);
    }, (CHAT_START + k * CHAT_STEP) * 1000));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id, msgs.length]);
  const typing = shown < msgs.length ? msgs[shown] : null;
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [shown]);
  const done = shown >= msgs.length;
  return (
    <>
      {s.kicker ? <motion.p className="wr__kicker" {...rise(0.05)}>{s.kicker}</motion.p> : null}
      <motion.div className="lchat" initial={{ opacity: 0, y: 60, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 160, damping: 18 }}>
        <div className="lchat__bar">
          <span className="lchat__back" aria-hidden>‹</span>
          <b>{s.title || "SM & PMO Department"}</b>
          <span className="lchat__icons" aria-hidden>⌕ ☰</span>
        </div>
        <div className="lchat__list" ref={listRef}>
          {msgs.slice(0, shown).map((m, k) => {
            const cont = k > 0 && msgs[k - 1].who === m.who;
            return (
              <motion.div key={k} className={"lmsg" + (m.mine ? " lmsg--me" : "") + (cont ? " lmsg--cont" : "")}
                initial={{ opacity: 0, scale: 0.3, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 520, damping: 17, mass: 0.8 }}
                style={{ transformOrigin: m.mine ? "100% 100%" : "0% 100%" }}>
                {!m.mine ? <span className="lmsg__ava">{cont ? null : m.pic ? <Img src={m.pic} /> : <i>{graphemes(m.who)[0] ?? "?"}</i>}</span> : null}
                <div className="lmsg__col">
                  {!m.mine && !cont ? <span className="lmsg__name">{m.who}</span> : null}
                  <div className="lmsg__row">
                    <p className="lmsg__bubble">{m.text}</p>
                    <span className="lmsg__meta">{m.mine ? <>อ่านแล้ว<br /></> : null}{m.time}</span>
                  </div>
                </div>
              </motion.div>
            );
          })}
          <AnimatePresence>
            {typing ? (
              <motion.div key={"t" + shown} className={"lmsg lmsg--typing" + (typing.mine ? " lmsg--me" : "")}
                initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1, transition: { delay: shown ? CHAT_STEP - CHAT_TYPING : CHAT_START - CHAT_TYPING } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}
                style={{ transformOrigin: typing.mine ? "100% 100%" : "0% 100%" }}>
                {!typing.mine ? <span className="lmsg__ava" /> : null}
                <p className="lmsg__bubble lmsg__dots" aria-label="กำลังพิมพ์"><span /><span /><span /></p>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
        <div className="lchat__input" aria-hidden><span>＋</span><i>Aa</i><span>☺</span></div>
      </motion.div>
      {s.caption ? <motion.p className="wr__cap" initial={{ opacity: 0, y: 20 }} animate={done ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }} transition={{ duration: 0.5, delay: done ? 0.4 : 0 }}>{s.caption}</motion.p> : null}
    </>
  );
}
