import { norm, vnd, million, pct, signedMillion, dateVN, weekday, shiftDate } from "./text.js";

export const PERIODS = { day: "hôm qua", week: "tuần trước", month: "tháng trước" };
const OFFSET = { day: -1, week: -7, month: -28 }; // -28: cùng thứ, 4 tuần trước

export const aov = x => x && x.bill > 0 ? x.rev / x.bill : null;
export const ratio = (a, b) => a != null && b > 0 ? a / b : null;

export function dailyReport(days, date = Object.keys(days).sort().at(-1)) {
  const rows = Object.entries(days[date]).map(([name, today]) => {
    const row = { name, today };
    for (const p in OFFSET) {
      const base = days[shiftDate(date, OFFSET[p])]?.[name];
      if (base) row[p] = base;
    }
    return row;
  });
  return { unit: "Siêu thị", date, rows };
}

const sum = list => list.reduce((s, x) => ({ rev: s.rev + x.rev, bill: s.bill + x.bill }), { rev: 0, bill: 0 });

// Tổng tính từ tổng, không lấy trung bình các dòng.
export function totals(report) {
  const t = { today: sum(report.rows.map(r => r.today)) };
  for (const p in PERIODS) {
    const base = report.rows.filter(r => r[p]).map(r => r[p]);
    if (base.length) t[p] = sum(base);
  }
  return t;
}

// Kỳ so sánh chính: ưu tiên cùng thứ tuần trước, vì ngày thường và cuối tuần khác nhau.
export const mainPeriod = t => ["week", "day", "month"].find(p => t[p]) ?? null;

export const sorted = report => [...report.rows].sort((a, b) => (aov(b.today) ?? 0) - (aov(a.today) ?? 0));

function reason(now, base) {
  const bill = ratio(now.bill, base.bill), basket = ratio(aov(now), aov(base));
  if (bill == null || basket == null) return null;
  const up = now.rev >= base.rev;
  const byBill = up ? bill >= basket : bill <= basket;
  return `${up ? "Tăng" : "Giảm"} chủ yếu do ${byBill ? "lượt bill" : "giá trị mỗi bill"}`
    + ` (bill ${pct(bill)}, GTB ${pct(basket)})`;
}

export function movers(report, p) {
  return report.rows.filter(r => r[p]).map(r => ({ ...r, gap: r.today.rev - r[p].rev }))
    .sort((a, b) => a.gap - b.gap);
}

export function summaryText(report, updatedAt) {
  const t = totals(report), p = mainPeriod(t);
  const out = [
    `📊 BÁO CÁO DOANH THU THEO ${report.unit.toUpperCase()}`,
    `${weekday(report.date)}, ${dateVN(report.date)}`, "",
    `Doanh thu: ${vnd(t.today.rev)}đ`,
    ...Object.keys(PERIODS).filter(k => t[k]).map(k =>
      `• So ${PERIODS[k]}: ${pct(ratio(t.today.rev, t[k].rev))} (${signedMillion(t.today.rev - t[k].rev)})`),
    `Bill: ${vnd(t.today.bill)} | GTB: ${vnd(aov(t.today))}đ`
  ];
  if (p) {
    const why = reason(t.today, t[p]);
    if (why) out.push(`👉 ${why}`);
    const line = r => `• ${r.name}: ${signedMillion(r.gap)} (${pct(ratio(r.today.rev, r[p].rev))})`;
    const m = movers(report, p);
    const down = m.filter(r => r.gap < 0).slice(0, 3), up = m.filter(r => r.gap > 0).slice(-3).reverse();
    if (down.length) out.push("", `🔻 Hụt nhiều nhất so ${PERIODS[p]}`, ...down.map(line));
    if (up.length) out.push("", `🔺 Tăng nhiều nhất so ${PERIODS[p]}`, ...up.map(line));
  } else out.push("Chưa có số kỳ trước để so sánh.");
  out.push("", `Nhận file lúc ${updatedAt}`);
  return out.join("\n");
}

export function detailText(report, query) {
  const q = norm(query);
  const all = report.rows.filter(r => norm(r.name).includes(q));
  const exact = all.filter(r => norm(r.name) === q);
  const hits = exact.length ? exact : all;
  if (!hits.length) return `Không tìm thấy "${query}" trong báo cáo ${dateVN(report.date)}.`;
  const blocks = hits.slice(0, 5).map(r => {
    const out = [`🏪 ${r.name}`, `Doanh thu: ${million(r.today.rev)}tr | Bill: ${vnd(r.today.bill)} | GTB: ${vnd(aov(r.today))}đ`];
    for (const p in PERIODS) if (r[p]) out.push(`• So ${PERIODS[p]}: DT ${pct(ratio(r.today.rev, r[p].rev))}, `
      + `bill ${pct(ratio(r.today.bill, r[p].bill))}, GTB ${pct(ratio(aov(r.today), aov(r[p])))}`);
    const p = mainPeriod(r), why = p && reason(r.today, r[p]);
    if (why) out.push(`👉 ${why}`);
    return out.join("\n");
  });
  if (hits.length > 5) blocks.push(`Còn ${hits.length - 5} kết quả khác, hãy gõ tên cụ thể hơn.`);
  return [`Ngày ${dateVN(report.date)}`, ...blocks].join("\n\n");
}
