import assert from 'node:assert/strict';
import test from 'node:test';
import {chayTimeLapse} from '../src/domain/timeLapse.js';
import {
  THU_RONG,
  chiSoOnDinh,
  chonMauThu,
  dangThu,
  dienThongSoThuVaoForm,
  kiemTraTruongThu,
  taoQuyTacThu,
} from '../src/domain/thuThongSo.js';

const LUU = {
  giaGoc: 1_000_000,
  giaSan: 700_000,
  giaTran: 1_500_000,
  buocNhay: 10_000,
  bienDo: 0.2,
  nguongThap: 0.3,
  nguongCao: 0.6,
  trongSoLapDay: 1,
  trongSoTocDo: 1,
  trongSoThoiGian: 1,
};
const chay = (quyTac, kichBan = 'cham') => chayTimeLapse({quyTac, nTotal: 400, gioMoBan: 24 * 20, kichBan, soNgay: 60});

test('chưa sửa gì thì không thử; chọn mẫu hoặc sửa một trường thì thử', () => {
  assert.equal(dangThu(THU_RONG), false);
  assert.equal(dangThu(chonMauThu('than_trong')), true);
  assert.equal(dangThu({mau: null, truong: {nguongCao: '0,7'}}), true);
  assert.deepEqual(chonMauThu('khong-co'), THU_RONG);
});

test('chọn mẫu: tốc độ đổi giá theo mẫu (5 / 10 / 20 %)', () => {
  assert.equal(chonMauThu('than_trong').truong.bienDoPhanTram, '5');
  assert.equal(chonMauThu('can_bang').truong.bienDoPhanTram, '10');
  assert.equal(chonMauThu('tich_cuc').truong.bienDoPhanTram, '20');
});

test('kiểm tra từng trường theo đơn vị BTC nhìn thấy (%, 0 đến 1, trọng số)', () => {
  assert.deepEqual(kiemTraTruongThu({}), {});
  assert.deepEqual(kiemTraTruongThu({bienDoPhanTram: '20', nguongThap: '0,3', trongSoLapDay: '0'}), {});
  assert.match(kiemTraTruongThu({bienDoPhanTram: '0'}).bienDoPhanTram, /lớn hơn 0% và không quá 100%/);
  assert.match(kiemTraTruongThu({bienDoPhanTram: '150'}).bienDoPhanTram, /không quá 100%/);
  assert.ok(kiemTraTruongThu({bienDoPhanTram: 'abc'}).bienDoPhanTram);
  assert.ok(kiemTraTruongThu({nguongCao: '1,5'}).nguongCao);
  assert.ok(kiemTraTruongThu({trongSoTocDo: '-1'}).trongSoTocDo);
  assert.ok(kiemTraTruongThu({trongSoThoiGian: '10'}).trongSoThoiGian);
});

test('quy tắc thử: trường chưa sửa giữ theo quy tắc đang lưu, trường đã sửa ghi đè', () => {
  const {quyTac, loi} = taoQuyTacThu(LUU, {mau: null, truong: {bienDoPhanTram: '5', trongSoTocDo: '0,5'}});
  assert.equal(loi, null);
  assert.equal(quyTac.bienDo, 0.05);
  assert.equal(quyTac.trongSoTocDo, 0.5);
  assert.equal(quyTac.trongSoLapDay, 1);
  assert.equal(quyTac.giaSan, 700_000);
  assert.equal(LUU.bienDo, 0.2, 'không sửa quy tắc đang lưu');
});

test('quy tắc thử theo mẫu: sàn, trần, bước giá và tốc độ tính theo giá gốc của chính khu', () => {
  const {quyTac} = taoQuyTacThu({...LUU, giaGoc: 2_000_000, giaSan: 1_000_000, giaTran: 3_000_000}, chonMauThu('can_bang'));
  assert.equal(quyTac.bienDo, 0.1);
  assert.equal(quyTac.giaSan, 1_500_000); // −25%
  assert.equal(quyTac.giaTran, 2_500_000); // +25%
  assert.equal(quyTac.buocNhay, 10_000);
});

test('bộ thông số không hợp lệ với khu thì có câu giải thích, không ném lỗi', () => {
  assert.match(taoQuyTacThu(LUU, {mau: null, truong: {nguongThap: '0,7'}}).loi, /Ngưỡng lấp đầy thấp phải nhỏ hơn/);
  assert.match(
    taoQuyTacThu(LUU, {mau: null, truong: {trongSoLapDay: '0', trongSoTocDo: '0', trongSoThoiGian: '0'}}).loi,
    /cùng bằng 0/,
  );
  assert.match(taoQuyTacThu({...LUU, giaGoc: null}, chonMauThu('than_trong')).loi, /giá gốc/);
});

test('mô phỏng với thông số thử cho đường giá khác, vẫn trong sàn–trần của khu', () => {
  const luu = chay(LUU);
  const thu = chay(taoQuyTacThu(LUU, {mau: null, truong: {bienDoPhanTram: '5'}}).quyTac);
  assert.equal(luu.ok && thu.ok, true);
  assert.notDeepEqual(thu.ngay.map((d) => d.giaSauDeXuat), luu.ngay.map((d) => d.giaSauDeXuat));
  for (const d of thu.ngay) assert.ok(d.giaSauDeXuat >= 700_000 && d.giaSauDeXuat <= 1_500_000);
});

test('chỉ số ổn định: biên độ nhỏ hơn thì mỗi bước đổi nhỏ hơn và dao động không lớn hơn', () => {
  const nhanh = chay(LUU);
  const cham = chay(taoQuyTacThu(LUU, {mau: null, truong: {bienDoPhanTram: '5'}}).quyTac);
  const a = chiSoOnDinh(nhanh, LUU);
  const b = chiSoOnDinh(cham, taoQuyTacThu(LUU, {mau: null, truong: {bienDoPhanTram: '5'}}).quyTac);
  // Làm tròn theo bước giá 10.000 đ có thể làm một bước vượt biên độ tới ~1% giá; đó là hành vi của engine (có cảnh báo).
  assert.ok(b.buocLonNhatPhanTram <= 6, `bước lớn nhất ${b.buocLonNhatPhanTram}`);
  assert.ok(a.buocLonNhatPhanTram <= 21);
  assert.ok(b.buocLonNhatPhanTram <= a.buocLonNhatPhanTram);
  for (const k of ['soLanDoiGia', 'daoDongPhanTram', 'giaCuoi', 'ngayChamSan', 'ngayChamTran']) assert.equal(typeof a[k], 'number');
  assert.equal(chiSoOnDinh({ok: false}, LUU), null);
  assert.equal(chiSoOnDinh(null, LUU), null);
});

test('chỉ số ổn định đếm đúng ngày chạm sàn khi bán chậm', () => {
  const q = {...LUU, bienDo: 1, giaSan: 900_000}; // sàn −10% nằm trong vùng công thức muốn khi bán chậm
  const kq = chay(q, 'cham');
  const s = chiSoOnDinh(kq, q);
  assert.ok(s.ngayChamSan > 0, 'bán chậm với tốc độ 100% phải chạm sàn');
  assert.equal(s.ngayChamTran, 0);
});

test('điền thông số thử vào biểu mẫu Cấu hình: chuỗi, không đụng trường chưa sửa, không sửa đối tượng gốc', () => {
  const form = {
    giaGoc: '1000000', giaSan: '700000', giaTran: '1500000', buocNhayGia: '10000', bienDoToiDa: '0.2',
    nguongLapDayThap: '0.3', nguongLapDayCao: '0.6', trongSoLapDay: '1', trongSoTocDoBan: '1', trongSoThoiGian: '1',
    trangThaiKichHoat: true,
  };
  const snap = JSON.stringify(form);
  const a = dienThongSoThuVaoForm(form, {mau: null, truong: {bienDoPhanTram: '7,5', nguongCao: '0,8', trongSoTocDo: '2'}});
  assert.equal(a.bienDoToiDa, '0.075');
  assert.equal(a.nguongLapDayCao, '0.8');
  assert.equal(a.trongSoTocDoBan, '2');
  assert.equal(a.giaSan, '700000');
  assert.equal(JSON.stringify(form), snap);
  const b = dienThongSoThuVaoForm(form, chonMauThu('than_trong'));
  assert.equal(b.bienDoToiDa, '0.05');
  assert.equal(b.giaSan, '850000'); // −15%
  assert.equal(b.giaTran, '1150000'); // +15%
  assert.equal(b.trangThaiKichHoat, true);
});
