"use client";
import { motion } from "framer-motion";
import { TEAMS } from "@/lib/teams";
import { Portrait } from "./Art";
import type { Ctx } from "./Journey";

// "ทีมของเรา": everyone in the member's goat team (themselves first), with their portraits.
export function TeamRoster({ c, title = "ทีมของเรามีใครบ้าง" }: { c: Ctx; title?: string }) {
  const { team, teammates, nickname } = c.me.member;
  const t = TEAMS.find(x => x.n === team);
  if (!t) return null;
  const names = [nickname, ...teammates];
  const people = names.map(n => ({ n, m: c.members.find(x => x.nickname === n) }));
  return (
    <div className="roster" style={{ ["--team" as string]: t.color }}>
      <div className="roster__head">
        <i>{t.n}</i>
        <div>
          <span>{title} · {names.length} คน</span>
          <b>{t.name}</b>
        </div>
      </div>
      <ul className="roster__list">
        {people.map(({ n, m }, i) => (
          <motion.li key={n} initial={{ y: 16, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.06 }}>
            {m ? <Portrait art={m.art} photo={m.photo} alt={n} className="portrait--sm" /> : <span className="roster__blank" aria-hidden>พ.</span>}
            <span className={i === 0 ? "is-me" : ""}>{n}{i === 0 ? " (คุณ)" : ""}</span>
          </motion.li>
        ))}
      </ul>
      {!teammates.length ? <p className="roster__wait">ยังไม่มีเพื่อนร่วมทีม รอเพื่อนมาสุ่มนะ</p> : null}
    </div>
  );
}
