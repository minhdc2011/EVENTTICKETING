import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRevenue } from '../src/domain/revenueGuard.js';

const ctx = (o = {}) => ({ doanh_thu_da_chot: 0, ve_du_kien_con_lai: 100, ve_con_trong: 1000, do_co_gian: -1.2,
  co_bat_thuong: false, gia_hoa_von: null, gia_tham_chieu_p75: null, ...o });

test('không có ngữ cảnh doanh thu → hành vi y như Sprint 2 (allow, không cảnh báo)', () => {
  assert.deepEqual(evaluateRevenue({ currentPrice: 1e6, proposedPrice: 9e5 }, null),
    { allow: true, skipReason: null, warnings: [], revenueBefore: null, revenueAfter: null });
});

test('đề xuất bị engine bỏ qua → RevenueGuard không can thiệp', () => {
  assert.equal(evaluateRevenue({ currentPrice: 1e6, proposedPrice: null, shouldPropose: false }, ctx()).allow, true);
});

test('cầu co giãn và còn nhiều ghế: giảm 10% làm doanh thu tăng → cho qua', () => {
  const r = evaluateRevenue({ currentPrice: 1_000_000, proposedPrice: 900_000 }, ctx());
  assert.equal(r.allow, true);
  assert.ok(r.revenueAfter > r.revenueBefore);
});

test('gần hết ghế: giảm giá không bán thêm được → chặn GIAM_GIA_KHONG_BU_DOANH_THU', () => {
  const r = evaluateRevenue({ currentPrice: 1_000_000, proposedPrice: 900_000 }, ctx({ ve_con_trong: 100 }));
  assert.equal(r.allow, false);
  assert.equal(r.skipReason, 'GIAM_GIA_KHONG_BU_DOANH_THU');
  assert.equal(r.revenueBefore, 100_000_000);
  assert.equal(r.revenueAfter, 90_000_000);
});

test('cầu kém co giãn (ε = -0,5): giảm giá mất doanh thu → chặn; mode CANH_BAO chỉ cảnh báo', () => {
  const p = { currentPrice: 1_000_000, proposedPrice: 800_000 };
  assert.equal(evaluateRevenue(p, ctx({ do_co_gian: -0.5 })).allow, false);
  const w = evaluateRevenue(p, ctx({ do_co_gian: -0.5 }), { mode: 'CANH_BAO' });
  assert.equal(w.allow, true);
  assert.ok(w.warnings.includes('GIAM_GIA_KHONG_BU_DOANH_THU'));
});

test('tăng giá không bao giờ bị chặn bởi RevenueGuard (PriceGuard của engine lo trần)', () => {
  assert.equal(evaluateRevenue({ currentPrice: 1e6, proposedPrice: 1.2e6 }, ctx({ do_co_gian: -3 })).allow, true);
});

test('cảnh báo hoà vốn, vượt thị trường, cầu bất thường', () => {
  const r = evaluateRevenue({ currentPrice: 1_000_000, proposedPrice: 1_300_000 },
    ctx({ gia_hoa_von: 1_400_000, gia_tham_chieu_p75: 1_000_000, co_bat_thuong: true }));
  assert.deepEqual(r.warnings.sort(), ['CAO_HON_THI_TRUONG', 'DUOI_MUC_HOA_VON', 'TIN_HIEU_CAU_BAT_THUONG']);
});

test('ε thiếu hoặc dương → dùng mặc định -1,2; doanh thu đã chốt cộng vào cả hai vế', () => {
  const a = evaluateRevenue({ currentPrice: 100, proposedPrice: 90 }, ctx({ do_co_gian: null, doanh_thu_da_chot: 5000 }));
  const b = evaluateRevenue({ currentPrice: 100, proposedPrice: 90 }, ctx({ do_co_gian: 0.4, doanh_thu_da_chot: 5000 }));
  assert.deepEqual(a, b);
  assert.equal(a.revenueBefore, 5000 + 100 * 100);
});

// --- khớp nối với vòng định giá Sprint 2 ---
import { apDungCauSach, ketHopRevenueGuard, layNguCanhDoanhThu } from '../src/domain/revenueGuard.js';

const engineKq = (o = {}) => ({ shouldPropose: true, skipReasons: [], warnings: ['SAN_BANG_TRAN'], proposedPrice: 900_000,
  intermediate: { rawPrice: 880_000 }, alertType: 'BINH_THUONG', ...o });

test('apDungCauSach: chỉ thay số khi DA_LOC, không sửa dòng gốc', () => {
  const row = { n_hold: 10, so_ban_6h: 12, v_actual: 2, n_sold: 5 };
  assert.equal(apDungCauSach(row, null), row);
  assert.equal(apDungCauSach(row, { trang_thai: 'KHONG_LOC', so_giu_sach: 1 }), row);
  const sach = apDungCauSach(row, { trang_thai: 'DA_LOC', so_giu_sach: 4, so_ban_6h_sach: 6 });
  assert.deepEqual(sach, { n_hold: 4, so_ban_6h: 6, v_actual: 1, n_sold: 5 });
  assert.equal(row.n_hold, 10);
});

test('ketHopRevenueGuard: không ngữ cảnh → trả nguyên kết quả engine (bằng Sprint 2)', () => {
  const e = engineKq();
  assert.equal(ketHopRevenueGuard(e, null), e);
});

test('ketHopRevenueGuard: chặn → shouldPropose=false, thêm lý do, giữ cảnh báo cũ, có doanhThu', () => {
  const r = ketHopRevenueGuard(engineKq(), { ...ctx({ ve_con_trong: 100 }), gia_hien_hanh: 1_000_000 });
  assert.equal(r.shouldPropose, false);
  assert.deepEqual(r.skipReasons, ['GIAM_GIA_KHONG_BU_DOANH_THU']);
  assert.ok(r.warnings.includes('SAN_BANG_TRAN'));
  assert.deepEqual(r.doanhThu, { truoc: 100_000_000, sau: 90_000_000 });
  assert.equal(r.intermediate.rawPrice, 880_000);
});

test('ketHopRevenueGuard: engine đã bỏ qua (deadband) thì vẫn bỏ qua, không thêm lý do', () => {
  const r = ketHopRevenueGuard(engineKq({ shouldPropose: false, skipReasons: ['CHENH_LECH_DUOI_BUOC_NHAY'] }),
    { ...ctx({ ve_con_trong: 100 }), gia_hien_hanh: 1_000_000 });
  assert.deepEqual(r.skipReasons, ['CHENH_LECH_DUOI_BUOC_NHAY']);
});

test('layNguCanhDoanhThu: gọi 1 lần mỗi suất đang mở bán; lỗi 1 suất không làm hỏng suất khác', async () => {
  const goi = [];
  const client = { rpc: async (fn, args) => {
    goi.push([fn, args.p_suat_dien_id]);
    if (args.p_suat_dien_id === 2) return { data: null, error: { code: 'PGRST202', message: 'function not found' } };
    return { data: [{ khu_vuc_id: 11, phien_ban: 'v1' }, { khu_vuc_id: 12, phien_ban: 'v0' }], error: null };
  } };
  const loi = [];
  const m = await layNguCanhDoanhThu(client, [
    { suat_dien_id: 1, dang_mo_ban: true }, { suat_dien_id: 1, dang_mo_ban: true },
    { suat_dien_id: 2, dang_mo_ban: true }, { suat_dien_id: 3, dang_mo_ban: false }], (id) => loi.push(id));
  assert.deepEqual(goi, [['chi_so_doanh_thu', 1], ['chi_so_doanh_thu', 2]]);
  assert.deepEqual([...m.keys()], [11]);
  assert.deepEqual(loi, [2]);
});
