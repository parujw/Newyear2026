import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "QR สำหรับพิมพ์ · ปีใหม่ พ. แพะ แบ๊ะๆ 2027", robots: { index: false } };
export const dynamic = "force-dynamic";

// Printable A4 posters with a QR code: /qr/vote (goat vote, for the team on the day),
// /qr/game (role cards + goat rules), /qr/chudthai (Chud Thai rules), /qr/poll (Chud Thai poll for other departments).
const POSTERS = {
  vote: { path: "/vote", kicker: "ภารกิจวันงาน · เฉพาะทีม บขย.", title: "โหวตจับแพะ", lines: ["สแกน แล้วเลือกชื่อของคุณ", "เลือกผู้ต้องสงสัยที่คิดว่าเป็น “แพะ”", "โหวตได้คนละ 1 ครั้ง แก้ได้จนกว่าจะเฉลย"] },
  game: { path: "/game", kicker: "Mission 1 · เฉพาะทีม บขย.", title: "เกมจับแพะ · บทบาทคุณคืออะไร?", lines: ["สแกน แล้วเลือกชื่อของคุณ", "แตะการ์ดดูบทบาทลับของคุณ (อย่าให้ใครเห็น!)", "อ่านกติกาจับแพะ แล้วเนียนให้สุด"] },
  chudthai: { path: "/chudthai", kicker: "Mission 2 · เฉพาะทีม บขย.", title: "กติกา Chud Thai", lines: ["สแกนดูกติกาและคะแนนพิเศษ", "ถ่ายรูปทีมในชุดไทย ทีมละ 1 รูป", "ดูรูปและคะแนนทุกทีมได้ที่หน้านี้"] },
  poll: { path: "/pollchudthai", kicker: "เชิญทุกหน่วยงานร่วมโหวต", title: "โหวตชุดไทย ทีมไหนปังสุด", lines: ["คุณได้รับสิทธิ์เป็นกรรมการ! สแกนแล้วใส่ชื่อเล่นและหน่วยงาน", "แตะรูปทีมที่ชอบที่สุด 1 ทีม", "กรรมการ 1 ท่าน โหวตได้ 1 ครั้ง"] },
} as const;

export default async function QrPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const p = POSTERS[kind as keyof typeof POSTERS];
  if (!p) notFound();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "newyearptt2026.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const url = `${proto}://${host}${p.path}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#2b1240", light: "#ffffff" } });
  return (
    <main className="qrp">
      <div className="qrp__bar"><PrintButton /><span>พิมพ์บนกระดาษ A4 · ลิงก์อื่น: {Object.keys(POSTERS).filter(k => k !== kind).map(k => <a key={k} href={"/qr/" + k}>/qr/{k}</a>)}</span></div>
      <article className="qrp__sheet">
        <p className="qrp__kicker">ปีใหม่ พ. แพะ แบ๊ะๆ 2027 · {p.kicker}</p>
        <h1>{p.title}</h1>
        <div className="qrp__code" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="qrp__url">{url.replace(/^https?:\/\//, "")}</p>
        <ol>{p.lines.map(l => <li key={l}>{l}</li>)}</ol>
      </article>
    </main>
  );
}
