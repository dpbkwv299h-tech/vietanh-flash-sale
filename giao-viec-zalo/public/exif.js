// Đọc giờ chụp ghi trong ảnh JPEG (EXIF). Trả về chuỗi "YYYY:MM:DD HH:MM:SS" hoặc null.
export function gioChup(u8) {
  try {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); if (v.getUint16(0) !== 0xffd8) return null;
    for (let p = 2; p + 10 < v.byteLength;) {
      const m = v.getUint16(p), n = v.getUint16(p + 2); if (m >> 8 !== 0xff || m === 0xffda) return null;
      if (m !== 0xffe1 || v.getUint32(p + 4) !== 0x45786966) { p += 2 + n; continue; }
      const t = p + 10, le = v.getUint16(t) === 0x4949, o = i => v.getUint32(t + i, le);
      const tim = (d, the) => { for (let i = 0, k = v.getUint16(t + d, le); i < k; i++) if (v.getUint16(t + d + 2 + i * 12, le) === the) return o(d + 10 + i * 12); };
      const e = tim(o(4), 0x8769), g = e && tim(e, 0x9003); if (!g) return null;
      const s = String.fromCharCode(...u8.subarray(t + g, t + g + 19)); return /^\d{4}(:\d\d){2} \d\d(:\d\d){2}$/.test(s) ? s : null;
    }
  } catch { /* tệp hỏng hoặc bị cắt */ }
  return null;
}
