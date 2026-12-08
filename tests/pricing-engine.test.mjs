import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PRICING_DEFAULTS,
  computePriceProposal,
  deltaFill,
  deltaTime,
  deltaVelocity,
  doGanSuKien,
  fillRate,
  ruleFromQuyTacGia,
} from '../src/domain/pricingEngine.js';

const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} != ${expected}`);

const rule = (basePrice, floor, ceiling) => ({ basePrice, floor, ceiling });

describe('ví dụ chuẩn', () => {
  it('ví dụ 1: bán chạy, giá mục tiêu trong khung, đi nửa quãng → 1.680.000', () => {
    const res = computePriceProposal({
      rule: rule(1500000, 1200000, 2000000),
      currentPrice: 1500000,
      totalSeats: 200,
      soldSeats: 150,
      heldSeats: 10,
      velocityRatio: 1.6,
      hoursRemaining: 96,
    });
    const dV = Math.log2(1.6) / 2;
    const D = (1.3 * (0.4375 + dV + 0.75 * 1)) / 2.75;
    near(res.intermediate.fillRate, 0.775, 'r');
    near(res.intermediate.deltaFill, 0.4375, 'dF');
    near(res.intermediate.deltaVelocity, dV, 'dV');
    near(res.intermediate.deltaTime, 1, 'g');
    near(res.intermediate.timeWeight, 0.75, 'kappa');
    near(res.intermediate.demandIndex, D, 'D');
    near(res.intermediate.rawPrice, 1500000 + 500000 * D, 'giá mục tiêu');
    assert.strictEqual(res.proposedPrice, 1680000);
    assert.strictEqual(res.alertType, 'BINH_THUONG');
    assert.strictEqual(res.shouldPropose, true);
  });

  it('ví dụ 2: cháy vé sát giờ, mục tiêu đúng bằng trần, giá đi nửa quãng tới trần', () => {
    const res = computePriceProposal({
      rule: rule(1000000, 800000, 1250000),
      currentPrice: 1150000,
      totalSeats: 500,
      soldSeats: 460,
      heldSeats: 20,
      velocityRatio: 3.2,
      hoursRemaining: 48,
    });
    near(res.intermediate.demandIndex, 1, 'D chặn ở 1');
    near(res.intermediate.rawPrice, 1250000, 'mục tiêu = trần');
    near(res.intermediate.boundedPrice, 1200000, 'nửa quãng');
    assert.strictEqual(res.proposedPrice, 1200000);
    assert.strictEqual(res.shouldPropose, true);
  });

  it('ví dụ 3: ế sát giờ, còn cách sàn một bước thì đi hết để CHAM_GIA_SAN', () => {
    const res = computePriceProposal({
      rule: rule(600000, 480000, 750000),
      currentPrice: 490000,
      totalSeats: 400,
      soldSeats: 40,
      heldSeats: 0,
      velocityRatio: 0.2,
      hoursRemaining: 36,
    });
    near(res.intermediate.demandIndex, -1, 'D chặn ở -1');
    near(res.intermediate.rawPrice, 480000, 'mục tiêu = sàn');
    assert.strictEqual(res.proposedPrice, 480000);
    assert.strictEqual(res.alertType, 'CHAM_GIA_SAN');
    assert.strictEqual(res.shouldPropose, true);
  });

  it('ví dụ 4: không tạo đề xuất (mục tiêu lệch giá gốc dưới nửa bước)', () => {
    const res = computePriceProposal({
      rule: rule(800000, 600000, 1000000),
      currentPrice: 800000,
      totalSeats: 300,
      soldSeats: 135,
      heldSeats: 0,
      velocityRatio: 1.04,
      hoursRemaining: 200,
    });
    near(res.intermediate.deltaFill, 0, 'dF');
    near(res.intermediate.deltaTime, 0, 'xa giờ diễn');
    assert.strictEqual(res.intermediate.roundedPrice, 800000);
    assert.strictEqual(res.shouldPropose, false);
    assert.deepStrictEqual(res.skipReasons, ['CHENH_LECH_DUOI_BUOC_NHAY']);
  });
});

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const val of Object.values(obj)) deepFreeze(val);
  }
  return obj;
}

function assertAllNumbersFinite(value, path = 'root') {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `Non-finite number at ${path}: ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertAllNumbersFinite(item, `${path}[${idx}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      assertAllNumbersFinite(v, `${path}.${k}`);
    }
  }
}

describe('tỷ lệ lấp đầy và các hàm thành phần', () => {
  it('r=0, r=1 và clamp khi sold + 0.5*hold > total', () => {
    assert.strictEqual(fillRate(100, 0, 0), 0);
    assert.strictEqual(fillRate(100, 100, 0), 1);
    assert.strictEqual(fillRate(100, 90, 40), 1);
    assert.strictEqual(fillRate(100, 120, 0), 1);
    assert.strictEqual(fillRate(0, 10, 0), null);
    assert.strictEqual(fillRate(100, -1, 0), null);

    near(deltaFill(0), -1, 'dF tại r=0');
    near(deltaFill(1), 1, 'dF tại r=1');
  });

  it('các mốc ngưỡng lấp đầy 0.30, 0.60, ngưỡng tùy biến và ngưỡng thấp tăng theo tiến độ bán', () => {
    near(deltaFill(0.27), -0.1, 'dưới 0.30');
    assert.strictEqual(deltaFill(0.3), 0);
    assert.strictEqual(deltaFill(0.6), 0);
    near(deltaFill(0.64), 0.1, 'trên 0.60');

    near(deltaFill(0.1, 0.2, 0.8), -0.5, 'tùy biến dưới low');
    assert.strictEqual(deltaFill(0.8, 0.2, 0.8), 0);
    near(deltaFill(0.9, 0.2, 0.8), 0.5, 'tùy biến trên high');

    // Qua 10% thời gian bán thì chỉ cần 3% lấp đầy là kịp nhịp.
    assert.strictEqual(deltaFill(0.1, 0.3, 0.6, 0.1), 0);
    near(deltaFill(0, 0.3, 0.6, 0.1), -0.1, 'chưa bán vé nào ở 10% thời gian');
    near(deltaFill(0, 0.3, 0.6, 1), -1, 'hết thời gian mà chưa bán');
  });

  it('trọng số và ngưỡng tùy biến trong computePriceProposal', () => {
    const res = computePriceProposal({
      rule: {
        basePrice: 1000000,
        floor: 500000,
        ceiling: 2000000,
        lowFill: 0.2,
        highFill: 0.8,
        wFill: 2,
        wVelocity: 0.5,
        wTime: 0,
      },
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 90,
      heldSeats: 0,
      velocityRatio: 2,
      hoursRemaining: 48,
    });
    near(res.intermediate.deltaFill, 0.5, 'dF tùy biến');
    near(res.intermediate.deltaVelocity, 0.5, 'dV');
    near(res.intermediate.timeWeight, 0, 'wTime = 0');
    near(res.intermediate.demandIndex, (1.3 * (2 * 0.5 + 0.5 * 0.5)) / 2.5, 'D là trung bình có trọng số');
    near(res.intermediate.rawPrice, 1650000, 'giá mục tiêu');
    near(res.intermediate.boundedPrice, 1200000, 'biên độ 20%');
    assert.strictEqual(res.proposedPrice, 1200000);
    assert.strictEqual(res.shouldPropose, true);
  });

  it('thời gian: liên tục từ 168 giờ đến 72 giờ, không còn bậc nhảy', () => {
    assert.strictEqual(doGanSuKien(200), 0);
    assert.strictEqual(doGanSuKien(168), 0);
    near(doGanSuKien(120), 0.5, 'giữa quãng');
    assert.strictEqual(doGanSuKien(72), 1);
    assert.strictEqual(doGanSuKien(0), 1);
    assert.strictEqual(deltaTime(0.4), -1);
    near(deltaTime(0.55), 0, 'trung tính ở 55%');
    near(deltaTime(0.7), 1, 'đủ 70%');
    assert.ok(Math.abs(doGanSuKien(72) - doGanSuKien(72.01)) < 0.001);
  });

  it('dV đối xứng theo log, chặn ở ±1; actualVelocity/targetVelocity được làm mượt', () => {
    assert.strictEqual(deltaVelocity(0), -1);
    assert.strictEqual(deltaVelocity(1), 0);
    near(deltaVelocity(2), 0.5, 'gấp đôi');
    near(deltaVelocity(0.5), -0.5, 'một nửa');
    assert.strictEqual(deltaVelocity(9), 1);

    const res = computePriceProposal({
      rule: rule(1000000, 700000, 1500000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 50,
      heldSeats: 0,
      actualVelocity: 30,
      targetVelocity: 10,
      hoursRemaining: 100,
    });
    near(res.intermediate.u, 3, 'u từ actual/target');
    near(res.intermediate.uSmoothed, 183 / 63, 'u làm mượt');
    near(res.intermediate.deltaVelocity, Math.log2(183 / 63) / 2, 'dV');
    assert.strictEqual(res.proposedPrice, 1060000);
  });
});

describe('biên dữ liệu thiếu, vô hiệu và bất biến đầu vào', () => {
  it('totalSeats=0 hoặc âm → KHONG_CO_GHE, không NaN', () => {
    for (const totalSeats of [0, -5]) {
      const res = computePriceProposal({
        rule: rule(1000000, 700000, 1500000),
        currentPrice: 1000000,
        totalSeats,
        soldSeats: 0,
        heldSeats: 0,
        velocityRatio: 1,
        hoursRemaining: 100,
      });
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['KHONG_CO_GHE']);
      assert.strictEqual(res.intermediate.fillRate, null);
      assertAllNumbersFinite(res);
    }
  });

  it('targetVelocity=0 là số hợp lệ, khác thiếu dữ liệu → Δv=0, warning KHONG_CO_TOC_DO_KY_VONG, vẫn tính tiếp', () => {
    const res = computePriceProposal({
      rule: rule(1000000, 700000, 1500000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 90,
      heldSeats: 0,
      actualVelocity: 5,
      targetVelocity: 0,
      hoursRemaining: 100,
    });
    assertAllNumbersFinite(res);
    assert.strictEqual(res.intermediate.u, null);
    assert.strictEqual(res.intermediate.deltaVelocity, 0);
    assert.ok(res.warnings.includes('KHONG_CO_TOC_DO_KY_VONG'));
    near(res.intermediate.deltaFill, 0.75, 'dF khi r=0.9');
    assert.strictEqual(res.proposedPrice, 1180000);
    assert.strictEqual(res.shouldPropose, true);
  });

  it('targetVelocity=5 với actualVelocity null/undefined/"" → bỏ qua THIEU_DU_LIEU_TOC_DO, warning KHONG_CO_SO_LIEU_TOC_DO', () => {
    for (const actualVelocity of [null, undefined, '']) {
      const res = computePriceProposal({
        rule: rule(1000000, 700000, 1500000),
        currentPrice: 1000000,
        totalSeats: 100,
        soldSeats: 90,
        heldSeats: 0,
        targetVelocity: 5,
        actualVelocity,
        hoursRemaining: 100,
      });
      assertAllNumbersFinite(res);
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['THIEU_DU_LIEU_TOC_DO']);
      assert.ok(res.warnings.includes('KHONG_CO_SO_LIEU_TOC_DO'));
      assert.strictEqual(res.intermediate.fillRate, 0.9);
      assert.strictEqual(res.intermediate.u, null);
      assert.strictEqual(res.intermediate.deltaVelocity, null);
    }
  });

  it('targetVelocity=0 với actualVelocity thiếu (null/undefined/"") → vẫn tính giá 1180000 và đề xuất', () => {
    for (const actualVelocity of [null, undefined, '']) {
      const res = computePriceProposal({
        rule: rule(1000000, 700000, 1500000),
        currentPrice: 1000000,
        totalSeats: 100,
        soldSeats: 90,
        heldSeats: 0,
        targetVelocity: 0,
        actualVelocity,
        hoursRemaining: 100,
      });
      assertAllNumbersFinite(res);
      assert.strictEqual(res.intermediate.u, null);
      assert.strictEqual(res.intermediate.deltaVelocity, 0);
      assert.ok(res.warnings.includes('KHONG_CO_TOC_DO_KY_VONG'));
      assert.strictEqual(res.proposedPrice, 1180000);
      assert.strictEqual(res.shouldPropose, true);
    }
  });

  it('targetVelocity thiếu (null/undefined/"", không có velocityRatio) dù actualVelocity thiếu hay hợp lệ → bỏ qua THIEU_DU_LIEU_TOC_DO', () => {
    for (const targetVelocity of [undefined, null, '']) {
      for (const actualVelocity of [null, undefined, '', 5]) {
        const res = computePriceProposal({
          rule: rule(1000000, 700000, 1500000),
          currentPrice: 1000000,
          totalSeats: 100,
          soldSeats: 90,
          heldSeats: 0,
          targetVelocity,
          actualVelocity,
          hoursRemaining: 100,
        });
        assertAllNumbersFinite(res);
        assert.strictEqual(res.shouldPropose, false);
        assert.strictEqual(res.proposedPrice, null);
        assert.deepStrictEqual(res.skipReasons, ['THIEU_DU_LIEU_TOC_DO']);
        assert.ok(res.warnings.includes('KHONG_CO_TOC_DO_KY_VONG'));
        assert.strictEqual(res.intermediate.fillRate, 0.9);
        assert.strictEqual(res.intermediate.u, null);
        assert.strictEqual(res.intermediate.deltaVelocity, null);
      }
    }
  });

  it('rule.active=false → QUY_TAC_KHONG_KICH_HOAT', () => {
    const res = computePriceProposal({
      rule: { ...rule(1000000, 700000, 1500000), active: false },
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 90,
      velocityRatio: 2,
      hoursRemaining: 48,
    });
    assert.strictEqual(res.shouldPropose, false);
    assert.strictEqual(res.proposedPrice, null);
    assert.deepStrictEqual(res.skipReasons, ['QUY_TAC_KHONG_KICH_HOAT']);
  });

  it('đầu vào NaN, chuỗi rác, null, giá âm, floor>ceiling → không NaN/Infinity, báo DU_LIEU_KHONG_HOP_LE', () => {
    const badCases = [
      null,
      undefined,
      { rule: null, currentPrice: 1000000, totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
      { rule: rule(NaN, 500000, 1500000), currentPrice: 1000000, totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
      { rule: rule(-1000, 500000, 1500000), currentPrice: 1000000, totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
      { rule: rule(1000000, 1200000, 900000), currentPrice: 1000000, totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
      { rule: rule(1000000, 500000, 1500000), currentPrice: 'abc', totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
      { rule: rule(1000000, 500000, 1500000), currentPrice: Infinity, totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
      { rule: rule(1000000, 500000, 1500000), currentPrice: 1000000, totalSeats: 100, soldSeats: 'xyz', hoursRemaining: 50 },
      { rule: rule(1000000, 500000, 1500000), currentPrice: 1000000, totalSeats: 100, soldSeats: 10, hoursRemaining: -1 },
      { rule: { ...rule(1000000, 500000, 1500000), step: 0 }, currentPrice: 1000000, totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
      { rule: { ...rule(1000000, 500000, 1500000), maxChange: 'bad' }, currentPrice: 1000000, totalSeats: 100, soldSeats: 10, hoursRemaining: 50 },
    ];
    for (const input of badCases) {
      const res = computePriceProposal(input);
      assertAllNumbersFinite(res);
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_KHONG_HOP_LE']);
    }
  });

  it('không sửa đổi (mutate) đầu vào bị freeze sâu', () => {
    const rawInput = {
      rule: { basePrice: 1000000, floor: 700000, ceiling: 1500000, step: 10000 },
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 80,
      heldSeats: 5,
      velocityRatio: 1.5,
      hoursRemaining: 48,
      hasPendingProposal: false,
    };
    const snapshot = structuredClone(rawInput);
    deepFreeze(rawInput);
    const res = computePriceProposal(rawInput);
    assert.strictEqual(res.shouldPropose, true);
    assert.deepStrictEqual(rawInput, snapshot);
  });

  it('ruleFromQuyTacGia ánh xạ chuỗi NUMERIC và lấy mặc định khi thiếu cột', () => {
    assert.deepStrictEqual(PRICING_DEFAULTS, {
      maxChange: 0.2,
      step: 10000,
      lowFill: 0.3,
      highFill: 0.6,
      wFill: 1,
      wVelocity: 1,
      wTime: 1,
    });

    const mapped = ruleFromQuyTacGia({
      GiaGoc: '1500000.00',
      GiaSan: '1200000.00',
      GiaTran: '2000000.00',
      BuocNhayGia: '20000.00',
      BienDoToiDaMoiChuKy: '0.1500',
      NguongLapDayThap: '0.2500',
      NguongLapDayCao: '0.6500',
      TrongSoLapDay: '1.2000',
      TrongSoTocDoBan: '0.8000',
      TrongSoThoiGian: '0.5000',
      TrangThaiKichHoat: false,
    });
    assert.deepStrictEqual(mapped, {
      basePrice: 1500000,
      floor: 1200000,
      ceiling: 2000000,
      step: 20000,
      maxChange: 0.15,
      lowFill: 0.25,
      highFill: 0.65,
      wFill: 1.2,
      wVelocity: 0.8,
      wTime: 0.5,
      active: false,
    });

    const withDefaults = ruleFromQuyTacGia({
      GiaGoc: '800000',
      GiaSan: '600000',
      GiaTran: '1000000',
    });
    assert.deepStrictEqual(withDefaults, {
      basePrice: 800000,
      floor: 600000,
      ceiling: 1000000,
      step: PRICING_DEFAULTS.step,
      maxChange: PRICING_DEFAULTS.maxChange,
      lowFill: PRICING_DEFAULTS.lowFill,
      highFill: PRICING_DEFAULTS.highFill,
      wFill: PRICING_DEFAULTS.wFill,
      wVelocity: PRICING_DEFAULTS.wVelocity,
      wTime: PRICING_DEFAULTS.wTime,
      active: true,
    });

    const missingPrices = ruleFromQuyTacGia({});
    assert.strictEqual(missingPrices.basePrice, null);
    assert.strictEqual(missingPrices.floor, null);
    assert.strictEqual(missingPrices.ceiling, null);
  });
});

describe('hồi quy dữ liệu tốc độ sai, tràn số và ràng buộc QUY_TAC_GIA', () => {
  const baseInput = (overrides = {}) => ({
    rule: rule(1000000, 700000, 1500000),
    currentPrice: 1000000,
    totalSeats: 100,
    soldSeats: 50,
    heldSeats: 0,
    hoursRemaining: 100,
    ...overrides,
  });

  it('velocityRatio sai (bad, -1, Infinity, NaN) → DU_LIEU_TOC_DO_KHONG_HOP_LE', () => {
    for (const velocityRatio of ['bad', -1, Infinity, NaN]) {
      const res = computePriceProposal(baseInput({ velocityRatio }));
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_TOC_DO_KHONG_HOP_LE']);
      assertAllNumbersFinite(res);
    }
  });

  it('targetVelocity sai (-5, x) khi thiếu velocityRatio → DU_LIEU_TOC_DO_KHONG_HOP_LE', () => {
    for (const targetVelocity of [-5, 'x']) {
      const res = computePriceProposal(baseInput({ targetVelocity, actualVelocity: 5 }));
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_TOC_DO_KHONG_HOP_LE']);
      assertAllNumbersFinite(res);
    }
  });

  it('targetVelocity=5 với actualVelocity sai (-1, abc) → DU_LIEU_TOC_DO_KHONG_HOP_LE', () => {
    for (const actualVelocity of [-1, 'abc']) {
      const res = computePriceProposal(baseInput({ targetVelocity: 5, actualVelocity }));
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_TOC_DO_KHONG_HOP_LE']);
      assertAllNumbersFinite(res);
    }
  });

  it('tràn số phép chia u (actualVelocity=1e308, targetVelocity=1e-308) → TRAN_SO_KHI_TINH, u=null', () => {
    const res = computePriceProposal(baseInput({ actualVelocity: 1e308, targetVelocity: 1e-308 }));
    assert.strictEqual(res.shouldPropose, false);
    assert.strictEqual(res.proposedPrice, null);
    assert.deepStrictEqual(res.skipReasons, ['TRAN_SO_KHI_TINH']);
    assert.strictEqual(res.intermediate.u, null);
    assertAllNumbersFinite(res);
  });

  it('tràn số tổng trọng số (wFill = wVelocity = 1e308) → TRAN_SO_KHI_TINH, rawPrice là null', () => {
    const res = computePriceProposal(
      baseInput({
        rule: { ...rule(1000000, 700000, 1500000), wFill: 1e308, wVelocity: 1e308 },
        soldSeats: 90,
        velocityRatio: 1,
      }),
    );
    assert.strictEqual(res.shouldPropose, false);
    assert.strictEqual(res.proposedPrice, null);
    assert.deepStrictEqual(res.skipReasons, ['TRAN_SO_KHI_TINH']);
    assert.strictEqual(res.intermediate.rawPrice, null);
    assertAllNumbersFinite(res);
  });

  it('giá cực lớn khoảng 1.5e308: giá mục tiêu nằm trong khung nên không tràn số', () => {
    const res = computePriceProposal(
      baseInput({
        rule: rule(1.5e308, 1e308, 1.6e308),
        currentPrice: 1.5e308,
        soldSeats: 90,
        velocityRatio: 1,
      }),
    );
    assert.ok(res.intermediate.rawPrice >= 1e308 && res.intermediate.rawPrice <= 1.6e308);
    assertAllNumbersFinite(res);
  });

  it('ràng buộc QUY_TAC_GIA: maxChange > 1 (2, 1.0000001) → DU_LIEU_KHONG_HOP_LE', () => {
    for (const maxChange of [2, 1.0000001]) {
      const res = computePriceProposal(
        baseInput({
          rule: { ...rule(1000000, 700000, 1500000), maxChange },
          velocityRatio: 1,
        }),
      );
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_KHONG_HOP_LE']);
      assertAllNumbersFinite(res);
    }
  });

  it('maxChange=1 hợp lệ (trọng số lệch hẳn về lấp đầy) → vẫn tính và mọi số hữu hạn', () => {
    const res = computePriceProposal(
      baseInput({
        rule: { ...rule(1000000, 500000, 1500000), maxChange: 1, wFill: 10 },
        soldSeats: 0,
        velocityRatio: 1,
      }),
    );
    near(res.intermediate.demandIndex, -1, 'D');
    near(res.intermediate.boundedPrice, 750000, 'nửa quãng tới sàn');
    assert.strictEqual(res.proposedPrice, 750000);
    assert.strictEqual(res.shouldPropose, true);
    assert.deepStrictEqual(res.skipReasons, []);
    assertAllNumbersFinite(res);
  });

  it('ràng buộc QUY_TAC_GIA: basePrice < floor hoặc basePrice > ceiling → DU_LIEU_KHONG_HOP_LE', () => {
    for (const badRule of [rule(600000, 700000, 1500000), rule(1600000, 700000, 1500000)]) {
      const res = computePriceProposal(baseInput({ rule: badRule, velocityRatio: 1 }));
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_KHONG_HOP_LE']);
      assertAllNumbersFinite(res);
    }
  });

  it('ruleFromQuyTacGia với BienDoToiDaMoiChuKy="2" → computePriceProposal bỏ qua DU_LIEU_KHONG_HOP_LE', () => {
    const mapped = ruleFromQuyTacGia({
      GiaGoc: '1000000',
      GiaSan: '700000',
      GiaTran: '1500000',
      BienDoToiDaMoiChuKy: '2',
    });
    const res = computePriceProposal(baseInput({ rule: mapped, velocityRatio: 1 }));
    assert.strictEqual(res.shouldPropose, false);
    assert.strictEqual(res.proposedPrice, null);
    assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_KHONG_HOP_LE']);
    assertAllNumbersFinite(res);
  });
});

describe('sàn=trần, deadband, PENDING và AC6 vượt biên độ', () => {
  it('sàn=trần: giá luôn bị kéo về đúng mức đó; cảnh báo theo phía của giá trước khi chặn khung', () => {
    const up = computePriceProposal({
      rule: rule(1000000, 1000000, 1000000),
      currentPrice: 900000,
      totalSeats: 100,
      soldSeats: 80,
      heldSeats: 0,
      velocityRatio: 2,
      hoursRemaining: 48,
    });
    assert.strictEqual(up.proposedPrice, 1000000);
    assert.strictEqual(up.alertType, 'CHAM_GIA_SAN');
    assert.strictEqual(up.outOfRangeClamped, true);
    assert.ok(up.warnings.includes('SAN_BANG_TRAN'));

    const exact = computePriceProposal({
      rule: rule(1000000, 1000000, 1000000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 50,
      heldSeats: 0,
      velocityRatio: 1,
      hoursRemaining: 100,
    });
    assert.strictEqual(exact.proposedPrice, 1000000);
    assert.strictEqual(exact.alertType, 'CHAM_GIA_TRAN');
    assert.strictEqual(exact.outOfRangeClamped, false);
    assert.strictEqual(exact.shouldPropose, false);
    assert.ok(exact.warnings.includes('SAN_BANG_TRAN'));

    const down = computePriceProposal({
      rule: rule(1000000, 1000000, 1000000),
      currentPrice: 1100000,
      totalSeats: 100,
      soldSeats: 10,
      heldSeats: 0,
      velocityRatio: 0.2,
      hoursRemaining: 36,
    });
    assert.strictEqual(down.proposedPrice, 1000000);
    assert.strictEqual(down.alertType, 'CHAM_GIA_TRAN');
    assert.strictEqual(down.outOfRangeClamped, true);
    assert.ok(down.warnings.includes('SAN_BANG_TRAN'));
  });

  it('proposed == Pcur, chênh đúng S (đề xuất), chênh S-1 (không đề xuất) và hasPendingProposal', () => {
    const same = computePriceProposal({
      rule: rule(1000000, 800000, 1200000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 50,
      velocityRatio: 1,
      hoursRemaining: 200,
    });
    assert.strictEqual(same.proposedPrice, 1000000);
    assert.strictEqual(same.shouldPropose, false);
    assert.deepStrictEqual(same.skipReasons, ['CHENH_LECH_DUOI_BUOC_NHAY']);

    const exactStep = computePriceProposal({
      rule: rule(1000000, 800000, 1200000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 50,
      velocityRatio: 1.15,
      hoursRemaining: 200,
    });
    assert.strictEqual(exactStep.proposedPrice, 1010000);
    assert.strictEqual(exactStep.shouldPropose, true);
    assert.deepStrictEqual(exactStep.skipReasons, []);

    const belowStep = computePriceProposal({
      rule: rule(1000000, 800000, 1200000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 50,
      velocityRatio: 1.05,
      hoursRemaining: 200,
    });
    assert.strictEqual(belowStep.proposedPrice, 1000000);
    assert.strictEqual(belowStep.shouldPropose, false);
    assert.deepStrictEqual(belowStep.skipReasons, ['CHENH_LECH_DUOI_BUOC_NHAY']);

    const pending = computePriceProposal({
      rule: rule(1000000, 800000, 1200000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 80,
      velocityRatio: 2,
      hoursRemaining: 48,
      hasPendingProposal: true,
    });
    assert.strictEqual(pending.proposedPrice, 1090000);
    assert.strictEqual(pending.shouldPropose, false);
    assert.deepStrictEqual(pending.skipReasons, ['DA_CO_DE_XUAT_PENDING']);

    const bothSkips = computePriceProposal({
      rule: rule(1000000, 800000, 1200000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 50,
      velocityRatio: 1,
      hoursRemaining: 200,
      hasPendingProposal: true,
    });
    assert.strictEqual(bothSkips.shouldPropose, false);
    assert.deepStrictEqual(bothSkips.skipReasons, [
      'CHENH_LECH_DUOI_BUOC_NHAY',
      'DA_CO_DE_XUAT_PENDING',
    ]);
  });

  it('AC6: làm tròn không được đẩy giá vượt biên độ (lùi vào trong), còn sàn/trần ép vượt thì vẫn bật exceedsMaxChange', () => {
    // Ca 1: bounded = 800000 (đáy biên độ), S = 70000 làm tròn ra 770000 (giảm 23% > Δmax = 20%).
    // Engine lùi về bội số của S gần nhất nằm trong biên độ: 840000 (giảm 16%), không để PriceGuard chặn mỗi chu kỳ.
    const roundExceed = computePriceProposal({
      rule: { basePrice: 1000000, floor: 500000, ceiling: 2000000, step: 70000, maxChange: 0.2 },
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats: 5,
      heldSeats: 0,
      velocityRatio: 0,
      hoursRemaining: 24,
    });
    near(roundExceed.intermediate.boundedPrice, 800000, 'bounded');
    assert.strictEqual(roundExceed.intermediate.roundedPrice, 840000);
    assert.strictEqual(roundExceed.proposedPrice, 840000);
    assert.strictEqual(roundExceed.exceedsMaxChange, false);
    assert.ok(!roundExceed.warnings.includes('VUOT_BIEN_DO_SAU_LAM_TRON_HOAC_CHAN'));

    // Ca 2: sàn ép giá vượt biên độ (Pcur=500000, floor=700000, Δmax=0.2)
    const floorExceed = computePriceProposal({
      rule: { basePrice: 700000, floor: 700000, ceiling: 1000000, step: 10000, maxChange: 0.2 },
      currentPrice: 500000,
      totalSeats: 100,
      soldSeats: 10,
      heldSeats: 0,
      velocityRatio: 0.2,
      hoursRemaining: 36,
    });
    assert.ok(floorExceed.intermediate.boundedPrice <= 600000);
    assert.ok(floorExceed.intermediate.roundedPrice <= 600000);
    assert.strictEqual(floorExceed.proposedPrice, 700000);
    assert.strictEqual(floorExceed.alertType, 'CHAM_GIA_SAN');
    assert.strictEqual(floorExceed.outOfRangeClamped, true);
    assert.strictEqual(floorExceed.exceedsMaxChange, true);
    assert.ok(floorExceed.warnings.includes('VUOT_BIEN_DO_SAU_LAM_TRON_HOAC_CHAN'));
    assert.ok(floorExceed.warnings.includes('GIA_HIEN_HANH_NGOAI_KHUNG'));
  });
});

describe('ngưỡng một bước giá', () => {
  const thresholdInput = (overrides) => ({
    rule: rule(1000000, 700000, 1500000),
    currentPrice: 1000000,
    totalSeats: 100,
    soldSeats: 50,
    hoursRemaining: 200,
    ...overrides,
  });

  // Xa giờ diễn, lấp đầy trung tính: mục tiêu = 1.000.000 + 162.500 × log2(u). Một bước giá là 10.000 đ.
  it('mục tiêu cách giá đang bán chưa tới một bước → giữ giá, kể cả khi đã quá nửa bước', () => {
    for (const velocityRatio of [1.0216, 1.042]) {
      const res = computePriceProposal(thresholdInput({ velocityRatio }));
      near(res.intermediate.rawPrice, 1000000 + 162500 * Math.log2(velocityRatio), 'raw');
      assert.strictEqual(res.proposedPrice, 1000000);
      assert.strictEqual(res.shouldPropose, false);
      assert.ok(res.skipReasons.includes('CHENH_LECH_DUOI_BUOC_NHAY'));
    }
  });

  it('mục tiêu cách từ một bước trở lên → đi đúng một bước', () => {
    const res = computePriceProposal(thresholdInput({ velocityRatio: 1.044 }));
    assert.ok(res.intermediate.rawPrice - 1000000 >= 10000);
    assert.strictEqual(res.proposedPrice, 1010000);
    assert.strictEqual(res.shouldPropose, true);
    assert.deepStrictEqual(res.skipReasons, []);
  });

  it('lặp lại ngưỡng một bước qua actualVelocity/targetVelocity (target=1)', () => {
    const below = computePriceProposal(thresholdInput({ actualVelocity: 1.06, targetVelocity: 1 }));
    assert.strictEqual(below.proposedPrice, 1000000);
    assert.strictEqual(below.shouldPropose, false);

    const above = computePriceProposal(thresholdInput({ actualVelocity: 1.07, targetVelocity: 1 }));
    assert.strictEqual(above.proposedPrice, 1010000);
    assert.strictEqual(above.shouldPropose, true);
  });
});

describe('actualVelocity sai ở mọi nhánh', () => {
  const base = (overrides = {}) => ({
    rule: rule(1000000, 700000, 1500000),
    currentPrice: 1000000,
    totalSeats: 100,
    soldSeats: 90,
    hoursRemaining: 100,
    ...overrides,
  });

  it('trả DU_LIEU_TOC_DO_KHONG_HOP_LE với ["bad", -1, NaN, Infinity] ở mọi nhánh', () => {
    const badValues = ['bad', -1, NaN, Infinity];
    const branches = [
      { targetVelocity: 0 },
      {},
      { targetVelocity: 5 },
      { velocityRatio: 1 },
    ];
    for (const actualVelocity of badValues) {
      for (const branch of branches) {
        const res = computePriceProposal(base({ ...branch, actualVelocity }));
        assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_TOC_DO_KHONG_HOP_LE']);
        assert.strictEqual(res.shouldPropose, false);
        assert.strictEqual(res.proposedPrice, null);
        assertAllNumbersFinite(res);
      }
    }
  });

  it('ca kiểm executive: targetVelocity=0, actualVelocity="bad" không còn cho 1200000', () => {
    const res = computePriceProposal(base({ targetVelocity: 0, actualVelocity: 'bad' }));
    assert.notStrictEqual(res.proposedPrice, 1200000);
    assert.strictEqual(res.proposedPrice, null);
    assert.strictEqual(res.shouldPropose, false);
    assert.deepStrictEqual(res.skipReasons, ['DU_LIEU_TOC_DO_KHONG_HOP_LE']);
  });
});

describe('ca kiểm executive review 3', () => {
  const execBase = (overrides = {}) => ({
    rule: rule(1000000, 700000, 1500000),
    currentPrice: 1000000,
    totalSeats: 100,
    soldSeats: 90,
    heldSeats: 0,
    hoursRemaining: 100,
    ...overrides,
  });

  it('thiếu toàn bộ dữ liệu tốc độ → bỏ qua THIEU_DU_LIEU_TOC_DO, proposedPrice=null (không phải 1200000)', () => {
    const res = computePriceProposal(execBase());
    assert.notStrictEqual(res.proposedPrice, 1200000);
    assert.strictEqual(res.proposedPrice, null);
    assert.strictEqual(res.shouldPropose, false);
    assert.deepStrictEqual(res.skipReasons, ['THIEU_DU_LIEU_TOC_DO']);
    assert.ok(res.warnings.includes('KHONG_CO_TOC_DO_KY_VONG'));
    assert.strictEqual(res.intermediate.fillRate, 0.9);
    assert.strictEqual(res.intermediate.u, null);
    assertAllNumbersFinite(res);
  });

  it('targetVelocity=5 thiếu actualVelocity → bỏ qua THIEU_DU_LIEU_TOC_DO, proposedPrice=null (không phải 1200000)', () => {
    const res = computePriceProposal(execBase({ targetVelocity: 5 }));
    assert.notStrictEqual(res.proposedPrice, 1200000);
    assert.strictEqual(res.proposedPrice, null);
    assert.strictEqual(res.shouldPropose, false);
    assert.deepStrictEqual(res.skipReasons, ['THIEU_DU_LIEU_TOC_DO']);
    assert.ok(res.warnings.includes('KHONG_CO_SO_LIEU_TOC_DO'));
    assert.strictEqual(res.intermediate.fillRate, 0.9);
    assert.strictEqual(res.intermediate.u, null);
    assertAllNumbersFinite(res);
  });

  it('velocityRatio="" kèm targetVelocity=5 và actualVelocity thiếu → cũng phải bỏ qua', () => {
    const res = computePriceProposal(execBase({ velocityRatio: '', targetVelocity: 5 }));
    assert.notStrictEqual(res.proposedPrice, 1200000);
    assert.strictEqual(res.proposedPrice, null);
    assert.strictEqual(res.shouldPropose, false);
    assert.deepStrictEqual(res.skipReasons, ['THIEU_DU_LIEU_TOC_DO']);
    assert.ok(res.warnings.includes('KHONG_CO_SO_LIEU_TOC_DO'));
    assert.strictEqual(res.intermediate.fillRate, 0.9);
    assert.strictEqual(res.intermediate.u, null);
    assertAllNumbersFinite(res);
  });
});

describe('làm tròn lùi vào trong biên độ (báo cáo nghiệm thu 01/12: đề xuất bị PriceGuard chặn lặp)', () => {
  const rule = { basePrice: 300000, floor: 210000, ceiling: 450000, step: 5000, maxChange: 0.2 };
  const base = { rule, totalSeats: 20, heldSeats: 0, hoursRemaining: 57, targetVelocity: 20 / 72 };

  it('290.000 đ, mua 16 vé: bounded 348.000 đ → 345.000 đ (+18,97%), không còn 350.000 đ (+20,69%)', () => {
    const r = computePriceProposal({ ...base, currentPrice: 290000, soldSeats: 16, actualVelocity: 10 / 6 });
    near(r.intermediate.boundedPrice, 348000, 'bounded');
    assert.strictEqual(r.proposedPrice, 345000);
    assert.ok(Math.abs(r.changeRatio) <= 0.2);
    assert.strictEqual(r.exceedsMaxChange, false);
    assert.strictEqual(r.shouldPropose, true);
  });

  it('chiều giảm: 320.000 đ ế hoàn toàn, bounded 256.000 đ → 260.000 đ (−18,75%), không còn 255.000 đ (−20,31%)', () => {
    const r = computePriceProposal({
      rule: { ...rule, floor: 100000 },
      currentPrice: 320000,
      totalSeats: 20,
      soldSeats: 0,
      heldSeats: 0,
      hoursRemaining: 57,
      actualVelocity: 0,
      targetVelocity: 20 / 72,
    });
    near(r.intermediate.boundedPrice, 256000, 'bounded');
    assert.strictEqual(r.proposedPrice, 260000);
    assert.ok(Math.abs(r.changeRatio) <= 0.2);
  });

  it('đáy/đỉnh biên độ trùng bội số của S: 300.000 đ, mua 16 vé → đúng 360.000 đ (+20%)', () => {
    const r = computePriceProposal({ ...base, currentPrice: 300000, soldSeats: 16, actualVelocity: 10 / 6 });
    assert.strictEqual(r.proposedPrice, 360000);
    assert.strictEqual(r.changeRatio, 0.2);
  });

  it('biên độ nhỏ hơn một bước giá: không có bội số của S trong biên độ nên không đề xuất', () => {
    const r = computePriceProposal({
      rule: { ...rule, maxChange: 0.01 },
      currentPrice: 290000,
      totalSeats: 20,
      soldSeats: 10,
      heldSeats: 0,
      hoursRemaining: 57,
      actualVelocity: 10 / 6,
      targetVelocity: 20 / 72,
    });
    assert.strictEqual(r.shouldPropose, false);
    assert.ok(r.skipReasons.includes('CHENH_LECH_DUOI_BUOC_NHAY'));
  });
});

describe('mẫu nhỏ và giai đoạn mới mở bán (thay quy tắc mẫu tối thiểu 3 vé)', () => {
  const rule = { basePrice: 300000, floor: 210000, ceiling: 450000, step: 5000, maxChange: 0.2 };
  const base = { rule, currentPrice: 300000, totalSeats: 20, soldSeats: 2, heldSeats: 0, hoursRemaining: 600, targetVelocity: 20 / 72 };

  it('bán 2 vé (u = 1,2): tốc độ bị co về gần trung tính', () => {
    const r = computePriceProposal({ ...base, actualVelocity: 2 / 6 });
    near(r.intermediate.u, 1.2, 'u');
    near(r.intermediate.uSmoothed, 5 / (20 / 12 + 3), 'u làm mượt');
    assert.ok(r.intermediate.deltaVelocity < 0.06);
  });

  it('mẫu lớn thì u làm mượt bám sát u thật', () => {
    const r = computePriceProposal({ ...base, totalSeats: 20000, soldSeats: 600, targetVelocity: 100, actualVelocity: 200 });
    assert.ok(Math.abs(r.intermediate.uSmoothed - 2) < 0.01);
  });

  it('vừa mở bán chưa ai mua: không đề xuất giảm; sau 12 giờ mới tính đủ tín hiệu âm', () => {
    const input = { ...base, soldSeats: 0, actualVelocity: 0 };
    const moiMo = computePriceProposal({ ...input, hoursSinceOpen: 0 });
    assert.strictEqual(moiMo.intermediate.demandIndex, 0);
    assert.strictEqual(moiMo.shouldPropose, false);
    const nuaChung = computePriceProposal({ ...input, hoursSinceOpen: 6 });
    const du = computePriceProposal({ ...input, hoursSinceOpen: 12 });
    assert.ok(nuaChung.intermediate.demandIndex < 0);
    assert.ok(du.intermediate.demandIndex < nuaChung.intermediate.demandIndex);
  });

  it('thời gian bán dưới 7 ngày: tín hiệu thời gian âm cũng chờ khởi động', () => {
    const r = computePriceProposal({ ...base, soldSeats: 0, actualVelocity: 0, hoursRemaining: 48, hoursSinceOpen: 0 });
    assert.strictEqual(r.intermediate.demandIndex, 0);
  });

  it('bán đúng nhịp ở giai đoạn đầu thì giữ giá gốc, không bị coi là ế', () => {
    // 1000 vé bán trong 720 giờ; sau 72 giờ (10%) đã bán 100 vé, đúng tốc độ kỳ vọng.
    const r = computePriceProposal({
      rule, currentPrice: 300000, totalSeats: 1000, soldSeats: 100, hoursRemaining: 648,
      targetVelocity: 1000 / 720, actualVelocity: 1000 / 720, hoursSinceOpen: 72,
    });
    near(r.intermediate.rawPrice, 300000, 'mục tiêu = giá gốc');
    assert.strictEqual(r.shouldPropose, false);
  });
});

describe('khu hết vé: giữ nguyên giá', () => {
  const tinh = (soldSeats, heldSeats) =>
    computePriceProposal({
      rule: rule(1000000, 700000, 1500000),
      currentPrice: 1000000,
      totalSeats: 100,
      soldSeats,
      heldSeats,
      velocityRatio: 3,
      hoursRemaining: 100,
    });

  it('bán hết hoặc phần còn lại đang được giữ → HET_VE, không đề xuất', () => {
    for (const [sold, held] of [[100, 0], [60, 40], [0, 100]]) {
      const res = tinh(sold, held);
      assert.strictEqual(res.shouldPropose, false);
      assert.strictEqual(res.proposedPrice, null);
      assert.deepStrictEqual(res.skipReasons, ['HET_VE']);
    }
  });

  it('còn 1 ghế thì vẫn tính giá như thường', () => {
    const res = tinh(99, 0);
    assert.strictEqual(res.shouldPropose, true);
    assert.ok(res.proposedPrice > 1000000);
  });
});
