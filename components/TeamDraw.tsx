"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { TEAMS } from "@/lib/teams";
import type { Ctx } from "./Journey";
import { sfx } from "./sound";
import { LiveGoat } from "./ui";
import { TeamRoster } from "./TeamRoster";

// "สุ่มแพะ 4 ทีม": the server picks the team (balanced); the light running over the four team
// cards is just the show. Once drawn, the member's team and teammates stay on the page.
export function TeamDraw({ c }: { c: Ctx }) {
  const { team, rsvp } = c.me.member;
  const reduce = useReducedMotion();
  const [lit, setLit] = useState<number | null>(team);
  const [rolling, setRolling] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { if (!rolling) setLit(team); }, [team, rolling]);

  async function draw() {
    if (rolling || team) return;
    setRolling(true);
    const t0 = performance.now();
    let i = 0;
    const loop = setInterval(() => { setLit(TEAMS[i++ % 4].n); sfx.tick(i); }, reduce ? 300 : 110);
    const ok = await c.act("team");
    // keep the lights running for at least a moment, then slow down onto the real team
    const wait = Math.max(0, (reduce ? 300 : 1400) - (performance.now() - t0));
    timers.current.push(setTimeout(() => {
      clearInterval(loop);
      if (!ok) { setRolling(false); setLit(null); return; }
      setRolling(false); // the effect above settles the light on the saved team
      sfx.fanfare(); sfx.bleat(1.2);
      c.celebrate({ fireworks: true, ms: 1600 });
    }, wait));
  }

  const mine = TEAMS.find(t => t.n === team);
  return (
    <div className="card teamdraw" data-next="1" data-done={team ? "1" : "0"} data-hint="สุ่มทีมแพะ" data-tap="แตะเพื่อสุ่มทีม">
      <h3>สุ่มแพะ 4 ทีม</h3>
      <p className="note">ทุกภารกิจเล่นเป็นทีม กดสุ่มได้ครั้งเดียว ระบบจัดให้แต่ละทีมมีคนเท่า ๆ กัน</p>
      <ol className="teamdraw__list">
        {TEAMS.map(t => (
          <li key={t.n} className={"teamdraw__team" + (lit === t.n ? " is-lit" : "") + (team === t.n && !rolling ? " is-mine" : "")} style={{ ["--team" as string]: t.color }}>
            <i>{t.n}</i><span>{t.name}</span>
          </li>
        ))}
      </ol>
      <AnimatePresence mode="wait">
        {team && mine && !rolling ? (
          <motion.div key="mine" className="teamdraw__mine" style={{ ["--team" as string]: mine.color }} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 160 }}>
            <LiveGoat size={84} hat="party" prop="flag" mood="laugh" moveKind="dance" />
            <div>
              <span>คุณอยู่ทีม {mine.n}</span>
              <b>{mine.name}</b>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {team && !rolling ? <TeamRoster c={c} /> : null}
      <AnimatePresence>
        {rsvp === "no" && !team ? (
          <p key="no" className="note">คุณตอบว่าไม่สะดวกมางาน จะสุ่มทีมไว้ก็ได้ เผื่อเปลี่ยนใจ</p>
        ) : null}
      </AnimatePresence>
      {!team ? (
        <button type="button" className="teamdraw__go" disabled={rolling} onClick={() => void draw()}>
          {rolling ? "กำลังสุ่มทีม…" : "สุ่มทีมของฉัน!"}
        </button>
      ) : null}
    </div>
  );
}
