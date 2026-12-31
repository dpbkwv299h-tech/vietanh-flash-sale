const test = require("node:test"), A = require("node:assert"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { tao, zalo, kiemTra } = require("./dang_tin.cjs");
const T = s => Date.parse(`2027-01-02T${s}:00+07:00`);
function dung(o = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "bot-")), gui = []; fs.writeFileSync(path.join(d, "a.jpg"), "x");
  const x = { now: T("07:00"), loiAnh: null }; const api = { nhan: async (c, s) => gui.push(["chu", c, s]), anh: async (c, f, s) => { if (x.loiAnh?.(c)) throw x.loiAnh(c); gui.push(["anh", c, s]); } };
  const cfg = { api, lich: [{ ma: "m1", ngay: "2027-01-02", gio: "18:30", xem_truoc: "08:00", tin: 1 }], tin: [{ so: 1, ten: "Giỏ", anh: "a.jpg", chu: "Nội dung" }], duLieu: d, tepTT: path.join(d, "tt.json"), nhomThu: "T", nhomKhach: "K", gio: () => x.now, log() {}, ...o };
  return Object.assign(x, { gui, cfg, bot: tao(cfg), khach: () => gui.filter(g => g[1] === "K"), noi: (text, id = "T", chat_type = "GROUP") => x.bot.lenh({ message: { chat: { id, chat_type }, from: { id: "u" }, text } }) });
}
test("xem trước rồi đăng đúng giờ, đúng một lần kể cả khởi động lại", async () => {
  const x = dung(); await x.bot.nhip(); A.equal(x.gui.length, 0);
  x.now = T("08:00"); await x.bot.nhip(); await x.bot.nhip(); A.equal(x.gui.filter(g => g[0] === "anh" && g[1] === "T").length, 1); A.equal(x.khach().length, 0);
  x.now = T("18:29"); await x.bot.nhip(); A.equal(x.khach().length, 0);
  x.now = T("18:30"); await x.bot.nhip(); await x.bot.nhip(); await tao(x.cfg).nhip(); A.deepEqual(x.khach(), [["anh", "K", "Nội dung"]]);
});
test("lệnh dừng hủy tin; nhóm khách không ra lệnh được", async () => {
  const x = dung(); x.now = T("08:00"); await x.bot.nhip(); await x.noi("@Bot dừng", "K"); A.equal(x.bot.tt.lich.m1.dang, undefined); A.equal(x.khach().length, 0);
  await x.noi("@Bot BHX dừng"); x.now = T("18:30"); await x.bot.nhip(); A.equal(x.khach().length, 0);
});
test("dừng hết, tiếp tục", async () => {
  const x = dung(); x.now = T("08:00"); await x.bot.nhip(); await x.noi("@Bot dừng hết"); await x.noi("@Bot tiếp tục"); x.now = T("18:31"); await x.bot.nhip(); A.equal(x.khach().length, 1);
  const y = dung(); y.now = T("08:00"); await y.bot.nhip(); await y.noi("@Bot Dừng hết"); y.now = T("18:31"); await y.bot.nhip(); A.equal(y.khach().length, 0);
});
test("không xem trước được thì không đăng; quá 30 phút thì bỏ", async () => {
  const x = dung(); x.loiAnh = c => c === "T" && new Error("hỏng"); x.now = T("08:00"); await x.bot.nhip(); x.now = T("18:30"); await x.bot.nhip(); A.equal(x.khach().length, 0);
  const y = dung(); y.now = T("08:00"); await y.bot.nhip(); y.now = T("19:01"); await y.bot.nhip(); A.equal(y.khach().length, 0); A.equal(y.bot.tt.lich.m1.dang, "tre");
});
test("đăng lỗi hoặc không rõ kết quả thì không tự gửi lại", async () => {
  const x = dung(); x.now = T("08:00"); await x.bot.nhip(); x.loiAnh = c => c === "K" && Object.assign(new Error("mất mạng"), { khongRo: true });
  x.now = T("18:30"); await x.bot.nhip(); x.loiAnh = null; await x.bot.nhip(); A.equal(x.khach().length, 0); A.match(x.gui.at(-1)[2], /Có thể tin đã lên/);
});
test("chưa có nhóm khách thì đăng vào nhóm thử; chưa có nhóm thử thì chỉ trả mã nhóm", async () => {
  const x = dung({ nhomKhach: "" }); x.now = T("08:00"); await x.bot.nhip(); x.now = T("18:30"); await x.bot.nhip(); A.equal(x.gui.filter(g => g[0] === "anh" && g[1] === "T").length, 2);
  const y = dung({ nhomThu: "", nhomKhach: "" }); y.now = T("18:30"); await y.bot.nhip(); await y.noi("@Bot id", "zgr-1"); A.deepEqual(y.gui, [["chu", "zgr-1", "Mã của nhóm này: zgr-1"]]);
});
test("kiểm tra dữ liệu", () => { const x = dung(); A.deepEqual(kiemTra(x.cfg.lich, x.cfg.tin, x.cfg.duLieu), []); A.equal(kiemTra([{ ...x.cfg.lich[0], tin: 9 }], [{ so: 1, anh: "b.jpg", chu: "[Cần xác nhận]" }], x.cfg.duLieu).length, 3); });
test("gọi API: tải ảnh multipart, lỗi không lộ mã bot", async () => {
  const nhan = []; const sv = http.createServer((q, r) => { const b = []; q.on("data", c => b.push(c)).on("end", () => { nhan.push([q.url, q.headers["content-type"], Buffer.concat(b).toString()]); r.end(JSON.stringify(q.url.endsWith("getUpdates") ? { ok: false, error_code: 408 } : q.url.endsWith("sendMessage") ? { ok: false, error_code: 400, description: "sai" } : { ok: true, result: { message_id: "1" } })); }); });
  await new Promise(r => sv.listen(0, r)); const goc = `http://127.0.0.1:${sv.address().port}`, f = path.join(os.tmpdir(), "bot-thu.jpg"); fs.writeFileSync(f, "ANH");
  const z = zalo("1:mat", goc); await z.anh("K", f, "chào"); A.match(nhan[0][1], /^multipart\/form-data/); for (const s of ['name="chat_id"', 'name="caption"', 'name="photo"; filename="bot-thu.jpg"', "ANH"]) A.ok(nhan[0][2].includes(s));
  A.deepEqual(await z.nghe(), []); await A.rejects(z.nhan("K", "x"), e => !e.message.includes("mat") && !e.khongRo); sv.close();
  await A.rejects(z.nhan("K", "x"), e => e.khongRo && !e.message.includes("1:mat"));
});
