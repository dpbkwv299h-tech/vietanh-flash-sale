// Cần PostgreSQL trống ở TEST_DATABASE_URL. Zalo được giả lập.
import test from "node:test"; import assert from "node:assert/strict"; import http from "node:http"; import { spawn } from "node:child_process"; import crypto from "node:crypto";
import { docLenh, tachHan } from "../lenh.js";
const DB = process.env.TEST_DATABASE_URL; if (!DB) throw new Error("Thiếu TEST_DATABASE_URL");
process.env.DATABASE_URL = DB; process.env.ZALO_BOT_TOKEN = "gia:lap"; process.env.APP_URL = "";
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]), KHOA = "khoa-thu-nghiem-123";
const cho = async (fn, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await fn(); if (r) return r; await new Promise(r => setTimeout(r, 40)); } throw new Error("Chờ quá lâu: " + fn); };

test("đọc lệnh", () => {
  const nguoi = [{ id: 1, ten: "Minh" }, { id: 2, ten: "Minh Anh" }], nay = new Date("2026-12-30T10:00:00+07:00"), o = { tenBot: "Bot Giao Việc", nguoi, nay };
  const g = docLenh("@Bot Giao Việc giao @Minh Anh Dọn kệ sữa 😀 17h30", o);
  assert.equal(g.nguoi_id, 2); assert.equal(g.ten, "Dọn kệ sữa 😀"); assert.equal(+g.han, +new Date("2026-12-30T17:30:00+07:00"));
  assert.equal(+docLenh("GIAO minh kiểm kê 9h", o).han, +new Date("2026-12-31T09:00:00+07:00"));
  assert.equal(+tachHan("a 9h 2/1", nay).han, +new Date("2027-01-02T09:00:00+07:00"));
  assert.equal(+tachHan("a 9h mai", nay).han, +new Date("2026-12-31T09:00:00+07:00"));
  assert.ok(tachHan("a 9h hôm nay", nay).loi); assert.ok(tachHan("a 9h 31/2", nay).loi);
  assert.deepEqual(docLenh("xong 12".normalize("NFD"), o), { loai: "xong", id: 12 });
  assert.deepEqual(docLenh("Nhận #12".normalize("NFD"), o), { loai: "nhan", id: 12 });
  assert.deepEqual(docLenh("12 60%", o), { loai: "tien_do", id: 12, p: 60 });
  assert.equal(docLenh("trả 12 Kệ còn bẩn", o).ly_do, "Kệ còn bẩn");
  assert.equal(docLenh("12 kệ", o).loai, "giup"); assert.equal(docLenh("giao @Tí x", o).loai, "loi");
});

test("địa chỉ ảnh Zalo", async () => {
  const { diaChiAnh } = await import("../zalo.js");
  assert.deepEqual(diaChiAnh("http://photo-1.zdn.vn/a.jpg"), ["https://photo-1.zdn.vn/a.jpg", "http://photo-1.zdn.vn/a.jpg"]);
  assert.deepEqual(diaChiAnh("http://noi-bo.internal/a"), ["https://noi-bo.internal/a"]);
  assert.deepEqual(diaChiAnh("http://zdn.vn.xau.com/a"), ["https://zdn.vn.xau.com/a"]);
  assert.deepEqual(diaChiAnh("file:///etc/passwd"), []);
});

test("toàn bộ luồng", async t => {
  const V = await import("../viec.js");
  await V.pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  const tin = []; let hongNhom = false, wh, lanAnh = 0;
  const zalo = http.createServer((q, s) => {
    if (q.url === "/anh.jpg") { if (!lanAnh++) { s.statusCode = 404; return s.end(); } return s.end(JPG); } // lần đầu chưa sẵn sàng
    let b = ""; q.on("data", c => b += c).on("end", () => {
      const j = JSON.parse(b || "{}"), k = q.url.split("/").pop(); let r = { ok: true, result: {} };
      if (k === "getMe") r.result = { id: "b", display_name: "Bot Giao Việc", can_join_groups: true };
      if (k === "setWebhook") wh = j;
      if (k === "sendMessage") { if (hongNhom && j.chat_id === "G") r = { ok: false, error_code: 403, description: "no" }; else tin.push(j); }
      s.end(JSON.stringify(r));
    });
  }).listen(0); const zp = zalo.address().port, PORT = 20000 + crypto.randomInt(20000), goc = "http://127.0.0.1:" + PORT;
  const sv = spawn(process.execPath, ["server.js"], { cwd: new URL("..", import.meta.url).pathname, env: { ...process.env, PORT, SETUP_KEY: KHOA, GOM_ANH_MS: 250, ZALO_API: "http://127.0.0.1:" + zp, APP_URL: goc, NODE_ENV: "test" }, stdio: ["ignore", "ignore", "inherit"] });
  t.after(async () => { sv.kill(); zalo.close(); await V.pool.end(); });
  await cho(() => fetch(goc + "/health").then(r => r.ok, () => 0)); await cho(() => wh);
  const goi = (ck, cach, u, b, loai) => fetch(goc + "/api" + u, { method: cach, headers: { cookie: ck || "", ...(b ? { "Content-Type": loai || "application/json" } : {}) }, body: b && (loai ? b : JSON.stringify(b)) }).then(async r => ({ s: r.status, j: await r.json().catch(() => null), ck: r.headers.get("set-cookie")?.split(";")[0] }));
  assert.equal((await goi("", "GET", "/du-lieu")).s, 401);
  assert.equal((await goi("", "POST", "/bat-dau", { ma: "sai", ten: "X" })).s, 401);
  const ql = (await goi("", "POST", "/bat-dau", { ma: KHOA, ten: "Lan" })).ck; assert.ok(ql);
  const them = async ten => { const { j } = await goi(ql, "POST", "/nguoi", { ten }); const { j: l } = await goi(ql, "POST", `/nguoi/${j.id}/lien-ket`); return { id: j.id, ck: (await goi("", "POST", "/vao", { ma: l.url.split("#vao-")[1] })).ck }; };
  const hoa = await them("Hoa"), minh = await them("Minh");
  assert.equal((await goi(ql, "POST", "/nguoi", { ten: "hoà" })).s, 400, "trùng tên bỏ dấu");
  assert.equal((await goi(hoa.ck, "POST", "/nguoi", { ten: "Y" })).s, 403);
  assert.equal((await goi(hoa.ck, "GET", "/ket-noi")).s, 403);

  let so = 0, v3; const gui = async (tu, chat, text, them = {}, k = wh.secret_token) => fetch(goc + "/zalo/webhook", { method: "POST", headers: { "Content-Type": "application/json", "X-Bot-Api-Secret-Token": k }, body: JSON.stringify({ ok: true, result: { event_name: them.event_name ? them.event_name : them.photo_url ? "message.image.received" : "message.text.received", message: { from: { id: tu }, chat: { id: chat, chat_type: chat === "G" ? "GROUP" : "PRIVATE" }, message_id: "m" + ++so, text, ...them } } }) }).then(r => r.status);
  const nhan = async (re, tu = 0) => cho(() => tin.slice(tu).find(m => re.test(m.text)));
  assert.equal(await gui("z", "z", "x", {}, "sai"), 403);
  for (const [ck, z] of [[ql, "zL"], [hoa.ck, "zH"]]) { const { j } = await goi(ck, "POST", "/ma-zalo"); await gui(z, z, "mã " + j.ma); await cho(() => tin.find(m => m.chat_id === z && /Đã ghép/.test(m.text))); }
  await gui("la", "la", "việc của tôi"); await nhan(/chưa ghép Zalo/);

  // Chưa có nhóm: nhắn riêng
  await gui("zL", "zL", "giao @Hoa Trưng bày đảo 17h mai"); assert.equal((await cho(() => tin.find(m => /Việc mới #1/.test(m.text) && m.chat_id === "zH"))).chat_id, "zH");
  await gui("zH", "G", "@Bot Giao Việc dùng nhóm này"); await nhan(/Chỉ quản lý được chọn nhóm/);
  await gui("zL", "G", "@Bot Giao Việc dùng nhóm này"); await nhan(/Từ giờ/);
  const han = new Date(Date.now() + 864e5).toISOString();
  const v = (await goi(ql, "POST", "/viec", { ten: "Vệ sinh tủ", nguoi_id: hoa.id, han, buoc: ["Lau", "Chụp"] })).j.id; assert.equal(v, 2);
  assert.equal((await nhan(/Việc mới #2/)).chat_id, "G");
  assert.equal(tin.filter(m => /Việc mới #2/.test(m.text)).length, 1);

  await t.test("quyền", async () => {
    assert.equal((await goi(minh.ck, "POST", `/viec/${v}/nhan`)).s, 403);
    assert.equal((await goi(hoa.ck, "POST", "/viec", { ten: "x", nguoi_id: hoa.id, han })).s, 403);
    assert.equal((await goi(hoa.ck, "POST", `/viec/${v}/duyet`)).s, 403);
    assert.equal((await goi(hoa.ck, "POST", `/viec/${v}/constructor`)).s, 404);
    assert.equal((await goi(minh.ck, "POST", `/viec/${v}/anh`, JPG, "image/jpeg")).s, 403);
  });
  await t.test("bắt buộc ảnh, trả lại phải có ảnh mới", async () => {
    assert.equal((await goi(hoa.ck, "POST", `/viec/${v}/nop`)).s, 422);
    assert.equal((await goi(hoa.ck, "POST", `/viec/${v}/anh`, Buffer.from("<script>"), "image/jpeg")).s, 400);
    const a = (await goi(hoa.ck, "POST", `/viec/${v}/anh`, JPG, "image/jpeg")).j.id;
    const r = await fetch(goc + "/api/anh/" + a, { headers: { cookie: minh.ck } }); assert.deepEqual(Buffer.from(await r.arrayBuffer()), JPG);
    assert.equal((await fetch(goc + "/api/anh/" + a)).status, 401);
    assert.equal((await goi(hoa.ck, "POST", `/viec/${v}/nop`)).s, 200);
    assert.equal((await goi(hoa.ck, "DELETE", "/anh/" + a)).s, 409);
    assert.equal((await goi(ql, "POST", `/viec/${v}/tra`, { ly_do: "Còn bẩn" })).s, 200); await nhan(/Còn bẩn/);
    assert.equal((await goi(hoa.ck, "POST", `/viec/${v}/nop`)).s, 422);
    assert.equal((await goi(hoa.ck, "POST", `/viec/${v}/anh`, JPG, "image/jpeg")).s, 200);
    const kq = await Promise.all([1, 2].map(() => goi(hoa.ck, "POST", `/viec/${v}/nop`))); assert.deepEqual(kq.map(x => x.s).sort(), [200, 409]);
    assert.equal((await goi(ql, "POST", `/viec/${v}/duyet`)).s, 200);
  });
  await t.test("báo xong bằng ảnh trong Zalo", async () => {
    await gui("zH", "G", "@Bot Giao Việc 1 60%"); await nhan(/đạt 60%/);
    await gui("zH", "G", "@Bot Giao Việc xong 1"); await nhan(/#1 cần ảnh/);
    const n = tin.length; await gui("zH", "zH", undefined, { photo_url: `http://127.0.0.1:${zp}/anh.jpg` });
    await cho(() => tin.slice(n).find(m => m.chat_id === "G" && /báo xong #1/.test(m.text))); await cho(() => tin.slice(n).find(m => m.chat_id === "zH" && /Đã nộp #1/.test(m.text)));
    so--; await gui("zH", "zH", "xong 1"); // tin trùng mã bị bỏ qua
    await gui("zL", "G", "@Bot Giao Việc duyệt 1"); await nhan(/#1 .*đã được duyệt/);
    assert.equal(tin.filter(m => /#1 .*đã được duyệt/.test(m.text)).length, 1);
  });
  await t.test("kho ảnh", async () => {
    const d = (await goi(ql, "GET", "/anh")).j; assert.equal(d.tong, 3); assert.equal(d.so_viec, 2);
    assert.equal(d.anh.filter(a => a.lan_cu).length, 1);
    for (const [q, n] of [["viec=1", 1], ["viec=" + encodeURIComponent("vệ sinh"), 2], ["nguoi=" + minh.id, 0], ["den=2020-01-01", 0]]) assert.equal((await goi(ql, "GET", "/anh?" + q)).j.tong, n, q);
    assert.equal((await goi(ql, "GET", "/anh?tu=2026-02-31")).s, 400);
    const id = d.anh[0].id; assert.equal((await goi(hoa.ck, "GET", "/anh")).s, 403); assert.equal((await goi(hoa.ck, "GET", `/anh/${id}/tai`)).s, 403);
    const zip = (ck, b) => fetch(goc + "/api/anh-zip", { method: "POST", headers: { cookie: ck }, body: new URLSearchParams(b) });
    assert.equal((await zip(hoa.ck, {})).status, 403); assert.equal((await zip(ql, { ids: "x" })).status, 400); assert.equal((await zip(ql, { den: "2020-01-01" })).status, 404);
    const mot = await fetch(`${goc}/api/anh/${id}/tai`, { headers: { cookie: ql } }); assert.match(mot.headers.get("content-disposition"), /attachment; filename="[\w.-]+\.jpg"/);
    const fs = await import("node:fs"), { execFileSync: chay } = await import("node:child_process"), f = `/tmp/thu-${process.pid}.zip`;
    try {
      fs.writeFileSync(f, Buffer.from(await (await zip(ql, {})).arrayBuffer()));
      const py = "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(len(z.namelist()),sum(len(z.read(n)) for n in z.namelist()))";
      assert.equal(String(chay("python3", ["-I", "-c", py, f])).trim(), `3 ${3 * JPG.length}`);
    } finally { fs.rmSync(f, { force: true }); }
    assert.equal((await zip(ql, { ids: d.anh.slice(0, 2).map(a => a.id).join() })).status, 200);
  });
  await t.test("gửi nhiều ảnh cùng lúc", async () => {
    const giao = async ten => (await goi(ql, "POST", "/viec", { ten, nguoi_id: hoa.id, han })).j.id, anh = { photo_url: `http://127.0.0.1:${zp}/anh.jpg` };
    const so1 = async (id, n) => assert.equal((await goi(ql, "GET", "/anh?viec=" + id)).j.tong, n), dem = (re, chat) => tin.filter(m => re.test(m.text) && m.chat_id === chat).length;
    // Nhắn xong trước, rồi gửi 5 ảnh cùng lúc
    const a = await giao("Loạt A"); await gui("zH", "zH", "xong " + a); await nhan(new RegExp(`#${a} cần ảnh`));
    await Promise.all(Array.from({ length: 5 }, () => gui("zH", "zH", undefined, anh)));
    await nhan(new RegExp(`Đã nộp #${a} kèm 5 ảnh`)); await so1(a, 5); assert.equal(dem(new RegExp(`báo xong #${a} `), "G"), 1);
    // Ảnh đến muộn vẫn vào đúng việc, không báo nhóm lần nữa
    await gui("zH", "zH", undefined, anh); await nhan(new RegExp(`Đã thêm 1 ảnh vào #${a} .*tổng 6 ảnh`)); assert.equal(dem(new RegExp(`báo xong #${a} `), "G"), 1);
    await goi(ql, "POST", `/viec/${a}/duyet`);
    // Chú thích nằm ở ảnh giữa loạt
    const b = await giao("Loạt B"); await Promise.all([0, 1, 2].map(i => gui("zH", "zH", undefined, i === 1 ? { ...anh, caption: "xong " + b } : anh)));
    await nhan(new RegExp(`Đã nộp #${b} kèm 3 ảnh`)); await goi(ql, "POST", `/viec/${b}/duyet`);
    // Gửi ảnh trước, bot hỏi một lần, rồi mới nhắn xong
    const d = await giao("Loạt D"), n = tin.length; await Promise.all([1, 2, 3, 4].map(() => gui("zH", "zH", undefined, anh)));
    const h = await nhan(/Đã nhận 4 ảnh. Ảnh này của việc nào/, n); assert.match(h.text, new RegExp(`#${d} Loạt D`)); assert.equal(tin.slice(n).filter(m => m.chat_id === "zH").length, 1);
    await gui("zH", "zH", "xong " + v); await nhan(new RegExp(`#${v} đã hoàn thành`), n); // nhầm số thì ảnh vẫn còn
    await gui("zH", "zH", "xong " + d); await nhan(new RegExp(`Đã nộp #${d} kèm 4 ảnh`)); await goi(ql, "POST", `/viec/${d}/duyet`);
    // Hai việc trong cùng một loạt; ảnh hỏng được báo riêng
    const e = await giao("Loạt E"), f = await giao("Loạt F"), k = tin.length;
    await gui("zH", "zH", undefined, { ...anh, caption: "xong " + e }); await gui("zH", "zH", undefined, { ...anh, caption: "" + f }); 
    const r = await nhan(new RegExp(`Đã nộp #${e} kèm 1 ảnh`), k); assert.match(r.text, new RegExp(`Đã nộp #${f} kèm 1 ảnh`));
    for (const x of [e, f]) await goi(ql, "POST", `/viec/${x}/duyet`);
  });
  await t.test("loại tin Zalo chưa hỗ trợ", async () => {
    const n = tin.length; await gui("zH", "zH", undefined, { event_name: "message.unsupported.received" }); await nhan(/chưa đọc được loại tin/, n);
    const k = tin.length; await gui("zH", "G", undefined, { event_name: "message.unsupported.received" }); await gui("zH", "zH", "việc của tôi"); await nhan(/không còn việc|Việc của/, k); assert.equal(tin.slice(k).filter(m => m.chat_id === "G").length, 0);
  });
  await t.test("gửi nhóm hỏng thì nhắn riêng", async () => {
    hongNhom = true; const n = tin.length;
    v3 = (await goi(ql, "POST", "/viec", { ten: "Đổi bảng giá", nguoi_id: hoa.id, han })).j.id;
    assert.equal((await nhan(/Việc mới #\d+: Đổi bảng giá/, n)).chat_id, "zH"); hongNhom = false;
  });
  await t.test("nhắc hạn đúng một lần, không nhắc ban đêm", async () => {
    const { nhacHan } = await import("../bot.js"), dem = async re => +(await V.pool.query("SELECT count(*) FROM tin_di WHERE noi_dung ~ $1", [re])).rows[0].count;
    await V.pool.query("UPDATE viec SET han='2026-05-05T09:30:00+07', tao_luc='2026-05-01' WHERE id=" + v3);
    await nhacHan(new Date("2026-05-05T03:00:00+07:00")); assert.equal(await dem("Sắp đến hạn"), 0);
    const g = new Date("2026-05-05T08:00:00+07:00"); await nhacHan(g); await nhacHan(g);
    assert.equal(await dem("Sắp đến hạn #" + v3), 1); assert.equal(await dem("Việc sáng nay"), 1);
    const h = new Date("2026-05-05T10:00:00+07:00"); await nhacHan(h); await nhacHan(h); assert.equal(await dem("Trễ hạn #" + v3), 1);
  });
  await t.test("khóa thành viên", async () => {
    assert.equal((await goi(ql, "PATCH", "/nguoi/" + hoa.id, { hoat_dong: false })).s, 409);
    assert.equal((await goi(ql, "PATCH", "/viec/" + v3, { ten: "Đổi bảng giá", nguoi_id: minh.id, han })).s, 200);
    assert.equal((await goi(ql, "PATCH", "/nguoi/" + hoa.id, { hoat_dong: false })).s, 200);
    assert.equal((await goi(hoa.ck, "GET", "/du-lieu")).s, 401);
    assert.equal((await goi(ql, "PATCH", "/nguoi/1", { vai: "nhan_vien" })).s, 409);
  });
});
