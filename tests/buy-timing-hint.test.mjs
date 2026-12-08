import assert from 'node:assert/strict';
import test from 'node:test';

import {LUU_Y_GOI_Y, goiYThoiDiemMua} from '../src/domain/buyTimingHint.js';

const NOW = Date.parse('2026-11-29T12:00:00+07:00');
const GIO = 3_600_000;

test('sắp hết vé và gần giờ đóng bán: nên mua sớm, nêu đủ lý do', () => {
  const g = goiYThoiDiemMua({tong: 100, conLai: 8, gioConLai: 40, now: NOW});
  assert.equal(g.muc, 'NEN_MUA_SOM');
  assert.equal(g.tieuDe, 'Nên mua sớm');
  assert.ok(g.lyDo.some((x) => /Chỉ còn 8 vé/.test(x)));
  assert.ok(g.lyDo.some((x) => /Sắp đóng bán và vé đã bán nhanh/.test(x)));
});

test('vé còn nhiều sát giờ đóng bán: có thể chờ (áp lực giảm giá)', () => {
  const g = goiYThoiDiemMua({tong: 1000, conLai: 900, gioConLai: 40, now: NOW});
  assert.equal(g.muc, 'CO_THE_CHO');
  assert.ok(g.apLuc < 0);
  assert.ok(g.lyDo.some((x) => /Còn nhiều vé/.test(x)));
});

test('giữa chừng, vé vừa phải: giá khá ổn định và có câu lý do mặc định', () => {
  const g = goiYThoiDiemMua({tong: 100, conLai: 50, gioConLai: 400, now: NOW});
  assert.equal(g.muc, 'ON_DINH');
  assert.equal(g.lyDo.length, 1);
  assert.match(g.lyDo[0], /chưa tạo áp lực/);
});

test('giá vừa tăng và vé không dư thừa thì nghiêng về mua sớm; vừa tăng mà vé còn rất nhiều thì không ép', () => {
  const tang = {giaCu: 1_000_000, giaMoi: 1_100_000, thoiGian: NOW - 3 * GIO};
  const a = goiYThoiDiemMua({tong: 100, conLai: 50, gioConLai: 400, bienDong: tang, now: NOW});
  assert.equal(a.muc, 'NEN_MUA_SOM');
  assert.ok(a.lyDo.some((x) => /vừa tăng/.test(x)));
  // Sát giờ đóng bán mà còn 90% vé: áp lực giảm mạnh hơn lần tăng vừa rồi.
  const b = goiYThoiDiemMua({tong: 1000, conLai: 900, gioConLai: 40, bienDong: tang, now: NOW});
  assert.notEqual(b.muc, 'NEN_MUA_SOM');
});

test('lần đổi giá cũ quá 24 giờ thì không tính', () => {
  const cu = {giaCu: 1_000_000, giaMoi: 1_100_000, thoiGian: NOW - 30 * GIO};
  const g = goiYThoiDiemMua({tong: 100, conLai: 50, gioConLai: 400, bienDong: cu, now: NOW});
  assert.equal(g.muc, 'ON_DINH');
  assert.ok(!g.lyDo.some((x) => /vừa tăng/.test(x)));
});

test('hết vé, dữ liệu thiếu hoặc vô lý thì không gợi ý', () => {
  assert.equal(goiYThoiDiemMua({tong: 100, conLai: 0, gioConLai: 40, now: NOW}), null);
  assert.equal(goiYThoiDiemMua({tong: 0, conLai: 0, gioConLai: 40, now: NOW}), null);
  assert.equal(goiYThoiDiemMua({tong: 100, conLai: 120, gioConLai: 40, now: NOW}), null);
  assert.equal(goiYThoiDiemMua({tong: 100, conLai: 10, gioConLai: null, now: NOW}), null);
  assert.equal(goiYThoiDiemMua({tong: 'x', conLai: 10, gioConLai: 5, now: NOW}), null);
});

test('lưu ý nói rõ đây không phải dự đoán', () => {
  assert.match(LUU_Y_GOI_Y, /không phải dự đoán/);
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
  {id: 11, name: 'VIP', code: 'VIP', price: 1_650_000, color: '#d8ff3e', description: '', capacity: 100, available: 6},
  {id: 12, name: 'Phổ thông', code: 'GA', price: 500_000, color: '#6ea8ff', description: '', capacity: 1000, available: 900},
];

test('TicketTiersSection: có gợi ý từng hạng vé khi biết giờ đóng bán, kèm lưu ý không phải dự đoán', async () => {
  const Section = await loadComponent('src/components/event-template/TicketTiersSection.tsx', 'TicketTiersSection');
  const dong = new Date(Date.now() + 40 * GIO).toISOString();
  const html = renderToStaticMarkup(React.createElement(Section, {tiers: TIERS, tierState: 'ready', saleCloseAt: dong}));
  assert.equal((html.match(/data-od-id="buy-timing-hint"/g) ?? []).length, 2);
  assert.match(html, /Gợi ý: (<!-- -->)?Nên mua sớm/);
  assert.match(html, /Gợi ý: (<!-- -->)?Có thể chờ/);
  assert.match(html, /không phải dự đoán/);
});

test('TicketTiersSection: không biết giờ đóng bán thì không đưa gợi ý và không nhắc lưu ý', async () => {
  const Section = await loadComponent('src/components/event-template/TicketTiersSection.tsx', 'TicketTiersSection');
  const html = renderToStaticMarkup(React.createElement(Section, {tiers: TIERS, tierState: 'ready'}));
  assert.doesNotMatch(html, /buy-timing-hint/);
  assert.doesNotMatch(html, /không phải dự đoán/);
});

test('TicketTiersSection: hạng hết vé ẩn giá, chỉ báo biến động và gợi ý', async () => {
  const Section = await loadComponent('src/components/event-template/TicketTiersSection.tsx', 'TicketTiersSection');
  const dong = new Date(Date.now() + 40 * GIO).toISOString();
  const priceChanges = new Map([[11, {giaCu: 1_500_000, giaMoi: 1_650_000, thoiGian: Date.now() - GIO}]]);
  const tiers = [{...TIERS[0], available: 0}];
  const html = renderToStaticMarkup(React.createElement(Section, {tiers, tierState: 'ready', saleCloseAt: dong, priceChanges}));
  assert.match(html, /Đã hết vé/);
  assert.doesNotMatch(html, /1\.650\.000|1\.500\.000|price-change-indicator|buy-timing-hint/);
});
