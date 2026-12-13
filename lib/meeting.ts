// ประชุมฝ่าย (/meeting): the department meeting deck shown before the party, in the same animated
// "wrap up" style as Wrapped. Cover (chair: พี่เก๋) → the chair's notices → each team's progress and next
// year's plan → closing. The organizers fill it in Admin → ประชุมฝ่าย and can download it as PowerPoint.
// Stored in meta/meeting with the same shape as meta/wrapped.
import { blankSlide, NO_SOUNDS, type Slide, type Sounds, type Template } from "./wrapped";

export const MEETING_TEAMS: { name: string; full: string; people: string[] }[] = [
  { name: "DX", full: "ทีม DX", people: ["ทวน", "พฤกษ์", "อลัน"] },
  { name: "Carbon Credit", full: "ทีม Carbon Credit", people: ["ไต้ฝุ่น", "ฟิว", "อุ่น"] },
  { name: "Advocacy", full: "ทีม Advocacy", people: ["แตง", "ตัง", "แนน", "เมษ์"] },
  { name: "LO/KM", full: "ทีม LO/KM", people: ["เติ้ล", "วัลย์", "ปั้น", "พัตเตอร์"] },
];
export const CHAIR = "เก๋";

// A meeting is not a party: no background music unless the organizers turn it on.
export const MEETING_SOUNDS: Sounds = { ...NO_SOUNDS, music: false };

export function meetingDeck(idOf: (nickname: string) => string | undefined): Slide[] {
  const ids = (names: string[]) => names.map(idOf).filter((x): x is string => !!x);
  const s = (id: string, template: Template, theme: number, f: Partial<Slide>): Slide => ({ ...blankSlide(template, id, theme), ...f });
  return [
    s("mt01", "cover", 4, { kicker: "ประชุมฝ่าย บขย. · 14 ธันวาคม 2569", title: "Wrap up 2026\nก้าวต่อไป 2027", statLabel: "ประธานการประชุม", caption: "Singkaln Isan Izakaya อารีย์ · 17.00 น.", memberIds: ids([CHAIR]) }),
    s("mt02", "notice", 3, { kicker: "วาระที่ 1", title: "ประธานแจ้งเพื่อทราบ", memberIds: ids([CHAIR]), caption: "" }),
    ...MEETING_TEAMS.map((t, k) => s("mt" + String(k + 3).padStart(2, "0"), "team", [2, 5, 1, 7][k], {
      kicker: `วาระที่ 2.${k + 1} · Progress และแผนปีหน้า`, title: t.full, memberIds: ids(t.people), items: [], items2: [],
    })),
    s("mt07", "outro", 6, { kicker: "ขอบคุณทุกทีม", title: "2027 ไปต่อด้วยกัน!", caption: "จบการประชุม · ต่อด้วยปาร์ตี้ ปีใหม่ พ. แพะ แบ๊ะๆ" }),
  ];
}
