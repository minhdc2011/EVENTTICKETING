import assert from 'node:assert/strict';
import test from 'node:test';

import {dinhDangHoatDong, dinhDangNhatKy} from '../src/domain/activityLog.js';

const luc = '2026-11-30T05:00:00Z';

test('giữ chỗ và thanh toán nêu người (đã che), số vé và khu', () => {
  const g = dinhDangHoatDong({luc, loai: 'GIU_CHO', tenKhu: 'Demo VIP', soLuong: 2, nguoi: 'd***1@demo.vn'});
  assert.equal(g.text, 'd***1@demo.vn giữ chỗ 2 vé Demo VIP.');
  assert.equal(g.nhom, 'MUA');
  const t = dinhDangHoatDong({luc, loai: 'THANH_TOAN', tenKhu: 'Demo VIP', soLuong: 2, nguoi: 'd***1@demo.vn'});
  assert.equal(t.text, 'd***1@demo.vn thanh toán 2 vé Demo VIP.');
});

test('hết hạn, hủy giữ chỗ và khách ẩn danh', () => {
  assert.match(dinhDangHoatDong({luc, loai: 'HET_HAN_GIU_CHO', tenKhu: 'A', soLuong: 1, nguoi: 'Khach an danh'}).text, /Giữ chỗ của Khách ẩn danh \(1 vé A\) đã hết hạn/);
  assert.match(dinhDangHoatDong({luc, loai: 'HUY_GIU_CHO', tenKhu: 'A', soLuong: 3, nguoi: 'x***y@z.vn'}).text, /x\*\*\*y@z\.vn hủy giữ chỗ 3 vé A/);
});

test('đổi giá do hệ thống tự duyệt và do người duyệt', () => {
  const tu = dinhDangHoatDong({luc, loai: 'DOI_GIA', tenKhu: 'Demo VIP', giaCu: 500000, giaMoi: 600000, tuDong: true, nguoi: 'He thong'});
  assert.equal(tu.huong, 'TANG');
  assert.equal(tu.text, 'Giá Demo VIP tăng 20% (500.000 → 600.000 đ), hệ thống tự duyệt.');
  const tay = dinhDangHoatDong({luc, loai: 'DOI_GIA', tenKhu: 'Demo VIP', giaCu: 300000, giaMoi: 240000, tuDong: false, nguoi: 'o***r@demo.vn'});
  assert.equal(tay.huong, 'GIAM');
  assert.match(tay.text, /giảm 20% \(300\.000 → 240\.000 đ\), o\*\*\*r@demo\.vn duyệt/);
});

test('đề xuất mới kèm trạng thái', () => {
  const d = dinhDangHoatDong({luc, loai: 'DE_XUAT', tenKhu: 'Demo VIP', giaCu: 500000, giaMoi: 600000, trangThai: 'PENDING'});
  assert.equal(d.text, 'Hệ thống đề xuất giá Demo VIP: 500.000 → 600.000 đ (đang chờ duyệt).');
  assert.equal(dinhDangHoatDong({luc, loai: 'DE_XUAT', tenKhu: 'A', giaCu: 1, giaMoi: 2, trangThai: 'EXPIRED'}).text.endsWith('(đã hết hạn).'), true);
});

test('dữ liệu hỏng hoặc loại lạ thì bỏ qua, danh sách mới nhất trước', () => {
  assert.equal(dinhDangHoatDong(null), null);
  assert.equal(dinhDangHoatDong({loai: 'LA'}), null);
  assert.equal(dinhDangHoatDong({luc, loai: 'DOI_GIA', giaCu: 'x', giaMoi: 2}), null);
  const ds = dinhDangNhatKy([
    {luc: '2026-11-30T05:00:00Z', loai: 'GIU_CHO', tenKhu: 'A', soLuong: 1, nguoi: 'a'},
    {luc: '2026-11-30T05:05:00Z', loai: 'THANH_TOAN', tenKhu: 'A', soLuong: 1, nguoi: 'a'},
    {loai: 'LA'},
  ]);
  assert.equal(ds.length, 2);
  assert.equal(ds[0].loai, 'THANH_TOAN');
  assert.deepEqual(dinhDangNhatKy(undefined), []);
});
