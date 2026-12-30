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

// Zalo gửi mỗi ảnh trong loạt thành một tin riêng, đến gần như cùng lúc và không chắc đúng thứ tự.
// Vì vậy ảnh được cất tạm, đợi vài giây không còn ảnh mới rồi nộp chung một lần.
const DOI = +process.env.GOM_ANH_MS || 4000, CON_HAN = "luc>now()-interval '1 hour'";
const dangTai = new Map(), hen = new Map();
const nhoViec = (c, nguoi, viec) => c.query("UPDATE nguoi SET cho_anh=$2, cho_anh_luc=now() WHERE id=$1", [nguoi, viec]);
function henGom(id) {
  clearTimeout(hen.get(id));
  hen.set(id, setTimeout(() => {
    if (dangTai.get(id)) return henGom(id);
    hen.delete(id); gomAnh(id).then(guiTin).catch(e => console.error("Gom ảnh:", e.message));
  }, DOI));
}
async function nhanAnh(toi, m, chat, nhom, l) {
  const so = String(m.caption ?? m.text ?? "").trim().match(/^#?(\d{1,9})$/), id = l.loai === "xong" ? l.id : so ? +so[1] : null;
  if (nhom && !id && !(toi.cho_anh && Date.now() - toi.cho_anh_luc < 36e5)) return;
  const url = [...new Set([m.photo_url || m.photo, m.photo_urls, m.media_urls].flat().filter(x => typeof x === "string"))].slice(0, V.ANH_MOI_LAN);
  if (!url.length) { console.error("Ảnh Zalo: không có địa chỉ, các trường:", Object.keys(m).join(",")); url.push(""); }
  dangTai.set(toi.id, (dangTai.get(toi.id) || 0) + 1);
  try {
    for (const u of url) {
      let dl = null;
      try { dl = await taiAnh(u, V.ANH_TOI_DA); if (!V.laAnh(dl)) { console.error("Ảnh Zalo: định dạng lạ, đầu tệp", dl.toString("hex", 0, 12)); dl = null; } }
      catch (e) { if (u) console.error("Ảnh Zalo:", e.message); }
      await pool.query("INSERT INTO anh_cho(nguoi_id,chat,viec_id,du_lieu) VALUES($1,$2,$3,$4)", [toi.id, chat, id, dl]);
    }
  } finally { const n = dangTai.get(toi.id) - 1; n ? dangTai.set(toi.id, n) : dangTai.delete(toi.id); henGom(toi.id); }
}
async function gomAnh(nguoiId) {
  await tx(async c => {
    const toi = (await c.query("SELECT * FROM nguoi WHERE id=$1 AND hoat_dong FOR UPDATE", [nguoiId])).rows[0];
    const ds = (await c.query(`SELECT * FROM anh_cho WHERE nguoi_id=$1 AND ${CON_HAN} ORDER BY id`, [nguoiId])).rows, moi = ds.filter(a => !a.da_hoi);
    if (!toi || !moi.length) return;
    const chat = moi.at(-1).chat, noi = [], hong = moi.filter(a => !a.du_lieu), tot = ds.filter(a => a.du_lieu);
    await c.query("DELETE FROM anh_cho WHERE id=ANY($1)", [hong.map(a => a.id)]);
    if (tot.length) {
      // Chú thích "xong 12" trên một ảnh áp dụng cho cả loạt.
      let id = moi.find(a => a.viec_id)?.viec_id;
      if (!id && toi.cho_anh && Date.now() - toi.cho_anh_luc < 36e5) {
        const v = (await c.query("SELECT trang_thai, nop_luc FROM viec WHERE id=$1 AND nguoi_id=$2 AND NOT huy", [toi.cho_anh, toi.id])).rows[0];
        // Vừa nộp xong thì ảnh đến muộn vẫn thuộc lần nộp đó; quá 3 phút thì hỏi lại cho chắc.
        if (v && (v.trang_thai < 2 || (v.trang_thai === 2 && Date.now() - v.nop_luc < 18e4))) id = toi.cho_anh;
      }
      const nhom = new Map();
      for (const a of tot) { if (a.viec_id) id = a.viec_id; nhom.set(id, [...(nhom.get(id) || []), a]); }
      for (const [v, l] of nhom) {
        const ids = l.map(a => a.id);
        let r, loi = "";
        if (v) {
          await c.query("SAVEPOINT nop");
          try { r = await V.nopAnh(c, toi, v, l.map(a => a.du_lieu)); await nhoViec(c, toi.id, v); }
          catch (e) { if (!(e instanceof V.Loi)) throw e; await c.query("ROLLBACK TO SAVEPOINT nop"); loi = e.message + " "; }
        }
        if (r) { await c.query("DELETE FROM anh_cho WHERE id=ANY($1)", [ids]); noi.push(r.noi + (chat === toi.zalo_chat ? r.rieng ?? "" : "")); continue; }
        await c.query("UPDATE anh_cho SET da_hoi=TRUE, viec_id=NULL WHERE id=ANY($1)", [ids]);
        const mo = (await c.query("SELECT id, ten FROM viec WHERE nguoi_id=$1 AND trang_thai<2 AND NOT huy ORDER BY han LIMIT 8", [toi.id])).rows;
        noi.push(loi + (mo.length ? `Đã nhận ${l.length} ảnh. Ảnh này của việc nào? Nhắn, ví dụ: xong ${mo[0].id}\n${mo.map(x => `#${x.id} ${x.ten}`).join("\n")}` : `Đã nhận ${l.length} ảnh nhưng bạn không có việc nào đang mở.`));
      }
    }
    if (hong.length) noi.push(`${hong.length} ảnh không tải được, bạn gửi lại hoặc nộp trên app.`);
    await xepTin(c, chat, noi.join("\n"));
  });
}
// Máy chủ khởi động lại giữa chừng thì gom nốt ảnh còn dở.
export async function gomSot() {
  for (const r of (await pool.query("SELECT nguoi_id FROM anh_cho WHERE NOT da_hoi GROUP BY nguoi_id HAVING max(luc)<now()-interval '15 seconds'")).rows) if (!hen.has(r.nguoi_id) && !dangTai.get(r.nguoi_id)) await gomAnh(r.nguoi_id);
}

export async function nhanTin(body) {
  const u = body?.result ?? body, m = u?.message;
  if (!m?.from?.id || !m.chat?.id || m.from.is_bot) return;
  const laAnh = u.event_name === "message.image.received" || [m.photo_url, m.photo_urls, m.media_urls].some(x => x?.length);
  // Chỉ ghi tên trường, không ghi nội dung tin, để biết Zalo gửi dạng nào.
  if (u.event_name !== "message.text.received") console.log("Tin Zalo:", u.event_name, Object.keys(m).join(","));
  const chat = String(m.chat.id), zid = String(m.from.id), nhom = String(m.chat.chat_type || "").toUpperCase() === "GROUP";
  if (m.message_id) {
    const r = await pool.query("INSERT INTO tin_den(id) VALUES($1) ON CONFLICT DO NOTHING", [`${chat}:${m.message_id}`]);
    if (!r.rowCount) return; // Zalo gửi lại tin cũ
  }
  const traLoi = noi => tx(c => xepTin(c, chat, noi));
  const nguoi = (await pool.query("SELECT * FROM nguoi WHERE hoat_dong")).rows, toi = nguoi.find(n => n.zalo_id === zid);
  const l = docLenh(String(m.text ?? m.caption ?? ""), { tenBot: bot.ten, nguoi });
  if (toi && !nhom && toi.zalo_chat !== chat) await pool.query("UPDATE nguoi SET zalo_chat=$2 WHERE id=$1", [toi.id, chat]);

  if (!laAnh && u.event_name !== "message.text.received") {
    if (!nhom && toi && u.event_name === "message.unsupported.received") await traLoi("Bot chưa đọc được loại tin này. Nếu là ảnh, bạn gửi lại dưới dạng ảnh thường (không gửi dạng tệp), hoặc nộp nhiều ảnh cùng lúc trên app.");
    return;
  }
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

  if (laAnh) return nhanAnh(toi, m, chat, nhom, l);
  try {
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
      else if (l.loai === "xong") {
        await c.query("SELECT 1 FROM nguoi WHERE id=$1 FOR UPDATE", [toi.id]);
        const cho = (await c.query(`SELECT id, du_lieu FROM anh_cho WHERE nguoi_id=$1 AND viec_id IS NULL AND du_lieu IS NOT NULL AND ${CON_HAN} ORDER BY id`, [toi.id])).rows;
        r = cho.length ? await V.nopAnh(c, toi, l.id, cho.map(x => x.du_lieu)) : await V.nop(c, toi, l.id);
        await c.query("DELETE FROM anh_cho WHERE id=ANY($1)", [cho.map(x => x.id)]);
        await nhoViec(c, toi.id, l.id);
      }
      else if (l.loai === "duyet") r = await V.duyet(c, toi, l.id);
      else if (l.loai === "tra") r = await V.tra(c, toi, l.id, l.ly_do);
      else r = { noi: l.noi || GIUP };
      if (r.noi && (!c.daGui.has(chat) || (!nhom && l.loai === "xong"))) await xepTin(c, chat, r.noi + (nhom ? "" : r.rieng ?? ""));
    });
  } catch (e) {
    if (e instanceof V.ThieuAnh) {
      await pool.query("UPDATE nguoi SET cho_anh=$2, cho_anh_luc=now() WHERE id=$1", [toi.id, l.id]);
      if (dangTai.get(toi.id)) return; // ảnh đang tải về, gom xong sẽ trả lời
      return traLoi(`#${l.id} cần ảnh mới báo xong được. ${nhom ? "Nhắn riêng ảnh cho bot hoặc mở" : "Gửi một hoặc nhiều ảnh vào đây, hoặc mở"} app để nộp ảnh.${V.lienKet(l.id)}`);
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
    const ds = (await c.query("SELECT v.*, n.ten AS nguoi, v.trang_thai=2 AND EXISTS(SELECT 1 FROM anh a WHERE a.viec_id=v.id AND a.vong=v.vong AND a.du_lieu IS NOT NULL AND a.xoa_luc<$1::timestamptz+interval '25 hours') AS sap_xoa FROM viec v JOIN nguoi n ON n.id=v.nguoi_id WHERE trang_thai<3 AND NOT huy ORDER BY han", [nay])).rows, cuoi = new Date(homNay + "T23:59:59+07:00");
    const muc = (t, l) => l.length ? `\n${t} (${l.length}):\n` + l.slice(0, 10).map(v => `#${v.id} ${v.ten.slice(0, 60)}, ${v.nguoi}`).join("\n") + (l.length > 10 ? `\nvà ${l.length - 10} việc khác` : "") : "";
    const noi = muc("Trễ hạn", ds.filter(v => v.trang_thai < 2 && v.han <= nay)) + muc("Hạn hôm nay", ds.filter(v => v.trang_thai < 2 && v.han > nay && v.han <= cuoi)) + muc("Chờ duyệt, ảnh sắp tự xóa", ds.filter(v => v.sap_xoa)) + muc("Chờ duyệt", ds.filter(v => v.trang_thai === 2 && !v.sap_xoa));
    if (noi) await V.bao(c, "Việc sáng nay" + noi, await V.quanLy(c));
  });
}
