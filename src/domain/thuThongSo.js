/**
 * "Thử thông số" trong Chạy nhanh thời gian: BTC đổi thử tốc độ đổi giá, ngưỡng lấp đầy, trọng số (hoặc chọn một mẫu
 * Thận trọng / Cân bằng / Tích cực) rồi so với cấu hình đang lưu mà KHÔNG lưu gì. Logic thuần, không gọi mạng.
 *
 * Trạng thái thử: {mau: mã mẫu | null, truong: {tên trường: chuỗi người nhập}}. Chỉ trường BTC đã sửa nằm trong `truong`;
 * trường chưa sửa giữ nguyên theo quy tắc đang lưu của từng khu.
 */
import {MAU_THIET_LAP, phanTramSangBienDo, tinhMauThietLap} from './pricingPresets.js';

export const TRUONG_THU = Object.freeze([
  {ma: 'bienDoPhanTram', nhan: 'Tốc độ đổi giá tối đa mỗi lần (%)'},
  {ma: 'nguongThap', nhan: 'Ngưỡng lấp đầy thấp (0 đến 1)'},
  {ma: 'nguongCao', nhan: 'Ngưỡng lấp đầy cao (0 đến 1)'},
  {ma: 'trongSoLapDay', nhan: 'Trọng số lấp đầy'},
  {ma: 'trongSoTocDo', nhan: 'Trọng số tốc độ bán'},
  {ma: 'trongSoThoiGian', nhan: 'Trọng số thời gian'},
]);

export const THU_RONG = Object.freeze({mau: null, truong: Object.freeze({})});

function soTuChuoi(text) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : soTuChuoi(typeof v === 'string' ? v : ''));

/** Thử có đang bật không (đã chọn mẫu hoặc sửa ít nhất một trường). */
export function dangThu(thu) {
  return Boolean(thu) && (thu.mau !== null || Object.keys(thu.truong ?? {}).length > 0);
}

/** Chọn một mẫu: thay toàn bộ trạng thái thử; tốc độ đổi giá lấy theo mẫu. */
export function chonMauThu(ma) {
  const mau = MAU_THIET_LAP.find((m) => m.ma === ma);
  if (!mau) return THU_RONG;
  return {mau: mau.ma, truong: {bienDoPhanTram: String(Math.round(mau.bienDo * 10000) / 100)}};
}

/** Lỗi từng trường BTC đã sửa; rỗng nghĩa là hợp lệ. Thông báo nói bằng đơn vị BTC nhìn thấy. */
export function kiemTraTruongThu(truong) {
  const t = truong ?? {};
  const loi = {};
  if ('bienDoPhanTram' in t) {
    const n = soTuChuoi(t.bienDoPhanTram);
    if (n === null || !(n > 0) || n > 100) loi.bienDoPhanTram = 'Phải lớn hơn 0% và không quá 100%.';
  }
  for (const k of ['nguongThap', 'nguongCao']) {
    if (k in t) {
      const n = soTuChuoi(t[k]);
      if (n === null || n < 0 || n > 1) loi[k] = 'Phải là số từ 0 đến 1 (ví dụ 0,3).';
    }
  }
  for (const k of ['trongSoLapDay', 'trongSoTocDo', 'trongSoThoiGian']) {
    if (k in t) {
      const n = soTuChuoi(t[k]);
      if (n === null || n < 0 || n >= 10) loi[k] = 'Phải là số từ 0 đến dưới 10.';
    }
  }
  return loi;
}

/**
 * Quy tắc thử cho một khu = quy tắc đang lưu + mẫu (nếu có) + các trường BTC đã sửa.
 * Mẫu đặt sàn, trần, bước giá và tốc độ theo giá gốc của chính khu đó.
 * Trả {quyTac, loi}: `loi` là câu giải thích khi bộ thông số không hợp lệ với khu này (ví dụ ngưỡng thấp ≥ ngưỡng cao).
 *
 * @param {{giaGoc: unknown, giaSan: unknown, giaTran: unknown, buocNhay?: unknown, bienDo?: unknown, nguongThap?: unknown,
 *   nguongCao?: unknown, trongSoLapDay?: unknown, trongSoTocDo?: unknown, trongSoThoiGian?: unknown}} quyTacLuu
 */
export function taoQuyTacThu(quyTacLuu, thu) {
  const q = {...quyTacLuu};
  if (thu?.mau) {
    const mau = tinhMauThietLap(thu.mau, quyTacLuu?.giaGoc);
    if (!mau) return {quyTac: q, loi: 'Khu chưa có giá gốc nên không áp được mẫu.'};
    q.giaSan = Number(mau.giaSan);
    q.giaTran = Number(mau.giaTran);
    q.buocNhay = Number(mau.buocNhayGia);
    q.bienDo = Number(mau.bienDoToiDa);
  }
  const t = thu?.truong ?? {};
  if ('bienDoPhanTram' in t) {
    const dec = phanTramSangBienDo(t.bienDoPhanTram);
    if (dec !== null) q.bienDo = Number(dec);
  }
  for (const k of ['nguongThap', 'nguongCao', 'trongSoLapDay', 'trongSoTocDo', 'trongSoThoiGian']) {
    if (k in t) {
      const n = soTuChuoi(t[k]);
      if (n !== null) q[k] = n;
    }
  }
  const thap = so(q.nguongThap) ?? 0.3;
  const cao = so(q.nguongCao) ?? 0.6;
  if (!(thap < cao)) return {quyTac: q, loi: 'Ngưỡng lấp đầy thấp phải nhỏ hơn ngưỡng cao.'};
  const w = [q.trongSoLapDay, q.trongSoTocDo, q.trongSoThoiGian].map((v) => so(v) ?? 1);
  if (w.every((x) => x === 0)) return {quyTac: q, loi: 'Ba trọng số không được cùng bằng 0.'};
  return {quyTac: q, loi: null};
}

/**
 * Chỉ số ổn định của một lần chạy (thay cho so doanh thu, vì số vé bán theo kịch bản không phụ thuộc giá):
 * số lần đổi giá, dao động giá (cao nhất trừ thấp nhất, so với giá gốc), giá cuối, số ngày chạm sàn/trần, bước đổi lớn nhất.
 * @returns {null | {soLanDoiGia: number, daoDongPhanTram: number, giaCuoi: number, ngayChamSan: number, ngayChamTran: number, buocLonNhatPhanTram: number}}
 */
export function chiSoOnDinh(kq, quyTac) {
  if (!kq || kq.ok !== true) return null;
  const goc = so(quyTac?.giaGoc);
  const san = so(quyTac?.giaSan);
  const tran = so(quyTac?.giaTran);
  if (goc === null || !(goc > 0)) return null;
  const gia = [goc, ...kq.ngay.map((d) => d.giaSauDeXuat)];
  const thap = Math.min(...gia);
  const cao = Math.max(...gia);
  const eps = 0.5;
  return {
    soLanDoiGia: kq.tongKet.soLanDoiGia,
    daoDongPhanTram: Math.round(((cao - thap) / goc) * 1000) / 10,
    giaCuoi: kq.tongKet.giaCuoiNeuDuyet,
    ngayChamSan: san === null ? 0 : kq.ngay.filter((d) => d.giaSauDeXuat <= san + eps).length,
    ngayChamTran: tran === null ? 0 : kq.ngay.filter((d) => d.giaSauDeXuat >= tran - eps).length,
    buocLonNhatPhanTram: Math.max(0, ...kq.ngay.filter((d) => d.deXuat && d.deXuat.apDung).map((d) => Math.abs(d.deXuat.phanTram))),
  };
}

/**
 * Điền thông số thử vào giá trị biểu mẫu Cấu hình của một khu (chuỗi, như buildFormValues). Mẫu đặt lại sàn, trần,
 * bước giá và tốc độ theo giá gốc đang nhập; các trường đã sửa ghi đè. Không lưu; BTC vẫn phải bấm Lưu cấu hình.
 */
export function dienThongSoThuVaoForm(values, thu) {
  const v = {...values};
  if (thu?.mau) {
    const mau = tinhMauThietLap(thu.mau, so(v.giaGoc));
    if (mau) {
      v.giaSan = mau.giaSan;
      v.giaTran = mau.giaTran;
      v.buocNhayGia = mau.buocNhayGia;
      v.bienDoToiDa = mau.bienDoToiDa;
    }
  }
  const t = thu?.truong ?? {};
  if ('bienDoPhanTram' in t) {
    const dec = phanTramSangBienDo(t.bienDoPhanTram);
    if (dec !== null) v.bienDoToiDa = dec;
  }
  const anh = {
    nguongThap: 'nguongLapDayThap',
    nguongCao: 'nguongLapDayCao',
    trongSoLapDay: 'trongSoLapDay',
    trongSoTocDo: 'trongSoTocDoBan',
    trongSoThoiGian: 'trongSoThoiGian',
  };
  for (const [k, dich] of Object.entries(anh)) {
    if (k in t) {
      const n = soTuChuoi(t[k]);
      if (n !== null) v[dich] = String(n);
    }
  }
  return v;
}
