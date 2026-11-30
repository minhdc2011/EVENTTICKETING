import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {CATALOG_SORTS, sortCatalogEvents} from '../src/domain/catalogFilters.js';

const doc = (p) => readFile(p, 'utf8');
const events = [
  {id: 1, name: 'Zeta', startsAt: '2026-12-31T19:00:00+07:00'},
  {id: 2, name: 'Alpha', startsAt: '2026-11-01T19:00:00+07:00'},
  {id: 3, name: 'Đông', startsAt: ''},
  {id: 4, name: 'Beta', startsAt: '2026-11-01T19:00:00+07:00'},
];

test('sắp xếp danh sách sự kiện: mặc định giữ nguyên, ngày diễn, tên A→Z; không đổi mảng gốc', () => {
  const copy = events.slice();
  assert.deepEqual(sortCatalogEvents(events, CATALOG_SORTS.DEFAULT).map((e) => e.id), [1, 2, 3, 4]);
  // Ngày gần nhất trước; hòa thì giữ thứ tự ban đầu; thiếu ngày xếp cuối.
  assert.deepEqual(sortCatalogEvents(events, CATALOG_SORTS.DATE_ASC).map((e) => e.id), [2, 4, 1, 3]);
  assert.deepEqual(sortCatalogEvents(events, CATALOG_SORTS.DATE_DESC).map((e) => e.id), [1, 2, 4, 3]);
  assert.deepEqual(sortCatalogEvents(events, CATALOG_SORTS.NAME_ASC).map((e) => e.id), [2, 4, 3, 1]);
  assert.deepEqual(events, copy);
  assert.deepEqual(sortCatalogEvents(null), []);
  assert.deepEqual(sortCatalogEvents(events, 'KHONG_HOP_LE').map((e) => e.id), [1, 2, 3, 4]);
});

test('bảng giá vé: đã nối CSDL thì đọc từ KHU_VUC, danh sách cố định chỉ là dự phòng', async () => {
  const src = await doc('src/services/eventService.ts');
  assert.match(src, /event\.templateKey !== 'SUPER_CONCERT_2026' && \(runtimeConfig\.useMockData \|\| !isSupabaseConfigured\(\)\)\) return specificTiers/);
  assert.match(src, /if \(specificTiers && \(data \?\? \[\]\)\.length === 0\) return specificTiers/);
  assert.match(src, /if \(error\) \{\s*if \(specificTiers\) return specificTiers;\s*throw error;/);
});

test('popup giữ chỗ: tên khu lấy từ catalog, không hiện mã thô như DEMO_VIP', async () => {
  const dlg = await doc('src/components/event-template/HoldConfirmationDialog.tsx');
  assert.match(dlg, /zoneNameByCode\?\.\[line\.zoneCode\] \|\| line\.zoneCode/);
  const map = await doc('src/components/event-template/SeatMapSection.tsx');
  assert.match(map, /zoneNameByCode=\{zoneNameByCode\}/);
});

test('ô nhập có id/name; vùng nền không dùng aria-hidden cùng inert; ảnh sơ đồ có kích thước', async () => {
  assert.match(await doc('src/components/event-template/MapToolbar.tsx'), /id="search"\s+name="seatSearch"/);
  assert.match(await doc('src/components/site/SearchBlock.tsx'), /id="event-search"\s+name="eventSearch"/);
  assert.match(await doc('src/components/OrganizerPortal.tsx'), /id="org-event-search"\s+name="orgEventSearch"/);
  assert.match(await doc('src/components/organizer-ui/OrganizerSidebar.tsx'), /id="org-switcher"\s+name="organization"/);
  const auth = await doc('src/components/BuyerAuth.tsx');
  for (const n of ['fullName', 'email', 'password', 'confirmPassword']) assert.match(auth, new RegExp(`name="${n}"`));
  const portal = await doc('src/components/OrganizerPortal.tsx');
  assert.doesNotMatch(portal, /aria-hidden=\{backgroundInert/);
  assert.match(await doc('src/components/event-template/EventMediaSection.tsx'), /width=\{1000\}\s+height=\{750\}/);
});

test('màn chọn vé: giá trước đó gạch ngang cạnh giá động khi có biến động', async () => {
  const src = await doc('src/components/event-template/TicketTiersSection.tsx');
  assert.match(src, /<s className="et-tier-price-old et-num"/);
  assert.match(src, /formatMoney\(chiBao\.giaCu\)/);
});

test('trang sự kiện có ô sắp xếp; migration ẩn Hanou', async () => {
  const cat = await doc('src/components/EventCatalog.tsx');
  assert.match(cat, /id="catalog-sort"/);
  assert.match(cat, /sortCatalogEvents\(/);
  const sql = await doc('supabase/migrations/20261201120000_an_su_kien_hanou.sql');
  assert.match(sql, /"Slug" = 'hanou'/);
  assert.match(sql, /'DA_AN'/);
});

test('vòng 2: ô tìm ghế memo hóa, sidebar Studio 320px ở cả hai nơi khai báo, modal sửa sự kiện có name', async () => {
  const bar = await doc('src/components/event-template/MapToolbar.tsx');
  assert.match(bar, /const SeatSearchInput = memo\(/);
  assert.match(bar, /<SeatSearchInput value=\{searchQuery\} onChange=\{onSearchChange\} \/>/);
  const css = await doc('src/index.css');
  assert.match(css, /\.organizer-layout \{\s*display: grid;\s*grid-template-columns: 320px 1fr;/);
  const wiz = await doc('src/components/organizer-ui/OrganizerEventWizard.tsx');
  const tags = [...wiz.matchAll(/<(input|select|textarea)\b([\s\S]*?)(?<![=])>/g)].map((m) => m[2]);
  const thieu = tags.filter((t) => !/\b(id|name)=/.test(t));
  assert.equal(thieu.length, 0, `còn ${thieu.length} ô thiếu id/name trong modal sửa sự kiện`);
});
