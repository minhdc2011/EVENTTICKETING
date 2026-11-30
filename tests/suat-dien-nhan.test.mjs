import assert from 'node:assert/strict';
import test from 'node:test';
import {dinhDangGioSuat, nhanCacSuatDien, nhanTrangThaiSuat} from '../src/domain/suatDienNhan.js';

test('trạng thái suất dịch sang tiếng Việt, mã lạ giữ nguyên, rỗng thì rỗng', () => {
  assert.equal(nhanTrangThaiSuat('DANG_MO_BAN'), 'Đang mở bán');
  assert.equal(nhanTrangThaiSuat('BAN_NHAP'), 'Bản nháp');
  assert.equal(nhanTrangThaiSuat('MA_LA'), 'MA_LA');
  assert.equal(nhanTrangThaiSuat(null), '');
});

test('giờ suất hiển thị theo giờ Việt Nam; thiếu hoặc sai thì rỗng', () => {
  assert.equal(dinhDangGioSuat('2026-12-30T02:00:00Z'), '09:00 30/12/2026');
  assert.equal(dinhDangGioSuat(null), '');
  assert.equal(dinhDangGioSuat('khong-phai-ngay'), '');
});

test('nhanCacSuatDien: số thứ tự theo giờ bắt đầu, không theo mã suất, và không lộ mã nội bộ', () => {
  const rows = [
    {suat_dien_id: 19, thoi_gian_bat_dau: '2026-12-31T02:00:00Z', trang_thai_suat: 'DANG_MO_BAN'},
    {suat_dien_id: 18, thoi_gian_bat_dau: '2026-12-30T02:00:00Z', trang_thai_suat: 'DANG_MO_BAN'},
    {suat_dien_id: 18, thoi_gian_bat_dau: '2026-12-30T02:00:00Z', trang_thai_suat: 'DANG_MO_BAN'},
  ];
  const m = nhanCacSuatDien(rows);
  assert.equal(m.size, 2);
  assert.equal(m.get(18).nhan, 'Suất 1 · 09:00 30/12/2026 · Đang mở bán');
  assert.equal(m.get(19).nhan, 'Suất 2 · 09:00 31/12/2026 · Đang mở bán');
  assert.equal(m.get(19).nhanNgan, 'Suất 2 · 09:00 31/12/2026');
  assert.equal(m.get(18).tong, 2);
  for (const v of m.values()) assert.doesNotMatch(v.nhan, /#|DANG_MO_BAN/);
});

test('nhanCacSuatDien: suất thiếu giờ vẫn có nhãn, xếp sau suất có giờ; đầu vào rỗng trả map rỗng', () => {
  const m = nhanCacSuatDien([
    {suat_dien_id: 5, thoi_gian_bat_dau: null, trang_thai_suat: null},
    {suat_dien_id: 9, thoi_gian_bat_dau: '2026-12-30T02:00:00Z', trang_thai_suat: 'BAN_NHAP'},
  ]);
  assert.equal(m.get(9).nhan, 'Suất 1 · 09:00 30/12/2026 · Bản nháp');
  assert.equal(m.get(5).nhan, 'Suất 2');
  assert.equal(nhanCacSuatDien(undefined).size, 0);
});
