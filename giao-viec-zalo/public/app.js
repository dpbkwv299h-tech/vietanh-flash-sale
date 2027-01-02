import { gioChup } from "./exif.js";
const $ = i => document.getElementById(i), esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt() + ";");
const ST = ["Mới giao", "Đang làm", "Chờ duyệt", "Hoàn thành"], TZ = "Asia/Ho_Chi_Minh";
const fmt = d => new Date(d).toLocaleString("vi-VN", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const oGio = d => new Date(+new Date(d) + 7 * 36e5).toISOString().slice(0, 16); // giờ Việt Nam cho ô chọn ngày
const ico = i => `<svg aria-hidden="true"><use href="#i-${i}"/></svg>`;
const MAU = ["#7a3fb8", "#0f766e", "#b3401a", "#1d4ed8", "#a3215f", "#4d6410", "#0e6a94", "#6b4a2f"];
const av = (id, to = "") => `<span class="av ${to}" style="background:${MAU[id % 8]}" aria-hidden="true">${esc([...(ten(id).split(" ").pop() || "?")][0].toUpperCase())}</span>`;
const nhan = i => `<span class="nhan"><i class="cham" style="--c:var(--s${i})"></i>${ST[i]}</span>`;
const nhoGi = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
let nhanh = "", kieu = nhoGi("kieu") === "ds" ? "ds" : "bang", cot = null, cuNhat = "";
let D = null, view = "bang-viec", dangMo = null, tm, moSo = 0;

async function goi(cach, url, body, dau) {
  const anh = body instanceof Blob;
  let r;
  try { r = await fetch("/api" + url, { method: cach, headers: { ...(body ? { "Content-Type": anh ? body.type : "application/json" } : {}), ...dau }, body: body && (anh ? body : JSON.stringify(body)) }); }
  catch { throw new Error("Mất kết nối mạng, thử lại."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && D) { D = null; $("dlg").close(); manVao(); }
  if (!r.ok) throw new Error(j.loi || "Có lỗi, thử lại.");
  return j;
}
const noi = m => { $("toast").textContent = m; $("toast").style.padding = "12px 16px"; $("toast").hidden = false; clearTimeout(tm); tm = setTimeout(() => $("toast").hidden = true, 5000); };
const thu = async (fn, nut) => { if (nut) nut.disabled = true; try { return await fn(); } catch (e) { const l = $("dlg").open && $("dloi"); if (l) { l.textContent = e.message; l.scrollIntoView({ block: "nearest" }); } else noi(e.message); } finally { if (nut) nut.disabled = false; } };

const ten = id => D.nguoi.find(n => n.id === id)?.ten ?? "", QL = () => D.toi.vai === "quan_ly", tre = t => t.trang_thai < 2 && new Date(t.han) < Date.now(), viec = id => D.viec.find(v => v.id === id);
const ngayVN = d => new Date(+new Date(d) + 7 * 36e5).toISOString().slice(0, 10), homNay = d => ngayVN(d) === ngayVN(Date.now());
function hanGon(t) {
  const d = new Date(t.han), g = d.toLocaleTimeString("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }), p = (Date.now() - d) / 6e4;
  if (tre(t)) return `<span class="han tre">${ico("gio")}Trễ ${p < 60 ? Math.max(1, Math.floor(p)) + " phút" : p < 1440 ? Math.floor(p / 60) + " giờ" : Math.floor(p / 1440) + " ngày"}</span>`;
  const [, th, ng] = ngayVN(d).split("-");
  return `<span class="han">${ico("gio")}${homNay(d) ? "Hôm nay " + g : ngayVN(d) === ngayVN(Date.now() + 864e5) ? "Ngày mai " + g : `${+ng}/${+th} ${g}`}</span>`;
}
// Dữ liệu không đổi thì không vẽ lại, để khỏi mất chỗ đang bấm.
async function nap() { D = await goi("GET", "/du-lieu"); const m = JSON.stringify(D) + Math.floor(Date.now() / 6e4); if (m !== cuNhat) { cuNhat = m; ve(); } }
const ngan = d => { const [, th, ng] = ngayVN(d).split("-"); return `${+ng}/${+th} ${new Date(d).toLocaleTimeString("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })}`; };
const LOC = { "": () => true, toi: t => t.nguoi_id === D.toi.id, tre, homnay: t => t.trang_thai < 2 && !tre(t) && homNay(t.han), duyet: t => t.trang_thai === 2 };

function ve() {
  document.body.classList.remove("cho");
  const giu = document.activeElement?.closest?.("#cols [data-id]")?.dataset.id;
  $("toi").innerHTML = `${av(D.toi.id, "to")}<span>${esc(D.toi.ten)}<small>${QL() ? "Quản lý" : "Nhân viên"}</small></span>`;
  $("nav").hidden = false; $("vao").hidden = true; $("add").hidden = !QL(); $("nkm").hidden = $("nha").hidden = $("mlap").hidden = !QL(); $("nav").classList.toggle("bon", QL());
  const n = x => D.viec.filter(x).length, can = QL() ? n(t => tre(t) || t.trang_thai === 2) : n(t => t.nguoi_id === D.toi.id && t.trang_thai < 2);
  $("sv").textContent = can || ""; $("sv").title = QL() ? "Việc trễ hạn hoặc chờ duyệt" : "Việc của bạn chưa xong";
  $("tom").textContent = `${n(t => t.trang_thai < 2)} việc đang mở, ${n(t => t.trang_thai === 2)} chờ duyệt`;
  const f = $("fil").value, q = $("q").value.trim().toLowerCase();
  $("fil").innerHTML = '<option value="">Cả nhóm</option>' + D.nguoi.filter(n => n.hoat_dong).map(n => `<option value="${n.id}" ${f == n.id ? "selected" : ""}>${esc(n.ten)}</option>`).join("");
  $("nhanh").innerHTML = [["", "Tất cả"], ["toi", "Của tôi"], ["tre", "Trễ hạn"], ["homnay", "Hôm nay"], ["duyet", "Chờ duyệt"]].map(([k, c]) => `<button data-nhanh="${k}" aria-pressed="${nhanh === k}">${c}${k ? ` <b>${n(LOC[k])}</b>` : ""}</button>`).join("");
  for (const b of document.querySelectorAll("[data-kieu]")) b.setAttribute("aria-pressed", b.dataset.kieu === kieu);
  const L = D.viec.filter(t => LOC[nhanh](t) && (!f || t.nguoi_id == f) && (!q || `${t.ten} #${t.id}`.toLowerCase().includes(q)));
  const nhom = ST.map((_, i) => { const l = L.filter(t => t.trang_thai === i); if (i === 3) l.sort((a, b) => new Date(b.xong_luc) - new Date(a.xong_luc)); return l; });
  const loc = nhanh || f || q, trong = i => loc ? "Không có việc khớp bộ lọc" : ["Chưa có việc mới", "Chưa ai đang làm", "Không có việc chờ duyệt", "Chưa có việc hoàn thành"][i];
  // Điện thoại xem từng cột; cột đầu tiên có việc được mở sẵn.
  const c = cot ?? Math.max(0, nhom.findIndex(l => l.length));
  $("tabcot").hidden = kieu === "ds";
  $("tabcot").innerHTML = ["Mới", "Đang làm", "Chờ duyệt", "Xong"].map((s, i) => `<button data-cot="${i}" aria-pressed="${i === c}"><b>${nhom[i].length}</b>${s}</button>`).join("");
  $("cols").innerHTML = kieu === "ds"
    ? (L.length ? `<div class="ds"><div class="hang t"><span>Việc</span><span>Người làm</span><span>Hạn</span><span>Tiến độ</span><span>Trạng thái</span></div>${nhom.flat().map(t => `<button class="hang" data-id="${t.id}"><span><b>${esc(t.ten)}</b> <span class="mut">#${t.id}</span></span><span class="ai">${av(t.nguoi_id)}${esc(ten(t.nguoi_id))}</span><span>${t.trang_thai === 3 ? `<span class="han">${ico("ok")}${ngan(t.xong_luc)}</span>` : hanGon(t)}</span><span class="track" role="img" aria-label="${t.tien_do}%"><i style="width:${t.tien_do}%"></i></span>${nhan(t.trang_thai)}</button>`).join("")}</div>` : `<p class="trong">${loc ? "Không có việc khớp bộ lọc" : "Chưa có việc nào"}</p>`)
    : `<div class="cols">${ST.map((s, i) => `<div class="col ${i === c ? "hien" : ""}"><h2><i class="cham" style="--c:var(--s${i})"></i>${s}<span>${nhom[i].length}</span></h2>${nhom[i].map(t => `<button class="task" data-id="${t.id}">${i > 1 && t.anh_bia ? `<img src="/api/anh/${t.anh_bia}" alt="Ảnh báo cáo" loading="lazy">` : ""}<b>${esc(t.ten)}${t.lap_id ? ` <span class="lapi" role="img" aria-label="Việc lặp lại">${ico("lap")}</span>` : ""}</b>${i === 1 ? `<span class="track" role="img" aria-label="${t.tien_do}%"><i style="width:${t.tien_do}%"></i></span>` : ""}<span class="row"><span class="ai">${av(t.nguoi_id)}${esc(ten(t.nguoi_id))}</span>${i === 3 ? `<span class="han">${ico("ok")}${ngan(t.xong_luc)}</span>` : i === 2 ? `<span class="han">${ico("anh")}${t.so_anh} ảnh</span>${t.so_nghi ? `<span class="nghi">${ico("canh")}Có thể ảnh cũ</span>` : ""}` : hanGon(t)}</span></button>`).join("") || `<p class="trong">${trong(i)}</p>`}</div>`).join("")}</div>`;
  if (giu) $("cols").querySelector(`[data-id="${giu}"]`)?.focus();
  veTheoDoi(n); hien();
}
function veTheoDoi(n) {
  const xong = D.viec.filter(t => t.trang_thai === 3), dung = l => l.filter(t => new Date(t.nop_luc) <= new Date(t.han)).length, tr = D.viec.filter(tre);
  const ng = D.nguoi.filter(p => n(t => t.nguoi_id === p.id)), max = Math.max(1, ...ng.map(p => n(t => t.nguoi_id === p.id)));
  const chu = (m, c) => `<span class="nhan"><i class="cham" style="--c:${m}"></i>${c}</span>`;
  $("track").innerHTML = `<div class="dau"><div><h1>Theo dõi</h1><p class="mut">Việc đang mở và việc hoàn thành trong 30 ngày qua.</p></div></div>
  <div class="stats"><div><b>${n(t => t.trang_thai < 2)}</b>Đang mở</div><div><b>${tr.length}</b>Trễ hạn</div><div><b>${xong.length}</b>Hoàn thành</div><div><b>${xong.length ? Math.round(dung(xong) / xong.length * 100) + "%" : "–"}</b>Nộp đúng hạn</div></div>
  <div class="the"><h2>Khối lượng từng người</h2>${ng.length ? `<div class="chu">${chu("var(--s3)", "Hoàn thành")}${chu("var(--s1)", "Đang mở")}${chu("var(--red)", "Trễ hạn")}</div>` + ng.map(p => { const l = D.viec.filter(t => t.nguoi_id === p.id), d = l.filter(t => t.trang_thai === 3), r = l.filter(tre).length, m = l.length - d.length - r, w = k => `width:${k / max * 100}%`; return `<div class="who"><span class="ai">${av(p.id)}<b>${esc(p.ten)}</b></span><span class="track" role="img" aria-label="${d.length} hoàn thành, ${m} đang mở, ${r} trễ hạn"><i style="${w(d.length)};background:var(--s3)"></i><i style="${w(m)}"></i><i style="${w(r)};background:var(--red)"></i></span><span class="mut">${d.length ? `${dung(d)}/${d.length} đúng hạn` : "Chưa xong việc nào"}</span></div>`; }).join("") : '<p class="mut">Chưa có việc nào để theo dõi.</p>'}</div>
  <div class="the"><h2>Việc trễ hạn</h2>${tr.map(t => `<button class="viecnho" data-id="${t.id}"><span><b>${esc(t.ten)}</b><span class="mut">${esc(ten(t.nguoi_id))}, đạt ${t.tien_do}%</span></span>${hanGon(t)}</button>`).join("") || '<p class="mut">Không có việc nào trễ hạn.</p>'}</div>`;
}
function hien() {
  for (const b of document.querySelectorAll("nav button")) b.setAttribute("aria-current", b.dataset.v === (view === "lap-lai" ? "bang-viec" : view) ? "page" : "false");
  $("board").hidden = view !== "bang-viec"; $("track").hidden = view !== "theo-doi"; $("gal").hidden = view !== "hinh-anh"; $("lap").hidden = view !== "lap-lai"; $("km").hidden = view !== "khuyen-mai"; $("conn").hidden = view !== "ket-noi";
}

async function veKetNoi() {
  const t = D.nguoi.find(n => n.id === D.toi.id);
  $("kn").hidden = $("ng").hidden = !QL();
  $("maz").innerHTML = `<h2>Zalo của bạn</h2>${t.zalo ? `<p>Đã ghép.${t.nhan_rieng ? "" : " Hãy nhắn riêng cho bot một câu bất kỳ để bot gửi tin riêng và nhận ảnh của bạn được."}</p>` : "<p>Ghép Zalo để nhận việc và báo tiến độ ngay trong chat.</p>"}<button data-ma style="margin-top:12px">${t.zalo ? "Ghép tài khoản khác" : "Lấy mã ghép"}</button><div id="mao"></div>`;
  if (!QL()) return;
  await veNguoi();
  const k = await goi("GET", "/ket-noi"), o = (d, a, b) => `<div class="ng"><div><b>${a}</b><span class="mut">${b}</span></div><span class="tt ${d ? "" : "cho"}">${ico(d ? "ok" : "gio")}${d ? "Đã xong" : "Chưa xong"}</span></div>`;
  $("kn").innerHTML = `<h2>Zalo Bot</h2>${o(k.co_ma && !k.loi_bot && k.ten !== null, "Mã bot", !k.co_ma ? "Thêm biến ZALO_BOT_TOKEN trên Railway" : k.loi_bot ? esc(k.loi_bot) : `Đã nối${k.ten ? ` với ${esc(k.ten)}` : ""}`)}${o(k.webhook, "Nhận tin từ Zalo", k.webhook ? "Tin nhắn chuyển về app này" : "Tự bật sau khi có mã bot")}${o(k.nhom, "Nhóm nhận thông báo", k.nhom ? "Việc mới và nhắc hạn báo vào nhóm. Nếu gửi nhóm hỏng, app nhắn riêng" : k.vao_nhom === false ? "Bot này chưa được phép vào nhóm, app sẽ nhắn riêng từng người" : "Trong Zalo Bot Creator, bấm Mời Bot vào nhóm, rồi nhắn trong nhóm: @Tên bot dùng nhóm này")}<p class="mut">Tháng này đã gửi ${k.gui} tin${k.hong ? `, ${k.hong} tin gặp lỗi. Lỗi gần nhất: ${esc(k.loi)}` : ""}.</p><button id="tsang">Gửi thử tin buổi sáng cho tôi</button>`;
}
function veNguoi() {
  $("ng").innerHTML = `<h2>Thành viên</h2><form id="tn" class="them-ng"><input id="tnt" required maxlength="40" placeholder="Tên thành viên" aria-label="Tên thành viên"><select id="tnv" aria-label="Vai trò"><option value="nhan_vien">Nhân viên</option><option value="quan_ly">Quản lý</option></select><button class="main">Thêm</button></form>` +
    D.nguoi.map(n => `<div class="ng">${av(n.id, "to")}<div><b>${esc(n.ten)}</b><span class="mut">${n.vai === "quan_ly" ? "Quản lý" : "Nhân viên"}, ${!n.hoat_dong ? "đang khóa" : !n.zalo ? "chưa ghép Zalo" : n.nhan_rieng ? "đã ghép Zalo" : "đã ghép, chưa nhắn riêng cho bot"}</span></div>${n.hoat_dong ? `<button data-lk="${n.id}">Liên kết đăng nhập</button>` : ""}<button data-sn="${n.id}">Sửa</button></div>`).join("");
}

const xoaKhi = (a, cho) => !cho ? `Ảnh tự xóa lúc ${fmt(a.xoa_luc)}.` : new Date(a.xoa_luc) > Date.now() ? "Ảnh được giữ đến khi duyệt xong." : "Ảnh đã quá 48 giờ nên sẽ tự xóa ngay sau khi duyệt. Hãy tải về trước nếu cần giữ.";
const khungNghi = (l, cua) => l.length ? `<div class="canh">${ico("canh")}<div><b>${l.length} ảnh có thể là ảnh cũ</b>${l.map(a => `<p>Ảnh ${esc(a.nghi.ly_do)}.${a.con ? ` <a href="/api/anh/${a.id}" target="_blank" rel="noopener">Ảnh này</a>` : ""}${a.nghi.cu ? ` <a href="/api/anh/${a.nghi.cu}" target="_blank" rel="noopener">Ảnh cũ</a>` : ""}</p>`).join("")}${cua ? "<p>Nếu chọn nhầm, bạn xóa ảnh đó và chụp ảnh mới.</p>" : ""}</div></div>` : "";
async function chiTiet(id) {
  const t = viec(id); if (!t) return noi(`Không thấy việc #${id}.`);
  dangMo = id; const so = ++moSo;
  const x = await goi("GET", "/viec/" + id); if (so !== moSo) return;
  const cua = t.nguoi_id === D.toi.id && t.trang_thai < 2, anh = x.anh.filter(a => a.vong === t.vong), cu = x.anh.filter(a => a.vong !== t.vong);
  const luoi = (l, xoa) => `<div class="anh">${l.filter(a => a.con).map(a => `<div class="${a.nghi ? "co" : ""}"><a href="/api/anh/${a.id}" target="_blank" rel="noopener"><img src="/api/anh/${a.id}" alt="Ảnh nộp lúc ${fmt(a.luc)}" loading="lazy"></a>${xoa ? `<button data-xa="${a.id}" aria-label="Xóa ảnh">${ico("dong")}</button>` : ""}</div>`).join("")}</div>`;
  const con = anh.filter(a => a.con), nghi = anh.filter(a => a.nghi), het = l => { const n = l.filter(a => !a.con).length; return n ? `<p class="mut">${n} ảnh đã tự xóa sau 48 giờ.</p>` : ""; };
  $("dlg").innerHTML = `<div class="dd"><span class="mut">Việc #${id}</span><button data-a="dong" aria-label="Đóng">${ico("dong")}</button></div><h2 id="dh">${esc(t.ten)}</h2>
  <dl class="tin"><dt>Trạng thái</dt><dd>${nhan(t.trang_thai)}</dd><dt>Người làm</dt><dd class="ai">${av(t.nguoi_id)}${esc(ten(t.nguoi_id))}</dd><dt>Hạn</dt><dd>${fmt(t.han)} ${tre(t) ? hanGon(t) : ""}</dd>${cua && !t.buoc.length ? "" : `<dt>Tiến độ</dt><dd><span class="track"><i style="width:${t.tien_do}%"></i></span>${t.tien_do}%</dd>`}</dl>
  ${t.buoc.length ? "<h3>Các bước</h3>" : ""}${t.buoc.map((b, i) => `<label class="check"><input type="checkbox" data-k="${i}" ${b.d ? "checked" : ""} ${cua ? "" : "disabled"}>${esc(b.n)}</label>`).join("")}
  ${cua && !t.buoc.length ? `<label for="rg">Tiến độ <output id="ro">${t.tien_do}%</output></label><input type="range" id="rg" min="0" max="100" step="5" value="${t.tien_do}">` : ""}
  ${anh.length ? `<h3>Ảnh báo cáo</h3>${khungNghi(nghi, cua)}${luoi(anh, cua)}${het(anh)}${con.length && t.trang_thai > 1 ? `<p class="mut">${xoaKhi(con[0], t.trang_thai === 2)}</p>` : ""}${QL() && con.length && t.trang_thai > 1 ? `<button data-tv="${con.map(a => a.id).join()}">${ico("tai")}Tải ${con.length} ảnh về</button>` : ""}` : ""}
  ${cua ? `<label class="them"><input type="file" id="fa" accept="image/*" multiple>${ico("anh")}<span id="fat">${con.length ? "Thêm ảnh" : "Chụp hoặc chọn ảnh báo cáo"}</span></label>${con.length ? "" : '<p class="mut" style="margin:6px 0 0;font-size:14px">Cần ít nhất một ảnh mới báo xong được.</p>'}` : ""}
  <p id="dloi" class="loi" role="alert"></p>
  <div class="acts">${cua ? `${t.trang_thai ? "" : '<button data-a="nhan">Nhận việc</button>'}${t.buoc.length ? "" : '<button data-a="tien-do">Lưu tiến độ</button>'}<button class="main" data-a="nop" ${con.length ? "" : "disabled"}>Báo xong</button>` : ""}${QL() && t.trang_thai === 2 ? '<button class="main" data-a="duyet">Duyệt</button><button data-a="tra">Trả lại</button>' : ""}${QL() && t.trang_thai < 2 ? '<button data-a="nhac">Nhắc qua Zalo</button><button data-a="sua">Sửa</button><button class="nguy" data-a="huy">Hủy việc</button>' : ""}</div>
  ${cu.length ? `<h3>Ảnh các lần nộp trước</h3>${khungNghi(cu.filter(a => a.nghi))}${luoi(cu)}${het(cu)}` : ""}
  <h3>Lịch sử</h3><ul class="hist">${x.lich_su.map(h => `<li>${esc(h.nguoi ?? "Tự động")}: ${esc(h.noi_dung)} <span class="mut">${fmt(h.luc)}</span></li>`).join("")}</ul>`;
  if (!$("dlg").open) $("dlg").showModal();
}
function hopThoai(html) { ++moSo; $("dlg").innerHTML = html + '<p id="dloi" class="loi" role="alert"></p>'; if (!$("dlg").open) $("dlg").showModal(); }
function formViec(t) {
  dangMo = t?.id ?? null; const ds = D.nguoi.filter(n => n.hoat_dong), mai = new Date(Date.now() + 31 * 36e5).toISOString().slice(0, 10) + "T17:00";
  hopThoai(`<form id="fv"><h2 id="dh">${t ? "Sửa việc #" + t.id : "Giao việc mới"}</h2><label for="ft">Việc cần làm</label><input id="ft" required maxlength="200" value="${esc(t?.ten)}"><div class="two"><div><label for="fw">Người làm</label><select id="fw">${ds.map(n => `<option value="${n.id}" ${n.id === (t?.nguoi_id ?? ds.find(n => n.vai !== "quan_ly")?.id) ? "selected" : ""}>${esc(n.ten)}</option>`).join("")}</select></div><div><label for="fd">Hạn hoàn thành</label><input id="fd" type="datetime-local" required value="${t ? oGio(t.han) : mai}"></div></div>${t ? "" : '<label for="fc">Các bước, mỗi dòng một bước (không bắt buộc)</label><textarea id="fc"></textarea>'}<div class="acts"><button class="main">${t ? "Lưu" : "Giao việc"}</button>${t ? "" : `<button type="button" id="salap">${ico("lap")}Đặt lặp lại</button>`}<button type="button" data-a="dong">Đóng</button></div></form>`);
}
// Thu nhỏ ảnh còn cạnh dài 1280 điểm để gửi nhanh và đỡ tốn chỗ.
async function thuNho(f, toiDa = 1280, net = .8) {
  const u = URL.createObjectURL(f);
  try {
    const i = new Image(); i.src = u;
    try { await i.decode(); } catch { throw new Error("Không đọc được ảnh này, chọn ảnh khác."); }
    const k = Math.min(1, toiDa / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("Không đọc được ảnh này.")), "image/jpeg", net));
  } finally { URL.revokeObjectURL(u); }
}

document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const s = b.dataset;
  if (s.v) { location.hash = s.v; return; }
  if (s.nhanh !== undefined) { nhanh = s.nhanh; cot = null; ve(); $("nhanh").querySelector(`[data-nhanh="${nhanh}"]`).focus(); return; }
  if (s.kieu) { kieu = s.kieu; nhoGi("kieu", kieu); return ve(); }
  if (s.cot) { cot = +s.cot; ve(); $("tabcot").children[cot].focus(); return; }
  if (b.id === "tkm") { formKM(); $("kt").focus(); return; }
  if (s.skm) return formKM(KM.ds.find(k => k.id == s.skm));
  if (s.tkm) return thu(async () => { await goi("POST", `/km/${s.tkm}/thu`); noi("Đã gửi riêng cho bạn, mở Zalo xem nha"); }, b);
  if (s.gkm) { if (!s.ok) { s.ok = 1; b.textContent = "Bấm lần nữa để gửi cho khách"; return; } return thu(async () => { await goi("POST", `/km/${s.gkm}/gui`); delete s.ok; b.textContent = "Gửi nhóm ngay"; noi("Đang gửi vào nhóm khách"); }, b); }
  if (s.bkm) return thu(async () => { const k = KM.ds.find(k => k.id == s.bkm); await goi("PATCH", "/km/" + k.id, { bat: !k.bat }); await napKM(); noi(k.bat ? "Đã tạm dừng" : "Đã bật lại"); }, b);
  if (s.xkm) { if (!s.ok) { s.ok = 1; b.textContent = "Bấm lần nữa để xóa"; return; } return thu(async () => { await goi("DELETE", "/km/" + s.xkm); $("dlg").close(); await napKM(); noi("Đã xóa khuyến mãi"); }, b); }
  if (b.id === "kboa") { $("kxem").hidden = true; $("kf").value = ""; boAnhKM = true; return; }
  if (b.id === "tlap") { formLap(); $("lt").focus(); return; }
  if (b.id === "salap") return formLap({ ten: $("ft").value, nguoi_id: +$("fw").value, buoc: dong($("fc").value) });
  if (s.mau) { formLap(MAULAP[s.mau]); return; }
  if (s.sl) return formLap(dsLap.find(l => l.id == s.sl));
  if (s.bl) return thu(async () => { const l = dsLap.find(l => l.id == s.bl); await goi("PATCH", "/lap/" + l.id, { bat: !l.bat }); await napLap(); noi(l.bat ? "Đã tạm dừng lịch" : "Đã bật lại lịch"); }, b);
  if (s.thu) { for (const x of document.querySelectorAll("[data-t]")) x.checked = s.thu.includes(x.dataset.t); return; }
  if (s.xl) { if (!s.ok) { s.ok = 1; b.textContent = "Bấm lần nữa để xóa"; return; } return thu(async () => { await goi("DELETE", "/lap/" + s.xl); $("dlg").close(); await napLap(); noi("Đã xóa lịch. Việc đã giao vẫn giữ nguyên"); }, b); }
  if (s.gk !== undefined) { const [a, z] = KHOANG[s.gk][1](); $("gtu").value = a; $("gden").value = z; return thu(() => napAnh()); }
  if (s.ga) return xemAnh(+s.ga);
  if (s.tv) return taiVe(s.tv.split(","));
  if (b.id === "tsang") return thu(async () => { await goi("POST", "/thu-tin-sang"); noi("Đã gửi, mở Zalo xem tin của bot nha"); }, b);
  if (b.id === "gthem") return thu(() => napAnh(true), b);
  if (b.id === "gtai") return chon.size ? taiVe([...chon]) : thu(taiHet, b);
  if (s.id) return thu(() => chiTiet(+s.id), b);
  if (b.id === "add") { formViec(); $("ft").focus(); return; }
  if (b.id === "ra") return thu(async () => { await goi("POST", "/ra"); location.hash = ""; location.reload(); }, b);
  if (s.ma !== undefined) return thu(async () => { const r = await goi("POST", "/ma-zalo"); $("mao").innerHTML = `<p class="ma">${r.ma}</p><p>Mở Zalo, nhắn riêng cho ${r.bot ? esc(r.bot) : "bot"}: <code>mã ${r.ma}</code></p><p class="mut">Mã dùng một lần.</p>`; }, b);
  if (s.lk) return thu(async () => { const r = await goi("POST", `/nguoi/${s.lk}/lien-ket`); hopThoai(`<h2 id="dh">Gửi cho ${esc(ten(+s.lk))}</h2><p>Liên kết riêng, dùng được 7 ngày. Ai có liên kết này đều vào được bằng tên ${esc(ten(+s.lk))}, nên chỉ gửi riêng.</p><input id="url" readonly aria-label="Liên kết" value="${esc(r.url)}"><div class="acts"><button class="main" data-cp>Sao chép</button><button data-a="dong">Đóng</button></div>`); }, b);
  if (s.cp !== undefined) { $("url").select(); navigator.clipboard?.writeText($("url").value).then(() => b.textContent = "Đã sao chép", () => {}); return; }
  if (s.sn) { const n = D.nguoi.find(x => x.id == s.sn); hopThoai(`<form id="fn" data-n="${n.id}"><h2 id="dh">Sửa thành viên</h2><label for="nt">Tên</label><input id="nt" required maxlength="40" value="${esc(n.ten)}"><label for="nv">Vai trò</label><select id="nv"><option value="nhan_vien">Nhân viên</option><option value="quan_ly" ${n.vai === "quan_ly" ? "selected" : ""}>Quản lý</option></select><label class="check"><input type="checkbox" id="nh" ${n.hoat_dong ? "checked" : ""}>Được dùng app</label><div class="acts"><button class="main">Lưu</button><button type="button" data-a="dong">Đóng</button></div></form>`); return; }
  if (s.xa) return thu(async () => { await goi("DELETE", "/anh/" + s.xa); await nap(); await chiTiet(dangMo); }, b);
  if (!s.a) return;
  const id = dangMo;
  if (s.a === "dong") return $("dlg").close();
  if (s.a === "sua") return formViec(viec(id));
  if (s.a === "tra") return hopThoai(`<form id="ftr"><h2 id="dh">Trả lại #${id}</h2><label for="ld">Cần làm lại điều gì?</label><textarea id="ld" maxlength="300" required></textarea><p class="mut">Người làm sẽ phải gửi ảnh mới.</p><div class="acts"><button class="main">Trả lại</button><button type="button" data-a="dong">Đóng</button></div></form>`);
  if (s.a === "huy" && !s.ok) { s.ok = 1; b.textContent = "Bấm lần nữa để hủy"; return; }
  thu(async () => {
    await goi("POST", `/viec/${id}/${s.a}`, s.a === "tien-do" ? { p: +$("rg").value } : {});
    $("dlg").close(); await nap(); noi({ nhan: "Đã nhận việc", "tien-do": "Đã lưu tiến độ", nop: "Đã báo xong, chờ duyệt", duyet: "Đã duyệt", nhac: "Đã xếp tin nhắc để gửi qua Zalo", huy: "Đã hủy việc" }[s.a]);
  }, b);
});
document.addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, nut = f.querySelector("button.main"), han = () => $("fd").value + ":00+07:00";
  thu(async () => {
    if (f.id === "fv") { const b = { ten: $("ft").value, nguoi_id: +$("fw").value, han: han() }; if (dangMo) { if ($("fd").value === oGio(viec(dangMo).han)) b.han = viec(dangMo).han; await goi("PATCH", "/viec/" + dangMo, b); } else await goi("POST", "/viec", { ...b, buoc: $("fc").value.split("\n").map(x => x.trim()).filter(Boolean) }); $("dlg").close(); await nap(); noi(dangMo ? "Đã lưu" : "Đã giao việc"); }
    else if (f.id === "fk") {
      const id0 = f.dataset.l, tep = $("kf").files[0], anh = tep && await thuNho(tep, 2000, .86), d = { ten: $("kt").value, noi_dung: $("kd").value, san_pham: $("ks").value, dia_chi: $("kdc").value, tu: $("ktu").value, den: $("kden").value, dang: $("kcach").value === "mot" ? $("kdl").value : "" };
      // Có ảnh mới thì tắt trong lúc tải lên, để bot không gửi bản thiếu ảnh.
      const cu = id0 ? KM.ds.find(k => k.id == id0).bat : true, id = id0 || (await goi("POST", "/km", { ...d, bat: !anh })).id; f.dataset.l = id;
      if (!KM.ds.some(k => k.id == id)) KM.ds.push({ ...d, id, bat: true, dang: d.dang || null });
      if (id0) await goi("PATCH", "/km/" + id, { ...d, ...(anh ? { bat: false } : {}) });
      if (anh && d.dang) { await goi("POST", `/km/${id}/anh`, anh); await goi("PATCH", "/km/" + id, { bat: cu }); } // tải ảnh hỏng thì để tạm dừng, không đăng bài thiếu ảnh
      else if (anh) { try { await goi("POST", `/km/${id}/anh`, anh); } finally { await goi("PATCH", "/km/" + id, { bat: cu }); } } else if (boAnhKM) await goi("DELETE", `/km/${id}/anh`);
      $("dlg").close(); await napKM(); noi("Đã lưu khuyến mãi");
    }
    else if (f.id === "fl") {
      const th = $("lk").value === "thang", id = f.dataset.l;
      await goi(id ? "PATCH" : "POST", id ? "/lap/" + id : "/lap", { ten: $("lt").value, nguoi_id: +$("lw").value, thu: th ? [] : [...document.querySelectorAll("[data-t]:checked")].map(x => +x.dataset.t), ngay_thang: th ? +$("ln").value : null, gio_giao: $("lg").value, gio_han: $("lh").value, han_sau: +$("ls").value, buoc: dong($("lb").value) });
      $("dlg").close(); if (view === "lap-lai") await napLap(); else location.hash = "lap-lai"; noi(id ? "Đã lưu lịch" : "Đã đặt lịch lặp lại");
    }
    else if (f.id === "ftr") { await goi("POST", `/viec/${dangMo}/tra`, { ly_do: $("ld").value }); $("dlg").close(); await nap(); noi("Đã trả lại việc"); }
    else if (f.id === "tn") { await goi("POST", "/nguoi", { ten: $("tnt").value, vai: $("tnv").value }); await nap(); veNguoi(); noi("Đã thêm thành viên"); $("tnt").focus(); }
    else if (f.id === "fn") { await goi("PATCH", "/nguoi/" + f.dataset.n, { ten: $("nt").value, vai: $("nv").value, hoat_dong: $("nh").checked }); $("dlg").close(); await nap(); if (QL()) veNguoi(); else veKetNoi(); }
    else if (f.id === "bd") { await goi("POST", "/bat-dau", { ma: $("bm").value, ten: $("bt")?.value }); await nap(); tuyen(); }
  }, nut);
});
document.addEventListener("input", e => { if (e.target.id === "rg") $("ro").textContent = e.target.value + "%"; });
document.addEventListener("change", e => {
  const x = e.target;
  if (x.dataset.k !== undefined) thu(async () => { try { await goi("POST", `/viec/${dangMo}/buoc`, { k: +x.dataset.k, d: x.checked }); } catch (l) { x.checked = !x.checked; throw l; } await nap(); await chiTiet(dangMo); });
  if (x.id === "fa" && x.files.length) thu(async () => {
    const fs = [...x.files], id = dangMo; x.disabled = true; let loi;
    try { for (const [i, f] of fs.entries()) { $("fat").textContent = `Đang gửi ảnh ${i + 1}/${fs.length}`; // Thu nhỏ làm mất giờ chụp nên đọc trước từ ảnh gốc.
      const g = gioChup(new Uint8Array(await f.slice(0, 262144).arrayBuffer())); await goi("POST", `/viec/${id}/anh`, await thuNho(f), g ? { "X-Gio-Chup": g } : {}); } } catch (l) { loi = l; }
    await nap(); if (dangMo === id && $("dlg").open) await chiTiet(id); if (loi) throw loi;
  });
});
$("dlg").addEventListener("close", () => { dangMo = null; ++moSo; if (/^#viec-/.test(location.hash)) history.replaceState(null, "", "#" + view); });
// Khuyến mãi cho nhóm khách (chỉ quản lý)
let KM = { ds: [] }, boAnhKM = false; const ngN = d => `${+d.slice(8)}/${+d.slice(5, 7)}`;
async function napKM() {
  KM = await goi("GET", "/km"); const nay = ngayVN(Date.now());
  const gioN = d => `${+d.slice(11, 13)}h${d.slice(14) === "00" ? "" : d.slice(14)} ngày ${ngN(d.slice(0, 10))}`, mot = KM.ds.filter(k => k.dang && !k.dang_xong && k.bat && !k.het);
  const ttMot = k => k.dang_loi ? esc(k.dang_loi) : k.da_gui ? "Đã đăng" : k.dang_xong ? "Đang gửi" : k.het ? "Đã qua giờ" : k.bat ? "Đang chờ" : "Đang tạm dừng";
  const tt = k => k.het ? "Đã hết hạn" : !k.bat ? "Đang tạm dừng" : k.tu > nay ? "Chưa bắt đầu" : "Đang gửi";
  $("kmb").innerHTML = (KM.nhom ? "" : `<div class="canh">${ico("canh")}<div><b>Chưa chọn nhóm khách</b><p>Mời bot vào nhóm khách, rồi bạn nhắn trong nhóm đó: @Tên bot dùng nhóm này gửi khuyến mãi</p></div></div>`)
    + (KM.so_nhom > 1 ? `<p class="mut">Mỗi bài gửi vào ${KM.so_nhom} nhóm khách.</p>` : "")
    + `<div class="the"><h2>${KM.hom_nay ? "Lịch gửi hôm nay" : "Lịch gửi ngày mai"}</h2><div class="khung">${KM.lich.map(l => `<div class="${l.qua ? "qua" : ""}"><b>${l.gio} giờ</b><span>${l.ten.map(esc).join("<br>") || "Không có"}</span></div>`).join("")}</div>${mot.length ? `<h3>Hẹn giờ, đăng một lần</h3>${mot.map(k => `<p class="hen"><b>${gioN(k.dang)}</b>: ${esc(k.ten)}</p>`).join("")}` : ""}</div>`
    + (KM.ds.map(k => `<article class="the kmi ${k.het || !k.bat ? "tat" : ""}">${k.ma_anh ? `<a href="/km/${k.ma_anh}.jpg" target="_blank" rel="noopener"><img src="/km/${k.ma_anh}.jpg" alt="Ảnh ${esc(k.ten)}" loading="lazy"></a>` : ""}<div><h3>${esc(k.ten)}</h3><p class="mut">${k.dang ? `Đăng một lần lúc ${gioN(k.dang)}. ${ttMot(k)}` : `${ngN(k.tu)} đến ${ngN(k.den)}. ${tt(k)}`}</p>${k.san_pham || k.noi_dung ? `<p class="nd">${esc([k.san_pham, k.noi_dung].filter(Boolean).join("\n"))}</p>` : ""}<div class="acts"><button data-tkm="${k.id}">Gửi thử cho tôi</button>${k.het || !KM.nhom ? "" : `<button data-gkm="${k.id}">Gửi nhóm ngay</button>`}${k.het || k.dang_xong ? "" : `<button data-bkm="${k.id}">${k.bat ? "Tạm dừng" : "Bật lại"}</button>`}<button data-skm="${k.id}">Sửa</button></div></div></article>`).join("") || '<p class="trong">Chưa có khuyến mãi nào. Bấm Thêm để nhập chương trình đầu tiên.</p>');
}
function formKM(k = {}) {
  dangMo = null; boAnhKM = false; const nay = ngayVN(Date.now());
  hopThoai(`<form id="fk" ${k.id ? `data-l="${k.id}"` : ""}><h2 id="dh">${k.id ? "Sửa khuyến mãi" : "Thêm khuyến mãi"}</h2><label for="kt">Tên khuyến mãi</label><input id="kt" required maxlength="120" placeholder="Ví dụ: Rau củ giảm 20%" value="${esc(k.ten)}">
  <label for="kcach">Cách gửi</label><select id="kcach"><option value="">Mỗi ngày lúc 8, 12, 16 giờ</option><option value="mot" ${k.dang ? "selected" : ""}>Đăng một lần, đúng ngày giờ</option></select>
  <div data-c="mot"><label for="kdl">Ngày giờ đăng</label><input type="datetime-local" id="kdl" value="${k.dang ?? ""}"></div>
  <div data-c=""><label for="ks">Món và giá, mỗi dòng một món</label><textarea id="ks" rows="5" placeholder="Cà chua: 15.000đ/kg&#10;Dưa leo: 12.000đ/kg">${esc(k.san_pham)}</textarea></div>
  <label for="kd" id="kdn"></label><textarea id="kd" maxlength="1800" rows="2" placeholder="Ví dụ: Mua từ 2 món mới được giảm">${esc(k.noi_dung)}</textarea>
  <div class="two" data-c=""><div><label for="ktu">Bắt đầu</label><input type="date" id="ktu" required value="${k.tu ?? nay}"></div><div><label for="kden">Kết thúc</label><input type="date" id="kden" required value="${k.den ?? ngayVN(Date.now() + 6 * 864e5)}"></div></div>
  <div data-c=""><label for="kdc">Địa chỉ cửa hàng (dùng chung cho mọi bài)</label><input id="kdc" maxlength="150" value="${esc(KM.dia_chi)}"></div>
  <label class="them"><input type="file" id="kf" accept="image/*">${ico("anh")}<span>${k.ma_anh ? "Đổi ảnh poster" : "Chọn ảnh poster (không bắt buộc)"}</span></label>
  <div id="kxem" ${k.ma_anh ? "" : "hidden"}><img class="anhlon" alt="Ảnh poster" ${k.ma_anh ? `src="/km/${k.ma_anh}.jpg"` : ""}><button type="button" id="kboa" style="margin-top:8px">Bỏ ảnh</button></div>
  <h3>Khách sẽ thấy</h3><div class="bai" id="kbai" aria-live="polite">Nhập tên khuyến mãi để xem bài.</div>
  <div class="acts"><button class="main">Lưu</button><button type="button" data-a="dong">Đóng</button>${k.id ? `<button type="button" class="nguy" data-xkm="${k.id}">Xóa</button>` : ""}</div></form>`);
  doiCach(); xemKM();
}
function doiCach() {
  const c = $("kcach").value; for (const x of $("fk").querySelectorAll("[data-c]")) x.hidden = x.dataset.c !== c;
  $("kdn").textContent = c ? "Nội dung bài, gửi đúng nguyên văn" : "Ghi thêm (không bắt buộc)"; $("kd").rows = c ? 10 : 2; $("kd").required = $("kdl").required = !!c;
}
let luotKM = 0, choKM;
async function xemKM() {
  if (!$("fk") || !$("kt").value.trim()) return; const so = ++luotKM; let r;
  try { r = (await goi("POST", "/km/xem", { ten: $("kt").value, noi_dung: $("kd").value, san_pham: $("ks").value, dia_chi: $("kdc").value, tu: $("ktu").value, den: $("kden").value, dang: $("kcach").value ? $("kdl").value || "?" : "" })).noi; } catch (e) { r = e.message; }
  if (so === luotKM && $("kbai")) $("kbai").textContent = r;
}
document.addEventListener("input", e => { if (e.target.closest?.("#fk") && e.target.id !== "kf") { clearTimeout(choKM); choKM = setTimeout(xemKM, 300); } });
document.addEventListener("change", e => { if (e.target.id === "kcach") doiCach(); if (e.target.id === "kf" && e.target.files[0]) { $("kxem").hidden = false; $("kxem").firstElementChild.src = URL.createObjectURL(e.target.files[0]); boAnhKM = false; } });

// Việc lặp lại (chỉ quản lý)
let dsLap = []; const dong = s => s.split("\n").map(x => x.trim()).filter(Boolean);
const MAULAP = [{ ten: "Kiểm tra hạn dùng hàng mát", thu: [1, 2, 3, 4, 5, 6, 7], gio_giao: "07:00", gio_han: "10:00" }, { ten: "Vệ sinh tủ mát", thu: [2, 5], gio_giao: "07:00", gio_han: "17:00" }, { ten: "Kiểm kê hàng khô", ngay_thang: 25, gio_giao: "07:00", gio_han: "17:00", han_sau: 1 }];
const lich = l => l.ngay_thang ? `Ngày ${l.ngay_thang} hằng tháng` : l.thu.length === 7 ? "Mỗi ngày" : [l.thu.filter(t => t < 7).length ? "Thứ " + l.thu.filter(t => t < 7).map(t => t + 1).join(", ") : "", l.thu.includes(7) ? "Chủ nhật" : ""].filter(Boolean).join(" và ");
const hanSau = n => n === 0 ? "cùng ngày" : n === 1 ? "ngày hôm sau" : `sau ${n} ngày`;
async function napLap() {
  dsLap = await goi("GET", "/lap");
  $("dslap").innerHTML = dsLap.length ? `<div class="the">${dsLap.map(l => `<div class="ng ${l.bat ? "" : "tat"}">${av(l.nguoi_id, "to")}<div><b>${esc(l.ten)}</b><span>${esc(ten(l.nguoi_id))}. ${lich(l)}, giao ${l.gio_giao}, hạn ${l.gio_han} ${hanSau(l.han_sau)}</span><br><span class="mut">${l.bat ? `Lần giao tới: ${l.lan_toi ? fmt(l.lan_toi) : "chưa có"}` : "Đang tạm dừng"}</span></div><button data-bl="${l.id}">${l.bat ? "Tạm dừng" : "Bật lại"}</button><button data-sl="${l.id}">Sửa</button></div>`).join("")}</div>`
    : `<div class="the"><h2>Chưa có lịch nào</h2><p class="mut">Bắt đầu từ một mẫu rồi chỉnh lại, hoặc bấm Thêm lịch.</p>${MAULAP.map((m, i) => `<button class="viecnho" data-mau="${i}"><span><b>${m.ten}</b><span class="mut">${lich({ thu: [], ...m })}, giao ${m.gio_giao}, hạn ${m.gio_han} ${hanSau(m.han_sau || 0)}</span></span>${ico("cong")}</button>`).join("")}</div>`;
}
function formLap(l = {}) {
  dangMo = null; const ds = D.nguoi.filter(n => n.hoat_dong), thu = l.thu ?? [1, 2, 3, 4, 5, 6, 7], th = !!l.ngay_thang, ai = l.nguoi_id ?? ds.find(n => n.vai !== "quan_ly")?.id;
  hopThoai(`<form id="fl" ${l.id ? `data-l="${l.id}"` : ""}><h2 id="dh">${l.id ? "Sửa lịch lặp lại" : "Đặt lịch lặp lại"}</h2><label for="lt">Việc cần làm</label><input id="lt" required maxlength="200" value="${esc(l.ten)}"><label for="lw">Người làm</label><select id="lw">${ds.map(n => `<option value="${n.id}" ${n.id === ai ? "selected" : ""}>${esc(n.ten)}</option>`).join("")}</select>
  <label for="lk">Lặp lại</label><select id="lk"><option value="tuan">Theo thứ trong tuần</option><option value="thang" ${th ? "selected" : ""}>Hằng tháng</option></select>
  <div id="ltuan" ${th ? "hidden" : ""}><div class="thu">${["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((c, i) => `<label><input type="checkbox" data-t="${i + 1}" ${thu.includes(i + 1) || th ? "checked" : ""}><span>${c}</span></label>`).join("")}</div><div class="nhanh"><button type="button" data-thu="1234567">Mỗi ngày</button><button type="button" data-thu="12345">Thứ 2 đến thứ 6</button></div></div>
  <div id="lthang" ${th ? "" : "hidden"}><label for="ln">Ngày trong tháng</label><select id="ln">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${l.ngay_thang === i + 1 ? "selected" : ""}>${i === 30 ? "31 (hoặc ngày cuối tháng)" : i + 1}</option>`).join("")}</select></div>
  <div class="two"><div><label for="lg">Giờ giao</label><input type="time" id="lg" required value="${l.gio_giao ?? "07:00"}"></div><div><label for="lh">Giờ hạn</label><input type="time" id="lh" required value="${l.gio_han ?? "17:00"}"></div></div>
  <label for="ls">Hạn rơi vào</label><select id="ls">${[0, 1, 2, 3, 4, 5, 6, 7, ...(l.han_sau > 7 ? [l.han_sau] : [])].map(n => `<option value="${n}" ${n === (l.han_sau ?? 0) ? "selected" : ""}>${n < 2 ? (n ? "Ngày hôm sau" : "Cùng ngày giao") : n + " ngày sau"}</option>`).join("")}</select>
  <label for="lb">Các bước, mỗi dòng một bước (không bắt buộc)</label><textarea id="lb">${esc((l.buoc ?? []).join("\n"))}</textarea>${l.id ? '<p class="mut" style="margin-top:10px">Thay đổi áp dụng cho các lần giao sau, không đổi việc đã giao.</p>' : ""}
  <div class="acts"><button class="main">${l.id ? "Lưu" : "Đặt lịch"}</button><button type="button" data-a="dong">Đóng</button>${l.id ? `<button type="button" class="nguy" data-xl="${l.id}">Xóa lịch</button>` : ""}</div></form>`);
}
document.addEventListener("change", e => { if (e.target.id === "lk") { const t = e.target.value === "thang"; $("ltuan").hidden = t; $("lthang").hidden = !t; } });

// Trang hình ảnh (chỉ quản lý)
let kho = { anh: [], tong: 0 }, luotAnh = 0, choGo; const chon = new Set();
const lui = n => ngayVN(Date.now() - n * 864e5);
const KHOANG = [["Hôm nay", () => [lui(0), lui(0)]], ["Hôm qua", () => [lui(1), lui(1)]], ["Tất cả", () => ["", ""]]];
const locAnh = () => ({ tu: $("gtu").value, den: $("gden").value, nguoi: $("gng").value, viec: $("gv").value.trim(), nghi: $("gn").checked ? "1" : "" });
async function moKho() {
  const f = $("gng").value; $("gng").innerHTML = '<option value="">Cả nhóm</option>' + D.nguoi.map(n => `<option value="${n.id}" ${f == n.id ? "selected" : ""}>${esc(n.ten)}</option>`).join("");
  await napAnh();
}
async function napAnh(them = false) {
  const so = ++luotAnh, q = new URLSearchParams(Object.entries(locAnh()).filter(x => x[1]));
  if (them) q.set("bo", kho.anh.length);
  const r = await goi("GET", "/anh?" + q); if (so !== luotAnh) return;
  if (them) { const co = new Set(kho.anh.map(a => a.id)); r.anh = [...kho.anh, ...r.anh.filter(a => !co.has(a.id))]; } else chon.clear();
  kho = r; veAnh();
}
function veAnh() {
  const l = locAnh();
  $("gk").innerHTML = KHOANG.map(([c, f], i) => { const [a, z] = f(); return `<button data-gk="${i}" aria-pressed="${a === l.tu && z === l.den}">${c}</button>`; }).join("");
  $("gt").textContent = kho.tong ? `${kho.tong} ảnh từ ${kho.so_viec} việc. Ảnh tự xóa sau 48 giờ, riêng việc chờ duyệt được giữ đến khi duyệt.` : "Ảnh nhân viên nộp, tự xóa sau 48 giờ";
  $("gthem").hidden = kho.anh.length >= kho.tong;
  let ngay = "";
  $("gds").innerHTML = kho.anh.map((a, i) => {
    const n = ngayVN(a.luc), dau = n === ngay ? "" : `${ngay ? "</div>" : ""}<h2 class="ngay">${n === lui(0) ? "Hôm nay" : n === lui(1) ? "Hôm qua" : new Date(a.luc).toLocaleDateString("vi-VN", { timeZone: TZ, weekday: "long", day: "numeric", month: "numeric", year: "numeric" })}</h2><div class="luoi">`; ngay = n;
    return `${dau}<div class="o"><button data-ga="${i}" aria-label="Xem ảnh ${esc(a.viec)}"><img src="/api/anh/${a.id}" alt="" loading="lazy"></button>${a.nghi ? `<span class="nghi">${ico("canh")}Có thể ảnh cũ</span>` : ""}<label class="chon"><input type="checkbox" data-gc="${a.id}" ${chon.has(a.id) ? "checked" : ""} aria-label="Chọn ảnh ${esc(a.viec)}"></label><b>${esc(a.viec)}</b><span class="mut">${esc(a.nguoi)}, ${ngan(a.luc).split(" ")[1]}${a.lan_cu ? ", đã trả lại" : a.trang_thai === 3 ? "" : ", chờ duyệt"}</span></div>`;
  }).join("") + (ngay ? "</div>" : '<p class="trong">Không có ảnh nào khớp. Ảnh quá 48 giờ đã được tự xóa.</p>');
  veNutTai();
}
function veNutTai() {
  const n = chon.size || kho.tong, b = $("gtai"), qua = n > kho.zip_toi_da; b.classList.toggle("main", !!kho.tong); b.disabled = !n || qua;
  b.lastElementChild.textContent = !n ? "Tải ảnh" : qua ? `Tối đa ${kho.zip_toi_da} ảnh mỗi lần, hãy thu hẹp ngày` : chon.size ? `Tải ${n} ảnh đã chọn` : `Tải cả ${n} ảnh`;
}
function guiZip(o) {
  $("fzip").innerHTML = Object.entries(o).map(([k, v]) => `<input name="${k}" value="${esc(v)}">`).join(""); $("fzip").submit(); $("fzip").innerHTML = ""; noi("Đang chuẩn bị tệp ZIP, trình duyệt sẽ tự tải về");
}
const taiTep = id => { const a = document.createElement("a"); a.href = `/api/anh/${id}/tai`; a.download = ""; document.body.append(a); a.click(); a.remove(); };
// Điện thoại: lưu thẳng từng ảnh vào máy. Máy tính: một ảnh thì tải tệp, nhiều ảnh thì ZIP.
const UA = navigator.userAgent, IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), DT = IOS || /Android/i.test(UA);
function taiVe(ids) { if (DT) return luuMay(ids); ids.length === 1 ? taiTep(ids[0]) : guiZip({ ids: ids.join() }); }
async function taiHet() {
  if (!DT) return guiZip(locAnh());
  const q = new URLSearchParams(Object.entries(locAnh()).filter(x => x[1])), ids = new Set(kho.anh.map(a => a.id)); let het = ids.size >= kho.tong;
  for (let bo = kho.anh.length; !het; bo += 60) { q.set("bo", bo); const { anh } = await goi("GET", "/anh?" + q); anh.forEach(a => ids.add(a.id)); het = !anh.length || ids.size >= kho.tong; }
  await luuMay([...ids]);
}
const LO = 20, cho = ms => new Promise(r => setTimeout(r, ms)); let dot = 0;
const khungLuu = (h, nut = "") => { $("luu").innerHTML = `<h2 tabindex="-1" autofocus>Lưu ảnh vào điện thoại</h2>${h}<div class="acts">${nut}<button data-luu="dong">Đóng</button></div>`; if (!$("luu").open) $("luu").showModal(); };
async function luuMay(ids, tu = 0) {
  const so = ++dot, lo = ids.slice(tu, tu + LO), n = ids.length, chia = IOS && !!navigator.canShare?.({ files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] });
  // Trình duyệt trong Zalo và các app khác thường chặn tải tệp: hiện ảnh để chạm giữ và lưu.
  if (/Zalo|FBAN|FBAV|; wv\)/i.test(UA) || (IOS && !chia)) return khungLuu(`<p>Chạm giữ vào từng ảnh rồi chọn <b>Lưu ảnh</b>. Muốn lưu nhiều ảnh cùng lúc, hãy mở trang này bằng ${IOS ? "Safari" : "Chrome"}.</p><div class="giu">${ids.map(i => `<img src="/api/anh/${i}" alt="Ảnh báo cáo" loading="lazy">`).join("")}</div>`);
  if (!IOS) {
    if (n === 1) { taiTep(ids[0]); return noi("Đang lưu ảnh vào máy"); }
    for (const [i, id] of ids.entries()) {
      khungLuu(`<p>Đang lưu ảnh ${i + 1}/${n}</p><p class="mut">Nếu Chrome hỏi cho phép tải nhiều tệp, bấm <b>Cho phép</b>.</p>`); taiTep(id); await cho(700); if (so !== dot) return;
    }
    return khungLuu(`<p>Đã gửi ${n} ảnh xuống máy. Mở <b>Thư viện ảnh</b>, album <b>Download</b> (hoặc Tải xuống) để xem.</p>`);
  }
  // iPhone: phải qua bảng chia sẻ của máy, chọn Lưu hình ảnh thì ảnh vào ứng dụng Ảnh.
  const tep = [];
  for (const id of lo) {
    khungLuu(`<p>Đang chuẩn bị ảnh ${tu + tep.length + 1}/${n}</p>`);
    const r = await fetch(`/api/anh/${id}/tai`).catch(() => null); if (so !== dot) return;
    if (!r?.ok) return khungLuu(`<p>${r?.status === 404 ? "Có ảnh đã tự xóa. Tải lại trang rồi thử lại." : "Mất kết nối, thử lại."}</p>`);
    const b = await r.blob(); if (so !== dot) return;
    tep.push(new File([b], r.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] || "anh.jpg", { type: b.type }));
  }
  const con = tu + LO < n, nhanLo = n > LO ? ` (ảnh ${tu + 1} đến ${tu + lo.length} trong ${n})` : "";
  khungLuu(`<p>${lo.length} ảnh đã sẵn sàng${nhanLo}. Bấm nút dưới, rồi chọn <b>Lưu ${lo.length > 1 ? lo.length + " hình ảnh" : "hình ảnh"}</b>.</p>`, `<button class="main" data-luu="chia">${ico("tai")}Lưu vào Ảnh</button>`);
  $("luu").querySelector("[data-luu=chia]").onclick = async e => {
    const nut = e.currentTarget; nut.disabled = true;
    try { await navigator.share({ files: tep }); } catch (l) { nut.disabled = false; if (l.name !== "AbortError") noi("Máy chưa mở được bảng lưu, bấm lại lần nữa."); return; }
    if (so !== dot) return;
    if (con) return luuMay(ids, tu + LO);
    $("luu").close(); noi("Xong. Mở ứng dụng Ảnh để xem");
  };
}
$("luu").addEventListener("click", e => { if (e.target.closest("[data-luu=dong]")) $("luu").close(); });
$("luu").addEventListener("close", () => { ++dot; $("luu").innerHTML = ""; });
function xemAnh(i) {
  const a = kho.anh[i]; if (!a) return; const co = $("dlg").open && document.activeElement?.dataset?.huong; dangMo = null;
  hopThoai(`<div class="dd"><span class="mut">Ảnh ${i + 1}/${kho.tong}</span><button data-a="dong" aria-label="Đóng">${ico("dong")}</button></div><img class="anhlon" src="/api/anh/${a.id}" alt="Ảnh báo cáo ${esc(a.viec)}">${khungNghi(a.nghi ? [{ ...a, con: false }] : [])}<div class="lat"><button data-ga="${i - 1}" data-huong="t" ${i ? "" : "disabled"} aria-label="Ảnh trước">${ico("trai")}</button><button class="main" data-tv="${a.id}">${ico("tai")}Tải ảnh này</button><button data-ga="${i + 1}" data-huong="p" ${kho.anh[i + 1] ? "" : "disabled"} aria-label="Ảnh sau">${ico("phai")}</button></div>
  <h2 id="dh">${esc(a.viec)}</h2><dl class="tin"><dt>Người gửi</dt><dd class="ai">${av(a.nguoi_id)}${esc(a.nguoi)}</dd><dt>Gửi lúc</dt><dd>${fmt(a.luc)}</dd><dt>Lưu trữ</dt><dd>${xoaKhi(a, a.trang_thai === 2 && !a.lan_cu)}</dd><dt>Trạng thái</dt><dd>${a.lan_cu ? "Ảnh của lần nộp trước, đã trả lại" : nhan(a.trang_thai)}</dd></dl>${viec(a.viec_id) ? `<button data-id="${a.viec_id}">Mở việc #${a.viec_id}</button>` : ""}`);
  if (co) $("dlg").querySelector(`[data-huong="${co}"]:enabled`)?.focus();
}
document.addEventListener("change", e => {
  const x = e.target;
  if (x.dataset.gc) { x.checked ? chon.add(x.dataset.gc) : chon.delete(x.dataset.gc); veNutTai(); }
  if (["gtu", "gden", "gng", "gn"].includes(x.id)) thu(() => napAnh());
});
$("gv").addEventListener("input", () => { clearTimeout(choGo); choGo = setTimeout(() => thu(() => napAnh()), 350); });
$("q").addEventListener("input", ve); $("fil").addEventListener("change", () => { cot = null; ve(); });

function tuyen() {
  if (!D) return; const h = location.hash.slice(1), m = h.match(/^viec-(\d+)$/);
  view = ["theo-doi", "ket-noi"].includes(h) || (["hinh-anh", "lap-lai", "khuyen-mai"].includes(h) && QL()) ? h : "bang-viec"; hien();
  if (view === "hinh-anh") thu(moKho); if (view === "lap-lai") thu(napLap); if (view === "khuyen-mai") thu(napKM);
  if (view === "ket-noi") thu(veKetNoi); if (m) thu(() => chiTiet(+m[1]));
}
addEventListener("hashchange", () => /^#vao-/.test(location.hash) ? khoiDong() : tuyen());
async function manVao(loi = "") {
  for (const i of ["board", "km", "lap", "gal", "track", "conn", "nav"]) $(i).hidden = true; $("toi").textContent = ""; document.body.classList.add("cho"); cuNhat = "";
  const { moi } = await goi("GET", "/bat-dau").catch(() => ({}));
  $("vao").hidden = false;
  $("vao").innerHTML = `${loi ? `<p class="loi">${esc(loi)}</p>` : ""}<h2>${moi ? "Thiết lập lần đầu" : "Đăng nhập"}</h2>${moi ? "" : "<p>Nhân viên mở liên kết riêng do quản lý gửi. Quản lý nhập mã thiết lập.</p>"}<form id="bd">${moi ? '<label for="bt">Tên quản lý</label><input id="bt" required maxlength="40" autocomplete="name">' : ""}<label for="bm">Mã thiết lập</label><input id="bm" type="password" required autocomplete="current-password"><button class="main">${moi ? "Bắt đầu" : "Vào app"}</button></form>`;
}
async function khoiDong() {
  const m = location.hash.match(/^#vao-(.+)$/); let loi = "";
  if (m) { history.replaceState(null, "", "#bang-viec"); try { await goi("POST", "/vao", { ma: m[1] }); } catch (e) { loi = e.message; } }
  try { await nap(); tuyen(); } catch { await manVao(loi); }
}
// Tự làm mới; hộp thoại đang mở thì giữ nguyên để không mất chữ đang gõ.
setInterval(() => { if (D && !document.hidden && !$("dlg").open) nap().catch(() => {}); }, 15000);
document.addEventListener("visibilitychange", () => { if (D && !document.hidden && !$("dlg").open) nap().catch(() => {}); });
khoiDong();
