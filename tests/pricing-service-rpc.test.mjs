/**
 * Lớp bọc RPC trong pricingService.ts phải gọi đúng tên hàm. Trước đây mọi tên lạ rơi xuống tu_choi_de_xuat_gia,
 * nên đọc nhịp mua vé khi tải danh sách đề xuất bị 404 và luôn dùng nhịp mặc định.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

async function napDichVu() {
  const built = await build({
    entryPoints: [fileURLToPath(new URL('../src/services/pricingService.ts', import.meta.url))],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    define: {'import.meta.env': JSON.stringify({VITE_USE_MOCK_DATA: 'false'})},
  });
  return import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text, 'utf8').toString('base64')}`);
}

/** Giả PostgREST: mỗi lần đọc trả tối đa 1000 dòng, đúng thứ tự được yêu cầu (mặc định cũ trước). */
function bangGia(dongBang) {
  const truyVan = (ds) => ({
    order: (cot, {ascending}) => truyVan([...ds].sort((a, b) => (ascending ? a[cot] - b[cot] : b[cot] - a[cot]))),
    then: (xong, hong) => Promise.resolve({data: ds.slice(0, 1000), error: null}).then(xong, hong),
  });
  return {select: () => ({in: () => truyVan(dongBang)})};
}

test('tải danh sách đề xuất: đọc nhịp mua vé bằng lay_nhip_ban, không gọi nhầm hàm từ chối', async () => {
  const {layDanhSachDeXuat} = await napDichVu();
  const goi = [];
  const dong = new Proxy({khu_vuc_id: 1, suat_dien_id: 1, su_kien_id: 7}, {get: (t, k) => (k in t ? t[k] : null)});
  const client = {
    rpc: async (fn, args) => {
      goi.push([fn, args]);
      if (fn === 'lay_so_lieu_dinh_gia') return {data: [dong], error: null};
      return {data: {nhip: 'DON_CUOI', soVeHoc: 0, phanBoHoc: []}, error: null};
    },
    from: () => bangGia([]),
  };

  await layDanhSachDeXuat(7, {client});

  assert.deepEqual(
    goi.map(([fn]) => fn),
    ['lay_so_lieu_dinh_gia', 'lay_nhip_ban'],
  );
  assert.deepEqual(goi[1][1], {p_su_kien_id: 7});
});

test('lịch sử hơn 1000 đề xuất cũ: đề xuất đang chờ vẫn phải hiện', async () => {
  const {layDanhSachDeXuat} = await napDichVu();
  const luc = new Date().toISOString();
  const lichSu = Array.from({length: 1300}, (_, i) => ({
    DeXuatID: i + 1,
    KhuVucID: 1,
    QuyTacGiaID: 1,
    TrangThaiDuyet: i === 1299 ? 'PENDING' : 'EXPIRED',
    GiaHienTai: 100000,
    GiaDeXuat: 110000,
    GiaTinhToanTho: 110000,
    TyLeLapDay: 0.5,
    TocDoBanThucTe: 1,
    TocDoBanKyVong: 1,
    SoGioConLai: 48,
    LoaiCanhBao: 'BINH_THUONG',
    CoCanhBaoVuotKhung: false,
    LyDoDeXuat: null,
    ThoiGianDeXuat: luc,
    GhiChuDuyet: null,
    NguoiDuyetID: null,
    ThoiGianDuyet: null,
  }));
  const dong = new Proxy({khu_vuc_id: 1, suat_dien_id: 1, su_kien_id: 7}, {get: (t, k) => (k in t ? t[k] : null)});
  const client = {
    rpc: async (fn) => ({data: fn === 'lay_so_lieu_dinh_gia' ? [dong] : null, error: null}),
    from: () => bangGia(lichSu),
  };

  const kq = await layDanhSachDeXuat(7, {client});

  assert.equal(kq.khuVuc[0].deXuat.filter((d) => d.conHieuLuc).length, 1);
});
