#!/usr/bin/env node
/**
 * Mua thử vé bằng tài khoản demo (demo1..5@demo.vn hoặc buyer@demo.vn) để kiểm tra Dynamic Pricing end-to-end
 * mà không cần mở giao diện. Đi đúng đường của khán giả: tao_giu_cho_theo_suat rồi xac_nhan_thanh_toan.
 * Mã demo thay OTP lấy từ biến môi trường MA_DEMO, không ghi vào tệp nào.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... MA_DEMO=... \
 *   node scripts/demo-mua-ve-thu.mjs --nguoi demo1 --su-kien demo-dinh-gia-dong-khu-dung --khu DEMO_VIP --so-luong 2
 *   node scripts/demo-mua-ve-thu.mjs --nguoi demo2 --su-kien demo-dinh-gia-dong-khu-dung --khu DEMO_STANDARD --so-luong 1
 */
import {createClient} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';

const {SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, MA_DEMO: maDemo} = process.env;
for (const [k, v] of Object.entries({SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, MA_DEMO: maDemo})) {
  if (!v) { console.error(`Missing environment variable: ${k}`); process.exit(2); }
}
const arg = (ten) => {
  const i = process.argv.indexOf(`--${ten}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const nguoi = arg('nguoi');
const suKienSlug = arg('su-kien');
const khu = arg('khu');
const ghe = arg('ghe');
const soLuong = Number(arg('so-luong') ?? 1);
if (!nguoi || !suKienSlug || !khu) { console.error('Cần --nguoi, --su-kien (slug), --khu (và --ghe hoặc --so-luong)'); process.exit(2); }

const src = readFileSync(new URL('../src/config/demoAccounts.ts', import.meta.url), 'utf8');
const password = src.match(/DEMO_PASSWORD = '([^']+)'/)?.[1];
const email = nguoi.includes('@') ? nguoi : `${nguoi}@demo.vn`;

const client = createClient(url, anon, {auth: {persistSession: false, autoRefreshToken: false}});
const must = ({data, error}, what) => { if (error) throw new Error(`${what}: ${error.code ?? ''} ${error.message}`); return data; };
must(await client.auth.signInWithPassword({email, password}), 'đăng nhập');

const suKien = must(await client.from('SU_KIEN').select('SuKienID').eq('Slug', suKienSlug).limit(1), 'tìm sự kiện');
if (!suKien.length) throw new Error(`Không thấy sự kiện ${suKienSlug}`);
const suat = must(await client.from('SUAT_DIEN').select('SuatDienID').eq('SuKienID', suKien[0].SuKienID).order('SuatDienID').limit(1), 'tìm suất');
if (!suat.length) throw new Error(`Sự kiện ${suKienSlug} chưa có suất`);
const phien = randomUUID();
const item = ghe ? {ticketCode: ghe, zoneCode: khu} : {ticketCode: `${khu.slice(0, 13)}-${randomUUID().slice(0, 8)}`, zoneCode: khu, quantity: soLuong};
const hold = must(await client.rpc('tao_giu_cho_theo_suat', {p_suat_dien_id: suat[0].SuatDienID, p_phien_id: phien, p_items: [item]}), 'giữ chỗ');
const holdId = hold.holdId ?? hold.giuChoId ?? hold.id;
const xacNhan = must(await client.rpc('xac_nhan_thanh_toan', {p_giu_cho_id: holdId, p_phien_id: phien, p_ma_demo: maDemo}), 'xác nhận thanh toán');
console.log(JSON.stringify({email, khu, ghe: ghe ?? null, soLuong: ghe ? 1 : soLuong, trangThai: xacNhan.trangThai ?? xacNhan.status ?? 'ok'}));
