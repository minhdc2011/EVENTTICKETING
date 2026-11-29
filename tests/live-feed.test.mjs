import assert from 'node:assert/strict';
import test from 'node:test';

import {soSanhSoLieu} from '../src/domain/liveFeed.js';

const khu = (over = {}) => ({
  khu_vuc_id: 1, suat_dien_id: 1, ten_khu_vuc: 'Demo VIP', n_total: 10, n_sold: 0, gia_hien_hanh: 500000, co_pending: false, ...over,
});

test('bán thêm vé được ghi kèm tiến độ', () => {
  const r = soSanhSoLieu([khu()], [khu({n_sold: 3})]);
  assert.equal(r.length, 1);
  assert.equal(r[0].loai, 'BAN');
  assert.match(r[0].text, /bán thêm 3 vé \(0 → 3 \/ 10\)/);
});

test('giá tăng và giảm có hướng và phần trăm', () => {
  const tang = soSanhSoLieu([khu()], [khu({gia_hien_hanh: 600000})]);
  assert.equal(tang[0].huong, 'TANG');
  assert.match(tang[0].text, /giá tăng 20%/);
  const giam = soSanhSoLieu([khu({gia_hien_hanh: 300000})], [khu({gia_hien_hanh: 240000})]);
  assert.equal(giam[0].huong, 'GIAM');
  assert.match(giam[0].text, /giá giảm 20%/);
});

test('có đề xuất mới chờ duyệt chỉ báo khi chuyển từ không sang có', () => {
  assert.equal(soSanhSoLieu([khu()], [khu({co_pending: true})])[0].loai, 'DE_XUAT');
  assert.equal(soSanhSoLieu([khu({co_pending: true})], [khu({co_pending: true})]).length, 0);
});

test('số vé đã bán giảm nghĩa là sự kiện vừa được đặt lại', () => {
  const r = soSanhSoLieu([khu({n_sold: 5})], [khu({n_sold: 0})]);
  assert.equal(r[0].loai, 'DAT_LAI');
});

test('nhiều thay đổi cùng lúc; khu mới xuất hiện hoặc dữ liệu thiếu thì bỏ qua', () => {
  const r = soSanhSoLieu([khu()], [khu({n_sold: 2, gia_hien_hanh: 560000}), khu({khu_vuc_id: 2, n_sold: 9})]);
  assert.deepEqual(r.map((x) => x.loai), ['BAN', 'GIA']);
  assert.deepEqual(soSanhSoLieu(null, [khu()]), []);
  assert.deepEqual(soSanhSoLieu([khu()], undefined), []);
  assert.deepEqual(soSanhSoLieu([khu({n_sold: null})], [khu({n_sold: 3})]), []);
});
