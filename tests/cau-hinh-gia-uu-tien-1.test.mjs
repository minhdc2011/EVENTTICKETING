import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

/**
 * Hồi quy cho các lỗi vận hành Cấu hình giá (kiểm tra ngày 30/11/2026). Giao diện tương tác đã được kiểm bằng
 * trình duyệt thật; ở đây khóa lại các điểm mấu chốt trong mã để không vô tình bị gỡ.
 */
const doc = (p) => readFile(p, 'utf8');

test('làm mới nền không đè lên lựa chọn chế độ duyệt đang sửa dở', async () => {
  const src = await doc('src/components/organizer-ui/OrganizerPricingConfig.tsx');
  // Effect đồng bộ chế độ từ máy chủ phải bỏ qua khi có bản nháp.
  assert.match(src, /useEffect\(\(\) => \{\s*if \(chuaLuu\) return;\s*const row = findRow\(rows, selection\.khuVucId\);/);
  assert.match(src, /\}, \[selection\.khuVucId, cheDoMay, rows, chuaLuu\]\);/);
  // Mỗi lần `rows` mới không được kéo theo một lần nạp lại chế độ duyệt: khóa theo tập khu.
  assert.match(src, /const khuIdsKey = rows\.map\(\(r\) => r\.khu_vuc_id\)\.join\(','\);/);
  assert.match(src, /useMemo\(\(\) => rows\.map\(\(r\) => r\.khu_vuc_id\), \[khuIdsKey\]\)/);
  // Mọi thao tác sửa đều đánh dấu bản nháp; lưu xong hoặc nạp khu mới thì xóa dấu.
  assert.match(src, /function chonCheDo\(c: CheDoKhu\) \{\s*setCheDo\(c\);\s*setChuaLuu\(true\);/);
  assert.match(src, /function handleFieldChange\([^)]*\) \{\s*setChuaLuu\(true\);/);
  assert.match(src, /case 'saved': \{\s*setChuaLuu\(false\);/);
  assert.match(src, /function loadKhu\(khuVucId: number \| null\) \{\s*setChuaLuu\(false\);/);
});

test('đổi suất hoặc khu khi còn thay đổi chưa lưu thì phải hỏi lại, và có dòng báo chưa lưu', async () => {
  const src = await doc('src/components/organizer-ui/OrganizerPricingConfig.tsx');
  assert.match(src, /function handleSuatChange\([^)]*\) \{\s*if \(!chapNhanBoThayDoi\(\)\) return;/);
  assert.match(src, /function handleKhuChange\([^)]*\) \{\s*if \(!chapNhanBoThayDoi\(\)\) return;/);
  assert.match(src, /Bạn có thay đổi chưa lưu ở khu này/);
  assert.match(src, /data-od-id="pricing-chua-luu"/);
  assert.match(src, /addEventListener\('beforeunload', chan\)/);
});

test('lỗi nằm trong mục nâng cao thì mục đó được mở ra', async () => {
  const src = await doc('src/components/organizer-ui/OrganizerPricingConfig.tsx');
  assert.match(src, /setMoNangCao\(true\)/);
  assert.match(src, /<details className="org-pricing-advanced" open=\{moNangCao\}/);
});

test('hướng dẫn không nhắc nút "Tính đề xuất giá ngay" vì giao diện không có nút này', async () => {
  const panel = await doc('src/components/organizer-ui/OrganizerPricingPanel.tsx');
  assert.doesNotMatch(panel, /Tính đề xuất giá ngay/);
  assert.match(panel, /máy chủ tự tính/);
  // Không nút nào trong phân hệ BTC chứa chữ "Tính đề xuất".
  for (const f of ['OrganizerPriceProposals.tsx', 'OrganizerPricingPanel.tsx', 'OrganizerPricingConfig.tsx']) {
    assert.doesNotMatch(await doc(`src/components/organizer-ui/${f}`), /<button[^>]*>[^<]*Tính đề xuất/);
  }
});

test('tên suất diễn dùng giờ diễn, không lộ mã suất hay mã trạng thái', async () => {
  const cfg = await doc('src/components/organizer-ui/OrganizerPricingConfig.tsx');
  const prop = await doc('src/components/organizer-ui/OrganizerPriceProposals.tsx');
  const ov = await doc('src/components/organizer-ui/OrganizerPriceOverview.tsx');
  assert.doesNotMatch(cfg, /Suất #\{/);
  assert.doesNotMatch(prop, /`Suất #\$\{/);
  assert.match(cfg, /nhanSuat\.get\(s\.suatDienId\)\?\.nhan/);
  assert.match(prop, /nhanCacSuatDien\(rows\)\.get\(proposal\.suatDienId\)/);
  assert.match(ov, /nhieuSuat/);
  assert.match(ov, /className="org-ov-suat-row"/);
});

test('mỗi chu kỳ làm mới nền chỉ làm mới số liệu một lần, không tăng thêm nhịp nạp đề xuất riêng', async () => {
  const panel = await doc('src/components/organizer-ui/OrganizerPricingPanel.tsx');
  assert.doesNotMatch(panel, /setProposalTick|proposalTick/);
  assert.doesNotMatch(panel, /refreshTrigger=/);
  const interval = panel.match(/window\.setInterval\(\(\) => \{[\s\S]*?CHU_KY_CAP_NHAT_MS\);/)[0];
  assert.equal((interval.match(/refreshMetrics\(\)/g) ?? []).length, 1);
});
