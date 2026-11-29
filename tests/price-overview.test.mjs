import assert from 'node:assert/strict';
import test from 'node:test';

import {danhGiaGiaKhu} from '../src/domain/priceOverview.js';

const base = {
  nTotal: 100, nSold: 10, nHold: 0, giaHienHanh: 1_000_000, giaGoc: 1_000_000, giaSan: 700_000, giaTran: 1_500_000,
  tRemGio: 400, coQuyTac: true, kichHoat: true, coPending: false,
};

test('khu chưa bật giá động hoặc đang tắt: nói giá đang cố định', () => {
  assert.equal(danhGiaGiaKhu({...base, coQuyTac: false}).muc, 'CHUA_BAT');
  assert.equal(danhGiaGiaKhu({...base, kichHoat: false}).muc, 'CHUA_BAT');
  assert.match(danhGiaGiaKhu({...base, coQuyTac: false}).nhanXet, /giá đang cố định/);
});

test('hết vé và đang chờ duyệt được báo trước các nhận xét khác', () => {
  assert.equal(danhGiaGiaKhu({...base, nSold: 100}).muc, 'HET_VE');
  const cho = danhGiaGiaKhu({...base, nSold: 80, coPending: true});
  assert.equal(cho.muc, 'CHO_DUYET');
});

test('bán tốt mà giá chưa tăng: có thể nâng giá, nói bằng số vé đã bán', () => {
  const d = danhGiaGiaKhu({...base, nSold: 80});
  assert.equal(d.muc, 'NEN_TANG');
  assert.match(d.nhanXet, /Bán tốt \(80%\)/);
  assert.equal(d.daBan, 80);
  assert.equal(d.conLai, 20);
});

test('bán tốt và giá sát trần: hợp lý, hết dư địa tăng', () => {
  const d = danhGiaGiaKhu({...base, nSold: 80, giaHienHanh: 1_480_000});
  assert.equal(d.muc, 'HOP_LY');
  assert.match(d.nhanXet, /sát giá trần/);
});

test('bán chậm sát giờ mà giá vẫn cao: cân nhắc giảm; bán chậm mà giá đã ở sàn: hợp lý', () => {
  const giam = danhGiaGiaKhu({...base, nSold: 10, tRemGio: 100});
  assert.equal(giam.muc, 'NEN_GIAM');
  assert.match(giam.nhanXet, /cân nhắc giảm giá/);
  const san = danhGiaGiaKhu({...base, nSold: 10, giaHienHanh: 700_000, tRemGio: 100});
  assert.equal(san.muc, 'HOP_LY');
  assert.match(san.nhanXet, /mức sàn/);
});

test('giá sát trần mà mới bán ít: giá có thể đang cao', () => {
  const d = danhGiaGiaKhu({...base, nSold: 40, giaHienHanh: 1_480_000});
  assert.equal(d.muc, 'NEN_GIAM');
  assert.match(d.nhanXet, /sát trần/);
});

test('tình hình bình thường: hợp lý; tính đúng so với giá gốc và vị trí trong khung', () => {
  const d = danhGiaGiaKhu({...base, nSold: 45, giaHienHanh: 1_100_000});
  assert.equal(d.muc, 'HOP_LY');
  assert.ok(Math.abs(d.soVoiGoc - 0.1) < 1e-9);
  assert.ok(Math.abs(d.viTriKhung - 0.5) < 1e-9);
});

test('vé đang giữ chỗ tính nửa vào tỷ lệ bán; thiếu số liệu thì không nhận xét bừa', () => {
  const d = danhGiaGiaKhu({...base, nSold: 50, nHold: 20});
  assert.ok(Math.abs(d.tyLeBan - 0.6) < 1e-9);
  assert.equal(danhGiaGiaKhu({}).muc, 'THIEU_SO_LIEU');
  assert.equal(danhGiaGiaKhu({...base, nTotal: 0}).muc, 'THIEU_SO_LIEU');
  assert.equal(danhGiaGiaKhu({...base, giaHienHanh: null}).muc, 'THIEU_SO_LIEU');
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
    define: {'import.meta.env': '{}'},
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

const HANG = (id, ten, over) => ({
  khu_vuc_id: id, suat_dien_id: 1, su_kien_id: 1, ten_khu_vuc: ten, ma_khu_vuc: ten, n_total: 100, n_sold: 80, n_hold: 0,
  gia_hien_hanh: 1_000_000, gia_goc: 1_000_000, gia_san: 700_000, gia_tran: 1_500_000, t_rem_gio: 300,
  co_quy_tac: true, kich_hoat: true, co_pending: false, ...over,
});

test('OrganizerPriceOverview: tóm tắt số vé đã bán, bảng từng khu, nhận xét và lối tới đề xuất', async () => {
  const Ov = await loadComponent('src/components/organizer-ui/OrganizerPriceOverview.tsx', 'OrganizerPriceOverview');
  const html = renderToStaticMarkup(
    React.createElement(Ov, {
      moPhong: true,
      onGoto: () => {},
      rows: [HANG(1, 'VIP', {}), HANG(2, 'Phổ thông', {n_sold: 5, co_quy_tac: false}), HANG(3, 'Đứng', {co_pending: true})],
    }),
  );
  assert.match(html, /Tình hình bán và giá hiện tại/);
  assert.match(html, /\[MÔ PHỎNG\]/);
  assert.match(html, /Đã bán <strong[^>]*>(<!-- -->)?165/);
  assert.match(html, /Có (<!-- -->)?<strong>(<!-- -->)?1(<!-- -->)?<\/strong>(<!-- -->)? khu đang chờ bạn duyệt giá/);
  assert.match(html, /Xem đề xuất/);
  assert.match(html, /Có thể tăng/);
  assert.match(html, /Chưa bật giá động/);
  assert.match(html, /Chờ bạn duyệt/);
  assert.equal(renderToStaticMarkup(React.createElement(Ov, {rows: [], moPhong: false})), '');
});
