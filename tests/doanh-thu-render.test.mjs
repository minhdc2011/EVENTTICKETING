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
          b.onResolve({filter: /^@supabase\/supabase-js$/}, () => ({path: 'supabase', namespace: 'stub'}));
          b.onResolve({filter: /\.css$/}, () => ({path: 'css', namespace: 'stub'}));
          b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: 'export const createClient = () => null;', loader: 'js'}));
        },
      },
    ],
  });
  const url = `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`;
  return (await import(url))[exportName];
}

const khongGoi = new Proxy({}, {get: () => () => Promise.reject(new Error('không được gọi khi render tĩnh'))});
const ROWS = [
  {khu_vuc_id: 1, suat_dien_id: 10, ten_khu_vuc: 'VIP'},
  {khu_vuc_id: 2, suat_dien_id: 10, ten_khu_vuc: 'Đứng'},
];

test('Doanh thu: mock → lời nhắc; Supabase → form kế hoạch với chi phí cố định bắt buộc', async () => {
  const RV = await loadComponent('src/components/organizer-ui/OrganizerRevenue.tsx', 'OrganizerRevenue');
  assert.match(renderToStaticMarkup(React.createElement(RV, {rows: ROWS, toChucId: 'o', services: khongGoi})), /VITE_USE_MOCK_DATA=false/);
  const html = renderToStaticMarkup(React.createElement(RV, {rows: ROWS, toChucId: 'o', services: khongGoi, boQuaMock: true}));
  assert.match(html, /Kế hoạch doanh thu/);
  assert.match(html, /Chi phí cố định \(đ\)<!-- -->\s*\*|Chi phí cố định \(đ\) \*/);
  assert.match(html, /RevenueGuard/);
});
