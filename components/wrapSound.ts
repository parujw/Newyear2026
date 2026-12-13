"use client";
// Sounds for the Wrapped show, made in the browser (no audio files needed):
//  ring  a soft "incoming Teams call"-style marimba loop, for the #1 song slide
//  ping  a chat-notification chime when a new slide comes in
//  pop   a tiny blip as list rows appear
// By default the show plays the original sound files in public/sounds; these synth sounds are the fallback.
// The organizers can swap ring/ping for their own short audio files (Admin → Wrapped 2026).
// Browsers only allow sound after a click or key press, so the first slide is silent.

let ctx: AudioContext | null = null;
let enabled = true;
export function setSoundEnabled(on: boolean) { enabled = on; if (!on) ctx?.suspend().catch(() => {}); else ctx?.resume().catch(() => {}); }
function ac(): AudioContext | null {
  if (typeof window === "undefined" || !enabled) return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

// Browsers keep audio locked until the first click or key press; call this from one.
export function unlock() { ac(); }

// DJ-style ducking: while any sound effect plays, the background music dips, then comes back up
// smoothly once every effect has finished.
let musicDuck: ((on: boolean) => void) | null = null;
let holds = 0;
// Small effects (chat pops) play under the music without dipping it: wrap them in soft().
let noDuck = false;
export function soft<T>(fn: () => T): T { noDuck = true; try { return fn(); } finally { noDuck = false; } }
let releaseT: ReturnType<typeof setTimeout> | undefined;
function hold(maxMs = 60000): () => void {
  if (noDuck) return () => {};
  holds++; clearTimeout(releaseT); musicDuck?.(true);
  let done = false;
  const safety = setTimeout(() => release(), maxMs);
  function release() {
    if (done) return;
    done = true; clearTimeout(safety);
    holds = Math.max(0, holds - 1);
    if (!holds) { clearTimeout(releaseT); releaseT = setTimeout(() => { if (!holds) musicDuck?.(false); }, 350); }
  }
  return release;
}

// A mallet-like note: a sine with a quiet octave partial and a quick decay.
function note(c: AudioContext, freq: number, at: number, len = 0.45, vol = 0.22, out: AudioNode = c.destination) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  g.connect(out);
  for (const [mult, v] of [[1, 1], [2, 0.18], [3.01, 0.06]] as const) {
    const o = c.createOscillator();
    const og = c.createGain();
    o.type = "sine"; o.frequency.value = freq * mult; og.gain.value = v;
    o.connect(og).connect(g);
    o.start(at); o.stop(at + len + 0.05);
  }
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export function ping() {
  const c = ac(); if (!c) return;
  hold(800);
  const t = c.currentTime + 0.01;
  note(c, hz(84), t, 0.35, 0.16);        // C6
  note(c, hz(91), t + 0.09, 0.5, 0.14);  // G6
}

export function pop() {
  const c = ac(); if (!c) return;
  hold(250);
  const t = c.currentTime + 0.005;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.07);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.15);
}

// Returns a stop function. Plays `times` rounds of a rising/falling marimba phrase with a pause between.
export function ring(times = 3): () => void {
  const c = ac(); if (!c) return () => {};
  const release = hold(times * 2200 + 600);
  const bus = c.createGain(); bus.gain.value = 1; bus.connect(c.destination);
  const phrase = [76, 79, 83, 88, 83, 79, 81, 84]; // E5 G5 B5 E6 B5 G5 A5 C6
  const t0 = c.currentTime + 0.05;
  for (let r = 0; r < times; r++) {
    phrase.forEach((m, k) => note(c, hz(m), t0 + r * 2.2 + k * 0.13, 0.5, 0.2, bus));
  }
  return () => {
    release();
    const t = c.currentTime;
    bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t); bus.gain.linearRampToValueAtTime(0, t + 0.15);
    setTimeout(() => bus.disconnect(), 300);
  };
}

// A sound file (the site's own in /sounds, or one the organizers uploaded). Played through Web Audio
// (decoded once, then cached), so it also works on iPad/iPhone after the first tap, even when it starts
// from a timer. If the file cannot be played (missing, unsupported), `fallback` (a built-in synth sound)
// runs instead.
const bufs = new Map<string, Promise<AudioBuffer>>();
export function preload(url: string) {
  const c = ac(); if (!c || bufs.has(url)) return;
  const p = fetch(url, { credentials: "same-origin" })
    .then(r => { if (!r.ok) throw new Error("sound " + r.status); return r.arrayBuffer(); })
    .then(b => new Promise<AudioBuffer>((ok, bad) => { const x = c.decodeAudioData(b, ok, bad); if (x && typeof x.catch === "function") x.catch(bad); }));
  p.catch(() => bufs.delete(url));
  bufs.set(url, p);
}
export function playFile(url: string, loop = false, fallback?: () => (() => void) | void, volume = 0.9, onEnd?: () => void): () => void {
  const c = ac(); if (!c) return () => {};
  const release = hold(loop ? 10 * 60000 : 60000);
  let stopped = false, ended = false;
  let src: AudioBufferSourceNode | null = null;
  let stopFb: (() => void) | void;
  const end = () => { if (ended) return; ended = true; release(); onEnd?.(); };
  preload(url);
  const p = bufs.get(url);
  if (!p) { release(); return () => {}; }
  p.then(buf => {
    if (stopped) return;
    const g = c.createGain(); g.gain.value = volume;
    src = c.createBufferSource(); src.buffer = buf; src.loop = loop;
    src.connect(g).connect(c.destination);
    src.onended = end;
    src.start();
  }).catch(() => { release(); if (!stopped && fallback) stopFb = fallback(); });
  return () => { stopped = true; ended = true; release(); try { src?.stop(); } catch {} stopFb?.(); };
}

// "Ta-da" when an answer is revealed.
export function reveal() {
  const c = ac(); if (!c) return;
  hold(900);
  const t = c.currentTime + 0.01;
  [72, 76, 79, 84].forEach((m, k) => note(c, hz(m), t + k * 0.07, 0.55, 0.13));
}

// An alarm-clock beep (fallback for Top songs rows named "Alarm" without a sound file).
export function alarm(): () => void {
  const c = ac(); if (!c) return () => {};
  const release = hold(3600);
  const bus = c.createGain(); bus.gain.value = 1; bus.connect(c.destination);
  const t0 = c.currentTime + 0.05;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) note(c, hz(88), t0 + r * 0.8 + k * 0.12, 0.1, 0.18, bus);
  return () => { release(); bus.gain.setValueAtTime(0, c.currentTime); setTimeout(() => bus.disconnect(), 200); };
}

// Background music for the whole show.
// The site's own track loops through Web Audio with no gap: `loopSec` is its exact loop length (the MP3
// encoder adds a little silence at the start, which is skipped). An uploaded song (it can be a whole song,
// several MB) streams through an <audio> element and loops as a whole.
// duck(true/false) is for the page's own big moments (e.g. the lucky-draw spin); sound effects duck the
// music on their own.
export type Music = { stop: () => void; duck: (on: boolean) => void; volume: (v: number) => void };
export async function startMusic(url: string, vol: number, loopSec?: number): Promise<Music | null> {
  const c = ac(); if (!c) return null;
  const g = c.createGain();
  let level = vol / 100, manual = false, auto = holds > 0;
  const target = () => (manual || auto ? level * 0.1 : level); // drops low while another sound plays
  const ramp = (to: number, s = 0.4) => { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(to, t + s); };
  let cleanup: () => void;
  if (loopSec) {
    const buf = await fetch(url).then(r => { if (!r.ok) throw new Error("music " + r.status); return r.arrayBuffer(); }).then(b => c.decodeAudioData(b));
    const src = c.createBufferSource();
    src.buffer = buf; src.loop = true;
    if (loopSec < buf.duration) {
      const ch = buf.getChannelData(0);
      let i = 0; while (i < ch.length && Math.abs(ch[i]) < 1e-4) i++;
      const start = i / buf.sampleRate;
      if (start + loopSec <= buf.duration) { src.loopStart = start; src.loopEnd = start + loopSec; }
    }
    src.connect(g).connect(c.destination);
    src.start(0, src.loopStart || 0);
    cleanup = () => { try { src.stop(); } catch {} src.disconnect(); };
  } else {
    const el = new Audio();
    el.src = url; el.loop = true; el.preload = "auto";
    const node = c.createMediaElementSource(el);
    node.connect(g).connect(c.destination);
    await new Promise<void>((ok, bad) => {
      el.addEventListener("canplay", () => ok(), { once: true });
      el.addEventListener("error", () => bad(new Error("music")), { once: true });
    });
    await el.play();
    cleanup = () => { el.pause(); el.removeAttribute("src"); el.load(); node.disconnect(); };
  }
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.linearRampToValueAtTime(target(), c.currentTime + 1.5);
  const duckAuto = (on: boolean) => { auto = on; ramp(target(), on ? 0.25 : 0.9); };
  musicDuck = duckAuto;
  return {
    stop: () => { if (musicDuck === duckAuto) musicDuck = null; ramp(0, 0.6); setTimeout(() => { cleanup(); g.disconnect(); }, 700); },
    duck: on => { manual = on; ramp(target(), on ? 0.25 : 0.9); },
    volume: v => { level = v / 100; ramp(target(), 0.15); },
  };
}
