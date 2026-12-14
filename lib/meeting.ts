// ประชุมฝ่าย (/meeting): the department meeting deck shown before the party, in the same animated
// "wrap up" style as Wrapped. Cover → วาระ 1 ประธานแจ้งเพื่อทราบ (ผจ. บขย.) → วาระ 2 Wrap up 2026 (opens
// /presentation) → วาระ 3 Special Activities, one divider per item with a link to its page → closing. The organizers fill it in Admin → ประชุมฝ่าย and can download it as PowerPoint.
// Stored in meta/meeting with the same shape as meta/wrapped.
import { blankSlide, NO_SOUNDS, type ListItem, type Slide, type Sounds, type Template } from "./wrapped";

export const MEETING_TEAMS: { name: string; full: string; people: string[] }[] = [
  { name: "DX", full: "ทีม DX", people: ["ทวน", "พฤกษ์", "อลัน"] },
  { name: "Carbon Credit", full: "ทีม Carbon Credit", people: ["ไต้ฝุ่น", "ฟิว", "อุ่น"] },
  { name: "Advocacy", full: "ทีม Advocacy", people: ["แตง", "ตัง", "แนน", "เมษ์"] },
  { name: "LO/KM", full: "ทีม LO/KM", people: ["เติ้ล", "วัลย์", "ปั้น", "พัตเตอร์"] },
];
export const CHAIR = "เก๋";

// A meeting is not a party: no background music unless the organizers turn it on.
export const MEETING_SOUNDS: Sounds = { ...NO_SOUNDS, music: false };

const link = (title: string, url: string): ListItem => ({ title, sub: url, image: null });

// วาระ 3: one divider per item, each with the page to open on the big screen.
export const AGENDA_3_TITLE = "Special Activities";
export const AGENDA_3: { title: string; caption: string; links: ListItem[] }[] = [
  { title: "ChudThai Award at Wat Arun", caption: "Mission 2 · ประกาศผลรางวัลชุดไทย จากผลโหวตของหน่วยงานอื่น", links: [link("เปิดจอประกาศผลชุดไทย", "/chudthai/screen"), link("ประกาศผล · แซงจนชนะ", "/chudthai/result")] },
  { title: "ภารกิจตามหาแพะ", caption: "ทุกคนสแกน QR โหวตว่าใครคือแพะ แล้วเฉลยพร้อมกัน", links: [link("QR โหวตแพะ", "/qr/vote"), link("จอใหญ่เกมจับแพะ · เฉลย", "/game/screen")] },
  { title: "มอบรางวัลพิเศษ", caption: "", links: [] },
  { title: "Gift Exchange", caption: "Mission 4 · แลกของขวัญตามชื่อที่จับได้", links: [] },
  { title: "Lucky Draw", caption: "Mission 3 · ลุ้นรางวัลสุดพิเศษ", links: [link("เปิด Lucky Draw", "/luckydraw")] },
];
// After 3.3: a break, then dinner together.
export const BREAK_ID = "mt19";
export function breakSlide(): Slide {
  return { ...blankSlide("section", BREAK_ID, 3), kicker: "พักเบรก", title: "พักเบรกกันก่อน", caption: "ทานข้าวร่วมกัน", items: [] };
}
export const VENUE = "ณ ร้าน Singkaln Isan Izakaya อารีย์";

export function meetingDeck(idOf: (nickname: string) => string | undefined): Slide[] {
  const ids = (names: string[]) => names.map(idOf).filter((x): x is string => !!x);
  const s = (id: string, template: Template, theme: number, f: Partial<Slide>): Slide => ({ ...blankSlide(template, id, theme), ...f });
  return [
    s("mt01", "cover", 4, { kicker: "", title: "ประชุมฝ่าย\nประจำเดือนธันวาคม", statLabel: "", caption: VENUE, memberIds: [] }),
    s("mt02", "notice", 3, { kicker: "วาระที่ 1", title: "ประธานแจ้งเพื่อทราบ", statLabel: "โดย ผจ. บขย.", memberIds: ids([CHAIR]), caption: "" }),
    s("mt10", "section", 2, { kicker: "วาระที่ 2", title: "Wrap up 2026", caption: "ย้อนดูปีที่ผ่านมาของ บขย. ไปพร้อมกัน", items: [link("เปิด บขย. Wrapped 2026", "/presentation")] }),
    s("mt11", "notice", 6, { kicker: "วาระที่ 3", title: AGENDA_3_TITLE, statLabel: "", memberIds: [], items: AGENDA_3.map((a, k) => ({ title: `3.${k + 1} ${a.title}`, sub: "", image: null })) }),
    ...AGENDA_3.flatMap((a, k) => [
      s("mt" + (12 + k), "section", [5, 1, 7, 2, 4][k], { kicker: `วาระที่ 3.${k + 1}`, title: a.title, caption: a.caption, items: a.links.map(x => ({ ...x })) }),
      ...(k === 2 ? [breakSlide()] : []),
    ]),
    // team progress slides (kept, hidden): show them in Admin if there is time
    ...MEETING_TEAMS.map((t, k) => s("mt" + String(k + 3).padStart(2, "0"), "team", [2, 5, 1, 7][k], {
      hidden: true, kicker: "Progress และแผนปีหน้า", title: t.full, memberIds: ids(t.people), items: [], items2: [],
    })),
    s("mt07", "outro", 6, { kicker: "ขอบคุณทุกคน", title: "สวัสดีปีใหม่ 2027!", caption: "ปีใหม่ พ. แพะ แบ๊ะๆ" }),
  ];
}

// Moves a saved meeting deck to the new agenda; text the organizers typed (notices, team progress) is kept.
export function meetingV2(old: Slide[], idOf: (nickname: string) => string | undefined): Slide[] {
  const fresh = meetingDeck(idOf);
  const byId = new Map(old.map(x => [x.id, x]));
  return fresh.map(x => {
    const o = byId.get(x.id);
    if (!o) return x;
    if (x.id === "mt02") return { ...x, items: o.items };
    if (x.template === "team") return { ...x, items: o.items, items2: o.items2 ?? [] };
    return x;
  });
}
