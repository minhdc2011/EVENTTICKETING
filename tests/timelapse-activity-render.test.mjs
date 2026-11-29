import assert from 'node:assert/strict';
import test from 'node:test';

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

const HANG = (id, ten, over = {}) => ({
  khu_vuc_id: id, suat_dien_id: 1, su_kien_id: 1, ten_khu_vuc: ten, ma_khu_vuc: ten, co_quy_tac: true, kich_hoat: true,
  gia_goc: 500000, gia_san: 350000, gia_tran: 750000, gia_hien_hanh: 500000, buoc_nhay: 5000, bien_do: 0.2, nguong_thap: 0.1,
  nguong_cao: 0.5, trong_so_lap_day: 1, trong_so_toc_do: 1, trong_so_thoi_gian: 1, n_total: 40, n_sold: 0, n_hold: 0,
  tong_gio_mo_ban: 14 * 24, ...over,
});

test('OrganizerTimeLapse: hai đường giá, lời nhắc không phải dự báo, biểu đồ có tên truy cập và bảng từng ngày', async () => {
  const TL = await loadComponent('src/components/organizer-ui/OrganizerTimeLapse.tsx', 'OrganizerTimeLapse');
  const html = renderToStaticMarkup(React.createElement(TL, {rows: [HANG(1, 'Demo VIP'), HANG(2, 'Demo Đứng', {n_total: 100})]}));
  assert.match(html, /Chạy nhanh thời gian/);
  assert.match(html, /nếu bạn duyệt/);
  assert.match(html, /nếu không duyệt/);
  assert.match(html, /không đổi theo giá/);
  assert.match(html, /không phải\s+dự báo/);
  assert.equal((html.match(/role="img"/g) ?? []).length, 2);
  assert.match(html, /Xem từng ngày \((<!-- -->)?14/);
  assert.equal((html.match(/<label /g) ?? []).length >= 3, true);
  assert.match(html, /Demo VIP/);
  assert.match(html, /Demo Đứng/);
});

test('OrganizerTimeLapse: khu chưa có quy tắc không được chạy; không khu nào có quy tắc thì giải thích', async () => {
  const TL = await loadComponent('src/components/organizer-ui/OrganizerTimeLapse.tsx', 'OrganizerTimeLapse');
  const mot = renderToStaticMarkup(React.createElement(TL, {rows: [HANG(1, 'A'), HANG(2, 'B', {co_quy_tac: false})]}));
  assert.doesNotMatch(mot, />B</);
  const khong = renderToStaticMarkup(React.createElement(TL, {rows: [HANG(1, 'A', {co_quy_tac: false})]}));
  assert.match(khong, /Chưa có khu nào bật định giá động/);
  assert.doesNotMatch(khong, /role="img"/);
});

test('OrganizerActivityLog: có tiêu đề, lời giải thích che tên và trạng thái ban đầu không lỗi', async () => {
  const Log = await loadComponent('src/components/organizer-ui/OrganizerActivityLog.tsx', 'OrganizerActivityLog');
  const html = renderToStaticMarkup(
    React.createElement(Log, {suKienId: 1, chuKyMs: 0, services: {layHoatDongSuKien: () => new Promise(() => {})}}),
  );
  assert.match(html, /Nhật ký hoạt động/);
  assert.match(html, /tên khách được che một\s+phần/);
  assert.doesNotMatch(html, /role="alert"/);
});
