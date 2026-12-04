// The four goat teams members are drawn into on the activities page (balanced: each draw goes to
// one of the smallest teams). Shared by server and client.
export const TEAMS = [
  { n: 1, name: "แพะเป็นพระ ชนะเป็นมาร", color: "#ffcf3f" },
  { n: 2, name: "แพะกับแกะต่างกันอย่างไร", color: "#ff5fa8" },
  { n: 3, name: "แพะว่าเธอและเขาถ่านไฟเก่ายังร้อนรอวันรื้อฟื้น", color: "#5fd3ff" },
  { n: 4, name: "แพะรุงแพะรัง", color: "#8be07a" },
] as const;
export type TeamNo = 1 | 2 | 3 | 4;
export const isTeam = (v: unknown): v is TeamNo => v === 1 || v === 2 || v === 3 || v === 4;
export const teamName = (n: number | null | undefined) => TEAMS.find(t => t.n === n)?.name ?? null;
