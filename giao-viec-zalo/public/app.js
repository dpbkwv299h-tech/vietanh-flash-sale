const $ = i => document.getElementById(i), esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt() + ";");
const ST = ["Mới giao", "Đang làm", "Chờ duyệt", "Hoàn thành"], TZ = "Asia/Ho_Chi_Minh";
const fmt = d => new Date(d).toLocaleString("vi-VN", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const oGio = d => new Date(+new Date(d) + 7 * 36e5).toISOString().slice(0, 16); // giờ Việt Nam cho ô chọn ngày
let D = null, view = "bang-viec", dangMo = null, tm, moSo = 0;

async function goi(cach, url, body) {
  const anh = body instanceof Blob;
  let r;
  try { r = await fetch("/api" + url, { method: cach, headers: body ? { "Content-Type": anh ? body.type : "application/json" } : {}, body: body && (anh ? body : JSON.stringify(body)) }); }
  catch { throw new Error("Mất kết nối mạng, thử lại."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && D) { D = null; $("dlg").close(); manVao(); }
  if (!r.ok) throw new Error(j.loi || "Có lỗi, thử lại.");
  return j;
}
const noi = m => { $("toast").textContent = m; $("toast").style.padding = "12px 16px"; $("toast").hidden = false; clearTimeout(tm); tm = setTimeout(() => $("toast").hidden = true, 5000); };
const thu = async (fn, nut) => { if (nut) nut.disabled = true; try { return await fn(); } catch (e) { const l = $("dlg").open && $("dloi"); if (l) { l.textContent = e.message; l.scrollIntoView({ block: "nearest" }); } else noi(e.message); } finally { if (nut) nut.disabled = false; } };

const ten = id => D.nguoi.find(n => n.id === id)?.ten ?? "", QL = () => D.toi.vai === "quan_ly", tre = t => t.trang_thai < 2 && new Date(t.han) < Date.now(), viec = id => D.viec.find(v => v.id === id);
async function nap() { D = await goi("GET", "/du-lieu"); ve(); }

function ve() {
  $("toi").textContent = D.toi.ten + (QL() ? ", quản lý" : "");
  $("nav").hidden = false; $("vao").hidden = true; $("add").hidden = !QL();
  const f = $("fil").value, q = $("q").value.trim().toLowerCase();
  $("fil").innerHTML = '<option value="">Cả nhóm</option>' + D.nguoi.filter(n => n.hoat_dong).map(n => `<option value="${n.id}" ${f == n.id ? "selected" : ""}>${esc(n.ten)}</option>`).join("");
  const L = D.viec.filter(t => (!f || t.nguoi_id == f) && (!q || `${t.ten} #${t.id}`.toLowerCase().includes(q)));
  $("cols").innerHTML = ST.map((s, i) => {
    const l = L.filter(t => t.trang_thai === i); if (i === 3) l.sort((a, b) => new Date(b.xong_luc) - new Date(a.xong_luc));
    return `<div class="col"><h3>${s}<span>${l.length}</span></h3>${l.map(t => `<button class="task" data-id="${t.id}"><b>${esc(t.ten)}</b><span class="row"><span>${esc(ten(t.nguoi_id))}</span><span class="mut">#${t.id}</span></span><span class="${tre(t) ? "late" : "mut"}">${tre(t) ? "Trễ hạn, " : ""}${i === 3 ? "Xong " + fmt(t.xong_luc) : fmt(t.han)}</span>${i === 1 ? `<span class="track" role="img" aria-label="${t.tien_do}%"><i style="width:${t.tien_do}%"></i></span>` : i > 1 ? `<span class="row mut">${t.so_anh} ảnh</span>` : ""}</button>`).join("") || '<span class="mut">Không có việc</span>'}</div>`;
  }).join("");
  const n = x => D.viec.filter(x).length, l8 = n(tre), xong = D.viec.filter(t => t.trang_thai === 3), dung = xong.filter(t => new Date(t.nop_luc) <= new Date(t.han)).length;
  const ng = D.nguoi.filter(p => p.hoat_dong || n(t => t.nguoi_id === p.id)), max = Math.max(1, ...ng.map(p => n(t => t.nguoi_id === p.id)));
  $("track").innerHTML = `<h2>${l8 ? `${l8} việc đang trễ hạn` : "Không có việc trễ hạn"}</h2><div class="stats"><div><b>${n(t => t.trang_thai < 2)}</b>Đang mở</div><div><b>${n(t => t.trang_thai === 2)}</b>Chờ duyệt</div><div><b>${xong.length}</b>Xong trong 30 ngày</div><div><b>${xong.length ? Math.round(dung / xong.length * 100) + "%" : "–"}</b>Nộp đúng hạn</div></div><h2>Khối lượng từng người</h2>` +
    ng.map(p => { const a = n(t => t.nguoi_id === p.id), d = n(t => t.nguoi_id === p.id && t.trang_thai === 3), l = n(t => t.nguoi_id === p.id && tre(t)); return `<div class="who"><b>${esc(p.ten)}</b><span class="track" role="img" aria-label="${d} xong, ${a - d - l} đang làm, ${l} trễ"><i style="width:${d / max * 100}%"></i><i style="width:${(a - d - l) / max * 100}%"></i><i class="lt" style="width:${l / max * 100}%"></i></span><span>${d} xong, ${a - d - l} đang làm${l ? `, <span class="late">${l} trễ</span>` : ""}</span></div>`; }).join("");
  hien();
}
function hien() {
  for (const b of document.querySelectorAll("nav button")) b.setAttribute("aria-current", b.dataset.v === view ? "page" : "false");
  $("board").hidden = view !== "bang-viec"; $("track").hidden = view !== "theo-doi"; $("conn").hidden = view !== "ket-noi";
}

async function veKetNoi() {
  const t = D.nguoi.find(n => n.id === D.toi.id);
  $("maz").innerHTML = `<h2>Zalo của bạn</h2>${t.zalo ? `<p>Đã ghép.${t.nhan_rieng ? "" : " Hãy nhắn riêng cho bot một câu bất kỳ để bot gửi tin riêng và nhận ảnh của bạn được."}</p>` : "<p>Ghép Zalo để nhận việc và báo tiến độ ngay trong chat.</p>"}<button data-ma>${t.zalo ? "Ghép tài khoản khác" : "Lấy mã ghép"}</button><div id="mao"></div>`;
  if (!QL()) return;
  await veNguoi();
  const k = await goi("GET", "/ket-noi"), o = (d, a, b) => `<div class="ng"><div><b>${a}</b>${b}</div><span class="${d ? "" : "late"}">${d ? "Đã xong" : "Chưa xong"}</span></div>`;
  $("kn").innerHTML = `<h2>Zalo Bot</h2>${o(k.co_ma && !k.loi_bot && k.ten !== null, "Mã bot", !k.co_ma ? "Thêm biến ZALO_BOT_TOKEN trên Railway" : k.loi_bot ? esc(k.loi_bot) : `Đã nối${k.ten ? ` với ${esc(k.ten)}` : ""}`)}${o(k.webhook, "Nhận tin từ Zalo", k.webhook ? "Tin nhắn chuyển về app này" : "Tự bật sau khi có mã bot")}${o(k.nhom, "Nhóm nhận thông báo", k.nhom ? "Việc mới và nhắc hạn báo vào nhóm. Nếu gửi nhóm hỏng, app nhắn riêng" : k.vao_nhom === false ? "Bot này chưa được phép vào nhóm, app sẽ nhắn riêng từng người" : "Thêm bot vào nhóm rồi nhắn: @Tên bot dùng nhóm này")}<p class="mut">Tháng này đã gửi ${k.gui} tin${k.hong ? `, ${k.hong} tin gặp lỗi. Lỗi gần nhất: ${esc(k.loi)}` : ""}.</p>`;
}
function veNguoi() {
  $("ng").innerHTML = `<h2>Thành viên</h2><form id="tn" class="them-ng"><input id="tnt" required maxlength="40" placeholder="Tên thành viên" aria-label="Tên thành viên"><select id="tnv" aria-label="Vai trò"><option value="nhan_vien">Nhân viên</option><option value="quan_ly">Quản lý</option></select><button class="main">Thêm</button></form>` +
    D.nguoi.map(n => `<div class="ng"><div><b>${esc(n.ten)}</b><span class="mut">${n.vai === "quan_ly" ? "Quản lý" : "Nhân viên"}, ${!n.hoat_dong ? "đang khóa" : !n.zalo ? "chưa ghép Zalo" : n.nhan_rieng ? "đã ghép Zalo" : "đã ghép, chưa nhắn riêng cho bot"}</span></div>${n.hoat_dong ? `<button data-lk="${n.id}">Liên kết đăng nhập</button>` : ""}<button data-sn="${n.id}">Sửa</button></div>`).join("");
}

async function chiTiet(id) {
  const t = viec(id); if (!t) return noi(`Không thấy việc #${id}.`);
  dangMo = id; const so = ++moSo;
  const x = await goi("GET", "/viec/" + id); if (so !== moSo) return;
  const cua = t.nguoi_id === D.toi.id && t.trang_thai < 2, anh = x.anh.filter(a => a.vong === t.vong), cu = x.anh.filter(a => a.vong !== t.vong);
  const luoi = (l, xoa) => `<div class="anh">${l.map(a => `<div><a href="/api/anh/${a.id}" target="_blank" rel="noopener"><img src="/api/anh/${a.id}" alt="Ảnh nộp lúc ${fmt(a.luc)}" loading="lazy"></a>${xoa ? `<button data-xa="${a.id}" aria-label="Xóa ảnh">✕</button>` : ""}</div>`).join("")}</div>`;
  $("dlg").innerHTML = `<h2 id="dh">${esc(t.ten)}</h2><p class="mut" style="margin:0">#${id}, ${esc(ten(t.nguoi_id))} làm, ${ST[t.trang_thai].toLowerCase()}</p><p class="${tre(t) ? "late" : ""}">Hạn ${fmt(t.han)}${tre(t) ? ", đã trễ" : ""}</p>
  ${t.buoc.map((b, i) => `<label class="check"><input type="checkbox" data-k="${i}" ${b.d ? "checked" : ""} ${cua ? "" : "disabled"}>${esc(b.n)}</label>`).join("")}
  ${cua && !t.buoc.length ? `<label for="rg">Tiến độ <output id="ro">${t.tien_do}%</output></label><input type="range" id="rg" min="0" max="100" step="5" value="${t.tien_do}">` : `<span class="track"><i style="width:${t.tien_do}%"></i></span><p style="margin:4px 0">${t.tien_do}%</p>`}
  ${anh.length ? `<h3 style="margin:16px 0 0">Ảnh báo cáo</h3>${luoi(anh, cua)}` : ""}
  ${cua ? `<label class="them"><input type="file" id="fa" accept="image/*" multiple><span id="fat">${anh.length ? "Thêm ảnh" : "Chụp hoặc chọn ảnh báo cáo"}</span></label>${anh.length ? "" : '<p class="mut" style="margin:6px 0 0;font-size:14px">Cần ít nhất một ảnh mới báo xong được.</p>'}` : ""}
  <p id="dloi" class="loi" role="alert"></p>
  <div class="acts">${cua ? `${t.trang_thai ? "" : '<button data-a="nhan">Nhận việc</button>'}${t.buoc.length ? "" : '<button data-a="tien-do">Lưu tiến độ</button>'}<button class="main" data-a="nop" ${anh.length ? "" : "disabled"}>Báo xong</button>` : ""}${QL() && t.trang_thai === 2 ? '<button class="main" data-a="duyet">Duyệt</button><button data-a="tra">Trả lại</button>' : ""}${QL() && t.trang_thai < 2 ? '<button data-a="nhac">Nhắc qua Zalo</button><button data-a="sua">Sửa</button><button data-a="huy">Hủy việc</button>' : ""}<button data-a="dong">Đóng</button></div>
  ${cu.length ? `<h3 style="margin:20px 0 0">Ảnh các lần nộp trước</h3>${luoi(cu)}` : ""}
  <h3 style="margin:20px 0 0">Lịch sử</h3><ul class="hist">${x.lich_su.map(h => `<li>${esc(h.nguoi ?? "")}: ${esc(h.noi_dung)} <span class="mut">${fmt(h.luc)}</span></li>`).join("")}</ul>`;
  if (!$("dlg").open) $("dlg").showModal();
}
function hopThoai(html) { ++moSo; $("dlg").innerHTML = html + '<p id="dloi" class="loi" role="alert"></p>'; if (!$("dlg").open) $("dlg").showModal(); }
function formViec(t) {
  dangMo = t?.id ?? null; const ds = D.nguoi.filter(n => n.hoat_dong), mai = new Date(Date.now() + 31 * 36e5).toISOString().slice(0, 10) + "T17:00";
  hopThoai(`<form id="fv"><h2 id="dh">${t ? "Sửa việc #" + t.id : "Giao việc mới"}</h2><label for="ft">Việc cần làm</label><input id="ft" required maxlength="200" value="${esc(t?.ten)}"><div class="two"><div><label for="fw">Người làm</label><select id="fw">${ds.map(n => `<option value="${n.id}" ${n.id === (t?.nguoi_id ?? ds.find(n => n.vai !== "quan_ly")?.id) ? "selected" : ""}>${esc(n.ten)}</option>`).join("")}</select></div><div><label for="fd">Hạn hoàn thành</label><input id="fd" type="datetime-local" required value="${t ? oGio(t.han) : mai}"></div></div>${t ? "" : '<label for="fc">Các bước, mỗi dòng một bước (không bắt buộc)</label><textarea id="fc"></textarea>'}<div class="acts"><button class="main">${t ? "Lưu" : "Giao việc"}</button><button type="button" data-a="dong">Đóng</button></div></form>`);
}
// Thu nhỏ ảnh còn cạnh dài 1280 điểm để gửi nhanh và đỡ tốn chỗ.
async function thuNho(f) {
  const u = URL.createObjectURL(f);
  try {
    const i = new Image(); i.src = u;
    try { await i.decode(); } catch { throw new Error("Không đọc được ảnh này, chọn ảnh khác."); }
    const k = Math.min(1, 1280 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("Không đọc được ảnh này.")), "image/jpeg", .8));
  } finally { URL.revokeObjectURL(u); }
}

document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const s = b.dataset;
  if (s.v) { location.hash = s.v; return; }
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
    try { for (const [i, f] of fs.entries()) { $("fat").textContent = `Đang gửi ảnh ${i + 1}/${fs.length}`; await goi("POST", `/viec/${id}/anh`, await thuNho(f)); } } catch (l) { loi = l; }
    await nap(); if (dangMo === id && $("dlg").open) await chiTiet(id); if (loi) throw loi;
  });
});
$("dlg").addEventListener("close", () => { dangMo = null; ++moSo; if (/^#viec-/.test(location.hash)) history.replaceState(null, "", "#bang-viec"); });
$("q").addEventListener("input", ve); $("fil").addEventListener("change", ve);

function tuyen() {
  if (!D) return; const h = location.hash.slice(1), m = h.match(/^viec-(\d+)$/);
  view = ["theo-doi", "ket-noi"].includes(h) ? h : "bang-viec"; hien();
  if (view === "ket-noi") thu(veKetNoi); if (m) thu(() => chiTiet(+m[1]));
}
addEventListener("hashchange", () => /^#vao-/.test(location.hash) ? khoiDong() : tuyen());
async function manVao(loi = "") {
  for (const i of ["board", "track", "conn", "nav"]) $(i).hidden = true; $("toi").textContent = "";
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
