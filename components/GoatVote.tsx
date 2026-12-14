"use client";
// /vote — the goat vote on the day (QR code). Pick "who are you" from the dropdown, then pick the suspects.
import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { api, fullName, type PublicMember } from "./api";
import { Portrait } from "./Art";
import { sfx } from "./sound";
import { LiveGoat } from "./ui";

type Result = { goats: { id: string; votes: number; caught: boolean }[]; allCaught: boolean; winners: string[] };
type View = { phase: "off" | "playing" | "voting" | "revealed"; goatCount: number; players: PublicMember[]; done: string[]; total: number; me: string | null; myVote: string[] | null; result: Result | null };
const KEY = "goatvote.who";

export default function GoatVote() {
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState("");
  const [who, setWho] = useState("");
  const [pick, setPick] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const [sent, setSent] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    try { setV(await api<View>("/api/game/vote")); setErr(""); } catch (e) { setErr(e instanceof Error ? e.message : "โหลดไม่สำเร็จ"); }
  }, []);
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 10000); return () => clearInterval(t); }, [load]);
  // Start with the signed-in member, or the name last picked on this phone.
  useEffect(() => {
    if (!v || who) return;
    let saved = ""; try { saved = localStorage.getItem(KEY) ?? ""; } catch {}
    const first = v.me ?? (v.players.some(p => p.id === saved) ? saved : "");
    if (first) { setWho(first); if (first === v.me && v.myVote) { setPick(v.myVote); setSent(v.myVote); } }
  }, [v, who]);

  if (!v) return <main className="gv gv--msg"><p>{err || "กำลังโหลด…"}</p></main>;
  const byId = new Map(v.players.map(p => [p.id, p]));
  const meP = byId.get(who);
  const locked = !!who && v.done.includes(who) && who !== v.me && !sent; // someone else's finished vote
  const choose = (id: string) => {
    setWho(id); setPick([]); setNote(null); setSent(null);
    try { localStorage.setItem(KEY, id); } catch {}
    if (id && id === v.me && v.myVote) { setPick(v.myVote); setSent(v.myVote); }
  };
  const toggle = (id: string) => { sfx.tap(); setPick(p => (p.includes(id) ? p.filter(x => x !== id) : p.length >= v.goatCount ? [...p.slice(1), id] : [...p, id])); };
  const submit = async () => {
    setBusy(true); setNote(null);
    try {
      const d = await api<{ myVote: string[]; done: string[] }>("/api/game/vote", { json: { voter: who, targets: pick } });
      setSent(d.myVote); setV(x => (x ? { ...x, done: d.done } : x)); sfx.chime();
      setNote({ t: "ส่งโหวตแล้ว! รอลุ้นตอนเฉลยบนจอใหญ่" });
    } catch (e) { setNote({ t: e instanceof Error ? e.message : "ส่งไม่สำเร็จ", bad: true }); }
    finally { setBusy(false); }
  };

  return (
    <main className="gv">
      <header className="gv__head">
        <LiveGoat size={64} hat="cap" mood="wink" moveKind="sway" />
        <div><small>ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · Mission 1</small><h1>โหวตจับแพะ</h1></div>
      </header>

      {v.phase === "off" || v.phase === "playing" ? (
        <section className="gv__card"><h2>ยังไม่เปิดโหวต</h2><p>รอทีมจัดงานเปิดโหวต แล้วสแกน QR นี้อีกครั้ง</p></section>
      ) : v.phase === "revealed" && v.result ? (
        <section className="gv__card">
          <h2>{v.result.allCaught ? "จับแพะได้ครบ!" : "แพะรอด!"}</h2>
          <div className="gv__grid">
            {v.result.goats.map(x => { const m = byId.get(x.id); return (
              <div key={x.id} className={"gv__who is-on"}>
                {m ? <Portrait art={m.art} photo={m.photo} alt={fullName(m)} className="portrait--sm" /> : null}
                <span>{m?.nickname ?? "?"} · {x.caught ? "ถูกจับ" : "รอด"}</span>
              </div>
            ); })}
          </div>
        </section>
      ) : (
        <>
          <section className="gv__card">
            <label className="gv__label" htmlFor="gv-who">1 · คุณคือใคร?</label>
            <select id="gv-who" className="gv__select" value={who} onChange={e => choose(e.target.value)}>
              <option value="">— เลือกชื่อของคุณ —</option>
              {v.players.map(p => <option key={p.id} value={p.id}>{p.nickname}{v.done.includes(p.id) ? " (โหวตแล้ว)" : ""}</option>)}
            </select>
            <p className="gv__count">โหวตแล้ว {v.done.length}/{v.total} คน</p>
          </section>

          {who && meP ? (
            locked ? (
              <section className="gv__card"><h2>{meP.nickname} โหวตไปแล้ว</h2><p>ถ้าไม่ใช่คุณ เลือกชื่อของคุณใหม่ด้านบน · ถ้าจะแก้โหวต ให้เปิดจากมือถือของ {meP.nickname} เอง</p></section>
            ) : (
              <motion.section className="gv__card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                <h2>2 · ใครคือแพะ?</h2>
                <p>สวัสดี <b>{meP.nickname}</b> · เลือก <b>{v.goatCount}</b> คนที่คิดว่าเป็นแพะ ({pick.length}/{v.goatCount})</p>
                <div className="gv__grid">
                  {v.players.filter(p => p.id !== who).map(p => (
                    <button key={p.id} type="button" className={"gv__who" + (pick.includes(p.id) ? " is-on" : "")} onClick={() => toggle(p.id)} aria-pressed={pick.includes(p.id)}>
                      <Portrait art={p.art} photo={p.photo} alt={fullName(p)} className="portrait--sm" />
                      <span>{p.nickname}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className="gv__btn" disabled={busy || pick.length !== v.goatCount || (!!sent && who !== v.me)} onClick={() => void submit()}>
                  {busy ? "กำลังส่ง…" : sent ? (who === v.me ? "แก้โหวต" : "ส่งแล้ว") : "ส่งโหวต"}
                </button>
                {note ? <p className={"gv__note" + (note.bad ? " is-bad" : "")}>{note.t}</p> : sent ? <p className="gv__note">โหวตแล้ว: {sent.map(id => byId.get(id)?.nickname).join(", ")}</p> : null}
              </motion.section>
            )
          ) : null}
        </>
      )}
    </main>
  );
}
