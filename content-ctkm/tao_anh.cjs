// Tạo ảnh gửi kèm tin Zalo: node content-ctkm/tao_anh.cjs <tin.json> <thư mục ra>
// tin.json là mảng: { file, nhan, tieu_de, phu_de, dieu_kien, thoi_gian, nhap?, san_pham: [{ ten, gia, gia_cu?, gach?, hinh? }] }
// hinh là đường dẫn so với tin.json. Không có hinh thì ô chỉ có chữ. gach: true để gạch ngang giá cũ.
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");

const [tep, ra] = process.argv.slice(2);
if (!tep || !ra) { console.error("Cách dùng: node content-ctkm/tao_anh.cjs <tin.json> <thư mục ra>"); process.exit(1); }
const goc = path.dirname(path.resolve(tep));
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const b64 = p => fs.readFileSync(p).toString("base64");
const kieu = b => b[0] === 0x89 ? "png" : b[0] === 0xff ? "jpeg" : b.slice(8, 12).toString() === "WEBP" ? "webp" : null;
function hinh(p) {
  if (!p) return "";
  const b = fs.readFileSync(path.resolve(goc, p)), k = kieu(b);
  if (!k) throw new Error("Không phải file ảnh: " + p);
  return `<div class="hinh"><img src="data:image/${k};base64,${b.toString("base64")}"></div>`;
}
const font = [500, 700, 800].flatMap(w => [["vietnamese", "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB"], ["latin", "U+0000-00FF,U+2013-2014,U+2018-201D"]]
  .map(([s, u]) => `@font-face{font-family:BVP;font-weight:${w};unicode-range:${u};src:url(data:font/woff2;base64,${b64(path.join(__dirname, `font/be-vietnam-pro-${s}-${w}-normal.woff2`))})}`)).join("");

const css = `${font}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;font-family:BVP;font-weight:500;color:#14301f;background:#00703c;display:flex;flex-direction:column;overflow:hidden}
header{padding:44px 52px 32px;color:#fff}
.tren{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:28px}
.nhan{background:#c8102e;padding:8px 22px 10px;border-radius:8px}
h1{font-weight:800;font-size:74px;line-height:1.14;letter-spacing:-1.5px;margin-top:22px;color:#ffe04a;text-wrap:balance}
.phu{font-size:33px;line-height:1.35;margin-top:12px}
main{flex:1;min-height:0;background:#f1f6ee;padding:28px 32px;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:18px}
main.it{grid-template-columns:1fr}
.o{background:#fff;border-radius:14px;display:flex;align-items:center;gap:16px;padding:14px 16px;min-height:0;min-width:0}
main:not(.it) .o:last-child:nth-child(odd){grid-column:1/-1;justify-content:center}
.hinh{height:100%;flex:0 0 41%;min-width:0;display:flex;align-items:center;justify-content:center}
.hinh img{max-width:100%;max-height:100%;object-fit:contain}
.o:last-child:nth-child(odd) .hinh{flex-basis:28%}
.chu{min-width:0}
.ten{font-size:27px;line-height:1.28;font-weight:700}
.it .ten{font-size:36px}
.gia{font-size:46px;line-height:1.15;font-weight:800;color:#c8102e;letter-spacing:-1px;margin-top:8px;white-space:nowrap}
.it .gia{font-size:76px}
.cu{font-size:25px;color:#51635a}.it .cu{font-size:32px}.gach{text-decoration:line-through}
footer{padding:26px 52px 34px;color:#fff;font-size:30px;line-height:1.4}
footer b{font-weight:800;color:#ffe04a;font-size:35px;display:block}
.nhap{position:absolute;left:0;right:0;top:0;background:#111;color:#fff;text-align:center;font-weight:700;font-size:24px;padding:5px}`;

const trang = t => `<!doctype html><html lang="vi"><meta charset="utf-8"><style>${css}</style><body>
${t.nhap ? `<div class="nhap">BẢN NHÁP, CHƯA GỬI KHÁCH: ${esc(t.nhap)}</div>` : ""}
<header><div class="tren"><span>${esc(t.sieu_thi || "Bách Hóa Xanh")}</span><span class="nhan">${esc(t.nhan)}</span></div><h1>${esc(t.tieu_de)}</h1><div class="phu">${esc(t.phu_de)}</div></header>
<main class="${t.san_pham.length <= 3 ? "it" : ""}">${t.san_pham.map(s => `<div class="o">${hinh(s.hinh)}<div class="chu"><div class="ten">${esc(s.ten)}</div><div class="gia">${esc(s.gia)}</div>${s.gia_cu ? `<div class="cu ${s.gach ? "gach" : ""}">${esc(s.gia_cu)}</div>` : ""}</div></div>`).join("")}</main>
<footer><b>${esc(t.thoi_gian)}</b>${esc(t.dieu_kien)}</footer></body></html>`;

(async () => {
  const ds = JSON.parse(fs.readFileSync(tep, "utf8"));
  fs.mkdirSync(ra, { recursive: true });
  const br = await chromium.launch();
  const pg = await br.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
  let loi = 0;
  for (const t of ds) {
    await pg.setContent(trang(t));
    await pg.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
    const tran = await pg.evaluate(() => [...document.querySelectorAll(".o,header,footer")].filter(o => {
      const r = o.getBoundingClientRect(); const c = o.querySelector(".chu")?.getBoundingClientRect();
      return r.bottom > 1351 || o.scrollWidth > o.clientWidth + 1 || (c && (c.height > r.height - 16 || c.right > r.right));
    }).map(o => o.textContent.slice(0, 50)));
    if (tran.length) { loi = 1; console.error(`LỖI ${t.file}: chữ bị tràn: ${tran.join(" | ")}`); }
    const p = path.join(ra, t.file); await pg.screenshot({ path: p }); console.log(p);
  }
  await br.close(); process.exit(loi);
})();
