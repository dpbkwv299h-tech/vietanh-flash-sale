// Khuyến mãi cho nhóm khách: quản lý nhập một lần, bot gửi lúc 8, 12, 16 giờ trong thời gian áp dụng.
import crypto from "node:crypto";
import { coBot } from "./zalo.js";
import * as V from "./viec.js";
import { tinKM } from "./loi-nhan.js";
const { Loi, tx, pool } = V;
export const KHUNG = [8, 12, 16];
const TRE = 45 * 6e4; // app ngừng chạy đúng giờ thì gửi bù trong 45 phút, trễ hơn thì bỏ
const vn = d => new Date(+d + 7 * 36e5), ngayVN = d => vn(d).toISOString().slice(0, 10), stt = ngay => Math.floor(new Date(ngay + "T00:00:00Z") / 864e5);
const COT = "id, ten, noi_dung, san_pham, tu::text, den::text, bat, ma_anh";

// Chia chương trình trong ngày vào 3 khung. Ít hơn 3 thì xoay vòng cho đủ khung; mỗi ngày đổi thứ tự.
export function chia(ds, ngay) {
  const n = ds.length, o = KHUNG.map(() => []); if (!n) return o;
  const x = ds.map((_, i) => ds[(i + stt(ngay)) % n]);
  for (let i = 0; i < Math.max(n, KHUNG.length); i++) o[i % KHUNG.length].push(x[i % n]);
  return o;
}
const dangChay = async (c, ngay) => (await c.query(`SELECT ${COT} FROM khuyen_mai WHERE bat AND NOT xoa AND tu<=$1 AND den>=$1 ORDER BY id`, [ngay])).rows;
const nhomKM = async c => (await c.query("SELECT gia_tri FROM cau_hinh WHERE khoa='nhom_km'")).rows[0]?.gia_tri;
const lay = async (c, id) => { const k = (await c.query(`SELECT ${COT} FROM khuyen_mai WHERE id=$1 AND NOT xoa FOR UPDATE`, [/^\d{1,9}$/.test(id) ? +id : 0])).rows[0]; if (!k) throw new Loi("Không tìm thấy khuyến mãi này.", 404); return k; };
const diaChi = async c => (await c.query("SELECT gia_tri FROM cau_hinh WHERE khoa='dia_chi'")).rows[0]?.gia_tri ?? "";
const xep = async (c, chat, k, khung, ngay, dau) => c.query("INSERT INTO tin_di(chat,noi_dung,anh,het) VALUES($1,$2,$3,now()+interval '60 minutes')", [chat, tinKM(k, khung, ngay, dau, await diaChi(c)), k.ma_anh ? `/km/${k.ma_anh}.jpg` : null]);

function doc(b) {
  const ten = String(b.ten ?? "").normalize("NFC").trim(), nd = String(b.noi_dung ?? "").normalize("NFC").trim();
  if (!ten || ten.length > 120) throw new Loi("Tên khuyến mãi cần từ 1 đến 120 ký tự.");
  if (nd.length > 1200) throw new Loi("Nội dung tối đa 1200 ký tự.");
  const sp = String(b.san_pham ?? "").normalize("NFC").split("\n").map(x => x.trim()).filter(Boolean);
  if (sp.length > 20 || sp.some(x => x.length > 100)) throw new Loi("Tối đa 20 món, mỗi dòng không quá 100 ký tự.");
  for (const d of [b.tu, b.den]) { const x = new Date(d + "T00:00:00Z"); if (!/^\d{4}-\d\d-\d\d$/.test(d) || isNaN(x) || x.toISOString().slice(0, 10) !== d) throw new Loi("Ngày không hợp lệ."); }
  if (b.den < b.tu) throw new Loi("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
  if (b.den < ngayVN(Date.now())) throw new Loi("Khuyến mãi này đã hết hạn, xem lại ngày kết thúc giúp.");
  if (tinKM({ ten, noi_dung: nd, san_pham: sp.join("\n"), tu: b.tu, den: b.den }, 0, b.tu, true).length > 1600) throw new Loi("Bài dài quá, Zalo không nhận. Bớt vài món hoặc chia thành hai khuyến mãi nha.");
  return [ten, nd, sp.join("\n"), b.tu, b.den];
}
async function luuDiaChi(c, b) {
  if (b.dia_chi === undefined) return; const d = String(b.dia_chi ?? "").normalize("NFC").replace(/\s+/g, " ").trim(); if (d.length > 150) throw new Loi("Địa chỉ tối đa 150 ký tự.");
  await c.query("INSERT INTO cau_hinh VALUES('dia_chi',$1) ON CONFLICT(khoa) DO UPDATE SET gia_tri=$1", [d]);
}
// Bài mẫu theo những gì đang nhập, chưa lưu.
export function xemTruoc(b, nay = Date.now()) {
  const [ten, noi_dung, san_pham, tu, den] = doc(b), ngay = ngayVN(nay);
  return { noi: tinKM({ ten, noi_dung, san_pham, tu, den }, khungNay(nay), tu > ngay ? tu : ngay, true, String(b.dia_chi ?? "").trim().slice(0, 150)) };
}
export async function danhSach(c, nay = new Date()) {
  const ngay = ngayVN(nay), gio = vn(nay).getUTCHours();
  const mai = gio >= KHUNG.at(-1) ? ngayVN(+nay + 864e5) : ngay; // hết khung hôm nay thì cho xem lịch ngày mai
  const o = chia(await dangChay(c, mai), mai);
  return { dia_chi: await diaChi(c), nhom: !!await nhomKM(c), ngay: mai, hom_nay: mai === ngay, lich: KHUNG.map((g, i) => ({ gio: g, qua: mai === ngay && gio >= g, ten: o[i].map(k => k.ten) })),
    ds: (await c.query(`SELECT ${COT}, den<$1 AS het FROM khuyen_mai WHERE NOT xoa AND den>=$1::date-30 ORDER BY den<$1, tu, id`, [ngay])).rows };
}
export async function them(c, toi, b) { await luuDiaChi(c, b); return (await c.query("INSERT INTO khuyen_mai(ten,noi_dung,san_pham,tu,den,bat,tao_boi) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id", [...doc(b), b.bat !== false, toi.id])).rows[0]; }
export async function sua(c, id, b) {
  const k = await lay(c, id);
  if (Object.keys(b).every(x => x === "bat")) return void await c.query("UPDATE khuyen_mai SET bat=$2 WHERE id=$1", [k.id, !!b.bat]);
  await luuDiaChi(c, b); await c.query("UPDATE khuyen_mai SET ten=$2,noi_dung=$3,san_pham=$4,tu=$5,den=$6,bat=$7 WHERE id=$1", [k.id, ...doc({ ...k, ...b }), b.bat ?? k.bat]);
}
export async function xoa(c, id) { await c.query("UPDATE khuyen_mai SET xoa=TRUE, anh=NULL, ma_anh=NULL WHERE id=$1", [(await lay(c, id)).id]); }
export async function datAnh(c, id, dl) {
  const k = await lay(c, id); if (!V.laAnh(dl)) throw new Loi("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
  await c.query("UPDATE khuyen_mai SET anh=$2, loai=$3, ma_anh=$4 WHERE id=$1", [k.id, dl, V.loaiAnh(dl), crypto.randomUUID()]);
}
export async function boAnh(c, id) { await c.query("UPDATE khuyen_mai SET anh=NULL, ma_anh=NULL WHERE id=$1", [(await lay(c, id)).id]); }
const khungNay = nay => { const g = vn(nay).getUTCHours(); return g < 11 ? 0 : g < 15 ? 1 : 2; };
export async function gui(c, toi, id, vaoNhom) {
  if (!coBot()) throw new Loi("Chưa kết nối Zalo Bot.", 409);
  const k = await lay(c, id), chat = vaoNhom ? await nhomKM(c) : toi.zalo_chat;
  if (!chat) throw new Loi(vaoNhom ? "Chưa chọn nhóm khách." : "Nhắn riêng cho bot một câu trước đã, rồi thử lại nha.", 409);
  if (vaoNhom && k.den < ngayVN(Date.now())) throw new Loi("Khuyến mãi này đã hết hạn.", 409);
  await xep(c, chat, k, khungNay(Date.now()), ngayVN(Date.now()), true);
}
// Mỗi khung mỗi ngày chỉ xử lý một lần, kể cả khi chưa có gì để gửi: thêm khuyến mãi lúc 8 giờ 10 thì đợi khung sau.
export async function guiKhung(nay = new Date()) {
  const ngay = ngayVN(nay), i = KHUNG.findIndex(g => { const t = +nay - new Date(`${ngay}T${String(g).padStart(2, "0")}:00:00+07:00`); return t >= 0 && t < TRE; });
  if (i < 0) return 0;
  return tx(async c => {
    if (!(await c.query("INSERT INTO km_khung VALUES($1,$2) ON CONFLICT DO NOTHING", [ngay, KHUNG[i]])).rowCount) return 0;
    const chat = await nhomKM(c); if (!chat || !coBot()) return 0;
    const ds = chia(await dangChay(c, ngay), ngay)[i];
    for (const [j, k] of ds.entries()) await xep(c, chat, k, i, ngay, j === 0);
    return ds.length;
  });
}
export async function anhCongKhai(ma) { return /^[0-9a-f-]{36}$/.test(ma) ? (await pool.query("SELECT anh, loai FROM khuyen_mai WHERE ma_anh=$1 AND NOT xoa AND anh IS NOT NULL", [ma])).rows[0] : null; }
export const donKM = () => pool.query("UPDATE khuyen_mai SET anh=NULL, ma_anh=NULL WHERE anh IS NOT NULL AND den<now()::date-30");
