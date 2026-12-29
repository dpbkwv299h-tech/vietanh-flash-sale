/* Bản JavaScript của tong_hop.py, để trang tự tính lại khi có file mới trên Drive.
   Sửa công thức ở một bên thì sửa cả bên kia; test_tinh_js.py so hai bên phải ra cùng một kết quả. */
var Tinh = (() => {
const GIO_DONG_CUA = 22, GIO_CUOI_NGAY = 20, KHONG_RO = 'Chưa xác định';
const FMCG = ['Thực phẩm - Gia vị các loại', 'Thực phẩm đông lạnh - Hàng mát các loại', 'Kem các loại', 'Chăm sóc nhà cửa',
  'Thức uống giải khát các loại', 'Chăm sóc cá nhân', 'Bánh kẹo - Trà - Cà phê - Bột Dinh Dưỡng các loại', 'Bia Các Loại',
  'Sản Phẩm Từ Sữa - Bảo Quản Mát', 'Sữa - Thức uống bổ dưỡng các loại', 'Khác'];
const FRESH = ['Thịt', 'Trái cây', 'Rau Củ Quả CL', 'Cá (Hải sản)', 'Trứng'];
const NGANH_GOC = [['banh keo', FMCG[6]], ['dung cu nha bep', FMCG[3]], ['dung cu gia dinh', FMCG[3]], ['hoa pham', FMCG[3]],
  ['lam dep', FMCG[5]], ['my pham', FMCG[5]], ['trang thiet bi y te', FMCG[5]]];
const DOAN = [['Cá (Hải sản)', 'CÁ MỰC TUỘC TÔM CUA GHẸ SURIMI ỐC NGHÊU SÒ HÀU LƯƠN ẾCH BASA'],
  ['Thịt', 'HEO BÒ GÀ VỊT THỊT SƯỜN XƯƠNG GIÒ RỌI ĐÙI CỪU MỀ LÒNG CÁNH'],
  ['Trái cây', 'TÁO CAM XOÀI DƯA CHUỐI BƯỞI NHO LÊ ỔI LONG MÃNG SẦU NHÃN VẢI MẬN QUÝT KIWI LỰU MÍT CÓC BƠ DỪA THƠM'],
  ['Rau Củ Quả CL', 'RAU CẢI CỦ NẤM HÀNH TỎI ỚT CÀ BẮP BÍ KHOAI ĐẬU MƯỚP NGÒ HẸ GỪNG SẢ XÀ MUỐNG DỀN'],
  ['Trứng', 'TRỨNG']].map(([g, t]) => [g, new Set(t.split(' '))]);
const LOAI = {S: 'Doanh thu theo siêu thị', R: 'Doanh thu theo ngành hàng', C: 'Doanh thu chi tiết SKU', M: 'Doanh thu theo model',
  H: 'Hủy hàng', K: 'Kiểm kê chi tiết', F: 'Kết quả bán Fresh (giá vốn)'};

const chuan = s => String(s || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/\p{Mn}/gu, '').replace(/\s+/g, ' ').trim();
const boMa = s => String(s || '').replace(/^\s*\d+\s*-\s*/, '').trim();
const maSt = v => (/^\s*(\d+)/.exec(String(v ?? '')) || ['', ''])[1];
const tong = (a, f) => a.reduce((s, x) => s + f(x), 0);
const lonNhat = (a, f = x => x) => a.reduce((m, x) => m === null || f(x) > m ? f(x) : m, null);
const giamDan = (a, f) => a.sort((x, y) => f(y) - f(x));
const hai = n => String(n).padStart(2, '0');
const iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null };
const congNgay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const gioVN = t => new Date(+new Date(t) + 7 * 36e5).toISOString().slice(0, 16) + '+07:00';
const thangTruoc = d => congNgay(d.slice(0, 8) + '01', -1).slice(0, 8) + '01';

function docNgay(v) {
  if (typeof v === 'number') return v > 20000 && v < 80000 ? congNgay('1899-12-30', Math.floor(v)) : null;
  const s = String(v ?? '').trim().split(' ')[0].split('T')[0];
  let m = /^(\d{1,2})([/-])(\d{1,2})\2(\d{4})$/.exec(s);
  if (m) return iso(+m[4], +m[3], +m[1]);
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  return m ? iso(+m[1], +m[2], +m[3]) : null;
}
function docSo(v, o) {
  if (v == null || ['', '-'].includes(String(v).trim())) return 0;
  if (typeof v === 'number') return v;
  let s = String(v).trim();
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) throw Error(`${o}: không đọc được số '${v}'`);
  return +s;
}
function nganh(ten) {
  ten = boMa(ten); const n = chuan(ten);
  if (!n) return KHONG_RO;
  for (const g of [...FMCG, ...FRESH]) if (chuan(g) === n) return g;
  if (n.includes('trai cay')) return 'Trái cây';
  if (n.startsWith('rau') || n.includes('cu qua') || n.startsWith('nam ')) return 'Rau Củ Quả CL';
  if (n.startsWith('thit')) return 'Thịt';
  if (n.includes('hai san')) return 'Cá (Hải sản)';
  if (n.startsWith('trung')) return 'Trứng';
  for (const [k, g] of NGANH_GOC) if (n.startsWith(k)) return g;
  return FMCG.slice(0, -1).find(g => chuan(g).startsWith(n) || n.startsWith(chuan(g))) ?? ten;
}
function doan(ten) {
  const tu = String(ten).toUpperCase().split(/[^\p{L}\p{N}_]+/u);
  return (DOAN.find(([, ds]) => tu.some(t => ds.has(t))) || [KHONG_RO])[0];
}
function loaiFile(dau) {
  const co = new Set(dau), bat = t => dau.some(c => c.startsWith(t));
  if (co.has('sl huy')) return 'H';
  if (co.has('sl kiem dem') || co.has('so tien chenh lech')) return 'K';
  if (bat('dt fresh') || co.has('ln luy ke') && co.has('thang')) return 'F';
  if (bat('thanh tien phai thu khach hang') && co.has('ma san pham')) return 'C';
  if (co.has('nganh hang bhx') && co.has('doanh thu')) return 'R';
  if (co.has('ma model') && co.has('tong doanh thu')) return 'M';
  if (co.has('doanh thu offline')) return 'S';
  return null;
}

/* bang: [[ô, ô, …], …] của một sheet; luc: giờ đưa lên theo giờ VN */
function docBang(bang, luc, goc) {
  let i = -1, dau, loai;
  for (let j = 0; j < Math.min(20, bang.length); j++) { dau = Array.from(bang[j], chuan); if (loai = loaiFile(dau)) { i = j; break } }
  if (i < 0) return null;
  const ghi = [], bg = [];
  const cot = (...ten) => { for (const t of ten) { const j = dau.indexOf(t); if (j >= 0) return j } return null };
  const can = (...ten) => { const j = cot(...ten); if (j === null) throw Error(`${LOAI[loai]}: thiếu cột '${ten[0]}'`); return j };
  const tim = f => { const j = dau.findIndex(f); return j < 0 ? null : j };
  const lay = (r, j) => j === null ? null : r[j] ?? null, so = (r, j) => docSo(lay(r, j), goc), chu = (r, j) => String(lay(r, j) ?? '').trim();
  const s_ = cot('ma sieu thi'), st_ = cot('ten sieu thi', 'sieu thi');
  const than = bang.slice(i + 1).filter(r => r.some(c => c != null && c !== ''));
  const them = (r, d, k) => bg.push({s: maSt(lay(r, s_)) || maSt(lay(r, st_)), st: boMa(chu(r, st_) || chu(r, s_)), d, ...k});
  if (loai === 'S') {
    const d = can('ngay'), a = cot('doanh thu offline'), b = can('doanh thu online'), c = can('tong so bill'), e = cot('tong so bill online');
    for (const r of than) { const n = docNgay(lay(r, d)); if (n && (chu(r, s_) || chu(r, st_))) them(r, n, {dt: so(r, a) + so(r, b), on: so(r, b), b: so(r, c), bo: so(r, e)}) }
  } else if (loai === 'R') {
    const d = can('ngay xuat', 'ngay'), g = cot('nganh hang bhx'), v = cot('doanh thu'), nh = cot('nhom hang');
    for (const r of than) { const n = docNgay(lay(r, d)); if (n && chu(r, g)) them(r, n, {g: nganh(r[g]), nh: boMa(chu(r, nh)), v: so(r, v)}) }
  } else if (loai === 'C' || loai === 'M') {
    const [v, m, n, q] = loai === 'C' ? [tim(c => c.startsWith('thanh tien phai thu khach hang')), cot('ma san pham'), can('ten san pham'), cot('sl thuc xuat','tong sl ban','so luong','sl','so luong ban')]
      : [cot('tong doanh thu'), cot('ma model'), can('model'), cot('tong so luong')];
    const d = cot('ngay xuat', 'ngay'), g = cot('nganh hang bhx', 'nganh hang'), nh = cot('nhom hang', 'ten nhom hang', 'ma nhom hang'), gv = cot('tong gia von', 'thanh tien gia von', 'tong tien gia von');
    if (gv === null && dau.some(c => c.includes('gia von'))) ghi.push('có cột giá vốn nhưng chưa rõ là đơn giá hay tổng tiền, nên chưa dùng');
    if (d === null) ghi.push(`không có cột ngày, tính là ngày ${luc.slice(8, 10)}/${luc.slice(5, 7)}`);
    for (const r of than) { const x = d !== null ? docNgay(lay(r, d)) : luc.slice(0, 10); if (x && chu(r, m)) them(r, x, {c: chu(r, m), n: chu(r, n), g: nganh(chu(r, g)), nh: boMa(chu(r, nh)), v: so(r, v), q: so(r, q), gv: gv !== null ? so(r, gv) : null, ...(x === luc.slice(0, 10) && +luc.slice(11, 13) < GIO_DONG_CUA ? {dd: 1} : {})}) }
  } else if (loai === 'H') {
    const d = can('ngay huy'), m = can('ma san pham'), n = cot('ten san pham'), q = cot('sl huy'), v = can('thanh tien'), u = cot('dvt'), g = cot('nganh hang bhx', 'nganh hang');
    for (const r of than) { const x = docNgay(lay(r, d)); if (x && chu(r, m)) them(r, x, {c: chu(r, m), n: chu(r, n), u: chu(r, u), q: so(r, q), v: so(r, v), ng: chu(r, g)}) }
  } else if (loai === 'K') {
    const ds = [cot('ngay ap dung'), cot('ngay cap nhat'), cot('thoi gian cap nhat')], g = can('nganh hang'), nh = cot('nhom hang'), m = cot('ma san pham'), n = cot('ten san pham');
    const q = cot('sl chenh lech'), v = can('so tien chenh lech'), tt = cot('trang thai');
    for (const r of than) {
      if (/huy|tu choi/.test(chuan(chu(r, tt)))) continue;
      const x = ds.map(j => docNgay(lay(r, j))).find(Boolean);
      if (x) them(r, x, {g: chu(r, g), nh: boMa(chu(r, nh)), c: chu(r, m), n: chu(r, n), q: so(r, q), v: so(r, v)});
    }
  } else {
    const t = can('thang'), n = can('ten nganh hang', 'nganh hang'), a = tim(c => c.startsWith('dt fresh')), b = tim(c => c.includes('gia von') && c.includes('luy ke')), c = can('ln luy ke');
    if (a === null || b === null) throw Error('Kết quả bán Fresh: thiếu cột DT Fresh hoặc giá vốn lũy kế');
    for (const r of than) { const x = chu(r, t).replace(/\D/g, ''); if (x.length === 6) them(r, iso(+x.slice(0, 4), +x.slice(4), 1), {g: chu(r, n), dt: so(r, a), gv: so(r, b), ln: so(r, c)}) }
  }
  return {loai, bg, ghi};
}

/* Cộng một file (danh sách bảng của từng sheet) vào kho; file sau thay số của file trước */
function napFile(o, bangs, luc, goc) {
  luc = gioVN(luc);
  try {
    const ds = bangs.map(b => docBang(b, luc, goc)).filter(Boolean);
    if (!ds.length) o.loi.push(`${goc}: ${bangs.some(b => b.some(r => r.some(c => c != null && c !== ''))) ? 'không nhận ra loại file' : 'file trống, không có số nào'}`);
    for (const {loai, bg, ghi} of ds) {
      o.loi.push(...ghi.map(x => `${goc}: ${x}`));
      if (!bg.length) { o.loi.push(`${goc}: không có dòng dữ liệu`); continue }
      const ky = new Map();
      for (const r of bg) { if (r.s && r.st) o.ten[r.s] = r.st; if (!ky.has(r.s)) ky.set(r.s, new Set()); ky.get(r.s).add(r.d) }
      const gs = loai === 'K' ? new Set(bg.map(r => nganh(r.g))) : null, bien = new Map([...ky].map(([s, x]) => { const l = [...x].sort(); return [s, [l[0], l.at(-1)]] }));
      const coC = new Set(loai === 'C' ? bg.map(r => JSON.stringify([r.s, r.d, r.g])) : []);
      const cu = loai === 'H' || loai === 'K' ? r => { const b = bien.get(r.s); return b && b[0] <= r.d && r.d <= b[1] && (!gs || gs.has(nganh(r.g))) } : loai === 'C' ? r => coC.has(JSON.stringify([r.s, r.d, r.g])) : r => ky.get(r.s)?.has(r.d);
      o.kho[loai] = [...o.kho[loai].filter(r => !cu(r)), ...bg];
      if (o.luot[loai]) o.luot[loai].push([luc, loai === 'C' ? o.kho.C.filter(r => ky.get(r.s)?.has(r.d)) : bg]);
      const ng = bg.map(r => r.d).sort();
      o.nguon.push({ten: goc, loai: LOAI[loai], luc, tu: ng[0], den: ng.at(-1)});
    }
  } catch (e) { o.loi.push(`${goc}: ${e.message}`) }
}

function quyFmcg(cs, R, K) {
  const la = r => !FRESH.includes(r.g) && r.g !== KHONG_RO; R = R.filter(la); K = K.filter(la);
  if (!R.length && !K.length) return null;
  const thang = lonNhat([...R, ...K], r => r.d).slice(0, 7);
  R = R.filter(r => r.d.startsWith(thang)); K = K.filter(r => r.d.startsWith(thang));
  const den = lonNhat(K.length ? K : R, r => r.d); R = R.filter(r => r.d <= den);
  const moi = (x, de) => ({ten: x.ten, ty_le: x.ty_le, de, dt: 0, dt_nay: 0, v: 0, nay: 0, nhom: new Map()}), dong = [...cs.de.map(x => moi(x, true)), moi(cs.it, false)];
  const xep = r => { const nh = chuan(r.nh), i = cs.de.findIndex(x => (x.nganh || []).includes(r.g) || (x.nhom || []).some(t => nh.startsWith(chuan(t)))); return i < 0 ? dong.at(-1) : dong[i] };
  for (const r of R) { const x = xep(r); x.dt += r.v; if (r.d === den) x.dt_nay += r.v }
  for (const r of K) {
    const x = xep(r), nay = r.d === den ? r.v : 0, id = JSON.stringify([r.g, r.nh]);
    if (!x.nhom.has(id)) x.nhom.set(id, {g: r.g, nh: r.nh || KHONG_RO, v: 0, nay: 0, sku: new Map()});
    const n = x.nhom.get(id); if (!n.sku.has(r.c)) n.sku.set(r.c, {c: r.c, n: r.n, v: 0, nay: 0, q: 0});
    const y = n.sku.get(r.c); y.q += r.q; for (const o of [x, n, y]) { o.v += r.v; o.nay += nay }
  }
  for (const x of dong) {
    x.quy = x.ty_le * x.dt; x.mat = cs.he_so_mat * x.v; x.quy_nay = x.ty_le * x.dt_nay; x.mat_nay = cs.he_so_mat * x.nay;
    x.nhom = giamDan([...x.nhom.values()], n => n.v);
    for (const n of x.nhom) n.sku = giamDan([...n.sku.values()].filter(y => y.v || y.nay), y => y.v);
  }
  const h = [true, false].map(de => { const ds = dong.filter(x => x.de === de), t = {}; for (const k of ['dt', 'quy', 'mat', 'quy_nay', 'mat_nay', 'v', 'nay']) t[k] = tong(ds, x => x[k]); t.con = t.quy - Math.max(0, t.mat); return {...t, de, ds} });
  return {den, den_r: lonNhat(R, r => r.d), he_so: cs.he_so_mat, co_kk: K.length > 0, thieu_nhom: R.some(r => !r.nh), trach_nhiem: tong(h, x => Math.max(0, -x.con)), hai: h};
}

// Các ngành giảm so tháng trước (cùng ngày): giảm ở tuần nào, ngày nào, sản phẩm nào
function giaiTrinh(ng, R, C, S) {
  const m1 = ng.den.slice(0, 7), m0 = thangTruoc(ng.den).slice(0, 7), ngayCua = m => new Set(R.filter(r => r.d.startsWith(m)).map(r => r.d.slice(8))), nb = ngayCua(m0);
  const chung = [...ngayCua(m1)].filter(d => nb.has(d) && !(ng.do_dang && d === ng.den.slice(8))).sort();
  const cap = chung.map(d => [S.get(`${m1}-${d}`)?.b, S.get(`${m0}-${d}`)?.b]).filter(x => x[0] && x[1]);
  const ds = ng.ds.filter(x => x.truoc_so && x.nay_so < x.truoc_so).map(x => {
    const theo = m => new Map(chung.map(d => [d, tong(R.filter(r => r.g === x.g && r.d === `${m}-${d}`), r => r.v)])), n = theo(m1), t = theo(m0);
    const tuan = [[1, 7], [8, 14], [15, 21], [22, 31]].map(([a, b]) => chung.filter(d => a <= +d && +d <= b)).filter(l => l.length).map(l => ({tu: l[0], den: l.at(-1), nay: tong(l, d => n.get(d)), truoc: tong(l, d => t.get(d))}));
    const lech = y => y.truoc - y.nay, ngay = giamDan(chung.map(d => ({d, nay: n.get(d), truoc: t.get(d)})).filter(y => y.nay < y.truoc), lech);
    const dong = C.filter(r => r.g === x.g), dd = new Set(dong.filter(r => r.dd).map(r => r.d)), co = m => new Set(dong.filter(r => r.d.startsWith(m) && !dd.has(r.d)).map(r => r.d.slice(8)));
    const c0 = co(m0), cs = new Set([...co(m1)].filter(d => c0.has(d))), sku = new Map();
    for (const r of dong) {
      const nay = r.d.startsWith(m1); if (!cs.has(r.d.slice(8)) || !nay && !r.d.startsWith(m0)) continue;
      if (!sku.has(r.c)) sku.set(r.c, {c: r.c, n: r.n, nh: r.nh || KHONG_RO, nay: 0, truoc: 0, qn: 0, qt: 0});
      const y = sku.get(r.c); y[nay ? 'nay' : 'truoc'] += r.v; y[nay ? 'qn' : 'qt'] += r.q;
    }
    const am = giamDan([...sku.values()].filter(y => y.nay < y.truoc), lech);
    return {g: x.g, nay: x.nay_so, truoc: x.truoc_so, giam: ngay.length, so_ngay: chung.length, tuan, ngay: ngay.slice(0, 5), sku_ngay: [...cs].sort(), so_am: am.length, tong_am: tong(am, y => y.nay - y.truoc), sku: am.slice(0, 50)};
  });
  return {bill: cap.length ? {nay: tong(cap, x => x[0]), truoc: tong(cap, x => x[1])} : null, ds: giamDan(ds, x => x.truoc - x.nay)};
}

// Ngày này đã bán trọn trong file chưa: xét giờ đưa file, không xét giờ đang xem
function doDang(o, loai, ngay, luc) {
  const l = lonNhat(o.nguon.filter(x => x.loai === LOAI[loai] && x.den >= ngay), x => x.luc);
  if (!l) return [ngay === luc.slice(0, 10) && +luc.slice(11, 13) < GIO_DONG_CUA, ''];
  const dang = l.slice(0, 10) === ngay && +l.slice(11, 13) < GIO_DONG_CUA;
  return [dang, dang ? l.slice(11, 16) : ''];
}

function tongHop(o, bayGio) {
  const {kho, luot, st} = o, luc = gioVN(bayGio), nay = luc.slice(0, 10), gio = +luc.slice(11, 13), cua = {};
  for (const k in LOAI) cua[k] = kho[k].filter(r => r.s === st);
  const gonTen = t => (t || '').replace(/^BHX_\w+?_\w+?\s*-\s*/, ''), ra = {st, ten: gonTen(o.ten[st]), luc, nay};

  // Tab 1
  const S = new Map(cua.S.map(r => [r.d, r]));
  for (const d of new Set(cua.R.map(r => r.d))) if (!S.has(d)) S.set(d, {d, dt: tong(cua.R.filter(r => r.d === d), r => r.v), b: null});
  if (S.size) {
    const ngay = [...S.keys()].sort(), d0 = ngay.at(-1), gon = r => r ? {d: r.d, dt: r.dt, b: r.b, on: r.on ?? null} : null;
    const moc = luot.S.flatMap(([l, bg]) => bg.filter(r => r.s === st && r.d === d0).map(r => ({luc: l, dt: r.dt, b: r.b})));
    const theo = d => new Map(kho.S.filter(r => r.d === d).map(r => [r.s || r.st, r])), a = theo(d0), b = theo(congNgay(d0, -1));
    const kv = a.size > 1 ? giamDan([...a].map(([s, r]) => ({s, ten: gonTen(r.st), dt: r.dt, b: r.b, qua: b.get(s)?.dt ?? null})), x => x.dt) : [];
    const [dang, gioF] = doDang(o, cua.S.some(r => r.d === d0) ? 'S' : 'R', d0, luc);
    ra.rt = {do_dang: dang, gio: gioF, ngay: d0, nay: gon(S.get(d0)), qua: gon(S.get(congNgay(d0, -1))), tuan: gon(S.get(congNgay(d0, -7))), moc, kv, ngay_ds: ngay.slice(-35).map(d => gon(S.get(d)))};
  }

  // Tab 2
  const R = cua.R;
  if (R.length) {
    const cuoi = lonNhat(R, r => r.d), t1 = cuoi.slice(0, 8) + '01', t0 = thangTruoc(cuoi), a = R.filter(r => r.d.startsWith(t1.slice(0, 7))), b = R.filter(r => r.d.startsWith(t0.slice(0, 7)));
    const na = new Set(a.map(r => r.d.slice(8))), nb = new Set(b.map(r => r.d.slice(8))), [dang, gioF] = doDang(o, 'R', cuoi, luc);
    const du = new Set([...na].filter(d => !(dang && d === cuoi.slice(8)))), chung = new Set([...du].filter(d => nb.has(d)));
    const soNgay = new Date(Date.UTC(+t1.slice(0, 4), +t1.slice(5, 7), 0)).getUTCDate(), soTruoc = +congNgay(t1, -1).slice(8);
    const cong = (ds, g, loc) => tong(ds.filter(r => r.g === g && (!loc || loc.has(r.d.slice(8)))), r => r.v);
    const them = [...new Set([...a, ...b].map(r => r.g))].filter(g => !FMCG.includes(g) && !FRESH.includes(g)).sort();
    ra.ng = {thang: +t1.slice(5, 7), truoc: +t0.slice(5, 7), den: cuoi, so_ngay: na.size, ca_thang: soNgay, so_ngay_so: chung.size,
      thieu: Array.from({length: +cuoi.slice(8)}, (_, i) => i + 1).filter(d => !na.has(hai(d))), do_dang: dang, gio: gioF, du_truoc: nb.size === soTruoc,
      ds: [...FMCG, ...them, ...FRESH].map(g => ({g, k: FRESH.includes(g) ? 'FRESH' : 'FMCG', nay: cong(a, g), nay_so: cong(a, g, chung), truoc_so: cong(b, g, chung), truoc: cong(b, g), du_kien: du.size ? cong(a, g, du) / du.size * soNgay : null}))};
  }

  // Tab 3
  const lp = cua.C.length ? 'C' : 'M', nhomNganh = new Map(R.filter(r => r.nh).map(r => [chuan(r.nh), r.g]));
  cua.K = cua.K.map(r => ({...r, g: nhomNganh.get(chuan(r.nh)) || nganh(r.g)}));
  const ngSku = new Map(cua.K.filter(r => r.c).map(r => [r.c, r.g]));
  const C = cua[lp].map(r => ({...r, g: nhomNganh.get(chuan(r.nh)) || (r.g !== KHONG_RO ? r.g : ngSku.get(r.c) ?? KHONG_RO)}));
  for (const r of C) if (!ngSku.has(r.c)) ngSku.set(r.c, r.g);
  if (C.length) {
    const d0 = lonNhat(C, r => r.d), ban = luot[lp].map(([l, bg]) => [l, bg.filter(r => r.s === st && r.d === d0)]).filter(x => x[1].length), co2 = ban.length > 1, truoc = new Map(), sku = new Map();
    if (co2) for (const r of ban.at(-2)[1]) truoc.set(r.c, (truoc.get(r.c) || 0) + r.v);
    const C1 = C.filter(r => r.d.startsWith(d0.slice(0, 7)));
    for (const r of C1) {
      if (!sku.has(r.c)) sku.set(r.c, {c: r.c, n: r.n, nh: r.nh || KHONG_RO, g: r.g, v: 0, q: 0, gv: null, lk: 0, lkgv: null});
      const x = sku.get(r.c); x.lk += r.v; if (r.gv !== null) x.lkgv = (x.lkgv || 0) + r.gv;
      if (r.d === d0) { x.v += r.v; x.q += r.q; if (r.gv !== null) x.gv = (x.gv || 0) + r.gv }
    }
    for (const x of sku.values()) x.moi = co2 ? x.v - (truoc.get(x.c) || 0) : null;
    ra.sku = {ngay: d0, luc: ban.at(-1)[0], nguon: LOAI[lp], luc_truoc: co2 ? ban.at(-2)[0] : null, so_ngay: new Set(C1.map(r => r.d)).size, ds: giamDan([...sku.values()], x => x.v)};
  }
  if (cua.F.length) { const t = lonNhat(cua.F, r => r.d); ra.fresh = {thang: +t.slice(5, 7), ds: cua.F.filter(r => r.d === t).map(({g, dt, gv, ln}) => ({g, dt, gv, ln}))} }

  if (R.length) ra.gt = giaiTrinh(ra.ng, R, C, S);

  // Tab 4, 5: số hôm nay chỉ tính từ lượt cuối ngày
  ra.cuoi_ngay = gio >= GIO_CUOI_NGAY;
  const han = ra.cuoi_ngay ? nay : congNgay(nay, -1);
  let H = cua.H.filter(r => r.d <= han), K = cua.K.filter(r => r.d <= han);
  if (H.length || K.length) {
    const den = lonNhat([...H, ...K], r => r.d), soDoan = new Set(), lk = new Map(), dn = new Map();
    K = K.filter(r => r.d.startsWith(den.slice(0, 7)));
    H = H.filter(r => r.d.startsWith(den.slice(0, 7))).map(r => { let g = r.ng ? nganh(r.ng) : ngSku.get(r.c); if (!g || g === KHONG_RO) { g = doan(r.n); soDoan.add(r.c) } return {...r, g} });
    for (const r of R) if (r.d.startsWith(den.slice(0, 7)) && r.d <= den) { lk.set(r.g, (lk.get(r.g) || 0) + r.v); if (r.d === den) dn.set(r.g, (dn.get(r.g) || 0) + r.v) }
    const co = new Set([...H, ...K].map(r => r.g)), quen = [...FRESH, ...FMCG], ngs = [...quen.filter(g => co.has(g)), ...[...co].filter(g => !quen.includes(g)).sort()];
    const cg = (ds, g, d) => tong(ds.filter(r => r.g === g && (!d || r.d === d)), r => r.v);
    const top = ds => { const m = new Map(); for (const r of ds) { if (!m.has(r.c)) m.set(r.c, {c: r.c, n: r.n, g: r.g, v: 0, nay: 0, q: 0, lan: 0}); const x = m.get(r.c); x.v += r.v; x.q += r.q; x.lan++; if (r.d === den) x.nay += r.v } return giamDan([...m.values()].filter(x => x.v || x.nay), x => Math.abs(x.v)).slice(0, 300) };
    ra.hm = {den, den_h: lonNhat(H, r => r.d), den_k: lonNhat(K, r => r.d), den_r: lonNhat(R.filter(r => r.d <= den), r => r.d), doan: soDoan.size, dt: tong([...lk.values()], x => x), dt_nay: tong([...dn.values()], x => x),
      ds: ngs.map(g => ({g, dt: lk.get(g) || 0, h: cg(H, g), m: cg(K, g), h_nay: cg(H, g, den), m_nay: cg(K, g, den)})), huy: top(H), mmkk: top(K)};
  }
  if (kho.P) { const f = quyFmcg(kho.P, R.filter(r => r.d <= han), cua.K.filter(r => r.d <= han)); if (f) ra.fm = f }
  ra.nguon = o.nguon.slice(-20).reverse(); ra.loi = o.loi; ra.tep = o.tep;
  return ra;
}
/* đọc file .xlsx bằng SheetJS rồi cộng vào kho */
function napExcel(XLSX, o, bytes, luc, goc) {
  let bangs;
  try { const wb = XLSX.read(bytes, {type: 'array'}); bangs = wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, raw: true, defval: null})) }
  catch (e) { o.loi.push(`${goc}: không mở được file`); return }
  napFile(o, bangs, luc, goc);
}
return {napFile, napExcel, tongHop, gioVN};
})();
