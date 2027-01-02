// Khuyến mãi cho nhóm khách: quản lý nhập một lần, bot gửi lúc 8, 12, 16 giờ trong thời gian áp dụng.
import crypto from "node:crypto";
import { coBot } from "./zalo.js";
import * as V from "./viec.js";
import { tinKM, gio } from "./loi-nhan.js";
const { Loi, tx, pool } = V;
export const KHUNG = [8, 12, 16], CACH = 15; // nhiều bài cùng giờ thì cách nhau 15 giây
const TRE = 45 * 6e4; // app ngừng chạy đúng giờ thì gửi bù trong 45 phút, trễ hơn thì bỏ
const vn = d => new Date(+d + 7 * 36e5), ngayVN = d => vn(d).toISOString().slice(0, 10), stt = ngay => Math.floor(new Date(ngay + "T00:00:00Z") / 864e5);
const COT = `id, ten, noi_dung, san_pham, tu::text, den::text, bat, ma_anh, tao_boi, dang_luc, xem_luc, dang_xong, da_gui, dang_loi, to_char(dang_luc AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD"T"HH24:MI') AS dang`;

// Chia chương trình trong ngày vào 3 khung. Ít hơn 3 thì xoay vòng cho đủ khung; mỗi ngày đổi thứ tự.
export function chia(ds, ngay) {
  const n = ds.length, o = KHUNG.map(() => []); if (!n) return o;
  const x = ds.map((_, i) => ds[(i + stt(ngay)) % n]);
  for (let i = 0; i < Math.max(n, KHUNG.length); i++) o[i % KHUNG.length].push(x[i % n]);
  return o;
}
const dangChay = async (c, ngay) => (await c.query(`SELECT ${COT} FROM khuyen_mai WHERE bat AND NOT xoa AND dang_luc IS NULL AND tu<=$1 AND den>=$1 ORDER BY id`, [ngay])).rows;
// Các nhóm khách, mỗi dòng một nhóm, theo thứ tự thêm vào.
export const tachNhom = s => (s ?? "").split("\n").filter(Boolean);
const nhomKM = async c => tachNhom((await c.query("SELECT gia_tri FROM cau_hinh WHERE khoa='nhom_km'")).rows[0]?.gia_tri);
export async function doiNhomKM(c, chat, them) {
  await c.query("SELECT pg_advisory_xact_lock(771206)");
  const cu = (await nhomKM(c)).filter(x => x !== chat || them), ds = them && !cu.includes(chat) ? [...cu, chat] : cu;
  if (ds.length) await c.query("INSERT INTO cau_hinh VALUES('nhom_km',$1) ON CONFLICT(khoa) DO UPDATE SET gia_tri=$1", [ds.join("\n")]); else await c.query("DELETE FROM cau_hinh WHERE khoa='nhom_km'");
  return ds.length;
}
const lay = async (c, id) => { const k = (await c.query(`SELECT ${COT} FROM khuyen_mai WHERE id=$1 AND NOT xoa FOR UPDATE`, [/^\d{1,9}$/.test(id) ? +id : 0])).rows[0]; if (!k) throw new Loi("Không tìm thấy khuyến mãi này.", 404); return k; };
const diaChi = async c => (await c.query("SELECT gia_tri FROM cau_hinh WHERE khoa='dia_chi'")).rows[0]?.gia_tri ?? "";
// Bài đăng một lần gửi nguyên văn, không thêm câu chào hay địa chỉ.
const xep = async (c, chat, k, khung, ngay, dau, motLan = false, sau = 0) => c.query("INSERT INTO tin_di(chat,noi_dung,anh,het,km_id,gui_sau) VALUES($1,$2,$3,now()+$5*interval '1 minute',$4,now()+$6*interval '1 second')", [chat, k.dang_luc ? k.noi_dung : tinKM(k, khung, ngay, dau, await diaChi(c)), k.ma_anh ? `/km/${k.ma_anh}.jpg` : null, motLan ? k.id : null, motLan ? 30 : 60, sau]);

const lucVN = s => new Date(s + ":00+07:00");
function docMot(b, ten, nd) {
  const d = String(b.dang), t = lucVN(d);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(d) || isNaN(t) || vn(t).toISOString().slice(0, 16) !== d) throw new Loi("Ngày giờ đăng không hợp lệ.");
  if (t <= Date.now()) throw new Loi("Giờ đăng đã qua, chọn giờ khác giúp nha.");
  if (+d.slice(11, 13) < 6 || +d.slice(11, 13) >= 22) throw new Loi("Chọn giờ từ 6h đến trước 22h để khỏi làm phiền khách nha.");
  if (!nd) throw new Loi("Bài đăng một lần cần có nội dung.");
  return [ten, nd, "", d.slice(0, 10), d.slice(0, 10), t];
}
function doc(b) {
  const ten = String(b.ten ?? "").normalize("NFC").trim(), nd = String(b.noi_dung ?? "").normalize("NFC").trim();
  if (!ten || ten.length > 120) throw new Loi("Tên khuyến mãi cần từ 1 đến 120 ký tự.");
  if (nd.length > (b.dang ? 1800 : 1200)) throw new Loi(`Nội dung tối đa ${b.dang ? 1800 : 1200} ký tự.`);
  if (b.dang) return docMot(b, ten, nd);
  const sp = String(b.san_pham ?? "").normalize("NFC").split("\n").map(x => x.trim()).filter(Boolean);
  if (sp.length > 20 || sp.some(x => x.length > 100)) throw new Loi("Tối đa 20 món, mỗi dòng không quá 100 ký tự.");
  for (const d of [b.tu, b.den]) { const x = new Date(d + "T00:00:00Z"); if (!/^\d{4}-\d\d-\d\d$/.test(d) || isNaN(x) || x.toISOString().slice(0, 10) !== d) throw new Loi("Ngày không hợp lệ."); }
  if (b.den < b.tu) throw new Loi("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
  if (b.den < ngayVN(Date.now())) throw new Loi("Khuyến mãi này đã hết hạn, xem lại ngày kết thúc giúp.");
  if (tinKM({ ten, noi_dung: nd, san_pham: sp.join("\n"), tu: b.tu, den: b.den }, 0, b.tu, true).length > 1600) throw new Loi("Bài dài quá, Zalo không nhận. Bớt vài món hoặc chia thành hai khuyến mãi nha.");
  return [ten, nd, sp.join("\n"), b.tu, b.den, null];
}
async function luuDiaChi(c, b) {
  if (b.dia_chi === undefined) return; const d = String(b.dia_chi ?? "").normalize("NFC").replace(/\s+/g, " ").trim(); if (d.length > 150) throw new Loi("Địa chỉ tối đa 150 ký tự.");
  await c.query("INSERT INTO cau_hinh VALUES('dia_chi',$1) ON CONFLICT(khoa) DO UPDATE SET gia_tri=$1", [d]);
}
// Bài mẫu theo những gì đang nhập, chưa lưu.
export function xemTruoc(b, nay = Date.now()) {
  const [ten, noi_dung, san_pham, tu, den, dang] = doc(b), ngay = ngayVN(nay); if (dang) return { noi: noi_dung };
  return { noi: tinKM({ ten, noi_dung, san_pham, tu, den }, khungNay(nay), tu > ngay ? tu : ngay, true, String(b.dia_chi ?? "").trim().slice(0, 150)) };
}
export async function danhSach(c, nay = new Date()) {
  const ngay = ngayVN(nay), gio = vn(nay).getUTCHours();
  const mai = gio >= KHUNG.at(-1) ? ngayVN(+nay + 864e5) : ngay; // hết khung hôm nay thì cho xem lịch ngày mai
  const o = chia(await dangChay(c, mai), mai), so = (await nhomKM(c)).length;
  return { dia_chi: await diaChi(c), nhom: !!so, so_nhom: so, ngay: mai, hom_nay: mai === ngay, lich: KHUNG.map((g, i) => ({ gio: g, qua: mai === ngay && gio >= g, ten: o[i].map(k => k.ten) })),
    ds: (await c.query(`SELECT ${COT}, den<$1 AS het FROM khuyen_mai WHERE NOT xoa AND den>=$1::date-30 ORDER BY den<$1, dang_xong IS NOT NULL, tu, dang_luc, id`, [ngay])).rows };
}
export async function them(c, toi, b) { await luuDiaChi(c, b); return (await c.query("INSERT INTO khuyen_mai(ten,noi_dung,san_pham,tu,den,dang_luc,bat,tao_boi) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id", [...doc(b), b.bat !== false, toi.id])).rows[0]; }
export async function sua(c, id, b) {
  const k = await lay(c, id);
  if (b.bat && !k.bat && k.dang_luc && !k.dang_xong && k.dang_luc <= Date.now() && !b.dang) throw new Loi("Giờ đăng đã qua. Bấm Sửa để chọn giờ khác nha.", 409);
  if (Object.keys(b).every(x => x === "bat")) return void await c.query("UPDATE khuyen_mai SET bat=$2 WHERE id=$1", [k.id, !!b.bat]);
  const m = doc({ ...k, ...b }), giu = m[0] === k.ten && m[1] === k.noi_dung && +m[5] === +k.dang_luc; // đổi bài hay giờ thì gửi lại bản xem trước
  await c.query("DELETE FROM tin_di WHERE km_id=$1 AND lan=0", [k.id]); await quenLuot(c, k.id); await luuDiaChi(c, b); await c.query("UPDATE khuyen_mai SET ten=$2,noi_dung=$3,san_pham=$4,tu=$5,den=$6,dang_luc=$7,bat=$8,xem_luc=CASE WHEN $9 THEN xem_luc END,dang_xong=NULL,da_gui=NULL,dang_loi=NULL WHERE id=$1", [k.id, ...m, b.bat ?? k.bat, giu]);
}
export async function xoa(c, id) { await c.query("UPDATE khuyen_mai SET xoa=TRUE, anh=NULL, ma_anh=NULL WHERE id=$1", [(await lay(c, id)).id]); }
// Cổng cho trợ lý: chỉ thêm bài hẹn giờ có ảnh, xem trạng thái và tạm dừng. Gọi lại cùng tên cùng giờ thì không tạo bài thứ hai.
export async function troLyThem(c, b) {
  const dl = Buffer.from(String(b.anh ?? ""), "base64"); if (!b.dang) throw new Loi("Thiếu ngày giờ đăng."); if (dl.length > V.ANH_TOI_DA) throw new Loi("Ảnh quá lớn.");
  await c.query("SELECT pg_advisory_xact_lock(771205)");
  const m = doc({ ten: b.ten, noi_dung: b.noi_dung, dang: b.dang }), co = (await c.query("SELECT id FROM khuyen_mai WHERE ten=$1 AND dang_luc=$2 AND NOT xoa", [m[0], m[5]])).rows[0]; if (co) return { id: co.id, da_co: true };
  const ql = (await c.query("SELECT id FROM nguoi WHERE vai='quan_ly' AND hoat_dong ORDER BY zalo_chat IS NULL, id LIMIT 1")).rows[0]; if (!ql) throw new Loi("Chưa có quản lý.", 409);
  const r = await them(c, ql, { ten: b.ten, noi_dung: b.noi_dung, dang: b.dang }); await datAnh(c, r.id, dl); return r;
}
export async function troLyXem(c) {
  const so = (await nhomKM(c)).length, len = Object.fromEntries((await c.query("SELECT km_id, count(*) FILTER (WHERE xong AND loi IS NULL)::int AS len, count(*)::int AS tong FROM tin_di WHERE km_id IS NOT NULL GROUP BY km_id")).rows.map(r => [r.km_id, `${r.len}/${r.tong}`]));
  return { nhom: !!so, so_nhom: so, bot: coBot(), quan_ly_nhan_xem_truoc: +(await c.query("SELECT count(*) FROM nguoi WHERE vai='quan_ly' AND hoat_dong AND zalo_chat IS NOT NULL")).rows[0].count,
    moi_ngay_dang_bat: (await dangChay(c, ngayVN(Date.now()))).length, bai: (await c.query(`SELECT ${COT} FROM khuyen_mai WHERE NOT xoa AND dang_luc>now()-interval '7 days' ORDER BY dang_luc, id`)).rows.map(k => ({ id: k.id, ten: k.ten, dang: k.dang, bat: k.bat, co_anh: !!k.ma_anh, xem_truoc: !!k.xem_luc, da_gui: k.da_gui, len_nhom: len[k.id] ?? null, loi: k.dang_loi })) };
}
export async function troLyDung(c, id) { const k = await lay(c, id); if (!k.dang_luc || k.dang_xong) throw new Loi("Bài này không còn chờ đăng.", 409); await c.query("UPDATE khuyen_mai SET bat=FALSE WHERE id=$1", [k.id]); }
export async function datAnh(c, id, dl) {
  const k = await lay(c, id); if (!V.laAnh(dl)) throw new Loi("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
  await c.query("UPDATE khuyen_mai SET anh=$2, loai=$3, ma_anh=$4, xem_luc=NULL WHERE id=$1", [k.id, dl, V.loaiAnh(dl), crypto.randomUUID()]);
}
export async function boAnh(c, id) { await c.query("UPDATE khuyen_mai SET anh=NULL, ma_anh=NULL, xem_luc=NULL WHERE id=$1", [(await lay(c, id)).id]); }
// Kết quả từng nhóm của một lượt đăng nằm ở tin_di.km_id; sang lượt mới thì gỡ các dòng đã xong.
const quenLuot = (c, id, chiLoi = false) => c.query("UPDATE tin_di SET km_id=NULL WHERE km_id=$1 AND xong AND (loi IS NOT NULL OR NOT $2)", [id, chiLoi]);
const khungNay = nay => { const g = vn(nay).getUTCHours(); return g < 11 ? 0 : g < 15 ? 1 : 2; };
export async function gui(c, toi, id, vaoNhom) {
  if (!coBot()) throw new Loi("Chưa kết nối Zalo Bot.", 409);
  const k = await lay(c, id); let ds = vaoNhom ? await nhomKM(c) : toi.zalo_chat ? [toi.zalo_chat] : [];
  if (!ds.length) throw new Loi(vaoNhom ? "Chưa chọn nhóm khách." : "Nhắn riêng cho bot một câu trước đã, rồi thử lại nha.", 409);
  if (vaoNhom && k.den < ngayVN(Date.now())) throw new Loi("Khuyến mãi này đã hết hạn.", 409);
  // Đăng tay bài một lần thì coi như đã đăng, đến giờ bot không đăng thêm.
  const mot = vaoNhom && !!k.dang_luc;
  if (mot && k.dang_xong && !k.da_gui && !k.dang_loi) throw new Loi("Bài này đang gửi rồi, đợi chút nha.", 409);
  if (mot && k.dang_loi) { // có nhóm lỗi thì chỉ gửi lại nhóm chưa lên
    const co = (await c.query("SELECT chat FROM tin_di WHERE km_id=$1 AND xong AND loi IS NULL", [k.id])).rows.map(r => r.chat); ds = ds.filter(x => !co.includes(x));
    if (!ds.length) throw new Loi("Các nhóm đang chọn đều đã nhận bài này rồi.", 409);
  }
  if (mot) await quenLuot(c, k.id, !!k.dang_loi);
  if (mot) await c.query("UPDATE khuyen_mai SET dang_xong=now(), da_gui=NULL, dang_loi=NULL WHERE id=$1", [k.id]);
  for (const chat of ds) await xep(c, chat, k, khungNay(Date.now()), ngayVN(Date.now()), true, mot);
}
// Nhắn người tạo bài; người đó chưa ghép Zalo thì nhắn các quản lý.
async function chatQL(c, k) {
  const ds = (await c.query("SELECT DISTINCT zalo_chat, id=$1 AS tao FROM nguoi WHERE vai='quan_ly' AND hoat_dong AND zalo_chat IS NOT NULL", [k.tao_boi])).rows, tao = ds.filter(r => r.tao);
  return (tao.length ? tao : ds).map(r => r.zalo_chat);
}
const baoQL = async (c, k, noi) => { for (const chat of await chatQL(c, k)) await V.xepTin(c, chat, noi); };
async function hong(c, k, loi, khongRo) {
  await c.query("UPDATE khuyen_mai SET dang_xong=COALESCE(dang_xong,now()), dang_loi=$2 WHERE id=$1", [k.id, (khongRo ? "Không chắc đã lên: " : "Chưa đăng: ") + loi]);
  await baoQL(c, k, khongRo ? `Bài "${k.ten}" không chắc đã lên nhóm khách chưa (${loi}). Mở nhóm xem giúp, chưa có thì vào app bấm Gửi nhóm ngay nha.` : `Bài "${k.ten}" chưa đăng được vào nhóm khách: ${loi}. Vào app xem lại giúp nha.`);
}
// Bot báo lại kết quả gửi của bài đăng một lần. Đợi đủ các nhóm rồi mới kết luận và báo quản lý một lần.
const MO = "Không rõ đã lên: ";
export async function ketQua(c, t, loi, khongRo) {
  await c.query("UPDATE tin_di SET xong=TRUE, loi=$2 WHERE id=$1", [t.id, loi ? (khongRo ? MO : "") + loi : null]);
  const k = (await c.query(`SELECT ${COT} FROM khuyen_mai WHERE id=$1 FOR UPDATE`, [t.km_id])).rows[0]; if (!k) return;
  const ds = (await c.query("SELECT chat, xong, loi FROM tin_di WHERE km_id=$1 ORDER BY id", [k.id])).rows; if (ds.some(x => !x.xong)) return;
  const hu = ds.filter(x => x.loi), mo = hu.filter(x => x.loi.startsWith(MO)), ly = (mo[0] ?? hu[0])?.loi.replace(MO, "");
  if (hu.length && ds.length === 1) await hong(c, k, ly, !!mo.length);
  else if (hu.length) {
    const nhom = await nhomKM(c), ten = hu.map(x => nhom.indexOf(x.chat) + 1).filter(Boolean).join(", "), so = `${ds.length - hu.length}/${ds.length} nhóm`;
    await c.query("UPDATE khuyen_mai SET dang_xong=COALESCE(dang_xong,now()), dang_loi=$2 WHERE id=$1", [k.id, `Chắc chắn lên ${so}: ${ly}`]);
    await baoQL(c, k, `Bài "${k.ten}" chắc chắn lên được ${so}${ten ? `. Nhóm bị lỗi là nhóm thêm thứ ${ten}` : ""} (${ly}). Mở các nhóm xem giúp, nhóm nào chưa có thì vào app bấm Gửi nhóm ngay, mình chỉ gửi lại nhóm bị lỗi.`);
  } else await c.query("UPDATE khuyen_mai SET da_gui=now(), dang_loi=NULL WHERE id=$1", [k.id]);
}
// Bài đăng một lần: 8 giờ sáng (bài đăng sớm thì trước 30 phút) gửi bản xem trước cho quản lý, đúng giờ thì đăng, trễ quá 30 phút thì bỏ.
export async function guiDung(nay = new Date()) {
  if (!coBot()) return 0;
  return tx(async c => {
    const ds = (await c.query(`SELECT ${COT} FROM khuyen_mai WHERE bat AND NOT xoa AND dang_xong IS NULL AND dang_luc<$1::timestamptz+interval '1 day' ORDER BY dang_luc, id FOR UPDATE SKIP LOCKED`, [nay])).rows, nhom = await nhomKM(c), noi = nhom.length > 1 ? `${nhom.length} nhóm khách` : "nhóm khách"; let n = 0, bai = 0;
    for (const k of ds) {
      const con = k.dang_luc - nay, xemTu = Math.min(+lucVN(ngayVN(k.dang_luc) + "T08:00"), k.dang_luc - 30 * 6e4);
      if (con > 0) {
        if (k.xem_luc || +nay < xemTu) continue;
        const ql = await chatQL(c, k); if (!ql.length) continue;
        for (const q of ql) await xep(c, q, k);
        await baoQL(c, k, nhom.length ? `Xem trước đó nha. ${gio(k.dang_luc, nay)} mình đăng bài "${k.ten}" vào ${noi}. Kiểm tra giá với hàng còn không giúp. Muốn dừng thì vào app, mục Khuyến mãi, bấm Tạm dừng.` : `Bài "${k.ten}" hẹn ${gio(k.dang_luc, nay)} mà chưa chọn nhóm khách nên chưa đăng được. Vào nhóm khách nhắn: @Tên bot dùng nhóm này gửi khuyến mãi.`);
        await c.query("UPDATE khuyen_mai SET xem_luc=$2 WHERE id=$1", [k.id, nay]); n++;
      } else if (con < -30 * 6e4) { await hong(c, k, "đã quá giờ hẹn hơn 30 phút"); n++; }
      else if (!nhom.length) { await hong(c, k, "chưa chọn nhóm khách"); n++; }
      else { await c.query("UPDATE khuyen_mai SET dang_xong=$2 WHERE id=$1", [k.id, nay]); await quenLuot(c, k.id); for (const chat of nhom) await xep(c, chat, k, 0, "", false, true, bai * CACH); bai++; n++; }
    }
    return Math.max(n, bai);
  });
}
// Mỗi khung mỗi ngày chỉ xử lý một lần, kể cả khi chưa có gì để gửi: thêm khuyến mãi lúc 8 giờ 10 thì đợi khung sau.
export async function guiKhung(nay = new Date()) {
  const ngay = ngayVN(nay), i = KHUNG.findIndex(g => { const t = +nay - new Date(`${ngay}T${String(g).padStart(2, "0")}:00:00+07:00`); return t >= 0 && t < TRE; });
  if (i < 0) return 0;
  return tx(async c => {
    if (!(await c.query("INSERT INTO km_khung VALUES($1,$2) ON CONFLICT DO NOTHING", [ngay, KHUNG[i]])).rowCount) return 0;
    const nhom = await nhomKM(c); if (!nhom.length || !coBot()) return 0;
    const ds = chia(await dangChay(c, ngay), ngay)[i];
    for (const chat of nhom) for (const [j, k] of ds.entries()) await xep(c, chat, k, i, ngay, j === 0);
    return ds.length;
  });
}
export async function anhCongKhai(ma) { return /^[0-9a-f-]{36}$/.test(ma) ? (await pool.query("SELECT anh, loai FROM khuyen_mai WHERE ma_anh=$1 AND NOT xoa AND anh IS NOT NULL", [ma])).rows[0] : null; }
export const donKM = () => pool.query("UPDATE khuyen_mai SET anh=NULL, ma_anh=NULL WHERE anh IS NOT NULL AND den<now()::date-30");
