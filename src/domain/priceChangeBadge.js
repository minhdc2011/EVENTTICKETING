/**
 * Chỉ báo biến động giá cho khán giả: "Tăng 10% · 25 phút trước".
 * Thuần logic, không gọi mạng, không đọc đồng hồ ngầm (thời điểm truyền vào).
 *
 * Nguồn: lần đổi giá gần nhất của từng khu (RPC lay_bien_dong_gia_cong_khai). Khán giả chỉ thấy hướng, mức đổi
 * và thời điểm; không thấy người duyệt, lý do nội bộ hay quy tắc.
 */

/** Chỉ báo hết hiệu lực sau ngần này giờ kể từ lần đổi, để không gắn "mới tăng" cho giá đã đứng yên lâu. */
export const HIEU_LUC_CHI_BAO_GIO = 72;

const MS_PHUT = 60_000;
const MS_GIO = 3_600_000;

const so = (v) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

const hai = (n) => String(n).padStart(2, '0');

/** Dòng từ RPC (snake_case) hoặc từ NHAT_KY_GIA mô phỏng (PascalCase) → dạng chung; hỏng thì null. */
export function chuanHoaBienDongCongKhai(row) {
  const r = row ?? {};
  const khuVucId = so(r.khu_vuc_id ?? r.KhuVucID);
  const giaCu = so(r.gia_cu ?? r.GiaCu);
  const giaMoi = so(r.gia_moi ?? r.GiaMoi);
  const t = Date.parse(String(r.thoi_gian_ap_dung ?? r.ThoiGianApDung ?? ''));
  if (khuVucId === null || giaCu === null || giaMoi === null || !(giaCu > 0) || !(giaMoi > 0) || !Number.isFinite(t)) {
    return null;
  }
  if (giaCu === giaMoi) return null;
  return {khuVucId, giaCu, giaMoi, thoiGian: t};
}

/** "25 phút trước", "3 giờ trước", còn lâu hơn thì "14:30 29/11". */
export function thoiGianDoiGia(thoiGian, now) {
  const khoang = now - thoiGian;
  if (khoang < MS_PHUT) return 'vừa xong';
  if (khoang < MS_GIO) return `${Math.floor(khoang / MS_PHUT)} phút trước`;
  if (khoang < 24 * MS_GIO) return `${Math.floor(khoang / MS_GIO)} giờ trước`;
  const d = new Date(thoiGian);
  return `${hai(d.getHours())}:${hai(d.getMinutes())} ${hai(d.getDate())}/${hai(d.getMonth() + 1)}`;
}

/**
 * Chỉ báo cho một khu, hoặc null khi không có gì đáng báo: chưa đổi, đã quá hiệu lực, hoặc giá đang bán
 * không còn là giá của lần đổi đó (đã có thay đổi khác không qua nhật ký).
 *
 * @param {{bienDong: ReturnType<typeof chuanHoaBienDongCongKhai> | null | undefined, giaHienHanh: unknown, now: number}} p
 */
export function chiBaoBienDongGia({bienDong, giaHienHanh, now}) {
  if (!bienDong) return null;
  const gia = so(giaHienHanh);
  if (gia === null || Math.abs(gia - bienDong.giaMoi) >= 1) return null;
  const tuoi = now - bienDong.thoiGian;
  if (tuoi < -MS_PHUT || tuoi > HIEU_LUC_CHI_BAO_GIO * MS_GIO) return null;
  const huong = bienDong.giaMoi > bienDong.giaCu ? 'TANG' : 'GIAM';
  const phanTram = (Math.abs(bienDong.giaMoi - bienDong.giaCu) / bienDong.giaCu) * 100;
  const lam = phanTram >= 10 ? Math.round(phanTram) : Math.round(phanTram * 10) / 10;
  const mucDoi = String(lam).replace('.', ',');
  const luc = thoiGianDoiGia(bienDong.thoiGian, now);
  return {
    huong,
    giaCu: bienDong.giaCu,
    phanTram: lam,
    thoiGianText: luc,
    nhanNgan: `${huong === 'TANG' ? 'Tăng' : 'Giảm'} ${mucDoi}%`,
    mota: `Giá ${huong === 'TANG' ? 'tăng' : 'giảm'} ${mucDoi}% so với mức trước, đổi ${luc}.`,
  };
}

/** Gom danh sách dòng thành bảng khuVucId → biến động; dòng hỏng bị bỏ, nhiều dòng cùng khu lấy dòng mới nhất. */
export function gomBienDongTheoKhu(rows) {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const b = chuanHoaBienDongCongKhai(row);
    if (!b) continue;
    const cu = map.get(b.khuVucId);
    if (!cu || b.thoiGian > cu.thoiGian) map.set(b.khuVucId, b);
  }
  return map;
}
