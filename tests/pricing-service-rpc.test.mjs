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
    from: () => ({select: () => ({in: async () => ({data: [], error: null})})}),
  };

  await layDanhSachDeXuat(7, {client});

  assert.deepEqual(
    goi.map(([fn]) => fn),
    ['lay_so_lieu_dinh_gia', 'lay_nhip_ban'],
  );
  assert.deepEqual(goi[1][1], {p_su_kien_id: 7});
});
