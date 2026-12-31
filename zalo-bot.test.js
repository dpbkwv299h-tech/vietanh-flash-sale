import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import pg from "pg";
import express from "express";
import { dueSlots, splitText, checkPost } from "./zalo-bot.js";

const post = { startDate: "2026-12-30", endDate: "2026-12-31", times: ["07:00", "23:50"], updatedAt: "2026-12-01T00:00:00Z" };
const at = s => new Date(s + "+07:00");

test("lịch gửi theo giờ Việt Nam", () => {
  assert.deepEqual(dueSlots(post, at("2026-12-31T06:59:59")), []);
  assert.deepEqual(dueSlots(post, at("2026-12-31T07:00:00")), ["2026-12-31 07:00"]);
  assert.deepEqual(dueSlots(post, at("2026-12-31T07:31:00")), []);
  assert.deepEqual(dueSlots(post, at("2027-01-01T00:05:00")), ["2026-12-31 23:50"]);
  assert.deepEqual(dueSlots(post, at("2027-01-01T07:00:00")), []);
  assert.deepEqual(dueSlots({ ...post, updatedAt: at("2026-12-31T07:10:00") }, at("2026-12-31T07:11:00")), []);
});

test("chia tin dài không mất chữ", () => {
  const parts = splitText(Array(300).fill("🔥 Gà dai 55.000đ").join("\n"));
  assert.ok(parts.length > 1 && parts.every(p => p.length <= 2000));
  assert.equal(parts.join("\n"), Array(300).fill("🔥 Gà dai 55.000đ").join("\n"));
  assert.ok(splitText("a" + "🔥".repeat(1500)).every(p => p.isWellFormed()));
});

test("kiểm tra bài", () => {
  const ok = { title: "a", content: "b", startDate: "2026-12-31", endDate: "2026-12-31", times: ["07:00"] };
  assert.equal(checkPost(ok).layout, "text_first");
  for (const bad of [{ times: ["25:00"] }, { endDate: "2026-12-30" }, { startDate: "2026-02-31" }, { imageBase64: "aGVsbG8=" }, { content: " " }])
    assert.throws(() => checkPost({ ...ok, ...bad }));
});

// Cần Postgres trống: TEST_DATABASE_URL=postgres://... npm test
test("gửi thật qua Zalo giả lập", { skip: !process.env.TEST_DATABASE_URL }, async t => {
  const calls = [];
  let failPhoto = false, limited = 0;
  const fake = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const method = req.url.split("/").pop();
    const body = /json/.test(req.headers["content-type"]) ? JSON.parse(raw)
      : Object.fromEntries(await new Response(raw, { headers: { "content-type": req.headers["content-type"] } }).formData());
    calls.push({ url: req.url, method, body });
    const reply = o => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); };
    if (limited-- > 0) return reply({ ok: false, error_code: 429, description: "limit" });
    if (failPhoto && method === "sendPhoto") return reply({ ok: false, error_code: 400, description: "bad photo" });
    reply({ ok: true, result: method === "getMe" ? { display_name: "Bot BHX" } : { message_id: "1" } });
  });
  await new Promise(r => fake.listen(0, r));
  process.env.ZALO_API_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.ZALO_BOT_TOKEN = "1:abc";
  const { createZaloBot } = await import("./zalo-bot.js?fake");
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const fs = await import("node:fs");
  await pool.query("DROP TABLE IF EXISTS zalo_sends,zalo_posts,zalo_groups,orders,products CASCADE");
  for (const f of ["001_init", "002_zalo_bot"]) await pool.query(fs.readFileSync(`migrations/${f}.sql`, "utf8"));
  const bot = createZaloBot(pool, (req, res, next) => req.get("x-admin-key") === "k" ? next() : res.status(401).json({}));
  const app = express().use(bot.router);
  const server = await new Promise(r => { const s = app.listen(0, () => r(s)); });
  t.after(async () => { server.close(); fake.close(); fake.closeAllConnections(); server.closeAllConnections(); await pool.end(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, method = "GET", body, headers = { "x-admin-key": "k" }) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", ...headers }, body: body && JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  };

  assert.equal((await call("/api/zalo", "GET", undefined, {})).status, 401);
  assert.equal((await call("/api/zalo/connect", "POST", { origin: "http://x.vn" })).status, 400);
  assert.equal((await call("/api/zalo/connect", "POST", { origin: "https://x.vn" })).data.name, "Bot BHX");
  const hook = calls.at(-1).body;
  assert.equal(hook.url, "https://x.vn/zalo/webhook");
  assert.ok(calls.at(-1).url.startsWith("/bot1:abc/"));

  const update = { event_name: "message.text.received", message: { chat: { id: "g1", chat_type: "GROUP" }, from: { display_name: "An" }, text: "@bot" } };
  assert.equal((await call("/zalo/webhook", "POST", update, { "x-bot-api-secret-token": "sai" })).status, 401);
  for (const u of [update, { ok: true, result: update }]) assert.equal((await call("/zalo/webhook", "POST", u, { "x-bot-api-secret-token": hook.secret_token })).status, 200);
  await new Promise(r => setTimeout(r, 200));
  assert.equal(calls.filter(c => c.method === "sendMessage").length, 1); // chỉ chào một lần

  // Ảnh lớn hơn 100kb để chắc không vướng giới hạn mặc định của Express
  const image = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300_000, 7)]);
  const now = new Date(Math.floor(Date.now() / 60000) * 60000);
  const { vnDay } = await import("./zalo-bot.js");
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }).format(now);
  const body = { title: "KM", content: "Ưu đãi:\n{ctkm}", startDate: vnDay(now), endDate: vnDay(now), times: [time], imageBase64: image.toString("base64") };
  const created = await call("/api/zalo/posts", "POST", body);
  assert.equal(created.status, 201);
  await pool.query("INSERT INTO products(id,name,emoji,old_price,price,stock) VALUES('A','Gà','🍗',110000,55000,5),('B','Hết hàng','x',1,1,0)");

  calls.length = 0;
  await bot.tick(now);
  assert.equal(calls.length, 0, "nhóm chưa bật thì không gửi");
  await call("/api/zalo/groups", "PATCH", { chatId: "g1", enabled: true });
  limited = 1;
  await bot.tick(now); await bot.tick(now);
  assert.deepEqual(calls.map(c => c.method), ["sendMessage", "sendMessage", "sendPhoto"]); // lần đầu bị 429
  assert.equal(calls[1].body.text, "Ưu đãi:\n🍗 Gà: 55.000đ (giá gốc 110.000đ)");
  assert.equal(calls[2].body.chat_id, "g1");
  assert.deepEqual(Buffer.from(await calls[2].body.photo.arrayBuffer()), image);

  // Sửa bài không kèm ảnh thì giữ ảnh cũ; gửi tay kiểu 1 tin
  const { imageBase64, ...noImage } = body;
  const put = await call(`/api/zalo/posts/${created.data.id}`, "PUT", { ...noImage, layout: "caption", content: "Chào" });
  assert.equal(put.data.hasImage, true);
  calls.length = 0; failPhoto = true;
  assert.equal((await call(`/api/zalo/posts/${created.data.id}/send`, "POST", {})).status, 202);
  await new Promise(r => setTimeout(r, 500));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.caption, "Chào");
  const { data } = await call("/api/zalo");
  assert.deepEqual(data.sends.map(s => s.status), ["failed", "sent"]);
  assert.match(data.sends[0].error, /400: bad photo/);
  assert.equal((await call(`/api/zalo/posts/${created.data.id}`, "PUT", { ...noImage, removeImage: true })).data.hasImage, false);
});
