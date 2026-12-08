import test from 'node:test';
import assert from 'node:assert/strict';
import {HE_SO_HOC, NHIP_BAN, NHIP_MAC_DINH, docNhipBan, ganDuongCong, taoDuongCong} from '../src/domain/duongCongBan.js';
import {computePriceProposal, deltaTime, kyVongTheoDuongCong, tienDoTheoDuongCong} from '../src/domain/pricingEngine.js';

const gan = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const cong = (nhip) => taoDuongCong({nhip});

test('mọi nhịp mẫu: 11 điểm, từ 0 tới 1, không giảm', () => {
  for (const n of NHIP_BAN) {
    const d = cong(n.ma);
    assert.equal(d.length, 11);
    assert.equal(d[0], 0);
    assert.equal(d[10], 1);
    assert.ok(d.every((v, i) => i === 0 || v >= d[i - 1]), n.ma);
    gan(n.phanBo.reduce((a, b) => a + b, 0), 100);
  }
});

test('thiếu hoặc sai mã nhịp thì dùng mặc định', () => {
  assert.deepEqual(taoDuongCong(null), cong(NHIP_MAC_DINH));
  assert.deepEqual(taoDuongCong({nhip: 'LA_LA'}), cong(NHIP_MAC_DINH));
});

test('dữ liệu thật được trộn dần: đủ HE_SO_HOC vé thì chiếm một nửa, dữ liệu rác bị bỏ', () => {
  const tatCaCuoi = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
  const nua = taoDuongCong({nhip: 'DEU', soVeHoc: HE_SO_HOC, phanBoHoc: tatCaCuoi});
  gan(nua[9], 0.45); // một nửa của 0,9 (đều) + một nửa của 0 (đo được)
  assert.ok(taoDuongCong({nhip: 'DEU', soVeHoc: 20000, phanBoHoc: tatCaCuoi})[9] < 0.01);
  for (const phanBoHoc of [null, [1, 2], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [-1, 1, 1, 1, 1, 1, 1, 1, 1, 1]]) {
    assert.deepEqual(taoDuongCong({nhip: 'DEU', soVeHoc: 500, phanBoHoc}), cong('DEU'));
  }
});

test('đường "đều" cho đúng cách tính cũ khi đã mở bán đủ một cửa sổ', () => {
  const kv = kyVongTheoDuongCong(cong('DEU'), 2, 100, 50);
  gan(kv.tocDo, 2);
  gan(kv.tienDo, 0.5);
});

test('thiếu đường cong, giờ đã mở hoặc tổng giờ thì giữ tốc độ đều', () => {
  for (const args of [[null, 2, 100, 50], [cong('DEU'), 2, null, 50], [cong('DEU'), 2, 100, null], [[0, 0.5], 2, 100, 50]]) {
    assert.deepEqual(kyVongTheoDuongCong(...args), {tocDo: 2, tienDo: null});
  }
  gan(kyVongTheoDuongCong(cong('DEU'), 2, 100, 500).tocDo, 2);
});

test('nội suy giữa hai điểm', () => {
  gan(tienDoTheoDuongCong(cong('DEU'), 0.55), 0.55);
  gan(tienDoTheoDuongCong(cong('HAI_DAU'), 0.05), 0.09);
});

const KHUNG = {basePrice: 1000000, floor: 700000, ceiling: 1500000, step: 10000, maxChange: 0.2};
/** Sự kiện 30 ngày, 1000 vé. */
const dauVao = (nhip, {h, sold, trong6h}) => ({
  rule: KHUNG, currentPrice: 1000000, totalSeats: 1000, soldSeats: sold, heldSeats: 0,
  hoursRemaining: 720 - h + 3, actualVelocity: trong6h / 6, targetVelocity: 1000 / 720, hoursSinceOpen: h,
  salesCurve: nhip ? cong(nhip) : null,
});

test('cùng số liệu, nhịp khác cho nhận định khác: giữa kỳ của sự kiện dồn sát ngày không bị coi là ế', () => {
  const soLieu = {h: 360, sold: 270, trong6h: 6};
  const deu = computePriceProposal(dauVao('DEU', soLieu));
  const donCuoi = computePriceProposal(dauVao('DON_CUOI', soLieu));
  assert.ok(deu.intermediate.u < 1);
  assert.ok(donCuoi.intermediate.u > 0.9);
  assert.ok(donCuoi.intermediate.demandIndex > deu.intermediate.demandIndex);
});

test('bán đúng nhịp của mình thì giữ giá, ở mọi nhịp và nhiều thời điểm xa giờ diễn', () => {
  for (const n of NHIP_BAN) {
    for (const h of [24, 120, 360, 480]) {
      const d = cong(n.ma);
      const sold = Math.round(1000 * tienDoTheoDuongCong(d, h / 720));
      if (sold > 600) continue;
      const trong6h = 1000 * (tienDoTheoDuongCong(d, h / 720) - tienDoTheoDuongCong(d, (h - 6) / 720));
      const kq = computePriceProposal(dauVao(n.ma, {h, sold, trong6h}));
      assert.ok(Math.abs(kq.proposedPrice - 1000000) <= 10000, `${n.ma} h=${h}: ${kq.proposedPrice}`);
    }
  }
});

test('sát giờ: chiều giảm đo theo mức đáng lẽ phải đạt, hết kỳ bán thì như cũ', () => {
  gan(deltaTime(0.4), -1);
  gan(deltaTime(0.475), -0.5);
  gan(deltaTime(0.4, 0.7), 0);
  gan(deltaTime(0.7, 0.1), 1);
  assert.ok(Object.is(deltaTime(0.55), 0));
});

test('docNhipBan: lỗi, thiếu hàm hoặc ngoại lệ đều trả null; ganDuongCong không sửa dòng gốc', async () => {
  assert.equal(await docNhipBan({rpc: async () => ({data: null, error: {code: 'PGRST202'}})}, 1), null);
  assert.equal(await docNhipBan({rpc: async () => { throw new Error('mạng'); }}, 1), null);
  assert.deepEqual(await docNhipBan({rpc: async () => ({data: {nhip: 'DEU'}, error: null})}, 1), {nhip: 'DEU'});
  const goc = [{khu_vuc_id: 1}];
  assert.equal(ganDuongCong(goc, null)[0].duong_cong.length, 11);
  assert.equal(goc[0].duong_cong, undefined);
});
