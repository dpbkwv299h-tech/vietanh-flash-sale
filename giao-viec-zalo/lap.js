// Việc lặp lại: lịch do quản lý đặt, app tự giao đúng giờ Việt Nam. Mỗi lịch giao tối đa một việc mỗi ngày.
import { coBot } from "./zalo.js";
import * as V from "./viec.js";
import { fmt } from "./lenh.js";
const { Loi, tx } = V, NGAY = 864e5;
const luc = (ngay, gio) => new Date(`${ngay}T${gio}:00+07:00`);
const ngayVN = d => new Date(+d + 7 * 36e5).toISOString().slice(0, 10);
const cong = (ngay, n) => new Date(+new Date(ngay + "T00:00:00Z") + n * NGAY).toISOString().slice(0, 10);

export function dungNgay(l, ngay) {
  const d = new Date(ngay + "T00:00:00Z");
  if (l.thu?.length) return l.thu.includes(d.getUTCDay() || 7); // 1 thứ hai … 7 chủ nhật
  const cuoi = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return d.getUTCDate() === Math.min(l.ngay_thang, cuoi); // tháng thiếu ngày 31 thì lấy ngày cuối tháng
}
export function lanToi(l, nay = new Date()) {
  for (let i = 0, n = ngayVN(nay); i < 63; i++, n = cong(n, 1)) if (dungNgay(l, n) && luc(n, l.gio_giao) > nay && n !== l.ngay_cuoi) return luc(n, l.gio_giao);
  return null;
}

async function doc(c, b) {
  const ten = String(b.ten ?? "").trim(); if (!ten || ten.length > 200) throw new Loi("Tên việc cần từ 1 đến 200 ký tự.");
  const n = (await c.query("SELECT id FROM nguoi WHERE id=$1 AND hoat_dong", [Number.isInteger(b.nguoi_id) ? b.nguoi_id : 0])).rows[0]; if (!n) throw new Loi("Không tìm thấy người làm.");
  const thu = Array.isArray(b.thu) ? [...new Set(b.thu)].sort() : [], nt = b.ngay_thang ?? null;
  if (nt === null ? !thu.length || !thu.every(t => Number.isInteger(t) && t >= 1 && t <= 7) : thu.length || !Number.isInteger(nt) || nt < 1 || nt > 31) throw new Loi("Chọn ít nhất một ngày lặp lại.");
  for (const g of [b.gio_giao, b.gio_han]) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(g)) throw new Loi("Giờ không hợp lệ.");
  if (!Number.isInteger(b.han_sau) || b.han_sau < 0 || b.han_sau > 30) throw new Loi("Số ngày làm không hợp lệ.");
  if (!b.han_sau && b.gio_han <= b.gio_giao) throw new Loi("Giờ hạn phải sau giờ giao, hoặc chọn hạn sang ngày sau.");
  const buoc = b.buoc ?? []; if (!Array.isArray(buoc) || buoc.length > 20 || !buoc.every(x => typeof x === "string" && x.trim() && x.length <= 200)) throw new Loi("Tối đa 20 bước, mỗi bước không quá 200 ký tự.");
  return [ten, n.id, JSON.stringify(buoc.map(x => x.trim())), thu, nt, b.gio_giao, b.gio_han, b.han_sau];
}
const lay = async (c, id) => { const l = (await c.query("SELECT * FROM viec_lap WHERE id=$1 AND NOT xoa FOR UPDATE", [/^\d{1,9}$/.test(id) ? +id : 0])).rows[0]; if (!l) throw new Loi("Không tìm thấy lịch này.", 404); return l; };

export async function danhSach(c) {
  const { rows } = await c.query("SELECT l.*, (SELECT max(lap_ngay)::text FROM viec v WHERE v.lap_id=l.id) AS ngay_cuoi FROM viec_lap l WHERE NOT xoa ORDER BY bat DESC, gio_giao, id");
  return rows.map(l => ({ ...l, lan_toi: l.bat ? lanToi(l) : null }));
}
export async function them(c, toi, b) {
  return (await c.query("INSERT INTO viec_lap(ten,nguoi_id,buoc,thu,ngay_thang,gio_giao,gio_han,han_sau,giao_boi) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id", [...await doc(c, b), toi.id])).rows[0];
}
export async function sua(c, id, b) {
  const l = await lay(c, id), m = await doc(c, { ...l, ...b }), bat = b.bat ?? l.bat;
  // Đổi lịch hoặc bật lại thì chỉ tính từ lúc này, không giao bù buổi đã qua.
  const moi = (bat && !l.bat) || JSON.stringify([m[3], m[4], m[5]]) !== JSON.stringify([l.thu, l.ngay_thang, l.gio_giao]);
  await c.query("UPDATE viec_lap SET ten=$2,nguoi_id=$3,buoc=$4,thu=$5,ngay_thang=$6,gio_giao=$7,gio_han=$8,han_sau=$9,bat=$10,tu_luc=CASE WHEN $11 THEN now() ELSE tu_luc END WHERE id=$1", [l.id, ...m, !!bat, moi]);
}
export async function xoa(c, id) { const l = await lay(c, id); await c.query("UPDATE viec_lap SET xoa=TRUE, bat=FALSE WHERE id=$1", [l.id]); }

export async function giaoLap(nay = new Date()) {
  const ngay = ngayVN(nay);
  return tx(async c => {
    const ds = [];
    for (const l of (await c.query("SELECT l.*, n.ten AS nguoi FROM viec_lap l JOIN nguoi n ON n.id=l.nguoi_id WHERE l.bat AND NOT l.xoa AND n.hoat_dong ORDER BY l.gio_giao, l.id")).rows) {
      const g = luc(ngay, l.gio_giao), han = luc(cong(ngay, l.han_sau), l.gio_han);
      if (!dungNgay(l, ngay) || g > nay || g < l.tu_luc || han <= nay) continue;
      const v = (await c.query("INSERT INTO viec(ten,nguoi_id,giao_boi,han,buoc,lap_id,lap_ngay) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (lap_id,lap_ngay) DO NOTHING RETURNING id", [l.ten, l.nguoi_id, l.giao_boi, han, JSON.stringify(l.buoc.map(n => ({ n, d: false }))), l.id, ngay])).rows[0];
      if (!v) continue;
      await c.query("INSERT INTO lich_su(viec_id,noi_dung) VALUES($1,$2)", [v.id, `Giao việc lặp lại cho ${l.nguoi}`]);
      ds.push({ id: v.id, ten: l.ten, nguoi: l.nguoi, nguoi_id: l.nguoi_id, han });
    }
    if (!ds.length || !coBot()) return ds.length;
    // Nhiều việc cùng giờ thì gộp một tin, đỡ tốn hạn mức tin và đỡ trôi nhóm.
    const nhom = (await c.query("SELECT 1 FROM cau_hinh WHERE khoa='nhom'")).rowCount, lo = nhom ? [ds] : Object.values(Object.groupBy(ds, d => d.nguoi_id));
    for (const l of lo) for (let i = 0; i < l.length; i += 8) {
      const p = l.slice(i, i + 8), d = p[0];
      await V.bao(c, p.length === 1 ? `Việc mới #${d.id}: ${d.ten}\nNgười làm: ${d.nguoi}\nHạn: ${fmt(d.han)}\nXong nhớ gửi ảnh.${V.lienKet(d.id)}`
        : `Có ${p.length} việc mới:\n${p.map(x => `#${x.id} ${x.ten.slice(0, 90)}\n   ${x.nguoi}, hạn ${fmt(x.han)}`).join("\n")}\nXong nhớ gửi ảnh.${V.appUrl() ? "\n" + V.appUrl() : ""}`, [...new Set(p.map(x => x.nguoi_id))]);
    }
    return ds.length;
  });
}
