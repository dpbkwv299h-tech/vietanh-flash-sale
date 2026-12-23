// Bỏ dấu, viết thường, gộp khoảng trắng: dùng để so khớp tiêu đề cột và lệnh.
export const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[đĐ]/g, "d").toLowerCase().replace(/\s+/g, " ").trim();

const group = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const vnd = n => n == null ? "–" : group(n);
export const million = n => {
  if (n == null) return "–";
  const [a, b] = Math.abs(n / 1e6).toFixed(1).split(".");
  return `${n < 0 ? "-" : ""}${group(a)},${b}`;
};
export const pct = r => r == null ? "–" : (r * 100).toFixed(1).replace(".", ",") + "%";
export const signedMillion = n => (n >= 0 ? "+" : "-") + million(Math.abs(n)) + "tr";
export const dateVN = iso => iso.split("-").reverse().join("/");
export const shiftDate = (iso, days) =>
  new Date(Date.parse(iso + "T00:00:00Z") + days * 864e5).toISOString().slice(0, 10);
export const weekday = iso =>
  ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"][new Date(iso + "T00:00:00Z").getUTCDay()];
export const nowVN = () => new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  day: "2-digit", month: "2-digit", year: "numeric"
}).format(new Date());
