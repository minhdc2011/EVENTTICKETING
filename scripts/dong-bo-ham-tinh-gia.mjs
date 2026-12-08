#!/usr/bin/env node
/**
 * Hàm Edge tinh-gia dùng đúng engine của giao diện (quyết định B2: một engine). Edge Function chỉ đóng gói được các tệp
 * nằm trong supabase/functions, nên script này sao nguyên văn các tệp lõi sang supabase/functions/_shared.
 * Kiểm thử tests/ham-tinh-gia.test.mjs báo lỗi nếu hai bản lệch nhau. Chạy lại sau mỗi lần sửa các tệp nguồn:
 *   node scripts/dong-bo-ham-tinh-gia.mjs
 */
import {copyFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const TEP_DONG_BO = ['pricingEngine.js', 'mockPricing.js', 'pricingServiceCore.js', 'revenueGuard.js', 'duongCongBan.js'];

const nguon = new URL('../src/domain/', import.meta.url);
const dich = new URL('../supabase/functions/_shared/', import.meta.url);
mkdirSync(fileURLToPath(dich), {recursive: true});
for (const ten of TEP_DONG_BO) copyFileSync(fileURLToPath(new URL(ten, nguon)), fileURLToPath(new URL(ten, dich)));
console.log(`Đã đồng bộ ${TEP_DONG_BO.length} tệp sang supabase/functions/_shared`);
