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

test("lời nhắn", async () => {
  const N = await import("../loi-nhan.js"), T = s => new Date(s + ":00+07:00"), nay = T("2026-12-31T08:00"), g = s => N.gio(T(s), nay);
  assert.equal(g("2026-12-31T17:00"), "17h chiều nay"); assert.equal(g("2027-01-01T08:30"), "8h30 sáng mai"); assert.equal(g("2027-01-02T12:00"), "12h thứ 7 (2/1)"); assert.equal(g("2027-01-03T19:05"), "19h05 chủ nhật (3/1)"); assert.equal(g("2027-01-20T09:00"), "9h ngày 20/1"); assert.equal(g("2026-12-30T17:00"), "17h hôm qua");
  for (let i = 1; i < 9; i++) { const t = N.giao(i, "Dọn kệ", "Hoa", T("2026-12-31T17:00"), nay); assert.ok(t.includes("Hoa") && t.includes(`#${i} Dọn kệ`) && t.includes("17h chiều nay") && t.includes("ảnh")); assert.doesNotMatch(t, /undefined|Người làm|Hạn:/); }
});

test("tin buổi sáng", async () => {
  const N = await import("../loi-nhan.js"), nay = new Date("2026-12-31T08:00:00+07:00"), v = (id, ten, nguoi_id, han, trang_thai = 0) => ({ id, ten, nguoi_id, nguoi: { 1: "Lan", 2: "Hoa", 3: "Minh" }[nguoi_id], han: new Date(han + ":00+07:00"), trang_thai });
  const ds = [v(1, "Báo giá", 2, "2026-12-29T17:00"), v(2, "Đổi bảng giá", 2, "2026-12-31T09:00"), v(3, "Kiểm kê", 2, "2027-01-01T17:00"), v(4, "Xa lắm", 2, "2027-01-09T17:00"), v(5, "Dọn kho", 3, "2027-01-20T17:00"), v(6, "Lau tủ", 3, "2026-12-30T17:00", 2)];
  const hoa = N.buoiSang({ id: 2, ten: "Hoa", vai: "nhan_vien" }, ds, nay, "http://a");
  assert.equal(hoa, "Chào buổi sáng Hoa! Hôm nay có mấy việc này nha:\n\n⚠️ Đang trễ (1)\n• #1 Báo giá, trễ 2 ngày rồi\n\n⏰ Hôm nay cần xong (1)\n• #2 Đổi bảng giá, trước 9h sáng nay\n\n📅 Sắp tới hạn (1)\n• #3 Kiểm kê, còn 1 ngày\n\nMở app: http://a");
  assert.equal(N.buoiSang({ id: 3, ten: "Minh", vai: "nhan_vien" }, ds, nay), "", "không vướng gì thì không nhắn");
  const lan = N.buoiSang({ id: 1, ten: "Lan", vai: "quan_ly" }, ds, nay); assert.match(lan, /Chờ bạn duyệt \(1\)\n• #6 Lau tủ, Minh gửi/); assert.match(lan, /Trong nhóm đang trễ \(1\)\n• #1 Báo giá, Hoa trễ 2 ngày/); assert.doesNotMatch(lan, /#2|#3/);
  const nhieu = Array.from({ length: 60 }, (_, i) => v(100 + i, "x".repeat(200), 2, i % 2 ? "2026-12-29T17:00" : "2026-12-31T09:00")), dai = N.buoiSang({ id: 2, ten: "Hoa", vai: "quan_ly" }, nhieu, nay, "http://a"); assert.ok(dai.length <= 1850 && dai.endsWith("http://a"));
  assert.match(N.buoiSangNhom([ds[1]], nay), /#2 Đổi bảng giá, Hoa, trước 9h sáng nay/);
});

test("chia khuyến mãi", async () => {
  const { chia } = await import("../khuyen-mai.js"), { tinKM } = await import("../loi-nhan.js"), d = "2027-01-02", c = n => chia(Array.from({ length: n }, (_, i) => i), d);
  assert.deepEqual(c(0), [[], [], []]); assert.deepEqual(c(1), [[0], [0], [0]]); assert.deepEqual(c(2).map(x => x.length), [1, 1, 1]); assert.equal(new Set(c(2).flat()).size, 2);
  assert.equal(new Set(c(3).flat()).size, 3); assert.deepEqual(c(4).map(x => x.length), [2, 1, 1]); assert.equal(new Set(c(4).flat()).size, 4);
  const k = { ten: "Rau giảm 20%", noi_dung: "Mua 2 tặng 1", tu: "2027-01-01", den: "2027-01-05" }; assert.match(tinKM(k, 0, d), /^🥬 RAU GIẢM 20%\n[^\n]+\n\nMua 2 tặng 1\n\n⏰ Tới hết ngày 5\/1$/); assert.match(tinKM(k, 2, "2027-01-05"), /ngày cuối/); assert.equal(tinKM({ ...k, noi_dung: "", san_pham: "Cà chua: 15.000đ\nCá basa: 50.000đ\nXe đạp: 1đ" }, 2, d, false, "101 PVC"), "🥬 RAU GIẢM 20%\n\n🍅 Cà chua: 15.000đ\n🐟 Cá basa: 50.000đ\n🛒 Xe đạp: 1đ\n\n⏰ Tới hết ngày 5/1\n📍 101 PVC");
  const { hinh } = await import("../loi-nhan.js"); for (const [t, h] of [["Cà phê sữa", "☕"], ["Bánh mì", "🥖"], ["Nước mắm", "🍳"], ["Cam sành", "🍊"], ["Cải thìa", "🥬"], ["Xà bông cục", "🧼"], ["Sữa tươi", "🥛"]]) assert.equal(hinh(t), h, t); assert.match(tinKM(k, 1, "2027-01-04"), /ngày mai thôi/);
});

test("lịch lặp lại", async () => {
  const { dungNgay, lanToi } = await import("../lap.js"), T = s => new Date(s + "+07:00");
  assert.ok(dungNgay({ thu: [7] }, "2027-01-03")); assert.ok(!dungNgay({ thu: [1] }, "2027-01-03"));
  assert.ok(dungNgay({ thu: [], ngay_thang: 31 }, "2027-02-28")); assert.ok(!dungNgay({ thu: [], ngay_thang: 31 }, "2027-01-30"));
  const l = { thu: [1, 4], gio_giao: "07:00" };
  assert.equal(+lanToi(l, T("2026-12-31T06:00")), +T("2026-12-31T07:00")); assert.equal(+lanToi(l, T("2026-12-31T07:00")), +T("2027-01-04T07:00"));
  assert.equal(+lanToi({ thu: [], ngay_thang: 5, gio_giao: "00:30" }, T("2026-12-05T01:00")), +T("2027-01-05T00:30"));
});

const { default: sharp } = await import("sharp");
// Ảnh có nhiều chi tiết, mỗi hạt giống một ảnh.
const veAnh = (hat, { dx = 0, chup } = {}) => { let x = hat; const r = n => (x = (x * 48271) % 2147483647) % n; const o = Array.from({ length: 90 }, () => `<rect x="${r(800) - dx}" y="${r(600)}" width="${20 + r(120)}" height="${20 + r(120)}" fill="rgb(${r(256)},${r(256)},${r(256)})"/>`).join("");
  const s = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#ccc"/>${o}</svg>`)); return (chup ? s.withExif({ IFD2: { DateTimeOriginal: chup } }) : s).jpeg({ quality: 88 }).toBuffer(); };
test("dấu vân ảnh", async () => {
  const { layVan, giong, NGUONG } = await import("../van.js"), a = await veAnh(11), v = async b => (await layVan(b)).van, g = await v(a);
  assert.ok(giong(g, await v(await sharp(a).resize(300).jpeg({ quality: 50 }).toBuffer())) > NGUONG, "thu nhỏ, nén lại");
  assert.ok(giong(g, await v(await sharp(a).webp({ quality: 60 }).toBuffer())) > NGUONG);
  assert.ok(giong(g, await v(await veAnh(11, { dx: 40 }))) < NGUONG, "chụp lại lệch khung");
  assert.ok(giong(g, await v(await veAnh(12))) < NGUONG);
  assert.equal(await v(await sharp({ create: { width: 400, height: 300, channels: 3, background: "#eee" } }).jpeg().toBuffer()), null, "ảnh trơn không so");
  assert.equal(+(await layVan(await veAnh(11, { chup: "2026:12:28 09:11:00" }))).chup, +new Date("2026-12-28T09:11:00+07:00"));
  assert.equal((await layVan(JPG)).van, null);
});

test("toàn bộ luồng", async t => {
  const V = await import("../viec.js");
  await V.pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  const tin = []; let hongNhom = false, hongAnh = false, roi = false, hongChat = "", lanRoi = 0, wh, lanAnh = 0;
  const zalo = http.createServer((q, s) => {
    if (q.url === "/anh.jpg") { if (!lanAnh++) { s.statusCode = 404; return s.end(); } return s.end(JPG); } // lần đầu chưa sẵn sàng
    let b = ""; q.on("data", c => b += c).on("end", () => {
      const j = JSON.parse(b || "{}"), k = q.url.split("/").pop(); let r = { ok: true, result: {} };
      if (k === "getMe") r.result = { id: "b", display_name: "Bot Giao Việc", can_join_groups: true };
      if (k === "setWebhook") wh = j;
      if (k === "sendPhoto" && roi) { lanRoi++; return q.socket.destroy(); }
      if (k === "sendPhoto") { if (hongAnh || j.chat_id === hongChat) r = { ok: false, error_code: 400, description: "no photo" }; else tin.push({ ...j, text: j.caption }); }
      if (k === "sendMessage") { if (hongNhom && j.chat_id === "G") r = { ok: false, error_code: 403, description: "no" }; else tin.push(j); }
      s.end(JSON.stringify(r));
    });
  }).listen(0); const zp = zalo.address().port, PORT = 20000 + crypto.randomInt(20000), goc = "http://127.0.0.1:" + PORT;
  const sv = spawn(process.execPath, ["server.js"], { cwd: new URL("..", import.meta.url).pathname, env: { ...process.env, PORT, SETUP_KEY: KHOA, GOM_ANH_MS: 250, TRO_LY_BAM: crypto.createHash("sha256").update("ma-tro-ly").digest("hex"), ZALO_API: "http://127.0.0.1:" + zp, APP_URL: goc, NODE_ENV: "test" }, stdio: ["ignore", "ignore", "inherit"] });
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
  for (const [ck, z] of [[ql, "zL"], [hoa.ck, "zH"]]) { const { j } = await goi(ck, "POST", "/ma-zalo"); await gui(z, z, "mã " + j.ma); await cho(() => tin.find(m => m.chat_id === z && /Ghép Zalo xong/.test(m.text))); }
  await gui("la", "la", "việc của tôi"); await nhan(/chưa biết bạn là ai/);

  // Chưa có nhóm: nhắn riêng
  await gui("zL", "zL", "giao @Hoa Trưng bày đảo 17h mai"); assert.equal((await cho(() => tin.find(m => /#1 Trưng bày đảo/.test(m.text) && m.chat_id === "zH"))).chat_id, "zH");
  await gui("zH", "G", "@Bot Giao Việc dùng nhóm này"); await nhan(/để quản lý chọn/);
  await gui("zL", "G", "@Bot Giao Việc dùng nhóm này"); await nhan(/từ giờ có việc gì mình nhắn vào nhóm/);
  const han = new Date(Date.now() + 864e5).toISOString();
  const v = (await goi(ql, "POST", "/viec", { ten: "Vệ sinh tủ", nguoi_id: hoa.id, han, buoc: ["Lau", "Chụp"] })).j.id; assert.equal(v, 2);
  assert.equal((await nhan(/#2 /)).chat_id, "G");
  assert.equal(tin.filter(m => /#2 /.test(m.text)).length, 1);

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
    await gui("zH", "G", "@Bot Giao Việc 1 60%"); await nhan(/#1 được 60%/);
    await gui("zH", "G", "@Bot Giao Việc xong 1"); await nhan(/#1 còn thiếu ảnh/);
    const n = tin.length; await gui("zH", "zH", undefined, { photo_url: `http://127.0.0.1:${zp}/anh.jpg` });
    await cho(() => tin.slice(n).find(m => m.chat_id === "G" && /xong #1|#1 .*làm xong rồi/.test(m.text))); await cho(() => tin.slice(n).find(m => m.chat_id === "zH" && /Nhận được \d+ ảnh của #1 /.test(m.text)));
    so--; await gui("zH", "zH", "xong 1"); // tin trùng mã bị bỏ qua
    await gui("zL", "G", "@Bot Giao Việc duyệt 1"); await nhan(/#1 .*(ok|duyệt|ổn) rồi nha/);
    assert.equal(tin.filter(m => /#1 .*(ok|duyệt|ổn) rồi nha/.test(m.text)).length, 1);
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
    const a = await giao("Loạt A"); await gui("zH", "zH", "xong " + a); await nhan(new RegExp(`#${a} còn thiếu ảnh`));
    await Promise.all(Array.from({ length: 5 }, () => gui("zH", "zH", undefined, anh)));
    await nhan(new RegExp(`Nhận được 5 ảnh của #${a} `)); await so1(a, 5); assert.equal(dem(new RegExp(`làm xong #${a} |#${a} .*làm xong rồi nè`), "G"), 1);
    // Ảnh đến muộn vẫn vào đúng việc, không báo nhóm lần nữa
    await gui("zH", "zH", undefined, anh); await nhan(new RegExp(`Thêm 1 ảnh vào #${a} .*giờ có 6 ảnh`)); assert.equal(dem(new RegExp(`làm xong #${a} |#${a} .*làm xong rồi nè`), "G"), 1);
    await goi(ql, "POST", `/viec/${a}/duyet`);
    // Chú thích nằm ở ảnh giữa loạt
    const b = await giao("Loạt B"); await Promise.all([0, 1, 2].map(i => gui("zH", "zH", undefined, i === 1 ? { ...anh, caption: "xong " + b } : anh)));
    await nhan(new RegExp(`Nhận được 3 ảnh của #${b} `)); await goi(ql, "POST", `/viec/${b}/duyet`);
    // Gửi ảnh trước, bot hỏi một lần, rồi mới nhắn xong
    const d = await giao("Loạt D"), n = tin.length; await Promise.all([1, 2, 3, 4].map(() => gui("zH", "zH", undefined, anh)));
    const h = await nhan(/Nhận được 4 ảnh rồi, mà ảnh này của việc nào/, n); assert.match(h.text, new RegExp(`#${d} Loạt D`)); assert.equal(tin.slice(n).filter(m => m.chat_id === "zH").length, 1);
    await gui("zH", "zH", "xong " + v); await nhan(new RegExp(`#${v} đã hoàn thành`), n); // nhầm số thì ảnh vẫn còn
    await gui("zH", "zH", "xong " + d); await nhan(new RegExp(`Nhận được 4 ảnh của #${d} `)); await goi(ql, "POST", `/viec/${d}/duyet`);
    // Hai việc trong cùng một loạt; ảnh hỏng được báo riêng
    const e = await giao("Loạt E"), f = await giao("Loạt F"), k = tin.length;
    await gui("zH", "zH", undefined, { ...anh, caption: "xong " + e }); await gui("zH", "zH", undefined, { ...anh, caption: "" + f }); 
    const r = await nhan(new RegExp(`Nhận được 1 ảnh của #${e} `), k); assert.match(r.text, new RegExp(`Nhận được 1 ảnh của #${f} `));
    for (const x of [e, f]) await goi(ql, "POST", `/viec/${x}/duyet`);
  });
  await t.test("loại tin Zalo chưa hỗ trợ", async () => {
    const n = tin.length; await gui("zH", "zH", undefined, { event_name: "message.unsupported.received" }); await nhan(/không đọc được/, n);
    const k = tin.length; await gui("zH", "G", undefined, { event_name: "message.unsupported.received" }); await gui("zH", "zH", "việc của tôi"); await nhan(/hết việc rồi|còn \d+ việc/, k); assert.equal(tin.slice(k).filter(m => m.chat_id === "G").length, 0);
  });
  await t.test("cảnh báo ảnh cũ và tự xóa sau 48 giờ", async () => {
    const giao = async ten => (await goi(ql, "POST", "/viec", { ten, nguoi_id: hoa.id, han })).j.id, p = (id, b) => goi(hoa.ck, "POST", `/viec/${id}/anh`, b, "image/jpeg");
    const g = await veAnh(101), a = await giao("Ảnh gốc"), n0 = tin.length;
    assert.equal((await p(a, g)).j.nghi, undefined); assert.equal((await p(a, g)).j.nghi, undefined, "cùng lần nộp thì không cảnh báo"); await goi(hoa.ck, "POST", `/viec/${a}/nop`);
    await nhan(new RegExp(`làm xong #${a} |#${a} .*làm xong rồi nè`), n0); assert.ok(!tin.slice(n0).some(m => /hình như là ảnh cũ/.test(m.text)));
    // Quá 48 giờ: ảnh mất, dấu vân còn
    const K = await import("../kho-anh.js"), gio = +(await V.pool.query("SELECT min(extract(epoch FROM xoa_luc-now()))/3600 AS g FROM anh WHERE viec_id=$1", [a])).rows[0].g; assert.ok(gio > 47.9 && gio <= 48);
    const con0 = +(await V.pool.query("SELECT count(*) FROM anh WHERE du_lieu IS NOT NULL")).rows[0].count; assert.equal(await K.xoaCu(), 0, "chưa đủ 48 giờ thì giữ");
    await V.pool.query("UPDATE anh SET xoa_luc=now()-interval '1 second' WHERE viec_id=$1", [a]); assert.equal(await K.xoaCu(), 0, "chờ duyệt thì giữ");
    assert.equal((await goi(ql, "POST", `/viec/${a}/duyet`)).s, 200); assert.equal(await K.xoaCu(), 2, "duyệt xong mới xóa"); assert.equal(+(await V.pool.query("SELECT count(*) FROM anh WHERE du_lieu IS NOT NULL")).rows[0].count, con0 - 2);
    const ct = (await goi(ql, "GET", "/viec/" + a)).j; assert.ok(ct.anh.every(x => !x.con)); assert.equal((await goi(ql, "GET", "/anh/" + ct.anh[0].id)).s, 410); assert.equal((await goi(ql, "GET", "/anh?viec=" + a)).j.tong, 0);
    // Gửi lại bản nén của ảnh đã xóa
    const b = await giao("Dùng lại"), n = tin.length, r = (await p(b, await sharp(g).resize(500).jpeg({ quality: 60 }).toBuffer())).j; assert.match(r.nghi, new RegExp(`rất giống ảnh Hoa gửi ở việc #${a}`));
    assert.equal((await p(b, await veAnh(102))).j.nghi, undefined); await goi(hoa.ck, "POST", `/viec/${b}/nop`);
    const cb = await nhan(new RegExp(`gửi cho #${b} .*hình như là ảnh cũ`), n); assert.equal(cb.chat_id, "zL"); assert.ok(!tin.slice(n).some(m => m.chat_id === "G" && /cũ/.test(m.text)), "không nêu trong nhóm");
    const xem = async ck => (await goi(ck, "GET", "/viec/" + b)).j.anh.filter(x => x.nghi).length; assert.equal(await xem(ql), 1); assert.equal(await xem(hoa.ck), 1); assert.equal(await xem(minh.ck), 0); const ls = async ck => (await goi(ck, "GET", "/viec/" + b)).j.lich_su.some(x => /Cảnh báo/.test(x.noi_dung)); assert.ok(await ls(ql)); assert.ok(!await ls(minh.ck));
    assert.equal((await goi(ql, "GET", "/anh?nghi=1&viec=" + b)).j.tong, 1); const du = async ck => (await goi(ck, "GET", "/du-lieu")).j.viec.find(x => x.id === b).so_nghi; assert.equal(await du(ql), 1); assert.equal(await du(minh.ck), null);
    // Trả lại rồi nộp đúng ảnh vừa bị trả
    await goi(ql, "POST", `/viec/${b}/tra`); assert.match((await p(b, await veAnh(102))).j.nghi, new RegExp(`trùng ảnh Hoa gửi ở việc #${b}`)); await goi(hoa.ck, "POST", `/viec/${b}/nop`); await goi(ql, "POST", `/viec/${b}/duyet`);
    // Giờ chụp trước khi giao việc
    const d = await giao("Giờ chụp"); assert.match((await p(d, await veAnh(103, { chup: "2026:01:02 09:11:00" }))).j.nghi, /chụp lúc .*trước khi giao việc/);
    // Ảnh chưa nộp bị xóa thì phải gửi lại
    await V.pool.query("UPDATE anh SET xoa_luc=now() WHERE viec_id=$1", [d]); await K.xoaCu(); assert.equal((await goi(hoa.ck, "POST", `/viec/${d}/nop`)).s, 422);
    // Qua Zalo: người gửi được nhắc riêng
    const m = tin.length; await gui("zH", "zH", undefined, { photo_url: `http://127.0.0.1:${zp}/anh.jpg`, caption: "xong " + d }); assert.match((await nhan(new RegExp(`Nhận được \\d+ ảnh của #${d} `), m)).text, /hình như là ảnh cũ/); await goi(ql, "POST", `/viec/${d}/duyet`);
  });
  await t.test("gửi nhóm hỏng thì nhắn riêng", async () => {
    hongNhom = true; const n = tin.length;
    v3 = (await goi(ql, "POST", "/viec", { ten: "Đổi bảng giá", nguoi_id: hoa.id, han })).j.id;
    assert.equal((await nhan(/#\d+ Đổi bảng giá\n/, n)).chat_id, "zH"); hongNhom = false;
  });
  await t.test("nhắc hạn đúng một lần, không nhắc ban đêm", async () => {
    const { nhacHan } = await import("../bot.js"), dem = async re => +(await V.pool.query("SELECT count(*) FROM tin_di WHERE noi_dung ~ $1", [re])).rows[0].count;
    await V.pool.query("UPDATE viec SET han='2026-05-05T09:30:00+07', tao_luc='2026-05-01' WHERE id=" + v3);
    await nhacHan(new Date("2026-05-05T03:00:00+07:00")); assert.equal(await dem("sắp tới giờ|Nhắc nhẹ"), 0);
    const g = new Date("2026-05-05T08:00:00+07:00"); await nhacHan(g); await nhacHan(g);
    assert.equal(await dem(`(#${v3} .*sắp tới giờ|Nhắc nhẹ .*#${v3} )`), 1); assert.equal(await dem("Chào buổi sáng Hoa"), 1); assert.equal(await dem("Chào buổi sáng cả nhà"), 0);
    const h = new Date("2026-05-05T10:00:00+07:00"); await nhacHan(h); await nhacHan(h); assert.equal(await dem(`#${v3} .*(chưa thấy báo xong|quá giờ rồi)`), 1);
  });
  await t.test("việc lặp lại", async () => {
    const { giaoLap } = await import("../lap.js"), T = s => new Date(s + "+07:00"), m = { ten: "Vệ sinh tủ", nguoi_id: minh.id, thu: [1, 2, 3, 4, 5, 6, 7], gio_giao: "07:00", gio_han: "17:00", han_sau: 0, buoc: ["Lau"] };
    assert.equal((await goi(hoa.ck, "POST", "/lap", m)).s, 403); assert.equal((await goi(hoa.ck, "GET", "/lap")).s, 403);
    for (const x of [{ thu: [] }, { thu: [8] }, { gio_giao: "25:00" }, { gio_han: "06:00" }, { nguoi_id: 999 }, { ngay_thang: 3 }]) assert.equal((await goi(ql, "POST", "/lap", { ...m, ...x })).s, 400, JSON.stringify(x));
    const a = (await goi(ql, "POST", "/lap", m)).j.id, b = (await goi(ql, "POST", "/lap", { ...m, ten: "Kiểm hạn dùng", nguoi_id: hoa.id })).j.id;
    const dem = async () => +(await V.pool.query("SELECT count(*) FROM viec WHERE lap_id IS NOT NULL")).rows[0].count, tn = async () => (await V.pool.query("SELECT noi_dung FROM tin_di WHERE noi_dung LIKE 'Việc của mọi người%'")).rows;
    await V.pool.query("UPDATE viec_lap SET tu_luc='2027-03-01T08:00+07'");
    await giaoLap(T("2027-03-01T09:00")); assert.equal(await dem(), 0, "không giao bù buổi trước khi đặt lịch");
    await giaoLap(T("2027-03-02T06:59")); assert.equal(await dem(), 0);
    await Promise.all([giaoLap(T("2027-03-02T07:00")), giaoLap(T("2027-03-02T07:00"))]); assert.equal(await dem(), 2); assert.equal((await tn()).length, 1);
    await giaoLap(T("2027-03-03T18:00")); assert.equal(await dem(), 2, "quá hạn thì không giao");
    assert.equal((await goi(ql, "PATCH", "/lap/" + a, { bat: false })).s, 200); await giaoLap(T("2027-03-04T07:01")); assert.equal(await dem(), 3);
    const v = (await V.pool.query("SELECT * FROM viec WHERE lap_id=$1", [a])).rows[0]; assert.equal(+v.han, +T("2027-03-02T17:00")); assert.deepEqual(v.buoc, [{ n: "Lau", d: false }]);
    assert.equal((await goi(ql, "PATCH", "/lap/" + a, { bat: true })).s, 200); assert.ok((await goi(ql, "GET", "/lap")).j.find(x => x.id === a).lan_toi);
    await V.pool.query("UPDATE viec SET huy=TRUE WHERE lap_id IS NOT NULL");
    assert.equal((await goi(ql, "PATCH", "/nguoi/" + hoa.id, { hoat_dong: false })).s, 409);
    for (const x of [a, b]) assert.equal((await goi(ql, "DELETE", "/lap/" + x)).s, 200);
    await giaoLap(T("2027-03-05T07:01")); assert.equal(await dem(), 3); assert.equal((await goi(ql, "GET", "/lap")).j.length, 0);
  });
  await t.test("xem trước tin buổi sáng", async () => {
    let n = tin.length; await gui("zH", "zH", "Tin sáng"); assert.equal((await nhan(/Chào buổi sáng Hoa/, n)).chat_id, "zH"); assert.equal(tin.slice(n).length, 1);
    n = tin.length; await gui("zL", "G", "@Bot Giao Việc tin sáng"); await nhan(/nhắn riêng cho Lan/, n); assert.equal((await nhan(/Chào buổi sáng Lan/, n)).chat_id, "zL");
    n = tin.length; assert.equal((await goi(ql, "POST", "/thu-tin-sang")).s, 200); assert.equal((await nhan(/Chào buổi sáng Lan/, n)).chat_id, "zL"); assert.equal((await goi(minh.ck, "POST", "/thu-tin-sang")).s, 409);
    const m = (await import("../loi-nhan.js")).mauSang({ id: 1, ten: "Lan", vai: "quan_ly" }); assert.match(m, /không có thật/); for (const k of ["Đang trễ", "Hôm nay", "Sắp tới", "Chờ bạn duyệt", "nhóm đang trễ"]) assert.ok(m.includes(k), k);
  });
  await t.test("nhóm khách hàng tách khỏi nhóm việc", async () => {
    const K = async (tu, text, them) => { const n = tin.length, r = tu === "la" ? "zH" : tu; await gui(tu, "KH", text, { chat: { id: "KH", chat_type: "GROUP" }, ...them }); await gui(r, r, "việc của tôi"); await cho(() => tin.slice(n).find(m => m.chat_id === r && /hết việc|còn \d+ việc/.test(m.text))); return tin.slice(n).filter(m => m.chat_id === "KH").map(m => m.text); };
    const cu = (await V.pool.query("SELECT gia_tri FROM cau_hinh WHERE khoa='nhom'")).rows[0].gia_tri;
    assert.deepEqual(await K("la", "@Bot Giao Việc xin chào"), []);
    assert.match((await K("zL", "@Bot Giao Việc dùng nhóm này"))[0], /đang là nhóm khác/); assert.equal((await V.pool.query("SELECT gia_tri FROM cau_hinh WHERE khoa='nhom'")).rows[0].gia_tri, cu, "không lộ việc sang nhóm mới");
    assert.deepEqual(await K("zH", "@Bot Giao Việc dùng nhóm này gửi khuyến mãi"), []);
    assert.match((await K("zL", "@Bot Giao Việc dùng nhóm này gửi khuyến mãi"))[0], /gửi khuyến mãi vào nhóm này/);
    for (const [a, b] of [["zL", "việc của tôi"], ["zH", "việc của tôi"], ["zL", "tin sáng"], ["la", "giá bao nhiêu"], ["zL", "dùng nhóm này"]]) assert.deepEqual(await K(a, "@Bot Giao Việc " + b), [], b);
    assert.match((await K("zL", "@Bot Giao Việc ngừng gửi khuyến mãi"))[0], /ngừng gửi/);
  });
  await t.test("khuyến mãi vào nhóm khách", async () => {
    const M = await import("../khuyen-mai.js"), B = await import("../bot.js"), m = { ten: "Rau giảm 20%", noi_dung: "Áp dụng tại quầy", tu: "2026-01-01", den: "2099-01-05" }, T = s => new Date(s + "+07:00");
    assert.equal((await goi(hoa.ck, "GET", "/km")).s, 403); assert.equal((await goi(hoa.ck, "POST", "/km", m)).s, 403);
    for (const x of [{ ten: "" }, { tu: "2026-02-31" }, { den: "2025-01-01" }, { tu: "2020-01-01", den: "2020-01-02" }]) assert.equal((await goi(ql, "POST", "/km", { ...m, ...x })).s, 400);
    const a = (await goi(ql, "POST", "/km", m)).j.id; assert.equal((await goi(ql, "POST", `/km/${a}/gui`)).s, 409, "chưa chọn nhóm");
    assert.equal((await goi(ql, "POST", `/km/${a}/anh`, Buffer.from("x"), "image/jpeg")).s, 400); assert.equal((await goi(ql, "POST", `/km/${a}/anh`, JPG, "image/jpeg")).s, 200);
    const k = (await goi(ql, "GET", "/km")).j; assert.equal(k.nhom, false); assert.equal(k.lich.length, 3); const anh = await fetch(`${goc}/km/${k.ds[0].ma_anh}.jpg`); assert.equal(anh.status, 200); assert.equal((await anh.arrayBuffer()).byteLength, JPG.length); assert.equal((await fetch(goc + "/km/khong-co.jpg")).status, 404);
    let n = tin.length; assert.equal((await goi(ql, "POST", `/km/${a}/thu`)).s, 200); let x = await nhan(/RAU GIẢM 20%/, n); assert.equal(x.chat_id, "zL"); assert.equal(x.photo, `${goc}/km/${k.ds[0].ma_anh}.jpg`);
    assert.equal((await goi(hoa.ck, "POST", "/km/xem", m)).s, 403); assert.match((await goi(ql, "POST", "/km/xem", { ...m, san_pham: "Cà chua: 15k", dia_chi: "101 PVC" })).j.noi, /🍅 Cà chua: 15k[^]*📍 101 PVC/); assert.equal((await goi(ql, "POST", "/km/xem", { ...m, san_pham: "x\n".repeat(21) })).s, 400);
    assert.equal((await goi(ql, "PATCH", "/km/" + a, { san_pham: "Dưa leo: 12k", dia_chi: "101 PVC" })).s, 200); n = tin.length; await goi(ql, "POST", `/km/${a}/thu`); assert.match((await nhan(/Dưa leo/, n)).text, /🥒 Dưa leo: 12k[^]*📍 101 PVC/);
    hongAnh = true; n = tin.length; await goi(ql, "POST", `/km/${a}/thu`); x = await nhan(/RAU GIẢM 20%/, n); assert.match(x.text, /Xem ảnh: http/); assert.equal(x.photo, undefined); hongAnh = false;
    await V.pool.query("INSERT INTO cau_hinh VALUES('nhom_km','KH')"); const dem = async () => +(await V.pool.query("SELECT count(*) FROM tin_di WHERE chat='KH' AND noi_dung LIKE '%RAU GIẢM%'")).rows[0].count;
    assert.equal(await M.guiKhung(T("2027-05-01T07:59")), 0); assert.deepEqual((await Promise.all([M.guiKhung(T("2027-05-01T08:00")), M.guiKhung(T("2027-05-01T08:00"))])).sort(), [0, 1]); assert.equal(await M.guiKhung(T("2027-05-01T08:20")), 0);
    assert.equal(await M.guiKhung(T("2027-05-01T12:50")), 0, "trễ quá thì bỏ"); assert.equal(await M.guiKhung(T("2027-05-01T16:10")), 1); assert.equal(await dem(), 2);
    await goi(ql, "PATCH", "/km/" + a, { bat: false }); assert.equal(await M.guiKhung(T("2027-05-02T08:00")), 0); await goi(ql, "PATCH", "/km/" + a, { bat: true }); assert.equal(await M.guiKhung(T("2027-05-02T08:01")), 0, "bật lại giữa khung thì đợi khung sau"); assert.equal(await M.guiKhung(T("2100-01-01T08:00")), 0, "hết hạn");
    assert.equal((await goi(ql, "PATCH", "/km/" + a, { ten: "Tên mới" })).s, 200); assert.equal((await goi(ql, "DELETE", "/km/" + a)).s, 200); assert.equal((await fetch(`${goc}/km/${k.ds[0].ma_anh}.jpg`)).status, 404);
    await V.pool.query("DELETE FROM cau_hinh WHERE khoa='nhom_km'");
  });
  await t.test("đăng một lần đúng ngày giờ", async () => {
    const M = await import("../khuyen-mai.js"), T = s => new Date(s + ":00+07:00"), m = { ten: "Giỏ quà Tết", noi_dung: "Nguyên văn 🎁\n\nDòng hai", dang: "2098-01-02T18:30" };
    const them1 = async (x = {}, anh = true) => { const { s, j } = await goi(ql, "POST", "/km", { ...m, ...x }); assert.equal(s, 200, JSON.stringify(j)); if (anh) await goi(ql, "POST", `/km/${j.id}/anh`, JPG, "image/jpeg"); return j.id; };
    const xem = async id => (await goi(ql, "GET", "/km")).j.ds.find(k => k.id === id), day = () => goi(ql, "POST", "/thu-tin-sang"), khach = n => tin.slice(n).filter(x => x.chat_id === "KH");
    for (const x of [{ dang: "2020-01-02T18:30" }, { dang: "2098-02-31T18:30" }, { dang: "2098-01-02T23:00" }, { dang: "?" }, { noi_dung: "" }, { noi_dung: "x".repeat(1801) }]) assert.equal((await goi(ql, "POST", "/km", { ...m, ...x })).s, 400, JSON.stringify(x).slice(0, 60));
    assert.equal((await goi(ql, "POST", "/km/xem", m)).j.noi, m.noi_dung);
    await V.pool.query("INSERT INTO cau_hinh VALUES('nhom_km','KH')");
    const a = await them1(); assert.equal((await xem(a)).dang, m.dang);
    assert.equal(await M.guiKhung(T("2098-01-02T08:00")), 0, "không gửi theo khung");
    let n = tin.length; assert.equal(await M.guiDung(T("2098-01-02T07:59")), 0); assert.equal(await M.guiDung(T("2098-01-02T08:00")), 1); assert.equal(await M.guiDung(T("2098-01-02T08:01")), 0, "xem trước một lần");
    await day(); await nhan(/Xem trước đó nha\. 18h30 tối nay/, n); assert.equal(tin.slice(n).find(x => x.photo).text, m.noi_dung); assert.equal(khach(n).length, 0);
    await goi(ql, "PATCH", "/km/" + a, { noi_dung: "Sửa giá" }); assert.equal(await M.guiDung(T("2098-01-02T09:00")), 1, "sửa bài thì xem trước lại");
    assert.equal(await M.guiDung(T("2098-01-02T18:29")), 0); assert.deepEqual((await Promise.all([M.guiDung(T("2098-01-02T18:30")), M.guiDung(T("2098-01-02T18:30"))])).sort(), [0, 1]); assert.equal(await M.guiDung(T("2098-01-02T18:31")), 0);
    await day(); const p = await cho(() => khach(n)[0]); assert.equal(p.text, "Sửa giá"); assert.match(p.photo, /\/km\/.+\.jpg$/); await cho(async () => (await xem(a)).da_gui); assert.equal(khach(n).length, 1);
    // Tạm dừng, bỏ khi quá giờ
    const b = await them1(); await goi(ql, "PATCH", "/km/" + b, { bat: false }); assert.equal(await M.guiDung(T("2098-01-02T18:30")), 0); await goi(ql, "PATCH", "/km/" + b, { bat: true });
    n = tin.length; assert.equal(await M.guiDung(T("2098-01-02T19:01")), 1); await day(); await nhan(/chưa đăng được.*quá giờ hẹn/, n); assert.match((await xem(b)).dang_loi, /Chưa đăng/); assert.equal(khach(n).length, 0);
    // Đăng tay rồi thì đến giờ không đăng nữa
    const c = await them1(); n = tin.length; assert.equal((await goi(ql, "POST", `/km/${c}/gui`)).s, 200); await cho(() => khach(n)[0]); await cho(async () => (await xem(c)).da_gui); assert.equal(await M.guiDung(T("2098-01-02T18:30")), 0);
    // Ảnh bị từ chối: không gửi chữ thay, báo quản lý
    const d = await them1(); n = tin.length; hongAnh = true; await M.guiDung(T("2098-01-02T18:30")); await day(); await nhan(/chưa đăng được/, n); hongAnh = false; assert.equal(khach(n).length, 0);
    // Không rõ kết quả: không gửi lại
    const e = await them1(); n = tin.length; roi = true; await M.guiDung(T("2098-01-02T18:30")); await day(); await nhan(/không chắc đã lên/, n); roi = false; assert.equal(lanRoi, 1); assert.match((await xem(e)).dang_loi, /Không chắc/); assert.equal((await V.pool.query("SELECT count(*)::int AS n FROM tin_di WHERE km_id=$1 AND NOT xong", [e])).rows[0].n, 0);
    // App tắt giữa lúc gửi
    const g = await them1(); await V.pool.query("UPDATE khuyen_mai SET dang_xong=now() WHERE id=$1", [g]); n = tin.length; await V.pool.query("INSERT INTO tin_di(chat,noi_dung,km_id,lan) VALUES('KH','x',$1,1)", [g]); await day(); await nhan(/khởi động lại/, n); assert.equal(khach(n).length, 0);
    // Đổi về kiểu mỗi ngày
    assert.equal((await goi(ql, "PATCH", "/km/" + g, { dang: "", tu: "2026-01-01", den: "2099-01-05" })).s, 200); assert.equal((await xem(g)).dang, null);
    for (const i of [a, b, c, d, e, g]) await goi(ql, "DELETE", "/km/" + i); await V.pool.query("DELETE FROM cau_hinh WHERE khoa='nhom_km'");
  });
  await t.test("trợ lý đặt bài, gửi cách nhau 15 giây", async () => {
    const M = await import("../khuyen-mai.js"), T = s => new Date(s + ":00+07:00"), dang = "2098-03-01T12:45";
    const tl = (cach, u, b, ma = "ma-tro-ly") => fetch(goc + "/tro-ly/km" + u, { method: cach, headers: { "x-tro-ly": ma, "Content-Type": "application/json" }, body: b && JSON.stringify(b) }).then(async r => ({ s: r.status, j: await r.json() }));
    const bai = i => ({ ten: "Bài " + i, noi_dung: "Nội dung " + i, dang, anh: JPG.toString("base64") });
    for (const [c, b] of [["GET"], ["POST", bai(1)]]) assert.equal((await tl(c, "", b, "sai")).s, 401);
    for (const x of [{ anh: "" }, { anh: Buffer.from("<script>").toString("base64") }, { dang: "" }, { dang: "2020-01-01T12:45" }]) assert.equal((await tl("POST", "", { ...bai(1), ...x })).s, 400);
    assert.equal((await tl("GET", "")).j.bai.length, 0, "ảnh hỏng thì không để lại bài");
    const ids = []; for (const i of [1, 2, 3, 4]) ids.push((await tl("POST", "", bai(i))).j.id); assert.deepEqual((await tl("POST", "", bai(1))).j, { id: ids[0], da_co: true });
    assert.equal((await tl("POST", `/${ids[3]}/dung`)).s, 200); const x = (await tl("GET", "")).j; assert.equal(x.nhom, false); assert.deepEqual(x.bai.map(b => [b.bat, b.co_anh]), [[true, true], [true, true], [true, true], [false, true]]);
    await V.pool.query("INSERT INTO cau_hinh VALUES('nhom_km','KH')"); assert.equal(await M.guiDung(T(dang)), 3);
    const g = (await V.pool.query("SELECT km_id, extract(epoch FROM gui_sau-luc)::int AS s FROM tin_di WHERE km_id=ANY($1) ORDER BY id", [ids])).rows; assert.deepEqual(g.map(r => r.km_id), ids.slice(0, 3)); assert.deepEqual(g.slice(1).map(r => r.s), [15, 30]);
    await V.pool.query("DELETE FROM tin_di WHERE km_id=ANY($1)", [ids]); for (const i of ids) await goi(ql, "DELETE", "/km/" + i); await V.pool.query("DELETE FROM cau_hinh WHERE khoa='nhom_km'");
  });
  await t.test("nhiều nhóm khách", async () => {
    const M = await import("../khuyen-mai.js"), T = s => new Date(s + ":00+07:00"), ch = async () => (await V.pool.query("SELECT gia_tri FROM cau_hinh WHERE khoa='nhom_km'")).rows[0]?.gia_tri, day = () => goi(ql, "POST", "/thu-tin-sang");
    const K = (nhom, text, tu = "zL") => gui(tu, nhom, "@Bot Giao Việc " + text, { chat: { id: nhom, chat_type: "GROUP" } }), o = (n, c) => tin.slice(n).filter(x => x.chat_id === c);
    await V.pool.query("INSERT INTO cau_hinh VALUES('nhom_km','KH')"); let n = tin.length; // dữ liệu cũ: một nhóm
    await K("KH2", "dùng nhóm này gửi khuyến mãi"); await cho(async () => await ch() === "KH\nKH2"); await nhan(/vào 2 nhóm khách/, n); assert.equal(o(n, "KH").length, 0);
    await K("KH2", "dùng nhóm này gửi khuyến mãi"); await K("KH3", "dùng nhóm này gửi khuyến mãi", "zH"); await cho(() => o(n, "KH2").length === 2); assert.ok(o(n, "KH2").every(x => /^Ok, từ giờ/.test(x.text))); n = tin.length; for (const g of ["KH", "KH2"]) await K(g, "việc của tôi"); await day(); await nhan(/Chào buổi sáng/, n);
    assert.equal(await ch(), "KH\nKH2", "không thêm trùng, nhân viên không thêm được"); assert.equal(o(n, "KH").length + o(n, "KH2").length, 0, "không lộ việc ở cả hai nhóm"); assert.equal((await goi(ql, "GET", "/km")).j.so_nhom, 2);
    const them1 = async (ten, dang) => { const id = (await goi(ql, "POST", "/km", { ten, noi_dung: ten, dang })).j.id; await goi(ql, "POST", `/km/${id}/anh`, JPG, "image/jpeg"); return id; }, xem = async id => (await goi(ql, "GET", "/km")).j.ds.find(k => k.id === id);
    // Hai bài cùng giờ: mỗi nhóm đủ hai bài, trong mỗi nhóm cách 15 giây
    const a = await them1("Bài A", "2098-04-01T09:00"), b = await them1("Bài B", "2098-04-01T09:00"); assert.equal(await M.guiDung(T("2098-04-01T09:00")), 2); assert.equal(await M.guiDung(T("2098-04-01T09:00")), 0);
    assert.deepEqual((await V.pool.query("SELECT chat, km_id, extract(epoch FROM gui_sau-luc)::int AS s FROM tin_di WHERE km_id=ANY($1) ORDER BY id", [[a, b]])).rows.map(r => [r.chat, r.km_id, r.s]), [["KH", a, 0], ["KH2", a, 0], ["KH", b, 15], ["KH2", b, 15]]);
    await V.pool.query("UPDATE tin_di SET gui_sau=now() WHERE km_id=$1", [b]); n = tin.length; await day(); await cho(async () => (await xem(a)).da_gui && (await xem(b)).da_gui);
    // Một nhóm lỗi: nhóm kia vẫn nhận, báo một lần, gửi lại chỉ vào nhóm lỗi
    const c = await them1("Bài C", "2098-04-02T09:00"); n = tin.length; hongChat = "KH2"; await M.guiDung(T("2098-04-02T09:00")); await day(); const bao = await nhan(/chắc chắn lên được 1\/2 nhóm.*thứ 2/, n); assert.equal(bao.chat_id, "zL"); hongChat = "";
    assert.deepEqual([o(n, "KH").length, o(n, "KH2").length], [1, 0]); assert.match((await xem(c)).dang_loi, /1\/2 nhóm/); assert.equal((await xem(c)).da_gui, null);
    n = tin.length; assert.equal((await goi(ql, "POST", `/km/${c}/gui`)).s, 200); await cho(async () => (await xem(c)).da_gui); assert.deepEqual([o(n, "KH").length, o(n, "KH2").length], [0, 1]); assert.equal((await xem(c)).dang_loi, null);
    n = tin.length; assert.equal((await goi(ql, "POST", `/km/${c}/gui`)).s, 200); await cho(() => o(n, "KH").length && o(n, "KH2").length); // đăng lại cả bài thì đủ hai nhóm
    // Khung mỗi ngày cũng vào cả hai nhóm
    const d = (await goi(ql, "POST", "/km", { ten: "Mỗi ngày", noi_dung: "x", tu: "2026-01-01", den: "2099-01-05" })).j.id; await M.guiKhung(T("2098-05-01T08:00")); assert.deepEqual((await V.pool.query("SELECT chat FROM tin_di WHERE noi_dung LIKE '%MỖI NGÀY%' ORDER BY id")).rows.map(r => r.chat), ["KH", "KH2"]);
    await K("KH", "ngừng gửi khuyến mãi"); await cho(async () => await ch() === "KH2"); await K("KH2", "ngừng gửi khuyến mãi"); await cho(async () => await ch() === undefined);
    for (const i of [a, b, c, d]) await goi(ql, "DELETE", "/km/" + i);
  });
  await t.test("khóa thành viên", async () => {
    assert.equal((await goi(ql, "PATCH", "/nguoi/" + hoa.id, { hoat_dong: false })).s, 409);
    assert.equal((await goi(ql, "PATCH", "/viec/" + v3, { ten: "Đổi bảng giá", nguoi_id: minh.id, han })).s, 200);
    assert.equal((await goi(ql, "PATCH", "/nguoi/" + hoa.id, { hoat_dong: false })).s, 200);
    assert.equal((await goi(hoa.ck, "GET", "/du-lieu")).s, 401);
    assert.equal((await goi(ql, "PATCH", "/nguoi/1", { vai: "nhan_vien" })).s, 409);
  });
});
