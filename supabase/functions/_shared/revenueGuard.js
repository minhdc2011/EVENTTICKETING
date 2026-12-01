// Huyền / Module B2: RevenueGuard — bước 6 của engine, chạy SAU deadband.
// Hàm thuần, không gọi mạng. Đầu vào revenueContext = 1 dòng của RPC chi_so_doanh_thu (hợp đồng (2)).
//
//   q0 = vé dự kiến còn bán ở giá hiện tại p0
//   q1 = min(q0 · (p1/p0)^ε, vé còn trống)        (ε < 0: giảm giá thì bán thêm, nhưng không vượt số ghế)
//   doanh thu trước = R_chốt + p0·q0,  sau = R_chốt + p1·q1
// Giảm giá mà doanh thu sau < trước → bỏ qua đề xuất (mode 'CHAN') hoặc chỉ cảnh báo (mode 'CANH_BAO').

export const REVENUE_GUARD_VERSION = 'v1';
export const DEFAULT_ELASTICITY = -1.2;

const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
const finite = (v) => Number.isFinite(num(v));

function neutral(extra = {}) {
  return { allow: true, skipReason: null, warnings: [], revenueBefore: null, revenueAfter: null, ...extra };
}

/**
 * @param {{ currentPrice:number, proposedPrice:number|null, shouldPropose?:boolean }} proposal
 * @param {object|null} ctx dòng chi_so_doanh_thu
 * @param {{ mode?: 'CHAN'|'CANH_BAO', marketMarkup?: number }} [opts]
 */
export function evaluateRevenue(proposal, ctx, opts = {}) {
  const mode = opts.mode === 'CANH_BAO' ? 'CANH_BAO' : 'CHAN';
  const marketMarkup = finite(opts.marketMarkup) ? num(opts.marketMarkup) : 1.2;
  if (!proposal || proposal.shouldPropose === false || !finite(proposal.proposedPrice) || !finite(proposal.currentPrice)) {
    return neutral();
  }
  const p0 = num(proposal.currentPrice);
  const p1 = num(proposal.proposedPrice);
  if (!(p0 > 0) || !(p1 > 0) || !ctx) return neutral();

  const warnings = [];
  if (finite(ctx.gia_hoa_von) && p1 < num(ctx.gia_hoa_von)) warnings.push('DUOI_MUC_HOA_VON');
  if (finite(ctx.gia_tham_chieu_p75) && p1 > num(ctx.gia_tham_chieu_p75) * marketMarkup) warnings.push('CAO_HON_THI_TRUONG');
  if (ctx.co_bat_thuong === true) warnings.push('TIN_HIEU_CAU_BAT_THUONG');

  const q0 = num(ctx.ve_du_kien_con_lai);
  if (!finite(q0) || q0 < 0) return neutral({ warnings });
  const eps = finite(ctx.do_co_gian) && num(ctx.do_co_gian) < 0 ? num(ctx.do_co_gian) : DEFAULT_ELASTICITY;
  const cap = finite(ctx.ve_con_trong) ? Math.max(num(ctx.ve_con_trong), 0) : Infinity;
  const locked = finite(ctx.doanh_thu_da_chot) ? num(ctx.doanh_thu_da_chot) : 0;

  const q1 = Math.min(q0 * Math.pow(p1 / p0, eps), cap);
  const revenueBefore = Math.round(locked + p0 * Math.min(q0, cap));
  const revenueAfter = Math.round(locked + p1 * q1);

  const losesRevenue = p1 < p0 && revenueAfter < revenueBefore;
  if (losesRevenue && mode === 'CHAN') {
    return { allow: false, skipReason: 'GIAM_GIA_KHONG_BU_DOANH_THU', warnings, revenueBefore, revenueAfter };
  }
  if (losesRevenue) warnings.push('GIAM_GIA_KHONG_BU_DOANH_THU');
  return { allow: true, skipReason: null, warnings, revenueBefore, revenueAfter };
}

// ---------------------------------------------------------------------------
// Khớp nối với vòng định giá của Sprint 2 (pricingServiceCore.chayDinhGiaNgayLogic).
// Không có ngữ cảnh (chưa chạy migration, không có quyền, lỗi mạng) → trả nguyên số liệu/kết quả cũ.
// ---------------------------------------------------------------------------

/**
 * Thay số giữ chỗ / bán 6h thô bằng số đã lọc cầu giả (chỉ khi hàm (2) báo DA_LOC).
 * Trả bản sao; không sửa `row`.
 */
export function apDungCauSach(row, ctx) {
  if (!row || !ctx || ctx.trang_thai !== 'DA_LOC') return row;
  const giu = num(ctx.so_giu_sach);
  const ban6 = num(ctx.so_ban_6h_sach);
  const out = { ...row };
  if (Number.isFinite(giu) && giu >= 0) out.n_hold = giu;
  if (Number.isFinite(ban6) && ban6 >= 0) {
    out.so_ban_6h = ban6;
    out.v_actual = ban6 / 6;
  }
  return out;
}

/**
 * Bước 6: chạy evaluateRevenue trên kết quả engine và trả lại đúng hình dạng kết quả engine.
 * Bị chặn → shouldPropose = false, thêm lý do GIAM_GIA_KHONG_BU_DOANH_THU; cảnh báo được nối thêm.
 * Kết quả có thêm trường `doanhThu` = { truoc, sau } để hiển thị trên thẻ đề xuất.
 */
export function ketHopRevenueGuard(engine, ctx, opts = {}) {
  if (!engine || !ctx) return engine;
  const currentPrice = finite(opts.currentPrice) ? num(opts.currentPrice) : num(ctx.gia_hien_hanh);
  // Chống bot: cầu đang bị bot thổi phồng thì KHÔNG tăng giá ở chu kỳ này (tự giữ giá, không tạo đề xuất chờ duyệt).
  // Giảm giá không bị ảnh hưởng vì bot chỉ làm cầu trông cao hơn thật. Tín hiệu hết bất thường thì chu kỳ sau chạy lại bình thường.
  if (engine.shouldPropose && ctx.co_bat_thuong === true && finite(engine.proposedPrice) && finite(currentPrice)
      && num(engine.proposedPrice) > currentPrice) {
    return {
      ...engine,
      shouldPropose: false,
      skipReasons: [...engine.skipReasons, 'TAM_GIU_GIA_CAU_BAT_THUONG'],
      warnings: engine.warnings.includes('TIN_HIEU_CAU_BAT_THUONG') ? engine.warnings : [...engine.warnings, 'TIN_HIEU_CAU_BAT_THUONG'],
      doanhThu: null,
    };
  }
  const g = evaluateRevenue(
    { currentPrice, proposedPrice: engine.proposedPrice, shouldPropose: engine.shouldPropose },
    ctx,
    opts,
  );
  const skipReasons = g.allow ? engine.skipReasons : [...engine.skipReasons, g.skipReason];
  return {
    ...engine,
    shouldPropose: engine.shouldPropose && g.allow,
    skipReasons,
    warnings: [...engine.warnings, ...g.warnings.filter((w) => !engine.warnings.includes(w))],
    doanhThu: g.revenueBefore === null ? null : { truoc: g.revenueBefore, sau: g.revenueAfter },
  };
}

/**
 * Gọi chi_so_doanh_thu cho từng suất đang mở bán có trong `rows` (số liệu của lay_so_lieu_dinh_gia).
 * Trả Map<khu_vuc_id, dòng ngữ cảnh>. Lỗi ở một suất → bỏ qua suất đó (hành vi như Sprint 2).
 * @param {{ rpc: (fn: string, args: object) => PromiseLike<{ data: unknown, error: unknown }> }} client
 */
export async function layNguCanhDoanhThu(client, rows, onLoi = () => {}) {
  const map = new Map();
  if (!client || typeof client.rpc !== 'function' || !Array.isArray(rows)) return map;
  const suatIds = [...new Set(rows.filter((r) => r && r.dang_mo_ban).map((r) => r.suat_dien_id))];
  for (const id of suatIds) {
    try {
      const { data, error } = await client.rpc('chi_so_doanh_thu', { p_suat_dien_id: id });
      if (error) throw error;
      if (!Array.isArray(data)) continue;
      for (const d of data) if (d && d.phien_ban === REVENUE_GUARD_VERSION) map.set(d.khu_vuc_id, d);
    } catch (e) {
      onLoi(id, e);
    }
  }
  return map;
}
