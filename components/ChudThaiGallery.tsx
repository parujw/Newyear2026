"use client";
import { useState } from "react";
import { TEAMS } from "@/lib/teams";
import type { ChudThaiPublic } from "./api";

// Mission 1 · Chud Thai: one photo per team, shown once the organizers publish them.
export function ChudThaiGallery({ ct, myTeam }: { ct: ChudThaiPublic; myTeam?: number | null }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="ctg">
      <div className="ctg__grid">
        {TEAMS.map(t => {
          const src = ct.photos[String(t.n)];
          const win = ct.winner === t.n;
          const sc = ct.scores?.find(x => x.team === t.n);
          return (
            <figure key={t.n} className={"ctg__item" + (win ? " is-win" : "")} style={{ ["--team" as string]: t.color }}>
              {src ? (
                <button type="button" className="ctg__img" onClick={() => setOpen(src)} aria-label={"ดูรูปทีม " + t.n}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={"ทีม " + t.n + " " + t.name} loading="lazy" />
                </button>
              ) : <div className="ctg__img ctg__img--none">ยังไม่มีรูป</div>}
              <figcaption>
                <b>ทีม {t.n}{myTeam === t.n ? " · ทีมคุณ" : ""}</b>
                <span>{t.name}</span>
                {sc ? <span className="ctg__score">{sc.total} คะแนน<small>โหวต {sc.votes} คน = {sc.votePoints}{sc.bonuses.map(b => ` · ${b.label} +${b.points}`).join("")}</small></span> : null}
                {win ? <em>ชนะเลิศ Chud Thai</em> : null}
              </figcaption>
            </figure>
          );
        })}
      </div>
      {open ? (
        <button type="button" className="ctg__zoom" onClick={() => setOpen(null)} aria-label="ปิดรูป">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={open} alt="" />
        </button>
      ) : null}
    </div>
  );
}
