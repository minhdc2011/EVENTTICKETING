import assert from 'node:assert/strict';
import test from 'node:test';

import {datCheDoThuNghiem, datLaiSuKienThuNghiem, deXuatTuDong, duyetDeXuatGia, moPhongNhuCau} from '../src/domain/mockPricing.js';
import {DEMO_KHU_IDS, DEMO_NGUOI_DUNG, DEMO_SU_KIEN_ID, khoiTaoDemoPricing} from '../src/domain/pricingMockDemo.js';

const NOW = '2026-11-30T10:00:00.000Z';
const owner = DEMO_NGUOI_DUNG;
const nguoiLa = {id: 'khong-phai-thanh-vien', loaiTaiKhoan: 'ORGANIZER'};
const [VIP] = DEMO_KHU_IDS;

const banDau = () => khoiTaoDemoPricing({}, NOW);

test('bật/tắt chế độ thử nghiệm: chỉ thành viên có quyền, cờ boolean', () => {
  const s = banDau();
  assert.equal(datCheDoThuNghiem(s, {suKienId: DEMO_SU_KIEN_ID, bat: false, nguoiDung: nguoiLa}, NOW).result.loi.status, 403);
  assert.equal(datCheDoThuNghiem(s, {suKienId: DEMO_SU_KIEN_ID, bat: 'yes', nguoiDung: owner}, NOW).result.loi.status, 422);
  assert.equal(datCheDoThuNghiem(s, {suKienId: 12345, bat: true, nguoiDung: owner}, NOW).result.loi.status, 403);
  const tat = datCheDoThuNghiem(s, {suKienId: DEMO_SU_KIEN_ID, bat: false, nguoiDung: owner}, NOW);
  assert.equal(tat.result.cheDoThuNghiem, false);
  assert.equal(tat.state.suKien[DEMO_SU_KIEN_ID].moPhong, false);
  // không mutate đầu vào
  assert.equal(s.suKien[DEMO_SU_KIEN_ID].moPhong, true);
});

test('đặt lại bị từ chối khi sự kiện chưa bật chế độ thử nghiệm (bảo vệ sự kiện thật)', () => {
  const tat = datCheDoThuNghiem(banDau(), {suKienId: DEMO_SU_KIEN_ID, bat: false, nguoiDung: owner}, NOW).state;
  const kq = datLaiSuKienThuNghiem(tat, {suKienId: DEMO_SU_KIEN_ID, nguoiDung: owner}, NOW);
  assert.equal(kq.result.ok, false);
  assert.equal(kq.result.loi.ma, 'SU_KIEN_KHONG_O_CHE_DO_THU_NGHIEM');
});

test('đặt lại: trả ghế về trống, hết hạn đề xuất, đưa giá về giá gốc, giữ nhật ký cũ', () => {
  let s = banDau();
  s = moPhongNhuCau(s, DEMO_SU_KIEN_ID, 'ban_nhanh', NOW).state;
  // khu Phổ thông còn ghế sau "bán nhanh"; khu VIP kín 100% nên giữ nguyên giá
  assert.deepEqual(deXuatTuDong(s, VIP, NOW).result.lyDoBoQua, ['HET_VE']);
  const dx = deXuatTuDong(s, DEMO_KHU_IDS[2], NOW);
  assert.equal(dx.result.ketQua, 'DA_LUU');
  s = dx.state;
  // giả lập giá đã đổi
  const gia = s.khuVuc[VIP].GiaVeNiemYet;
  s.khuVuc[VIP].GiaVeNiemYet = gia + 100000;
  const nhatKyTruoc = s.nhatKyGia.length;
  const daBanTruoc = s.ghe.filter((g) => DEMO_KHU_IDS.includes(g.KhuVucID) && g.TrangThai !== 'TRONG').length;
  assert.ok(daBanTruoc > 0);

  const kq = datLaiSuKienThuNghiem(s, {suKienId: DEMO_SU_KIEN_ID, nguoiDung: owner}, NOW);
  assert.equal(kq.result.ok, true);
  assert.equal(kq.result.gheDaTraVeTrong, daBanTruoc);
  assert.ok(kq.result.deXuatDaHetHan >= 1);
  assert.equal(kq.result.khuDuaVeGiaGoc, 1);
  assert.equal(kq.state.ghe.filter((g) => g.TrangThai !== 'TRONG').length, 0);
  assert.equal(kq.state.khuVuc[VIP].GiaVeNiemYet, kq.state.quyTacGia[VIP].GiaGoc);
  assert.equal(kq.state.deXuatGia.filter((d) => d.TrangThaiDuyet === 'PENDING').length, 0);
  assert.equal(kq.state.moPhongGhe.length, 0);
  // nhật ký bất biến: chỉ thêm, không xóa; dòng thêm là KHOI_TAO
  assert.equal(kq.state.nhatKyGia.length, nhatKyTruoc + 1);
  assert.equal(kq.state.nhatKyGia.at(-1).LoaiBienDong, 'KHOI_TAO');
  assert.equal(kq.state.nhatKyGia.at(-1).NguoiThucHienID, owner.id);
});

test('đặt lại không đụng sự kiện khác và người lạ không đặt lại được', () => {
  const s = banDau();
  const khac = structuredClone(s);
  khac.suKien[777] = {TrangThaiCongBo: 'CONG_KHAI', moPhong: true, ToChucID: s.suKien[DEMO_SU_KIEN_ID].ToChucID};
  khac.khuVuc[7001] = {SuKienID: 777, SuatDienID: 7771, GiaVeNiemYet: 100000, TongSoGhe: 1};
  khac.ghe.push({GheID: 7001001, KhuVucID: 7001, TrangThai: 'DA_BAN', NgayCapNhatTrangThai: NOW});
  const kq = datLaiSuKienThuNghiem(khac, {suKienId: DEMO_SU_KIEN_ID, nguoiDung: owner}, NOW);
  assert.equal(kq.state.ghe.find((g) => g.GheID === 7001001).TrangThai, 'DA_BAN');
  assert.equal(datLaiSuKienThuNghiem(s, {suKienId: DEMO_SU_KIEN_ID, nguoiDung: nguoiLa}, NOW).result.loi.status, 403);
});

test('khu hết vé: đề xuất tạo trước đó không duyệt được, giá giữ nguyên', () => {
  let s = banDau();
  const dx = deXuatTuDong(s, VIP, NOW);
  assert.equal(dx.result.ketQua, 'DA_LUU');
  s = dx.state;
  for (const g of s.ghe) if (g.KhuVucID === VIP) g.TrangThai = 'DA_BAN';
  const kq = duyetDeXuatGia(s, {deXuatId: dx.result.deXuatId, hanhDong: 'DUYET', nguoiDung: owner}, NOW);
  assert.equal(kq.result.ok, false);
  assert.equal(kq.result.loi.ma, 'KHU_HET_VE');
  assert.equal(kq.state.khuVuc[VIP].GiaVeNiemYet, s.khuVuc[VIP].GiaVeNiemYet);
});
