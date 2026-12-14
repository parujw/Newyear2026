import QRCode from "qrcode";

// QR code (SVG) for one of the app's own pages, e.g. on the big screen while voting is open.
const PATHS = ["/", "/vote", "/game", "/pollchudthai", "/chudthai", "/pollview"];

export async function GET(req: Request) {
  const u = new URL(req.url);
  const path = u.searchParams.get("p") ?? "";
  if (!PATHS.includes(path)) return new Response("not found", { status: 404 });
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  const svg = await QRCode.toString(`${proto}://${host}${path}`, { type: "svg", margin: 1, color: { dark: "#2b1240", light: "#ffffff" } });
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" } });
}
