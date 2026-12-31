import crypto from "crypto";
import express from "express";
import fs from "fs";

const API = (process.env.ZALO_API_URL || "https://bot-api.zaloplatforms.com").replace(/\/+$/, "");
const MAX_TEXT = 2000;               // giới hạn ký tự một tin của Zalo
const MAX_IMAGE = 5 * 1024 * 1024;
const LATE_MS = 30 * 60 * 1000;      // server khởi động lại: gửi bù nếu trễ không quá 30 phút
const DAY_MS = 24 * 60 * 60 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const token = () => (process.env.ZALO_BOT_TOKEN || "").trim();
// Mã bí mật webhook suy ra từ token nên không cần thêm biến môi trường
const webhookSecret = () => crypto.createHmac("sha256", token()).update("zalo-webhook").digest("hex");

/* ---------- Hàm thuần ---------- */

export function vnDay(date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

// Các khung giờ của bài đã đến hạn mà chưa quá trễ.
export function dueSlots(post, now = new Date()) {
  const due = [];
  for (const day of [vnDay(new Date(now - DAY_MS)), vnDay(now)]) {
    if (day < post.startDate || day > post.endDate) continue;
    for (const time of post.times) {
      const at = Date.parse(`${day}T${time}:00+07:00`);
      const late = now - at;
      if (late < 0 || late > LATE_MS) continue;
      // Bài vừa tạo/sửa sau khung giờ này thì chờ khung giờ kế tiếp
      if (new Date(post.updatedAt) - at >= 60_000) continue;
      due.push(`${day} ${time}`);
    }
  }
  return due;
}

export function splitText(text, max = MAX_TEXT) {
  const out = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n", max);
    if (cut < max / 2) cut = rest.lastIndexOf(" ", max);
    if (cut < max / 2) {
      cut = max;
      if (/[\uD800-\uDBFF]/.test(rest[cut - 1])) cut--; // không cắt đôi emoji
    }
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export function imageMime(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  return null;
}

const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

export function checkPost(b = {}) {
  const p = {
    title: String(b.title || "").trim(),
    content: String(b.content || "").trim(),
    layout: b.layout === "caption" ? "caption" : "text_first",
    startDate: String(b.startDate || ""),
    endDate: String(b.endDate || ""),
    times: [...new Set((Array.isArray(b.times) ? b.times : []).map(t => String(t).trim()))].sort(),
    active: b.active !== false
  };
  if (!p.title || !p.content) throw new Error("Thiếu tên bài hoặc nội dung.");
  if (!isDay(p.startDate) || !isDay(p.endDate)) throw new Error("Ngày bắt đầu/kết thúc chưa hợp lệ.");
  if (p.endDate < p.startDate) throw new Error("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
  if (!p.times.every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new Error("Giờ gửi phải có dạng 08:00.");
  if (b.imageBase64) {
    p.image = Buffer.from(String(b.imageBase64), "base64");
    if (p.image.length > MAX_IMAGE) throw new Error("Ảnh lớn hơn 5MB.");
    p.imageMime = imageMime(p.image);
    if (!p.imageMime) throw new Error("Chỉ nhận ảnh JPG hoặc PNG.");
  }
  return p;
}

/* ---------- Gọi Zalo ---------- */

async function zalo(method, body, timeout = 60_000) {
  if (!token()) throw new Error("ZALO_BOT_TOKEN chưa cấu hình");
  for (let attempt = 1; ; attempt++) {
    const form = body instanceof FormData;
    let r;
    try {
      r = await fetch(`${API}/bot${token()}/${method}`, {
        method: "POST",
        headers: form ? {} : { "Content-Type": "application/json" },
        body: form ? body : JSON.stringify(body || {}),
        signal: AbortSignal.timeout(timeout)
      });
    } catch (e) {
      // Không gửi lại: tin có thể đã tới nhóm
      throw new Error(e.name === "TimeoutError" ? "Zalo không trả lời kịp, kiểm tra nhóm trước khi gửi lại" : "Không kết nối được Zalo");
    }
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.ok) return data.result;
    const code = data.error_code || r.status;
    if (code === 429 && attempt < 3) { await sleep(attempt * 5000); continue; }
    throw new Error(`Zalo báo lỗi ${code}: ${data.description || "không rõ"}`);
  }
}

const sendText = (chatId, text) => zalo("sendMessage", { chat_id: chatId, text });

function sendPhoto(chatId, post, caption) {
  const form = new FormData();
  form.set("chat_id", chatId);
  if (caption) form.set("caption", caption);
  form.set("photo", new Blob([post.image], { type: post.imageMime }), post.imageMime === "image/png" ? "khuyen-mai.png" : "khuyen-mai.jpg");
  return zalo("sendPhoto", form, 120_000);
}

async function deliver(chatId, post, text) {
  if (post.image && post.layout === "caption" && text.length <= MAX_TEXT) return sendPhoto(chatId, post, text);
  for (const part of splitText(text)) await sendText(chatId, part);
  if (post.image) {
    try { await sendPhoto(chatId, post); }
    catch (e) { throw new Error(`Đã gửi chữ nhưng ảnh lỗi. ${e.message}`); }
  }
}

/* ---------- Bot ---------- */

const POST = `id,title,content,layout,start_date::text AS "startDate",end_date::text AS "endDate",times,active,updated_at AS "updatedAt",image IS NOT NULL AS "hasImage"`;

export function createZaloBot(pool, admin) {
  // {ctkm} trong nội dung được thay bằng sản phẩm Flash Sale đang chạy
  async function render(content) {
    if (!content.includes("{ctkm}")) return content;
    const { rows } = await pool.query(`SELECT emoji,name,old_price,price,promo_text FROM products
      WHERE active AND stock>0 AND (promo_start IS NULL OR promo_start<=NOW()) AND (promo_end IS NULL OR promo_end>=NOW()) ORDER BY id`);
    if (!rows.length) throw new Error("Không có sản phẩm Flash Sale nào đang chạy để điền vào {ctkm}");
    const money = n => new Intl.NumberFormat("vi-VN").format(Number(n)) + "đ";
    const list = rows.map(p => `${p.emoji} ${p.name}: ${p.promo_text || money(p.price)}` +
      (Number(p.old_price) > Number(p.price) ? ` (giá gốc ${money(p.old_price)})` : "")).join("\n");
    return content.replaceAll("{ctkm}", () => list);
  }

  // Giữ chỗ trước khi gửi, nhờ đó hai tiến trình không gửi trùng.
  async function claim(postId, slot, chatId = null) {
    const { rows } = await pool.query(`INSERT INTO zalo_sends(post_id,chat_id,slot)
      SELECT $1,chat_id,$2 FROM zalo_groups WHERE CASE WHEN $3::text IS NULL THEN enabled ELSE chat_id=$3 END
      ON CONFLICT DO NOTHING RETURNING id,chat_id AS "chatId"`, [postId, slot, chatId]);
    return rows;
  }

  async function sendClaims(postId, claims) {
    if (!claims.length) return;
    let post, text, fatal;
    try {
      post = (await pool.query(`SELECT content,layout,image,image_mime AS "imageMime" FROM zalo_posts WHERE id=$1`, [postId])).rows[0];
      if (!post) return;
      text = await render(post.content);
    } catch (e) { fatal = e; }
    for (const c of claims) {
      let error = "";
      try { if (fatal) throw fatal; await deliver(c.chatId, post, text); }
      catch (e) { error = e.message; console.error(`Zalo: bài ${postId} lỗi:`, error); }
      await pool.query(`UPDATE zalo_sends SET status=$1,error=$2 WHERE id=$3`, [error ? "failed" : "sent", error, c.id]);
      if (!fatal) await sleep(1000);
    }
  }

  let running = false;
  async function tick(now = new Date()) {
    if (running) return;
    running = true;
    try {
      const { rows } = await pool.query(`SELECT ${POST} FROM zalo_posts WHERE active`);
      for (const post of rows)
        for (const slot of dueSlots(post, now)) await sendClaims(post.id, await claim(post.id, slot));
    } catch (e) { console.error("Zalo scheduler:", e.message); }
    finally { running = false; }
  }

  const router = express.Router();
  const wrap = fn => (req, res) => fn(req, res).catch(e => res.status(400).json({ error: e.message }));

  router.post("/zalo/webhook", (req, res, next) => {
    const got = Buffer.from(req.get("x-bot-api-secret-token") || "");
    const want = Buffer.from(webhookSecret());
    if (!token() || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(401).json({ error: "Unauthorized" });
    next();
  }, express.json({ limit: "1mb" }), async (req, res) => {
    const message = (req.body?.result || req.body)?.message;
    const chat = message?.chat;
    if (!chat?.id) return res.json({ ok: true });
    try {
      const type = String(chat.chat_type || "").toUpperCase() === "GROUP" ? "GROUP" : "PRIVATE";
      const from = message.from?.display_name || "";
      const name = (type === "GROUP" ? `Nhóm mới${from ? ` (${from} nhắn)` : ""}` : from || "Chat riêng").slice(0, 100);
      const { rowCount } = await pool.query(`INSERT INTO zalo_groups(chat_id,chat_type,name) VALUES($1,$2,$3) ON CONFLICT DO NOTHING`, [String(chat.id), type, name]);
      res.json({ ok: true });
      if (rowCount) await sendText(String(chat.id), "✅ Bot đã nhận ra cuộc trò chuyện này. Vào trang Admin để đặt tên và bật nhận tin khuyến mãi.");
    } catch (e) {
      console.error("Zalo webhook:", e.message);
      if (!res.headersSent) res.status(500).json({ error: "Lỗi lưu nhóm" });
    }
  });

  const api = express.Router();
  api.use(admin, express.json({ limit: "8mb" }));

  api.get("/", wrap(async (_, res) => {
    const [posts, groups, sends] = await Promise.all([
      pool.query(`SELECT ${POST} FROM zalo_posts ORDER BY id DESC`),
      pool.query(`SELECT chat_id AS "chatId",chat_type AS "chatType",name,enabled FROM zalo_groups ORDER BY created_at`),
      pool.query(`SELECT s.slot,s.status,s.error,p.title,g.name AS "group" FROM zalo_sends s JOIN zalo_posts p ON p.id=s.post_id JOIN zalo_groups g USING(chat_id) ORDER BY s.id DESC LIMIT 30`)
    ]);
    res.json({ configured: !!token(), posts: posts.rows, groups: groups.rows, sends: sends.rows });
  }));

  api.post("/connect", wrap(async (req, res) => {
    const url = new URL("/zalo/webhook", process.env.PUBLIC_URL || req.body?.origin);
    if (url.protocol !== "https:") throw new Error("Zalo chỉ nhận địa chỉ https. Hãy mở Admin bằng tên miền Railway.");
    const bot = await zalo("getMe");
    await zalo("setWebhook", { url: url.href, secret_token: webhookSecret() });
    res.json({ name: bot?.display_name || bot?.account_name || "bot", canJoinGroups: bot?.can_join_groups });
  }));

  api.post("/posts", wrap(async (req, res) => {
    const p = checkPost(req.body);
    const { rows } = await pool.query(`INSERT INTO zalo_posts(title,content,layout,start_date,end_date,times,active,image,image_mime)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${POST}`,
      [p.title, p.content, p.layout, p.startDate, p.endDate, p.times, p.active, p.image || null, p.imageMime || null]);
    res.status(201).json(rows[0]);
  }));

  api.put("/posts/:id", wrap(async (req, res) => {
    const p = checkPost(req.body);
    const { rows } = await pool.query(`UPDATE zalo_posts SET title=$1,content=$2,layout=$3,start_date=$4,end_date=$5,times=$6,active=$7,
      image=CASE WHEN $10 THEN NULL ELSE COALESCE($8,image) END,image_mime=CASE WHEN $10 THEN NULL ELSE COALESCE($9,image_mime) END,updated_at=NOW()
      WHERE id=$11 RETURNING ${POST}`,
      [p.title, p.content, p.layout, p.startDate, p.endDate, p.times, p.active, p.image || null, p.imageMime || null, !p.image && req.body.removeImage === true, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "Không tìm thấy bài" });
    res.json(rows[0]);
  }));

  api.delete("/posts/:id", wrap(async (req, res) => {
    await pool.query(`DELETE FROM zalo_posts WHERE id=$1`, [req.params.id]);
    res.json({ success: true });
  }));

  api.get("/posts/:id/image", wrap(async (req, res) => {
    const { rows } = await pool.query(`SELECT image,image_mime FROM zalo_posts WHERE id=$1`, [req.params.id]);
    if (!rows[0]?.image) return res.status(404).json({ error: "Bài không có ảnh" });
    res.type(rows[0].image_mime).send(rows[0].image);
  }));

  // Không có chatId: gửi mọi nhóm đang bật. Có chatId: gửi thử một nơi.
  api.post("/posts/:id/send", wrap(async (req, res) => {
    if (!token()) throw new Error("ZALO_BOT_TOKEN chưa cấu hình");
    const claims = await claim(req.params.id, `Gửi tay ${new Date().toISOString()}`, req.body?.chatId || null);
    if (!claims.length) throw new Error("Chưa có nhóm nào được bật.");
    res.status(202).json({ groups: claims.length });
    sendClaims(req.params.id, claims).catch(e => console.error("Zalo gửi tay:", e.message));
  }));

  api.patch("/groups", wrap(async (req, res) => {
    const { chatId, name, enabled } = req.body || {};
    const { rowCount } = await pool.query(`UPDATE zalo_groups SET name=COALESCE($2,name),enabled=COALESCE($3,enabled) WHERE chat_id=$1`,
      [String(chatId), name === undefined ? null : String(name).trim().slice(0, 100), typeof enabled === "boolean" ? enabled : null]);
    if (!rowCount) return res.status(404).json({ error: "Không tìm thấy nhóm" });
    res.json({ success: true });
  }));

  router.use("/api/zalo", api);
  router.use((err, req, res, next) => {
    if (!/^\/(api\/zalo|zalo\/)/.test(req.path)) return next(err);
    res.status(err.status || 500).json({ error: err.type === "entity.too.large" ? "Ảnh quá lớn." : "Yêu cầu không hợp lệ." });
  });

  async function start() {
    try {
      await pool.query(fs.readFileSync(new URL("./migrations/002_zalo_bot.sql", import.meta.url), "utf8"));
    } catch (e) { console.error("Zalo: chưa tạo được bảng, thử lại sau 30 giây:", e.message); setTimeout(start, 30_000); return; }
    if (!token()) return console.log("Zalo bot tắt: chưa có ZALO_BOT_TOKEN");
    console.log("Zalo bot đang chạy lịch gửi");
    tick();
    setInterval(tick, 20_000);
  }

  return { router, start, tick };
}
