/**
 * Logic thuần cho chế độ duyệt giá của Ban tổ chức: kiểm tra ngưỡng tự duyệt phía giao diện (máy chủ vẫn kiểm lại),
 * và đổi mã lỗi máy chủ sang câu tiếng Việt. Không gọi mạng.
 */

/** Ngưỡng tối đa hợp lệ (%): bằng biên độ tối đa mỗi chu kỳ × 100, làm tròn 2 chữ số; thiếu thì 100. */
export function nguongToiDa(bienDo) {
  const b = typeof bienDo === 'number' && Number.isFinite(bienDo) && bienDo > 0 ? bienDo : null;
  return b === null ? 100 : Math.min(100, Math.round(b * 10000) / 100);
}

/**
 * Đọc ô nhập ngưỡng (chuỗi có thể dùng dấu phẩy). Trả {ok:true, nguong} hoặc {ok:false, loi}.
 * @param {unknown} raw
 * @param {number} toiDa
 */
export function kiemTraNguong(raw, toiDa) {
  const text = typeof raw === 'string' ? raw.trim().replace(',', '.') : raw;
  if (text === '' || text === null || text === undefined) return {ok: false, loi: 'Nhập ngưỡng tự duyệt, ví dụ 5.'};
  const n = typeof text === 'number' ? text : Number(text);
  if (!Number.isFinite(n)) return {ok: false, loi: 'Ngưỡng phải là một số.'};
  if (n <= 0) return {ok: false, loi: 'Ngưỡng phải lớn hơn 0%.'};
  if (n > toiDa) {
    return {ok: false, loi: `Ngưỡng không được vượt biên độ tối đa mỗi chu kỳ (${String(toiDa).replace('.', ',')}%).`};
  }
  return {ok: true, nguong: Math.round(n * 100) / 100};
}

const LOI_MAY_CHU = [
  ['NGUONG_VUOT_BIEN_DO', 'Ngưỡng tự duyệt vượt biên độ tối đa mỗi chu kỳ của khu này.'],
  ['NGUONG_TU_DUYET_KHONG_HOP_LE', 'Ngưỡng tự duyệt phải lớn hơn 0 và không quá 100%.'],
  ['QUY_TAC_DANG_TAT', 'Hãy bật định giá động cho khu này trước khi bật tự duyệt.'],
  ['CHUA_CO_QUY_TAC_GIA', 'Khu này chưa có cấu hình giá. Lưu cấu hình giá trước.'],
  ['CHE_DO_KHONG_HOP_LE', 'Chế độ duyệt không hợp lệ.'],
  ['KHONG_CO_QUYEN', 'Bạn không có quyền đổi chế độ duyệt giá của sự kiện này.'],
  ['Khong co quyen', 'Bạn không có quyền đổi chế độ duyệt giá của sự kiện này.'],
];

/** Câu tiếng Việt cho lỗi từ dat_che_do_duyet_gia; mã lạ thì nói chung, không lộ nội dung kỹ thuật. */
export function moTaLoiCheDoDuyet(loi) {
  const text = loi instanceof Error ? loi.message : typeof loi === 'string' ? loi : '';
  for (const [ma, cau] of LOI_MAY_CHU) {
    if (text.includes(ma)) return cau;
  }
  return 'Không đổi được chế độ duyệt. Thử lại sau.';
}

/** Mô tả tự duyệt một dòng: "Khu VIP: 1.500.000 → 1.560.000 (+4%), trong giới hạn 5%". */
export function moTaMotLanTuDuyet({tenKhu, giaCu, giaMoi, tyLePhanTram, nguongPhanTram}) {
  const f = new Intl.NumberFormat('vi-VN');
  const dau = giaMoi >= giaCu ? '+' : '−';
  const pct = String(Math.abs(Math.round(tyLePhanTram * 100) / 100)).replace('.', ',');
  const gh = nguongPhanTram === null || nguongPhanTram === undefined ? '' : `, trong giới hạn ${String(nguongPhanTram).replace('.', ',')}%`;
  return `${tenKhu}: ${f.format(giaCu)} → ${f.format(giaMoi)} (${dau}${pct}%)${gh}`;
}

const boDau = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

/**
 * Nhận ra lần đổi giá do tự duyệt qua lý do ghi trong nhật ký ("[TU_DONG] Trong giới hạn 5% (đề xuất đổi 4%)").
 * Trả {nguong, tyLe} (số hoặc null) hoặc null nếu không phải tự duyệt.
 * @param {unknown} lyDo
 */
export function docLyDoTuDong(lyDo) {
  if (typeof lyDo !== 'string' || !lyDo.startsWith('[TU_DONG]')) return null;
  const t = boDau(lyDo);
  const ng = t.match(/gioi han\s+([\d.]+)\s*%/i);
  const tl = t.match(/de xuat doi\s+([\d.]+)\s*%/i);
  return {nguong: ng ? Number(ng[1]) : null, tyLe: tl ? Number(tl[1]) : null};
}
