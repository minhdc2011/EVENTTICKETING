import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const doc = (p) => readFile(p, 'utf8');

test('vé đứng: trang công khai đếm tồn kho qua lay_ton_kho_khu_dung, không suy từ bảng GHE', async () => {
  const src = await doc('src/services/eventService.ts');
  assert.match(src, /rpc\('lay_ton_kho_khu_dung'/);
  assert.match(src, /row\.LoaiKhuVuc === 'DUNG_STAND'\s*\?\s*Math\.max\(0,/);
  const sql = await doc('supabase/migrations/20261201090000_ton_kho_ve_dung_cong_khai.sql');
  // Cùng quy tắc với tao_giu_cho_theo_suat: giữ chỗ còn hạn + đã thanh toán.
  assert.match(sql, /gc\."TrangThai" = 'ACTIVE' AND gc\."HetHanLuc" > now\(\)\) OR gc\."TrangThai" = 'CONVERTED'/);
  assert.match(sql, /TrangThaiCongBo" = 'CONG_KHAI'/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.lay_ton_kho_khu_dung\(INT\) TO anon, authenticated/);
});

test('vé đã mua: hiện cả đơn giá từng vé và thành tiền khi mua nhiều vé đứng', async () => {
  const src = await doc('src/components/site/MyTickets.tsx');
  assert.match(src, /Đơn giá \(mỗi vé\)/);
  assert.match(src, /Thành tiền \(\$\{ve\.soLuong\} vé\)/);
  assert.match(src, /ve\.donGia \* ve\.soLuong/);
});

test('cấu hình mua vé: không lộ tên cột CSDL và mô tả đúng luồng OTP sau giữ chỗ', async () => {
  const src = await doc('src/components/organizer-ui/OrganizerPurchaseConfig.tsx');
  assert.doesNotMatch(src, /\(YeuCauXacMinhOTP\)/);
  assert.match(src, /giữ chỗ trước, rồi phải nhập mã OTP/);
});

test('sơ đồ phân khu: tiền tố base không bị thêm hai lần', async () => {
  const src = await doc('src/domain/assetHelper.ts');
  assert.match(src, /url\.startsWith\(`\$\{baseUrl\}\/`\)/);
});

test('logo Studio không bị tách thành "EV ENT" và ô chọn tổ chức dùng dấu ba chấm', async () => {
  const css = await doc('src/components/organizer-ui/organizer-ui.css');
  assert.match(css, /\.org-topbar-logo\.marketplace-logo \{[^}]*gap: 0;/);
  assert.match(css, /\.org-sidebar-org-card \.org-select \{\s*width: 100%;\s*min-width: 0;\s*text-overflow: ellipsis;/);
});

test('dọn dữ liệu công khai: migration ẩn sự kiện UAT/TEST và khớp TongSoGhe với số ghế thật', async () => {
  const sql = await doc('supabase/migrations/20261201100000_don_du_lieu_cong_khai_va_so_ghe.sql');
  assert.match(sql, /'DA_AN'/);
  assert.match(sql, /ILIKE 'UAT %'/);
  assert.match(sql, /ILIKE 'TEST %'/);
  assert.match(sql, /z\."LoaiKhuVuc" = 'GHE_NGOI'/);
});
