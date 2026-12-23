import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { parseExcel, FormatError } from "../src/excel.js";
import { totals, summaryText, detailText } from "../src/report.js";
import { renderPages } from "../src/render.js";
import { Store } from "../src/store.js";
import { Bot } from "../src/bot.js";
import { createServer } from "../src/server.js";

// Toàn bộ số liệu ở đây là số giả.
async function xlsx(rows) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Sheet1").addRows(rows);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const HEAD = ["Ngày", "Mã siêu thị", "Tên siêu thị", "Doanh thu offline đã VAT", "Doanh thu offline", "Doanh thu Online", "Tổng số bill", "Tổng số bill online"];
const daily = () => xlsx([HEAD,
  [new Date("2026-03-11T00:00:00Z"), 1, "BHX_HCM_AAA - 12 Đường Một", 999, 90e6, 10e6, 900, 100],
  ["11/03/2026", 2, "BHX_HCM_BBB - 34 Đường Hai", 999, "50,000,000", 0, 500, 0],
  ["10/03/2026", 1, "BHX_HCM_AAA - 12 Đường Một", 999, 80e6, 0, 1000, 0],
  ["04/03/2026", 1, "BHX_HCM_AAA - 12 Đường Một", 999, 125e6, 0, 1000, 0],
  ["04/03/2026", 2, "BHX_HCM_BBB - 34 Đường Hai", 999, 40e6, 0, 400, 0]]);
const summary = (date = "Ngày 11/03/2026") => xlsx([[`BÁO CÁO HOÀN THÀNH DOANH THU THEO RSM (Thứ 4 ${date})`],
  ["QLTP", "Doanh thu Thứ 4 cùng tuần tháng trước", "Doanh thu Thứ 4 cùng tuần trước", "Doanh thu hôm nay",
    "Tỉ lệ hoàn thành doanh thu cùng tuần tháng trước", "Tỉ lệ hoàn thành doanh thu so với cùng thứ tuần trước",
    "Số lượt bill Thứ 4 cùng tuần tháng trước", "Số lượt bill Thứ 4 tuần trước", "Số lượt bill hôm nay",
    "Tỉ lệ hoàn thành cùng tuần tháng trước lượt bill", "Giá trị trung bình bill hôm nay"],
  ["Tổng", 300, 400, 330, 1.1, 0.8, 30, 40, 33, 1.1, 10],
  ["BHX_QLTP - Nguyễn A-11111", 100, 200, 110, 1.1, 0.55, 10, 20, 11, 1.1, 10],
  ["BHX_QLTP - Trần B-22222", 200, 200, 220, 1.1, 1.1, 20, 20, 22, 1.1, 10]]);

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "t-")); t.after(() => fs.rmSync(d, { recursive: true })); return d; };

test("file theo siêu thị: cộng offline + online, bỏ cột đã VAT, so đúng kỳ", async t => {
  const { report } = new Store(tmp(t)).add(await parseExcel(await daily()));
  assert.equal(report.date, "2026-03-11");
  const a = report.rows.find(r => r.name === "12 Đường Một");
  assert.deepEqual(a.today, { rev: 100e6, bill: 1000 });
  assert.equal(a.day.rev, 80e6);
  assert.equal(a.week.rev, 125e6);
  assert.deepEqual(totals(report).today, { rev: 150e6, bill: 1500 });
  const s = summaryText(report, "x");
  assert.match(s, /So tuần trước: 90,9% \(-15,0tr\)/);
  assert.match(s, /12 Đường Một: -25,0tr \(80,0%\)/);
});

test("lịch sử được giữ qua lần khởi động lại và file gửi lại không cộng đôi", async t => {
  const dir = tmp(t);
  new Store(dir).add(await parseExcel(await daily()));
  const { report } = new Store(dir).add(await parseExcel(await daily()));
  assert.equal(totals(report).today.rev, 150e6);
  assert.equal(new Store(dir).latest().report.rows.length, 2);
});

test("bảng tổng hợp QLTP: đúng cột, không cộng dòng Tổng", async () => {
  const p = await parseExcel(await summary());
  assert.equal(p.unit, "QLTP"); assert.equal(p.date, "2026-03-11");
  assert.deepEqual(p.rows[0], { name: "Nguyễn A", today: { rev: 110, bill: 11 }, week: { rev: 200, bill: 20 }, month: { rev: 100, bill: 10 } });
  assert.deepEqual(totals(p).today, { rev: 330, bill: 33 });
});

test("file lạ, file hỏng, thiếu ngày đều báo lỗi rõ", async () => {
  await assert.rejects(parseExcel(await xlsx([["a", "b"], [1, 2]])), FormatError);
  await assert.rejects(parseExcel(Buffer.from("không phải excel")), FormatError);
  await assert.rejects(parseExcel(await summary("")), /không ghi ngày/);
});

test("tra cứu không dấu", async () => {
  const p = await parseExcel(await summary());
  assert.match(detailText(p, "nguyen a"), /Nguyễn A[\s\S]*DT 55,0%/);
  assert.match(detailText(p, "zzz"), /Không tìm thấy/);
});

test("chia trang ảnh, tối đa 4", () => {
  const rows = n => Array.from({ length: n }, (_, i) => ({ name: `ST ${i}`, today: { rev: 1e6 * i, bill: i } }));
  assert.equal(renderPages({ unit: "Siêu thị", date: "2026-03-11", rows: rows(31) }, "x").length, 2);
  assert.equal(renderPages({ unit: "Siêu thị", date: "2026-03-11", rows: rows(200) }, "x").length, 4);
});

function setup(t, opts = {}) {
  const sent = [], store = new Store(tmp(t));
  const line = {
    reply: async (_, m) => { sent.push({ via: "reply", m }); },
    push: async (to, m) => { sent.push({ via: "push", to, m }); },
    download: async () => (opts.file ?? daily)()
  };
  const bot = new Bot({ store, line, publicUrl: "https://bot.test", adminIds: ["Uadmin"], allowedIds: ["Gok"], ...opts });
  let n = 0;
  const ev = (message, source) => ({ type: "message", webhookEventId: `e${n++}`, replyToken: "r", message, source });
  const say = (text, source) => ev({ type: "text", text }, source);
  const file = source => ev({ type: "file", id: "1", fileName: "dt.xlsx" }, source);
  return { sent, store, bot, say, file };
}
const admin = { type: "user", userId: "Uadmin" }, group = u => ({ type: "group", groupId: "Gok", userId: u });

test("admin gửi file, nhóm được cấp quyền xem được, không trả lời trùng", async t => {
  const { sent, bot, say, file } = setup(t, { pushIds: ["Gok"] });
  const e = file(admin);
  await bot.handle(e); await bot.handle(e);
  assert.deepEqual(sent.map(s => s.via), ["reply", "push"]);
  assert.equal(sent[0].m[1].type, "image");
  await bot.handle(say("/báocáo", group("Ux")));
  assert.equal(sent.at(-1).m.length, 2);
  await bot.handle(say("chào mọi người", group("Ux")));
  assert.equal(sent.length, 3);
});

test("người lạ, nhóm lạ và người không phải admin không lấy hay sửa được số", async t => {
  const { sent, store, bot, say, file } = setup(t);
  await bot.handle(file(admin)); sent.length = 0;
  const before = store.latest();
  await bot.handle(say("/baocao", { type: "user", userId: "Ula" }));
  await bot.handle(say("/st mot", { type: "group", groupId: "Gla", userId: "Uadmin" }));
  await bot.handle(file(group("Ux")));
  assert.equal(sent.length, 0);
  assert.equal(store.latest(), before);
  await bot.handle(say("/id", { type: "user", userId: "Ula" }));
  assert.match(sent[0].m[0].text, /Ula/);
});

test("file Excel lạ trong nhóm bị bỏ qua, ở chat riêng thì báo lỗi", async t => {
  const { sent, bot, file } = setup(t, { file: () => xlsx([["a"]]) });
  await bot.handle(file(group("Uadmin")));
  assert.equal(sent.length, 0);
  await bot.handle(file(admin));
  assert.match(sent[0].m[0].text, /Không nhận ra/);
});

test("webhook: sai chữ ký bị từ chối, đúng thì xử lý; ảnh tải được", async t => {
  const { sent, store, bot, say } = setup(t);
  const server = createServer({ bot, store, secret: "bimat" }).listen(0);
  t.after(() => server.close());
  await new Promise(r => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const body = JSON.stringify({ events: [say("/id", admin)] });
  const post = sig => fetch(base + "/webhook", { method: "POST", body, headers: { "x-line-signature": sig } });
  assert.equal((await post("sai")).status, 401);
  assert.equal(sent.length, 0);
  assert.equal((await post(crypto.createHmac("sha256", "bimat").update(body).digest("base64"))).status, 200);
  await new Promise(r => setTimeout(r, 50));
  assert.equal(sent.length, 1);
  const img = await fetch(`${base}/images/${store.saveImage(Buffer.from("png"))}`);
  assert.equal(img.headers.get("content-type"), "image/png");
  assert.equal((await fetch(base + "/images/..%2fstate.json")).status, 404);
});
