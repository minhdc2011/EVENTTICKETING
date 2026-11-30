/**
 * Tên hiển thị của suất diễn cho Ban tổ chức. Thay cho chuỗi kỹ thuật "Suất #18 — DANG_MO_BAN":
 * "Suất 1 · 09:00 30/12/2026 · Đang mở bán". Logic thuần, không gọi mạng, không đọc đồng hồ.
 */

const NHAN_TRANG_THAI_SUAT = Object.freeze({
  BAN_NHAP: 'Bản nháp',
  SAP_MO_BAN: 'Sắp mở bán',
  DANG_MO_BAN: 'Đang mở bán',
  HET_VE: 'Hết vé',
  DONG_BAN: 'Đã đóng bán',
  HUY: 'Đã hủy',
  DA_DIEN_RA: 'Đã diễn ra',
});

const dinhDangGio = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Mã trạng thái suất → tiếng Việt; mã lạ giữ nguyên để không giấu thông tin. */
export function nhanTrangThaiSuat(ma) {
  if (typeof ma !== 'string' || ma === '') return '';
  return NHAN_TRANG_THAI_SUAT[ma] ?? ma;
}

/** "09:00 30/12/2026" theo giờ Việt Nam; rỗng nếu thiếu hoặc không hợp lệ. */
export function dinhDangGioSuat(thoiGianBatDau) {
  if (thoiGianBatDau === null || thoiGianBatDau === undefined || thoiGianBatDau === '') return '';
  const t = new Date(thoiGianBatDau);
  if (Number.isNaN(t.getTime())) return '';
  return dinhDangGio.format(t).replace(',', '');
}

/**
 * Nhãn cho từng suất trong danh sách dòng số liệu giá. Số thứ tự theo giờ bắt đầu (suất không có giờ xếp sau,
 * theo mã suất), nên "Suất 1" luôn là suất diễn sớm nhất.
 *
 * @param {Array<{suat_dien_id: number, thoi_gian_bat_dau?: string | null, trang_thai_suat?: string | null}>} rows
 * @returns {Map<number, {viTri: number, tong: number, gio: string, trangThai: string, nhan: string, nhanNgan: string}>}
 */
export function nhanCacSuatDien(rows) {
  const duy = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (r && typeof r.suat_dien_id === 'number' && !duy.has(r.suat_dien_id)) duy.set(r.suat_dien_id, r);
  }
  const mocGio = (r) => {
    const t = r.thoi_gian_bat_dau ? Date.parse(r.thoi_gian_bat_dau) : NaN;
    return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
  };
  const xep = [...duy.values()].sort((a, b) => {
    const ta = mocGio(a);
    const tb = mocGio(b);
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.suat_dien_id - b.suat_dien_id;
  });
  const ket = new Map();
  xep.forEach((r, i) => {
    const gio = dinhDangGioSuat(r.thoi_gian_bat_dau);
    const trangThai = nhanTrangThaiSuat(r.trang_thai_suat);
    const dau = `Suất ${i + 1}`;
    const nhanNgan = gio ? `${dau} · ${gio}` : dau;
    ket.set(r.suat_dien_id, {
      viTri: i + 1,
      tong: xep.length,
      gio,
      trangThai,
      nhanNgan,
      nhan: trangThai ? `${nhanNgan} · ${trangThai}` : nhanNgan,
    });
  });
  return ket;
}
