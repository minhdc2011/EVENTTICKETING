#!/usr/bin/env node
/**
 * Đặt lại KHUNG GIÁ (sàn, trần) và tốc độ đổi giá tối đa cho mọi khu đã có quy tắc giá của một sự kiện, qua RPC
 * luu_quy_tac_gia dưới tài khoản BTC demo (có nhật ký). Giá gốc, bước giá, ngưỡng lấp đầy, trọng số và trạng thái bật
 * giữ nguyên. Mặc định: sàn 70%, trần 150% so với giá gốc, tốc độ 20% mỗi chu kỳ (khung mặc định của màn Cấu hình).
 * Mật khẩu lấy từ src/config/demoAccounts.ts. Chỉ chạy trên project demo/thử nghiệm.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/dat-khung-gia-su-kien.mjs --su-kien 13 [--san 70 --tran 150 --bien-do 20]
 */
import {createClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';
import {buocGiaTheoGia} from '../src/domain/pricingPresets.js';

const {SUPABASE_URL: url, SUPABASE_ANON_KEY: anon} = process.env;
for (const [k, v] of Object.entries({SUPABASE_URL: url, SUPABASE_ANON_KEY: anon})) {
  if (!v) { console.error(`Missing environment variable: ${k}`); process.exit(2); }
}
const arg = (ten, macDinh) => {
  const i = process.argv.indexOf(`--${ten}`);
  return i >= 0 ? process.argv[i + 1] : macDinh;
};
const suKienId = Number(arg('su-kien', ''));
const sanPct = Number(arg('san', '70'));
const tranPct = Number(arg('tran', '150'));
const bienDoPct = Number(arg('bien-do', '20'));
if (!Number.isInteger(suKienId) || suKienId <= 0 || !(sanPct > 0 && sanPct <= 100) || !(tranPct >= 100) || !(bienDoPct > 0 && bienDoPct <= 100)) {
  console.error('Dùng: --su-kien <id> [--san 70 (1–100) --tran 150 (>=100) --bien-do 20 (1–100)]');
  process.exit(2);
}

const src = readFileSync(new URL('../src/config/demoAccounts.ts', import.meta.url), 'utf8');
const password = src.match(/DEMO_PASSWORD = '([^']+)'/)?.[1];
const organizer = src.match(/DEMO_ORGANIZER = \{email: '([^']+)'/)?.[1];
if (!password || !organizer) { console.error('Không đọc được src/config/demoAccounts.ts'); process.exit(2); }

const client = createClient(url, anon, {auth: {persistSession: false, autoRefreshToken: false}});
const must = ({data, error}, what) => { if (error) throw new Error(`${what}: ${error.code ?? ''} ${error.message}`); return data; };
must(await client.auth.signInWithPassword({email: organizer, password}), 'đăng nhập');

const soLieu = must(await client.rpc('lay_so_lieu_dinh_gia', {p_su_kien_id: suKienId}), `lay_so_lieu_dinh_gia(${suKienId})`);
const bao = {suKien: suKienId, daDat: 0, boQua: [], khung: {sanPct, tranPct, bienDoPct}};
for (const r of soLieu) {
  if (!r.co_quy_tac) { bao.boQua.push(`${r.ma_khu_vuc}: chưa có quy tắc`); continue; }
  const goc = Number(r.gia_goc);
  const buoc = Number(r.buoc_nhay) > 0 ? Number(r.buoc_nhay) : buocGiaTheoGia(goc);
  const san = Math.max(buoc, Math.min(goc, Math.floor((goc * sanPct) / 100 / buoc) * buoc));
  const tran = Math.max(goc, Math.ceil((goc * tranPct) / 100 / buoc) * buoc);
  must(await client.rpc('luu_quy_tac_gia', {
    p_khu_vuc_id: r.khu_vuc_id, p_gia_goc: goc, p_gia_san: san, p_gia_tran: tran, p_buoc_nhay_gia: buoc,
    p_bien_do_toi_da: bienDoPct / 100,
    p_nguong_lap_day_thap: Number(r.nguong_thap), p_nguong_lap_day_cao: Number(r.nguong_cao),
    p_trong_so_lap_day: Number(r.trong_so_lap_day), p_trong_so_toc_do_ban: Number(r.trong_so_toc_do),
    p_trong_so_thoi_gian: Number(r.trong_so_thoi_gian), p_trang_thai_kich_hoat: r.kich_hoat !== false,
  }), `luu_quy_tac_gia(khu ${r.khu_vuc_id})`);
  bao.daDat += 1;
}
console.log(JSON.stringify(bao, null, 2));
