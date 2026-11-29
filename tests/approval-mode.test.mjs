import assert from 'node:assert/strict';
import test from 'node:test';

import {
  datCheDoDuyetGia,
  deXuatTuDong,
  luuQuyTacGia,
  tuDuyetDeXuatGia,
} from '../src/domain/mockPricing.js';
import {DEMO_KHU_IDS, DEMO_NGUOI_DUNG, khoiTaoDemoPricing} from '../src/domain/pricingMockDemo.js';
import {
  docLyDoTuDong,
  kiemTraNguong,
  moTaLoiCheDoDuyet,
  moTaMotLanTuDuyet,
  nguongToiDa,
} from '../src/domain/approvalMode.js';

const NOW = '2026-11-29T10:00:00.000Z';
const [VIP, STD, ECO] = DEMO_KHU_IDS;
const owner = DEMO_NGUOI_DUNG;
const nguoiLa = {id: 'khong-phai-thanh-vien', loaiTaiKhoan: 'ORGANIZER'};

function banDau() {
  return khoiTaoDemoPricing({}, NOW);
}

/** Tạo một đề xuất PENDING cho khu bằng đúng đường chạy thật (deXuatTuDong), có thể đặt giá hiện hành trước. */
function taoDeXuat(state, khuId) {
  const step = deXuatTuDong(state, khuId, NOW);
  assert.equal(step.result.ketQua, 'DA_LUU', JSON.stringify(step.result));
  return {state: step.state, deXuatId: step.result.deXuatId, giaHien: step.result.giaHienTai, giaDeXuat: step.result.giaDeXuat};
}

test('nguongToiDa và kiemTraNguong: ngưỡng không vượt biên độ, đọc dấu phẩy, từ chối rác', () => {
  assert.equal(nguongToiDa(0.2), 20);
  assert.equal(nguongToiDa(0.075), 7.5);
  assert.equal(nguongToiDa(null), 100);
  assert.deepEqual(kiemTraNguong('5', 20), {ok: true, nguong: 5});
  assert.deepEqual(kiemTraNguong('7,5', 20), {ok: true, nguong: 7.5});
  assert.equal(kiemTraNguong('', 20).ok, false);
  assert.equal(kiemTraNguong('abc', 20).ok, false);
  assert.equal(kiemTraNguong('0', 20).ok, false);
  assert.equal(kiemTraNguong('-3', 20).ok, false);
  const qua = kiemTraNguong('25', 20);
  assert.equal(qua.ok, false);
  assert.match(qua.loi, /20%/);
});

test('moTaLoiCheDoDuyet: mã máy chủ ra câu tiếng Việt, mã lạ không lộ nội dung kỹ thuật', () => {
  assert.match(moTaLoiCheDoDuyet(new Error('NGUONG_VUOT_BIEN_DO')), /biên độ/);
  assert.match(moTaLoiCheDoDuyet('QUY_TAC_DANG_TAT'), /bật định giá động/i);
  assert.match(moTaLoiCheDoDuyet(new Error('Khong co quyen doi che do duyet gia')), /không có quyền/i);
  assert.equal(moTaLoiCheDoDuyet(new Error('relation "x" does not exist')), 'Không đổi được chế độ duyệt. Thử lại sau.');
});

test('docLyDoTuDong nhận lý do có dấu (mô phỏng) và không dấu (CSDL), bỏ qua lý do thường', () => {
  assert.deepEqual(docLyDoTuDong('[TU_DONG] Trong giới hạn 5% (đề xuất đổi 4%)'), {nguong: 5, tyLe: 4});
  assert.deepEqual(docLyDoTuDong('[TU_DONG] Trong gioi han 7.5% (de xuat doi 6.25%)'), {nguong: 7.5, tyLe: 6.25});
  assert.equal(docLyDoTuDong('AI tang gia'), null);
  assert.equal(docLyDoTuDong(null), null);
});

test('moTaMotLanTuDuyet ghi giá cũ, giá mới, mức đổi và ngưỡng', () => {
  assert.equal(
    moTaMotLanTuDuyet({tenKhu: 'Khu VIP', giaCu: 1_500_000, giaMoi: 1_560_000, tyLePhanTram: 4, nguongPhanTram: 5}),
    'Khu VIP: 1.500.000 → 1.560.000 (+4%), trong giới hạn 5%',
  );
});

test('mock: mặc định THU_CONG và tu_duyet không làm gì', () => {
  const {state, deXuatId} = taoDeXuat(banDau(), VIP);
  const kq = tuDuyetDeXuatGia(state, {deXuatId, nguoiDung: owner}, NOW);
  assert.equal(kq.result.ketQua, 'CAN_BTC_DUYET');
  assert.equal(kq.result.ma, 'KHONG_BAT_TU_DUYET');
  assert.equal(kq.state.deXuatGia.find((d) => d.DeXuatID === deXuatId).TrangThaiDuyet, 'PENDING');
});

test('mock: bật TU_DONG 25% thì đề xuất trong ngưỡng được áp ngay, có nhật ký tên người bấm và nhãn [TU_DONG]', () => {
  let s = banDau();
  const bat = datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 20, nguoiDung: owner}, NOW);
  assert.equal(bat.result.ok, true);
  s = bat.state;
  const dx = taoDeXuat(s, VIP);
  const kq = tuDuyetDeXuatGia(dx.state, {deXuatId: dx.deXuatId, nguoiDung: owner}, NOW);
  assert.equal(kq.result.ketQua, 'DA_DUYET', JSON.stringify(kq.result));
  assert.equal(kq.result.tuDong, true);
  assert.equal(kq.state.khuVuc[VIP].GiaVeNiemYet, dx.giaDeXuat);
  const nk = kq.state.nhatKyGia.at(-1);
  assert.equal(nk.NguoiThucHienID, owner.id);
  assert.ok(nk.LyDoThayDoi.startsWith('[TU_DONG]'));
  assert.equal(docLyDoTuDong(nk.LyDoThayDoi).nguong, 20);
});

test('mock: đề xuất vượt ngưỡng vẫn PENDING và giá không đổi', () => {
  let s = banDau();
  s = datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 1, nguoiDung: owner}, NOW).state;
  const dx = taoDeXuat(s, VIP);
  const giaTruoc = dx.state.khuVuc[VIP].GiaVeNiemYet;
  const kq = tuDuyetDeXuatGia(dx.state, {deXuatId: dx.deXuatId, nguoiDung: owner}, NOW);
  assert.equal(kq.result.ketQua, 'CAN_BTC_DUYET');
  assert.equal(kq.result.ma, 'VUOT_NGUONG_TU_DUYET');
  assert.ok(kq.result.tyLePhanTram > kq.result.nguongPhanTram);
  assert.equal(kq.state.khuVuc[VIP].GiaVeNiemYet, giaTruoc);
  assert.equal(kq.state.deXuatGia.find((d) => d.DeXuatID === dx.deXuatId).TrangThaiDuyet, 'PENDING');
});

test('mock: đổi chế độ chỉ cho thành viên có quyền, ngưỡng hợp lệ, quy tắc phải bật', () => {
  const s = banDau();
  assert.equal(datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 5, nguoiDung: nguoiLa}, NOW).result.loi.status, 403);
  assert.equal(datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 5, nguoiDung: null}, NOW).result.loi.status, 403);
  assert.equal(datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'AUTO', nguongPhanTram: 5, nguoiDung: owner}, NOW).result.loi.ma, 'CHE_DO_KHONG_HOP_LE');
  assert.equal(datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: null, nguoiDung: owner}, NOW).result.loi.ma, 'NGUONG_TU_DUYET_KHONG_HOP_LE');
  assert.equal(datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 0, nguoiDung: owner}, NOW).result.loi.ma, 'NGUONG_TU_DUYET_KHONG_HOP_LE');
  assert.equal(datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 50, nguoiDung: owner}, NOW).result.loi.ma, 'NGUONG_VUOT_BIEN_DO');
  const tat = structuredClone(s);
  tat.quyTacGia[VIP].TrangThaiKichHoat = false;
  assert.equal(datCheDoDuyetGia(tat, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 5, nguoiDung: owner}, NOW).result.loi.ma, 'QUY_TAC_DANG_TAT');
});

test('mock: đổi chế độ ghi nhật ký quản trị trước và sau, và THU_CONG xóa ngưỡng', () => {
  let s = banDau();
  s = datCheDoDuyetGia(s, {khuVucId: STD, cheDo: 'TU_DONG', nguongPhanTram: 10, nguoiDung: owner}, NOW).state;
  const log = s.nhatKyDinhGia.at(-1);
  assert.equal(log.LoaiHanhDong, 'CAP_NHAT_QUY_TAC');
  assert.equal(log.DuLieuTruoc.CheDoDuyet, 'THU_CONG');
  assert.equal(log.DuLieuSau.CheDoDuyet, 'TU_DONG');
  assert.equal(log.DuLieuSau.NguongTuDuyetPhanTram, 10);
  s = datCheDoDuyetGia(s, {khuVucId: STD, cheDo: 'THU_CONG', nguongPhanTram: 10, nguoiDung: owner}, NOW).state;
  assert.equal(s.quyTacGia[STD].CheDoDuyet, 'THU_CONG');
  assert.equal(s.quyTacGia[STD].NguongTuDuyetPhanTram, null);
});

test('mock: lưu lại cấu hình giá không làm mất chế độ duyệt', () => {
  let s = banDau();
  s = datCheDoDuyetGia(s, {khuVucId: ECO, cheDo: 'TU_DONG', nguongPhanTram: 8, nguoiDung: owner}, NOW).state;
  const qt = s.quyTacGia[ECO];
  const params = {
    giaGoc: qt.GiaGoc, giaSan: qt.GiaSan, giaTran: qt.GiaTran, buocNhayGia: qt.BuocNhayGia, bienDoToiDa: qt.BienDoToiDaMoiChuKy,
    nguongLapDayThap: qt.NguongLapDayThap, nguongLapDayCao: qt.NguongLapDayCao, trongSoLapDay: qt.TrongSoLapDay,
    trongSoTocDoBan: qt.TrongSoTocDoBan, trongSoThoiGian: qt.TrongSoThoiGian, trangThaiKichHoat: true,
  };
  const luu = luuQuyTacGia(s, ECO, params, NOW);
  assert.equal(luu.state.quyTacGia[ECO].CheDoDuyet, 'TU_DONG');
  assert.equal(luu.state.quyTacGia[ECO].NguongTuDuyetPhanTram, 8);
});

test('mock: PriceGuard vẫn đúng chỗ, đề xuất ngoài khung bị chặn dù trong ngưỡng', () => {
  let s = banDau();
  s = datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 20, nguoiDung: owner}, NOW).state;
  const dx = taoDeXuat(s, VIP);
  const hong = structuredClone(dx.state);
  hong.quyTacGia[VIP].GiaTran = hong.khuVuc[VIP].GiaVeNiemYet; // trần = giá hiện hành: đề xuất tăng vượt trần
  const kq = tuDuyetDeXuatGia(hong, {deXuatId: dx.deXuatId, nguoiDung: owner}, NOW);
  assert.equal(kq.result.ok, false);
  assert.equal(kq.result.loi.ma, 'NGOAI_KHUNG_GIA');
  assert.equal(kq.state.khuVuc[VIP].GiaVeNiemYet, hong.khuVuc[VIP].GiaVeNiemYet);
});

test('mock: gọi tự duyệt lần hai trên đề xuất đã duyệt thì bỏ qua, không duyệt đôi', () => {
  let s = banDau();
  s = datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 20, nguoiDung: owner}, NOW).state;
  const dx = taoDeXuat(s, VIP);
  const mot = tuDuyetDeXuatGia(dx.state, {deXuatId: dx.deXuatId, nguoiDung: owner}, NOW);
  assert.equal(mot.result.ketQua, 'DA_DUYET');
  const hai = tuDuyetDeXuatGia(mot.state, {deXuatId: dx.deXuatId, nguoiDung: owner}, NOW);
  assert.equal(hai.result.ketQua, 'BO_QUA');
  assert.equal(hai.state.nhatKyGia.length, mot.state.nhatKyGia.length);
});

test('mock: người lạ không tự duyệt được dù khu đang TU_DONG', () => {
  let s = banDau();
  s = datCheDoDuyetGia(s, {khuVucId: VIP, cheDo: 'TU_DONG', nguongPhanTram: 20, nguoiDung: owner}, NOW).state;
  const dx = taoDeXuat(s, VIP);
  const kq = tuDuyetDeXuatGia(dx.state, {deXuatId: dx.deXuatId, nguoiDung: nguoiLa}, NOW);
  assert.equal(kq.result.loi.status, 403);
  assert.equal(kq.state.deXuatGia.find((d) => d.DeXuatID === dx.deXuatId).TrangThaiDuyet, 'PENDING');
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

const HANG = {khu_vuc_id: 1, suat_dien_id: 1, su_kien_id: 1, ten_khu_vuc: 'Khu VIP', ma_khu_vuc: 'VIP', co_quy_tac: true, kich_hoat: true, bien_do: 0.2};

test('AutoApproveResult: liệt kê đã duyệt, cần BTC, lỗi; không hiện gì khi không có khu tự duyệt', async () => {
  const Kq = await loadComponent('src/components/organizer-ui/AutoApproveResult.tsx', 'AutoApproveResult');
  const rong = {daDuyet: [], canBtc: [], loi: [], khongDocDuocCheDo: null};
  assert.equal(renderToStaticMarkup(React.createElement(Kq, {tuDuyet: rong, rows: [HANG]})), '');
  assert.equal(renderToStaticMarkup(React.createElement(Kq, {tuDuyet: undefined, rows: [HANG]})), '');
  const html = renderToStaticMarkup(
    React.createElement(Kq, {
      rows: [HANG],
      tuDuyet: {
        daDuyet: [{khuVucId: 1, deXuatId: 5, giaCu: 1_500_000, giaMoi: 1_560_000, tyLePhanTram: 4, nguongPhanTram: 5}],
        canBtc: [{khuVucId: 1, deXuatId: 6, tyLePhanTram: 12, nguongPhanTram: 5}],
        loi: [{khuVucId: 1, deXuatId: 7, loi: 'NGOAI_KHUNG_GIA'}],
        khongDocDuocCheDo: null,
      },
    }),
  );
  assert.match(html, /Đã tự duyệt và áp giá \((<!-- -->)?1/);
  assert.match(html, /Khu VIP: 1\.500\.000 → 1\.560\.000 \(\+4%\), trong giới hạn 5%/);
  assert.match(html, /Cần bạn duyệt/);
  assert.match(html, /vượt ngưỡng tự duyệt/);
  assert.match(html, /NGOAI_KHUNG_GIA/);
  const kd = renderToStaticMarkup(
    React.createElement(Kq, {rows: [HANG], tuDuyet: {...rong, khongDocDuocCheDo: 'mất mạng'}}),
  );
  assert.match(kd, /chưa tự duyệt khu nào/);
});

test('OrganizerApprovalMode: có nhóm radio gắn nhãn và câu nói rõ tự duyệt không bỏ qua kiểm soát', async () => {
  const Mode = await loadComponent('src/components/organizer-ui/OrganizerApprovalMode.tsx', 'OrganizerApprovalMode');
  // SSR chỉ render trạng thái "đang tải"; kiểm đoạn dẫn và tiêu đề, phần danh sách kiểm bằng chạy thật.
  const html = renderToStaticMarkup(React.createElement(Mode, {rows: [HANG], duocSua: true, services: {
    layCheDoDuyet: () => new Promise(() => {}),
    datCheDoDuyet: () => Promise.resolve({}),
  }}));
  assert.match(html, /Chế độ duyệt giá/);
  assert.match(html, /PriceGuard/);
  assert.match(html, /không có tiến trình chạy ngầm/);
  assert.equal(renderToStaticMarkup(React.createElement(Mode, {rows: [], duocSua: true})), '');
});
