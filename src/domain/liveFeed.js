/**
 * So sánh hai lần đọc số liệu giá để tạo "diễn biến" cho Ban tổ chức theo dõi trực tiếp:
 * bán thêm vé, giá đổi, có đề xuất chờ duyệt, sự kiện vừa được đặt lại. Thuần logic, không đọc đồng hồ.
 */

const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const vnd = new Intl.NumberFormat('vi-VN');
const ten = (r) => r.ten_khu_vuc ?? r.ma_khu_vuc ?? `Khu #${r.khu_vuc_id}`;
const khoa = (r) => `${r.suat_dien_id}:${r.khu_vuc_id}`;

/**
 * @param {Array<Record<string, unknown>> | null | undefined} truoc
 * @param {Array<Record<string, unknown>> | null | undefined} sau
 * @returns {Array<{loai: 'BAN'|'GIA'|'DE_XUAT'|'DAT_LAI', khuVucId: number, huong: 'TANG'|'GIAM'|null, text: string}>}
 */
export function soSanhSoLieu(truoc, sau) {
  if (!Array.isArray(truoc) || !Array.isArray(sau)) return [];
  const cu = new Map(truoc.map((r) => [khoa(r), r]));
  const out = [];
  for (const r of sau) {
    const o = cu.get(khoa(r));
    if (!o) continue;
    const id = Number(r.khu_vuc_id);
    const banCu = so(o.n_sold);
    const banMoi = so(r.n_sold);
    const tong = so(r.n_total);
    if (banCu !== null && banMoi !== null && banMoi !== banCu) {
      if (banMoi < banCu) {
        out.push({loai: 'DAT_LAI', khuVucId: id, huong: null, text: `${ten(r)}: số vé đã bán về ${banMoi} (đã đặt lại).`});
      } else {
        out.push({
          loai: 'BAN',
          khuVucId: id,
          huong: null,
          text: `${ten(r)}: bán thêm ${banMoi - banCu} vé (${banCu} → ${banMoi}${tong !== null ? ` / ${tong}` : ''}).`,
        });
      }
    }
    const giaCu = so(o.gia_hien_hanh);
    const giaMoi = so(r.gia_hien_hanh);
    if (giaCu !== null && giaMoi !== null && giaMoi !== giaCu) {
      const p = giaCu > 0 ? Math.round(((giaMoi - giaCu) / giaCu) * 1000) / 10 : null;
      const huong = giaMoi > giaCu ? 'TANG' : 'GIAM';
      out.push({
        loai: 'GIA',
        khuVucId: id,
        huong,
        text: `${ten(r)}: giá ${huong === 'TANG' ? 'tăng' : 'giảm'}${p !== null ? ` ${String(Math.abs(p)).replace('.', ',')}%` : ''} (${vnd.format(giaCu)} → ${vnd.format(giaMoi)} đ).`,
      });
    }
    if (o.co_pending !== true && r.co_pending === true) {
      out.push({loai: 'DE_XUAT', khuVucId: id, huong: null, text: `${ten(r)}: có đề xuất giá mới chờ bạn duyệt.`});
    }
  }
  return out;
}
