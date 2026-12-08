/**
 * Logic thuần cho phần "hiểu giá" của Ban tổ chức: giải thích đề xuất giá, tác động doanh thu và
 * chuỗi biến động giá để vẽ biểu đồ. Không gọi mạng, không đọc đồng hồ (thời điểm truyền vào).
 *
 * Mọi công thức dùng lại hàm của pricingEngine.js để con số hiển thị khớp đúng engine.
 */
import {CUA_SO_TOC_DO_GIO, PRICING_DEFAULTS, buocVeMucTieu, giaTheoNhuCau, kyVongTheoDuongCong, phanTichNhuCau, tocDoLamMuot} from './pricingEngine.js';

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

/** Thang tối đa của thanh đóng góp: đóng góp từ 30% giá gốc trở lên thì thanh dài hết cỡ. */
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

function giaiThichLapDay(r, low, high, tinHieu) {
  if (tinHieu < 0) return `Mới lấp đầy ${dinhDangPhanTram(r)}, chậm hơn nhịp cần có ở giai đoạn này: vé còn nhiều nên kéo giá xuống.`;
  if (r > high) return `Đã lấp đầy ${dinhDangPhanTram(r)}, vượt ngưỡng ${dinhDangPhanTram(high)}: vé khan hiếm nên đẩy giá lên.`;
  if (r < low) return `Mới lấp đầy ${dinhDangPhanTram(r)}, vẫn kịp nhịp của giai đoạn đầu mở bán nên chưa kéo giá xuống.`;
  return `Lấp đầy ${dinhDangPhanTram(r)}, nằm trong vùng cân bằng ${dinhDangPhanTram(low)} đến ${dinhDangPhanTram(high)}.`;
}

function giaiThichTocDo(u, soBanCuaSo, tinHieu) {
  const mauNho = laSo(soBanCuaSo) && soBanCuaSo < 10 ? ` Mới có ${phanTram.format(soBanCuaSo)} vé trong ${CUA_SO_TOC_DO_GIO} giờ gần nhất nên ảnh hưởng được giảm bớt.` : '';
  if (Math.abs(u - 1) < 0.05) return 'Bán đúng tiến độ kỳ vọng.';
  if (u < 1 && tinHieu === 0) return 'Mới mở bán nên chưa coi là bán chậm.';
  if (u <= 0) return `Chưa bán được vé nào trong khoảng thời gian gần đây, chậm hơn dự tính.${mauNho}`;
  const lan = phanTram.format(u);
  if (u > 1) return `Bán nhanh gấp ${lan} lần kỳ vọng.${mauNho}`;
  return `Bán chỉ bằng ${lan} lần kỳ vọng, chậm hơn dự tính.${mauNho}`;
}

function giaiThichThoiGian(tRem, delta) {
  const gio = phanTram.format(tRem);
  if (delta > 0) return `Còn ${gio} giờ và vé đã bán được nhiều: phụ thu cận giờ.`;
  if (delta < 0) return `Còn ${gio} giờ mà vé còn nhiều: giảm để lấp chỗ trống.`;
  return `Còn ${gio} giờ, chưa tới mốc điều chỉnh theo thời gian.`;
}

/**
 * Tách giá mục tiêu thành đóng góp của ba yếu tố (tỷ lệ so với giá gốc), dùng đúng hàm phanTichNhuCau của engine.
 * Ba đóng góp cộng lại bằng mức chênh giữa giá mục tiêu và giá gốc. Thiếu khung giá (sàn/gốc/trần) thì không quy
 * ra phần trăm được.
 *
 * @param {{r?: unknown, u?: unknown, tRem?: unknown, tocDoThucTe?: unknown, tocDoKyVong?: unknown, gioDaMo?: unknown,
 *   tongGioBan?: unknown, duongCong?: number[] | null, giaGoc?: unknown, giaSan?: unknown, giaTran?: unknown, nguongThap?: unknown,
 *   nguongCao?: unknown, trongSoLapDay?: unknown, trongSoTocDo?: unknown, trongSoThoiGian?: unknown}} input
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
  const giaGoc = soHoacNull(i.giaGoc);
  const giaSan = soHoacNull(i.giaSan);
  const giaTran = soHoacNull(i.giaTran);
  const thucTe = soHoacNull(i.tocDoThucTe);
  // tocDoKyVong lưu trong đề xuất là tốc độ "bán đều"; quy về kỳ vọng theo đường cong tại thời điểm đề xuất như engine.
  const theoCong = kyVongTheoDuongCong(i.duongCong, soHoacNull(i.tocDoKyVong), soHoacNull(i.tongGioBan), soHoacNull(i.gioDaMo));
  const kyVong = theoCong.tocDo;
  const uHienThi = thucTe !== null && kyVong !== null && kyVong > 0 && i.duongCong ? thucTe / kyVong : u;

  const coMau = thucTe !== null && kyVong !== null && thucTe >= 0 && kyVong > 0;
  const nhuCau =
    r === null || tRem === null
      ? null
      : phanTichNhuCau({
          r,
          uSmoothed: coMau ? tocDoLamMuot(thucTe, kyVong) : uHienThi,
          hoursRemaining: tRem,
          hoursSinceOpen: soHoacNull(i.gioDaMo),
          saleHours: soHoacNull(i.tongGioBan),
          expectedProgress: theoCong.tienDo,
          lowFill: low,
          highFill: high,
          wFill: soHoacNull(i.trongSoLapDay) ?? PRICING_DEFAULTS.wFill,
          wVelocity: soHoacNull(i.trongSoTocDo) ?? PRICING_DEFAULTS.wVelocity,
          wTime: soHoacNull(i.trongSoThoiGian) ?? PRICING_DEFAULTS.wTime,
        });
  const coKhung = giaGoc !== null && giaGoc > 0 && giaSan !== null && giaTran !== null;
  const giaTho = nhuCau && coKhung && u !== null ? giaTheoNhuCau(nhuCau.demandIndex, giaSan, giaGoc, giaTran) : null;
  // Biên độ giá (tỷ lệ giá gốc) ứng với D = ±1 theo chiều của chỉ số nhu cầu hiện tại.
  const nuaKhung = nhuCau && coKhung ? (nhuCau.demandIndex >= 0 ? giaTran - giaGoc : giaGoc - giaSan) / giaGoc : null;

  const trongSo = {
    [MA_YEU_TO.LAP_DAY]: soHoacNull(i.trongSoLapDay),
    [MA_YEU_TO.TOC_DO]: soHoacNull(i.trongSoTocDo),
    [MA_YEU_TO.THOI_GIAN]: soHoacNull(i.trongSoThoiGian),
  };
  const muc = (ma, coDuLieu, phan, thieu, giaiThich) => {
    const delta = coDuLieu && nuaKhung !== null ? phan * nuaKhung : null;
    // Trọng số 0: yếu tố không góp vào giá, không được viết như thể nó đang kéo giá.
    const chu = trongSo[ma] === 0 ? 'Khu này đặt trọng số bằng 0 nên yếu tố này không ảnh hưởng tới giá.' : coDuLieu ? giaiThich() : thieu;
    return {ma, nhan: NHAN_YEU_TO[ma], delta, huong: huongCua(delta), giaiThich: chu};
  };
  const yeuTo = [
    muc(MA_YEU_TO.LAP_DAY, nhuCau !== null, nhuCau?.contributions.fill, 'Thiếu dữ liệu mức lấp đầy.', () =>
      giaiThichLapDay(r, low, high, nhuCau.fill)),
    muc(MA_YEU_TO.TOC_DO, nhuCau !== null && u !== null, nhuCau?.contributions.velocity, 'Chưa có số liệu tốc độ bán.', () =>
      giaiThichTocDo(uHienThi, coMau ? Math.round(thucTe * CUA_SO_TOC_DO_GIO) : null, nhuCau.velocity)),
    muc(MA_YEU_TO.THOI_GIAN, nhuCau !== null, nhuCau?.contributions.time, 'Thiếu dữ liệu thời gian còn lại.', () =>
      giaiThichThoiGian(tRem, nhuCau.time)),
  ];

  const duDuLieu = yeuTo.every((y) => y.delta !== null);
  const tong = duDuLieu ? yeuTo.reduce((s, y) => s + y.delta, 0) : null;
  return {yeuTo, tong, giaTho: duDuLieu ? giaTho : null, duDuLieu};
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
 * Bốn dòng giải thích đề xuất bằng ngôn ngữ BTC: giá đang bán → giá hệ thống muốn → vì sao chỉ đổi tới đó →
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
  // Engine chạy theo thứ tự: đi một nửa quãng tới giá mục tiêu → giới hạn biên độ → làm tròn → chặn sàn/trần.
  const buocDi = muon === null ? null : buocVeMucTieu(cur, muon, buoc ?? 0);
  const bienDoCham = buocDi !== null && bd !== null && bd > 0 && Math.abs(buocDi - cur) > cur * bd + 1;
  const sauBienDo = bienDoCham ? cur + Math.sign(buocDi - cur) * cur * bd : buocDi;
  const sanChanLanNay = sauBienDo !== null && san !== null && sauBienDo < san - 1;
  const tranChanLanNay = sauBienDo !== null && tran !== null && sauBienDo > tran + 1;
  const dungSai = Math.max(buoc ?? 0, cur * 0.005, 1);
  const khongBiSanTran = !sanChanLanNay && !tranChanLanNay;
  const khop = sauBienDo !== null && Math.abs(de - sauBienDo) <= dungSai;
  // Đề xuất đi NGƯỢC hướng với giá hệ thống tính ra lúc này (vd. đề xuất giảm nhưng số liệu hiện tại muốn tăng):
  // đề xuất được tạo khi số liệu hoặc cấu hình còn khác. Phải nói rõ thay vì dùng giới hạn để giải thích một mức giá
  // mà chính phần "muốn giá về" đang mâu thuẫn.
  const nguocHuong =
    muon !== null && Math.abs(muon - cur) > dungSai && Math.abs(de - cur) > dungSai && (de - cur) * (muon - cur) < 0;
  // Không khớp bước đi tính từ cấu hình hiện tại: đề xuất được tính khi số liệu/cấu hình còn khác.
  const lechCauHinh = !nguocHuong && muon !== null && khongBiSanTran && !khop;
  const chanBoiBienDo = !nguocHuong && bienDoCham && khongBiSanTran && khop;
  const diDan = !nguocHuong && !bienDoCham && muon !== null && khongBiSanTran && khop && Math.abs(muon - de) > dungSai;
  const chanBoiSan = !nguocHuong && sanChanLanNay;
  const chanBoiTran = !nguocHuong && tranChanLanNay;
  const gioiHan = [];
  if (lechCauHinh) {
    gioiHan.push(
      `Mức đổi lần này (${dinhDangPhanTram(doi, {dau: true})}) khác mức tính theo số liệu và cấu hình hiện tại, vì đề xuất này được tạo khi chúng còn khác. Các đề xuất sau sẽ tính theo hiện tại`,
    );
  }
  if (chanBoiBienDo) {
    gioiHan.push(`Mỗi chu kỳ giá chỉ được đổi tối đa ${dinhDangPhanTram(bd)} so với giá đang bán, nên lần này chỉ đổi tới ${vnd(de)}`);
  }
  if (diDan) gioiHan.push(`Giá được chỉnh từ từ, mỗi chu kỳ đi một nửa quãng đường tới mức hệ thống muốn, nên lần này đổi tới ${vnd(de)}`);
  if (chanBoiSan) gioiHan.push(`Giá sàn của khu là ${vnd(san)}, hệ thống không đề xuất thấp hơn`);
  if (chanBoiTran) gioiHan.push(`Giá trần của khu là ${vnd(tran)}, hệ thống không đề xuất cao hơn`);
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
    : chanBoiBienDo || diDan
      ? ' Nếu tình hình bán không đổi, các chu kỳ sau sẽ tiếp tục đổi theo hướng này.'
      : chanBoiSan || chanBoiTran
        ? ' Giá sẽ dừng ở giới hạn của khu.'
        : '';
  dong.push({ma: 'DE_XUAT', nhan: 'Đề xuất lần này', noiDung: `${vnd(de)} (${doiText}).${tiepTuc}`});
  return dong;
}
