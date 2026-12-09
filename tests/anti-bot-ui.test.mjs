import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CHE_DO_CHONG_BOT, chuanHoaBaoCao, nhanLyDo} from '../src/domain/antiBotReport.js';

const panel = readFileSync(new URL('../src/components/organizer-ui/OrganizerPricingPanel.tsx', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../src/components/organizer-ui/OrganizerAntiBot.tsx', import.meta.url), 'utf8');

test('ba chế độ khớp CSDL: TAT, GIAM_SAT, BAO_VE', () => {
  assert.deepEqual(CHE_DO_CHONG_BOT.map((c) => c.ma), ['TAT', 'GIAM_SAT', 'BAO_VE']);
});

test('lý do đặc trưng được dịch sang ngôn ngữ thường, lạ thì nói chung chung', () => {
  assert.equal(nhanLyDo('so_tk_cung_phien'), 'Nhiều tài khoản dùng chung một trình duyệt');
  assert.equal(nhanLyDo('khong_biet'), 'Hành vi bất thường');
});

test('chuẩn hóa báo cáo: sắp lý do theo số lượt, tính tỉ lệ, chịu dữ liệu thiếu', () => {
  const r = chuanHoaBaoCao({
    cheDo: 'GIAM_SAT', mohinh: 'CAU_GIA@v1', soLuotDaCham: 48, soLuotBiGanCo: 12, soVeBiGanCoDangGiu: 3,
    lyDoPhoBien: {so_giu_cho_24h: 4, so_tk_cung_phien: 9},
    luotNghiNgo: [{giuChoId: 'a', taiKhoan: 'b***@x.test', diem: '0.81', lyDo: [{dacTrung: 'so_giu_cho_24h'}], trangThai: 'RELEASED', luc: null}],
    cumTaiKhoanCungPhien: [{soTaiKhoan: 8, soVe: 5}], taiKhoanChamNguongTocDo: 8, khuCauBatThuong: [1, 2],
  });
  assert.equal(r.tyLeGanCo, 0.25);
  assert.equal(r.lyDoPhoBien[0].ma, 'so_tk_cung_phien');
  assert.equal(r.luotNghiNgo[0].diem, 0.81);
  assert.deepEqual(r.luotNghiNgo[0].lyDo, ['Giữ chỗ rất nhiều lần trong 24 giờ']);
  assert.equal(r.soKhuCauBatThuong, 2);
  const rong = chuanHoaBaoCao(null);
  assert.equal(rong.cheDo, 'TAT');
  assert.equal(rong.tyLeGanCo, 0);
  assert.deepEqual(rong.luotNghiNgo, []);
});

test('chế độ lạ từ máy chủ được coi là TAT', () => {
  assert.equal(chuanHoaBaoCao({cheDo: 'KHAC'}).cheDo, 'TAT');
});

test('tab Chống bot có trong mục điều hướng Studio BTC và chỉ dựng khi được chọn', () => {
  assert.match(panel, /view: 'chong-bot', nhan: 'Chống bot'/);
  assert.match(panel, /view === 'chong-bot' && <OrganizerAntiBot/);
});

test('giao diện nói rõ AI không tự chặn khách và dùng nhãn trường, không hiện email thật', () => {
  assert.match(ui, /AI không bao giờ tự chặn khách/);
  assert.match(ui, /htmlFor=\{`antibot-mode-/);
});

test('chuẩn hóa hai lần (service rồi component) vẫn giữ lý do, số lượt và số khu bất thường', () => {
  const raw = {
    cheDo: 'BAO_VE', soLuotDaCham: 96, soLuotBiGanCo: 40,
    lyDoPhoBien: {log_giay_tu_mo_ban: 40, so_tk_cung_phien: 38, log_tuoi_tk_gio: 35},
    luotNghiNgo: [{giuChoId: 'g1', taiKhoan: 'b***2@eventticketing.test', diem: 0.82,
      lyDo: [{dacTrung: 'log_giay_tu_mo_ban', dongGop: 1.2}, {dacTrung: 'so_tk_cung_phien', dongGop: 0.9}]}],
    khuCauBatThuong: [{khuVucId: 7}],
  };
  const motLan = chuanHoaBaoCao(raw);
  const haiLan = chuanHoaBaoCao(motLan);
  assert.deepEqual(haiLan, motLan);
  assert.deepEqual(haiLan.lyDoPhoBien.map((l) => [l.nhan, l.soLuot]), [
    ['Giữ chỗ ngay những giây đầu mở bán', 40],
    ['Nhiều tài khoản dùng chung một trình duyệt', 38],
    ['Tài khoản mới tạo', 35],
  ]);
  assert.deepEqual(haiLan.luotNghiNgo[0].lyDo, ['Giữ chỗ ngay những giây đầu mở bán', 'Nhiều tài khoản dùng chung một trình duyệt']);
  assert.equal(haiLan.soKhuCauBatThuong, 1);
});
