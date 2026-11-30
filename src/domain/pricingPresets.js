/**
 * Mẫu thiết lập nhanh cho cấu hình giá: BTC chọn mức "thận trọng / cân bằng / tích cực" thay vì nhập 10 chỉ số.
 * Mẫu chỉ điền biểu mẫu; ngưỡng lấp đầy và trọng số lấy mặc định của engine. BTC vẫn sửa được ở "Tùy chỉnh nâng cao".
 */

export const MAU_THIET_LAP = Object.freeze([
  {
    ma: 'than_trong',
    nhan: 'Thận trọng',
    moTa: 'Giá đổi chậm, quanh giá gốc ±15%. Công thức thường bị giới hạn cắt, ít tự động.',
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

/** Khung mặc định khi tạo quy tắc mới: sàn 70%, trần 150% so với giá gốc, tốc độ đổi tối đa 20% mỗi chu kỳ (theo tài liệu bài toán). */
export const KHUNG_MAC_DINH = Object.freeze({sanPhanTram: 30, tranPhanTram: 50, bienDo: 0.2});

/** Biên độ (0–1, dạng thập phân) → chữ phần trăm cho BTC nhập: 0.2 → "20"; không hợp lệ → "". */
export function bienDoSangPhanTram(bienDo) {
  const n = so(bienDo);
  if (n === null) return '';
  return String(Math.round(n * 10000) / 100);
}

/** Chữ phần trăm BTC nhập → biên độ dạng thập phân (chuỗi): "20" → "0.2"; không phải số → null. */
export function phanTramSangBienDo(text) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  return String(Math.round(n * 100) / 10000);
}

const phanTramFmt = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 1});
const pt = (x) => `${phanTramFmt.format(Math.round(x * 1000) / 10)}%`;

/**
 * Câu tóm tắt cho BTC: khung giá họ đặt so với vùng mà công thức thường muốn và tốc độ đổi giá. Vùng "thường gặp" là
 * hai yếu tố lấp đầy + tốc độ bán ở mức cực đoan (bán chậm từ lúc mở bán: giảm 25%; cháy vé: tăng 50%); yếu tố thời
 * gian còn lại có thể thêm tới 12% hoặc 8% khi sát giờ diễn. Chỉ để giải thích; không đổi công thức.
 *
 * @returns {null | {khung: string, tocDo: string, hepHon: boolean}}
 */
export function tomTatKhungGia({giaGoc, giaSan, giaTran, bienDo, trongSo = {}} = {}) {
  const goc = so(giaGoc);
  const san = so(giaSan);
  const tran = so(giaTran);
  if (goc === null || san === null || tran === null || !(goc > 0) || !(san > 0) || !(tran >= goc) || !(san <= goc)) return null;
  const wr = so(trongSo.lapDay) ?? 1;
  const wv = so(trongSo.tocDo) ?? 1;
  const giamThuong = 0.15 * wr + 0.1 * wv;
  const tangThuong = 0.3 * wr + 0.2 * wv;
  const choPhepGiam = (goc - san) / goc;
  const choPhepTang = (tran - goc) / goc;
  const hepHon = choPhepGiam < giamThuong - 1e-9 || choPhepTang < tangThuong - 1e-9;
  const khung =
    `Khi bán chậm từ đầu, công thức thường muốn giảm tới ${pt(giamThuong)}; khi cháy vé, tăng tới ${pt(tangThuong)} so với giá gốc. ` +
    `Khung bạn đặt cho phép giảm ${pt(choPhepGiam)} và tăng ${pt(choPhepTang)}. ` +
    (hepHon
      ? 'Khung hẹp hơn mức đó: giá sẽ dừng ở giá thấp nhất hoặc giá cao nhất bạn đặt, công thức không theo đúng được.'
      : 'Khung đủ rộng: giá đề xuất sẽ theo đúng mức công thức muốn.');
  const b = so(bienDo);
  const tocDo =
    b === null
      ? ''
      : b >= 1
        ? 'Không giới hạn tốc độ: giá có thể đổi thẳng tới mức công thức muốn trong một lần. Khu nhỏ có thể dao động mạnh khi chỉ vài vé đổi chủ.'
        : `Mỗi lần giá chỉ được đổi tối đa ${pt(b)} so với giá đang bán, nên nếu mức công thức muốn ở xa thì giá sẽ đi từng bước qua nhiều chu kỳ.`;
  return {khung, tocDo, hepHon};
}
