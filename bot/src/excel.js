import ExcelJS from "exceljs";
import { norm } from "./text.js";

export class FormatError extends Error {}

function plain(v) {
  if (v == null || v instanceof Date || typeof v !== "object") return v ?? null;
  if (v.richText) return v.richText.map(t => t.text).join("");
  if ("result" in v) return plain(v.result);
  if ("text" in v) return plain(v.text);
  return null; // ô lỗi (#N/A...) hoặc công thức chưa có kết quả
}

function number(v) {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return null;
  let s = v.trim();
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replaceAll(".", "");
  s = s.replaceAll(",", "");
  return s !== "" && Number.isFinite(+s) ? +s : null;
}

function isoDate(v) {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v ?? "");
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[0];
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); // dd/mm/yyyy
  return m && +m[2] <= 12 ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

const cleanName = s => String(s).replace(/^BHX_[^-]*-\s*/i, "").replace(/\s*-\s*\d{3,}$/, "").trim();
const isTotal = s => /^(tong|total)\b/.test(norm(s));

// Dạng 1: mỗi dòng là một siêu thị trong một ngày.
function dailyColumns(h) {
  const find = f => h.findIndex(f);
  const taxed = x => /(da|co|gom|sau) vat/.test(x);
  const c = {
    date: find(x => x === "ngay" || x.startsWith("ngay ")),
    name: find(x => x.includes("ten sieu thi")),
    off: find(x => x.includes("doanh thu offline") && !taxed(x)),
    on: find(x => x.includes("doanh thu online") && !taxed(x)),
    bill: find(x => x.includes("so bill") && !x.includes("online")),
    billOn: find(x => x.includes("so bill online"))
  };
  return [c.date, c.name, c.off, c.bill].every(i => i >= 0) ? c : null;
}

// Dạng 2: bảng tổng hợp của MWG-BOT, đã có sẵn cột tuần trước / tháng trước.
function summaryColumns(h) {
  const c = { rev: {}, bill: {} };
  h.forEach((x, i) => {
    if (/(ti|ty) le|trung binh|%/.test(x)) return;
    const metric = x.includes("bill") ? "bill" : x.includes("doanh thu") ? "rev" : null;
    const period = x.includes("thang truoc") ? "month" : x.includes("tuan truoc") ? "week"
      : x.includes("hom nay") ? "today" : null;
    if (metric && period) c[metric][period] ??= i;
  });
  for (const [unit, re] of [["Siêu thị", /sieu thi/], ["QLTP", /qltp/], ["RSM", /rsm|mien/]]) {
    const i = h.findIndex(x => re.test(x) && !/doanh thu|bill/.test(x));
    if (i >= 0) { c.name = i; c.unit = unit; break; }
  }
  return c.name != null && c.rev.today != null && c.bill.today != null ? c : null;
}

function readDaily(rows, c) {
  const days = {};
  for (const r of rows) {
    const date = isoDate(r[c.date]), raw = r[c.name];
    if (!date || !raw || isTotal(raw)) continue;
    const s = ((days[date] ??= {})[cleanName(raw)] ??= { rev: 0, bill: 0 });
    s.rev += (number(r[c.off]) ?? 0) + (number(r[c.on]) ?? 0);
    s.bill += (number(r[c.bill]) ?? 0) + (number(r[c.billOn]) ?? 0);
  }
  return Object.keys(days).length ? { kind: "daily", days } : null;
}

function readSummary(rows, c, date) {
  if (!date) throw new FormatError("Bảng tổng hợp không ghi ngày (dd/mm/yyyy) ở tiêu đề.");
  const out = [];
  for (const r of rows) {
    const raw = r[c.name], rev = number(r[c.rev.today]);
    if (!raw || isTotal(raw) || rev == null) continue;
    const row = { name: cleanName(raw), today: { rev, bill: number(r[c.bill.today]) ?? 0 } };
    for (const p of ["week", "month"]) {
      const pr = number(r[c.rev[p]]), pb = number(r[c.bill[p]]);
      if (pr != null && pb != null) row[p] = { rev: pr, bill: pb };
    }
    out.push(row);
  }
  return out.length ? { kind: "summary", unit: c.unit, date, rows: out } : null;
}

export async function parseExcel(buffer) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); }
  catch { throw new FormatError("Không mở được file. Hãy gửi file .xlsx không đặt mật khẩu."); }
  for (const ws of wb.worksheets) {
    const rows = [];
    ws.eachRow({ includeEmpty: false }, r => {
      const a = [];
      r.eachCell({ includeEmpty: false }, (cell, i) => { a[i - 1] = plain(cell.value); });
      rows.push(Array.from(a));
    });
    let date = null;
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const h = rows[i].map(norm);
      const daily = dailyColumns(h);
      const result = daily ? readDaily(rows.slice(i + 1), daily) : null;
      if (result) return result;
      const summary = summaryColumns(h);
      if (summary) {
        const res = readSummary(rows.slice(i + 1), summary, date ?? isoDate(ws.name));
        if (res) return res;
      }
      for (const v of rows[i]) date ??= isoDate(v);
    }
  }
  throw new FormatError("Không nhận ra cấu trúc file. Bot đọc được file doanh thu theo siêu thị "
    + "(Ngày, Tên siêu thị, Doanh thu offline, Tổng số bill...) hoặc bảng tổng hợp QLTP/RSM.");
}
