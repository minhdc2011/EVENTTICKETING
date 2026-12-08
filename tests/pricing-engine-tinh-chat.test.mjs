/** Test tính chất của engine trên nhiều trạng thái ngẫu nhiên (bộ sinh có hạt giống cố định nên lặp lại được). */
import assert from 'node:assert/strict';
import test from 'node:test';

import {computePriceProposal} from '../src/domain/pricingEngine.js';

let hat = 12345;
const rnd = () => {
  hat = (Math.imul(hat, 1664525) + 1013904223) >>> 0;
  return hat / 4294967296;
};
const giua = (a, b) => a + (b - a) * rnd();
const chon = (xs) => xs[Math.floor(rnd() * xs.length)];

function trangThai() {
  const step = chon([5000, 10000, 50000]);
  const basePrice = Math.round(giua(2e5, 5e6) / step) * step;
  const floor = Math.round((basePrice * giua(0.5, 1)) / step) * step;
  const ceiling = Math.round((basePrice * giua(1, 3)) / step) * step;
  const totalSeats = Math.round(10 ** giua(1, 4.3));
  const gioBan = giua(24, 1500);
  const hoursSinceOpen = giua(0, gioBan);
  const currentPrice = Math.min(ceiling, Math.max(floor, Math.round((basePrice * giua(0.7, 1.5)) / step) * step));
  return {
    rule: {basePrice, floor, ceiling, step, maxChange: chon([0.01, 0.1, 0.2, 0.3])},
    currentPrice,
    totalSeats,
    soldSeats: Math.floor(rnd() * totalSeats),
    hoursRemaining: gioBan - hoursSinceOpen,
    hoursSinceOpen,
    targetVelocity: totalSeats / gioBan,
    actualVelocity: Math.floor(rnd() * Math.max(1, (totalSeats / gioBan) * 24)) / 6,
  };
}

const SO_CA = 20000;

test('giá đề xuất và giá mục tiêu luôn trong khung, đổi không quá biên độ, mọi số hữu hạn', () => {
  for (let i = 0; i < SO_CA; i += 1) {
    const dv = trangThai();
    const kq = computePriceProposal(dv);
    const {floor, ceiling, maxChange} = dv.rule;
    const ngu = JSON.stringify(dv);
    assert.ok(Number.isFinite(kq.proposedPrice) && kq.proposedPrice >= floor && kq.proposedPrice <= ceiling, ngu);
    assert.ok(kq.intermediate.rawPrice >= floor - 1e-6 && kq.intermediate.rawPrice <= ceiling + 1e-6, ngu);
    assert.ok(Math.abs(kq.proposedPrice - dv.currentPrice) <= dv.currentPrice * maxChange + 1e-6, ngu);
  }
});

test('bán nhiều hơn hoặc nhanh hơn không bao giờ làm giá mục tiêu giảm', () => {
  for (let i = 0; i < SO_CA; i += 1) {
    const dv = trangThai();
    const goc = computePriceProposal(dv).intermediate.rawPrice;
    const banThem = computePriceProposal({...dv, soldSeats: Math.min(dv.totalSeats - 1, dv.soldSeats + Math.ceil(dv.totalSeats * 0.05))});
    const nhanhHon = computePriceProposal({...dv, actualVelocity: dv.actualVelocity + 1});
    assert.ok(banThem.intermediate.rawPrice >= goc - 1e-6, JSON.stringify(dv));
    assert.ok(nhanhHon.intermediate.rawPrice >= goc - 1e-6, JSON.stringify(dv));
  }
});

test('giá mục tiêu liên tục theo thời gian còn lại', () => {
  for (let i = 0; i < SO_CA; i += 1) {
    const dv = trangThai();
    const a = computePriceProposal(dv).intermediate.rawPrice;
    const b = computePriceProposal({...dv, hoursRemaining: dv.hoursRemaining + 0.01}).intermediate.rawPrice;
    assert.ok(Math.abs(a - b) <= (dv.rule.ceiling - dv.rule.floor) * 0.002 + 1e-6, JSON.stringify(dv));
  }
});

test('vừa mở bán, chưa ai mua: không bao giờ muốn giá thấp hơn giá gốc', () => {
  for (let i = 0; i < SO_CA; i += 1) {
    const dv = trangThai();
    const kq = computePriceProposal({...dv, hoursSinceOpen: 0, soldSeats: 0, actualVelocity: 0});
    assert.ok(kq.intermediate.rawPrice >= dv.rule.basePrice - 1e-6, JSON.stringify(dv));
  }
});

test('số liệu đứng yên thì giá hội tụ và dừng, không dao động', () => {
  for (let i = 0; i < 1000; i += 1) {
    const dv = trangThai();
    let gia = dv.currentPrice;
    let doiCuoi = 0;
    for (let k = 0; k < 400; k += 1) {
      const kq = computePriceProposal({...dv, currentPrice: gia});
      if (!kq.shouldPropose) continue;
      gia = kq.proposedPrice;
      doiCuoi = k;
    }
    assert.ok(doiCuoi < 300, `còn đổi ở chu kỳ ${doiCuoi}: ${JSON.stringify(dv)}`);
  }
});

test('giá giảm dần chạm được đúng giá sàn, không kẹt cách sàn một bước', () => {
  const rule = {basePrice: 600000, floor: 480000, ceiling: 750000, step: 10000, maxChange: 0.2};
  let gia = 600000;
  for (let k = 0; k < 50; k += 1) {
    const kq = computePriceProposal({rule, currentPrice: gia, totalSeats: 400, soldSeats: 0, hoursRemaining: 36, velocityRatio: 0});
    if (kq.shouldPropose) gia = kq.proposedPrice;
  }
  assert.equal(gia, 480000);
});
