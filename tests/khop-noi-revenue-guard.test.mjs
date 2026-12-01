// Khớp nối Module B (Huyền) vào vòng định giá Sprint 2: pricingServiceCore.chayDinhGiaNgayLogic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chayDinhGiaNgayLogic } from '../src/domain/pricingServiceCore.js';

const ROW = { khu_vuc_id: 7, suat_dien_id: 3, quy_tac_gia_id: 70, dang_mo_ban: true, n_hold: 40, so_ban_6h: 12, v_actual: 2 };
const NGAY = '2026-12-01T00:00:00Z';

function taoIo(extra = {}) {
  const daTinh = [];
  const daLuu = [];
  const io = {
    hetHan: async () => ({ deXuatHetHan: [], soLuong: 0 }),
    docQuyTac: async () => [{ QuyTacGiaID: 70, NgayCapNhat: NGAY }],
    soLieu: async () => [ROW],
    tinh: (row) => {
      daTinh.push(row);
      return { shouldPropose: true, skipReasons: [], warnings: [], proposedPrice: 900_000,
        intermediate: { rawPrice: 900_000 }, alertType: 'BINH_THUONG' };
    },
    luuDeXuat: async (row, engine) => {
      daLuu.push(engine);
      return { ketQua: 'DA_LUU', deXuatId: 1, giaDeXuat: engine.proposedPrice, giaHienTai: 1_000_000, loaiCanhBao: 'BINH_THUONG' };
    },
    ...extra,
  };
  return { io, daTinh, daLuu };
}

const ctxGanHetCho = { khu_vuc_id: 7, phien_ban: 'v1', trang_thai: 'DA_LOC', so_giu_sach: 10, so_ban_6h_sach: 6,
  doanh_thu_da_chot: 0, ve_du_kien_con_lai: 100, ve_con_trong: 100, do_co_gian: -1.2, co_bat_thuong: true, gia_hien_hanh: 1_000_000 };

test('không có hook nguCanhDoanhThu → y hệt Sprint 2 (đề xuất được lưu, số thô vào engine)', async () => {
  const { io, daTinh, daLuu } = taoIo();
  const { theoKhu } = await chayDinhGiaNgayLogic(io, 1);
  assert.equal(theoKhu[0].ketQua, 'DA_LUU');
  assert.equal(daTinh[0].n_hold, 40);
  assert.equal(daLuu.length, 1);
});

test('hook ném lỗi (chưa chạy migration / không quyền) → vẫn chạy như Sprint 2', async () => {
  const { io } = taoIo({ nguCanhDoanhThu: async () => { throw new Error('PGRST202'); } });
  const { theoKhu } = await chayDinhGiaNgayLogic(io, 1);
  assert.equal(theoKhu[0].ketQua, 'DA_LUU');
});

test('có ngữ cảnh: engine nhận cầu sạch; giảm giá khi gần hết chỗ bị RevenueGuard chặn', async () => {
  const { io, daTinh, daLuu } = taoIo({ nguCanhDoanhThu: async () => new Map([[7, ctxGanHetCho]]) });
  const { theoKhu } = await chayDinhGiaNgayLogic(io, 1);
  assert.equal(daTinh[0].n_hold, 10);
  assert.equal(daTinh[0].v_actual, 1);
  assert.deepEqual(theoKhu[0], { khuVucId: 7, suatDienId: 3, ketQua: 'BO_QUA', lyDoBoQua: ['GIAM_GIA_KHONG_BU_DOANH_THU'] });
  assert.equal(daLuu.length, 0);
});

test('có ngữ cảnh nhưng còn nhiều ghế: đề xuất vẫn lưu, kèm doanh thu trước/sau và cảnh báo cầu bất thường', async () => {
  const { io, daLuu } = taoIo({ nguCanhDoanhThu: async () => new Map([[7, { ...ctxGanHetCho, ve_con_trong: 5000 }]]) });
  const { theoKhu } = await chayDinhGiaNgayLogic(io, 1);
  assert.equal(theoKhu[0].ketQua, 'DA_LUU');
  assert.ok(daLuu[0].doanhThu.sau > daLuu[0].doanhThu.truoc);
  assert.ok(daLuu[0].warnings.includes('TIN_HIEU_CAU_BAT_THUONG'));
});

test('cầu bất thường + engine đề xuất TĂNG giá → tự giữ giá, không lưu đề xuất (BTC không phải canh)', async () => {
  const { io, daLuu } = taoIo({
    tinh: () => ({ shouldPropose: true, skipReasons: [], warnings: [], proposedPrice: 1_100_000, intermediate: { rawPrice: 1_100_000 } }),
    nguCanhDoanhThu: async () => new Map([[7, { ...ctxGanHetCho, ve_con_trong: 5000 }]]),
  });
  const { theoKhu } = await chayDinhGiaNgayLogic(io, 1);
  assert.deepEqual(theoKhu[0].lyDoBoQua, ['TAM_GIU_GIA_CAU_BAT_THUONG']);
  assert.equal(daLuu.length, 0);
});

test('hết bất thường → tăng giá chạy lại bình thường', async () => {
  const { io, daLuu } = taoIo({
    tinh: () => ({ shouldPropose: true, skipReasons: [], warnings: [], proposedPrice: 1_100_000, intermediate: { rawPrice: 1_100_000 } }),
    nguCanhDoanhThu: async () => new Map([[7, { ...ctxGanHetCho, ve_con_trong: 5000, co_bat_thuong: false }]]),
  });
  const { theoKhu } = await chayDinhGiaNgayLogic(io, 1);
  assert.equal(theoKhu[0].ketQua, 'DA_LUU');
  assert.equal(daLuu.length, 1);
});
