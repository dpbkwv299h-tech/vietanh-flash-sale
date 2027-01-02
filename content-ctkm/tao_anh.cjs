// Tạo ảnh gửi kèm tin Zalo: node content-ctkm/tao_anh.cjs <tin.json> <thư mục ra>
// tin.json là mảng, mỗi tin một ảnh 1080x1350 (xuất gấp đôi):
// { file, tieu_de, phu_de, chinh: [1-3 món], phu: [0, 2 hoặc 3 món], dieu_kien, ghi_chu?, ngay_nhan, ngay, nhan?, dau?, nen?, nhap? }
//   món: { ten, gia, gia_cu?, chu?, hinh?, hinh2?, nguong?, da_giac?, canh? }
// chinh: món đầu đứng giữa, to nhất; món 2 bên trái, món 3 bên phải. Không có phu thì món chính được phóng to.
// phu: ô kem ở dưới, không có hinh thì chỉ hiện chữ.
// gia "50.000", gia_cu "65.000" (tự gạch ngang), chu: dòng nhỏ thay giá cũ, ví dụ "giá 1 hộp", "Mua lẻ 65.000đ".
// nhan: điều kiện sát giá món giữa, ví dụ "Mua từ 3 giỏ, mỗi giỏ". dau: ["GIẢM", "50%"] là dấu tròn.
// ngay_nhan "Áp dụng đến", ngay "31/12/2030". nen: "tet" (mặc định) hoặc "xanh" cho đợt không phải Tết.
// Mẫu "anh-chup" cho một món có ảnh chụp thật, ảnh phủ nửa trên, 1-2 ô giá ở dưới:
// { file, mau: "anh-chup", tieu_de, phu_de, hinh, tam?, gia: [{ ten, gia, chu, nhan? }], ngay_nhan?, ngay?, nhap? }
//   gia: ô cuối tô vàng, to nhất. nhan: dấu đỏ trên ô, ví dụ "Tiết kiệm 5.000đ". tam: "50% 30%" là chỗ cần thấy khi ảnh bị cắt.
// file đuôi .jpg thì xuất JPEG cho nhẹ, nên dùng với mẫu này.
// Hình (đường dẫn so với tin.json) nền trắng được tự tách nền. Vỏ hộp trắng bị mất thì giảm hoặc tăng nguong (mặc định 242),
// vẫn mất thì ghi da_giac: [[x,y],...] là các góc hộp tính theo điểm ảnh gốc. canh: true giữ nguyên hình chụp có khung cảnh.
// hinh2: hình hộp thứ hai đặt cạnh, khi một giá áp dụng cho hai loại.
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");

const [tep, ra] = process.argv.slice(2);
if (!tep || !ra) { console.error("Cách dùng: node content-ctkm/tao_anh.cjs <tin.json> <thư mục ra>"); process.exit(1); }
const goc = path.dirname(path.resolve(tep));
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const uri = p => {
  const b = fs.readFileSync(p);
  const k = b[0] === 0x89 ? "png" : b[0] === 0xff ? "jpeg" : b.slice(8, 12).toString() === "WEBP" ? "webp" : null;
  if (!k) throw new Error("Không phải file ảnh: " + p);
  return `data:image/${k};base64,${b.toString("base64")}`;
};
const mau = f => path.join(__dirname, "mau", f);
const thongTin = fs.readFileSync(path.join(__dirname, "thong_tin.md"), "utf8");
const o = ten => { const v = (thongTin.match(new RegExp(`^- ${ten}:(.*)$`, "m"))?.[1] ?? "").trim(); return v.startsWith("(điền") ? "" : v; };
const sieuThi = o("Tên siêu thị");
if (!sieuThi) console.error("Chú ý: thong_tin.md chưa có tên siêu thị, ảnh sẽ không có dòng địa chỉ.");

const VN = "U+102-103,U+110-111,U+128-129,U+168-169,U+1A0-1A1,U+1AF-1B0,U+300-309,U+323,U+329,U+1EA0-1EF9,U+20AB", LA = "U+0-FF,U+2013-2014,U+2018-201D";
const font = [["BV", 800, "normal", "be-vietnam-pro-%-800-normal"], ["BV", 900, "italic", "be-vietnam-pro-%-900-italic"], ["LB", 400, "normal", "lobster-%-400-normal"]]
  .flatMap(([f, w, s, t]) => [["latin", LA], ["vietnamese", VN]].map(([b, u]) => `@font-face{font-family:${f};font-weight:${w};font-style:${s};unicode-range:${u};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "font", t.replace("%", b) + ".woff2")).toString("base64")})}`)).join("");

const css = `${font}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;position:relative;overflow:hidden;font-family:BV;font-weight:800;color:#fff}
.a{position:absolute}
.logo{left:390px;top:0;width:300px;border-radius:0 0 18px 18px;box-shadow:0 6px 16px #0006}
.h1,.sub{left:50%;transform:translateX(-50%);white-space:nowrap;text-align:center}
.h1{top:92px;font:400 122px/1.2 LB;color:#ffe27a;-webkit-text-stroke:12px var(--vien);paint-order:stroke fill;filter:drop-shadow(0 7px 0 var(--vien2)) drop-shadow(0 10px 14px #0007)}
.sub{top:246px;font-size:33px;text-shadow:0 3px 10px var(--vien2),0 0 4px var(--vien2)}
.lon .h1{top:104px;font-size:156px}.lon .sub{top:292px;font-size:35px}
.im{display:flex;align-items:flex-end;justify-content:center;gap:8px}
.im img{min-width:0;max-width:100%;max-height:100%;object-fit:contain;object-position:bottom;filter:drop-shadow(0 12px 10px #0007) drop-shadow(0 0 22px #ffcf5a44)}
.im.hai img{max-width:calc(50% - 4px)}.im img.r{border-radius:16px}
.tag{background:linear-gradient(#e3131f,#b3060f);border:4px solid #ffd968;border-radius:22px;text-align:center;box-shadow:0 8px 18px #0007;white-space:nowrap;padding:8px 6px}
.tag .n{font-size:22px;line-height:1.2}.p{font-weight:900;font-style:italic;letter-spacing:-1px;line-height:1.03;white-space:nowrap}
.tag .p{color:#ffe25c;font-size:46px}.tag .o{font-size:20px;line-height:1.25;color:#ffe9d6}
.hero{background:linear-gradient(#fff3b8,#ffd23f);border-color:#fff}
.hero .n{color:#a10812;font-size:25px}.hero .p{color:#d30f1b;font-size:62px}.hero .o{color:#7b1a10;font-size:22px}
.lon .tag .n{font-size:24px}.lon .tag .p{font-size:54px}.lon .tag .o{font-size:21px}
.lon .hero .n{font-size:29px}.lon .hero .p{font-size:80px}.lon .hero .o{font-size:24px}
.u{font-size:.42em;vertical-align:.62em;letter-spacing:0;margin-left:3px}
s{text-decoration-thickness:2px}
.pill{transform:translate(-50%,-50%);left:540px;height:50px;line-height:44px;padding:0 20px;border-radius:25px;background:#0a7d3c;border:3px solid #fff;font-size:25px;white-space:nowrap;box-shadow:0 5px 10px #0006}
.pan{left:26px;right:26px;top:884px;height:322px;display:flex;gap:16px}
.cd{flex:1;min-width:0;background:linear-gradient(#fffdf4,#ffefc4);border:4px solid #ffd968;border-radius:22px;color:#6d1208;text-align:center;padding:10px 12px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;box-shadow:0 8px 18px #0007}
.ph{height:146px;width:100%;display:flex;align-items:center;justify-content:center}.ph img{max-width:100%;max-height:146px;mix-blend-mode:multiply}.ph img.r{border-radius:12px;mix-blend-mode:normal}
.cd .n{font-size:22px;line-height:1.22;text-wrap:balance}.cd .p{color:#d30f1b;font-size:46px}.cd .o{font-size:20px;line-height:1.2}
.w{flex-direction:row;gap:14px}.w .ph{height:270px;width:50%}.w .ph img{max-height:250px;width:100%;height:100%;object-fit:contain}.w .ct{flex:1;min-width:0}
.w .n,.t .n{font-size:27px}.w .p{font-size:50px}.t .p{font-size:54px}.w .o,.t .o{font-size:24px}.t{justify-content:center}.t .n{margin-bottom:12px}
.seal{left:84px;top:306px;width:200px;height:200px;background:#ffd23f;color:#c20d18;border:6px solid #fff;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;font:italic 900 33px/1.05 BV;transform:rotate(-8deg);box-shadow:0 8px 18px #0007}.seal b{font-size:50px;font-weight:900}
.ck{left:0;right:0;bottom:0;height:128px;background:linear-gradient(#0a7d3c,#04542a);border-top:5px solid #ffd23c;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:0 48px var(--day)}
.ck b{font-size:31px;color:#ffe25c;line-height:1.2;display:block}.ck i{font-style:normal;font-size:24px;display:block;line-height:1.35}.ph2{text-align:right;white-space:nowrap}
.dc{left:0;right:0;bottom:0;height:42px;line-height:41px;background:#ffd23c;color:#04542a;text-align:center;font-size:25px;white-space:nowrap}
.nh{left:0;top:40px;background:#111;color:#fff;font-size:22px;padding:8px 16px;border-radius:0 14px 14px 0;max-width:370px}
.chup{background:#04572b!important}.chup .logo{height:92px;width:auto;left:50%;transform:translateX(-50%);border-radius:0 0 22px 22px;box-shadow:none}
.nen{left:0;top:110px;width:1080px;height:900px;object-fit:cover}
.mo{inset:0 0 auto;height:400px;background:linear-gradient(#04572b 30%,#04572be0 62%,#04572b00)}.mo2{left:0;right:0;top:770px;height:250px;background:linear-gradient(#04572b00,#04572b 92%)}
.chup .h1{top:100px;font:400 136px/1.15 LB;color:#ffe45c;-webkit-text-stroke:0;filter:none;text-shadow:0 5px 0 #02371a,0 10px 22px #0008}.chup .sub{top:262px;font-size:36px;text-shadow:0 2px 8px #000a}
.og{top:920px;left:50px;right:50px;height:276px;display:flex;gap:28px}
.gi{flex:1;min-width:0;position:relative;background:#fff;color:#04572b;border-radius:30px;text-align:center;display:flex;flex-direction:column;justify-content:center;box-shadow:0 14px 34px #0007}
.gi .n{font-size:36px;white-space:nowrap}.gi .p{font-size:88px;line-height:1.2;letter-spacing:-3px}.gi .p .u{font-size:.5em;vertical-align:.55em;margin:0}.gi .o{font-size:30px;white-space:nowrap}
.gi:last-child{flex:1.55;background:linear-gradient(#ffe95f,#ffc81c);color:#c4130c}.gi:last-child .p{font-size:118px}
.dd{position:absolute;top:-34px;right:26px;background:#d3170e;color:#fff;border-radius:40px;padding:8px 26px;font-size:30px;white-space:nowrap}
.hn{top:1222px;width:100%;text-align:center;font-size:34px;color:#ffe45c}.chup .dc{height:72px;line-height:70px;background:#ffe45c;color:#04572b;font-size:33px}`;

const gia = g => `${esc(String(g).replace(/đ$/, ""))}<span class="u">đ</span>`;
const chu = s => `<div class="n vua">${esc(s.ten)}</div><div class="p">${gia(s.gia)}</div>${s.gia_cu || s.chu ? `<div class="o vua">${s.gia_cu ? `<s>${esc(String(s.gia_cu).replace(/đ$/, ""))}đ</s> ` : ""}${esc(s.chu)}</div>` : ""}`;
const anh = (s, k, tach) => { const p = s[k]; return p ? `<img class="${s.canh ? "r" : tach ? "tach" : ""}" data-ng="${+s.nguong || 242}" data-dg='${k === "hinh" && s.da_giac ? JSON.stringify(s.da_giac) : ""}' src="${uri(path.resolve(goc, p))}">` : ""; };

const trangChup = t => `<!doctype html><html lang="vi"><meta charset="utf-8"><style>${css}</style><body class="chup">
<img class="a nen" style="object-position:${esc(t.tam ?? "50% 50%")}" src="${uri(path.resolve(goc, t.hinh))}"><div class="a mo"></div><div class="a mo2"></div>
<img class="a logo" src="${uri(mau("logo.png"))}"><div class="a h1 vua" data-max="1000">${esc(t.tieu_de)}</div><div class="a sub vua" data-max="960">${esc(t.phu_de)}</div>
<div class="a og">${t.gia.map(s => `<div class="gi">${s.nhan ? `<span class="dd">${esc(s.nhan)}</span>` : ""}<div class="n vua">${esc(s.ten)}</div><div class="p vua">${gia(s.gia)}</div><div class="o vua">${esc(s.chu)}</div></div>`).join("")}</div>
${t.nhap ? `<div class="a nh">BẢN NHÁP: ${esc(t.nhap)}</div>` : ""}${t.ngay ? `<div class="a hn">${esc(t.ngay_nhan)} ${esc(t.ngay)}</div>` : ""}
${sieuThi ? `<div class="a dc">${esc(sieuThi)}</div>` : ""}</body></html>`;

function trang(t) {
  const phu = t.phu ?? [], lon = !phu.length, tet = (t.nen ?? "tet") === "tet";
  // [trái, rộng, đáy, cao] của hình; [tâm, trên, rộng] của thẻ giá
  const mot = t.chinh.length === 1;
  const vt = lon
    ? [[mot ? 160 : 276, mot ? 760 : 528, 1026, 654], [20, 352, 966, 480], [718, 338, 966, 480]]
    : [[mot ? 130 : 330, mot ? 820 : 420, 738, mot ? 430 : 395], [20, 330, 728, 340], [730, 330, 728, 340]];
  const the = lon ? [[540, 982, 406], [176, 962, 300], [904, 962, 300]] : [[540, 724, mot ? 420 : 370], [180, 734, 300], [900, 734, 300]];
  const nen = tet ? `url(${uri(mau("nen-tet.jpg"))}) 0 ${lon ? 0 : -232}px/1080px 1350px no-repeat #5c0209`
    : `radial-gradient(ellipse 440px 80px at 50% ${lon ? 1010 : 760}px,#ffe58a 0 60%,#e0a92e 98%,transparent 100%),radial-gradient(circle at 50% 42%,#5cc04c,#0b8a3e 48%,#04542a)`;
  const thu = [1, 2, 0].filter(i => t.chinh[i]);
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><style>${css}</style><body class="${lon ? "lon" : ""}" style="background:${nen};--day:${sieuThi ? 42 : 0}px;--vien:${tet ? "#8d0710" : "#04542a"};--vien2:${tet ? "#5e0208" : "#033a1d"}">
<img class="a logo" src="${uri(mau("logo.png"))}"><div class="a h1 vua" data-max="${lon ? 760 : 850}">${esc(t.tieu_de)}</div><div class="a sub vua" data-max="860">${esc(t.phu_de)}</div>
${thu.map(i => { const [x, w, d, h] = vt[i], s = t.chinh[i]; return `<div class="a im ${s.hinh2 ? "hai" : ""}" style="left:${x}px;top:${d - h}px;width:${w}px;height:${h}px">${anh(s, "hinh", 1)}${anh(s, "hinh2", 1)}</div>`; }).join("")}
${thu.map(i => { const [c, y, w] = the[i]; return `<div class="a tag ${i ? "" : "hero"}" style="left:${c - w / 2}px;top:${y}px;width:${w}px;${!i && t.nhan ? "padding-top:30px" : ""}">${chu(t.chinh[i])}</div>`; }).join("")}
${t.nhan ? `<div class="a pill" style="top:${the[0][1]}px">${esc(t.nhan)}</div>` : ""}
${t.dau ? `<div class="a seal"><span>${esc(t.dau[0])}</span><b>${esc(t.dau[1])}</b></div>` : ""}
${lon ? "" : `<div class="a pan">${phu.map(s => `<div class="cd ${s.hinh ? (phu.length < 3 ? "w" : "") : "t"}">${s.hinh ? `<div class="ph">${anh(s, "hinh", 0)}</div>` : ""}<div class="ct">${chu(s)}</div></div>`).join("")}</div>`}
${t.nhap ? `<div class="a nh">BẢN NHÁP: ${esc(t.nhap)}</div>` : ""}
<div class="a ck"><div><b>${esc(t.dieu_kien)}</b><i>${esc(t.ghi_chu)}</i></div><div class="ph2"><i>${esc(t.ngay_nhan)}</i><b>${esc(t.ngay)}</b></div></div>
${sieuThi ? `<div class="a dc">${esc(sieuThi)}</div>` : ""}</body></html>`;
}

// Chạy trong trang: cắt dải trắng quanh ảnh chụp (ảnh tải từ sàn hay bị chèn cho vuông)
async function catVien() {
  const im = document.querySelector(".nen"); if (!im) return;
  const w = im.naturalWidth, h = im.naturalHeight, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d"); g.drawImage(im, 0, 0);
  const p = g.getImageData(0, 0, w, h).data, tr = (x, y) => { const i = (y * w + x) * 4; return Math.min(p[i], p[i + 1], p[i + 2]) > 244; };
  const day = (n, f) => { let k = 0; for (let i = 0; i < n; i += 4) k += f(i); return k > n / 4 * .98; }, hang = y => day(w, x => tr(x, y)), cot = x => day(h, y => tr(x, y));
  let y0 = 0, y1 = h, x0 = 0, x1 = w; while (y0 < h / 3 && hang(y0)) y0++; while (y1 > h * 2 / 3 && hang(y1 - 1)) y1--; while (x0 < w / 3 && cot(x0)) x0++; while (x1 > w * 2 / 3 && cot(x1 - 1)) x1--;
  if (x1 - x0 === w && y1 - y0 === h) return;
  const r = Object.assign(document.createElement("canvas"), { width: x1 - x0, height: y1 - y0 }); r.getContext("2d").drawImage(c, -x0, -y0); im.src = r.toDataURL(); await im.decode();
}
// Chạy trong trang: tách nền trắng từ mép ảnh vào, cắt sát sản phẩm
async function tachNen() {
  for (const im of document.querySelectorAll("img.tach")) {
    const w = im.naturalWidth, h = im.naturalHeight, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d");
    if (im.dataset.dg) { const d = JSON.parse(im.dataset.dg); g.beginPath(); d.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.clip(); }
    g.drawImage(im, 0, 0);
    const D = g.getImageData(0, 0, w, h), p = D.data, ng = +im.dataset.ng;
    let coAlpha = false; for (let i = 3; i < p.length; i += 4) if (p[i] < 250) { coAlpha = true; break; }
    if (!coAlpha) {
      const n = new Uint8Array(w * h), q = [];
      const them = i => { if (!n[i] && Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) >= ng) { n[i] = 1; q.push(i); } };
      for (let x = 0; x < w; x++) { them(x); them((h - 1) * w + x); }
      for (let y = 0; y < h; y++) { them(y * w); them(y * w + w - 1); }
      while (q.length) { const i = q.pop(), x = i % w; if (x) them(i - 1); if (x < w - 1) them(i + 1); if (i >= w) them(i - w); if (i < w * (h - 1)) them(i + w); }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // mép mềm: trung bình 3x3 rồi co vào nửa điểm ảnh
        let s = 0, k = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (y + a >= 0 && y + a < h && x + b >= 0 && x + b < w) { k++; s += 1 - n[(y + a) * w + x + b]; }
        p[(y * w + x) * 4 + 3] = Math.max(0, Math.min(255, (s / k - .5) * 510));
      }
      g.putImageData(D, 0, 0);
    }
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p[(y * w + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const r = Object.assign(document.createElement("canvas"), { width: x1 - x0 + 1, height: y1 - y0 + 1 });
    r.getContext("2d").drawImage(c, -x0, -y0); im.src = r.toDataURL(); await im.decode();
    const k = im.parentElement, hai = k.classList.contains("hai"), kw = hai ? k.clientWidth / 2 - 4 : k.clientWidth, tl = Math.min(kw / r.width, k.clientHeight / r.height);
    im.style.width = r.width * tl + "px"; im.style.height = r.height * tl + "px";
  }
}
// Chạy trong trang: thu nhỏ chữ cho vừa khung, trả về chỗ vẫn tràn
function vuaChu() {
  const loi = [];
  for (const e of document.querySelectorAll(".vua")) {
    if (e.closest(".cd")) continue;
    const max = +e.dataset.max || e.parentElement.clientWidth - 16, r = document.createRange(); r.selectNodeContents(e);
    const goc = parseFloat(getComputedStyle(e).fontSize); let f = goc;
    while (r.getBoundingClientRect().width > max && f > goc * .74) e.style.fontSize = (f -= 1) + "px";
    if (r.getBoundingClientRect().width > max) loi.push(e.textContent);
  }
  for (const e of document.querySelectorAll(".cd,.ck,.p,.dc,.nh")) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + (e.matches(".p,.dc") ? 30 : 1)) loi.push(e.textContent.trim());
  for (const e of document.querySelectorAll(".cd .p")) if (e.getBoundingClientRect().right > e.closest(".cd").getBoundingClientRect().right - 6) loi.push(e.textContent);
  return loi;
}

(async () => {
  const ds = JSON.parse(fs.readFileSync(tep, "utf8"));
  fs.mkdirSync(ra, { recursive: true });
  const br = await chromium.launch();
  const lam = async t => {
    const chup = t.mau === "anh-chup";
    if (t.mau && !chup) throw new Error(`${t.file}: không có mẫu "${t.mau}"`);
    if (chup) { if (!t.hinh || ![1, 2].includes(t.gia?.length)) throw new Error(`${t.file}: mẫu anh-chup cần hinh và 1-2 giá`); }
    else if (!(t.chinh?.length >= 1 && t.chinh.length <= 3) || ![0, 2, 3].includes((t.phu ?? []).length)) throw new Error(`${t.file}: cần 1-3 món chính và 0, 2 hoặc 3 món phụ`);
    const pg = await br.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
    await pg.setContent(chup ? trangChup(t) : trang(t));
    await pg.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
    await pg.evaluate(chup ? catVien : tachNen);
    const tran = await pg.evaluate(vuaChu);
    if (tran.length) { process.exitCode = 1; console.error(`LỖI ${t.file}: chữ bị tràn: ${tran.join(" | ")}`); }
    const p = path.join(ra, t.file); await pg.screenshot(/\.jpe?g$/i.test(p) ? { path: p, type: "jpeg", quality: 88 } : { path: p }); await pg.close(); console.log(p);
  };
  try { for (let i = 0; i < ds.length; i += 4) await Promise.all(ds.slice(i, i + 4).map(lam)); } catch (e) { console.error("LỖI " + e.message); process.exitCode = 1; }
  await br.close();
})();
