import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {computePriceProposal} from '../src/domain/pricingEngine.js';
import {TEP_DONG_BO} from '../scripts/dong-bo-ham-tinh-gia.mjs';
import {chayChoSuKien, chayChuKyTinhGia, chuanHoaDong, dauVaoEngine, docSuKienCanTinh} from '../supabase/functions/_shared/chuKyTinhGia.js';

test('bản sao engine trong supabase/functions/_shared khớp nguyên văn với src/domain (một engine duy nhất)', () => {
  for (const ten of TEP_DONG_BO) {
    const a = readFileSync(new URL(`../src/domain/${ten}`, import.meta.url));
    const b = readFileSync(new URL(`../supabase/functions/_shared/${ten}`, import.meta.url));
    assert.ok(a.equals(b), `${ten} lệch: chạy node scripts/dong-bo-ham-tinh-gia.mjs`);
  }
});

const DONG_CO_BAN = {
  khu_vuc_id: 1, suat_dien_id: 1, su_kien_id: 7, quy_tac_gia_id: 11, co_quy_tac: true, kich_hoat: true, dang_mo_ban: true,
  gia_hien_hanh: '500000.00', gia_goc: '500000.00', gia_san: '350000.00', gia_tran: '750000.00', buoc_nhay: '5000.00',
  bien_do: '0.2000', nguong_thap: '0.1000', nguong_cao: '0.5000', trong_so_lap_day: '1.0000', trong_so_toc_do: '1.0000',
  trong_so_thoi_gian: '1.0000', n_total: 10, n_sold: 5, n_hold: 0, so_ban_6h: 5, v_actual: '0.8333', t_rem_gio: '700',
  tong_gio_mo_ban: '750', v_target: '0.0133', co_pending: false,
};

/** Máy khách giả: ghi lại lời gọi RPC, trả dữ liệu dựng sẵn; hỗ trợ chuỗi from().select().eq()/in(). */
function maykhachGia({dong = [DONG_CO_BAN], suKien = [7], lenhHong = null, tuDuyet = {ketQua: 'DA_DUYET'}} = {}) {
  const goi = [];
  const bang = (ten) => {
    let cot = '';
    const b = {
      select(c) { cot = c; return b; },
      eq() { return b; },
      in() { return b; },
      then(res) {
        let data = [];
        if (ten === 'QUY_TAC_GIA') data = cot.includes('NgayCapNhat') ? [{QuyTacGiaID: 11, NgayCapNhat: '2026-11-30T05:00:00Z'}] : [{KhuVucID: 1}];
        if (ten === 'KHU_VUC') data = cot === 'SuKienID' ? suKien.map((id) => ({SuKienID: id})) : [{KhuVucID: 1}];
        if (ten === 'SU_KIEN') data = suKien.map((id) => ({SuKienID: id}));
        return Promise.resolve({data, error: null}).then(res);
      },
    };
    return b;
  };
  return {
    goi,
    from: bang,
    async rpc(ten, args) {
      goi.push({ten, args});
      if (lenhHong === ten) return {data: null, error: {code: 'XX000', message: 'hỏng giả lập'}};
      if (ten === 'het_han_de_xuat_gia') return {data: {deXuatHetHan: [], soLuong: 0}, error: null};
      if (ten === 'lay_so_lieu_dinh_gia') return {data: dong, error: null};
      if (ten === 'luu_de_xuat_gia') {
        return {data: {ketQua: 'DA_LUU', deXuatId: 501, giaDeXuat: args.p_gia_de_xuat, giaHienTai: 500000, loaiCanhBao: 'BINH_THUONG', deXuatHetHan: []}, error: null};
      }
      if (ten === 'tu_duyet_he_thong') return {data: tuDuyet, error: null};
      return {data: null, error: null};
    },
  };
}

test('chuanHoaDong đổi chuỗi số của PostgREST thành số và giữ cờ', () => {
  const r = chuanHoaDong(DONG_CO_BAN);
  assert.equal(r.gia_hien_hanh, 500000);
  assert.equal(r.bien_do, 0.2);
  assert.equal(r.dang_mo_ban, true);
  assert.equal(chuanHoaDong({...DONG_CO_BAN, v_target: null}).v_target, null);
});

test('chu kỳ máy chủ dùng đúng engine: giá lưu bằng giá computePriceProposal tính ra, rồi gọi tu_duyet_he_thong', async () => {
  const mk = maykhachGia();
  const kq = await chayChoSuKien(mk, 7);
  const mongDoi = computePriceProposal(dauVaoEngine(chuanHoaDong(DONG_CO_BAN)));
  assert.equal(mongDoi.shouldPropose, true);
  const luu = mk.goi.find((c) => c.ten === 'luu_de_xuat_gia');
  assert.equal(luu.args.p_gia_de_xuat, mongDoi.proposedPrice);
  assert.equal(luu.args.p_khu_vuc_id, 1);
  assert.equal(luu.args.p_quy_tac_gia_id, 11);
  assert.match(luu.args.p_ly_do, /Đề xuất tự động \(r=50\.0%\)/);
  const td = mk.goi.find((c) => c.ten === 'tu_duyet_he_thong');
  assert.equal(td.args.p_de_xuat_id, 501);
  assert.equal(kq.daLuu, 1);
  assert.deepEqual(kq.tuDuyet, [{khuVucId: 1, deXuatId: 501, ketQua: 'DA_DUYET', ma: null}]);
});

test('khu đang có đề xuất chờ duyệt không bị lưu thêm (tránh ghi nhật ký chặn mỗi phút)', async () => {
  const mk = maykhachGia({dong: [{...DONG_CO_BAN, co_pending: true}]});
  const kq = await chayChoSuKien(mk, 7);
  assert.equal(mk.goi.filter((c) => c.ten === 'luu_de_xuat_gia').length, 0);
  assert.equal(kq.daLuu, 0);
  assert.deepEqual(kq.tuDuyet, []);
});

test('suất chưa mở bán thì không tính, không tự duyệt', async () => {
  const mk = maykhachGia({dong: [{...DONG_CO_BAN, dang_mo_ban: false}]});
  const kq = await chayChoSuKien(mk, 7);
  assert.equal(mk.goi.filter((c) => c.ten === 'luu_de_xuat_gia' || c.ten === 'tu_duyet_he_thong').length, 0);
  assert.equal(kq.daLuu, 0);
});

test('lỗi khi tự duyệt không làm mất đề xuất đã lưu; kết quả ghi rõ lỗi', async () => {
  const mk = maykhachGia({lenhHong: 'tu_duyet_he_thong'});
  const kq = await chayChoSuKien(mk, 7);
  assert.equal(kq.daLuu, 1);
  assert.equal(kq.tuDuyet[0].ketQua, 'LOI');
  assert.match(kq.tuDuyet[0].ma, /hỏng giả lập/);
});

test('chayChuKyTinhGia: chỉ sự kiện CONG_KHAI có quy tắc bật; truyền suKienId thì chỉ tính sự kiện đó; lỗi một sự kiện không dừng cả chu kỳ', async () => {
  const mk = maykhachGia({suKien: [7, 9]});
  assert.deepEqual(await docSuKienCanTinh(mk), [7, 9]);
  const tatCa = await chayChuKyTinhGia(mk);
  assert.equal(tatCa.soSuKien, 2);
  assert.equal(tatCa.ketQua.length, 2);
  const mk2 = maykhachGia({suKien: [7, 9]});
  const mot = await chayChuKyTinhGia(mk2, {suKienId: 9});
  assert.equal(mot.soSuKien, 1);
  assert.equal(mot.ketQua[0].suKienId, 9);
  const hong = maykhachGia({suKien: [7, 9], lenhHong: 'lay_so_lieu_dinh_gia'});
  const kq = await chayChuKyTinhGia(hong);
  assert.equal(kq.ketQua.length, 2);
  assert.ok(kq.ketQua.every((k) => /lay_so_lieu_dinh_gia/.test(k.loiChung ?? '') || (k.loi ?? []).length > 0));
});

test('không có quy tắc nào bật thì không tính gì', async () => {
  const rong = {
    from: () => {
      const b = {select: () => b, eq: () => b, in: () => b, then: (res) => Promise.resolve({data: [], error: null}).then(res)};
      return b;
    },
    rpc: async () => ({data: null, error: null}),
  };
  const kq = await chayChuKyTinhGia(rong);
  assert.deepEqual(kq, {soSuKien: 0, ketQua: []});
});

// ---------------------------------------------------------------- chống đổi giá dồn dập
import {THAM_SO_MAC_DINH, apChuKy, docMocDoiGia, docThamSo} from '../supabase/functions/_shared/chuKyTinhGia.js';

const PHUT = 60_000;
const BAY_GIO = Date.parse('2026-11-30T12:30:00+07:00');
const engineTang = {shouldPropose: true, skipReasons: [], proposedPrice: 600000};
const engineGiam = {shouldPropose: true, skipReasons: [], proposedPrice: 400000};
const dong = (over = {}) => ({khu_vuc_id: 1, gia_hien_hanh: 500000, thoi_gian_mo_ban: '2026-11-30T05:00:00Z', ...over});
// mở bán 12:00 +07 = 05:00Z; 30 phút trước BAY_GIO
const moc = (that, batKy) => new Map([[1, {thatGanNhat: that, batKyGanNhat: batKy}]]);

test('chu kỳ: sau một lần đổi giá thật phải nghỉ đủ GIAN_CACH_DOI_GIA_PHUT mới đề xuất tiếp', () => {
  const t = {GIAN_CACH_DOI_GIA_PHUT: 3, KHOI_DONG_GIAM_PHUT: 5};
  const vuaDoi = apChuKy(engineTang, dong(), moc(BAY_GIO - 1 * PHUT, BAY_GIO - 1 * PHUT), t, BAY_GIO);
  assert.equal(vuaDoi.shouldPropose, false);
  assert.ok(vuaDoi.skipReasons.includes('DANG_NGHI_GIUA_HAI_LAN_DOI'));
  const daNghi = apChuKy(engineTang, dong(), moc(BAY_GIO - 4 * PHUT, BAY_GIO - 4 * PHUT), t, BAY_GIO);
  assert.equal(daNghi.shouldPropose, true);
});

test('khởi động: chưa đủ thời gian kể từ mở bán/đặt lại thì chưa được GIẢM giá, nhưng TĂNG giá thì được', () => {
  const t = {GIAN_CACH_DOI_GIA_PHUT: 3, KHOI_DONG_GIAM_PHUT: 5};
  // vừa đặt lại (KHOI_TAO) 1 phút trước
  const sauReset = moc(null, BAY_GIO - 1 * PHUT);
  const giam = apChuKy(engineGiam, dong(), sauReset, t, BAY_GIO);
  assert.equal(giam.shouldPropose, false);
  assert.ok(giam.skipReasons.includes('CHO_KHOI_DONG_TRUOC_KHI_GIAM'));
  assert.equal(apChuKy(engineTang, dong(), sauReset, t, BAY_GIO).shouldPropose, true, 'tăng giá không bị chặn bởi khởi động');
  // đủ 5 phút kể từ đặt lại thì giảm được
  assert.equal(apChuKy(engineGiam, dong(), moc(null, BAY_GIO - 6 * PHUT), t, BAY_GIO).shouldPropose, true);
});

test('khởi động tính từ giờ mở bán khi chưa có dòng nhật ký nào', () => {
  const t = {GIAN_CACH_DOI_GIA_PHUT: 3, KHOI_DONG_GIAM_PHUT: 5};
  const vuaMo = dong({thoi_gian_mo_ban: new Date(BAY_GIO - 2 * PHUT).toISOString()});
  assert.equal(apChuKy(engineGiam, vuaMo, new Map(), t, BAY_GIO).shouldPropose, false);
  const moLau = dong({thoi_gian_mo_ban: new Date(BAY_GIO - 60 * PHUT).toISOString()});
  assert.equal(apChuKy(engineGiam, moLau, new Map(), t, BAY_GIO).shouldPropose, true);
});

test('engine đã không đề xuất thì giữ nguyên; tham số mặc định có giá trị', () => {
  const khong = {shouldPropose: false, skipReasons: ['CHENH_LECH_DUOI_BUOC_NHAY'], proposedPrice: 500000};
  assert.equal(apChuKy(khong, dong(), moc(BAY_GIO, BAY_GIO), THAM_SO_MAC_DINH, BAY_GIO), khong);
  assert.equal(THAM_SO_MAC_DINH.GIAN_CACH_DOI_GIA_PHUT, 3);
  assert.equal(THAM_SO_MAC_DINH.KHOI_DONG_GIAM_PHUT, 5);
});

test('docThamSo đọc cấu hình, bỏ giá trị rác; docMocDoiGia tách đổi giá thật khỏi KHOI_TAO', async () => {
  const mk = (bang) => ({
    from: (ten) => {
      const b = {select: () => b, in: () => b, then: (res) => Promise.resolve({data: bang[ten] ?? [], error: null}).then(res)};
      return b;
    },
  });
  const tham = await docThamSo(mk({CAU_HINH_LICH_TINH_GIA: [{Khoa: 'GIAN_CACH_DOI_GIA_PHUT', GiaTri: '10'}, {Khoa: 'KHOI_DONG_GIAM_PHUT', GiaTri: 'rác'}]}));
  assert.deepEqual(tham, {GIAN_CACH_DOI_GIA_PHUT: 10, KHOI_DONG_GIAM_PHUT: 5, TU_CHOI_NGHI_PHUT: 15});
  const m = await docMocDoiGia(mk({NHAT_KY_GIA: [
    {KhuVucID: 1, LoaiBienDong: 'DUYET_DE_XUAT_AI', ThoiGianApDung: '2026-11-30T05:10:00Z'},
    {KhuVucID: 1, LoaiBienDong: 'KHOI_TAO', ThoiGianApDung: '2026-11-30T05:20:00Z'},
    {KhuVucID: 2, LoaiBienDong: 'KHOI_TAO', ThoiGianApDung: '2026-11-30T05:00:00Z'},
  ]}), [1, 2]);
  assert.equal(m.get(1).thatGanNhat, Date.parse('2026-11-30T05:10:00Z'));
  assert.equal(m.get(1).batKyGanNhat, Date.parse('2026-11-30T05:20:00Z'));
  assert.equal(m.get(2).thatGanNhat, null);
  assert.equal((await docMocDoiGia(mk({}), [])).size, 0);
});

test('sau khi BTC từ chối một đề xuất phải nghỉ TU_CHOI_NGHI_PHUT mới đề xuất lại (từ chối không đổi giá)', async () => {
  const t = {GIAN_CACH_DOI_GIA_PHUT: 3, KHOI_DONG_GIAM_PHUT: 5, TU_CHOI_NGHI_PHUT: 15};
  const mocTuChoi = (phutTruoc) => new Map([[1, {thatGanNhat: null, batKyGanNhat: null, tuChoiGanNhat: BAY_GIO - phutTruoc * PHUT}]]);
  const vuaTuChoi = apChuKy(engineTang, dong(), mocTuChoi(4), t, BAY_GIO);
  assert.equal(vuaTuChoi.shouldPropose, false, '4 phút sau từ chối chưa được đề xuất lại (trước đây hiện lại sau ~3 phút)');
  assert.ok(vuaTuChoi.skipReasons.includes('DANG_NGHI_SAU_KHI_TU_CHOI'));
  assert.equal(apChuKy(engineTang, dong(), mocTuChoi(16), t, BAY_GIO).shouldPropose, true, 'đủ 15 phút thì đề xuất lại');
  // khu khác không bị ảnh hưởng, và không có từ chối thì giữ nguyên hành vi cũ
  assert.equal(apChuKy(engineTang, dong({khu_vuc_id: 2}), mocTuChoi(1), t, BAY_GIO).shouldPropose, true);
  assert.equal(THAM_SO_MAC_DINH.TU_CHOI_NGHI_PHUT, 15);
});

test('docMocDoiGia ghi nhận lần từ chối gần nhất theo khu; bỏ qua trạng thái khác và lỗi đọc', async () => {
  const mk = (bang, loiDeXuat = false) => ({
    from: (ten) => {
      const b = {
        select: () => b,
        in: () => b,
        then: (res) => Promise.resolve(ten === 'DE_XUAT_GIA' && loiDeXuat ? {data: null, error: {message: 'x'}} : {data: bang[ten] ?? [], error: null}).then(res),
      };
      return b;
    },
  });
  const bang = {
    NHAT_KY_GIA: [],
    DE_XUAT_GIA: [
      {KhuVucID: 1, TrangThaiDuyet: 'REJECTED', ThoiGianDuyet: '2026-11-30T05:10:00Z'},
      {KhuVucID: 1, TrangThaiDuyet: 'REJECTED', ThoiGianDuyet: '2026-11-30T05:25:00Z'},
      {KhuVucID: 1, TrangThaiDuyet: 'APPROVED', ThoiGianDuyet: '2026-11-30T05:40:00Z'},
      {KhuVucID: 2, TrangThaiDuyet: 'REJECTED', ThoiGianDuyet: null},
    ],
  };
  const m = await docMocDoiGia(mk(bang), [1, 2]);
  assert.equal(m.get(1).tuChoiGanNhat, Date.parse('2026-11-30T05:25:00Z'));
  assert.equal(m.has(2), false);
  assert.equal((await docMocDoiGia(mk(bang, true), [1])).size, 0, 'lỗi đọc thì không có quãng nghỉ, không ném');
});

test('dauVaoEngine tính số giờ đã mở bán từ mốc mở bán và thời điểm số liệu được đọc', async () => {
  const {dauVaoEngine} = await import('../supabase/functions/_shared/chuKyTinhGia.js');
  const dau = dauVaoEngine({co_quy_tac: true, kich_hoat: true, gia_goc: 300000, gia_san: 210000, gia_tran: 450000, so_ban_6h: 2, v_actual: 2 / 6, v_target: 0.27, thoi_gian_mo_ban: '2026-11-30T00:00:00Z', thoi_diem_tinh: '2026-11-30T06:00:00Z'});
  assert.equal(dau.hoursSinceOpen, 6);
  assert.equal(dauVaoEngine({co_quy_tac: false}).hoursSinceOpen, null);
});
