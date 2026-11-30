import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const doc = (p) => readFile(p, 'utf8');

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
  gia_goc: 500000, gia_san: 350000, gia_tran: 750000, gia_hien_hanh: 500000, buoc_nhay: 5000, bien_do: 0.2, nguong_thap: 0.3,
  nguong_cao: 0.6, trong_so_lap_day: 1, trong_so_toc_do: 1, trong_so_thoi_gian: 1, n_total: 40, n_sold: 0, n_hold: 0,
  tong_gio_mo_ban: 20 * 24, ...over,
});

test('Chạy nhanh thời gian: không còn ô chọn số ngày, luôn chạy hết thời gian mở bán', async () => {
  const TL = await loadComponent('src/components/organizer-ui/OrganizerTimeLapse.tsx', 'OrganizerTimeLapse');
  const html = renderToStaticMarkup(React.createElement(TL, {rows: [HANG(1, 'Demo VIP')]}));
  assert.doesNotMatch(html, /Chạy từ ngày mở bán đến ngày/);
  assert.match(html, /Xem từng ngày \((<!-- -->)?20/, 'mở bán 20 ngày thì hiện đủ 20 ngày');
  const src = await doc('src/components/organizer-ui/OrganizerTimeLapse.tsx');
  assert.doesNotMatch(src, /\[1, 3, 7, 14, 21, 30\]/);
  assert.match(src, /soNgay: SO_NGAY_TOI_DA/);
});

test('Thử thông số: có ba mẫu, sáu ô nhập có nhãn, nút về cấu hình đang lưu; chưa thử thì chưa có đường thử', async () => {
  const TL = await loadComponent('src/components/organizer-ui/OrganizerTimeLapse.tsx', 'OrganizerTimeLapse');
  const html = renderToStaticMarkup(React.createElement(TL, {rows: [HANG(1, 'Demo VIP')], onDungThongSo: () => {}}));
  assert.match(html, /Thử thông số khác \(không lưu\)/);
  for (const mau of ['Thận trọng', 'Cân bằng', 'Tích cực']) assert.match(html, new RegExp(`<strong>${mau}</strong>`));
  for (const nhan of ['Tốc độ đổi giá tối đa mỗi lần \\(%\\)', 'Ngưỡng lấp đầy thấp', 'Ngưỡng lấp đầy cao', 'Trọng số lấp đầy', 'Trọng số tốc độ bán', 'Trọng số thời gian']) {
    assert.match(html, new RegExp(`<label[^>]*>${nhan}`));
  }
  assert.match(html, /Về cấu hình đang lưu/);
  assert.match(html, /Dùng thông số này ở Cấu hình/);
  assert.doesNotMatch(html, /org-tl-line-thu/, 'chưa thử thì không vẽ đường thử');
  assert.doesNotMatch(html, /Đang thử/);
  // Ô không sửa hiển thị đúng giá trị đang lưu của khu đầu tiên (20% và các ngưỡng, trọng số).
  assert.match(html, /name="thu-bienDoPhanTram"[^>]*value="20"/);
  assert.match(html, /name="thu-nguongCao"[^>]*value="0.6"/);
});

test('không có onDungThongSo thì ẩn nút áp dụng; lời nhắc không so doanh thu giữa hai bộ thông số', async () => {
  const TL = await loadComponent('src/components/organizer-ui/OrganizerTimeLapse.tsx', 'OrganizerTimeLapse');
  const html = renderToStaticMarkup(React.createElement(TL, {rows: [HANG(1, 'Demo VIP')]}));
  assert.doesNotMatch(html, /Dùng thông số này ở Cấu hình/);
  assert.match(html, /không so\s+doanh thu/);
});

test('lỗi bố cục ô nhập: border-box để không tràn cột và chồng lên ô bên cạnh', async () => {
  const css = await doc('src/components/organizer-ui/organizer-pricing.css');
  const rule = css.match(/\.org-pricing-panel \.org-input,\s*\.org-pricing-panel \.org-select \{[^}]*\}/)[0];
  assert.match(rule, /box-sizing:\s*border-box/);
  assert.match(rule, /max-width:\s*100%/);
});

test('nối mô phỏng với form Cấu hình: nút điền bản nháp, mỗi lần bấm điền đúng một lần, không tự lưu', async () => {
  const panel = await doc('src/components/organizer-ui/OrganizerPricingPanel.tsx');
  assert.match(panel, /onDungThongSo=\{\(thu\) => \{\s*setBanNhap\(\{id: Date\.now\(\), thu\}\);\s*setView\('cau-hinh'\);/);
  assert.match(panel, /banNhap=\{banNhap\}/);
  const cfg = await doc('src/components/organizer-ui/OrganizerPricingConfig.tsx');
  assert.match(cfg, /banNhapDaDung\.current === banNhap\.id\) return;/);
  assert.match(cfg, /dienThongSoThuVaoForm\(values, banNhap\.thu\)/);
  assert.match(cfg, /setChuaLuu\(true\);\s*setMoNangCao\(true\);/);
  assert.match(cfg, /data-od-id="pricing-ban-nhap"/);
  // Trong effect điền bản nháp không được gọi dịch vụ lưu.
  const effect = cfg.match(/const banNhapDaDung[\s\S]*?\}, \[banNhap\]\);/)[0];
  assert.doesNotMatch(effect, /luuCauHinhGia|saveConfig|datCheDoDuyet/);
});
