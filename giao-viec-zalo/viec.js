// Mọi quy tắc giao, làm, nộp, duyệt. Web và Zalo cùng dùng các hàm này.
import pg from "pg";
import { coBot } from "./zalo.js";
import { fmt } from "./lenh.js";
import { layVan, timCu } from "./van.js";

export class Loi extends Error { constructor(m, ma = 400) { super(m); this.ma = ma; } }
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : false });
export const TRANG_THAI = ["mới giao", "đang làm", "chờ duyệt", "hoàn thành"];
export const ANH_TOI_DA = 8 * 1024 * 1024;
const APP = () => process.env.APP_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? "https://" + process.env.RAILWAY_PUBLIC_DOMAIN : "");
export const appUrl = APP;
export const lienKet = id => APP() ? `\n${APP()}/#viec-${id}` : "";

export async function tx(fn) {
  const c = await pool.connect();
  c.daGui = new Set(); // các khung chat đã có tin, để khỏi trả lời trùng
  try { await c.query("BEGIN"); const r = await fn(c); await c.query("COMMIT"); return r; }
  catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; }
  finally { c.release(); }
}

export const xepTin = async (c, chat, noi, duPhong = []) => {
  await c.query("INSERT INTO tin_di(chat,noi_dung,du_phong) VALUES($1,$2,$3)", [chat, noi.slice(0, 1900), duPhong]);
  c.daGui?.add(chat);
};
// Có nhóm thì báo vào nhóm, chưa có thì nhắn riêng từng người đã ghép Zalo.
export async function bao(c, noi, ids) {
  if (!coBot()) return 0;
  const nhom = (await c.query("SELECT gia_tri FROM cau_hinh WHERE khoa='nhom'")).rows[0]?.gia_tri;
  if (nhom) { await xepTin(c, nhom, noi, ids); return 1; }
  const { rows } = await c.query("SELECT DISTINCT zalo_chat FROM nguoi WHERE id=ANY($1) AND hoat_dong AND zalo_chat IS NOT NULL", [ids]);
  for (const r of rows) await xepTin(c, r.zalo_chat, noi);
  return rows.length;
}
export const quanLy = async c => (await c.query("SELECT id FROM nguoi WHERE vai='quan_ly' AND hoat_dong")).rows.map(r => r.id);

const ghi = (c, v, toi, noi) => c.query("INSERT INTO lich_su(viec_id,nguoi_id,noi_dung) VALUES($1,$2,$3)", [v, toi?.id ?? null, noi]);
const laQL = toi => { if (toi.vai !== "quan_ly") throw new Loi("Chỉ quản lý được làm việc này.", 403); };
async function lay(c, id) {
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new Loi("Không tìm thấy việc.", 404);
  const v = (await c.query("SELECT v.*, n.ten AS nguoi FROM viec v JOIN nguoi n ON n.id=v.nguoi_id WHERE v.id=$1 AND NOT v.huy FOR UPDATE OF v", [id])).rows[0];
  if (!v) throw new Loi(`Không có việc #${id}.`, 404);
  return v;
}
async function cuaToi(c, toi, id) {
  const v = await lay(c, id);
  if (v.nguoi_id !== toi.id) throw new Loi(`#${id} là việc của ${v.nguoi}.`, 403);
  if (v.trang_thai > 1) throw new Loi(`#${id} đang ở bước ${TRANG_THAI[v.trang_thai]}.`, 409);
  return v;
}
const tenViec = t => { t = String(t ?? "").trim(); if (!t || t.length > 200) throw new Loi("Tên việc cần từ 1 đến 200 ký tự."); return t; };
const ngay = d => { d = new Date(d); if (isNaN(d)) throw new Loi("Hạn không hợp lệ."); return d; };
const nguoiLam = async (c, id) => { const n = (await c.query("SELECT * FROM nguoi WHERE id=$1 AND hoat_dong", [Number.isInteger(+id) ? +id : 0])).rows[0]; if (!n) throw new Loi("Không tìm thấy người làm."); return n; };

export async function giao(c, toi, { ten, nguoi_id, han, buoc = [] }) {
  laQL(toi); ten = tenViec(ten); han = ngay(han);
  if (han <= new Date()) throw new Loi("Hạn phải ở sau thời điểm này.");
  if (!Array.isArray(buoc) || buoc.length > 20) throw new Loi("Tối đa 20 bước.");
  const b = buoc.map(x => ({ n: tenViec(x), d: false })), n = await nguoiLam(c, nguoi_id);
  const { id } = (await c.query("INSERT INTO viec(ten,nguoi_id,giao_boi,han,buoc) VALUES($1,$2,$3,$4,$5) RETURNING id", [ten, n.id, toi.id, han, JSON.stringify(b)])).rows[0];
  await ghi(c, id, toi, `Giao việc cho ${n.ten}`);
  const noi = `Việc mới #${id}: ${ten}\nNgười làm: ${n.ten}\nHạn: ${fmt(han)}\nXong nhớ gửi ảnh.${lienKet(id)}`;
  await bao(c, noi, [n.id]);
  return { id, noi };
}
export async function nhan(c, toi, id) {
  const v = await cuaToi(c, toi, id);
  if (v.trang_thai === 0) { await c.query("UPDATE viec SET trang_thai=1 WHERE id=$1", [id]); await ghi(c, id, toi, "Nhận việc"); }
  return { noi: `${v.nguoi} đã nhận #${id} ${v.ten}.` };
}
export async function tienDo(c, toi, id, p) {
  await cuaToi(c, toi, id);
  if (!Number.isInteger(p) || p < 0 || p > 100) throw new Loi("Tiến độ từ 0 đến 100.");
  await c.query("UPDATE viec SET tien_do=$2, trang_thai=1 WHERE id=$1", [id, p]);
  await ghi(c, id, toi, `Báo tiến độ ${p}%`);
  return { noi: `Đã ghi #${id} đạt ${p}%.` };
}
export async function danhDau(c, toi, id, k, d) {
  const v = await cuaToi(c, toi, id);
  if (!Number.isInteger(k) || !v.buoc[k]) throw new Loi("Không có bước này.");
  v.buoc[k].d = !!d;
  const p = Math.round(v.buoc.filter(b => b.d).length / v.buoc.length * 100);
  await c.query("UPDATE viec SET buoc=$2, tien_do=$3, trang_thai=1 WHERE id=$1", [id, JSON.stringify(v.buoc), p]);
  await ghi(c, id, toi, `${d ? "Xong" : "Bỏ đánh dấu"} bước: ${v.buoc[k].n}`);
  return {};
}
const loaiAnh = b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg"
  : b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "image/png"
  : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : null;
export const ANH_MOI_LAN = 30;
const demAnh = async (c, v) => +(await c.query("SELECT count(*) FROM anh WHERE viec_id=$1 AND vong=$2 AND du_lieu IS NOT NULL", [v.id, v.vong])).rows[0].count;
export const laAnh = dl => Buffer.isBuffer(dl) && !!loaiAnh(dl);
const luuAnh = async (c, v, toi, dl, chup) => {
  if (!laAnh(dl)) throw new Loi("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
  if (dl.length > ANH_TOI_DA) throw new Loi("Ảnh quá lớn.", 413);
  const d = await layVan(dl, chup), cu = await timCu(c, d, v.id, v.vong);
  return (await c.query("INSERT INTO anh(viec_id,vong,nguoi_id,loai,du_lieu,bam,van,dau,chup_luc,giong,trung) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id", [v.id, v.vong, toi.id, loaiAnh(dl), dl, d.bam, d.van, d.dau, d.chup, cu?.id, cu?.trung])).rows[0];
};
export const lyDoNghi = n => [n.cu_id && `${n.trung ? "trùng" : "rất giống"} ảnh ${n.cu_nguoi} gửi ở việc #${n.cu_viec} ${n.cu_ten} lúc ${fmt(n.cu_luc)}`, n.chup_luc && `chụp lúc ${fmt(n.chup_luc)}, trước khi giao việc`].filter(Boolean).join("; ");
// Báo riêng cho quản lý, không nêu tên trong nhóm vì cảnh báo có thể nhầm. Trả về lời nhắc cho người gửi.
async function canhBao(c, v, ids) {
  const ds = (await c.query("SELECT n.* FROM anh_nghi n JOIN anh a ON a.id=n.id WHERE n.viec_id=$1 AND n.vong=$2 AND ($3::uuid[] IS NULL OR n.id=ANY($3)) ORDER BY a.luc", [v.id, v.vong, ids ?? null])).rows;
  if (!ds.length) return "";
  await ghi(c, v.id, null, `Cảnh báo ${ds.length} ảnh có thể là ảnh cũ`);
  const liet = ds.slice(0, 5).map(n => "• 1 ảnh " + lyDoNghi(n)).join("\n") + (ds.length > 5 ? `\nvà ${ds.length - 5} ảnh khác` : "");
  if (coBot()) for (const r of (await c.query("SELECT DISTINCT zalo_chat FROM nguoi WHERE vai='quan_ly' AND hoat_dong AND zalo_chat IS NOT NULL")).rows) await xepTin(c, r.zalo_chat, `Cảnh báo ảnh cũ, việc #${v.id} ${v.ten} của ${v.nguoi}:\n${liet}\nBạn xem lại trước khi duyệt.${lienKet(v.id)}`);
  return `\nLưu ý: ${ds.length} ảnh có thể là ảnh cũ, quản lý sẽ thấy cảnh báo. Nếu gửi nhầm, bạn gửi thêm ảnh mới chụp.`;
}
export async function themAnh(c, toi, id, dl, chup) {
  const v = await cuaToi(c, toi, id);
  if (await demAnh(c, v) >= ANH_MOI_LAN) throw new Loi(`Tối đa ${ANH_MOI_LAN} ảnh mỗi lần nộp.`);
  const a = await luuAnh(c, v, toi, dl, chup), n = (await c.query("SELECT * FROM anh_nghi WHERE id=$1", [a.id])).rows[0];
  return n ? { ...a, nghi: lyDoNghi(n) } : a;
}
// Nộp cả loạt ảnh gửi qua Zalo. Việc đang chờ duyệt thì ảnh được bổ sung vào lần nộp đó.
export async function nopAnh(c, toi, id, ds) {
  const v = await lay(c, id), co = await demAnh(c, v), nhan = ds.slice(0, Math.max(0, ANH_MOI_LAN - co));
  if (v.nguoi_id !== toi.id) throw new Loi(`#${id} là việc của ${v.nguoi}.`, 403);
  if (v.trang_thai === 3) throw new Loi(`#${id} đã hoàn thành.`, 409);
  const ids = []; for (const dl of nhan) ids.push((await luuAnh(c, v, toi, dl)).id);
  const du = ds.length > nhan.length ? ` Tối đa ${ANH_MOI_LAN} ảnh nên bỏ ${ds.length - nhan.length} ảnh sau.` : "";
  if (v.trang_thai === 2) {
    if (nhan.length) await ghi(c, id, toi, `Gửi thêm ${nhan.length} ảnh`);
    const cb = ids.length ? await canhBao(c, v, ids) : "";
    return { noi: `Đã thêm ${nhan.length} ảnh vào #${id} ${v.ten}, tổng ${co + nhan.length} ảnh.${du}`, rieng: cb };
  }
  const r = await nop(c, toi, id); return { ...r, noi: r.noi + du };
}
export async function xoaAnh(c, toi, anhId) {
  const a = (await c.query("SELECT viec_id, vong FROM anh WHERE id=$1", [anhId])).rows[0];
  if (!a) throw new Loi("Không tìm thấy ảnh.", 404);
  const v = await cuaToi(c, toi, a.viec_id);
  if (a.vong !== v.vong) throw new Loi("Ảnh của lần nộp trước được giữ lại.", 409);
  await c.query("DELETE FROM anh WHERE id=$1", [anhId]);
  return {};
}
export class ThieuAnh extends Loi { constructor(id) { super(`Cần ít nhất một ảnh mới báo xong #${id} được.`, 422); } }
export async function nop(c, toi, id) {
  const v = await cuaToi(c, toi, id);
  const n = await demAnh(c, v);
  if (!n) throw new ThieuAnh(id);
  await c.query("UPDATE viec SET trang_thai=2, tien_do=100, nop_luc=now(), buoc=$2 WHERE id=$1", [id, JSON.stringify(v.buoc.map(b => ({ ...b, d: true })))]);
  await c.query("UPDATE anh SET xoa_luc=now()+interval '48 hours' WHERE viec_id=$1 AND vong=$2 AND du_lieu IS NOT NULL", [id, v.vong]);
  await c.query("UPDATE nguoi SET cho_anh=NULL WHERE id=$1 AND cho_anh=$2", [toi.id, id]);
  await ghi(c, id, toi, `Báo xong, gửi ${n} ảnh`);
  const noi = `${v.nguoi} báo xong #${id} ${v.ten}, có ${n} ảnh.\nQuản lý duyệt giúp.${lienKet(id)}`;
  await bao(c, noi, await quanLy(c));
  return { noi: `Đã nộp #${id} kèm ${n} ảnh, chờ quản lý duyệt.`, rieng: await canhBao(c, v) };
}
export async function duyet(c, toi, id) {
  laQL(toi); const v = await lay(c, id);
  if (v.trang_thai !== 2) throw new Loi(`#${id} chưa ở bước chờ duyệt.`, 409);
  await c.query("UPDATE viec SET trang_thai=3, xong_luc=now() WHERE id=$1", [id]);
  await ghi(c, id, toi, "Duyệt hoàn thành");
  const noi = `#${id} ${v.ten} đã được duyệt. Cảm ơn ${v.nguoi}.`;
  await bao(c, noi, [v.nguoi_id]);
  return { noi };
}
export async function tra(c, toi, id, lyDo = "") {
  laQL(toi); const v = await lay(c, id); lyDo = String(lyDo || "").trim().slice(0, 300);
  if (v.trang_thai !== 2) throw new Loi(`#${id} chưa ở bước chờ duyệt.`, 409);
  await c.query("UPDATE viec SET trang_thai=1, tien_do=$2, vong=vong+1, nop_luc=NULL, buoc=$3 WHERE id=$1", [id, v.buoc.length ? 0 : 75, JSON.stringify(v.buoc.map(b => ({ ...b, d: false })))]);
  await ghi(c, id, toi, "Trả lại" + (lyDo ? `: ${lyDo}` : ""));
  const noi = `#${id} ${v.ten} cần làm lại.${lyDo ? `\nLý do: ${lyDo}` : ""}\n${v.nguoi} làm xong gửi ảnh mới giúp.${lienKet(id)}`;
  await bao(c, noi, [v.nguoi_id]);
  return { noi };
}
export async function sua(c, toi, id, { ten, nguoi_id, han }) {
  laQL(toi); const v = await lay(c, id);
  if (v.trang_thai > 1) throw new Loi("Việc đã nộp thì không sửa được, hãy trả lại trước.", 409);
  ten = tenViec(ten); han = ngay(han); const n = await nguoiLam(c, nguoi_id), doi = n.id !== v.nguoi_id, dd = +han !== +v.han;
  if (ten === v.ten && !doi && !dd) return {};
  if (dd && han <= new Date()) throw new Loi("Hạn phải ở sau thời điểm này.");
  await c.query("UPDATE viec SET ten=$2, nguoi_id=$3, han=$4, nhac_truoc=nhac_truoc AND NOT $5, nhac_tre=nhac_tre AND NOT $5 WHERE id=$1", [id, ten, n.id, han, dd]);
  // Đổi người thì bắt đầu lại; ảnh cũ vẫn giữ nhưng không tính cho người mới.
  if (doi) await c.query("UPDATE viec SET trang_thai=0, tien_do=0, vong=vong+1, buoc=$2 WHERE id=$1", [id, JSON.stringify(v.buoc.map(b => ({ ...b, d: false })))]);
  await ghi(c, id, toi, doi ? `Sửa việc, chuyển từ ${v.nguoi} sang ${n.ten}` : "Sửa việc");
  const noi = `#${id} vừa được sửa: ${ten}\nNgười làm: ${n.ten}\nHạn: ${fmt(han)}${lienKet(id)}`;
  await bao(c, noi, [n.id, v.nguoi_id]);
  return { noi };
}
export async function huy(c, toi, id) {
  laQL(toi); const v = await lay(c, id);
  if (v.trang_thai === 3) throw new Loi("Việc đã hoàn thành thì không hủy được.", 409);
  await c.query("UPDATE viec SET huy=TRUE WHERE id=$1", [id]);
  await ghi(c, id, toi, "Hủy việc");
  await bao(c, `#${id} ${v.ten} đã được hủy. ${v.nguoi} không cần làm nữa.`, [v.nguoi_id]);
  return {};
}
export async function nhac(c, toi, id) {
  laQL(toi); const v = await lay(c, id);
  if (v.trang_thai > 1) throw new Loi("Việc này đã nộp rồi.", 409);
  if (!coBot()) throw new Loi("Chưa kết nối Zalo Bot.", 409);
  if (!await bao(c, `Nhắc việc #${id}: ${v.ten}\nNgười làm: ${v.nguoi}, hạn ${fmt(v.han)}${lienKet(id)}`, [v.nguoi_id])) throw new Loi(`${v.nguoi} chưa ghép Zalo và app chưa có nhóm.`, 409);
  await ghi(c, id, toi, "Nhắc việc qua Zalo");
  return {};
}
