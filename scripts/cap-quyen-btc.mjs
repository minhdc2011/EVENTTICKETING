#!/usr/bin/env node
/**
 * Cấp (hoặc thu hồi) quyền Ban tổ chức cho một tài khoản đã đăng ký, bằng hàm gan_loai_tai_khoan (chỉ service_role gọi được).
 * Khóa service_role chỉ đặt trong biến môi trường, không ghi vào repo.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/cap-quyen-btc.mjs --liet-ke
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/cap-quyen-btc.mjs --email btc@example.com [--loai ORGANIZER|USER|ADMIN]
 *
 * --liet-ke: in 20 tài khoản đăng ký gần nhất kèm loại hiện tại (để tìm đúng email). Mặc định --loai ORGANIZER.
 * Sau khi cấp, người dùng đăng xuất rồi đăng nhập lại ở /organizer/login.
 */
import {createClient} from '@supabase/supabase-js';

const {SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey} = process.env;
for (const [k, v] of Object.entries({SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey})) {
  if (!v) { console.error(`Missing environment variable: ${k}`); process.exit(2); }
}
const arg = (ten) => {
  const i = process.argv.indexOf(`--${ten}`);
  return i >= 0 && !process.argv[i + 1]?.startsWith('--') ? process.argv[i + 1] : undefined;
};
const admin = createClient(url, serviceKey, {auth: {persistSession: false, autoRefreshToken: false}});

async function loaiTaiKhoan(ids) {
  if (!ids.length) return new Map();
  const {data, error} = await admin.from('HO_SO_NGUOI_DUNG').select('NguoiDungID, LoaiTaiKhoan').in('NguoiDungID', ids);
  if (error) throw new Error(`đọc HO_SO_NGUOI_DUNG: ${error.message}`);
  return new Map(data.map((r) => [r.NguoiDungID, r.LoaiTaiKhoan]));
}

if (process.argv.includes('--liet-ke')) {
  const {data, error} = await admin.auth.admin.listUsers({page: 1, perPage: 1000});
  if (error) throw new Error(`listUsers: ${error.message}`);
  const moiNhat = [...data.users].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 20);
  const loai = await loaiTaiKhoan(moiNhat.map((u) => u.id));
  console.log(JSON.stringify(moiNhat.map((u) => ({
    email: u.email, loai: loai.get(u.id) ?? '(chưa có hồ sơ)', taoLuc: u.created_at, daXacThucEmail: Boolean(u.email_confirmed_at),
  })), null, 2));
  process.exitCode = 0;
} else {
  await capQuyen();
}

async function capQuyen() {
const email = arg('email');
const loai = (arg('loai') ?? 'ORGANIZER').toUpperCase();
if (!email || !email.includes('@') || !['USER', 'ORGANIZER', 'ADMIN'].includes(loai)) {
  console.error('Dùng: --liet-ke  hoặc  --email <email> [--loai ORGANIZER|USER|ADMIN]');
  process.exit(2);
}
const {data, error} = await admin.rpc('gan_loai_tai_khoan', {p_email: email, p_loai: loai});
if (error) throw new Error(`gan_loai_tai_khoan: ${error.code ?? ''} ${error.message}`);
console.log(JSON.stringify(data, null, 2));
}
