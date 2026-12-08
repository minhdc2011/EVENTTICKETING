import assert from 'node:assert/strict';
import test from 'node:test';

import {KICH_BAN_TIME_LAPSE, SO_NGAY_TOI_DA, chayTimeLapse} from '../src/domain/timeLapse.js';
import {computePriceProposal} from '../src/domain/pricingEngine.js';
import {taoDuongCong} from '../src/domain/duongCongBan.js';

const QUY_TAC = {
  giaGoc: 500_000, giaSan: 350_000, giaTran: 750_000, buocNhay: 5000, bienDo: 0.2, nguongThap: 0.1, nguongCao: 0.5,
  trongSoLapDay: 1, trongSoTocDo: 1, trongSoThoiGian: 1,
};
const chay = (kichBan, ex = {}) => chayTimeLapse({quyTac: QUY_TAC, nTotal: 100, gioMoBan: 14 * 24, kichBan, soNgay: 14, ...ex});

test('xác định: cùng đầu vào cho cùng kết quả', () => {
  assert.deepEqual(chay('nhanh'), chay('nhanh'));
});

test('bán nhanh thì giá tăng và bán hết trước hạn; bán chậm thì giá giảm và còn ế', () => {
  const nhanh = chay('nhanh');
  assert.equal(nhanh.ok, true);
  assert.equal(nhanh.tongKet.daBan, 100);
  assert.ok(nhanh.tongKet.giaCuoiNeuDuyet > QUY_TAC.giaGoc);
  const cham = chay('cham');
  assert.ok(cham.tongKet.daBan < 100);
  assert.ok(cham.tongKet.giaCuoiNeuDuyet < QUY_TAC.giaGoc);
  assert.ok(cham.tongKet.tyLeLapDay < 0.5);
});

test('hai đường giá bán cùng số vé; đường không duyệt luôn giữ giá gốc', () => {
  for (const k of KICH_BAN_TIME_LAPSE) {
    const r = chay(k.ma);
    assert.ok(r.ngay.every((d) => d.giaNeuKhongDuyet === QUY_TAC.giaGoc));
    assert.equal(r.tongKet.doanhThuNeuKhongDuyet, r.tongKet.daBan * QUY_TAC.giaGoc);
    assert.ok(r.ngay.every((d) => d.daBan <= 100));
    for (let i = 1; i < r.ngay.length; i += 1) assert.ok(r.ngay[i].daBan >= r.ngay[i - 1].daBan, 'tích lũy không giảm');
  }
});

test('giá luôn nằm trong sàn–trần và mỗi bước đổi không vượt biên độ', () => {
  for (const k of KICH_BAN_TIME_LAPSE) {
    const r = chay(k.ma);
    let truoc = QUY_TAC.giaGoc;
    for (const d of r.ngay) {
      assert.ok(d.giaSauDeXuat >= QUY_TAC.giaSan && d.giaSauDeXuat <= QUY_TAC.giaTran, `${k.ma} ngày ${d.ngay}: ${d.giaSauDeXuat}`);
      assert.ok(Math.abs(d.giaSauDeXuat - truoc) <= truoc * 0.2 + 5000, `${k.ma} ngày ${d.ngay}`);
      truoc = d.giaSauDeXuat;
    }
  }
});

test('ngày đầu khớp đúng computePriceProposal (một engine)', () => {
  const r = chay('nhanh');
  const d1 = r.ngay[0];
  const ref = computePriceProposal({
    rule: {basePrice: 500000, floor: 350000, ceiling: 750000, step: 5000, maxChange: 0.2, lowFill: 0.1, highFill: 0.5, wFill: 1, wVelocity: 1, wTime: 1},
    currentPrice: 500000, totalSeats: 100, soldSeats: d1.daBan, heldSeats: 0, hoursRemaining: 14 * 24 - 24,
    actualVelocity: d1.banTrongNgay / 24, targetVelocity: 100 / (14 * 24),
    hoursSinceOpen: 24, salesCurve: taoDuongCong(null),
  });
  assert.equal(d1.deXuat.gia, ref.proposedPrice);
  assert.equal(d1.giaSauDeXuat, ref.proposedPrice);
});

test('chế độ tự duyệt ≤ X%: đề xuất lớn hơn ngưỡng không được áp, đếm là chờ duyệt tay', () => {
  const tat = chay('nhanh');
  const tu = chay('nhanh', {cheDo: {kieu: 'TU_DUYET', nguongPhanTram: 5}});
  assert.ok(tu.tongKet.soDeXuatChoDuyetTay > 0);
  assert.ok(tu.ngay.every((d) => !d.deXuat || d.deXuat.apDung === (Math.abs(d.deXuat.phanTram) <= 5)));
  assert.notEqual(tu.tongKet.giaCuoiNeuDuyet, tat.tongKet.giaCuoiNeuDuyet);
  assert.equal(tat.tongKet.soDeXuatChoDuyetTay, 0);
});

test('số ngày bị kẹp theo thời gian mở bán và mức tối đa; hết vé thì không đề xuất nữa', () => {
  const ngan = chayTimeLapse({quyTac: QUY_TAC, nTotal: 100, gioMoBan: 3 * 24, kichBan: 'deu', soNgay: 30});
  assert.equal(ngan.soNgay, 3);
  assert.equal(ngan.soNgayBan, 3);
  const dai = chayTimeLapse({quyTac: QUY_TAC, nTotal: 100, gioMoBan: 200 * 24, kichBan: 'deu', soNgay: 500});
  assert.equal(dai.soNgay, SO_NGAY_TOI_DA);
  const nhanh = chay('nhanh');
  const hetVe = nhanh.ngay.filter((d) => d.daBan === 100);
  assert.ok(hetVe.length > 0);
  assert.ok(hetVe.every((d) => d.deXuat === null));
});

test('thiếu giờ mở bán thì mặc định 14 ngày; đầu vào hỏng thì báo lý do, không ném lỗi', () => {
  assert.equal(chayTimeLapse({quyTac: QUY_TAC, nTotal: 100, kichBan: 'deu', soNgay: 10}).soNgayBan, 14);
  assert.deepEqual(chayTimeLapse(null), {ok: false, lyDo: 'THIEU_DU_LIEU'});
  assert.equal(chayTimeLapse({quyTac: QUY_TAC, nTotal: 0, kichBan: 'deu', soNgay: 5}).ok, false);
  assert.equal(chayTimeLapse({quyTac: QUY_TAC, nTotal: 100, kichBan: 'khong-co', soNgay: 5}).ok, false);
  assert.equal(chayTimeLapse({quyTac: {...QUY_TAC, giaSan: 900_000}, nTotal: 100, kichBan: 'deu', soNgay: 5}).lyDo, 'KHUNG_GIA_KHONG_HOP_LE');
});
