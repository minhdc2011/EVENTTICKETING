import test from 'node:test';
import assert from 'node:assert/strict';
import { kiemTraKeHoach, docKichBan, docThamChieu, thuRevenueGuard, dinhDangTienGon, dinhDangTien } from '../src/domain/doanhThuView.js';

test('form kế hoạch: bắt buộc chi phí cố định, kiểm khoảng, chấp nhận dấu chấm ngăn nghìn', () => {
  assert.deepEqual(kiemTraKeHoach({ chiPhiCoDinh: '' }).loi, { chiPhiCoDinh: 'Bắt buộc nhập.' });
  const ok = kiemTraKeHoach({ chiPhiCoDinh: '8.000.000.000', phiNenTangPhanTram: '5', hangNgheSi: '3' });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.payload, { chiPhiCoDinh: 8e9, phiNenTangPhanTram: 5, hangNgheSi: 3 });
  assert.equal(kiemTraKeHoach({ chiPhiCoDinh: '1', phiNenTangPhanTram: '40' }).ok, false);
  assert.equal(kiemTraKeHoach({ chiPhiCoDinh: '1', hangNgheSi: '2,5' }).ok, false);
});

test('kịch bản doanh thu: nhãn tiếng Việt, cảnh báo dễ hiểu; chưa có kế hoạch → coKeHoach false', () => {
  assert.deepEqual(docKichBan({ coKeHoach: false }), { coKeHoach: false });
  const k = docKichBan({ coKeHoach: true, tyLeHoaVon: 0.5195, canhBao: 'KHONG_THE_HOA_VON_KE_CA_BAN_HET',
    kichBan: [{ kichBan: 'BI_QUAN', heSo: 0.7, soVeBan: 8187, loiNhuan: 649090000 }], khuVuc: [{ khuVucId: 1, doTinCay: 'CAO' }] });
  assert.equal(k.kichBan[0].nhan, 'Bi quan');
  assert.match(k.canhBao, /bán hết vé vẫn lỗ/);
  assert.equal(dinhDangTienGon(4_360_000_000), '4,36 tỷ');
  assert.equal(dinhDangTien(null), '—');
});

test('tham chiếu: bỏ link không phải http(s)', () => {
  const t = docThamChieu({ soMau: 2, doTinCay: 'CAO', langGieng: [{ ten: 'A', nguon: 'https://x.vn' }, { ten: 'B', nguon: 'javascript:alert(1)' }] });
  assert.equal(t.doTinCay, 'Cao');
  assert.deepEqual(t.langGieng.map((g) => g.nguon), ['https://x.vn', null]);
});

test('thử RevenueGuard: gần hết chỗ thì chặn giảm giá; cầu bất thường thì giữ giá khi muốn tăng', () => {
  const ctx = { gia_hien_hanh: 1_000_000, ve_du_kien_con_lai: 100, ve_con_trong: 100, do_co_gian: -1.2, doanh_thu_da_chot: 0, co_bat_thuong: false };
  const chan = thuRevenueGuard(ctx, '900.000');
  assert.equal(chan.choPhep, false);
  assert.equal(chan.truoc, 100_000_000);
  assert.equal(thuRevenueGuard({ ...ctx, ve_con_trong: 5000 }, 900000).choPhep, true);
  const giu = thuRevenueGuard({ ...ctx, co_bat_thuong: true }, 1_100_000);
  assert.equal(giu.choPhep, false);
  assert.match(giu.ketLuan, /GIỮ GIÁ/);
  assert.equal(thuRevenueGuard(ctx, '').hopLe, false);
});

test('form tham chiếu: bắt buộc đủ trường, link http(s), giá có dấu chấm ngăn nghìn', async () => {
  const { kiemTraThamChieu } = await import('../src/domain/doanhThuView.js');
  const day = { tenSuKien: 'X', theLoai: 'AM_NHAC', thanhPho: 'Hà Nội', ngayDienRa: '2025-11-08', sucChua: '40000',
    hangNgheSi: '5', tenHangVe: 'VIP', viTriHangVe: '1', giaVe: '8.000.000', nguonURL: 'https://vnexpress.net/a' };
  const ok = kiemTraThamChieu(day);
  assert.equal(ok.ok, true);
  assert.equal(ok.payload.giaVe, 8_000_000);
  assert.equal(ok.payload.viTriHangVe, 1);
  assert.equal(kiemTraThamChieu({ ...day, viTriHangVe: '0,5' }).payload.viTriHangVe, 0.5);
  assert.ok(kiemTraThamChieu({ ...day, nguonURL: 'ftp://x' }).loi.nguonURL);
  assert.ok(kiemTraThamChieu({ ...day, tenSuKien: ' ' }).loi.tenSuKien);
});

test('đọc số gõ tay: dấu chấm ngăn nghìn và dấu thập phân', async () => {
  const { docSoNhap, kiemTraKeHoach } = await import('../src/domain/doanhThuView.js');
  assert.equal(docSoNhap('8.000.000.000'), 8e9);
  assert.equal(docSoNhap('2.5'), 2.5);
  assert.equal(docSoNhap('2,5'), 2.5);
  assert.equal(docSoNhap(' '), null);
  assert.equal(kiemTraKeHoach({ chiPhiCoDinh: '1', phiNenTangPhanTram: '2.5' }).payload.phiNenTangPhanTram, 2.5);
});

test('form tham chiếu: thể loại phải là mã của SU_KIEN.TheLoai', async () => {
  const { kiemTraThamChieu, THE_LOAI_SU_KIEN } = await import('../src/domain/doanhThuView.js');
  assert.deepEqual(THE_LOAI_SU_KIEN.map((x) => x.ma), ['AM_NHAC', 'SAN_KHAU', 'THE_THAO', 'HOI_THAO', 'WORKSHOP', 'THAM_QUAN', 'KHAC']);
  assert.equal(kiemTraThamChieu({ theLoai: 'CONCERT' }).loi.theLoai, 'Chọn thể loại.');
  assert.equal(kiemTraThamChieu({ theLoai: 'AM_NHAC' }).loi.theLoai, undefined);
});
