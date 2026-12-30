// Dấu vân của ảnh: nhận ra ảnh cũ gửi lại, kể cả khi đã bị thu nhỏ hoặc nén lại.
// Dấu vân được giữ sau khi ảnh bị xóa. Nó chỉ là đường nét ở lưới 30x30, không dựng lại được ảnh.
import crypto from "node:crypto";
import sharp from "sharp";
import { gioChup } from "./public/exif.js";
sharp.cache(false); sharp.concurrency(1);
const N = 32;
// Đo trên ảnh thật: ảnh cũ nén hoặc thu nhỏ đạt từ 0,77; chụp lại cùng chỗ, lệch khung 4%, dưới 0,55.
export const NGUONG = 0.75;
export async function layVan(dl, chup) {
  const r = { bam: crypto.createHash("sha256").update(dl).digest("hex"), van: null, dau: null, chup: null };
  const g = /^\d{4}(:\d\d){2} \d\d(:\d\d){2}$/.test(chup || "") ? chup : gioChup(dl);
  if (g) { const d = new Date(g.slice(0, 10).replaceAll(":", "-") + "T" + g.slice(11) + "+07:00"); if (d > new Date("2010-01-01") && d < Date.now() + 864e5) r.chup = d; }
  try {
    const a = await sharp(dl, { limitInputPixels: 6e7 }).rotate().flatten({ background: "#fff" }).greyscale().resize(N, N, { fit: "fill" }).raw().toBuffer(), h = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; h.push(4 * a[i] - a[i - 1] - a[i + 1] - a[i - N] - a[i + N]); }
    const rms = Math.sqrt(h.reduce((s, x) => s + x * x, 0) / h.length);
    if (rms >= 3) { r.van = Buffer.from(Int8Array.from(h, x => Math.max(-127, Math.min(127, Math.round(x / rms * 32)))).buffer); r.dau = h.map(x => x > 0 ? 1 : 0).join(""); } // ảnh gần như một màu thì không so được
  } catch { /* không giải mã được: chỉ so trùng tuyệt đối */ }
  return r;
}
export function giong(b1, b2) {
  const a = new Int8Array(b1.buffer, b1.byteOffset, b1.length), b = new Int8Array(b2.buffer, b2.byteOffset, b2.length);
  let s = 0, p = 0, q = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; p += a[i] * a[i]; q += b[i] * b[i]; }
  return s / Math.sqrt(p * q || 1);
}
// Tìm ảnh đã gửi trước đó ở việc khác hoặc lần nộp khác, của bất kỳ ai.
export async function timCu(c, v, viecId, vong) {
  const t = (await c.query("SELECT id FROM anh WHERE bam=$1 AND NOT (viec_id=$2 AND vong=$3) ORDER BY luc LIMIT 1", [v.bam, viecId, vong])).rows[0];
  if (t) return { id: t.id, trung: true };
  if (!v.van) return null;
  const ds = (await c.query("SELECT id, van FROM anh WHERE van IS NOT NULL AND NOT (viec_id=$2 AND vong=$3) ORDER BY bit_count(dau # $1::bit(900)), luc LIMIT 50", [v.dau, viecId, vong])).rows;
  let m = null; for (const a of ds) { const k = giong(a.van, v.van); if (k >= NGUONG && k > (m?.k ?? 0)) m = { id: a.id, trung: false, k }; }
  return m;
}
