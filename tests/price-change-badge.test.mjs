import assert from 'node:assert/strict';
import test from 'node:test';

import {
  HIEU_LUC_CHI_BAO_GIO,
  chiBaoBienDongGia,
  chuanHoaBienDongCongKhai,
  gomBienDongTheoKhu,
  thoiGianDoiGia,
} from '../src/domain/priceChangeBadge.js';

const NOW = Date.parse('2026-11-29T12:00:00+07:00');
const truoc = (ms) => new Date(NOW - ms).toISOString();
const PHUT = 60_000;
const GIO = 3_600_000;

test('chuanHoaBienDongCongKhai đọc dạng RPC và dạng nhật ký mô phỏng, bỏ dòng hỏng hoặc không đổi giá', () => {
  const a = chuanHoaBienDongCongKhai({khu_vuc_id: 3, gia_cu: '1500000', gia_moi: 1_650_000, thoi_gian_ap_dung: truoc(PHUT)});
  assert.deepEqual(a, {khuVucId: 3, giaCu: 1_500_000, giaMoi: 1_650_000, thoiGian: NOW - PHUT});
  const b = chuanHoaBienDongCongKhai({KhuVucID: 4, GiaCu: 800000, GiaMoi: 700000, ThoiGianApDung: truoc(PHUT)});
  assert.equal(b.giaMoi, 700_000);
  assert.equal(chuanHoaBienDongCongKhai({khu_vuc_id: 1, gia_cu: 5, gia_moi: 5, thoi_gian_ap_dung: truoc(0)}), null);
  assert.equal(chuanHoaBienDongCongKhai({khu_vuc_id: 1, gia_cu: 0, gia_moi: 5, thoi_gian_ap_dung: truoc(0)}), null);
  assert.equal(chuanHoaBienDongCongKhai({khu_vuc_id: 1, gia_cu: 4, gia_moi: 5, thoi_gian_ap_dung: 'rác'}), null);
  assert.equal(chuanHoaBienDongCongKhai(null), null);
});

test('thoiGianDoiGia: vừa xong, phút, giờ, rồi giờ cụ thể', () => {
  assert.equal(thoiGianDoiGia(NOW - 20_000, NOW), 'vừa xong');
  assert.equal(thoiGianDoiGia(NOW - 25 * PHUT, NOW), '25 phút trước');
  assert.equal(thoiGianDoiGia(NOW - 3 * GIO, NOW), '3 giờ trước');
  assert.match(thoiGianDoiGia(NOW - 30 * GIO, NOW), /^\d{2}:\d{2} \d{2}\/\d{2}$/);
});

test('chiBaoBienDongGia: tăng và giảm, có mức đổi và thời điểm', () => {
  const tang = chiBaoBienDongGia({
    bienDong: {khuVucId: 1, giaCu: 1_500_000, giaMoi: 1_650_000, thoiGian: NOW - 25 * PHUT},
    giaHienHanh: 1_650_000,
    now: NOW,
  });
  assert.equal(tang.huong, 'TANG');
  assert.equal(tang.nhanNgan, 'Tăng 10%');
  assert.equal(tang.thoiGianText, '25 phút trước');
  assert.match(tang.mota, /tăng 10% so với mức trước/);

  const giam = chiBaoBienDongGia({
    bienDong: {khuVucId: 2, giaCu: 800_000, giaMoi: 760_000, thoiGian: NOW - 2 * GIO},
    giaHienHanh: 760_000,
    now: NOW,
  });
  assert.equal(giam.huong, 'GIAM');
  assert.equal(giam.nhanNgan, 'Giảm 5%');

  const le = chiBaoBienDongGia({
    bienDong: {khuVucId: 3, giaCu: 520_000, giaMoi: 470_000, thoiGian: NOW - PHUT},
    giaHienHanh: 470_000,
    now: NOW,
  });
  assert.equal(le.nhanNgan, 'Giảm 9,6%');
});

test('chiBaoBienDongGia: không hiện khi hết hiệu lực, giá đã khác lần đổi đó, hoặc thiếu dữ liệu', () => {
  const bd = {khuVucId: 1, giaCu: 100_000, giaMoi: 120_000, thoiGian: NOW - 10 * GIO};
  assert.ok(chiBaoBienDongGia({bienDong: bd, giaHienHanh: 120_000, now: NOW}));
  assert.equal(chiBaoBienDongGia({bienDong: bd, giaHienHanh: 130_000, now: NOW}), null, 'giá đã đổi theo đường khác');
  assert.equal(
    chiBaoBienDongGia({bienDong: {...bd, thoiGian: NOW - (HIEU_LUC_CHI_BAO_GIO + 1) * GIO}, giaHienHanh: 120_000, now: NOW}),
    null,
    'đã quá hiệu lực',
  );
  assert.equal(chiBaoBienDongGia({bienDong: {...bd, thoiGian: NOW + 10 * PHUT}, giaHienHanh: 120_000, now: NOW}), null, 'thời điểm ở tương lai');
  assert.equal(chiBaoBienDongGia({bienDong: null, giaHienHanh: 120_000, now: NOW}), null);
  assert.equal(chiBaoBienDongGia({bienDong: bd, giaHienHanh: null, now: NOW}), null);
});

test('gomBienDongTheoKhu: lấy dòng mới nhất của từng khu và bỏ dòng hỏng', () => {
  const map = gomBienDongTheoKhu([
    {khu_vuc_id: 1, gia_cu: 100, gia_moi: 110, thoi_gian_ap_dung: truoc(5 * GIO)},
    {khu_vuc_id: 1, gia_cu: 110, gia_moi: 121, thoi_gian_ap_dung: truoc(1 * GIO)},
    {khu_vuc_id: 2, gia_cu: 5, gia_moi: 5, thoi_gian_ap_dung: truoc(1 * GIO)},
    null,
  ]);
  assert.equal(map.size, 1);
  assert.equal(map.get(1).giaMoi, 121);
  assert.equal(gomBienDongTheoKhu(undefined).size, 0);
});

// ---------------------------------------------------------------- render component (SSR)
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

async function loadComponent(entry, exportName) {
  const built = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'test-stubs',
        setup(b) {
          b.onResolve({filter: /^react(\/jsx-runtime)?$/}, (args) => ({path: import.meta.resolve(args.path), external: true}));
          b.onResolve({filter: /\.css$/}, () => ({path: 'css', namespace: 'stub'}));
          b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: '', loader: 'js'}));
        },
      },
    ],
  });
  const url = `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`;
  return (await import(url))[exportName];
}

const TIERS = [
  {id: 11, name: 'VIP', code: 'VIP', price: 1_650_000, color: '#d8ff3e', description: '', capacity: 100, available: 20},
  {id: 12, name: 'Tiêu chuẩn', code: 'STD', price: 800_000, color: '#6ea8ff', description: '', capacity: 300, available: 135},
];

test('TicketTiersSection: hiện chỉ báo đúng hạng vé, kèm câu giữ giá lúc giữ chỗ', async () => {
  const Section = await loadComponent('src/components/event-template/TicketTiersSection.tsx', 'TicketTiersSection');
  const bienDong = new Map([[11, {khuVucId: 11, giaCu: 1_500_000, giaMoi: 1_650_000, thoiGian: Date.now() - 25 * PHUT}]]);
  const html = renderToStaticMarkup(
    React.createElement(Section, {tiers: TIERS, tierState: 'ready', priceChanges: bienDong}),
  );
  assert.equal((html.match(/data-od-id="price-change-indicator"/g) ?? []).length, 1);
  assert.match(html, /Tăng 10%/);
  assert.match(html, /25 phút trước/);
  assert.match(html, /giá lúc đó được chốt/);
  // Chỉ báo nằm trong thẻ của VIP, không phải thẻ Tiêu chuẩn.
  const vip = html.indexOf('VIP');
  const std = html.indexOf('Tiêu chuẩn');
  const badge = html.indexOf('price-change-indicator');
  assert.ok(badge > vip && badge < std);
});

test('TicketTiersSection: không có biến động thì không hiện chỉ báo', async () => {
  const Section = await loadComponent('src/components/event-template/TicketTiersSection.tsx', 'TicketTiersSection');
  const html = renderToStaticMarkup(React.createElement(Section, {tiers: TIERS, tierState: 'ready'}));
  assert.doesNotMatch(html, /price-change-indicator/);
  const cu = new Map([[11, {khuVucId: 11, giaCu: 1, giaMoi: 1_650_000, thoiGian: Date.now() - 100 * GIO}]]);
  const html2 = renderToStaticMarkup(React.createElement(Section, {tiers: TIERS, tierState: 'ready', priceChanges: cu}));
  assert.doesNotMatch(html2, /price-change-indicator/);
});
