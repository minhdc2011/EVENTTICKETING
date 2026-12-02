/**
 * Logic thuần cho phần "hiểu giá" của Ban tổ chức: giải thích đề xuất giá, tác động doanh thu và
 * chuỗi biến động giá để vẽ biểu đồ. Không gọi mạng, không đọc đồng hồ (thời điểm truyền vào).
 *
 * Mọi công thức dùng lại hàm của pricingEngine.js để con số hiển thị khớp đúng engine.
 */
import {CUA_SO_TOC_DO_GIO, MAU_TOI_THIEU_DE_TANG_GIA, PRICING_DEFAULTS, deltaFill, deltaTime, deltaVelocity} from './pricingEngine.js';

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

function giaiThichTocDo(u, soBanCuaSo = null, tran = false) {
  if (Math.abs(u - 1) < 0.05) return 'Bán đúng tiến độ kỳ vọng.';
  if (u <= 0) return 'Chưa bán được vé nào trong khoảng thời gian gần đây, chậm hơn dự tính.';
  const lan = phanTram.format(u);
  if (u > 1 && laSo(soBanCuaSo) && soBanCuaSo < MAU_TOI_THIEU_DE_TANG_GIA) {
    return `Mới bán ${phanTram.format(soBanCuaSo)} vé trong ${CUA_SO_TOC_DO_GIO} giờ gần nhất, chưa đủ ${MAU_TOI_THIEU_DE_TANG_GIA} vé để coi là bán nhanh nên không dùng để tăng giá.`;
  }
  if (u > 1) {
    return tran
      ? `Bán nhanh gấp ${lan} lần kỳ vọng, đã đạt mức tăng tối đa của yếu tố này.`
      : `Bán nhanh gấp ${lan} lần kỳ vọng.`;
  }
  return `Bán chỉ bằng ${lan} lần kỳ vọng, chậm hơn dự tính.`;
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
    const soBanCuaSo = soHoacNull(i.soBanCuaSo);
    const thieuMau = u > 1 && soBanCuaSo !== null && soBanCuaSo < MAU_TOI_THIEU_DE_TANG_GIA;
    const dTho = thieuMau ? 0 : deltaVelocity(u);
    const d = wv * dTho;
    const chamTran = !thieuMau && dTho >= 0.2 - 1e-9;
    yeuTo.push({ma: MA_YEU_TO.TOC_DO, nhan: NHAN_YEU_TO.TOC_DO, delta: d, huong: huongCua(d), giaiThich: giaiThichTocDo(u, soBanCuaSo, chamTran)});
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

const tien = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 0});
const vnd = (x) => `${tien.format(Math.round(x))} đ`;

/**
 * Bốn dòng giải thích đề xuất bằng ngôn ngữ BTC: giá đang bán → giá hệ thống muốn → giới hạn nào chặn →
 * giá đề xuất lần này. Thay cho câu "Cộng ba yếu tố…" vốn dễ gây hiểu nhầm: -25% so với GIÁ GỐC (mục tiêu công
 * thức) khác với mức đổi so với GIÁ ĐANG BÁN (đề xuất bị giới hạn biên độ mỗi chu kỳ và sàn-trần chặn lại).
 *
 * @param {{giaHienHanh: unknown, giaDeXuat: unknown, giaGoc?: unknown, bienDo?: unknown, giaSan?: unknown,
 *   giaTran?: unknown, buocNhay?: unknown, giaiThich: ReturnType<typeof giaiThichYeuTo>}} p
 * @returns {null | Array<{ma: 'DANG_BAN'|'MUON'|'GIOI_HAN'|'DE_XUAT', nhan: string, noiDung: string}>}
 */
export function kePhachDeXuatGia(p) {
  const cur = soHoacNull(p?.giaHienHanh);
  const de = soHoacNull(p?.giaDeXuat);
  if (cur === null || de === null || !(cur > 0) || !(de > 0)) return null;
  const goc = soHoacNull(p.giaGoc);
  const bd = soHoacNull(p.bienDo);
  const san = soHoacNull(p.giaSan);
  const tran = soHoacNull(p.giaTran);
  const buoc = soHoacNull(p.buocNhay);
  const g = p.giaiThich ?? {yeuTo: [], tong: null, giaTho: null};
  const muon = soHoacNull(g.giaTho);

  const dong = [{ma: 'DANG_BAN', nhan: 'Giá đang bán', noiDung: vnd(cur)}];

  if (muon !== null && g.tong !== null) {
    const lyDo = g.yeuTo
      .filter((y) => y.delta !== null && y.huong !== 'GIU')
      .map((y) => `${y.nhan.toLowerCase()} ${dinhDangPhanTram(y.delta, {dau: true})}`);
    dong.push({
      ma: 'MUON',
      nhan: 'Hệ thống muốn giá về',
      noiDung:
        `${vnd(muon)} (${dinhDangPhanTram(g.tong, {dau: true})} so với giá gốc${goc !== null ? ` ${vnd(goc)}` : ''})` +
        (lyDo.length > 0 ? `, vì ${lyDo.join(', ')}.` : '.'),
    });
  }

  const doi = (de - cur) / cur;
  const cungMuc = muon !== null && Math.abs(de - muon) <= Math.max(1, muon * 0.002);
  // Engine chạy theo thứ tự: giới hạn biên độ → làm tròn → chặn sàn/trần. Biên độ chỉ là lý do của giá đề xuất khi
  // chính nó quyết định giá cuối; nếu sau biên độ giá vẫn thấp hơn sàn (hoặc cao hơn trần) thì sàn/trần mới là lý do,
  // và nói "tối đa X%" khi mức đổi thực tế nhỏ hơn X% sẽ khiến BTC hiểu sai.
  const sauBienDo =
    muon !== null && bd !== null && bd > 0 ? Math.min(Math.max(muon, cur * (1 - bd)), cur * (1 + bd)) : muon;
  const bienDoCham = muon !== null && bd !== null && bd > 0 && !cungMuc && (muon < cur * (1 - bd) - 1 || muon > cur * (1 + bd) + 1);
  const sanChanLanNay = sauBienDo !== null && san !== null && sauBienDo < san - 1;
  const tranChanLanNay = sauBienDo !== null && tran !== null && sauBienDo > tran + 1;
  // Biên độ chỉ là lý do khi giá đề xuất thật sự nằm sát mức biên độ cho phép (chênh lệch tối đa một bước giá do làm tròn).
  // Nếu đề xuất nhỏ hơn mức biên độ hiện tại cho phép mà không có sàn/trần nào chặn, đề xuất này được tính khi cấu hình
  // còn khác (đề xuất không lưu lại tham số lúc tính) và không được nói "chỉ đổi tới" do biên độ.
  const dungSai = Math.max(buoc ?? 0, cur * 0.005, 1);
  const khongBiSanTran = !sanChanLanNay && !tranChanLanNay;
  const khopBienDo = sauBienDo !== null && Math.abs(de - sauBienDo) <= dungSai;
  // Đề xuất đi NGƯỢC hướng với giá hệ thống tính ra lúc này (vd. đề xuất giảm nhưng số liệu hiện tại muốn tăng):
  // đề xuất được tạo khi số liệu hoặc cấu hình còn khác. Phải nói rõ thay vì dùng biên độ/sàn/trần để giải thích một mức giá
  // mà chính phần "muốn giá về" đang mâu thuẫn.
  const nguocHuong =
    muon !== null && Math.abs(muon - cur) > dungSai && Math.abs(de - cur) > dungSai && (de - cur) * (muon - cur) < 0;
  const chanBoiBienDo = !nguocHuong && bienDoCham && khongBiSanTran && khopBienDo;
  const lechCauHinh = !nguocHuong && bienDoCham && khongBiSanTran && !khopBienDo && Math.abs(de - cur) < cur * bd - dungSai;
  const chanBoiSan = !nguocHuong && muon !== null && san !== null && muon < san - 1;
  const chanBoiTran = !nguocHuong && muon !== null && tran !== null && muon > tran + 1;
  const gioiHan = [];
  if (lechCauHinh) {
    gioiHan.push(
      `Mức đổi lần này (${dinhDangPhanTram((de - cur) / cur, {dau: true})}) nhỏ hơn giới hạn hiện tại là tối đa ${dinhDangPhanTram(bd)} mỗi chu kỳ, vì đề xuất này được tính khi cấu hình còn khác. Cấu hình hiện tại sẽ áp dụng cho các đề xuất sau`,
    );
  }
  if (chanBoiBienDo) {
    gioiHan.push(`Mỗi chu kỳ giá chỉ được đổi tối đa ${dinhDangPhanTram(bd)} so với giá đang bán, nên lần này chỉ đổi tới ${vnd(de)}`);
  }
  if (chanBoiSan) gioiHan.push(`Giá sàn của khu là ${vnd(san)}, hệ thống không đề xuất thấp hơn nên giá không thể về tới ${vnd(muon)}`);
  if (chanBoiTran) gioiHan.push(`Giá trần của khu là ${vnd(tran)}, hệ thống không đề xuất cao hơn nên giá không thể lên tới ${vnd(muon)}`);
  if (nguocHuong) {
    dong.push({
      ma: 'LECH_SO_LIEU',
      nhan: 'Lưu ý',
      noiDung: `Đề xuất này ${de < cur ? 'giảm' : 'tăng'} giá, nhưng với số liệu và cấu hình hiện tại hệ thống sẽ tính giá ${muon < cur ? 'thấp hơn' : 'cao hơn'} giá đang bán (${vnd(muon)}). Đề xuất được tạo khi số liệu hoặc cấu hình còn khác, nên nên từ chối và chờ đề xuất mới thay vì duyệt.`,
    });
  } else if (muon !== null) {
    dong.push({
      ma: 'GIOI_HAN',
      nhan: 'Giới hạn đang áp dụng',
      noiDung: gioiHan.length > 0 ? `${gioiHan.join('. ')}.` : 'Không có giới hạn nào chặn thêm (chỉ làm tròn theo bước giá).',
    });
  }

  const doiText = Math.abs(doi) < 0.0005 ? 'giữ nguyên giá' : `${dinhDangPhanTram(doi, {dau: true})} so với giá đang bán`;
  const tiepTuc = lechCauHinh
    ? ' Các chu kỳ sau sẽ tính lại theo cấu hình hiện tại.'
    : chanBoiBienDo && !chanBoiSan && !chanBoiTran
    ? ' Nếu tình hình bán không đổi, các chu kỳ sau sẽ tiếp tục đổi theo hướng này.'
    : chanBoiSan || chanBoiTran
      ? ' Giá sẽ dừng ở giới hạn của khu.'
      : '';
  dong.push({ma: 'DE_XUAT', nhan: 'Đề xuất lần này', noiDung: `${vnd(de)} (${doiText}).${tiepTuc}`});
  return dong;
}
