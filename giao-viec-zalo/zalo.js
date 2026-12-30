// Gọi Zalo Bot API. Mã bot nằm trong đường dẫn nên không bao giờ ghi URL ra log.
const GOC = process.env.ZALO_API || "https://bot-api.zaloplatforms.com";
export const coBot = () => !!process.env.ZALO_BOT_TOKEN;

export async function goi(ten, body = {}) {
  let r, j;
  try {
    r = await fetch(`${GOC}/bot${process.env.ZALO_BOT_TOKEN}/${ten}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    j = await r.json().catch(() => null);
  } catch { throw Object.assign(new Error("Không kết nối được Zalo"), { thuLai: true }); }
  if (r.ok && j?.ok) return j.result;
  const ma = j?.error_code ?? r.status;
  throw Object.assign(new Error(`Zalo báo lỗi ${ma}: ${String(j?.description || "không rõ").slice(0, 200)}`), { thuLai: ma === 429 || ma === 408 || ma >= 500 });
}

export async function taiAnh(url, toiDa) {
  if (new URL(url).protocol !== "https:" && !process.env.ZALO_API) throw new Error("Địa chỉ ảnh không hợp lệ");
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("Không tải được ảnh");
  const phan = []; let n = 0;
  for await (const c of r.body) { n += c.length; if (n > toiDa) throw new Error("Ảnh quá lớn"); phan.push(c); }
  return Buffer.concat(phan);
}
