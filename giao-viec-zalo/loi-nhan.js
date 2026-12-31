// Mọi câu bot nhắn qua Zalo. Viết như người trong nhóm nhắn nhau: gọi tên, câu ngắn, không dùng nhãn kiểu "Người làm: ...".
// Không đoán anh, chị, em. Luôn giữ số việc (#12) vì nhân viên cần số đó để nhắn lại.
const chon = (id, ds) => ds[id % ds.length];

// "17h chiều nay", "8h30 sáng mai", "17h thứ 6 (2/1)"
export function gio(han, nay = new Date()) {
  const vn = d => new Date(+new Date(d) + 7 * 36e5), h = vn(han), n = vn(nay), g = h.getUTCHours(), p = h.getUTCMinutes();
  const o = `${g}h${p ? String(p).padStart(2, "0") : ""}`, buoi = g < 4 ? "khuya" : g < 11 ? "sáng" : g < 13 ? "trưa" : g < 18 ? "chiều" : "tối";
  const cach = Math.floor(h / 864e5) - Math.floor(n / 864e5), ngay = `${h.getUTCDate()}/${h.getUTCMonth() + 1}`;
  if (cach === 0) return `${o} ${buoi} nay`;
  if (cach === 1) return `${o} ${buoi} mai`;
  if (cach === -1) return `${o} hôm qua`;
  return cach > 0 && cach < 7 ? `${o} ${h.getUTCDay() ? "thứ " + (h.getUTCDay() + 1) : "chủ nhật"} (${ngay})` : `${o} ngày ${ngay}`;
}

export const giao = (id, ten, ai, han, nay) => chon(id, [
  `${ai} ơi, làm giúp việc này nha:\n#${id} ${ten}\nXong trước ${gio(han, nay)}, nhớ chụp ảnh gửi lại nhé.`,
  `${ai} ơi, có việc này nhờ làm giúp nè:\n#${id} ${ten}\nCố gắng xong trước ${gio(han, nay)} rồi gửi ảnh giúp nha.`,
  `Nhờ ${ai} lo giúp việc này nhé:\n#${id} ${ten}\nHạn là ${gio(han, nay)}, làm xong gửi ảnh lên giúp nha.`,
  `${ai} nhận giúp việc này nha:\n#${id} ${ten}\nCần xong trước ${gio(han, nay)}, làm xong chụp ảnh gửi nhé.`]);
export const giaoNhieu = (ds, nay) => `Việc ${ds.every(x => x.nguoi_id === ds[0].nguoi_id) ? `của ${ds[0].nguoi}` : "của mọi người"} đây nha:\n${ds.map(x => `#${x.id} ${x.ten.slice(0, 90)}\n   ${x.nguoi} làm, xong trước ${gio(x.han, nay)}`).join("\n")}\nAi xong việc nào thì chụp ảnh gửi việc đó nhé.`;
export const nhan = (id, ten, ai) => `Ok, ${ai} nhận #${id} ${ten} rồi nha.`;
export const tienDo = (id, p) => p ? `Ok, #${id} được ${p}% rồi nha.` : `Ok, #${id} tính lại từ 0% nha.`;
export const baoXong = (id, ten, ai, n) => chon(id, [
  `${ai} làm xong #${id} ${ten} rồi, có gửi ${n} ảnh.\nQuản lý xem giúp nha.`,
  `#${id} ${ten}: ${ai} làm xong rồi nè, ${n} ảnh.\nQuản lý coi qua rồi duyệt giúp nhé.`]);
export const daNop = (id, n) => `Nhận được ${n} ảnh của #${id} rồi nha. Chờ quản lý duyệt nữa là xong.`;
export const themAnh = (id, ten, n, tong) => `Thêm ${n} ảnh vào #${id} ${ten} rồi nha, giờ có ${tong} ảnh.`;
export const duyet = (id, ten, ai) => chon(id, [`#${id} ${ten} ok rồi nha. Cảm ơn ${ai}!`, `#${id} ${ten} duyệt rồi nha, cảm ơn ${ai} nhiều.`, `${ai} ơi, #${id} ${ten} ổn rồi nha. Cảm ơn nhé!`]);
export const tra = (id, ten, ai, lyDo) => `${ai} ơi, #${id} ${ten} làm lại giúp nha.${lyDo ? `\n${lyDo}` : ""}\nXong gửi ảnh mới giúp nhé.`;
export const sua = (id, ten, ai, han) => `#${id} có đổi chút nha: ${ten}\n${ai} làm, xong trước ${gio(han)} nhé.`;
export const huy = (id, ten, ai) => `#${id} ${ten} thôi khỏi làm nữa nha ${ai}.`;
export const nhac = (id, ten, ai, han) => new Date(han) < new Date() ? `${ai} ơi, #${id} ${ten} làm tới đâu rồi? Hạn là ${gio(han)} đó, trễ rồi nha.`
  : `${ai} ơi, #${id} ${ten} làm tới đâu rồi? Nhớ xong trước ${gio(han)} nha.`;
export const sapHan = (id, ten, ai, han, nay) => chon(id, [
  `${ai} ơi, #${id} ${ten} sắp tới giờ rồi nha, ${gio(han, nay)} là hạn đó.`,
  `Nhắc nhẹ ${ai} nha: #${id} ${ten} cần xong trước ${gio(han, nay)}. Xong rồi thì gửi ảnh giúp nhé.`]);
export const treHan = (id, ten, ai, han, nay) => chon(id, [
  `${ai} ơi, #${id} ${ten} hẹn ${gio(han, nay)} mà chưa thấy báo xong. Có vướng gì thì báo quản lý một tiếng nha.`,
  `#${id} ${ten} quá giờ rồi ${ai} ơi, hẹn ${gio(han, nay)} đó. Xong rồi thì gửi ảnh giúp, chưa kịp thì báo quản lý nha.`]);
export const canAnh = (id, nhom) => `#${id} còn thiếu ảnh nha. ${nhom ? "Nhắn riêng ảnh cho mình" : "Gửi ảnh vào đây luôn, mấy ảnh cũng được"}, hoặc vào app gửi cũng được.`;

// Tin 8 giờ sáng: mỗi người một tin riêng, việc trễ nằm trên cùng. Không vướng gì thì trả về "" để khỏi nhắn.
const soNgay = (han, nay) => Math.floor((+new Date(han) + 7 * 36e5) / 864e5) - Math.floor((+nay + 7 * 36e5) / 864e5);
const tre = (han, nay) => { const n = -soNgay(han, nay); return n > 0 ? `trễ ${n} ngày rồi` : `trễ từ ${gio(han, nay)}`; };
function xep(dau, muc, cuoi) {
  for (let toiDa = 10; ; toiDa--) { // Zalo giới hạn độ dài tin nên bớt dòng nếu quá dài
    const than = muc.filter(m => m[1].length).map(([t, l, f]) => `\n\n${t} (${l.length})\n` + l.slice(0, toiDa).map(v => `• #${v.id} ${v.ten.slice(0, 70)}, ${f(v)}`).join("\n") + (l.length > toiDa ? `\n• và ${l.length - toiDa} việc nữa` : "")).join("");
    if (!than) return "";
    const noi = dau + than + cuoi; if (noi.length <= 1850 || toiDa === 1) return noi;
  }
}
const baMuc = (ds, nay, ten = "") => [
  [`⚠️ Đang trễ`, ds.filter(v => v.han <= nay), v => ten ? `${v.nguoi} ${tre(v.han, nay)}` : tre(v.han, nay)],
  [`⏰ Hôm nay cần xong`, ds.filter(v => v.han > nay && soNgay(v.han, nay) === 0), v => (ten ? v.nguoi + ", " : "") + `trước ${gio(v.han, nay)}`],
  [`📅 Sắp tới hạn`, ds.filter(v => soNgay(v.han, nay) >= 1 && soNgay(v.han, nay) <= 3), v => (ten ? v.nguoi + ", " : "") + `còn ${soNgay(v.han, nay)} ngày`]];
export function buoiSang(ai, ds, nay, lien) {
  const cua = ds.filter(v => v.nguoi_id === ai.id && v.trang_thai < 2), [t, h, s] = baMuc(cua, nay);
  const ql = ai.vai !== "quan_ly" ? [] : [
    ["✅ Chờ bạn duyệt", ds.filter(v => v.trang_thai === 2), v => `${v.nguoi} gửi`],
    ["👀 Trong nhóm đang trễ", ds.filter(v => v.trang_thai < 2 && v.nguoi_id !== ai.id && v.han <= nay), v => `${v.nguoi} ${tre(v.han, nay)}`]];
  return xep(`Chào buổi sáng ${ai.ten}! Hôm nay có mấy việc này nha:`, [t, ...ql, h, s], lien ? `\n\nMở app: ${lien}` : "");
}
// Người chưa nhắn riêng được thì nêu việc của họ trong nhóm.
export const buoiSangNhom = (ds, nay, lien) => xep("Chào buổi sáng cả nhà! Mấy việc này nhớ giúp nha:", baMuc(ds.filter(v => v.trang_thai < 2), nay, "co"), lien ? `\n\nMở app: ${lien}` : "");
// Đang không vướng việc gì mà muốn xem thử: gửi mẫu, nói rõ là ví dụ.
export function mauSang(ai, nay = new Date()) {
  const n = 864e5, h = g => new Date(Math.floor((+nay + 7 * 36e5) / n) * n - 7 * 36e5 + g * 36e5), sang = h(8), v = (id, ten, nguoi_id, nguoi, han, trang_thai = 0) => ({ id, ten, nguoi_id, nguoi, han, trang_thai });
  return "Giờ bạn không vướng việc gì nên 8 giờ sáng mình sẽ không nhắn. Lúc có việc thì tin sẽ như ví dụ này (việc trong đây không có thật):\n\n"
    + buoiSang(ai, [v(1, "Gửi báo giá", ai.id, ai.ten, h(17 - 48)), v(2, "Đổi bảng giá", ai.id, ai.ten, h(9)), v(3, "Kiểm kê hàng khô", ai.id, ai.ten, h(17 + 24)), v(4, "Vệ sinh tủ mát", -1, "Hoa", h(17), 2), v(5, "Dọn kho", -2, "Minh", h(17 - 24))], sang);
}
// Tin khuyến mãi cho khách: tên in hoa, một câu rủ, từng món kèm giá, hạn, địa chỉ. Giá lấy nguyên văn quản lý nhập.
const HINH = [["cà chua", "🍅"], ["dưa leo|dưa chuột", "🥒"], ["cà rốt|củ cải", "🥕"], ["cà tím", "🍆"], ["bắp cải|cải|rau|xà lách|salad", "🥬"], ["bông cải|súp lơ", "🥦"], ["khoai", "🥔"], ["bắp|ngô", "🌽"], ["hành|tỏi", "🧅"], ["ớt", "🌶️"], ["nấm", "🍄"], ["bí", "🎃"],
  ["dưa hấu", "🍉"], ["chuối", "🍌"], ["táo", "🍎"], ["cam|quýt|bưởi", "🍊"], ["chanh", "🍋"], ["nho", "🍇"], ["xoài", "🥭"], ["dâu", "🍓"], ["thơm|dứa", "🍍"], ["trái cây", "🍎"],
  ["trứng", "🥚"], ["gà|vịt", "🍗"], ["heo|bò|thịt|sườn|ba rọi|xúc xích", "🥩"], ["tôm", "🦐"], ["mực", "🦑"], ["cua|ghẹ", "🦀"], ["cá", "🐟"], ["gạo|cơm", "🍚"], ["mì|bún|phở|miến|hủ tiếu", "🍜"], ["bánh mì", "🥖"], ["bánh|kẹo", "🍪"],
  ["sữa", "🥛"], ["cà phê", "☕"], ["trà", "🍵"], ["bia", "🍺"], ["nước ngọt|nước suối|nước|coca|pepsi", "🥤"], ["dầu ăn|nước mắm|nước tương|gia vị", "🍳"], ["kem", "🍦"],
  ["giặt|xả|rửa|lau|tẩy|xà bông|xà phòng", "🧼"], ["dầu gội|sữa tắm|kem đánh răng|bàn chải", "🧴"], ["giấy|khăn", "🧻"], ["tã|bỉm", "👶"]].flatMap(([t, h]) => t.split("|").map(x => [x, h])).sort((a, b) => b[0].length - a[0].length);
const chuan = s => ` ${s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
export const hinh = (s, khong = "🛒") => { const x = chuan(s); return HINH.find(([t]) => x.includes(` ${t} `))?.[1] ?? khong; };
const NAU = "🍅🥒🥕🍆🥬🥦🥔🌽🧅🌶️🍄🎃🥚🍗🥩🦐🦑🦀🐟";
// khung: 0 sáng, 1 trưa, 2 chiều.
const RU = {
  nau: [["Nay nấu món gì chưa cả nhà? Sáng ghé lựa đồ tươi về nấu nha!", "Sáng nay đi chợ nhớ ghé cả nhà ơi, lựa sớm cho ngon nha!"], ["Chưa biết chiều nay nấu gì thì ngó qua đây nha cả nhà!", "Trưa rồi, tranh thủ tính món cho bữa chiều nha cả nhà!"], ["Chiều nay nấu gì chưa cả nhà? Ghé lấy ít đồ về nấu bữa cơm nha!", "Tan làm tiện đường ghé mua về nấu cơm nha cả nhà!"]],
  chung: [["Chào buổi sáng cả nhà! Nay có món này đang giảm nè.", "Sáng nay ghé mua cho kịp nha cả nhà!"], ["Trưa rồi, ngó qua khuyến mãi này chút nha cả nhà!", "Nhà mình sắp hết chưa? Đang giảm đó cả nhà ơi!"], ["Chiều tan làm tiện đường ghé mua nha cả nhà!", "Chiều nay nhớ ghé nha cả nhà, đang giảm đó!"]] };
export function tinKM(k, khung, ngay, dau = true, diaChi = "") {
  const stt = d => Math.floor(new Date(d + "T00:00:00Z") / 864e5), con = stt(k.den) - stt(ngay), n = d => `${+d.slice(8)}/${+d.slice(5, 7)}`;
  const han = ngay < k.tu ? (k.tu === k.den ? `Chỉ trong ngày ${n(k.tu)}` : `Từ ${n(k.tu)} tới hết ngày ${n(k.den)}`) : con === 0 ? "Hôm nay là ngày cuối rồi nha!" : con === 1 ? "Còn hôm nay với ngày mai thôi nha" : `Tới hết ngày ${n(k.den)}`;
  const mon = (k.san_pham || "").split("\n").map(x => x.trim()).filter(Boolean), bieu = hinh(k.ten, mon.length ? hinh(mon[0]) : "🛒"), nau = [bieu, ...mon.map(m => hinh(m))].some(h => NAU.includes(h));
  return [`${bieu} ${k.ten.toLocaleUpperCase("vi")}` + (dau ? "\n" + chon(stt(ngay), RU[nau ? "nau" : "chung"][khung]) : ""), mon.map(m => `${hinh(m)} ${m}`).join("\n"), k.noi_dung, [`⏰ ${han}`, diaChi && `📍 ${diaChi}`].filter(Boolean).join("\n")].filter(Boolean).join("\n\n");
}
