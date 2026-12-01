import test from 'node:test';
import assert from 'node:assert/strict';

import {
  chayDinhGiaNgayLogic,
  chuanHoaLoiRpc,
  formatLyDoDeXuat,
} from '../src/domain/pricingServiceCore.js';
import {dinhDangHoatDong} from '../src/domain/activityLog.js';
import {
  chuanHoaLoiGiuCho,
  laLoiGiuChoQuaNhanh,
  HoldRateLimitError,
} from '../src/domain/purchaseLimitError.js';
import {normalizeProposal} from '../src/components/organizer-ui/priceProposalsController.js';

test('formatLyDoDeXuat giữ tiền tố Sprint 2 và nối doanh thu + cảnh báo Module B khi có', () => {
  assert.equal(formatLyDoDeXuat({intermediate: {fillRate: 0.775}}), 'Đề xuất tự động (r=77.5%)');
  const full = formatLyDoDeXuat({
    intermediate: {fillRate: 0.45},
    doanhThu: {truoc: 100_000_000, sau: 112_500_000},
    warnings: ['DUOI_MUC_HOA_VON', 'TIN_HIEU_CAU_BAT_THUONG'],
  });
  assert.match(full, /^Đề xuất tự động \(r=45\.0%\)/);
  assert.match(full, /Doanh thu dự kiến: 100\.000\.000 → 112\.500\.000 đ/);
  assert.match(full, /Cảnh báo: Dưới mức hòa vốn, Cầu bất thường/);
});

test('chayDinhGiaNgayLogic gọi ghiTuGiuGia (best-effort) khi tự giữ giá do cầu bất thường', async () => {
  const logged = [];
  const io = {
    hetHan: async () => ({deXuatHetHan: [], soLuong: 0}),
    docQuyTac: async () => [{QuyTacGiaID: 70, NgayCapNhat: '2026-12-01T00:00:00Z'}],
    soLieu: async () => [
      {khu_vuc_id: 7, suat_dien_id: 3, quy_tac_gia_id: 70, dang_mo_ban: true, n_hold: 20, so_ban_6h: 10, v_actual: 2},
    ],
    tinh: () => ({
      shouldPropose: true,
      skipReasons: [],
      warnings: [],
      proposedPrice: 1_100_000,
      intermediate: {rawPrice: 1_100_000},
    }),
    nguCanhDoanhThu: async () =>
      new Map([
        [
          7,
          {
            khu_vuc_id: 7,
            phien_ban: 'v1',
            trang_thai: 'DA_LOC',
            so_giu_sach: 5,
            so_ban_6h_sach: 4,
            doanh_thu_da_chot: 0,
            ve_du_kien_con_lai: 100,
            ve_con_trong: 100,
            do_co_gian: -1.2,
            co_bat_thuong: true,
            gia_hien_hanh: 1_000_000,
          },
        ],
      ]),
    ghiTuGiuGia: async (row, _engine, maChan) => {
      logged.push({khuVucId: row.khu_vuc_id, maChan});
      throw new Error('giả lập lỗi mạng không làm hỏng chu kỳ');
    },
    luuDeXuat: async () => {
      throw new Error('không được lưu đề xuất khi tự giữ giá');
    },
  };
  const res = await chayDinhGiaNgayLogic(io, 1);
  assert.deepEqual(logged, [{khuVucId: 7, maChan: 'TAM_GIU_GIA_CAU_BAT_THUONG'}]);
  assert.deepEqual(res.theoKhu[0], {
    khuVucId: 7,
    suatDienId: 3,
    ketQua: 'BO_QUA',
    lyDoBoQua: ['TAM_GIU_GIA_CAU_BAT_THUONG'],
  });
});

test('chuanHoaLoiRpc chuẩn hóa TAM_DUNG_TU_DUYET_CAU_BAT_THUONG (P0001) thành 409 rõ nghĩa', () => {
  const err = chuanHoaLoiRpc({code: 'P0001', message: 'TAM_DUNG_TU_DUYET_CAU_BAT_THUONG'});
  assert.equal(err.status, 409);
  assert.equal(err.ma, 'TAM_DUNG_TU_DUYET_CAU_BAT_THUONG');
  assert.match(err.message, /cầu bất thường/i);
});

test('dinhDangHoatDong hiển thị dòng TU_GIU_GIA của Anti-Bot / RevenueGuard', () => {
  const dong = dinhDangHoatDong({
    loai: 'TU_GIU_GIA',
    luc: '2026-12-01T10:00:00Z',
    tenKhu: 'VIP A',
    maChan: 'TAM_GIU_GIA_CAU_BAT_THUONG',
    giaCu: 500_000,
    giaMoi: 550_000,
  });
  assert.ok(dong);
  assert.equal(dong.nhom, 'GIA');
  assert.match(dong.text, /VIP A/);
  assert.match(dong.text, /cầu bất thường/);
  assert.match(dong.text, /500\.000 đ/);
});

test('laLoiGiuChoQuaNhanh và chuanHoaLoiGiuCho nhận diện GIU_CHO_QUA_NHANH', () => {
  const raw = {code: 'P0001', message: 'GIU_CHO_QUA_NHANH', details: 'Toi da 6 luot giu cho trong 10 phut'};
  assert.equal(laLoiGiuChoQuaNhanh(raw), true);
  const norm = chuanHoaLoiGiuCho(raw);
  assert.ok(norm instanceof HoldRateLimitError);
  assert.equal(norm.status, 429);
  assert.match(norm.message, /Toi da 6 luot giu cho trong 10 phut/);
});

test('normalizeProposal tách doanhThuDuKien và cảnh báo Module B từ lyDo', () => {
  const view = normalizeProposal(
    {
      khuVucId: 1,
      suatDienId: 2,
      tenKhuVuc: 'VIP',
      giaHienHanh: 1_000_000,
      quyTac: {giaSan: 700_000, giaTran: 1_500_000},
    },
    {
      deXuatId: 10,
      giaHienTai: 1_000_000,
      giaDeXuat: 900_000,
      trangThai: 'PENDING',
      lyDo: 'Đề xuất tự động (r=40.0%) | Doanh thu dự kiến: 50.000.000 → 54.000.000 đ | Cảnh báo: Dưới mức hòa vốn',
    },
  );
  assert.equal(view.doanhThuDuKien, '50.000.000 → 54.000.000 đ');
  assert.ok(view.canhBao.some((c) => c.nhan === 'Dưới mức hòa vốn'));
});
