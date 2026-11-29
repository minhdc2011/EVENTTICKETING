#!/usr/bin/env node
/**
 * Tạo (idempotent) 5 tài khoản người mua DEMO để demo "nhiều người cùng mua một khu":
 *   demo1@demo.vn ... demo5@demo.vn
 * Email kết thúc @demo.vn nên dùng được mã demo thay OTP (xem migration 20261124100000); mã do người demo giữ,
 * không nằm trong mã nguồn. Mật khẩu lấy từ src/config/demoAccounts.ts (DEMO_PASSWORD).
 * Chỉ chạy trên project demo/thử nghiệm. XÓA các tài khoản này sau buổi bảo vệ.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed-demo-buyers.mjs
 */
import {createClient} from '@supabase/supabase-js';
import {readFileSync} from 'node:fs';

const {SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey} = process.env;
for (const [k, v] of Object.entries({SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey})) {
  if (!v) { console.error(`Missing environment variable: ${k}`); process.exit(2); }
}
const src = readFileSync(new URL('../src/config/demoAccounts.ts', import.meta.url), 'utf8');
const password = src.match(/DEMO_PASSWORD = '([^']+)'/)?.[1];
if (!password) { console.error('Không đọc được src/config/demoAccounts.ts'); process.exit(2); }

const admin = createClient(url, serviceKey, {auth: {persistSession: false, autoRefreshToken: false}});
const emails = [1, 2, 3, 4, 5].map((n) => `demo${n}@demo.vn`);
const out = [];

for (const email of emails) {
  const {data, error} = await admin.auth.admin.createUser({email, password, email_confirm: true});
  if (!error) {
    out.push({email, id: data.user.id, trangThai: 'đã tạo'});
    continue;
  }
  if (!/already|exists|registered/i.test(error.message)) throw new Error(`createUser(${email}): ${error.message}`);
  const list = await admin.auth.admin.listUsers({page: 1, perPage: 1000});
  const u = list.data.users.find((x) => x.email === email);
  if (!u) throw new Error(`Không tìm thấy ${email}`);
  const {error: ue} = await admin.auth.admin.updateUserById(u.id, {password, email_confirm: true});
  if (ue) throw new Error(`updateUser(${email}): ${ue.message}`);
  out.push({email, id: u.id, trangThai: 'đã có, đặt lại mật khẩu'});
}
console.log(JSON.stringify(out, null, 2));
