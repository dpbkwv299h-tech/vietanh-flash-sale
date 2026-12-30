// Nhận tin từ Zalo, gửi hàng chờ, nhắc hạn.
import * as V from "./viec.js";
import { goi, taiAnh, coBot } from "./zalo.js";
import { docLenh, GIUP, fmt } from "./lenh.js";
const { pool, tx, xepTin } = V;
export const bot = { ten: "", vaoNhom: null, loi: null, webhook: false };
const sai = new Map();

export async function ketNoi(biMat) {
  if (!coBot()) return;
  try {
    const me = await goi("getMe");
    bot.ten = process.env.ZALO_BOT_NAME || me.display_name || me.account_name || "";
    bot.vaoNhom = me.can_join_groups ?? null;
    if (V.appUrl()) { await goi("setWebhook", { url: V.appUrl() + "/zalo/webhook", secret_token: biMat }); bot.webhook = true; }
    bot.loi = null;
  } catch (e) { bot.loi = e.message; console.error("Zalo:", e.message); }
}

export async function nhanTin(body) {
  const u = body?.result ?? body, m = u?.message;
  if (!m?.from?.id || !m.chat?.id || m.from.is_bot) return;
  if (!["message.text.received", "message.image.received"].includes(u.event_name)) return;
  const chat = String(m.chat.id), zid = String(m.from.id), nhom = String(m.chat.chat_type || "").toUpperCase() === "GROUP";
  if (m.message_id) {
    const r = await pool.query("INSERT INTO tin_den(id) VALUES($1) ON CONFLICT DO NOTHING", [`${chat}:${m.message_id}`]);
    if (!r.rowCount) return; // Zalo gửi lại tin cũ
  }
  const traLoi = noi => tx(c => xepTin(c, chat, noi));
  const nguoi = (await pool.query("SELECT * FROM nguoi WHERE hoat_dong")).rows, toi = nguoi.find(n => n.zalo_id === zid);
  const l = docLenh(String(m.text ?? m.caption ?? ""), { tenBot: bot.ten, nguoi });
  if (toi && !nhom && toi.zalo_chat !== chat) await pool.query("UPDATE nguoi SET zalo_chat=$2 WHERE id=$1", [toi.id, chat]);

  if (l.loai === "ma") {
    const s = sai.get(zid) ?? { n: 0, het: Date.now() + 36e5 };
    if (s.het < Date.now()) { s.n = 0; s.het = Date.now() + 36e5; }
    if (s.n >= 10) return;
    const n = nguoi.find(x => x.ma_zalo === l.ma);
    if (!n) { s.n++; sai.set(zid, s); return traLoi("Mã không đúng hoặc đã dùng. Mở app, vào Nhóm và Zalo để lấy mã mới."); }
    await tx(async c => {
      await c.query("UPDATE nguoi SET zalo_id=NULL, zalo_chat=NULL WHERE zalo_id=$1", [zid]);
      await c.query("UPDATE nguoi SET zalo_id=$2, zalo_chat=$3, ma_zalo=NULL WHERE id=$1", [n.id, zid, nhom ? null : chat]);
      await xepTin(c, chat, `Đã ghép Zalo của bạn với ${n.ten}.\n${GIUP}`);
    });
    return;
  }
  if (!toi) return traLoi("Bạn chưa ghép Zalo. Mở app, vào Nhóm và Zalo để lấy mã, rồi nhắn cho bot: mã ABC123");

  let id = l.id;
  try {
    if (u.event_name === "message.image.received") {
      const moi = toi.cho_anh_luc && Date.now() - toi.cho_anh_luc < 36e5;
      if (l.loai !== "xong") { if (!toi.cho_anh || !moi) { if (nhom) return; return await traLoi("Ảnh này của việc nào? Gửi lại kèm chú thích, ví dụ: xong 12"); } id = toi.cho_anh; }
      const url = m.photo_url || m.photo; if (!url) { console.error("Ảnh Zalo: không có địa chỉ, các trường:", Object.keys(m).join(",")); return await traLoi("Không đọc được ảnh, bạn gửi lại giúp."); }
      let dl; try { dl = await taiAnh(url, V.ANH_TOI_DA); } catch (e) { console.error("Ảnh Zalo:", e.message); return await traLoi("Không tải được ảnh, bạn gửi lại hoặc nộp ảnh trên app."); }
      console.log("Ảnh Zalo: đã tải", dl.length, "byte, đầu tệp", dl.toString("hex", 0, 12));
      return await tx(async c => { await V.themAnh(c, toi, id, dl); const r = await V.nop(c, toi, id); if (!c.daGui.has(chat)) await xepTin(c, chat, r.noi); });
    }
    await tx(async c => {
      let r;
      if (l.loai === "nhom") {
        if (!nhom) throw new V.Loi("Lệnh này dùng trong nhóm chat.");
        if (toi.vai !== "quan_ly") throw new V.Loi("Chỉ quản lý được chọn nhóm.");
        await c.query("INSERT INTO cau_hinh VALUES('nhom',$1) ON CONFLICT(khoa) DO UPDATE SET gia_tri=$1", [chat]);
        r = { noi: "Từ giờ việc mới và nhắc hạn sẽ báo vào nhóm này." };
      } else if (l.loai === "viec") {
        const { rows } = await c.query("SELECT * FROM viec WHERE nguoi_id=$1 AND trang_thai<3 AND NOT huy ORDER BY han LIMIT 20", [toi.id]);
        r = { noi: rows.length ? `Việc của ${toi.ten}:\n` + rows.map(v => `#${v.id} ${v.ten}, ${v.trang_thai === 2 ? "chờ duyệt" : `${v.tien_do}%, ${v.han < new Date() ? "trễ hạn" : "hạn " + fmt(v.han)}`}`).join("\n") : `${toi.ten} không còn việc nào.` };
      } else if (l.loai === "giao") r = await V.giao(c, toi, l);
      else if (l.loai === "nhan") r = await V.nhan(c, toi, l.id);
      else if (l.loai === "tien_do") r = await V.tienDo(c, toi, l.id, l.p);
      else if (l.loai === "xong") r = await V.nop(c, toi, l.id);
      else if (l.loai === "duyet") r = await V.duyet(c, toi, l.id);
      else if (l.loai === "tra") r = await V.tra(c, toi, l.id, l.ly_do);
      else r = { noi: l.noi || GIUP };
      if (r.noi && !c.daGui.has(chat)) await xepTin(c, chat, r.noi);
    });
  } catch (e) {
    if (e instanceof V.ThieuAnh) {
      await pool.query("UPDATE nguoi SET cho_anh=$2, cho_anh_luc=now() WHERE id=$1", [toi.id, l.id]);
      return traLoi(`#${l.id} cần ảnh mới báo xong được. ${nhom ? "Nhắn riêng ảnh cho bot hoặc mở" : "Gửi ảnh vào đây hoặc mở"} app để nộp ảnh.${V.lienKet(l.id)}`);
    }
    if (e instanceof V.Loi) return traLoi(e.message);
    throw e;
  }
}

let dangGui = false;
export async function guiTin() {
  if (dangGui || !coBot()) return;
  dangGui = true;
  try {
    for (;;) {
      const t = (await pool.query(`UPDATE tin_di SET lan=lan+1, gui_sau=now()+interval '1 minute' WHERE id=(
        SELECT id FROM tin_di WHERE NOT xong AND gui_sau<=now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`)).rows[0];
      if (!t) return;
      if (Date.now() - t.luc > 12 * 36e5) { await pool.query("UPDATE tin_di SET xong=TRUE, loi=COALESCE(loi,'Quá 12 giờ') WHERE id=$1", [t.id]); continue; }
      try { await goi("sendMessage", { chat_id: t.chat, text: t.noi_dung }); await pool.query("UPDATE tin_di SET xong=TRUE, loi=NULL WHERE id=$1", [t.id]); }
      catch (e) {
        const thoi = !e.thuLai || t.lan >= 4;
        await tx(async c => {
          await c.query("UPDATE tin_di SET xong=$2, loi=$3, gui_sau=now()+$4*interval '1 minute' WHERE id=$1", [t.id, thoi, e.message, t.lan * 2]);
          if (thoi && t.du_phong.length) for (const r of (await c.query("SELECT DISTINCT zalo_chat FROM nguoi WHERE id=ANY($1) AND hoat_dong AND zalo_chat IS NOT NULL", [t.du_phong])).rows) await xepTin(c, r.zalo_chat, t.noi_dung);
        });
      }
    }
  } finally { dangGui = false; }
}

export async function nhacHan(nay = new Date()) {
  const vn = new Date(+nay + 7 * 36e5), gio = vn.getUTCHours(), homNay = vn.toISOString().slice(0, 10);
  if (gio < 6 || gio >= 21 || !coBot()) return;
  await tx(async c => {
    const dk = "FROM nguoi n WHERE n.id=v.nguoi_id AND v.trang_thai<2 AND NOT v.huy";
    for (const v of (await c.query(`UPDATE viec v SET nhac_truoc=TRUE ${dk} AND NOT nhac_truoc AND han>$1 AND han<=$1::timestamptz+interval '2 hours' AND tao_luc<$1::timestamptz-interval '30 minutes' RETURNING v.*, n.ten AS nguoi`, [nay])).rows)
      await V.bao(c, `Sắp đến hạn #${v.id}: ${v.ten}\nNgười làm: ${v.nguoi}, hạn ${fmt(v.han)}${V.lienKet(v.id)}`, [v.nguoi_id]);
    for (const v of (await c.query(`UPDATE viec v SET nhac_tre=TRUE ${dk} AND NOT nhac_tre AND han<=$1 RETURNING v.*, n.ten AS nguoi`, [nay])).rows)
      await V.bao(c, `Trễ hạn #${v.id}: ${v.ten}\nNgười làm: ${v.nguoi}, hạn ${fmt(v.han)}${V.lienKet(v.id)}`, [v.nguoi_id, ...await V.quanLy(c)]);
    if (gio < 8 || gio >= 12) return;
    const moi = await c.query("INSERT INTO cau_hinh VALUES('ban_tin',$1) ON CONFLICT(khoa) DO UPDATE SET gia_tri=$1 WHERE cau_hinh.gia_tri<>$1", [homNay]);
    if (!moi.rowCount) return;
    const ds = (await c.query("SELECT v.*, n.ten AS nguoi FROM viec v JOIN nguoi n ON n.id=v.nguoi_id WHERE trang_thai<3 AND NOT huy ORDER BY han", [])).rows, cuoi = new Date(homNay + "T23:59:59+07:00");
    const muc = (t, l) => l.length ? `\n${t} (${l.length}):\n` + l.slice(0, 10).map(v => `#${v.id} ${v.ten.slice(0, 60)}, ${v.nguoi}`).join("\n") + (l.length > 10 ? `\nvà ${l.length - 10} việc khác` : "") : "";
    const noi = muc("Trễ hạn", ds.filter(v => v.trang_thai < 2 && v.han <= nay)) + muc("Hạn hôm nay", ds.filter(v => v.trang_thai < 2 && v.han > nay && v.han <= cuoi)) + muc("Chờ duyệt", ds.filter(v => v.trang_thai === 2));
    if (noi) await V.bao(c, "Việc sáng nay" + noi, await V.quanLy(c));
  });
}
