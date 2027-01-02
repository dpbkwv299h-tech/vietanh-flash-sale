import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import * as V from "./viec.js";
import { bot, ketNoi, nhanTin, guiTin, nhacHan, gomSot, thuTinSang } from "./bot.js";
import * as K from "./kho-anh.js";
import * as L from "./lap.js";
import * as M from "./khuyen-mai.js";
import { coBot } from "./zalo.js";
import { boDau } from "./lenh.js";
const { pool, tx, Loi } = V;

const KHOA = process.env.SETUP_KEY || "";
if (KHOA.length < 12) { console.error("Cần biến SETUP_KEY dài ít nhất 12 ký tự."); process.exit(1); }
const bam = s => crypto.createHash("sha256").update(String(s)).digest("hex");
const bangNhau = (a, b) => crypto.timingSafeEqual(Buffer.from(bam(a)), Buffer.from(bam(b)));
const webhookKey = crypto.createHmac("sha256", KHOA).update("zalo-webhook").digest("hex");
const PROD = process.env.NODE_ENV === "production";

const app = express();
app.set("trust proxy", 1).disable("x-powered-by");
app.use((_, res, next) => { res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" }); next(); });
app.get("/health", async (_, res) => { await pool.query("SELECT 1"); res.json({ ok: true }); });
app.use(express.static(new URL("./public", import.meta.url).pathname, { setHeaders: r => r.set("Cache-Control", "no-cache") }));

// Ảnh khuyến mãi để công khai cho Zalo tải và khách xem.
app.get("/km/:ma.jpg", async (req, res) => {
  const a = await M.anhCongKhai(req.params.ma); if (!a) return res.sendStatus(404);
  res.set({ "Content-Type": a.loai, "Cache-Control": "public, max-age=86400" }).send(a.anh);
});

app.post("/zalo/webhook", express.json({ limit: "200kb" }), async (req, res) => {
  if (!bangNhau(req.get("x-bot-api-secret-token") || "", webhookKey)) return res.sendStatus(403);
  res.json({ ok: true });
  try { await nhanTin(req.body); await guiTin(); } catch (e) { console.error("Webhook:", e.message); }
});

const thu = new Map();
const hanMuc = (req, _res, next) => {
  const n = Date.now(), t = thu.get(req.ip); if (thu.size > 5000) thu.clear();
  if (!t || t.het < n) thu.set(req.ip, { n: 1, het: n + 9e5 }); else if (++t.n > 30) throw new Loi("Thử quá nhiều lần, đợi 15 phút.", 429);
  next();
};
const cookie = req => (req.headers.cookie || "").split(/;\s*/).find(x => x.startsWith("phien="))?.slice(6);
async function moPhien(c, res, id) {
  const ma = crypto.randomBytes(32).toString("hex");
  await c.query("INSERT INTO phien VALUES($1,$2,now()+interval '180 days')", [bam(ma), id]);
  res.cookie("phien", ma, { httpOnly: true, secure: PROD, sameSite: "lax", maxAge: 180 * 864e5 });
}
const json = express.json({ limit: "100kb" });
// Cổng cho trợ lý đặt bài khuyến mãi. Biến TRO_LY_BAM giữ băm của mã, bỏ biến này là tắt cổng.
const BAM_TL = process.env.TRO_LY_BAM || "", troLy = (req, _res, next) => {
  if (!/^[0-9a-f]{64}$/.test(BAM_TL)) throw new Loi("Không có địa chỉ này.", 404);
  if (!bangNhau(bam(req.get("x-tro-ly") || ""), BAM_TL)) return hanMuc(req, _res, () => { throw new Loi("Mã không đúng.", 401); });
  next();
};
app.get("/tro-ly/km", troLy, async (_req, res) => res.json(await tx(c => M.troLyXem(c))));
app.post("/tro-ly/km", troLy, express.json({ limit: "12mb" }), async (req, res) => res.json(await tx(c => M.troLyThem(c, req.body ?? {}))));
app.post("/tro-ly/km/:id/dung", troLy, async (req, res) => { await tx(c => M.troLyDung(c, req.params.id)); res.json({ ok: true }); });
const tenNguoi = async (c, ten, bo = 0) => {
  ten = String(ten ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!ten || ten.length > 40) throw new Loi("Tên cần từ 1 đến 40 ký tự.");
  if ((await c.query("SELECT ten FROM nguoi WHERE hoat_dong AND id<>$1", [bo])).rows.some(r => boDau(r.ten) === boDau(ten))) throw new Loi("Đã có người trùng tên này.");
  return ten;
};
app.get("/api/bat-dau", async (_, res) => res.json({ moi: !(await pool.query("SELECT 1 FROM nguoi LIMIT 1")).rowCount }));
// Lần đầu: tạo quản lý. Về sau: quản lý dùng lại mã này nếu mất liên kết đăng nhập.
app.post("/api/bat-dau", hanMuc, json, async (req, res) => {
  if (!bangNhau(req.body?.ma || "", KHOA)) throw new Loi("Mã thiết lập không đúng.", 401);
  await tx(async c => {
    await c.query("LOCK TABLE nguoi IN SHARE ROW EXCLUSIVE MODE");
    let n = (await c.query("SELECT id FROM nguoi WHERE vai='quan_ly' AND hoat_dong ORDER BY id LIMIT 1")).rows[0];
    if (!n) n = (await c.query("INSERT INTO nguoi(ten,vai) VALUES($1,'quan_ly') RETURNING id", [await tenNguoi(c, req.body.ten)])).rows[0];
    await moPhien(c, res, n.id);
  });
  res.json({ ok: true });
});
app.post("/api/vao", hanMuc, json, async (req, res) => {
  await tx(async c => {
    const n = (await c.query("SELECT id FROM nguoi WHERE ma_vao=$1 AND ma_vao_het>now() AND hoat_dong", [bam(req.body?.ma || "")])).rows[0];
    if (!n) throw new Loi("Liên kết đã hết hạn. Nhờ quản lý gửi liên kết mới.", 401);
    await moPhien(c, res, n.id);
  });
  res.json({ ok: true });
});

const api = express.Router();
app.use("/api", api);
api.use(async (req, _res, next) => {
  const ma = cookie(req);
  req.toi = ma && (await pool.query("SELECT n.* FROM phien p JOIN nguoi n ON n.id=p.nguoi_id WHERE p.ma=$1 AND p.het>now() AND n.hoat_dong", [bam(ma)])).rows[0];
  if (!req.toi) throw new Loi("Bạn cần đăng nhập.", 401);
  next();
});
const ql = (req, _res, next) => { if (req.toi.vai !== "quan_ly") throw new Loi("Chỉ quản lý được làm việc này.", 403); next(); };
const uuid = s => { if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Loi("Không tìm thấy ảnh.", 404); return s; };
const lam = fn => async (req, res) => { const r = await tx(c => fn(c, req)); res.json(r ?? {}); guiTin().catch(e => console.error("Gửi tin:", e.message)); };

api.post("/ra", async (req, res) => { await pool.query("DELETE FROM phien WHERE ma=$1", [bam(cookie(req))]); res.clearCookie("phien").json({}); });
api.get("/du-lieu", async (req, res) => {
  const [n, v] = await Promise.all([
    pool.query("SELECT id, ten, vai, hoat_dong, zalo_id IS NOT NULL AS zalo, zalo_chat IS NOT NULL AS nhan_rieng FROM nguoi ORDER BY id"),
    pool.query(`SELECT v.id, v.ten, v.nguoi_id, v.han, v.trang_thai, v.tien_do, v.buoc, v.vong, v.nop_luc, v.xong_luc, v.lap_id,
      (SELECT count(*)::int FROM anh a WHERE a.viec_id=v.id AND a.vong=v.vong) AS so_anh,
      (SELECT a.id FROM anh a WHERE a.viec_id=v.id AND a.vong=v.vong AND a.du_lieu IS NOT NULL ORDER BY a.luc LIMIT 1) AS anh_bia,
      CASE WHEN v.trang_thai=2 AND $1 THEN (SELECT count(*)::int FROM anh_nghi a WHERE a.viec_id=v.id AND a.vong=v.vong) END AS so_nghi
      FROM viec v WHERE NOT huy AND (trang_thai<3 OR xong_luc>now()-interval '30 days') ORDER BY han`, [req.toi.vai === "quan_ly"])]);
  res.json({ toi: { id: req.toi.id, ten: req.toi.ten, vai: req.toi.vai }, nguoi: n.rows, viec: v.rows });
});
api.get("/viec/:id", async (req, res) => {
  const id = /^\d{1,9}$/.test(req.params.id) ? +req.params.id : 0;
  const v = (await pool.query("SELECT nguoi_id FROM viec WHERE id=$1", [id])).rows[0], rieng = req.toi.vai === "quan_ly" || v?.nguoi_id === req.toi.id;
  const [h, a, g] = await Promise.all([
    pool.query("SELECT l.noi_dung, l.luc, n.ten AS nguoi FROM lich_su l LEFT JOIN nguoi n ON n.id=l.nguoi_id WHERE viec_id=$1 ORDER BY l.id DESC", [id]),
    pool.query("SELECT id, vong, luc, xoa_luc, du_lieu IS NOT NULL AS con FROM anh WHERE viec_id=$1 ORDER BY luc", [id]),
    // Cảnh báo ảnh cũ: chỉ quản lý và người làm việc này thấy.
    pool.query("SELECT * FROM anh_nghi WHERE viec_id=$1 AND $2", [id, rieng])]);
  for (const n of g.rows) { const x = a.rows.find(x => x.id === n.id); if (x) x.nghi = { ly_do: V.lyDoNghi(n), cu: n.cu_con ? n.cu_id : null }; }
  res.json({ lich_su: h.rows.filter(x => rieng || x.nguoi || !x.noi_dung.startsWith("Cảnh báo")), anh: a.rows });
});
api.post("/viec", json, lam((c, q) => V.giao(c, q.toi, q.body ?? {})));
api.patch("/viec/:id", json, lam((c, q) => V.sua(c, q.toi, +q.params.id, q.body ?? {})));
const VIEC = { nhan: V.nhan, nop: V.nop, duyet: V.duyet, huy: V.huy, nhac: V.nhac,
  "tien-do": (c, t, id, b) => V.tienDo(c, t, id, b.p), buoc: (c, t, id, b) => V.danhDau(c, t, id, b.k, b.d), tra: (c, t, id, b) => V.tra(c, t, id, b.ly_do) };
api.post("/viec/:id/anh", express.raw({ type: "image/*", limit: V.ANH_TOI_DA }), lam((c, q) => V.themAnh(c, q.toi, +q.params.id, q.body, q.get("X-Gio-Chup"))));
api.post("/viec/:id/:lam", json, lam((c, q) => { if (!Object.hasOwn(VIEC, q.params.lam)) throw new Loi("Không có thao tác này.", 404); return VIEC[q.params.lam](c, q.toi, +q.params.id, q.body ?? {}); }));
api.get("/anh", ql, async (req, res) => res.json(await K.danhSach(req.query)));
api.get("/anh/:id/tai", ql, async (req, res) => K.taiMotAnh(req.params.id, res));
api.post("/anh-zip", ql, express.urlencoded({ extended: false, limit: "50kb" }), async (req, res) => K.taiZip(req.body ?? {}, res));
api.get("/anh/:id", async (req, res) => {
  const a = (await pool.query("SELECT loai, du_lieu FROM anh WHERE id=$1", [uuid(req.params.id)])).rows[0];
  if (!a) throw new Loi("Không tìm thấy ảnh.", 404);
  if (!a.du_lieu) throw new Loi("Ảnh đã tự xóa sau 48 giờ.", 410);
  res.set({ "Content-Type": a.loai, "Cache-Control": "private, max-age=86400" }).send(a.du_lieu);
});
api.delete("/anh/:id", lam((c, q) => V.xoaAnh(c, q.toi, uuid(q.params.id))));

api.get("/lap", ql, async (_req, res) => res.json(await L.danhSach(pool)));
api.post("/lap", ql, json, lam((c, q) => L.them(c, q.toi, q.body ?? {})));
api.patch("/lap/:id", ql, json, lam((c, q) => L.sua(c, q.params.id, q.body ?? {})));
api.delete("/lap/:id", ql, lam((c, q) => L.xoa(c, q.params.id)));

api.get("/km", ql, async (_req, res) => res.json(await M.danhSach(pool)));
api.post("/km", ql, json, lam((c, q) => M.them(c, q.toi, q.body ?? {})));
api.post("/km/xem", ql, json, (req, res) => res.json(M.xemTruoc(req.body ?? {})));
api.patch("/km/:id", ql, json, lam((c, q) => M.sua(c, q.params.id, q.body ?? {})));
api.delete("/km/:id", ql, lam((c, q) => M.xoa(c, q.params.id)));
api.post("/km/:id/anh", ql, express.raw({ type: "image/*", limit: V.ANH_TOI_DA }), lam((c, q) => M.datAnh(c, q.params.id, q.body)));
api.delete("/km/:id/anh", ql, lam((c, q) => M.boAnh(c, q.params.id)));
api.post("/km/:id/thu", ql, lam((c, q) => M.gui(c, q.toi, q.params.id, false)));
api.post("/km/:id/gui", ql, lam((c, q) => M.gui(c, q.toi, q.params.id, true)));

api.post("/nguoi", ql, json, lam(async (c, q) => {
  await c.query("LOCK TABLE nguoi IN SHARE ROW EXCLUSIVE MODE");
  return (await c.query("INSERT INTO nguoi(ten,vai) VALUES($1,$2) RETURNING id", [await tenNguoi(c, q.body?.ten), q.body?.vai === "quan_ly" ? "quan_ly" : "nhan_vien"])).rows[0];
}));
const layNguoi = async (c, id) => { const n = (await c.query("SELECT * FROM nguoi WHERE id=$1", [/^\d{1,9}$/.test(id) ? +id : 0])).rows[0]; if (!n) throw new Loi("Không tìm thấy người này.", 404); return n; };
api.patch("/nguoi/:id", ql, json, lam(async (c, q) => {
  await c.query("LOCK TABLE nguoi IN SHARE ROW EXCLUSIVE MODE");
  const n = await layNguoi(c, q.params.id), b = q.body ?? {}, hd = b.hoat_dong ?? n.hoat_dong, vai = b.vai === undefined ? n.vai : b.vai === "quan_ly" ? "quan_ly" : "nhan_vien";
  const ten = b.ten !== undefined || (hd && !n.hoat_dong) ? await tenNguoi(c, b.ten ?? n.ten, n.id) : n.ten;
  if (n.vai === "quan_ly" && n.hoat_dong && (!hd || vai !== "quan_ly") && (await V.quanLy(c)).length < 2) throw new Loi("Cần giữ ít nhất một quản lý.", 409);
  if (!hd && n.hoat_dong) {
    const k = +(await c.query("SELECT count(*) FROM viec WHERE nguoi_id=$1 AND trang_thai<3 AND NOT huy", [n.id])).rows[0].count;
    if (k) throw new Loi(`${n.ten} còn ${k} việc chưa xong. Chuyển việc cho người khác trước.`, 409);
    const lp = +(await c.query("SELECT count(*) FROM viec_lap WHERE nguoi_id=$1 AND NOT xoa", [n.id])).rows[0].count;
    if (lp) throw new Loi(`${n.ten} còn ${lp} việc lặp lại. Đổi người làm hoặc xóa lịch trước.`, 409);
    await c.query("DELETE FROM phien WHERE nguoi_id=$1", [n.id]);
    await c.query("UPDATE nguoi SET ma_vao=NULL, ma_zalo=NULL, zalo_id=NULL, zalo_chat=NULL WHERE id=$1", [n.id]);
  }
  await c.query("UPDATE nguoi SET ten=$2, vai=$3, hoat_dong=$4 WHERE id=$1", [n.id, ten, vai, !!hd]);
}));
api.post("/nguoi/:id/lien-ket", ql, lam(async (c, q) => {
  const n = await layNguoi(c, q.params.id), ma = crypto.randomBytes(24).toString("base64url");
  if (!n.hoat_dong) throw new Loi("Người này đang tạm khóa.", 409);
  await c.query("UPDATE nguoi SET ma_vao=$2, ma_vao_het=now()+interval '7 days' WHERE id=$1", [n.id, bam(ma)]);
  return { url: `${V.appUrl() || `${q.protocol}://${q.get("host")}`}/#vao-${ma}` };
}));
api.post("/ma-zalo", lam(async (c, q) => {
  const CHU = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", ma = Array.from({ length: 6 }, () => CHU[crypto.randomInt(CHU.length)]).join("");
  await c.query("UPDATE nguoi SET ma_zalo=$2 WHERE id=$1", [q.toi.id, ma]);
  return { ma, bot: bot.ten };
}));
api.post("/thu-tin-sang", lam((c, q) => { if (!coBot()) throw new Loi("Chưa kết nối Zalo Bot.", 409); return thuTinSang(c, q.toi); }));
api.get("/ket-noi", ql, async (_req, res) => {
  const nhom = (await pool.query("SELECT 1 FROM cau_hinh WHERE khoa='nhom'")).rowCount > 0;
  const t = (await pool.query("SELECT count(*) FILTER (WHERE xong AND loi IS NULL)::int AS gui, count(*) FILTER (WHERE loi IS NOT NULL)::int AS hong, (array_agg(loi ORDER BY id DESC) FILTER (WHERE loi IS NOT NULL))[1] AS loi FROM tin_di WHERE luc>=date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'")).rows[0];
  res.json({ co_ma: coBot(), ten: bot.ten, webhook: bot.webhook, vao_nhom: bot.vaoNhom, loi_bot: bot.loi, nhom, ...t });
});
app.use("/api", (_q, _r) => { throw new Loi("Không có địa chỉ này.", 404); });
app.use((e, _req, res, _next) => {
  const ma = e.ma || (e.type === "entity.too.large" ? 413 : e.status) || 500;
  if (ma >= 500) console.error(e);
  if (!res.headersSent) res.status(ma).json({ loi: e instanceof Loi ? e.message : ma === 413 ? "Ảnh quá lớn." : ma < 500 ? "Yêu cầu không hợp lệ." : "Máy chủ gặp lỗi, thử lại sau." });
});

await tx(async c => { await c.query("SELECT pg_advisory_xact_lock(771204)"); await c.query(fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8")); });
const sv = app.listen(process.env.PORT || 3000, () => { console.log("Giao việc chạy ở cổng", sv.address().port); ketNoi(webhookKey); });
const nen = (fn, ms) => setInterval(() => fn().catch(e => console.error("Việc nền:", e.message)), ms);
nen(async () => { const k = await M.guiKhung(), n = await M.guiDung(); for (let i = 1; i < n; i++) setTimeout(() => guiTin().catch(e => console.error("Việc nền:", e.message)), i * M.CACH * 1000 + 300); if (k + n) await guiTin(); }, 20000); nen(() => M.donKM(), 36e5);
nen(() => gomSot().then(guiTin), 10000); nen(() => nhacHan(), 60000); nen(async () => { if (await L.giaoLap()) await guiTin(); }, 20000); nen(async () => { if (coBot() && bot.loi) await ketNoi(webhookKey); }, 300000);
const donAnh = () => K.vanConThieu().then(K.xoaCu); donAnh().catch(e => console.error("Dọn ảnh:", e.message)); nen(donAnh, 6e5);
nen(() => pool.query("DELETE FROM anh_cho WHERE luc<now()-interval '1 hour'"), 6e5);
nen(() => pool.query("DELETE FROM phien WHERE het<now()").then(() => pool.query("DELETE FROM tin_den WHERE luc<now()-interval '7 days'")).then(() => pool.query("DELETE FROM tin_di WHERE xong AND luc<now()-interval '60 days'")), 36e5);
process.on("SIGTERM", () => sv.close(() => pool.end().then(() => process.exit(0))));
