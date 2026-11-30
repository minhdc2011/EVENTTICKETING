import assert from 'node:assert/strict';
import test from 'node:test';

import {MAU_THIET_LAP, buocGiaTheoGia, moTaMauDaDien, tinhMauThietLap} from '../src/domain/pricingPresets.js';
import {validatePricingForm} from '../src/components/organizer-ui/pricingFormLogic.js';

test('mọi mẫu với mọi mặt bằng giá đều qua kiểm tra biểu mẫu của máy chủ (sàn ≤ gốc ≤ trần, bước > 0, biên độ trong (0,1])', () => {
  for (const m of MAU_THIET_LAP) {
    for (const goc of [20_000, 150_000, 520_000, 800_000, 1_500_000, 4_500_000, 12_345_678]) {
      const v = tinhMauThietLap(m.ma, goc);
      assert.ok(v, `${m.ma}/${goc}`);
      const kq = validatePricingForm(v);
      assert.equal(kq.ok, true, `${m.ma}/${goc}: ${JSON.stringify(kq.errors)}`);
      assert.ok(Number(v.giaSan) <= goc && goc <= Number(v.giaTran), `${m.ma}/${goc}`);
      assert.ok(Number(v.giaSan) > 0);
    }
  }
});

test('mẫu Cân bằng với giá gốc 4.500.000: sàn 3.370.000, trần 5.630.000 theo bước 10.000, tối đa 10% mỗi lần', () => {
  const v = tinhMauThietLap('can_bang', 4_500_000);
  assert.equal(v.giaSan, '3370000');
  assert.equal(v.giaTran, '5630000');
  assert.equal(v.bienDoToiDa, '0.1');
  assert.equal(v.buocNhayGia, '10000');
  assert.equal(v.trangThaiKichHoat, true);
});

test('mẫu rộng dần: Thận trọng hẹp hơn Cân bằng hẹp hơn Tích cực', () => {
  const khung = (ma) => {
    const v = tinhMauThietLap(ma, 1_000_000);
    return Number(v.giaTran) - Number(v.giaSan);
  };
  assert.ok(khung('than_trong') < khung('can_bang'));
  assert.ok(khung('can_bang') < khung('tich_cuc'));
});

test('mã mẫu sai hoặc giá gốc không hợp lệ thì trả null', () => {
  assert.equal(tinhMauThietLap('khong-co', 1_000_000), null);
  assert.equal(tinhMauThietLap('can_bang', 0), null);
  assert.equal(tinhMauThietLap('can_bang', -5), null);
  assert.equal(tinhMauThietLap('can_bang', 'abc'), null);
  assert.equal(tinhMauThietLap('can_bang', null), null);
});

test('bước giá theo mặt bằng giá và câu tóm tắt', () => {
  assert.equal(buocGiaTheoGia(2_000_000), 10_000);
  assert.equal(buocGiaTheoGia(300_000), 5_000);
  assert.equal(buocGiaTheoGia(50_000), 1_000);
  const v = tinhMauThietLap('than_trong', 1_000_000);
  assert.match(moTaMauDaDien('than_trong', v), /Đã điền mẫu Thận trọng: giá nằm trong 850\.000 – 1\.150\.000 đ, mỗi lần đổi tối đa 5%/);
  assert.equal(moTaMauDaDien('sai', v), '');
});

test('biên độ nhập theo phần trăm: đổi qua lại với dạng thập phân, không hợp lệ thì null', async () => {
  const {bienDoSangPhanTram, phanTramSangBienDo} = await import('../src/domain/pricingPresets.js');
  assert.equal(bienDoSangPhanTram('0.2'), '20');
  assert.equal(bienDoSangPhanTram(1), '100');
  assert.equal(bienDoSangPhanTram('abc'), '');
  assert.equal(phanTramSangBienDo('20'), '0.2');
  assert.equal(phanTramSangBienDo('12,5'), '0.125');
  assert.equal(phanTramSangBienDo('100'), '1');
  assert.equal(phanTramSangBienDo(''), null);
  assert.equal(phanTramSangBienDo('x'), null);
});

test('tomTatKhungGia: khung mặc định 70%–150% đủ rộng; khung 85%–115% và bộ Cân bằng báo hẹp hơn công thức', async () => {
  const {tomTatKhungGia, KHUNG_MAC_DINH} = await import('../src/domain/pricingPresets.js');
  assert.deepEqual(KHUNG_MAC_DINH, {sanPhanTram: 30, tranPhanTram: 50, bienDo: 0.2});
  const rong = tomTatKhungGia({giaGoc: 1_800_000, giaSan: 1_260_000, giaTran: 2_700_000, bienDo: 0.2});
  assert.equal(rong.hepHon, false);
  assert.match(rong.khung, /thường muốn giảm tới 25%.*tăng tới 50%.*cho phép giảm 30% và tăng 50%.*Khung đủ rộng/);
  assert.match(rong.tocDo, /tối đa 20% so với giá đang bán/);
  const hep = tomTatKhungGia({giaGoc: 1_800_000, giaSan: 1_530_000, giaTran: 2_070_000, bienDo: 0.05});
  assert.equal(hep.hepHon, true);
  assert.match(hep.khung, /cho phép giảm 15% và tăng 15%.*Khung hẹp hơn mức đó/);
  const canBang = tomTatKhungGia({giaGoc: 100, giaSan: 75, giaTran: 125, bienDo: 0.1});
  assert.equal(canBang.hepHon, true);
  const khongGioiHan = tomTatKhungGia({giaGoc: 100, giaSan: 70, giaTran: 150, bienDo: 1});
  assert.match(khongGioiHan.tocDo, /Không giới hạn tốc độ/);
  assert.equal(tomTatKhungGia({giaGoc: 0, giaSan: 1, giaTran: 2}), null);
  assert.equal(tomTatKhungGia({giaGoc: 100, giaSan: 120, giaTran: 150}), null);
});

test('màn Cấu hình: sàn/trần là ô chính, tốc độ đổi giá nhập theo % ở phần nâng cao, mặc định 70%–150% và 20%', async () => {
  const {readFile} = await import('node:fs/promises');
  const cfg = await readFile('src/components/organizer-ui/OrganizerPricingConfig.tsx', 'utf8');
  assert.match(cfg, /\['giaGoc', 'giaSan', 'giaTran'\]\.includes\(f\.key\)/);
  assert.match(cfg, /Giá thấp nhất bạn chấp nhận bán \(sàn\)/);
  assert.match(cfg, /Tốc độ đổi giá tối đa mỗi lần \(%\)/);
  assert.match(cfg, /Không giới hạn tốc độ \(100%\)/);
  assert.match(cfg, /data-od-id="pricing-khung-tom-tat"/);
  assert.doesNotMatch(cfg, /0,1 = 10%/);
  assert.match(cfg, /Thiết lập nhanh theo giá gốc \(tùy chọn\)/);
  const ctl = await readFile('src/components/organizer-ui/pricingPanelController.js', 'utf8');
  assert.match(ctl, /base \* 0\.7 \* 100/);
  assert.match(ctl, /base \* 1\.5 \* 100/);
  assert.match(ctl, /bienDoToiDa: '0\.2'/);
});
