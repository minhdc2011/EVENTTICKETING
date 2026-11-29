/**
 * Mẫu thiết lập nhanh cho cấu hình giá: BTC chọn mức "thận trọng / cân bằng / tích cực" thay vì nhập 10 chỉ số.
 * Mẫu chỉ điền biểu mẫu; ngưỡng lấp đầy và trọng số lấy mặc định của engine. BTC vẫn sửa được ở "Tùy chỉnh nâng cao".
 */

export const MAU_THIET_LAP = Object.freeze([
  {
    ma: 'than_trong',
    nhan: 'Thận trọng',
    moTa: 'Giá dao động hẹp quanh giá gốc, mỗi lần đổi tối đa 5%.',
    sanPhanTram: 15,
    tranPhanTram: 15,
    bienDo: 0.05,
  },
  {
    ma: 'can_bang',
    nhan: 'Cân bằng',
    moTa: 'Khung vừa phải, mỗi lần đổi tối đa 10%. Hợp để bắt đầu.',
    sanPhanTram: 25,
    tranPhanTram: 25,
    bienDo: 0.1,
  },
  {
    ma: 'tich_cuc',
    nhan: 'Tích cực',
    moTa: 'Cho phép tăng nhiều khi cháy vé, mỗi lần đổi tối đa 20%.',
    sanPhanTram: 35,
    tranPhanTram: 50,
    bienDo: 0.2,
  },
]);

/** Bước giá hợp lý theo mặt bằng giá: giá càng cao bước càng lớn. */
export function buocGiaTheoGia(gia) {
  if (gia >= 1_000_000) return 10_000;
  if (gia >= 200_000) return 5_000;
  return 1_000;
}

const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * Giá trị biểu mẫu (chuỗi) cho một mẫu và giá gốc; null nếu mã mẫu sai hoặc giá gốc không dương.
 * Sàn làm tròn xuống, trần làm tròn lên theo bước giá; luôn có sàn ≤ gốc ≤ trần và sàn > 0.
 */
export function tinhMauThietLap(ma, giaGoc) {
  const mau = MAU_THIET_LAP.find((m) => m.ma === ma);
  const goc = so(giaGoc);
  if (!mau || goc === null || !(goc > 0)) return null;
  const buoc = buocGiaTheoGia(goc);
  const san = Math.max(buoc, Math.min(goc, Math.floor((goc * (1 - mau.sanPhanTram / 100)) / buoc) * buoc));
  const tran = Math.max(goc, Math.ceil((goc * (1 + mau.tranPhanTram / 100)) / buoc) * buoc);
  return {
    giaGoc: String(goc),
    giaSan: String(san),
    giaTran: String(tran),
    buocNhayGia: String(buoc),
    bienDoToiDa: String(mau.bienDo),
    nguongLapDayThap: '0.3',
    nguongLapDayCao: '0.6',
    trongSoLapDay: '1',
    trongSoTocDoBan: '1',
    trongSoThoiGian: '1',
    trangThaiKichHoat: true,
  };
}

/** Câu tóm tắt cho BTC đọc: "Giá nằm trong 3.150.000–6.750.000 đ, mỗi lần đổi tối đa 10%". */
export function moTaMauDaDien(ma, giaTri) {
  const mau = MAU_THIET_LAP.find((m) => m.ma === ma);
  if (!mau || !giaTri) return '';
  const f = new Intl.NumberFormat('vi-VN');
  return `Đã điền mẫu ${mau.nhan}: giá nằm trong ${f.format(Number(giaTri.giaSan))} – ${f.format(Number(giaTri.giaTran))} đ, mỗi lần đổi tối đa ${Math.round(mau.bienDo * 100)}%. Bấm Lưu cấu hình để áp dụng.`;
}
