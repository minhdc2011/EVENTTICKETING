/**
 * Định dạng nhật ký hoạt động của một sự kiện (kết quả RPC lay_hoat_dong_su_kien) thành câu tiếng Việt cho Ban tổ chức.
 * Tên người dùng đã được che một phần ở máy chủ (vd. d***1@demo.vn); module này không thấy email đầy đủ.
 * Thuần logic, không đọc đồng hồ.
 */

const vnd = new Intl.NumberFormat('vi-VN');
const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

const NHAN_TRANG_THAI_DE_XUAT = {
  PENDING: 'đang chờ duyệt',
  APPROVED: 'đã được duyệt',
  REJECTED: 'đã bị từ chối',
  EXPIRED: 'đã hết hạn',
};

function ten(item) {
  return typeof item.tenKhu === 'string' && item.tenKhu !== '' ? item.tenKhu : `khu #${item.khuVucId ?? '?'}`;
}

function nguoi(item) {
  if (item.nguoi === 'He thong') return 'Hệ thống';
  if (item.nguoi === 'Khach an danh') return 'Khách ẩn danh';
  return typeof item.nguoi === 'string' && item.nguoi !== '' ? item.nguoi : 'Khách';
}

/**
 * @param {Record<string, unknown> | null | undefined} item một phần tử của mảng trả về
 * @returns {null | {loai: string, luc: number | null, text: string, huong: 'TANG' | 'GIAM' | null, nhom: 'MUA' | 'GIA' | 'DE_XUAT'}}
 */
export function dinhDangHoatDong(item) {
  if (!item || typeof item !== 'object') return null;
  const luc = Date.parse(String(item.luc ?? ''));
  const base = {luc: Number.isFinite(luc) ? luc : null, loai: String(item.loai ?? '')};
  const sl = so(item.soLuong);
  const ve = sl === null ? 'vé' : `${sl} vé`;
  switch (item.loai) {
    case 'GIU_CHO':
      return {...base, nhom: 'MUA', huong: null, text: `${nguoi(item)} giữ chỗ ${ve} ${ten(item)}.`};
    case 'THANH_TOAN':
      return {...base, nhom: 'MUA', huong: null, text: `${nguoi(item)} thanh toán ${ve} ${ten(item)}.`};
    case 'HET_HAN_GIU_CHO':
      return {...base, nhom: 'MUA', huong: null, text: `Giữ chỗ của ${nguoi(item)} (${ve} ${ten(item)}) đã hết hạn, vé trả về kho.`};
    case 'HUY_GIU_CHO':
      return {...base, nhom: 'MUA', huong: null, text: `${nguoi(item)} hủy giữ chỗ ${ve} ${ten(item)}.`};
    case 'DOI_GIA': {
      const a = so(item.giaCu);
      const b = so(item.giaMoi);
      if (a === null || b === null) return null;
      const huong = b > a ? 'TANG' : 'GIAM';
      const p = a > 0 ? Math.round((Math.abs(b - a) / a) * 1000) / 10 : null;
      const ai = item.tuDong === true ? 'hệ thống tự duyệt' : `${nguoi(item)} duyệt`;
      return {
        ...base,
        nhom: 'GIA',
        huong,
        text: `Giá ${ten(item)} ${huong === 'TANG' ? 'tăng' : 'giảm'}${p !== null ? ` ${String(p).replace('.', ',')}%` : ''} (${vnd.format(a)} → ${vnd.format(b)} đ), ${ai}.`,
      };
    }
    case 'DE_XUAT': {
      const a = so(item.giaCu);
      const b = so(item.giaMoi);
      if (a === null || b === null) return null;
      const tt = NHAN_TRANG_THAI_DE_XUAT[String(item.trangThai)] ?? String(item.trangThai ?? '');
      return {...base, nhom: 'DE_XUAT', huong: b > a ? 'TANG' : 'GIAM', text: `Hệ thống đề xuất giá ${ten(item)}: ${vnd.format(a)} → ${vnd.format(b)} đ (${tt}).`};
    }
    case 'TU_GIU_GIA': {
      const ma = String(item.maChan ?? '');
      const lyDoMacDinh =
        ma === 'TAM_GIU_GIA_CAU_BAT_THUONG'
          ? 'phát hiện cầu bất thường (AI Anti-Bot), tạm không tăng giá'
          : ma === 'GIAM_GIA_KHONG_BU_DOANH_THU'
            ? 'RevenueGuard chặn giảm giá vì không bù được doanh thu dự kiến'
            : typeof item.lyDo === 'string' && item.lyDo.trim() !== ''
              ? item.lyDo.trim()
              : 'tự giữ giá theo quy tắc bảo vệ doanh thu';
      const giaCu = so(item.giaCu);
      const giaMoi = so(item.giaMoi);
      const mucGia =
        giaCu !== null && giaMoi !== null
          ? ` (giữ ${vnd.format(giaCu)} đ thay vì ${vnd.format(giaMoi)} đ)`
          : giaCu !== null
            ? ` (giữ ${vnd.format(giaCu)} đ)`
            : '';
      return {
        ...base,
        nhom: 'GIA',
        huong: null,
        text: `Hệ thống tự giữ giá ${ten(item)}${mucGia}: ${lyDoMacDinh}.`,
      };
    }
    default:
      return null;
  }
}

/** Danh sách đã định dạng, bỏ phần tử không nhận ra, mới nhất trước. */
export function dinhDangNhatKy(mang) {
  if (!Array.isArray(mang)) return [];
  return mang
    .map(dinhDangHoatDong)
    .filter((x) => x !== null)
    .sort((x, y) => (y.luc ?? 0) - (x.luc ?? 0));
}
