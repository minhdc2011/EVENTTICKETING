import assert from 'node:assert/strict';
import test from 'node:test';

import {
  chuanHoaNhatKy,
  dinhDangPhanTram,
  giaiThichYeuTo,
  kePhachDeXuatGia,
  tacDongDoanhThu,
  xayChuoiGia,
} from '../src/domain/priceInsight.js';

const gan = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('giaiThichYeuTo khớp ví dụ 1 trong tài liệu bài toán (VIP A)', () => {
  const kq = giaiThichYeuTo({r: 0.775, u: 1.6, tRem: 96, giaGoc: 1_500_000});
  assert.equal(kq.duDuLieu, true);
  gan(kq.yeuTo[0].delta, 0.13125);
  gan(kq.yeuTo[1].delta, 0.06);
  assert.equal(kq.yeuTo[2].delta, 0);
  gan(kq.tong, 0.19125);
  gan(kq.giaTho, 1_786_875, 1e-4);
  assert.deepEqual(kq.yeuTo.map((y) => y.huong), ['TANG', 'TANG', 'GIU']);
});

test('giaiThichYeuTo: khu ế sát giờ giảm ở cả ba yếu tố', () => {
  const kq = giaiThichYeuTo({r: 0.2, u: 0.4, tRem: 48, giaGoc: 1_000_000});
  assert.deepEqual(kq.yeuTo.map((y) => y.huong), ['GIAM', 'GIAM', 'GIAM']);
  gan(kq.yeuTo[2].delta, -0.12);
  assert.ok(kq.tong < 0);
});

test('giaiThichYeuTo nhân trọng số và dùng ngưỡng cấu hình', () => {
  const kq = giaiThichYeuTo({
    r: 0.5, u: 1, tRem: 200, nguongThap: 0.4, nguongCao: 0.45, trongSoLapDay: 0.5,
  });
  // r=0,5 > ngưỡng cao 0,45: 0,30 * 0,05 / 0,55, nhân trọng số 0,5
  gan(kq.yeuTo[0].delta, 0.5 * ((0.3 * 0.05) / 0.55));
});

test('giaiThichYeuTo: u = 0 nói là chưa bán được vé, không viết "bằng 0 lần"', () => {
  const kq = giaiThichYeuTo({r: 0.55, u: 0, tRem: 170, giaGoc: 520_000});
  assert.match(kq.yeuTo[1].giaiThich, /Chưa bán được vé nào/);
  assert.doesNotMatch(kq.yeuTo[1].giaiThich, /bằng 0 lần/);
});

test('giaiThichYeuTo thiếu dữ liệu thì không tính tổng', () => {
  const kq = giaiThichYeuTo({r: 0.5, u: null, tRem: 100, giaGoc: 1_000_000});
  assert.equal(kq.duDuLieu, false);
  assert.equal(kq.tong, null);
  assert.equal(kq.giaTho, null);
  assert.equal(kq.yeuTo[1].delta, null);
});

test('tacDongDoanhThu: giá tăng thì hòa vốn dưới 100%, chênh lệch theo số vé còn trống', () => {
  const t = tacDongDoanhThu({giaHienHanh: 1_500_000, giaDeXuat: 1_790_000, nTotal: 200, nSold: 150, nHold: 10});
  assert.equal(t.conTrong, 40);
  assert.equal(t.chenhLech, 40 * 290_000);
  assert.equal(t.huong, 'TANG');
  gan(t.hoaVonKhoiLuong, 1_500_000 / 1_790_000);
  assert.ok(t.hoaVonKhoiLuong < 1);
});

test('tacDongDoanhThu: giá giảm thì hòa vốn trên 100% và hết vé thì bằng 0', () => {
  const g = tacDongDoanhThu({giaHienHanh: 1_000_000, giaDeXuat: 800_000, nTotal: 100, nSold: 20});
  assert.equal(g.huong, 'GIAM');
  assert.ok(g.hoaVonKhoiLuong > 1);
  const het = tacDongDoanhThu({giaHienHanh: 1_000_000, giaDeXuat: 1_100_000, nTotal: 50, nSold: 50, nHold: 0});
  assert.equal(het.conTrong, 0);
  assert.equal(het.chenhLech, 0);
});

test('tacDongDoanhThu từ chối dữ liệu không hợp lệ', () => {
  assert.equal(tacDongDoanhThu({}), null);
  assert.equal(tacDongDoanhThu({giaHienHanh: 0, giaDeXuat: 1, nTotal: 5}), null);
  assert.equal(tacDongDoanhThu({giaHienHanh: 1, giaDeXuat: 2, nTotal: -1}), null);
});

test('chuanHoaNhatKy đọc số dạng chuỗi và bỏ dòng hỏng', () => {
  const dong = chuanHoaNhatKy({
    NhatKyGiaID: 7, KhuVucID: '3', GiaCu: '1500000', GiaMoi: '1790000',
    TyLeThayDoiPhanTram: '19.33', LoaiBienDong: 'DE_XUAT_DUOC_DUYET', LyDoThayDoi: 'x',
    NguoiThucHienID: 'u-1', ThoiGianApDung: '2026-11-29T10:00:00Z',
  });
  assert.equal(dong.khuVucId, 3);
  assert.equal(dong.giaMoi, 1_790_000);
  assert.equal(dong.tyLePhanTram, 19.33);
  assert.equal(chuanHoaNhatKy({KhuVucID: 1, GiaCu: 1, GiaMoi: 2, ThoiGianApDung: 'rác'}), null);
  assert.equal(chuanHoaNhatKy(null), null);
});

test('xayChuoiGia: bậc thang, sắp xếp theo thời gian và kéo dài tới giá hiện hành', () => {
  const nk = [
    chuanHoaNhatKy({KhuVucID: 1, GiaCu: 1_200_000, GiaMoi: 1_500_000, ThoiGianApDung: '2026-11-02T00:00:00Z', NhatKyGiaID: 2}),
    chuanHoaNhatKy({KhuVucID: 1, GiaCu: 1_000_000, GiaMoi: 1_200_000, ThoiGianApDung: '2026-11-01T00:00:00Z', NhatKyGiaID: 1}),
  ];
  const now = Date.parse('2026-11-05T00:00:00Z');
  const s = xayChuoiGia(nk, {giaHienHanh: 1_500_000, now});
  assert.equal(s.coBienDong, true);
  assert.equal(s.moc.length, 2);
  assert.equal(s.diem[0].gia, 1_000_000);
  assert.equal(s.diem.at(-1).t, now);
  assert.equal(s.diem.at(-1).gia, 1_500_000);
  for (let i = 1; i < s.diem.length; i += 1) assert.ok(s.diem[i].t >= s.diem[i - 1].t);
});

test('xayChuoiGia: chưa có thay đổi thì chỉ có một điểm giá hiện hành', () => {
  const s = xayChuoiGia([], {giaHienHanh: 900_000, now: 1000});
  assert.equal(s.coBienDong, false);
  assert.deepEqual(s.diem, [{t: 1000, gia: 900_000}]);
  assert.deepEqual(xayChuoiGia(null, {now: 1}).diem, []);
});

test('dinhDangPhanTram dùng dấu trừ đúng và dấu cộng khi cần', () => {
  assert.equal(dinhDangPhanTram(0.13125, {dau: true}), '+13,1%');
  assert.equal(dinhDangPhanTram(-0.12, {dau: true}), '−12%');
  assert.equal(dinhDangPhanTram(0, {dau: true}), '0%');
  assert.equal(dinhDangPhanTram(null), '—');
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

test('PriceTimelineChart: có role=img, dải sàn–trần và bảng thay thế khi có biến động', async () => {
  const Chart = await loadComponent('src/components/organizer-ui/PriceTimelineChart.tsx', 'PriceTimelineChart');
  const nk = [
    chuanHoaNhatKy({KhuVucID: 1, GiaCu: 1_000_000, GiaMoi: 1_200_000, ThoiGianApDung: '2026-11-01T00:00:00Z'}),
    chuanHoaNhatKy({KhuVucID: 1, GiaCu: 1_200_000, GiaMoi: 1_100_000, ThoiGianApDung: '2026-11-02T00:00:00Z'}),
  ];
  const s = xayChuoiGia(nk, {giaHienHanh: 1_100_000, now: Date.parse('2026-11-03T00:00:00Z')});
  const html = renderToStaticMarkup(
    React.createElement(Chart, {diem: s.diem, moc: s.moc, giaSan: 900_000, giaTran: 1_500_000, giaHienHanh: 1_100_000, tenKhu: 'Khu VIP'}),
  );
  assert.match(html, /role="img"/);
  assert.match(html, /Biến động giá theo thời gian của (<!-- -->)?Khu VIP/);
  assert.match(html, /org-pc-band/);
  assert.match(html, /Trần (<!-- -->)?1,5 tr/);
  assert.match(html, /Sàn (<!-- -->)?900k/);
  assert.match(html, /Xem dạng bảng \(2 lần đổi\)/);
  assert.equal((html.match(/org-pc-dot-up/g) ?? []).length, 1);
  assert.equal((html.match(/org-pc-dot-down/g) ?? []).length, 1);
});

test('PriceTimelineChart: chưa đổi giá thì nói rõ và không có bảng', async () => {
  const Chart = await loadComponent('src/components/organizer-ui/PriceTimelineChart.tsx', 'PriceTimelineChart');
  const s = xayChuoiGia([], {giaHienHanh: 900_000, now: 1000});
  const html = renderToStaticMarkup(
    React.createElement(Chart, {diem: s.diem, moc: s.moc, giaSan: 800_000, giaTran: 1_000_000, giaHienHanh: 900_000, tenKhu: 'Khu A'}),
  );
  assert.match(html, /Chưa có lần đổi giá nào/);
  assert.doesNotMatch(html, /Xem dạng bảng/);
});

test('ProposalExplain: hiện đóng góp ba yếu tố và bốn bước từ giá đang bán đến giá đề xuất', async () => {
  const Explain = await loadComponent('src/components/organizer-ui/ProposalExplain.tsx', 'ProposalExplain');
  const row = {gia_goc: 1_500_000, nguong_thap: 0.3, nguong_cao: 0.6, trong_so_lap_day: 1, trong_so_toc_do: 1, trong_so_thoi_gian: 1, n_total: 200, n_sold: 150, n_hold: 10};
  const html = renderToStaticMarkup(
    React.createElement(Explain, {r: 0.775, u: 1.6, tRem: 96, giaHienHanh: 1_500_000, giaDeXuat: 1_790_000, row}),
  );
  assert.match(html, /Mức lấp đầy/);
  assert.match(html, /\+13,1%/);
  assert.match(html, /\+6%/);
  assert.match(html, /Từ giá hiện tại đến giá đề xuất/);
  assert.match(html, /Giá đang bán/);
  assert.match(html, /Hệ thống muốn giá về/);
  assert.match(html, /Đề xuất lần này/);
  // Đã bỏ khối "Duyệt so với giữ giá" (dựa trên giả định số vé bán như nhau ở hai mức giá).
  assert.doesNotMatch(html, /Hòa vốn|Duyệt so với giữ giá/);
});

test('ProposalExplain: hết vé trống hoặc thiếu dòng số liệu vẫn hiện lời giải thích, không có khối doanh thu', async () => {
  const Explain = await loadComponent('src/components/organizer-ui/ProposalExplain.tsx', 'ProposalExplain');
  const het = renderToStaticMarkup(
    React.createElement(Explain, {r: 1, u: 2, tRem: 10, giaHienHanh: 1_000_000, giaDeXuat: 1_100_000, row: {n_total: 10, n_sold: 10, n_hold: 0}}),
  );
  assert.doesNotMatch(het, /Khu đã hết vé trống|Duyệt so với giữ giá/);
  const thieu = renderToStaticMarkup(
    React.createElement(Explain, {r: 0.5, u: 1, tRem: 100, giaHienHanh: 1_000_000, giaDeXuat: 1_100_000, row: null}),
  );
  assert.doesNotMatch(thieu, /Duyệt so với giữ giá/);
  assert.match(thieu, /Vì sao hệ thống đề xuất giá này/);
});

test('kePhachDeXuatGia: giá thô -25% so với giá gốc nhưng đề xuất chỉ -5% vì biên độ mỗi chu kỳ', () => {
  const giaiThich = giaiThichYeuTo({r: 0, u: 0, tRem: 744.6, giaGoc: 1_800_000, nguongThap: 0.3, nguongCao: 0.6});
  const dong = kePhachDeXuatGia({giaHienHanh: 1_800_000, giaDeXuat: 1_710_000, giaGoc: 1_800_000, bienDo: 0.05, giaSan: 1_260_000, giaTran: 2_070_000, giaiThich});
  assert.deepEqual(dong.map((d) => d.ma), ['DANG_BAN', 'MUON', 'GIOI_HAN', 'DE_XUAT']);
  assert.match(dong[0].noiDung, /1\.800\.000 đ/);
  assert.match(dong[1].noiDung, /1\.350\.000 đ.*−25%.*so với giá gốc.*mức lấp đầy −15%.*tốc độ bán −10%/);
  assert.match(dong[2].noiDung, /tối đa 5% so với giá đang bán.*1\.710\.000 đ/);
  assert.match(dong[3].noiDung, /1\.710\.000 đ \(−5% so với giá đang bán\)\. Nếu tình hình bán không đổi, các chu kỳ sau sẽ tiếp tục/);
});

test('kePhachDeXuatGia: giá thô thấp hơn giá sàn thì nói rõ giá không thể về tới mức đó', () => {
  const giaiThich = giaiThichYeuTo({r: 0, u: 0, tRem: 744.6, giaGoc: 2_500_000, nguongThap: 0.3, nguongCao: 0.6});
  const dong = kePhachDeXuatGia({giaHienHanh: 2_500_000, giaDeXuat: 2_380_000, giaGoc: 2_500_000, bienDo: 0.05, giaSan: 2_125_000, giaTran: 2_875_000, giaiThich});
  assert.match(dong[1].noiDung, /1\.875\.000 đ/);
  assert.match(dong[2].noiDung, /Giá sàn của khu là 2\.125\.000 đ.*không thể về tới 1\.875\.000 đ/);
  assert.match(dong[3].noiDung, /Giá sẽ dừng ở giới hạn của khu/);
});

test('kePhachDeXuatGia: đề xuất bằng giá thô thì không có giới hạn nào chặn; dữ liệu thiếu thì null', () => {
  const giaiThich = giaiThichYeuTo({r: 0.1, u: 1, tRem: 400, giaGoc: 1_000_000, nguongThap: 0.3, nguongCao: 0.6});
  const dong = kePhachDeXuatGia({giaHienHanh: 1_000_000, giaDeXuat: giaiThich.giaTho, giaGoc: 1_000_000, bienDo: 0.2, giaSan: 700_000, giaTran: 1_500_000, giaiThich});
  assert.match(dong[2].noiDung, /Không có giới hạn nào chặn thêm/);
  assert.equal(kePhachDeXuatGia({giaHienHanh: null, giaDeXuat: 1, giaiThich}), null);
});

test('kePhachDeXuatGia: sàn quyết định giá cuối thì không được nói "tối đa X%" khi mức đổi thực tế nhỏ hơn X%', () => {
  // Giá thô 487.500 đ; biên độ 20% cho phép xuống 520.000 đ nhưng sàn 620.000 đ nâng giá cuối lên 620.000 đ (−4,62%).
  const giaiThich = giaiThichYeuTo({r: 0, u: 0, tRem: 744.6, giaGoc: 650_000, nguongThap: 0.3, nguongCao: 0.6});
  const dong = kePhachDeXuatGia({giaHienHanh: 650_000, giaDeXuat: 620_000, giaGoc: 650_000, bienDo: 0.2, giaSan: 620_000, giaTran: 800_000, giaiThich});
  const gioiHan = dong.find((d) => d.ma === 'GIOI_HAN').noiDung;
  assert.match(gioiHan, /Giá sàn của khu là 620\.000 đ/);
  assert.doesNotMatch(gioiHan, /tối đa 20%/);
  assert.match(dong.find((d) => d.ma === 'DE_XUAT').noiDung, /620\.000 đ \(−4,6% so với giá đang bán\)\. Giá sẽ dừng ở giới hạn của khu/);
});

test('kePhachDeXuatGia: biên độ vẫn là lý do khi nó quyết định giá cuối và sàn nằm xa hơn', () => {
  const giaiThich = giaiThichYeuTo({r: 0, u: 0, tRem: 744.6, giaGoc: 650_000, nguongThap: 0.3, nguongCao: 0.6});
  const dong = kePhachDeXuatGia({giaHienHanh: 650_000, giaDeXuat: 520_000, giaGoc: 650_000, bienDo: 0.2, giaSan: 400_000, giaTran: 800_000, giaiThich});
  assert.match(dong.find((d) => d.ma === 'GIOI_HAN').noiDung, /tối đa 20% so với giá đang bán.*520\.000 đ/);
});

test('kePhachDeXuatGia: đề xuất nhỏ hơn giới hạn hiện tại mà không có sàn/trần chặn thì nói rõ cấu hình đã khác, không nói "chỉ đổi tới" do biên độ', () => {
  // Biên độ hiện tại 20% cho phép xuống 520.000 đ, sàn 455.000 đ không chạm, nhưng đề xuất chỉ 620.000 đ (−4,62%).
  const giaiThich = giaiThichYeuTo({r: 0, u: 0, tRem: 742.6, giaGoc: 650_000, nguongThap: 0.3, nguongCao: 0.6});
  const dong = kePhachDeXuatGia({giaHienHanh: 650_000, giaDeXuat: 620_000, giaGoc: 650_000, bienDo: 0.2, giaSan: 455_000, giaTran: 975_000, buocNhay: 5_000, giaiThich});
  const gioiHan = dong.find((d) => d.ma === 'GIOI_HAN').noiDung;
  assert.match(gioiHan, /nhỏ hơn giới hạn hiện tại là tối đa 20% mỗi chu kỳ/);
  assert.match(gioiHan, /tính khi cấu hình còn khác/);
  assert.doesNotMatch(gioiHan, /nên lần này chỉ đổi tới/);
  assert.match(dong.find((d) => d.ma === 'DE_XUAT').noiDung, /Các chu kỳ sau sẽ tính lại theo cấu hình hiện tại/);
});

test('kePhachDeXuatGia: sai lệch do làm tròn theo bước giá không bị coi là cấu hình khác', () => {
  // 20% của 650.000 là 130.000 → 520.000 đ; đề xuất 525.000 đ (làm tròn theo bước 25.000) vẫn là do biên độ.
  const giaiThich = giaiThichYeuTo({r: 0, u: 0, tRem: 742.6, giaGoc: 650_000, nguongThap: 0.3, nguongCao: 0.6});
  const dong = kePhachDeXuatGia({giaHienHanh: 650_000, giaDeXuat: 525_000, giaGoc: 650_000, bienDo: 0.2, giaSan: 455_000, giaTran: 975_000, buocNhay: 25_000, giaiThich});
  const gioiHan = dong.find((d) => d.ma === 'GIOI_HAN').noiDung;
  assert.match(gioiHan, /tối đa 20% so với giá đang bán.*525\.000 đ/);
  assert.doesNotMatch(gioiHan, /cấu hình còn khác/);
});

test('kePhachDeXuatGia: đề xuất giảm nhưng số liệu hiện tại muốn tăng thì báo lệch, không giải thích bằng biên độ', () => {
  // r=1, u cao, còn nhiều thời gian: hệ thống muốn giá cao hơn giá gốc (khoảng +5%), trong khi đề xuất cũ là -20%.
  const giaiThich = giaiThichYeuTo({r: 0.7, u: 0.5, tRem: 700, giaGoc: 300_000, nguongThap: 0.3, nguongCao: 0.6});
  assert.ok(giaiThich.giaTho > 300_000, 'giá hệ thống muốn phải cao hơn giá đang bán');
  const dong = kePhachDeXuatGia({giaHienHanh: 300_000, giaDeXuat: 240_000, giaGoc: 300_000, bienDo: 0.2, giaSan: 150_000, giaTran: 450_000, giaiThich});
  assert.deepEqual(dong.map((d) => d.ma), ['DANG_BAN', 'MUON', 'LECH_SO_LIEU', 'DE_XUAT']);
  assert.match(dong[2].noiDung, /giảm giá.*cao hơn giá đang bán.*từ chối/);
});

test('giaiThichYeuTo: tốc độ bán chạm trần thì nói rõ; mẫu nhỏ (<3 vé) thì Δv = 0 và giải thích vì sao', () => {
  const nhanh = giaiThichYeuTo({r: 0.2, u: 19.83, tRem: 600, giaGoc: 300000, soBanCuaSo: 12});
  const tocDo = nhanh.yeuTo.find((y) => y.ma === 'TOC_DO');
  assert.equal(tocDo.delta, 0.2);
  assert.match(tocDo.giaiThich, /gấp 19,8 lần kỳ vọng, đã đạt mức tăng tối đa/);

  const it = giaiThichYeuTo({r: 0.2, u: 3.6, tRem: 600, giaGoc: 300000, soBanCuaSo: 2});
  const tocDoIt = it.yeuTo.find((y) => y.ma === 'TOC_DO');
  assert.equal(tocDoIt.delta, 0);
  assert.equal(tocDoIt.huong, 'GIU');
  assert.match(tocDoIt.giaiThich, /Mới bán 2 vé trong 6 giờ gần nhất, chưa đủ 3 vé/);

  const khongBiet = giaiThichYeuTo({r: 0.2, u: 3.6, tRem: 600, giaGoc: 300000});
  assert.equal(khongBiet.yeuTo.find((y) => y.ma === 'TOC_DO').delta, 0.2, 'không có số vé trong cửa sổ thì giữ hành vi cũ');
});
