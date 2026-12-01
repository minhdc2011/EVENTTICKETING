// Huyền / Module A + B: chuẩn hóa dữ liệu RPC doanh thu cho giao diện BTC. Hàm thuần, không gọi mạng.
import { evaluateRevenue } from './revenueGuard.js';

/** Đọc số người dùng gõ: "8.000.000" -> 8000000, "2,5" -> 2.5, "2.5" -> 2.5. */
export const docSoNhap = (v) => {
  const raw = String(v ?? '').trim().replace(/[.\s](?=\d{3}(?!\d))/g, '').replace(',', '.');
  return raw === '' ? null : Number(raw);
};
const so = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function dinhDangTien(v) {
  const n = so(v);
  return n === null ? '—' : `${Math.round(n).toLocaleString('vi-VN')} đ`;
}

export function dinhDangTyLe(v, soLe = 1) {
  const n = so(v);
  return n === null ? '—' : `${(n * 100).toLocaleString('vi-VN', { maximumFractionDigits: soLe })}%`;
}

/** Tiền lớn viết gọn: 4.360.000.000 -> "4,36 tỷ"; 2.112.000 -> "2,11 triệu". */
export function dinhDangTienGon(v) {
  const n = so(v);
  if (n === null) return '—';
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`;
  if (a >= 1e6) return `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} triệu`;
  return dinhDangTien(n);
}

export const TRUONG_KE_HOACH = [
  { key: 'chiPhiCoDinh', nhan: 'Chi phí cố định (đ)', goiY: 'Thuê sân, cát-xê, sân khấu, âm thanh…', min: 0, max: 1e13, batBuoc: true },
  { key: 'chiPhiBienDoiMoiVe', nhan: 'Chi phí mỗi vé bán ra (đ)', goiY: 'Vòng tay, an ninh, phí cổng thanh toán…', min: 0, max: 1e9 },
  { key: 'phiNenTangPhanTram', nhan: 'Phí nền tảng (%)', goiY: '0–30', min: 0, max: 30 },
  { key: 'loiNhuanMucTieu', nhan: 'Lợi nhuận mục tiêu (đ)', goiY: 'Để 0 nếu chỉ cần hòa vốn', min: 0, max: 1e13 },
  { key: 'hangNgheSi', nhan: 'Mức độ nổi tiếng của nghệ sĩ (1–5)', goiY: '1: mới, 5: siêu sao', min: 1, max: 5, nguyen: true },
];

/** Kiểm tra form kế hoạch. Trả {ok, loi: {field: thông báo}, payload} (payload theo tên RPC cần). */
export function kiemTraKeHoach(form) {
  const loi = {};
  const payload = {};
  for (const t of TRUONG_KE_HOACH) {
    const n = docSoNhap(form?.[t.key]);
    if (n === null) {
      if (t.batBuoc) loi[t.key] = 'Bắt buộc nhập.';
      continue;
    }
    if (!Number.isFinite(n) || n < t.min || n > t.max || (t.nguyen && !Number.isInteger(n))) {
      loi[t.key] = t.nguyen ? `Nhập số nguyên từ ${t.min} đến ${t.max}.` : `Nhập số từ ${t.min.toLocaleString('vi-VN')} đến ${t.max.toLocaleString('vi-VN')}.`;
      continue;
    }
    payload[t.key] = n;
  }
  return { ok: Object.keys(loi).length === 0, loi, payload };
}

const NHAN_CANH_BAO_KE_HOACH = {
  KHONG_THE_HOA_VON_KE_CA_BAN_HET: 'Chi phí cố định lớn hơn doanh thu tối đa: bán hết vé vẫn lỗ ở mức giá hiện tại.',
  GIA_KHONG_BU_CHI_PHI_BIEN_DOI: 'Giá vé thấp hơn chi phí mỗi vé: bán càng nhiều càng lỗ.',
};
const NHAN_KICH_BAN = { BI_QUAN: 'Bi quan', CO_SO: 'Cơ sở', LAC_QUAN: 'Lạc quan' };

/** Chuẩn hóa tinh_kich_ban_doanh_thu. */
export function docKichBan(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  if (r.coKeHoach !== true) return { coKeHoach: false };
  return {
    coKeHoach: true,
    doCoGian: so(r.doCoGian),
    tyLeHoaVon: so(r.tyLeHoaVon),
    tyLeDatMucTieu: so(r.tyLeDatMucTieu),
    canhBao: r.canhBao ? NHAN_CANH_BAO_KE_HOACH[r.canhBao] ?? String(r.canhBao) : null,
    kichBan: (Array.isArray(r.kichBan) ? r.kichBan : []).map((k) => ({
      ma: String(k?.kichBan ?? ''),
      nhan: NHAN_KICH_BAN[k?.kichBan] ?? String(k?.kichBan ?? ''),
      heSo: so(k?.heSo),
      soVeBan: so(k?.soVeBan),
      doanhThuGop: so(k?.doanhThuGop),
      loiNhuan: so(k?.loiNhuan),
    })),
    khuVuc: (Array.isArray(r.khuVuc) ? r.khuVuc : []).map((z) => ({
      khuVucId: so(z?.khuVucId),
      soVe: so(z?.soVe),
      gia: so(z?.gia),
      p25: so(z?.p25),
      p50: so(z?.p50),
      p75: so(z?.p75),
      doTinCay: z?.doTinCay ?? 'THAP',
      tyLeLapDayDuBao: so(z?.tyLeLapDayDuBao),
      giaHoaVon: so(z?.giaHoaVon),
      duoiHoaVon: z?.duoiHoaVon === true,
    })),
  };
}

export const NHAN_DO_TIN_CAY = { CAO: 'Cao', TRUNG_BINH: 'Trung bình', THAP: 'Thấp (ít dữ liệu)' };

/** Chuẩn hóa tinh_gia_tham_chieu. */
export function docThamChieu(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    soMau: so(r.soMau) ?? 0,
    p25: so(r.p25),
    p50: so(r.p50),
    p75: so(r.p75),
    doTinCay: NHAN_DO_TIN_CAY[r.doTinCay] ?? NHAN_DO_TIN_CAY.THAP,
    langGieng: (Array.isArray(r.langGieng) ? r.langGieng : []).map((g) => ({
      ten: String(g?.ten ?? ''),
      hangVe: String(g?.hangVe ?? ''),
      gia: so(g?.gia),
      khoangCach: so(g?.khoangCach),
      nguon: typeof g?.nguon === 'string' && /^https?:\/\//.test(g.nguon) ? g.nguon : null,
    })),
  };
}

export const NHAN_NGUON_GOI_Y = { HOA_VON: 'Theo điểm hòa vốn', THI_TRUONG: 'Theo giá thị trường' };

/** Thử RevenueGuard cho một khu: ngữ cảnh = 1 dòng chi_so_doanh_thu, giaMoi = giá BTC muốn thử. */
const NHAN_CANH_BAO_RG = {
  DUOI_MUC_HOA_VON: 'Thấp hơn giá hòa vốn của khu',
  CAO_HON_THI_TRUONG: 'Cao hơn 1,2 lần giá P75 của thị trường',
  TIN_HIEU_CAU_BAT_THUONG: 'Cầu đang bất thường (nghi có bot)',
  GIAM_GIA_KHONG_BU_DOANH_THU: 'Giảm giá không bù được doanh thu',
};
export function thuRevenueGuard(ctx, giaMoi) {
  const p1 = so(docSoNhap(giaMoi));
  const p0 = so(ctx?.gia_hien_hanh);
  if (p1 === null || p1 <= 0) return { hopLe: false, loi: 'Nhập giá muốn thử (lớn hơn 0).' };
  if (p0 === null || p0 <= 0) return { hopLe: false, loi: 'Khu chưa có giá hiện hành.' };
  // Cầu bất thường + tăng giá: hệ thống tự giữ giá (giống vòng định giá thật).
  if (ctx?.co_bat_thuong === true && p1 > p0) {
    return {
      hopLe: true, choPhep: false, ketLuan: 'Hệ thống tự GIỮ GIÁ: cầu đang bất thường nên không tăng giá ở chu kỳ này.',
      truoc: null, sau: null, canhBao: [NHAN_CANH_BAO_RG.TIN_HIEU_CAU_BAT_THUONG],
    };
  }
  const g = evaluateRevenue({ currentPrice: p0, proposedPrice: p1, shouldPropose: true }, ctx);
  return {
    hopLe: true,
    choPhep: g.allow,
    ketLuan: g.allow
      ? (p1 < p0 ? 'Cho phép: giảm giá bán thêm đủ vé để bù doanh thu.' : 'Cho phép.')
      : 'CHẶN: giảm giá không bán thêm đủ vé để bù doanh thu (khu sắp hết chỗ hoặc cầu ít co giãn).',
    truoc: g.revenueBefore,
    sau: g.revenueAfter,
    canhBao: g.warnings.filter((w) => w !== 'GIAM_GIA_KHONG_BU_DOANH_THU').map((w) => NHAN_CANH_BAO_RG[w] ?? w),
  };
}

/** Thể loại sự kiện: đúng mã CHECK của SU_KIEN.TheLoai (kNN cộng 1,0 vào khoảng cách nếu khác thể loại). */
export const THE_LOAI_SU_KIEN = [
  { ma: 'AM_NHAC', nhan: 'Âm nhạc / concert' },
  { ma: 'SAN_KHAU', nhan: 'Sân khấu' },
  { ma: 'THE_THAO', nhan: 'Thể thao' },
  { ma: 'HOI_THAO', nhan: 'Hội thảo' },
  { ma: 'WORKSHOP', nhan: 'Workshop' },
  { ma: 'THAM_QUAN', nhan: 'Tham quan' },
  { ma: 'KHAC', nhan: 'Khác' },
];

export const TRUONG_THAM_CHIEU = [
  { key: 'tenSuKien', nhan: 'Tên sự kiện', kieu: 'chu' },
  { key: 'theLoai', nhan: 'Thể loại', kieu: 'chon' },
  { key: 'thanhPho', nhan: 'Thành phố', kieu: 'chu' },
  { key: 'ngayDienRa', nhan: 'Ngày diễn ra', kieu: 'ngay' },
  { key: 'sucChua', nhan: 'Sức chứa', kieu: 'so', min: 1, max: 1e6, nguyen: true },
  { key: 'hangNgheSi', nhan: 'Hạng nghệ sĩ (1–5)', kieu: 'so', min: 1, max: 5, nguyen: true },
  { key: 'tenHangVe', nhan: 'Tên hạng vé', kieu: 'chu' },
  { key: 'viTriHangVe', nhan: 'Vị trí hạng vé (0 rẻ nhất – 1 đắt nhất)', kieu: 'so', min: 0, max: 1 },
  { key: 'giaVe', nhan: 'Giá vé (đ)', kieu: 'so', min: 1, max: 1e9 },
  { key: 'nguonURL', nhan: 'Link nguồn (bài báo, trang bán vé)', kieu: 'url' },
];

/** Kiểm tra form thêm giá tham chiếu: mọi trường đều bắt buộc (CSDL NOT NULL), link phải http(s). */
export function kiemTraThamChieu(form) {
  const loi = {};
  const payload = {};
  for (const t of TRUONG_THAM_CHIEU) {
    const raw = String(form?.[t.key] ?? '').trim();
    if (raw === '') { loi[t.key] = 'Bắt buộc nhập.'; continue; }
    if (t.kieu === 'so') {
      const n = docSoNhap(raw);
      if (!Number.isFinite(n) || n < t.min || n > t.max || (t.nguyen && !Number.isInteger(n))) { loi[t.key] = `Nhập số từ ${t.min} đến ${t.max.toLocaleString('vi-VN')}.`; continue; }
      payload[t.key] = n;
    } else if (t.kieu === 'url') {
      if (!/^https?:\/\/\S+$/.test(raw)) { loi[t.key] = 'Link phải bắt đầu bằng http:// hoặc https://'; continue; }
      payload[t.key] = raw;
    } else if (t.kieu === 'chon') {
      if (!THE_LOAI_SU_KIEN.some((x) => x.ma === raw)) { loi[t.key] = 'Chọn thể loại.'; continue; }
      payload[t.key] = raw;
    } else if (t.kieu === 'ngay') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) { loi[t.key] = 'Chọn ngày.'; continue; }
      payload[t.key] = raw;
    } else {
      payload[t.key] = raw.slice(0, 255);
    }
  }
  return { ok: Object.keys(loi).length === 0, loi, payload };
}
