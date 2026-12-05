"use client";
import { motion } from "framer-motion";
import type { Activity } from "@/lib/seed";
import { GiftBox, Horse, Kart, Portrait, Sparkle } from "../Art";
import { TEAMS } from "@/lib/teams";
import { TeamDraw } from "../TeamDraw";
import { ChudThaiGallery } from "../ChudThaiGallery";
import { fullName } from "../api";
import type { Ctx } from "../Journey";
import { BigButton, LiveGoat, StepHeader } from "../ui";

function Scene({ a, c }: { a: Activity; c: Ctx }) {
  const custom = c.me.event.images?.["activity_" + a.key];
  // eslint-disable-next-line @next/next/no-img-element
  if (custom) return <img src={custom} alt={a.title} className="act__img" />;
  if (a.key === "lucky") {
    // Prizes from the seniors: เก๋ on top, then เติ้ล แตง ทวน ไต้ฝุ่น in the row below (by nickname; anyone missing is skipped).
    const pick = (names: string[]) => names.map(n => c.members.find(m => m.nickname === n && (m.art || m.photo))).filter(m => !!m);
    const top = pick(["เก๋"]);
    const row = pick(["เติ้ล", "แตง", "ทวน", "ไต้ฝุ่น"]);
    const model = (m: (typeof top)[number], i: number, cls: string) => (
      <motion.figure key={m.id} className="act__model" initial={{ y: 30, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.12 }} viewport={{ once: true }}>
        <Portrait art={m.art} photo={m.photo} alt={fullName(m)} className={cls} />
        <figcaption>พี่{m.nickname}</figcaption>
      </motion.figure>
    );
    return (
      <div className="act__scene act__scene--runway">
        <div className="runway__top">
          <LiveGoat size={78} outfit="tux" hat="crown" prop="trophy" moveKind="dance" />
          {top.map((m, i) => model(m, i, "portrait--md"))}
          <LiveGoat size={78} hat="party" prop="flag" mood="laugh" moveKind="hop" flip delay={0.3} />
        </div>
        <div className="runway__row">{row.map((m, i) => model(m, i + 1, "portrait--sm"))}</div>
      </div>
    );
  }
  if (a.key === "goat") {
    // Secret goats among us: one goat hides behind a face-down role card.
    return (
      <div className="act__scene act__scene--goat">
        <LiveGoat size={84} hat="cap" mood="wink" moveKind="sway" />
        <motion.div className="goatcard" aria-hidden animate={{ rotate: [-6, 4, -6] }} transition={{ duration: 2.4, repeat: Infinity }}>?</motion.div>
        <LiveGoat size={84} hat="party" prop="flag" mood="wow" moveKind="hop" flip delay={0.3} />
      </div>
    );
  }
  if (a.key === "costume") {
    // Team photo contest in Thai dress at Wat Arun: one goat per team, holding its team colour.
    return (
      <div className="act__scene act__scene--chudthai">
        <div className="chudthai__goats">
          {TEAMS.map((t, i) => (
            <div key={t.n} className="chudthai__goat" style={{ ["--team" as string]: t.color }}>
              <LiveGoat size={74} prop={i % 2 ? "trophy" : "flag"} mood={i % 2 ? "laugh" : "wink"} moveKind={i % 2 ? "sway" : "hop"} flip={i % 2 === 1} delay={i * 0.2} />
              <span>ทีม {t.n}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (a.key === "games") {
    return (
      <div className="act__scene act__scene--games">
        <motion.div animate={{ x: [-6, 6, -6] }} transition={{ duration: 0.6, repeat: Infinity }}><Horse size={92} /></motion.div>
        <div className="cardfan" aria-hidden><span /><span /><span /></div>
        <motion.div animate={{ x: [6, -6, 6] }} transition={{ duration: 0.5, repeat: Infinity }}><Kart size={104} /></motion.div>
        <LiveGoat size={80} hat="helmet" prop="flag" moveKind="hop" />
      </div>
    );
  }
  return (
    <div className="act__scene act__scene--gift">
      <LiveGoat size={92} outfit="tux" prop="gift" moveKind="sway" />
      <Sparkle size={30} />
      <LiveGoat size={92} hat="party" prop="gift" mood="laugh" moveKind="sway" flip delay={0.3} />
    </div>
  );
}

// STEP 04 — four activity cards, each with its own goat scene.
export function StepActivities({ c }: { c: Ctx }) {
  const needTeam = c.me.member.rsvp !== "no" && !c.me.member.team;
  return (
    <section className="acts">
      <StepHeader n={4} kicker="สุ่มทีม แล้วลุยภารกิจ" title="กิจกรรมสุดพิเศษ" />
      <TeamDraw c={c} />
      <div className="acts__grid">
        {c.me.event.activities.filter(a => !a.hidden).map((a, i) => (
          <motion.article
            key={a.key + i}
            className={"act card act--" + a.key}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
          >
            <Scene a={a} c={c} />
            <h3 className="act__title">{a.title}</h3>
            <p className="act__body">{a.body}</p>
            {a.items?.length ? (
              <ul className="act__items">{a.items.map(t => <li key={t}>{t}</li>)}</ul>
            ) : null}
            {a.key === "goat" ? <a className="act__go" href="/game">เปิดการ์ดดูบทบาทลับของคุณ →</a> : null}
            {a.key === "costume" ? <a className="act__go act__go--ghost" href="/chudthai">{c.me.chudthai?.rules ? "ดูกติกา Chud Thai →" : "กติกา Chud Thai (เปิดวันงาน)"}</a> : null}
            {a.key === "costume" && c.me.chudthai ? (
              <div className="act__results">{Object.keys(c.me.chudthai.photos).length ? <h4>ผลงานแต่ละทีม</h4> : null}<ChudThaiGallery ct={c.me.chudthai} myTeam={c.me.member.team} /></div>
            ) : null}
          </motion.article>
        ))}
      </div>
      {needTeam ? <p className="note">สุ่มทีมด้านบนก่อน ปุ่มนี้จะกดได้</p> : null}
      <BigButton onClick={() => c.go(5)} disabled={needTeam} next={2} hint="ไปขั้นต่อไป" tap="แตะเพื่อไปต่อ">ไปดูกติกาแลกของขวัญ</BigButton>
    </section>
  );
}
