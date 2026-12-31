// boDau giữ nguyên độ dài chuỗi, nhờ vậy cắt được chuỗi gốc theo vị trí tìm thấy.
// Đọc lệnh nhắn trong Zalo. Không phân biệt hoa thường, có dấu hay không dấu.
const GIO = 36e5;
export const boDau = s => [...s.normalize("NFC")].map(c => {
  const d = c.normalize("NFD")[0].toLowerCase();
  return d === "đ" ? "d" : d.length === c.length ? d : c;
}).join("");

const ngayVN = d => { const x = new Date(+d + 7 * GIO); return [x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()]; };
const luc = (n, t, g, h, p) => new Date(Date.UTC(n, t, g, h, p) - 7 * GIO);
export const fmt = d => new Date(d).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

// Tách hạn ở cuối câu: "17h", "17h30", "17:30", "17h mai", "9h 31/12". Không ghi hạn thì lấy 17h ngày mai.
export function tachHan(s, nay = new Date()) {
  const [n, t, g] = ngayVN(nay);
  const m = boDau(s).match(/\s+(?:luc\s+|truoc\s+)?(\d{1,2})(?:h|:)(\d{2})?(?:\s+(hom nay|mai|ngay mai|(?:ngay\s+)?(\d{1,2})\/(\d{1,2})))?$/);
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return { ten: s.trim(), han: luc(n, t, g + 1, 17, 0) };
  const h = +m[1], p = +(m[2] || 0);
  let han;
  if (m[4]) {
    if (+m[5] < 1 || +m[5] > 12 || +m[4] < 1 || +m[4] > new Date(Date.UTC(n, +m[5], 0)).getUTCDate()) return { loi: "Ngày không hợp lệ." };
    han = luc(n, +m[5] - 1, +m[4], h, p);
    if (nay - han > 180 * 24 * GIO) han = luc(n + 1, +m[5] - 1, +m[4], h, p);
  } else if (/mai$/.test(m[3] || "")) han = luc(n, t, g + 1, h, p);
  else { han = luc(n, t, g, h, p); if (!m[3] && han <= nay) han = luc(n, t, g + 1, h, p); }
  if (han <= nay) return { loi: "Giờ đó qua mất rồi, ghi lại giúp nha." };
  return { ten: s.normalize("NFC").slice(0, m.index).trim(), han };
}

export function docLenh(goc, { tenBot = "", nguoi = [], nay = new Date() } = {}) {
  let s = goc.normalize("NFC").replace(/\s+/g, " ").trim();
  for (const b of [tenBot, "bot"].filter(Boolean)) {
    const i = boDau(s).indexOf("@" + boDau(b));
    if (i >= 0) { s = (s.slice(0, i) + s.slice(i + b.normalize("NFC").length + 1)).replace(/\s+/g, " ").trim(); break; }
  }
  const x = boDau(s);
  let m;
  if ((m = x.match(/^ma ([a-z0-9]{6})$/))) return { loai: "ma", ma: m[1].toUpperCase() };
  if (/^dung nhom nay$/.test(x)) return { loai: "nhom" };
  if (/^doi nhom viec sang day$/.test(x)) return { loai: "nhom", doi: true };
  if (/^dung nhom nay (de )?(gui )?khuyen mai$/.test(x)) return { loai: "nhom_km" };
  if (/^(ngung|dung|tat) (gui )?khuyen mai$/.test(x)) return { loai: "tat_km" };
  if (/^(viec|viec cua toi|viec toi)$/.test(x)) return { loai: "viec" };
  if (/^(xem |thu )?tin (buoi )?sang$/.test(x)) return { loai: "sang" };
  if ((m = x.match(/^giao @?/))) {
    const phan = s.slice(m[0].length), bd = boDau(phan);
    const ai = nguoi.filter(n => bd.startsWith(boDau(n.ten) + " ")).sort((a, b) => b.ten.length - a.ten.length)[0];
    if (!ai) return { loai: "loi", noi: "Mình không thấy ai tên vậy trong nhóm. Nhắn kiểu này nha: giao @Tên nội dung 17h" };
    const h = tachHan(" " + phan.slice(ai.ten.normalize("NFC").length).trim(), nay);
    if (h.loi) return { loai: "loi", noi: h.loi };
    if (!h.ten) return { loai: "loi", noi: "Chưa thấy ghi việc gì, nhắn lại giúp nha." };
    return { loai: "giao", nguoi_id: ai.id, ten: h.ten, han: h.han };
  }
  if ((m = x.match(/^(xong|nhan|duyet) #?(\d{1,9})$/))) return { loai: m[1], id: +m[2] };
  if ((m = x.match(/^tra(?: lai)? #?(\d{1,9})(?: (.+))?$/))) return { loai: "tra", id: +m[1], ly_do: m[2] ? s.slice(-m[2].length) : "" };
  if ((m = x.match(/^#?(\d{1,9}) (\d{1,3}) ?%$/)) && +m[2] <= 100) return +m[2] === 100 ? { loai: "xong", id: +m[1] } : { loai: "tien_do", id: +m[1], p: +m[2] };
  return { loai: "giup" };
}

export const GIUP = `Nhắn mình mấy câu này là được (12 là số việc):
việc của tôi: xem còn việc gì
tin sáng: xem trước tin 8 giờ sáng
nhận 12: nhận việc
12 60%: báo làm được 60%
xong 12: báo xong, gửi ảnh kèm luôn
Quản lý thì có thêm:
giao @Tên nội dung 17h
duyệt 12
trả 12 lý do`;
