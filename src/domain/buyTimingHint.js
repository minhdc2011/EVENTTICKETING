/**
 * Gợi ý "nên mua ngay hay có thể chờ" cho khán giả, dựa trên QUY TẮC ĐƠN GIẢN, không phải AI và không phải dự đoán.
 *
 * Chỉ dùng dữ liệu khán giả đã thấy: số vé còn lại, thời gian còn lại tới khi đóng bán và lần đổi giá gần nhất.
 * Áp lực giá là một quy tắc riêng, thô hơn công thức định giá: vé còn nhiều hay ít và còn bao lâu thì đóng bán.
 * KHÔNG dùng tốc độ bán hay cấu hình riêng của khu (khán giả không thấy các số đó). Vì vậy gợi ý nói "có xu hướng",
 * không hứa kết quả.
 */
const MS_GIO = 3_600_000;
const NGUONG_TANG = 0.08;
const NGUONG_GIAM = -0.05;
const CUA_SO_DOI_GIA_GIO = 24;
const IT_VE = 10;

const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const apLucLapDay = (r) => (r < 0.3 ? (-0.15 * (0.3 - r)) / 0.3 : r > 0.6 ? (0.3 * (r - 0.6)) / 0.4 : 0);

function apLucThoiGian(gio, r) {
  if (gio <= 72) return r >= 0.7 ? 0.08 : r < 0.4 ? -0.12 : 0;
  return gio <= 168 && r < 0.3 ? -0.05 : 0;
}

/**
 * @param {{tong: unknown, conLai: unknown, gioConLai: unknown, bienDong?: {giaCu: number, giaMoi: number, thoiGian: number} | null, now: number}} p
 * @returns {null | {muc: 'NEN_MUA_SOM' | 'ON_DINH' | 'CO_THE_CHO', tieuDe: string, lyDo: string[], apLuc: number}}
 */
export function goiYThoiDiemMua({tong, conLai, gioConLai, bienDong = null, now}) {
  const t = so(tong);
  const c = so(conLai);
  const h = so(gioConLai);
  if (t === null || c === null || h === null || !(t > 0) || c < 0 || c > t || h < 0) return null;
  if (c === 0) return null;

  const daBan = (t - c) / t;
  const apLuc = apLucLapDay(daBan) + apLucThoiGian(h, daBan);
  const lyDo = [];

  const phanTramConLai = Math.round((c / t) * 100);
  const gan = h <= 72;

  if (c <= IT_VE) lyDo.push(`Chỉ còn ${c} vé.`);
  else if (daBan >= 0.6) lyDo.push(`Đã bán ${Math.round(daBan * 100)}% số vé của khu này.`);
  else if (daBan < 0.3) lyDo.push(`Còn nhiều vé (${phanTramConLai}%).`);
  if (gan && daBan >= 0.7) lyDo.push('Sắp đóng bán và vé đã bán nhanh.');
  if (gan && daBan < 0.4) lyDo.push('Sắp đóng bán mà vé còn nhiều.');

  const tuoiDoiGia = bienDong ? (now - bienDong.thoiGian) / MS_GIO : null;
  const doiGanDay = bienDong && tuoiDoiGia !== null && tuoiDoiGia >= -0.02 && tuoiDoiGia <= CUA_SO_DOI_GIA_GIO;
  const vuaTang = Boolean(doiGanDay && bienDong.giaMoi > bienDong.giaCu);
  const vuaGiam = Boolean(doiGanDay && bienDong.giaMoi < bienDong.giaCu);
  if (vuaTang) lyDo.push('Giá vừa tăng trong 24 giờ qua.');
  if (vuaGiam) lyDo.push('Giá vừa giảm trong 24 giờ qua.');

  let muc = 'ON_DINH';
  if (apLuc >= NGUONG_TANG || c <= IT_VE || (vuaTang && apLuc > NGUONG_GIAM)) muc = 'NEN_MUA_SOM';
  else if (apLuc <= NGUONG_GIAM && !vuaTang) muc = 'CO_THE_CHO';

  const tieuDe =
    muc === 'NEN_MUA_SOM'
      ? 'Nên mua sớm'
      : muc === 'CO_THE_CHO'
        ? 'Có thể chờ'
        : 'Giá khá ổn định';
  if (lyDo.length === 0) lyDo.push('Số vé và thời gian còn lại chưa tạo áp lực lên giá.');
  return {muc, tieuDe, lyDo, apLuc};
}

export const LUU_Y_GOI_Y =
  'Gợi ý theo quy tắc đơn giản từ số vé còn lại và lần đổi giá gần nhất, không phải dự đoán hay lời hứa về giá.';
