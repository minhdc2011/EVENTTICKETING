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
