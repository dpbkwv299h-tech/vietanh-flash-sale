import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { dailyReport } from "./report.js";
import { nowVN, shiftDate } from "./text.js";

const KEEP_DAYS = 70, IMAGE_TTL = 7 * 864e5;

export class Store {
  constructor(dir) {
    this.file = path.join(dir, "state.json");
    this.images = path.join(dir, "images");
    fs.mkdirSync(this.images, { recursive: true });
    this.state = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, "utf8")) : { days: {}, reports: {}, latest: null };
  }

  // Gộp file mới vào lịch sử, để lần sau tự có số tuần trước / tháng trước.
  add(parsed) {
    let report;
    if (parsed.kind === "daily") {
      const { days } = this.state;
      for (const d in parsed.days) days[d] = { ...days[d], ...parsed.days[d] };
      const newest = Object.keys(days).sort().at(-1);
      for (const d in days) if (d < shiftDate(newest, -KEEP_DAYS)) delete days[d];
      report = dailyReport(days, Object.keys(parsed.days).sort().at(-1));
    } else report = { unit: parsed.unit, date: parsed.date, rows: parsed.rows };
    const entry = { report, updatedAt: nowVN() };
    this.state.reports[report.unit] = entry;
    this.state.latest = report.unit;
    const tmp = this.file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(this.state));
    fs.renameSync(tmp, this.file);
    return entry;
  }

  latest() { return this.state.reports[this.state.latest] ?? null; }

  // Tên ảnh ngẫu nhiên 128 bit; ảnh tự xoá sau 7 ngày.
  saveImage(buffer) {
    for (const f of fs.readdirSync(this.images)) {
      const p = path.join(this.images, f);
      if (Date.now() - fs.statSync(p).mtimeMs > IMAGE_TTL) fs.unlinkSync(p);
    }
    const name = crypto.randomBytes(16).toString("hex") + ".png";
    fs.writeFileSync(path.join(this.images, name), buffer);
    return name;
  }
}
