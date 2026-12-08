/**
 * Mẫu thiết lập nhanh cho cấu hình giá: BTC chọn mức "thận trọng / cân bằng / tích cực" thay vì nhập 10 chỉ số.
 * Mẫu chỉ điền biểu mẫu; ngưỡng lấp đầy và trọng số lấy mặc định của engine. BTC vẫn sửa được ở "Tùy chỉnh nâng cao".
 */

export const MAU_THIET_LAP = Object.freeze([
  {
    ma: 'than_trong',
    nhan: 'Thận trọng',
    moTa: 'Giá đổi chậm, quanh giá gốc ±15%, mỗi lần đổi tối đa 5%.',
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
 * Câu tóm tắt cho BTC: công thức luôn chọn giá TRONG khung họ đặt (bán rất chậm thì tiến về giá thấp nhất, cháy vé
 * thì tiến về giá cao nhất) và tốc độ đổi giá. `hepHon` giữ lại cho giao diện cũ, luôn false vì công thức không còn
 * đòi giá nằm ngoài khung. Chỉ để giải thích; không đổi công thức.
 *
 * @returns {null | {khung: string, tocDo: string, hepHon: boolean}}
 */
export function tomTatKhungGia({giaGoc, giaSan, giaTran, bienDo} = {}) {
  const goc = so(giaGoc);
  const san = so(giaSan);
  const tran = so(giaTran);
  if (goc === null || san === null || tran === null || !(goc > 0) || !(san > 0) || !(tran >= goc) || !(san <= goc)) return null;
  const khung =
    `Khung bạn đặt cho phép giảm tối đa ${pt((goc - san) / goc)} và tăng tối đa ${pt((tran - goc) / goc)} so với giá gốc. ` +
    'Công thức luôn chọn giá trong khung này: bán chậm thì giá tiến dần về giá thấp nhất, cháy vé thì tiến dần về giá cao nhất.';
  const b = so(bienDo);
  const tocDo =
    b === null
      ? ''
      : b >= 1
        ? 'Không đặt giới hạn mỗi lần đổi: mỗi chu kỳ giá vẫn chỉ đi một nửa quãng đường tới mức công thức muốn.'
        : `Mỗi chu kỳ giá đi một nửa quãng đường tới mức công thức muốn, mỗi lần đổi tối đa ${pt(b)} so với giá đang bán.`;
  return {khung, tocDo, hepHon: false};
}
