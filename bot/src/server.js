import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Bot } from "./bot.js";
import { Store } from "./store.js";
import { LineClient, validSignature } from "./line.js";

export function createServer({ bot, store, secret }) {
  return http.createServer(async (req, res) => {
    const end = (code, body = "") => { res.writeHead(code); res.end(body); };
    try {
      const { pathname } = new URL(req.url, "http://x");
      if (req.method === "GET" && pathname === "/health") return end(200, "ok");
      const image = pathname.match(/^\/images\/([0-9a-f]{32}\.png)$/);
      if (req.method === "GET" && image) {
        const file = path.join(store.images, image[1]);
        if (!fs.existsSync(file)) return end(404);
        res.writeHead(200, { "content-type": "image/png", "x-robots-tag": "noindex" });
        return res.end(fs.readFileSync(file));
      }
      if (req.method !== "POST" || pathname !== "/webhook") return end(404);
      const chunks = []; let size = 0;
      for await (const c of req) {
        if ((size += c.length) > 1e6) return end(413);
        chunks.push(c);
      }
      const raw = Buffer.concat(chunks);
      if (!validSignature(secret, raw, req.headers["x-line-signature"])) return end(401);
      const { events = [] } = JSON.parse(raw);
      end(200); // trả lời LINE ngay, xử lý sau
      for (const e of events) bot.handle(e).catch(err => console.error("Lỗi xử lý sự kiện:", err));
    } catch (e) {
      console.error(e);
      if (!res.headersSent) end(500);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (fs.existsSync(".env")) process.loadEnvFile(".env");
  const env = process.env;
  const missing = ["LINE_CHANNEL_SECRET", "LINE_CHANNEL_ACCESS_TOKEN", "PUBLIC_URL"].filter(k => !env[k]);
  if (missing.length) { console.error("Thiếu cấu hình:", missing.join(", ")); process.exit(1); }
  const ids = s => (s ?? "").split(",").map(x => x.trim()).filter(Boolean);
  const store = new Store(env.DATA_DIR || "./data");
  const bot = new Bot({
    store, line: new LineClient(env.LINE_CHANNEL_ACCESS_TOKEN), publicUrl: env.PUBLIC_URL.replace(/\/+$/, ""),
    adminIds: ids(env.ADMIN_IDS), allowedIds: ids(env.ALLOWED_IDS), pushIds: ids(env.PUSH_IDS)
  });
  const port = env.PORT || 3000;
  createServer({ bot, store, secret: env.LINE_CHANNEL_SECRET }).listen(port, () => console.log(`Bot chạy ở cổng ${port}`));
}
