import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { fileURLToPath } from "node:url";
import { totals, sorted, aov, ratio, PERIODS, mainPeriod } from "./report.js";
import { vnd, million, pct, dateVN, weekday } from "./text.js";

for (const f of ["Regular", "Bold"]) {
  const file = fileURLToPath(new URL(`../fonts/BeVietnamPro-${f}.ttf`, import.meta.url));
  if (!GlobalFonts.registerFromPath(file, `BVP ${f}`)) throw new Error(`Không nạp được font ${file}`);
}
const W = 1080, PAD = 28, ROW = 58, HEAD = 84, TOP = 330;
const C = { green: "#00783c", ink: "#17231c", mute: "#5d6b63", line: "#dfe7e2", zebra: "#f5f9f6", good: "#00783c", bad: "#c62828" };
const font = (size, bold) => `${size}px "BVP ${bold ? "Bold" : "Regular"}"`;

function fit(ctx, s, max) {
  if (ctx.measureText(s).width <= max) return s;
  while (s && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}
const tone = r => r == null ? C.mute : r >= 1 ? C.good : C.bad;

export function renderPages(report, updatedAt, maxPages = 4) {
  const rows = sorted(report), size = Math.max(30, Math.ceil(rows.length / maxPages));
  const pages = Math.ceil(rows.length / size);
  return Array.from({ length: pages }, (_, i) =>
    renderPage(report, rows.slice(i * size, (i + 1) * size), i * size, i + 1, pages, updatedAt));
}

function renderPage(report, rows, offset, page, pages, updatedAt) {
  const t = totals(report), p = mainPeriod(t);
  const second = ["month", "day"].find(k => k !== p && t[k]);
  const H = TOP + HEAD + (rows.length + 1) * ROW + 60;
  const canvas = createCanvas(W, H), ctx = canvas.getContext("2d");
  const text = (s, x, y, { size = 25, bold, color = C.ink, align = "left", max } = {}) => {
    ctx.font = font(size, bold); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
    ctx.fillText(max ? fit(ctx, s, max) : s, x, y);
  };
  const box = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };

  box(0, 0, W, H, "#fff");
  box(0, 0, W, 130, C.green);
  text(`DOANH THU THEO ${report.unit.toUpperCase()}`, PAD, 48, { size: 38, bold: true, color: "#fff" });
  text(`${weekday(report.date)}, ${dateVN(report.date)}`, PAD, 98, { size: 26, color: "#fff" });
  if (pages > 1) text(`Trang ${page}/${pages}`, W - PAD, 98, { size: 26, color: "#fff", align: "right" });

  const cards = [
    ["DOANH THU (TRIỆU)", million(t.today.rev), t[p] && ratio(t.today.rev, t[p].rev)],
    ["LƯỢT BILL", vnd(t.today.bill), t[p] && ratio(t.today.bill, t[p].bill)],
    ["GIÁ TRỊ/BILL (Đ)", vnd(aov(t.today)), t[p] && ratio(aov(t.today), aov(t[p]))]
  ];
  const cw = (W - 2 * PAD) / 3;
  cards.forEach(([label, value, r], i) => {
    const x = PAD + i * cw;
    text(label, x, 168, { size: 22, color: C.mute });
    text(value, x, 218, { size: 44, bold: true });
    if (r != null) text(`${pct(r)} so ${PERIODS[p]}`, x, 270, { size: 24, bold: true, color: tone(r) });
  });

  const cols = [
    [520, ["DT", "(triệu)"], r => million(r.today.rev)],
    [655, p ? ["DT so", PERIODS[p]] : ["", ""], r => r[p] && ratio(r.today.rev, r[p].rev), true],
    [790, second ? ["DT so", PERIODS[second]] : ["", ""], r => r[second] && ratio(r.today.rev, r[second].rev), true],
    [915, p ? ["Bill so", PERIODS[p]] : ["Lượt", "bill"], r => p ? r[p] && ratio(r.today.bill, r[p].bill) : vnd(r.today.bill), !!p],
    [W - PAD, ["GTB", "(đồng)"], r => vnd(aov(r.today))]
  ].filter(c => c[1][0]);
  const nameMax = 325;

  box(0, TOP, W, HEAD, "#e3f1e8");
  text("#", PAD, TOP + HEAD / 2, { size: 22, bold: true });
  text(report.unit, PAD + 48, TOP + HEAD / 2, { size: 22, bold: true });
  for (const [x, [a, b]] of cols) {
    text(a, x, TOP + 27, { size: 20, bold: true, align: "right" });
    text(b, x, TOP + 57, { size: 20, bold: true, align: "right" });
  }
  const draw = (r, y, bold) => {
    text(r.name, PAD + 48, y, { bold, max: nameMax });
    for (const [x, , get, isRatio] of cols) {
      const v = get(r);
      text(isRatio ? pct(v) : v, x, y, { align: "right", bold: bold || isRatio, color: isRatio ? tone(v) : C.ink });
    }
  };
  rows.forEach((r, i) => {
    const y = TOP + HEAD + i * ROW;
    if (i % 2) box(0, y, W, ROW, C.zebra);
    text(String(offset + i + 1), PAD, y + ROW / 2, { size: 22, color: C.mute });
    draw(r, y + ROW / 2);
  });
  const y = TOP + HEAD + rows.length * ROW;
  box(0, y, W, ROW, "#fff3cd");
  draw({ name: `TỔNG ${report.rows.length} ${report.unit === "Siêu thị" ? "ST" : report.unit}`, ...t }, y + ROW / 2, true);
  text(`Nhận file lúc ${updatedAt} · Xếp theo GTB giảm dần`, PAD, H - 30, { size: 20, color: C.mute });
  return canvas.toBuffer("image/png");
}
