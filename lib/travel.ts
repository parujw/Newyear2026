// How each member gets to the event (asked after the schedule).
export const TRAVEL = {
  own: "เอารถไปเอง",
  van_ptt: "ไปรถตู้ · ขึ้นรถที่ ปตท.",
  van_arun: "ไปรถตู้ · เจอกันที่วัดอรุณเลย",
} as const;
export type Travel = keyof typeof TRAVEL;
export const isTravel = (v: unknown): v is Travel => typeof v === "string" && Object.hasOwn(TRAVEL, v);
