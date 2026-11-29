/**
 * Logic thuần cho phần "hiểu giá" của Ban tổ chức: giải thích đề xuất giá, tác động doanh thu và
 * chuỗi biến động giá để vẽ biểu đồ. Không gọi mạng, không đọc đồng hồ (thời điểm truyền vào).
 *
 * Mọi công thức dùng lại hàm của pricingEngine.js để con số hiển thị khớp đúng engine.
 */
import {PRICING_DEFAULTS, deltaFill, deltaTime, deltaVelocity} from './pricingEngine.js';

export const MA_YEU_TO = Object.freeze({
  LAP_DAY: 'LAP_DAY',
  TOC_DO: 'TOC_DO',
  THOI_GIAN: 'THOI_GIAN',
});

const NHAN_YEU_TO = Object.freeze({
  LAP_DAY: 'Mức lấp đầy',
  TOC_DO: 'Tốc độ bán',
  THOI_GIAN: 'Thời gian còn lại',
});

/** Thang tối đa của thanh đóng góp: +30% là mức lớn nhất của Δr, thanh dài 100% tại đây. */
export const THANG_YEU_TO_TOI_DA = 0.3;

const phanTram = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 1, minimumFractionDigits: 0});

function laSo(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function soHoacNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function dinhDangPhanTram(x, {dau = false} = {}) {
  if (!laSo(x)) return '—';
  const p = x * 100;
  const s = phanTram.format(Math.abs(p));
  if (!dau) return `${p < 0 ? '−' : ''}${s}%`;
  if (Math.abs(p) < 0.05) return '0%';
  return `${p < 0 ? '−' : '+'}${s}%`;
}

function huongCua(delta) {
  if (!laSo(delta) || Math.abs(delta) < 0.0005) return 'GIU';
  return delta > 0 ? 'TANG' : 'GIAM';
}

function giaiThichLapDay(r, low, high) {
  if (r < low) return `Mới lấp đầy ${dinhDangPhanTram(r)}, thấp hơn ngưỡng ${dinhDangPhanTram(low)}: vé còn nhiều nên kéo giá xuống.`;
  if (r > high) return `Đã lấp đầy ${dinhDangPhanTram(r)}, vượt ngưỡng ${dinhDangPhanTram(high)}: vé khan hiếm nên đẩy giá lên.`;
  return `Lấp đầy ${dinhDangPhanTram(r)}, nằm trong vùng cân bằng ${dinhDangPhanTram(low)} đến ${dinhDangPhanTram(high)}.`;
}

function giaiThichTocDo(u) {
  if (Math.abs(u - 1) < 0.05) return 'Bán đúng tiến độ kỳ vọng.';
  if (u <= 0) return 'Chưa bán được vé nào trong khoảng thời gian gần đây, chậm hơn dự tính.';
  const lan = phanTram.format(u);
  return u > 1
    ? `Bán nhanh gấp ${lan} lần kỳ vọng.`
    : `Bán chỉ bằng ${lan} lần kỳ vọng, chậm hơn dự tính.`;
}

function giaiThichThoiGian(tRem, r, delta) {
  const gio = phanTram.format(tRem);
  if (delta > 0) return `Còn ${gio} giờ và vé đã bán gần hết: phụ thu cận giờ.`;
  if (delta < 0) return `Còn ${gio} giờ mà vé còn nhiều: giảm để thanh lý chỗ trống.`;
  return `Còn ${gio} giờ, chưa tới mốc điều chỉnh theo thời gian.`;
}

/**
 * Tách giá đề xuất thành đóng góp của ba yếu tố (đã nhân trọng số), đúng theo bước 2-3 của thuật toán.
 *
 * @param {{r?: unknown, u?: unknown, tRem?: unknown, giaGoc?: unknown,
 *   nguongThap?: unknown, nguongCao?: unknown, trongSoLapDay?: unknown, trongSoTocDo?: unknown,
 *   trongSoThoiGian?: unknown}} input
 * @returns {{
 *   yeuTo: Array<{ma: string, nhan: string, delta: number | null, huong: 'TANG'|'GIAM'|'GIU', giaiThich: string}>,
 *   tong: number | null, giaTho: number | null, duDuLieu: boolean}}
 */
export function giaiThichYeuTo(input) {
  const i = input ?? {};
  const r = soHoacNull(i.r);
  const u = soHoacNull(i.u);
  const tRem = soHoacNull(i.tRem);
  const low = soHoacNull(i.nguongThap) ?? PRICING_DEFAULTS.lowFill;
  const high = soHoacNull(i.nguongCao) ?? PRICING_DEFAULTS.highFill;
  const wr = soHoacNull(i.trongSoLapDay) ?? PRICING_DEFAULTS.wFill;
  const wv = soHoacNull(i.trongSoTocDo) ?? PRICING_DEFAULTS.wVelocity;
  const wt = soHoacNull(i.trongSoThoiGian) ?? PRICING_DEFAULTS.wTime;
  const giaGoc = soHoacNull(i.giaGoc);

  const yeuTo = [];

  if (r === null) {
    yeuTo.push({ma: MA_YEU_TO.LAP_DAY, nhan: NHAN_YEU_TO.LAP_DAY, delta: null, huong: 'GIU', giaiThich: 'Thiếu dữ liệu mức lấp đầy.'});
  } else {
    const d = wr * deltaFill(r, low, high);
    yeuTo.push({ma: MA_YEU_TO.LAP_DAY, nhan: NHAN_YEU_TO.LAP_DAY, delta: d, huong: huongCua(d), giaiThich: giaiThichLapDay(r, low, high)});
  }

  if (u === null) {
    yeuTo.push({ma: MA_YEU_TO.TOC_DO, nhan: NHAN_YEU_TO.TOC_DO, delta: null, huong: 'GIU', giaiThich: 'Chưa có số liệu tốc độ bán.'});
  } else {
    const d = wv * deltaVelocity(u);
    yeuTo.push({ma: MA_YEU_TO.TOC_DO, nhan: NHAN_YEU_TO.TOC_DO, delta: d, huong: huongCua(d), giaiThich: giaiThichTocDo(u)});
  }

  if (tRem === null || r === null) {
    yeuTo.push({ma: MA_YEU_TO.THOI_GIAN, nhan: NHAN_YEU_TO.THOI_GIAN, delta: null, huong: 'GIU', giaiThich: 'Thiếu dữ liệu thời gian còn lại.'});
  } else {
    const raw = deltaTime(tRem, r);
    const d = wt * raw;
    yeuTo.push({ma: MA_YEU_TO.THOI_GIAN, nhan: NHAN_YEU_TO.THOI_GIAN, delta: d, huong: huongCua(d), giaiThich: giaiThichThoiGian(tRem, r, raw)});
  }

  const duDuLieu = yeuTo.every((y) => y.delta !== null);
  const tong = duDuLieu ? yeuTo.reduce((s, y) => s + y.delta, 0) : null;
  const giaTho = tong !== null && giaGoc !== null ? giaGoc * (1 + tong) : null;
  return {yeuTo, tong, giaTho, duDuLieu};
}

/**
 * Tác động doanh thu của việc duyệt so với giữ giá, tính trên số vé còn trống.
 * Không giả định hàm cầu: trả về (1) chênh lệch khi số vé bán được như nhau và (2) mức khối lượng hòa vốn.
 * Giá tăng thì hòa vốn < 100%: chỉ cần bán được ít nhất tỷ lệ đó so với kịch bản giữ giá là doanh thu không giảm.
 * Giá giảm thì hòa vốn > 100%: cần bán thêm tối thiểu tỷ lệ đó.
 *
 * @returns {null | {conTrong: number, doanhThuGiu: number, doanhThuDuyet: number, chenhLech: number,
 *   hoaVonKhoiLuong: number, huong: 'TANG'|'GIAM'|'GIU'}}
 */
export function tacDongDoanhThu({giaHienHanh, giaDeXuat, nTotal, nSold, nHold} = {}) {
  const gia0 = soHoacNull(giaHienHanh);
  const gia1 = soHoacNull(giaDeXuat);
  const tong = soHoacNull(nTotal);
  if (gia0 === null || gia1 === null || tong === null || !(gia0 > 0) || !(gia1 > 0) || !(tong >= 0)) return null;
  const ban = Math.max(0, soHoacNull(nSold) ?? 0);
  const giu = Math.max(0, soHoacNull(nHold) ?? 0);
  const conTrong = Math.max(0, tong - ban - giu);
  const doanhThuGiu = conTrong * gia0;
  const doanhThuDuyet = conTrong * gia1;
  return {
    conTrong,
    doanhThuGiu,
    doanhThuDuyet,
    chenhLech: doanhThuDuyet - doanhThuGiu,
    hoaVonKhoiLuong: gia0 / gia1,
    huong: huongCua(gia1 / gia0 - 1),
  };
}

/** Chuẩn hóa một dòng NHAT_KY_GIA (số có thể về dạng chuỗi từ NUMERIC). */
export function chuanHoaNhatKy(row) {
  const r = row ?? {};
  const khuVucId = soHoacNull(r.KhuVucID);
  const giaCu = soHoacNull(r.GiaCu);
  const giaMoi = soHoacNull(r.GiaMoi);
  const t = Date.parse(String(r.ThoiGianApDung ?? ''));
  if (khuVucId === null || giaCu === null || giaMoi === null || !Number.isFinite(t)) return null;
  const tyLe = soHoacNull(r.TyLeThayDoiPhanTram);
  return {
    nhatKyId: soHoacNull(r.NhatKyGiaID),
    khuVucId,
    deXuatId: soHoacNull(r.DeXuatID),
    giaCu,
    giaMoi,
    tyLePhanTram: tyLe !== null ? tyLe : giaCu > 0 ? ((giaMoi - giaCu) / giaCu) * 100 : null,
    loaiBienDong: typeof r.LoaiBienDong === 'string' ? r.LoaiBienDong : '',
    lyDo: typeof r.LyDoThayDoi === 'string' ? r.LyDoThayDoi : '',
    nguoiThucHienId: typeof r.NguoiThucHienID === 'string' ? r.NguoiThucHienID : null,
    thoiGian: t,
  };
}

/**
 * Chuỗi giá dạng bậc thang theo thời gian cho một khu.
 * Điểm đầu là GiaCu của lần đổi sớm nhất; điểm cuối là giá hiện hành tại `now`.
 *
 * @param {ReturnType<typeof chuanHoaNhatKy>[]} nhatKy dòng nhật ký của đúng khu đó, thứ tự bất kỳ
 * @param {{giaHienHanh?: unknown, now: number}} opts
 * @returns {{diem: Array<{t: number, gia: number}>, moc: Array<{t: number, giaCu: number, giaMoi: number, loai: string}>, coBienDong: boolean}}
 */
export function xayChuoiGia(nhatKy, {giaHienHanh, now}) {
  const xs = (nhatKy ?? []).filter(Boolean).slice().sort((a, b) => a.thoiGian - b.thoiGian || (a.nhatKyId ?? 0) - (b.nhatKyId ?? 0));
  const hienHanh = soHoacNull(giaHienHanh);
  if (xs.length === 0) {
    return {diem: hienHanh !== null ? [{t: now, gia: hienHanh}] : [], moc: [], coBienDong: false};
  }
  const diem = [{t: xs[0].thoiGian, gia: xs[0].giaCu}];
  const moc = [];
  for (const x of xs) {
    diem.push({t: x.thoiGian, gia: x.giaCu}, {t: x.thoiGian, gia: x.giaMoi});
    moc.push({t: x.thoiGian, giaCu: x.giaCu, giaMoi: x.giaMoi, loai: x.loaiBienDong});
  }
  const cuoi = hienHanh ?? xs[xs.length - 1].giaMoi;
  diem.push({t: Math.max(now, xs[xs.length - 1].thoiGian), gia: cuoi});
  return {diem, moc, coBienDong: true};
}
