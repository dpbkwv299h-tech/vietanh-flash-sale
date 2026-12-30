// Tổng hợp và tải ảnh báo cáo. Chỉ quản lý dùng.
import zlib from "node:zlib";
import { once } from "node:events";
import { pool, Loi, lyDoNghi } from "./viec.js";
import { layVan } from "./van.js";
import { boDau } from "./lenh.js";
export const ZIP_TOI_DA = 300, MOI_TRANG = 60;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Chỉ tính ảnh đã nộp; ảnh nhân viên đang chọn dở thì chưa hiện.
function loc(q) {
  const dk = ["NOT v.huy", "a.du_lieu IS NOT NULL", "(v.trang_thai>=2 OR a.vong<v.vong)"], ts = [], them = (s, x) => { ts.push(x); dk.push(s.replaceAll("?", "$" + ts.length)); };
  if (q.ids) {
    const ids = String(q.ids).split(","); if (ids.length > ZIP_TOI_DA || !ids.every(i => ID.test(i))) throw new Loi("Danh sách ảnh không hợp lệ.");
    them("a.id=ANY(?::uuid[])", ids);
  }
  for (const [k, s] of [["tu", "a.luc>=(?::date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'"], ["den", "a.luc<(?::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'"]]) if (q[k]) {
    const d = new Date(q[k] + "T00:00:00Z"); if (!/^\d{4}-\d\d-\d\d$/.test(q[k]) || isNaN(d) || d.toISOString().slice(0, 10) !== q[k]) throw new Loi("Ngày không hợp lệ.");
    them(s, q[k]);
  }
  if (q.nguoi) { if (!/^\d{1,9}$/.test(q.nguoi)) throw new Loi("Người không hợp lệ."); them("a.nguoi_id=?", +q.nguoi); }
  if (q.viec) { const t = String(q.viec).trim().slice(0, 100), so = t.match(/^#?(\d{1,9})$/); so ? them("v.id=?", +so[1]) : them("strpos(lower(v.ten), lower(?))>0", t.normalize("NFC")); }
  if (q.nghi) dk.push("a.id IN (SELECT id FROM anh_nghi)");
  return { tu: `FROM anh a JOIN viec v ON v.id=a.viec_id JOIN nguoi n ON n.id=a.nguoi_id WHERE ${dk.join(" AND ")}`, ts };
}
const COT = "a.id, a.viec_id, v.ten AS viec, n.ten AS nguoi, a.nguoi_id, a.luc, a.vong, a.loai, v.trang_thai, a.vong<v.vong AS lan_cu, a.xoa_luc";

export async function danhSach(q) {
  const { tu, ts } = loc(q), bo = /^\d{1,7}$/.test(q.bo || "") ? +q.bo : 0;
  const [d, r] = await Promise.all([pool.query(`SELECT count(*)::int AS tong, count(DISTINCT v.id)::int AS so_viec ${tu}`, ts), pool.query(`SELECT ${COT} ${tu} ORDER BY a.luc DESC, a.id LIMIT ${MOI_TRANG} OFFSET ${bo}`, ts)]);
  const ng = new Map((await pool.query("SELECT * FROM anh_nghi WHERE id=ANY($1)", [r.rows.map(a => a.id)])).rows.map(n => [n.id, { ly_do: lyDoNghi(n), cu: n.cu_con ? n.cu_id : null }]));
  for (const a of r.rows) a.nghi = ng.get(a.id);
  return { ...d.rows[0], anh: r.rows, zip_toi_da: ZIP_TOI_DA };
}
const gon = (s, n) => boDau(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, n) || "khong-ten";
export function tenTep(a) {
  const d = new Date(+new Date(a.luc) + 7 * 36e5).toISOString();
  return `${d.slice(0, 10)}_${d.slice(11, 16).replace(":", "h")}_viec-${a.viec_id}_${gon(a.viec, 50)}_${gon(a.nguoi, 30)}_${a.id.slice(0, 6)}.${{ "image/png": "png", "image/webp": "webp" }[a.loai] || "jpg"}`;
}
export async function taiMotAnh(id, res) {
  const a = ID.test(id) && (await pool.query(`SELECT ${COT}, a.du_lieu FROM anh a JOIN viec v ON v.id=a.viec_id JOIN nguoi n ON n.id=a.nguoi_id WHERE a.id=$1 AND a.du_lieu IS NOT NULL`, [id])).rows[0];
  if (!a) throw new Loi("Không tìm thấy ảnh.", 404);
  res.set({ "Content-Type": a.loai, "Content-Disposition": `attachment; filename="${tenTep(a)}"`, "Cache-Control": "private, no-store" }).send(a.du_lieu);
}

// Xóa ảnh quá 48 giờ, trừ ảnh của việc đang chờ duyệt. PostgreSQL dùng lại chỗ trống cho ảnh mới nên dung lượng không tăng mãi.
export const xoaCu = async () => { const r = await pool.query("UPDATE anh a SET du_lieu=NULL FROM viec v WHERE v.id=a.viec_id AND a.du_lieu IS NOT NULL AND a.xoa_luc<=now() AND NOT (v.trang_thai=2 AND a.vong=v.vong AND NOT v.huy)"); if (r.rowCount) console.log(`Đã tự xóa ${r.rowCount} ảnh quá 48 giờ`); return r.rowCount; };
// Ảnh có từ trước khi thêm tính năng quét: lấy dấu vân để sau này so được.
export async function vanConThieu() {
  for (;;) {
    const a = (await pool.query("SELECT id, du_lieu FROM anh WHERE bam IS NULL AND du_lieu IS NOT NULL LIMIT 1")).rows[0]; if (!a) return;
    const d = await layVan(a.du_lieu); await pool.query("UPDATE anh SET bam=$2, van=$3, dau=$4 WHERE id=$1", [a.id, d.bam, d.van, d.dau]);
  }
}

// Ghi ZIP không nén (ảnh đã nén sẵn), đọc từng ảnh một để không tốn bộ nhớ.
export async function taiZip(q, res) {
  const { tu, ts } = loc(q), ds = (await pool.query(`SELECT ${COT} ${tu} ORDER BY a.luc, a.id LIMIT ${ZIP_TOI_DA + 1}`, ts)).rows;
  if (!ds.length) throw new Loi("Không có ảnh nào để tải.", 404);
  if (ds.length > ZIP_TOI_DA) throw new Loi(`Mỗi lần tải tối đa ${ZIP_TOI_DA} ảnh. Hãy chọn khoảng ngày ngắn hơn.`, 413);
  const nay = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  res.set({ "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="anh-bao-cao_${nay}.zip"`, "Cache-Control": "private, no-store" });
  let vt = 0, so = 0; const muc = [];
  const ghi = async b => { if (res.destroyed) throw new Error("Người dùng dừng tải"); vt += b.length; if (!res.write(b)) await Promise.race([once(res, "drain"), once(res, "close")]); };
  try {
    for (const a of ds) {
      const dl = (await pool.query("SELECT du_lieu FROM anh WHERE id=$1", [a.id])).rows[0]?.du_lieu; if (!dl) continue;
      const ten = Buffer.from(tenTep(a)), d = new Date(+a.luc + 7 * 36e5), c = Buffer.alloc(26);
      c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800, 2);
      c.writeUInt16LE(d.getUTCHours() << 11 | d.getUTCMinutes() << 5 | d.getUTCSeconds() >> 1, 6); c.writeUInt16LE(d.getUTCFullYear() - 1980 << 9 | d.getUTCMonth() + 1 << 5 | d.getUTCDate(), 8);
      c.writeUInt32LE(zlib.crc32(dl), 10); c.writeUInt32LE(dl.length, 14); c.writeUInt32LE(dl.length, 18); c.writeUInt16LE(ten.length, 22);
      const cuoi = Buffer.alloc(14); cuoi.writeUInt32LE(vt, 10);
      muc.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), c, cuoi.subarray(0, 14), ten])); so++;
      await ghi(Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), c, ten])); await ghi(dl);
    }
    const dau = vt, m = Buffer.concat(muc); await ghi(m);
    const k = Buffer.alloc(22); k.writeUInt32LE(0x06054b50, 0); k.writeUInt16LE(so, 8); k.writeUInt16LE(so, 10); k.writeUInt32LE(m.length, 12); k.writeUInt32LE(dau, 16);
    res.end(k);
  } catch (e) { console.error("Tải ZIP:", e.message); res.destroy(); }
}
