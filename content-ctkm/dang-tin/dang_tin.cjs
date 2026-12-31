// Bot Zalo đăng tin CTKM vào nhóm khách theo lịch. Chạy trên Railway: node dang_tin.cjs
// Biến môi trường:
//   ZALO_BOT_TOKEN  mã bot, chỉ nhập trong Railway
//   NHOM_THU        id nhóm thử: nhận bản xem trước và lệnh dừng
//   NHOM_KHACH      id nhóm khách; để trống thì tin đến giờ chỉ đăng vào nhóm thử
//   DU_LIEU         thư mục có lich.json, tin.json và ảnh (mặc định ./du-lieu)
//   TRANG_THAI      thư mục lưu tin nào đã đăng, phải là ổ đĩa giữ được khi khởi động lại (mặc định /data)
// lich.json: [{ "ma": "2027-01-02-tin1", "ngay": "2027-01-02", "gio": "18:30", "xem_truoc": "08:00", "tin": 1 }]
// tin.json:  [{ "so": 1, "ten": "Giỏ quà Tết", "anh": "tin-1.jpg", "chu": "..." }]
const fs = require("fs"), path = require("path");

const PHUT = 60_000, TRE_TOI_DA = 30 * PHUT; // quá giờ hơn 30 phút thì bỏ, không đăng bù lúc khuya
const luc = (ngay, gio) => Date.parse(`${ngay}T${gio}:00+07:00`);
const ngayVN = t => new Date(t + 7 * 3600_000).toISOString().slice(0, 10);
const dep = ngay => ngay.split("-").reverse().slice(0, 2).join("/");

function zalo(token, goc = "https://bot-api.zaloplatforms.com") {
  const goi = async (lenh, body, cho = 60_000) => {
    let r, j;
    try {
      r = await fetch(`${goc}/bot${token}/${lenh}`, { method: "POST", signal: AbortSignal.timeout(cho), ...(body instanceof FormData ? { body } : { headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }) });
      j = await r.json();
    } catch (e) { throw Object.assign(new Error(`${lenh}: không rõ kết quả (${e.name})`), { khongRo: true }); } // không in url vì có mã bot
    if (!r.ok || j.ok === false) { const ma = j.error_code ?? j.errorCode ?? r.status; throw Object.assign(new Error(`${lenh}: lỗi ${ma} ${j.description ?? ""}`), { ma, khongRo: ma === 408 || ma >= 500 }); }
    return j.result;
  };
  return {
    nhan: (chat_id, text) => goi("sendMessage", { chat_id, text }),
    anh: (chat_id, tep, caption) => {
      const f = new FormData(); f.set("chat_id", chat_id); f.set("caption", caption);
      f.set("photo", new Blob([fs.readFileSync(tep)], { type: "image/jpeg" }), path.basename(tep));
      return goi("sendPhoto", f);
    },
    nghe: async () => {
      try { const r = await goi("getUpdates", { timeout: 25 }, 40_000); return (Array.isArray(r) ? r : [r]).filter(u => u?.message); }
      catch (e) { if (e.ma === 408 || (e.khongRo && !e.ma)) return []; throw e; }
    },
  };
}

function kiemTra(lich, tin, duLieu) {
  const loi = [], ma = new Set();
  for (const t of tin) {
    if (!t.chu || t.chu.length > 2000) loi.push(`tin ${t.so}: nội dung trống hoặc quá 2000 ký tự`);
    if (/\(điền|\[?cần xác nhận|bản nháp/i.test(t.chu)) loi.push(`tin ${t.so}: còn chỗ chưa xác nhận`);
    const a = path.join(duLieu, t.anh ?? "");
    if (!t.anh || !fs.existsSync(a)) loi.push(`tin ${t.so}: thiếu ảnh`);
    else if (fs.statSync(a).size > 10 * 1024 * 1024) loi.push(`tin ${t.so}: ảnh quá 10MB`);
  }
  for (const l of lich) {
    if (ma.has(l.ma)) loi.push(`lịch trùng mã ${l.ma}`); ma.add(l.ma);
    if (!(luc(l.ngay, l.xem_truoc) < luc(l.ngay, l.gio))) loi.push(`${l.ma}: ngày giờ sai`);
    if (!tin.some(t => t.so === l.tin)) loi.push(`${l.ma}: không có tin ${l.tin}`);
  }
  return loi;
}

// Trạng thái mỗi mã lịch: xem ("dang"|"roi"|"loi"), dang ("dang"|"roi"|"loi"|"huy"|"tre")
function tao({ api, lich, tin, duLieu, tepTT, nhomThu, nhomKhach, gio = Date.now, log = console.log }) {
  const tt = fs.existsSync(tepTT) ? JSON.parse(fs.readFileSync(tepTT, "utf8")) : { lich: {}, tamDung: false };
  const luu = () => { fs.writeFileSync(tepTT + ".tmp", JSON.stringify(tt)); fs.renameSync(tepTT + ".tmp", tepTT); };
  luu(); // ổ đĩa không ghi được thì báo lỗi ngay, không chạy
  const tinSo = n => tin.find(t => t.so === n);
  const bao = async s => { log(s); if (nhomThu) await api.nhan(nhomThu, s).catch(e => log("không báo được nhóm thử: " + e.message)); };
  const gui = (nhom, t) => api.anh(nhom, path.join(duLieu, t.anh), t.chu);

  async function nhip() {
    if (!nhomThu) return;
    const now = gio();
    for (const l of lich) {
      const s = tt.lich[l.ma] ??= {}, t = tinSo(l.tin), toi = luc(l.ngay, l.gio), xem = luc(l.ngay, l.xem_truoc);
      if (!s.xem && !s.dang && now >= xem && now < toi - 10 * PHUT) {
        s.xem = "dang"; luu();
        try {
          await gui(nhomThu, t);
          await api.nhan(nhomThu, `Xem trước tin ${l.tin} (${t.ten}). ${tt.tamDung ? "Bot đang tạm dừng nên tin này KHÔNG tự đăng." : `Bot sẽ đăng lúc ${l.gio} hôm nay${nhomKhach ? " vào nhóm khách" : " vào nhóm thử này"}.`}\nKiểm tra giá và tồn kho giúp nhé. Muốn hủy: nhắc tên bot rồi ghi "dừng".`);
          s.xem = "roi";
        } catch (e) { s.xem = "loi"; await bao(`Lỗi gửi xem trước tin ${l.tin}: ${e.message}. Tin này sẽ không tự đăng.`); }
        luu();
      }
      if (s.dang || now < toi) continue;
      if (now > toi + TRE_TOI_DA) { s.dang = "tre"; luu(); if (now < toi + 24 * 60 * PHUT) await bao(`Tin ${l.tin} ngày ${dep(l.ngay)} đã quá giờ, bot không đăng bù.`); continue; }
      if (tt.tamDung || s.xem !== "roi") { s.dang = "huy"; luu(); await bao(`Không đăng tin ${l.tin}: ${tt.tamDung ? "bot đang tạm dừng" : "chưa gửi được bản xem trước"}.`); continue; }
      s.dang = "dang"; luu(); // ghi trước khi gửi: khởi động lại giữa chừng cũng không đăng hai lần
      try { await gui(nhomKhach || nhomThu, t); s.dang = "roi"; luu(); await bao(`Đã đăng tin ${l.tin} (${t.ten}) ${nhomKhach ? "vào nhóm khách" : "vào nhóm thử"}.`); }
      catch (e) { s.dang = "loi"; luu(); await bao(`Lỗi đăng tin ${l.tin}: ${e.message}. ${e.khongRo ? "Có thể tin đã lên, mở nhóm khách xem trước khi đăng tay." : "Tin chưa lên, cần đăng tay."}`); }
    }
  }

  async function lenh(u) {
    const m = u.message, chat = m?.chat?.id, chu = String(m?.text ?? "").normalize("NFC").toLowerCase();
    if (!chat || m.from?.is_bot) return;
    const co = s => new RegExp(`(^|[^\\p{L}])${s}($|[^\\p{L}])`, "u").test(chu);
    if (!nhomThu) { if (co("id")) await api.nhan(chat, `Mã của nhóm này: ${chat}`); return; }
    if (chat !== nhomThu) { if (chat !== nhomKhach && m.chat.chat_type === "GROUP" && co("id")) await bao(`Có người nhắc bot ở nhóm khác, mã nhóm: ${chat}`); return; } // nhóm khách: im lặng, không nhận lệnh
    const homNay = lich.filter(l => l.ngay === ngayVN(gio()) && !tt.lich[l.ma]?.dang);
    if (co("dừng hết")) { tt.tamDung = true; luu(); return bao('Đã tạm dừng toàn bộ lịch. Nhắn "tiếp tục" để chạy lại.'); }
    if (co("tiếp tục")) { tt.tamDung = false; luu(); return bao("Bot chạy lại theo lịch. Tin đã hủy hôm nay vẫn hủy."); }
    if (co("dừng")) {
      if (!homNay.length) return bao("Hôm nay không còn tin nào chờ đăng.");
      for (const l of homNay) (tt.lich[l.ma] ??= {}).dang = "huy"; luu();
      return bao(`Đã hủy tin ${homNay.map(l => l.tin).join(", ")} hôm nay. Các ngày sau vẫn theo lịch.`);
    }
    if (co("lịch")) {
      const con = lich.filter(l => !tt.lich[l.ma]?.dang && luc(l.ngay, l.gio) > gio());
      return bao((tt.tamDung ? "ĐANG TẠM DỪNG\n" : "") + (con.length ? con.map(l => `${dep(l.ngay)} ${l.gio}: tin ${l.tin}, ${tinSo(l.tin).ten}`).join("\n") : "Không còn tin nào trong lịch."));
    }
    const so = chu.match(/gửi thử\s*(\d+)/)?.[1];
    if (so) { const t = tinSo(+so); return t ? gui(nhomThu, t) : bao(`Không có tin ${so}.`); }
    return bao('Lệnh: "lịch", "gửi thử 1", "dừng" (hủy tin hôm nay), "dừng hết", "tiếp tục".');
  }
  return { nhip, lenh, tt };
}

async function chay() {
  const { ZALO_BOT_TOKEN: ma, NHOM_THU: nhomThu = "", NHOM_KHACH: nhomKhach = "", DU_LIEU: duLieu = path.join(__dirname, "du-lieu"), TRANG_THAI = "/data" } = process.env;
  if (!ma) throw new Error("Chưa có ZALO_BOT_TOKEN");
  if (nhomThu && nhomThu === nhomKhach) throw new Error("NHOM_THU và NHOM_KHACH đang trùng nhau");
  const doc = f => JSON.parse(fs.readFileSync(path.join(duLieu, f), "utf8")), lich = doc("lich.json"), tin = doc("tin.json");
  const loi = kiemTra(lich, tin, duLieu); if (loi.length) throw new Error(loi.join("; "));
  const api = zalo(ma), bot = tao({ api, lich, tin, duLieu, tepTT: path.join(TRANG_THAI, "trang-thai.json"), nhomThu, nhomKhach });
  console.log(`Bot chạy: ${lich.length} lịch, nhóm thử ${nhomThu ? "có" : "chưa có"}, nhóm khách ${nhomKhach ? "có" : "chưa có"}`);
  const nghi = ms => new Promise(r => setTimeout(r, ms));
  (async () => { for (;;) { try { for (const u of await api.nghe()) await bot.lenh(u); } catch (e) { console.error(e.message + (e.ma === 409 ? " (bot đang dùng webhook cho dịch vụ khác, không nhận được lệnh)" : "")); await nghi(30_000); } await nghi(500); } })();
  for (;;) { try { await bot.nhip(); } catch (e) { console.error(e.message); } await nghi(20_000); }
}
module.exports = { tao, zalo, kiemTra };
if (require.main === module) chay().catch(e => { console.error(e.message); process.exit(1); });
