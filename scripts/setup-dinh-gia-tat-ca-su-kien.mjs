#!/usr/bin/env node
/**
 * Chuẩn bị Dynamic Pricing cho MỌI sự kiện của tổ chức demo (chạy dưới tài khoản BTC demo, qua RPC có nhật ký):
 *   1. Khu chưa có quy tắc giá: áp mẫu "Cân bằng" (giá hiện hành làm giá gốc) bằng luu_quy_tac_gia.
 *   2. Bật chế độ thử nghiệm cho từng sự kiện (bat_che_do_thu_nghiem).
 *   3. (tùy chọn --dat-lai) Đặt lại từng sự kiện (dat_lai_su_kien_thu_nghiem): xóa lượt mua, trả ghế, đưa giá về giá gốc.
 * Mật khẩu lấy từ src/config/demoAccounts.ts. Chỉ chạy trên project demo/thử nghiệm.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/setup-dinh-gia-tat-ca-su-kien.mjs [--dat-lai]
 */
import {createClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';
import {tinhMauThietLap} from '../src/domain/pricingPresets.js';

const {SUPABASE_URL: url, SUPABASE_ANON_KEY: anon} = process.env;
for (const [k, v] of Object.entries({SUPABASE_URL: url, SUPABASE_ANON_KEY: anon})) {
  if (!v) { console.error(`Missing environment variable: ${k}`); process.exit(2); }
}
const datLai = process.argv.includes('--dat-lai');
const src = readFileSync(new URL('../src/config/demoAccounts.ts', import.meta.url), 'utf8');
const password = src.match(/DEMO_PASSWORD = '([^']+)'/)?.[1];
const organizer = src.match(/DEMO_ORGANIZER = \{email: '([^']+)'/)?.[1];
if (!password || !organizer) { console.error('Không đọc được src/config/demoAccounts.ts'); process.exit(2); }

const client = createClient(url, anon, {auth: {persistSession: false, autoRefreshToken: false}});
const must = ({data, error}, what) => { if (error) throw new Error(`${what}: ${error.code ?? ''} ${error.message}`); return data; };
must(await client.auth.signInWithPassword({email: organizer, password}), 'đăng nhập');

const suKien = must(await client.from('SU_KIEN').select('SuKienID,TenSuKien,TrangThaiCongBo').neq('TrangThaiCongBo', 'DA_AN').order('SuKienID'), 'SU_KIEN');
const bao = [];
for (const sk of suKien) {
  const id = sk.SuKienID;
  let soLieu;
  try {
    soLieu = must(await client.rpc('lay_so_lieu_dinh_gia', {p_su_kien_id: id}), `lay_so_lieu_dinh_gia(${id})`);
  } catch (e) {
    bao.push({suKien: id, ten: sk.TenSuKien, boQua: String(e.message)});
    continue;
  }
  let moi = 0;
  for (const r of soLieu) {
    if (r.co_quy_tac || !(Number(r.gia_hien_hanh) > 0)) continue;
    const m = tinhMauThietLap('can_bang', Number(r.gia_hien_hanh));
    if (!m) continue;
    must(await client.rpc('luu_quy_tac_gia', {
      p_khu_vuc_id: r.khu_vuc_id, p_gia_goc: Number(m.giaGoc), p_gia_san: Number(m.giaSan), p_gia_tran: Number(m.giaTran),
      p_buoc_nhay_gia: Number(m.buocNhayGia), p_bien_do_toi_da: Number(m.bienDoToiDa),
      p_nguong_lap_day_thap: Number(m.nguongLapDayThap), p_nguong_lap_day_cao: Number(m.nguongLapDayCao),
      p_trong_so_lap_day: Number(m.trongSoLapDay), p_trong_so_toc_do_ban: Number(m.trongSoTocDoBan),
      p_trong_so_thoi_gian: Number(m.trongSoThoiGian), p_trang_thai_kich_hoat: true,
    }), `luu_quy_tac_gia(khu ${r.khu_vuc_id})`);
    moi += 1;
  }
  must(await client.rpc('bat_che_do_thu_nghiem', {p_su_kien_id: id, p_bat: true}), `bat_che_do_thu_nghiem(${id})`);
  let datLaiKq = null;
  if (datLai) datLaiKq = must(await client.rpc('dat_lai_su_kien_thu_nghiem', {p_su_kien_id: id}), `dat_lai_su_kien_thu_nghiem(${id})`);
  bao.push({suKien: id, ten: sk.TenSuKien, khuMoiCoQuyTac: moi, tongKhu: soLieu.length, datLai: datLaiKq});
}
console.log(JSON.stringify(bao, null, 2));
