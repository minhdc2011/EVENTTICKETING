/**
 * Đánh giá nhanh "giá hiện tại có hợp lý không" cho Ban tổ chức, nói bằng số vé đã bán và giá hiện tại,
 * không nhắc tới công thức. Quy tắc đơn giản, dùng cùng mốc với engine (30% / 60% lấp đầy, 72 và 168 giờ)
 * nhưng chỉ để gợi ý đọc nhanh; quyết định cuối vẫn là đề xuất của hệ thống và Ban tổ chức duyệt.
 */

const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pct = (v) => `${Math.round(v * 100)}%`;

/**
 * @param {{nTotal: unknown, nSold: unknown, nHold?: unknown, giaHienHanh: unknown, giaGoc?: unknown, giaSan?: unknown,
 *   giaTran?: unknown, tRemGio?: unknown, coQuyTac?: boolean, kichHoat?: boolean, coPending?: boolean}} p
 * @returns {{daBan: number | null, conLai: number | null, tyLeBan: number | null, soVoiGoc: number | null,
 *   viTriKhung: number | null, muc: 'CHUA_BAT'|'HET_VE'|'CHO_DUYET'|'NEN_TANG'|'NEN_GIAM'|'HOP_LY'|'THIEU_SO_LIEU', nhanXet: string}}
 */
export function danhGiaGiaKhu(p) {
  const tong = so(p?.nTotal);
  const ban = so(p?.nSold);
  const giu = so(p?.nHold) ?? 0;
  const gia = so(p?.giaHienHanh);
  const goc = so(p?.giaGoc);
  const san = so(p?.giaSan);
  const tran = so(p?.giaTran);
  const gio = so(p?.tRemGio);

  const tyLeBan = tong !== null && tong > 0 && ban !== null ? (ban + 0.5 * giu) / tong : null;
  const conLai = tong !== null && ban !== null ? Math.max(0, tong - ban - giu) : null;
  const soVoiGoc = gia !== null && goc !== null && goc > 0 ? (gia - goc) / goc : null;
  const viTriKhung = gia !== null && san !== null && tran !== null && tran > san ? (gia - san) / (tran - san) : null;
  const base = {daBan: ban, conLai, tyLeBan, soVoiGoc, viTriKhung};

  if (tong === null || tong <= 0 || ban === null || gia === null) {
    return {...base, muc: 'THIEU_SO_LIEU', nhanXet: 'Chưa đủ số liệu để nhận xét.'};
  }
  if (!p.coQuyTac || p.kichHoat === false) {
    return {...base, muc: 'CHUA_BAT', nhanXet: 'Chưa bật giá động: giá đang cố định.'};
  }
  if (conLai === 0) return {...base, muc: 'HET_VE', nhanXet: 'Đã bán hết vé của khu này.'};
  if (p.coPending) {
    return {...base, muc: 'CHO_DUYET', nhanXet: 'Đang có đề xuất giá chờ bạn duyệt.'};
  }

  const r = tyLeBan ?? 0;
  const gocOk = goc !== null && goc > 0;
  if (r >= 0.6 && viTriKhung !== null && viTriKhung >= 0.9) {
    return {...base, muc: 'HOP_LY', nhanXet: `Bán tốt (${pct(r)}) và giá đã sát giá trần: hết dư địa tăng.`};
  }
  if (r >= 0.6 && gocOk && gia <= goc * 1.02) {
    return {...base, muc: 'NEN_TANG', nhanXet: `Bán tốt (${pct(r)}) mà giá chưa tăng: có thể nâng giá.`};
  }
  if (r < 0.3 && san !== null && gia <= san * 1.02) {
    return {...base, muc: 'HOP_LY', nhanXet: `Bán chậm (${pct(r)}) nhưng giá đã ở mức sàn.`};
  }
  if (r < 0.3 && gocOk && gia >= goc && gio !== null && gio <= 168) {
    return {...base, muc: 'NEN_GIAM', nhanXet: `Bán chậm (${pct(r)}) và chỉ còn ${Math.round(gio)} giờ: cân nhắc giảm giá.`};
  }
  if (r < 0.5 && viTriKhung !== null && viTriKhung >= 0.9) {
    return {...base, muc: 'NEN_GIAM', nhanXet: `Giá sát trần nhưng mới bán ${pct(r)}: giá có thể đang cao.`};
  }
  return {...base, muc: 'HOP_LY', nhanXet: 'Giá hợp lý với tình hình bán hiện tại.'};
}
