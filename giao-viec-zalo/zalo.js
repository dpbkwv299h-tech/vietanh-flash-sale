// Gọi Zalo Bot API. Mã bot nằm trong đường dẫn nên không bao giờ ghi URL ra log.
const GOC = process.env.ZALO_API || "https://bot-api.zaloplatforms.com";
export const coBot = () => !!process.env.ZALO_BOT_TOKEN;

export async function goi(ten, body = {}, cho = 15000) {
  let r, j;
  try {
    r = await fetch(`${GOC}/bot${process.env.ZALO_BOT_TOKEN}/${ten}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(cho) });
    j = await r.json().catch(() => null);
  } catch { throw Object.assign(new Error("Không kết nối được Zalo"), { thuLai: true }); }
  if (r.ok && j?.ok) return j.result;
  const ma = j?.error_code ?? r.status;
  throw Object.assign(new Error(`Zalo báo lỗi ${ma}: ${String(j?.description || "không rõ").slice(0, 200)}`), { ma, thuLai: ma === 429 || ma === 408 || ma >= 500 });
}

// Thử https trước. Chỉ dùng http với máy chủ ảnh của Zalo.
export function diaChiAnh(url) {
  const u = new URL(url), zalo = /(^|\.)(zdn\.vn|zadn\.vn|zalo\.me|zaloapp\.com|zapps\.me|zaloplatforms\.com|dlfl\.vn|dlmd\.me)$/.test(u.hostname);
  if (process.env.ZALO_API) return [u.href];
  if (u.protocol === "https:") return [u.href];
  if (u.protocol !== "http:") return [];
  const s = new URL(u); s.protocol = "https:";
  return zalo ? [s.href, u.href] : [s.href];
}
async function taiMot(url, toiDa) {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "image/jpeg,image/png,image/webp,*/*;q=0.5" }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("mã " + r.status);
  const phan = []; let n = 0;
  for await (const c of r.body) { n += c.length; if (n > toiDa) throw new Error("ảnh quá lớn"); phan.push(c); }
  if (!n) throw new Error("ảnh rỗng");
  return Buffer.concat(phan);
}
// Ảnh vừa gửi có khi chưa sẵn sàng trên máy chủ Zalo nên thử lại. Lỗi chỉ ghi tên máy chủ, không ghi đường dẫn ảnh.
export async function taiAnh(url, toiDa) {
  const ds = diaChiAnh(url), loi = [];
  for (const nghi of [0, 1500, 4000]) {
    await new Promise(r => setTimeout(r, nghi));
    for (const d of ds) try { return await taiMot(d, toiDa); } catch (e) { loi.push(`${new URL(d).protocol} ${e.cause?.code || e.message}`); }
  }
  throw new Error(`${new URL(url).host}: ${loi.join("; ") || "địa chỉ không hợp lệ"}`);
}
