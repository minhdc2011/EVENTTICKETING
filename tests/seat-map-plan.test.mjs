import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateByWeight, planSuperConcertTiers, tiersMatchSuperConcertMap, tiersWithoutMap, totalCapacity, seatedCapacity,
  MAP_ZONE_TEMPLATES, MAX_SEATED_TOTAL, SUPER_CONCERT_MAP_URL,
} from '../src/domain/seatMapPlan.js';
import {readFileSync} from 'node:fs';

test('mã khu của mẫu khớp data-zone-code trong sơ đồ SVG', () => {
  const svg = readFileSync(new URL('../public/maps/super-concert-stadium.svg', import.meta.url), 'utf8');
  for (const z of MAP_ZONE_TEMPLATES) assert.ok(svg.includes(`data-zone-code="${z.code}"`), z.code);
  assert.equal(SUPER_CONCERT_MAP_URL, '/maps/super-concert-stadium.svg');
});

test('allocateByWeight: tổng luôn đúng, không âm', () => {
  for (const total of [0, 1, 5, 6, 7, 99, 100, 1000, 33001]) {
    const out = allocateByWeight(total, [500, 1500, 5000, 8000, 10000, 8000]);
    assert.equal(out.reduce((a, b) => a + b, 0), total);
    assert.ok(out.every((v) => v >= 0));
  }
});

test('chia 33.000 vé ra đúng sức chứa Super Concert gốc', () => {
  const tiers = planSuperConcertTiers(33000, 800000);
  const by = Object.fromEntries(tiers.map((t) => [t.code, t.capacity]));
  assert.deepEqual(by, {VVIP_DIAMOND: 500, VIP_PLATINUM_1: 1500, GA_STAND_1: 5000, ZONE_A_T1: 8000, ZONE_B_T2: 10000, ZONE_CD_UP: 8000});
  assert.equal(tiers.find((t) => t.code === 'VVIP_DIAMOND').price, 4500000);
  assert.equal(tiers.find((t) => t.code === 'ZONE_CD_UP').price, 800000);
});

test('tổng vé luôn khớp số BTC nhập và giá giảm dần từ khu đắt đến khu rẻ', () => {
  for (const total of [10, 120, 1000, 5000, 20000]) {
    const tiers = planSuperConcertTiers(total, 500000);
    assert.equal(totalCapacity(tiers), total);
    const prices = tiers.map((t) => t.price);
    assert.deepEqual([...prices].sort((a, b) => b - a), prices);
    assert.ok(tiers.every((t) => t.capacity >= 1));
  }
});

test('tổng vé nhỏ: khu được chia 0 vé bị bỏ, vẫn còn ít nhất một khu', () => {
  const tiers = planSuperConcertTiers(3, 500000);
  assert.equal(totalCapacity(tiers), 3);
  assert.ok(tiers.length >= 1 && tiers.length <= 3);
  assert.ok(tiersMatchSuperConcertMap(tiers));
});

test('tổng ghế ngồi bị kẹp ở 50.000, phần dư chuyển sang khu đứng', () => {
  const tiers = planSuperConcertTiers(200000, 500000);
  assert.equal(totalCapacity(tiers), 200000);
  assert.ok(seatedCapacity(tiers) <= MAX_SEATED_TOTAL);
  assert.ok(tiers.find((t) => t.type === 'DUNG_STAND').capacity > 100000);
});

test('đầu vào xấu không ném lỗi', () => {
  assert.ok(planSuperConcertTiers(NaN).length >= 1);
  assert.ok(planSuperConcertTiers(-5, 'abc').length >= 1);
  assert.equal(tiersMatchSuperConcertMap([]), false);
  assert.equal(tiersMatchSuperConcertMap([{code: 'KHAC'}]), false);
});

test('tiersWithoutMap đổi mọi hạng vé thành vé đứng và giữ nguyên các trường còn lại', () => {
  const out = tiersWithoutMap([{code: 'A', type: 'GHE_NGOI', price: 5, capacity: 9}]);
  assert.deepEqual(out, [{code: 'A', type: 'DUNG_STAND', price: 5, capacity: 9}]);
  assert.deepEqual(tiersWithoutMap(null), []);
});

test('wizard có hai chế độ sơ đồ, khóa mã khu khi dùng sơ đồ mẫu và nút lấy ảnh nghệ sĩ', () => {
  const src = readFileSync(new URL('../src/components/organizer-ui/OrganizerEventWizard.tsx', import.meta.url), 'utf8');
  assert.match(src, /Không có sơ đồ \(liệt kê hạng vé\)/);
  assert.match(src, /Có sơ đồ \(mẫu Super Concert\)/);
  assert.match(src, /planSuperConcertTiers/);
  assert.match(src, /disabled=\{formData\.seatingMapUrl === SUPER_CONCERT_MAP_URL\}/);
  assert.match(src, /Tự động lấy ảnh theo tên/);
  assert.match(src, /findArtistImage/);
});

test('wizard nhớ tên và ảnh lúc nạp để đổi tên nghệ sĩ thì tìm lại ảnh', () => {
  const src = readFileSync(new URL('../src/components/organizer-ui/OrganizerEventWizard.tsx', import.meta.url), 'utf8');
  assert.match(src, /autoArtistImage\.current\[index\] = \{name: String\(artist\.name/);
  assert.match(src, /auto\.name !== name/);
});
