"use client";
import { motion } from "framer-motion";
import { fullName } from "../api";
import { Portrait } from "../Art";
import type { Ctx } from "../Journey";
import type { GoatProps } from "../Goat";
import type { ScheduleItem } from "@/lib/seed";
import { BigButton, LiveGoat, StepHeader } from "../ui";

const SCENE: Record<ScheduleItem["scene"], { goats: GoatProps[]; caption: string }> = {
  travel: { goats: [{ hat: "cap", prop: "flag", mood: "laugh" }, { hat: "cap", prop: "coffee", mood: "wink" }, { hat: "cap", prop: "sign" }], caption: "แพะออกเดินทาง" },
  dress: { goats: [{ outfit: "party", mood: "wink" }, { outfit: "party", prop: "sign", mood: "laugh" }], caption: "แพะใส่ชุดไทย" },
  mission: { goats: [{ hat: "cap", prop: "cards", mood: "wow" }, { prop: "trophy", mood: "laugh" }, { hat: "cap", prop: "flag" }], caption: "แพะทำภารกิจ" },
  temple: { goats: [{ mood: "happy" }, { mood: "happy" }], caption: "แพะไหว้พระขอพร" },
  meeting: { goats: [{ outfit: "suit", glasses: "round", prop: "laptop" }, { outfit: "suit", prop: "sign", mood: "wow" }], caption: "แพะประชุม" },
  break: { goats: [{ prop: "coffee", mood: "wink" }, { hat: "cap", prop: "coffee" }], caption: "แพะพักเบรก" },
  opening: { goats: [{ outfit: "host", hat: "crown", prop: "mic", mood: "laugh" }], caption: "แพะเปิดงาน" },
  dinner: { goats: [{ outfit: "chef", hat: "chef", prop: "fork" }, { prop: "fork", mood: "laugh" }], caption: "แพะกินบุฟเฟต์" },
  party: { goats: [{ hat: "party", glasses: "star", mood: "laugh" }, { outfit: "tux", prop: "gift" }, { hat: "party", prop: "flag" }], caption: "แพะปาร์ตี้" },
};

// STEP 03 — the event program as an animated timeline, one goat scene per slot.
export function StepProgram({ c }: { c: Ctx }) {
  const { schedule, dateText, venue, venueUrl, venuePhoto, images } = c.me.event;
  const kae = c.members.find(m => m.nickname === "เก๋");
  return (
    <section className="program">
      <StepHeader n={3} kicker={dateText + " · " + venue} title="กำหนดการวันแพะแบ๊ะๆ" />
      <ol className="timeline">
        {schedule.map((s, i) => {
          const sc = SCENE[s.scene] ?? SCENE.party;
          const custom = images?.["scene_" + s.scene];
          return (
            <motion.li
              key={i}
              className={"tl tl--" + s.scene}
              initial={{ opacity: 0, x: i % 2 ? 40 : -40 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.5, delay: 0.05 }}
            >
              <div className="tl__time">{s.time}</div>
              <div className="tl__card">
                <div className="tl__scene" aria-label={sc.caption}>
                  {custom ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={custom} alt={sc.caption} className="tl__img" />
                  ) : (
                    <>
                      {s.scene === "opening" && kae && (kae.art || kae.photo) ? (
                        <Portrait art={kae.art} photo={kae.photo} alt={fullName(kae)} className="portrait--sm" />
                      ) : null}
                      {sc.goats.map((g, j) => <LiveGoat key={j} size={s.scene === "opening" ? 110 : 84} {...g} moveKind={s.scene === "party" ? "dance" : "hop"} delay={j * 0.25} flip={j % 2 === 1} />)}
                    </>
                  )}
                </div>
                <div className="tl__text">
                  <span className="tl__cap">{sc.caption}</span>
                  <h3>{s.title}</h3>
                </div>
              </div>
            </motion.li>
          );
        })}
      </ol>
      {venuePhoto || venueUrl ? (
        <div className="venue card">
          {venuePhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={venuePhoto} alt={"บรรยากาศร้าน " + venue} className="venue__img" loading="lazy" />
          ) : null}
          <div className="venue__text">
            <span className="venue__cap">ประชุม กินข้าว และปาร์ตี้ที่</span>
            <h3>{venue}</h3>
            {venueUrl ? <a className="venue__map" href={venueUrl} target="_blank" rel="noopener noreferrer">เปิดแผนที่</a> : null}
          </div>
        </div>
      ) : null}
      <BigButton onClick={() => c.go(4)} next={1} hint="ไปขั้นต่อไป" tap="แตะเพื่อไปต่อ">เปิดกิจกรรมสุดพิเศษ</BigButton>
    </section>
  );
}
