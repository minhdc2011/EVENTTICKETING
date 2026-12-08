/**
 * Tóm tắt một đề xuất giá bằng lời thường, cho người không rành công thức. Chỉ nêu những yếu tố thật sự đẩy giá
 * theo đúng chiều của đề xuất, nên không có lý do nào nói ngược với nút duyệt.
 */
function thoiGianConLai(tRem) {
  if (!Number.isFinite(tRem)) return null;
  return tRem >= 48 ? `khoảng ${Math.round(tRem / 24)} ngày` : `khoảng ${Math.max(1, Math.round(tRem))} giờ`;
}

function lyDo(yeuTo, {r, tocDoThucTe, tRem}) {
  const tang = yeuTo.huong === 'TANG';
  const phanTram = Number.isFinite(r) ? Math.round(r * 100) : null;
  if (yeuTo.ma === 'LAP_DAY') {
    if (tang) return `Đã bán khoảng ${phanTram}% số vé, vé sắp khan hiếm.`;
    return r === 0 ? 'Chưa có vé nào được mua.' : `Mới bán khoảng ${phanTram}% số vé, ít hơn mức nên có lúc này.`;
  }
  if (yeuTo.ma === 'TOC_DO') {
    if (tang) return 'Vé đang bán nhanh hơn dự tính.';
    return tocDoThucTe === 0 ? 'Mấy giờ gần đây không ai mua.' : 'Vé đang bán chậm hơn dự tính.';
  }
  const con = thoiGianConLai(tRem) ?? 'ít thời gian';
  return tang ? `Còn ${con} tới giờ diễn và vé đã bán được nhiều.` : `Còn ${con} tới giờ diễn mà vé còn nhiều.`;
}

/**
 * @returns {null | {huong: 'TANG' | 'GIAM', tieuDe: string, lyDo: string[]}}
 */
export function tomTatDeXuat({giaHienHanh, giaDeXuat, yeuTo = [], r = null, tocDoThucTe = null, tRem = null}) {
  if (!Number.isFinite(giaHienHanh) || !Number.isFinite(giaDeXuat) || giaHienHanh === giaDeXuat) return null;
  const huong = giaDeXuat > giaHienHanh ? 'TANG' : 'GIAM';
  const cungChieu = yeuTo.filter((y) => y.huong === huong).map((y) => lyDo(y, {r, tocDoThucTe, tRem}));
  return {
    huong,
    tieuDe: huong === 'TANG' ? 'Gợi ý tăng giá' : 'Gợi ý giảm giá',
    lyDo: cungChieu.length
      ? cungChieu
      : [huong === 'TANG'
        ? 'Giá đang bán thấp hơn mức phù hợp với tình hình bán, nên nâng dần lên.'
        : 'Giá đang bán cao hơn mức phù hợp với tình hình bán, nên hạ dần xuống.'],
  };
}
