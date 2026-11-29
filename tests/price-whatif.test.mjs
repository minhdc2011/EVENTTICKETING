import assert from 'node:assert/strict';
import test from 'node:test';

import {CHU_KY_GIO, DO_NHAY_GIA, KICH_BAN_CAU, moPhongWhatIf} from '../src/domain/priceWhatIf.js';
import {computePriceProposal} from '../src/domain/pricingEngine.js';

const QUY_TAC = {
  giaGoc: 1_500_000, giaSan: 1_050_000, giaTran: 2_250_000, buocNhay: 10_000, bienDo: 0.2,
  nguongThap: 0.3, nguongCao: 0.6, trongSoLapDay: 1, trongSoTocDo: 1, trongSoThoiGian: 1,
};
const goc = {quyTac: QUY_TAC, giaHienHanh: 1_500_000, nTotal: 200, nSold: 60, nHold: 0, gioConLai: 170, kichBan: 'dung', doNhay: 'vua'};

test('what-if: deterministic, cùng đầu vào ra cùng kết quả', () => {
  assert.deepEqual(moPhongWhatIf(goc), moPhongWhatIf(goc));
});

test('what-if: giá cố định giữ nguyên và doanh thu = vé bán × giá', () => {
  const kq = moPhongWhatIf(goc);
  assert.equal(kq.ok, true);
  assert.equal(kq.coDinh.soLanDoi, 0);
  assert.ok(kq.coDinh.diemGia.every((d) => d.gia === 1_500_000));
  assert.ok(Math.abs(kq.coDinh.doanhThu - kq.coDinh.daBan * 1_500_000) < 1);
  // Đúng kỳ vọng + giá cố định: bán vừa hết số vé còn trống (140 vé).
  assert.ok(Math.abs(kq.coDinh.daBan - 140) < 1e-6);
});

test('what-if: mọi mức giá động nằm trong sàn–trần và mỗi bước không vượt biên độ', () => {
  for (const k of KICH_BAN_CAU) {
    for (const d of DO_NHAY_GIA) {
      const kq = moPhongWhatIf({...goc, kichBan: k.ma, doNhay: d.ma});
      assert.equal(kq.ok, true);
      const g = kq.dong.diemGia.map((x) => x.gia);
      for (const v of g) assert.ok(v >= 1_050_000 && v <= 2_250_000, `${k.ma}/${d.ma}: ${v}`);
      for (let i = 1; i < g.length; i += 1) {
        // Làm tròn theo bước giá có thể thêm tối đa nửa bước.
        assert.ok(Math.abs(g[i] - g[i - 1]) <= g[i - 1] * 0.2 + 10_000, `${k.ma}/${d.ma}: ${g[i - 1]} -> ${g[i]}`);
      }
    }
  }
});

test('what-if: chu kỳ đầu của giá động khớp đúng computePriceProposal', () => {
  const kq = moPhongWhatIf({...goc, kichBan: 'manh', u0: 1.6});
  const ref = computePriceProposal({
    rule: {
      basePrice: 1_500_000, floor: 1_050_000, ceiling: 2_250_000, step: 10_000, maxChange: 0.2,
      lowFill: 0.3, highFill: 0.6, wFill: 1, wVelocity: 1, wTime: 1,
    },
    currentPrice: 1_500_000, totalSeats: 200, soldSeats: 60, heldSeats: 0, hoursRemaining: 170, velocityRatio: 1.6,
  });
  assert.equal(kq.dong.diemGia[1].gia, ref.shouldPropose ? ref.proposedPrice : 1_500_000);
});

test('what-if: cầu yếu và nhạy giá cao thì giá động có thể thua giữ giá (không luôn thắng)', () => {
  const tong = [];
  for (const k of KICH_BAN_CAU) {
    for (const d of DO_NHAY_GIA) tong.push(moPhongWhatIf({...goc, kichBan: k.ma, doNhay: d.ma}).huong);
  }
  assert.ok(tong.includes('TANG'));
  assert.ok(tong.includes('GIAM'), 'phải có tổ hợp giá động thua để kết luận trung thực');
});

test('what-if: bán hết vé thì không bán vượt số vé trống', () => {
  const kq = moPhongWhatIf({...goc, kichBan: 'manh', doNhay: 'thap'});
  assert.ok(kq.dong.daBan <= 140 + 1e-6);
  assert.ok(kq.coDinh.daBan <= 140 + 1e-6);
  assert.ok(kq.dong.hetVeLuc === null || kq.dong.hetVeLuc <= 170);
});

test('what-if: số chu kỳ theo giờ còn lại và giữ chỗ làm giảm vé trống', () => {
  const kq = moPhongWhatIf({...goc, nHold: 20, gioConLai: 30});
  assert.equal(kq.soChuKy, Math.ceil(30 / CHU_KY_GIO));
  assert.equal(kq.conTrongBanDau, 120);
});

test('what-if: từ chối dữ liệu thiếu, không hợp lệ hoặc hết vé trống', () => {
  assert.deepEqual(moPhongWhatIf(null), {ok: false, lyDo: 'THIEU_DU_LIEU'});
  assert.equal(moPhongWhatIf({...goc, kichBan: 'khong-co'}).ok, false);
  assert.equal(moPhongWhatIf({...goc, giaHienHanh: null}).lyDo, 'THIEU_DU_LIEU');
  assert.equal(moPhongWhatIf({...goc, giaHienHanh: -5}).lyDo, 'DU_LIEU_KHONG_HOP_LE');
  assert.equal(moPhongWhatIf({...goc, gioConLai: 0}).lyDo, 'DU_LIEU_KHONG_HOP_LE');
  assert.equal(moPhongWhatIf({...goc, nSold: 200}).lyDo, 'HET_VE_TRONG');
  assert.equal(moPhongWhatIf({...goc, nSold: 150, nHold: 50}).lyDo, 'HET_VE_TRONG');
});

test('what-if: quy tắc sai (giá gốc ngoài sàn–trần) thì giá động không đổi, không ném lỗi', () => {
  const kq = moPhongWhatIf({...goc, quyTac: {...QUY_TAC, giaGoc: 9_000_000}});
  assert.equal(kq.ok, true);
  assert.equal(kq.dong.soLanDoi, 0);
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

const HANG = {
  khu_vuc_id: 1, suat_dien_id: 1, su_kien_id: 1, ten_khu_vuc: 'Khu VIP', ma_khu_vuc: 'VIP',
  co_quy_tac: true, kich_hoat: true, gia_goc: 1_500_000, gia_san: 1_050_000, gia_tran: 2_250_000, gia_hien_hanh: 1_500_000,
  buoc_nhay: 10_000, bien_do: 0.2, nguong_thap: 0.3, nguong_cao: 0.6,
  trong_so_lap_day: 1, trong_so_toc_do: 1, trong_so_thoi_gian: 1,
  n_total: 200, n_sold: 60, n_hold: 0, t_rem_gio: 170, v_actual: null, v_target: null,
};

test('OrganizerPriceWhatIf: có nhãn cho ba ô chọn, hai biểu đồ role=img và lời nhắc không phải dự báo', async () => {
  const WhatIf = await loadComponent('src/components/organizer-ui/OrganizerPriceWhatIf.tsx', 'OrganizerPriceWhatIf');
  const html = renderToStaticMarkup(React.createElement(WhatIf, {rows: [HANG], moPhong: true}));
  assert.match(html, /Nếu giữ giá thì sao\?/);
  assert.match(html, /\[MÔ PHỎNG\]/);
  assert.equal((html.match(/<label /g) ?? []).length, 3);
  assert.equal((html.match(/role="img"/g) ?? []).length, 2);
  assert.match(html, /không phải dự báo/);
  assert.match(html, /Chênh lệch/);
  assert.match(html, /Xem dạng bảng/);
});

test('OrganizerPriceWhatIf: khu hết vé trống hoặc thiếu số liệu thì giải thích, không vẽ biểu đồ', async () => {
  const WhatIf = await loadComponent('src/components/organizer-ui/OrganizerPriceWhatIf.tsx', 'OrganizerPriceWhatIf');
  const het = renderToStaticMarkup(React.createElement(WhatIf, {rows: [{...HANG, n_sold: 200}], moPhong: false}));
  assert.match(het, /đã hết vé trống/);
  assert.doesNotMatch(het, /role="img"/);
  const thieu = renderToStaticMarkup(React.createElement(WhatIf, {rows: [{...HANG, t_rem_gio: null}], moPhong: false}));
  assert.match(thieu, /Chưa đủ số liệu/);
  assert.equal(renderToStaticMarkup(React.createElement(WhatIf, {rows: [], moPhong: false})), '');
});
