/**
 * Time-lapse: chạy nhanh nhiều ngày bán vé của một khu theo kịch bản, mỗi ngày tính giá MỘT lần bằng đúng engine
 * (computePriceProposal) với quy tắc thật của khu. Hai đường giá song song:
 *   - "Nếu duyệt": áp đề xuất của hệ thống (hoặc chỉ những đề xuất trong ngưỡng nếu chọn tự duyệt);
 *   - "Nếu không duyệt": giữ nguyên giá gốc.
 * Số vé bán theo KỊCH BẢN (số vé mỗi ngày), KHÔNG phụ thuộc giá: cả hai đường bán cùng số vé, nên chênh lệch doanh thu
 * chỉ là chênh lệch giá. Đây là minh họa, không phải dự báo nhu cầu. Thuần tính toán, không ghi dữ liệu.
 */
import {computePriceProposal, tienDoTheoDuongCong} from './pricingEngine.js';
import {taoDuongCong} from './duongCongBan.js';

/** `he` = bội số của "lượng vé đáng lẽ phải bán theo nhịp của sự kiện để vừa hết vé đúng hạn". */
export const KICH_BAN_TIME_LAPSE = Object.freeze([
  {ma: 'nhanh', nhan: 'Bán nhanh', moTa: 'Bán gấp 3 lần nhịp cần để vừa hết vé đúng hạn', he: 3},
  {ma: 'deu', nhan: 'Bán đúng nhịp', moTa: 'Bán đúng nhịp cần để vừa hết vé đúng hạn', he: 1},
  {ma: 'cham', nhan: 'Bán chậm', moTa: 'Bán chỉ bằng một phần tư nhịp cần thiết', he: 0.25},
]);

export const SO_NGAY_MAC_DINH = 14;
export const SO_NGAY_TOI_DA = 60;

const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * @param {object} p
 * @param {{giaGoc: unknown, giaSan: unknown, giaTran: unknown, buocNhay?: unknown, bienDo?: unknown, nguongThap?: unknown, nguongCao?: unknown,
 *   trongSoLapDay?: unknown, trongSoTocDo?: unknown, trongSoThoiGian?: unknown}} p.quyTac
 * @param {unknown} p.nTotal
 * @param {unknown} p.gioMoBan tổng số giờ mở bán; thiếu thì dùng 14 ngày
 * @param {string} p.kichBan mã trong KICH_BAN_TIME_LAPSE
 * @param {number} p.soNgay chạy tới ngày này
 * @param {number[]} [p.duongCong] đường cong bán của sự kiện; thiếu thì dùng nhịp mặc định
 * @param {{kieu: 'DUYET_TAT_CA'} | {kieu: 'TU_DUYET', nguongPhanTram: number}} [p.cheDo]
 */
export function chayTimeLapse(p) {
  const kb = KICH_BAN_TIME_LAPSE.find((k) => k.ma === p?.kichBan);
  const q = p?.quyTac ?? {};
  const goc = so(q.giaGoc);
  const san = so(q.giaSan);
  const tran = so(q.giaTran);
  const tong = so(p?.nTotal);
  if (!kb || goc === null || san === null || tran === null || tong === null || !(goc > 0) || !(tong > 0)) {
    return {ok: false, lyDo: 'THIEU_DU_LIEU'};
  }
  if (!(san <= goc && goc <= tran) || !(san > 0)) return {ok: false, lyDo: 'KHUNG_GIA_KHONG_HOP_LE'};

  const gioMo = so(p.gioMoBan);
  const gioTong = gioMo !== null && gioMo > 0 ? gioMo : SO_NGAY_MAC_DINH * 24;
  const soNgayBan = Math.max(1, Math.ceil(gioTong / 24));
  const soNgay = Math.min(Math.max(1, Math.floor(so(p.soNgay) ?? SO_NGAY_MAC_DINH)), soNgayBan, SO_NGAY_TOI_DA);
  const cheDo = p.cheDo?.kieu === 'TU_DUYET' ? {kieu: 'TU_DUYET', nguongPhanTram: Math.max(0, so(p.cheDo.nguongPhanTram) ?? 0)} : {kieu: 'DUYET_TAT_CA'};

  const rule = {
    basePrice: goc, floor: san, ceiling: tran, step: so(q.buocNhay) ?? undefined, maxChange: so(q.bienDo) ?? undefined,
    lowFill: so(q.nguongThap) ?? undefined, highFill: so(q.nguongCao) ?? undefined, wFill: so(q.trongSoLapDay) ?? undefined,
    wVelocity: so(q.trongSoTocDo) ?? undefined, wTime: so(q.trongSoThoiGian) ?? undefined,
  };
  for (const k of Object.keys(rule)) if (rule[k] === undefined) delete rule[k];

  const duongCong = Array.isArray(p.duongCong) ? p.duongCong : taoDuongCong(null);
  const ngay = [];
  let daBanTruoc = 0;
  let giaDuyet = goc;
  let doanhThuDuyet = 0;
  let doanhThuKhong = 0;
  for (let d = 1; d <= soNgay; d += 1) {
    const daBan = Math.min(tong, Math.round(kb.he * tong * tienDoTheoDuongCong(duongCong, d / soNgayBan)));
    const banTrongNgay = daBan - daBanTruoc;
    doanhThuDuyet += banTrongNgay * giaDuyet;
    doanhThuKhong += banTrongNgay * goc;
    const giaTrongNgay = giaDuyet;

    let deXuat = null;
    if (daBan < tong) {
      const kq = computePriceProposal({
        rule,
        currentPrice: giaDuyet,
        totalSeats: tong,
        soldSeats: daBan,
        heldSeats: 0,
        hoursRemaining: Math.max(0, gioTong - d * 24),
        actualVelocity: banTrongNgay / 24,
        targetVelocity: tong / gioTong,
        hoursSinceOpen: d * 24,
        salesCurve: duongCong,
      });
      if (kq.shouldPropose && typeof kq.proposedPrice === 'number') {
        const pct = ((kq.proposedPrice - giaDuyet) / giaDuyet) * 100;
        const trongNguong = cheDo.kieu === 'DUYET_TAT_CA' || Math.abs(pct) <= cheDo.nguongPhanTram;
        deXuat = {gia: kq.proposedPrice, phanTram: Math.round(pct * 10) / 10, apDung: trongNguong, tyLeLapDay: kq.intermediate.fillRate};
        if (trongNguong) giaDuyet = kq.proposedPrice;
      }
    }
    ngay.push({
      ngay: d,
      banTrongNgay,
      daBan,
      tyLeLapDay: daBan / tong,
      giaNeuDuyet: giaTrongNgay,
      giaNeuKhongDuyet: goc,
      deXuat,
      giaSauDeXuat: giaDuyet,
    });
    daBanTruoc = daBan;
  }
  const cuoi = ngay[ngay.length - 1];
  return {
    ok: true,
    soNgay,
    soNgayBan,
    cheDo,
    kichBan: kb.ma,
    ngay,
    tongKet: {
      daBan: cuoi.daBan,
      nTotal: tong,
      tyLeLapDay: cuoi.tyLeLapDay,
      giaCuoiNeuDuyet: cuoi.giaSauDeXuat,
      giaCuoiNeuKhongDuyet: goc,
      doanhThuNeuDuyet: doanhThuDuyet,
      doanhThuNeuKhongDuyet: doanhThuKhong,
      chenhLech: doanhThuDuyet - doanhThuKhong,
      soLanDoiGia: ngay.filter((x) => x.deXuat && x.deXuat.apDung).length,
      soDeXuatChoDuyetTay: ngay.filter((x) => x.deXuat && !x.deXuat.apDung).length,
    },
  };
}
