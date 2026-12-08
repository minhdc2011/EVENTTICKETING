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

const KHUNG = {giaSan: 700_000, giaTran: 1_500_000};

test('giaiThichYeuTo khớp ví dụ 1 trong tài liệu bài toán (VIP A)', () => {
  const kq = giaiThichYeuTo({r: 0.775, u: 1.6, tRem: 96, giaGoc: 1_500_000, giaSan: 1_200_000, giaTran: 2_000_000});
  assert.equal(kq.duDuLieu, true);
  const dV = Math.log2(1.6) / 2;
  // Đóng góp = 1,3 × (trọng số × tín hiệu) / tổng trọng số 2,75 × nửa khung trên (500.000 / 1.500.000).
  const quy = 1.3 / 2.75 / 3;
  gan(kq.yeuTo[0].delta, quy * 0.4375);
  gan(kq.yeuTo[1].delta, quy * dV);
  gan(kq.yeuTo[2].delta, quy * 0.75);
  gan(kq.giaTho, 1_500_000 * (1 + kq.tong), 1e-4);
  assert.deepEqual(kq.yeuTo.map((y) => y.huong), ['TANG', 'TANG', 'TANG']);
});

test('giaiThichYeuTo: khu ế sát giờ giảm ở cả ba yếu tố', () => {
  const kq = giaiThichYeuTo({r: 0.2, u: 0.4, tRem: 48, giaGoc: 1_000_000, ...KHUNG});
  assert.deepEqual(kq.yeuTo.map((y) => y.huong), ['GIAM', 'GIAM', 'GIAM']);
  assert.ok(kq.tong < 0);
  assert.ok(kq.giaTho >= KHUNG.giaSan);
});

test('giaiThichYeuTo nhân trọng số và dùng ngưỡng cấu hình', () => {
  const kq = giaiThichYeuTo({
    r: 0.5, u: 1, tRem: 200, nguongThap: 0.4, nguongCao: 0.45, trongSoLapDay: 0.5, giaGoc: 1_000_000, ...KHUNG,
  });
  // r=0,5 > ngưỡng cao 0,45: dF = 0,05 / 0,55; trọng số 0,5 trên tổng 1,5; nửa khung trên 50%.
  gan(kq.yeuTo[0].delta, ((1.3 * 0.5 * (0.05 / 0.55)) / 1.5) * 0.5);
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
  const row = {gia_goc: 1_500_000, gia_san: 1_200_000, gia_tran: 2_000_000, nguong_thap: 0.3, nguong_cao: 0.6, trong_so_lap_day: 1, trong_so_toc_do: 1, trong_so_thoi_gian: 1, n_total: 200, n_sold: 150, n_hold: 10};
  const html = renderToStaticMarkup(
    React.createElement(Explain, {r: 0.775, u: 1.6, tRem: 96, giaHienHanh: 1_500_000, giaDeXuat: 1_790_000, row}),
  );
  assert.match(html, /Mức lấp đầy/);
  assert.match(html, /\+6,9%/);
  assert.match(html, /\+5,3%/);
  assert.match(html, /\+11,8%/);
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

const keDong = ({giaHienHanh, giaDeXuat, giaGoc, giaSan, giaTran, bienDo = 0.2, buocNhay, soLieu = {r: 0, u: 0, tRem: 742.6}}) =>
  kePhachDeXuatGia({
    giaHienHanh, giaDeXuat, giaGoc, bienDo, giaSan, giaTran, buocNhay,
    giaiThich: giaiThichYeuTo({...soLieu, giaGoc, giaSan, giaTran, nguongThap: 0.3, nguongCao: 0.6}),
  });
const noiDung = (dong, ma) => dong.find((d) => d.ma === ma).noiDung;

test('kePhachDeXuatGia: muốn về sàn nhưng biên độ mỗi chu kỳ chỉ cho đổi 5%', () => {
  const dong = keDong({giaHienHanh: 1_800_000, giaDeXuat: 1_710_000, giaGoc: 1_800_000, bienDo: 0.05, giaSan: 1_260_000, giaTran: 2_070_000});
  assert.deepEqual(dong.map((d) => d.ma), ['DANG_BAN', 'MUON', 'GIOI_HAN', 'DE_XUAT']);
  assert.match(dong[0].noiDung, /1\.800\.000 đ/);
  assert.match(dong[1].noiDung, /1\.260\.000 đ.*−30%.*so với giá gốc.*mức lấp đầy −15%.*tốc độ bán −15%/);
  assert.match(dong[2].noiDung, /tối đa 5% so với giá đang bán.*1\.710\.000 đ/);
  assert.match(dong[3].noiDung, /1\.710\.000 đ \(−5% so với giá đang bán\)\. Nếu tình hình bán không đổi, các chu kỳ sau sẽ tiếp tục/);
});

test('kePhachDeXuatGia: trong biên độ thì nói rõ giá được chỉnh từ từ, một nửa quãng đường', () => {
  const dong = keDong({
    giaHienHanh: 1_000_000, giaDeXuat: 940_000, giaGoc: 1_000_000, giaSan: 700_000, giaTran: 1_500_000, buocNhay: 10_000,
    soLieu: {r: 0.1, u: 1, tRem: 400},
  });
  assert.match(noiDung(dong, 'GIOI_HAN'), /một nửa quãng đường.*940\.000 đ/);
  assert.match(noiDung(dong, 'DE_XUAT'), /các chu kỳ sau sẽ tiếp tục/);
});

test('kePhachDeXuatGia: còn cách mục tiêu một bước thì không có giới hạn nào chặn; dữ liệu thiếu thì null', () => {
  const dong = keDong({
    giaHienHanh: 880_000, giaDeXuat: 870_000, giaGoc: 1_000_000, giaSan: 700_000, giaTran: 1_500_000, buocNhay: 10_000,
    soLieu: {r: 0.1, u: 1, tRem: 400},
  });
  assert.match(noiDung(dong, 'GIOI_HAN'), /Không có giới hạn nào chặn thêm/);
  assert.equal(kePhachDeXuatGia({giaHienHanh: null, giaDeXuat: 1}), null);
});

test('kePhachDeXuatGia: giá đang bán dưới sàn (BTC vừa nâng sàn) thì lý do là giá sàn', () => {
  const dong = keDong({giaHienHanh: 2_000_000, giaDeXuat: 2_125_000, giaGoc: 2_500_000, giaSan: 2_125_000, giaTran: 2_875_000, buocNhay: 5_000});
  assert.match(noiDung(dong, 'GIOI_HAN'), /Giá sàn của khu là 2\.125\.000 đ/);
  assert.match(noiDung(dong, 'DE_XUAT'), /Giá sẽ dừng ở giới hạn của khu/);
});

test('kePhachDeXuatGia: biên độ là lý do khi nó quyết định giá cuối và sàn nằm xa hơn', () => {
  const dong = keDong({giaHienHanh: 650_000, giaDeXuat: 520_000, giaGoc: 650_000, giaSan: 300_000, giaTran: 800_000});
  assert.match(noiDung(dong, 'GIOI_HAN'), /tối đa 20% so với giá đang bán.*520\.000 đ/);
});

test('kePhachDeXuatGia: đề xuất khác mức tính theo số liệu hiện tại thì nói rõ, không đổ cho biên độ', () => {
  const dong = keDong({giaHienHanh: 650_000, giaDeXuat: 620_000, giaGoc: 650_000, giaSan: 455_000, giaTran: 975_000, buocNhay: 5_000});
  assert.match(noiDung(dong, 'GIOI_HAN'), /khác mức tính theo số liệu và cấu hình hiện tại/);
  assert.doesNotMatch(noiDung(dong, 'GIOI_HAN'), /tối đa 20%/);
  assert.match(noiDung(dong, 'DE_XUAT'), /Các chu kỳ sau sẽ tính lại theo cấu hình hiện tại/);
});

test('kePhachDeXuatGia: sai lệch do làm tròn theo bước giá không bị coi là cấu hình khác', () => {
  const dong = keDong({giaHienHanh: 650_000, giaDeXuat: 525_000, giaGoc: 650_000, giaSan: 300_000, giaTran: 975_000, buocNhay: 25_000});
  assert.match(noiDung(dong, 'GIOI_HAN'), /tối đa 20% so với giá đang bán.*525\.000 đ/);
  assert.doesNotMatch(noiDung(dong, 'GIOI_HAN'), /cấu hình hiện tại/);
});

test('kePhachDeXuatGia: đề xuất giảm nhưng số liệu hiện tại muốn tăng thì báo lệch, không giải thích bằng biên độ', () => {
  const dong = keDong({
    giaHienHanh: 300_000, giaDeXuat: 240_000, giaGoc: 300_000, giaSan: 150_000, giaTran: 450_000,
    soLieu: {r: 0.9, u: 0.8, tRem: 700},
  });
  assert.deepEqual(dong.map((d) => d.ma), ['DANG_BAN', 'MUON', 'LECH_SO_LIEU', 'DE_XUAT']);
  assert.match(dong[2].noiDung, /giảm giá.*cao hơn giá đang bán.*từ chối/);
});

test('giaiThichYeuTo: mẫu nhỏ thì nói ảnh hưởng được giảm bớt; mới mở bán thì chưa coi là bán chậm', () => {
  const it = giaiThichYeuTo({r: 0.2, u: 1.2, tRem: 600, giaGoc: 300_000, giaSan: 210_000, giaTran: 450_000, tocDoThucTe: 2 / 6, tocDoKyVong: 20 / 72});
  assert.match(it.yeuTo[1].giaiThich, /Mới có 2 vé trong 6 giờ gần nhất nên ảnh hưởng được giảm bớt/);

  const moiMo = giaiThichYeuTo({r: 0, u: 0, tRem: 600, giaGoc: 300_000, giaSan: 210_000, giaTran: 450_000, gioDaMo: 0, tongGioBan: 600});
  assert.equal(moiMo.tong, 0);
  assert.match(moiMo.yeuTo[1].giaiThich, /Mới mở bán nên chưa coi là bán chậm/);
  assert.match(moiMo.yeuTo[0].giaiThich, /chưa kéo giá xuống/);
});
