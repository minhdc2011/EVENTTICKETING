-- pgTAP: bo lap lich phia may chu (pg_cron, trigger, goi_ham_tinh_gia), tu_duyet_he_thong va nhat ky hoat dong.
-- Migration duoc kiem: 20261130120000_sprint2_lich_tinh_gia_may_chu.sql, 20261130130000_sprint2_nhat_ky_hoat_dong.sql
-- Fixture: ID 9971xx, UUID aaaa1111-..., tat ca bi ROLLBACK.
BEGIN;

SELECT plan(45);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('aaaa1111-aaaa-4aaa-8aaa-000000000001', 'authenticated', 'authenticated', 't9-owner@example.com'),
  ('aaaa1111-aaaa-4aaa-8aaa-000000000002', 'authenticated', 'authenticated', 'buyer1@example.com'),
  ('aaaa1111-aaaa-4aaa-8aaa-000000000003', 'authenticated', 'authenticated', 't9-outsider@example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('aaaa1111-aaaa-4aaa-8aaa-000000000001', 'T9 Owner', 'ORGANIZER'),
  ('aaaa1111-aaaa-4aaa-8aaa-000000000002', 'T9 Buyer', 'USER'),
  ('aaaa1111-aaaa-4aaa-8aaa-000000000003', 'T9 Outsider', 'ORGANIZER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug") VALUES
  ('aaaa1111-0000-4aaa-8aaa-0000000000a1', 'T9 Org', 't9-org'),
  ('aaaa1111-0000-4aaa-8aaa-0000000000b1', 'T9 Org B', 't9-org-b')
ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro") VALUES
  ('aaaa1111-0000-4aaa-8aaa-0000000000a1', 'aaaa1111-aaaa-4aaa-8aaa-000000000001', 'CHU_SO_HUU'),
  ('aaaa1111-0000-4aaa-8aaa-0000000000b1', 'aaaa1111-aaaa-4aaa-8aaa-000000000003', 'CHU_SO_HUU')
ON CONFLICT DO NOTHING;

INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
) VALUES
  (997101, 'T9 Event', 't9-event', 'aaaa1111-0000-4aaa-8aaa-0000000000a1',
   NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days',
   'Ha Noi', 'San T9', 'DANG_MO_BAN', 'BAN_NHAP'),
  (997102, 'T9 Event B', 't9-event-b', 'aaaa1111-0000-4aaa-8aaa-0000000000b1',
   NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days',
   'Ha Noi', 'San T9', 'DANG_MO_BAN', 'BAN_NHAP');
INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
) VALUES
  (997101, 997101, 't9-s1', 'T9 Show', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'DANG_MO_BAN'),
  (997102, 997102, 't9-s2', 'T9 Show B', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'DANG_MO_BAN');

-- 6 khu dung cua su kien A (moi khu mot truong hop) + 1 khu cua su kien B.
INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
) VALUES
  (997111, 997101, 997101, 'T9_A', 'T9 Khu A', 'DUNG_STAND', 500000, '#111111', 50),
  (997112, 997101, 997101, 'T9_B', 'T9 Khu B', 'DUNG_STAND', 500000, '#111111', 50),
  (997113, 997101, 997101, 'T9_C', 'T9 Khu C', 'DUNG_STAND', 360000, '#111111', 50),
  (997114, 997101, 997101, 'T9_D', 'T9 Khu D', 'DUNG_STAND', 520000, '#111111', 50),
  (997115, 997101, 997101, 'T9_E', 'T9 Khu E', 'DUNG_STAND', 500000, '#111111', 50),
  (997116, 997101, 997101, 'T9_F', 'T9 Khu F', 'DUNG_STAND', 500000, '#111111', 50),
  (997117, 997102, 997102, 'T9_G', 'T9 Khu G', 'DUNG_STAND', 500000, '#111111', 50);
INSERT INTO public."QUY_TAC_GIA" ("QuyTacGiaID", "KhuVucID", "GiaGoc", "GiaSan", "GiaTran") VALUES
  (997121, 997111, 500000, 350000, 750000), (997122, 997112, 500000, 350000, 750000),
  (997123, 997113, 500000, 350000, 750000), (997124, 997114, 500000, 350000, 750000),
  (997125, 997115, 500000, 350000, 750000), (997126, 997116, 500000, 350000, 750000),
  (997127, 997117, 500000, 350000, 750000);
-- Che do: A, C, D, E, F tu dong 10%; B giu THU_CONG.
UPDATE public."QUY_TAC_GIA" SET "CheDoDuyet" = 'TU_DONG', "NguongTuDuyetPhanTram" = 10
 WHERE "KhuVucID" IN (997111, 997113, 997114, 997115, 997116);

INSERT INTO public."DE_XUAT_GIA" (
  "DeXuatID", "QuyTacGiaID", "KhuVucID", "TyLeLapDay", "TocDoBanThucTe", "TocDoBanKyVong",
  "SoGioConLai", "GiaHienTai", "GiaTinhToanTho", "GiaDeXuat", "TrangThaiDuyet", "LyDoDeXuat", "ThoiGianDeXuat"
) VALUES
  (997131, 997121, 997111, 0.5, 5, 4, 48, 500000, 540000, 540000, 'PENDING', 'tang 8%', now()),
  (997132, 997122, 997112, 0.5, 5, 4, 48, 500000, 540000, 540000, 'PENDING', 'che do tay', now()),
  (997133, 997123, 997113, 0.5, 5, 4, 48, 360000, 340000, 340000, 'PENDING', 'duoi san', now()),
  (997134, 997124, 997114, 0.5, 5, 4, 48, 500000, 540000, 540000, 'PENDING', 'gia da doi', now()),
  (997135, 997125, 997115, 0.5, 5, 4, 48, 500000, 540000, 540000, 'PENDING', 'het han', now() - INTERVAL '121 minutes'),
  (997136, 997126, 997116, 0.5, 5, 4, 48, 500000, 600000, 600000, 'PENDING', 'tang 20%', now()),
  (997137, 997127, 997117, 0.5, 5, 4, 48, 500000, 540000, 540000, 'PENDING', 'su kien khac', now());

-- Hoat dong: khach thanh toan 2 ve khu A, mot luot giu cho het han 1 ve khu B, mot luot ACTIVE 1 ve khu A.
INSERT INTO public."GIU_CHO" ("GiuChoID", "SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "HetHanLuc", "NgayTao", "NgayCapNhat") VALUES
  ('bbbb0000-0000-4000-8000-000000000001', 997101, 997101, gen_random_uuid(), 'aaaa1111-aaaa-4aaa-8aaa-000000000002', 'CONVERTED', now() + INTERVAL '5 minutes', now() - INTERVAL '10 minutes', now() - INTERVAL '9 minutes'),
  ('bbbb0000-0000-4000-8000-000000000002', 997101, 997101, gen_random_uuid(), 'aaaa1111-aaaa-4aaa-8aaa-000000000002', 'EXPIRED', now() - INTERVAL '3 minutes', now() - INTERVAL '8 minutes', now() - INTERVAL '3 minutes'),
  ('bbbb0000-0000-4000-8000-000000000003', 997101, 997101, gen_random_uuid(), NULL, 'ACTIVE', now() + INTERVAL '4 minutes', now() - INTERVAL '1 minute', now() - INTERVAL '1 minute'),
  ('bbbb0000-0000-4000-8000-000000000004', 997102, 997102, gen_random_uuid(), 'aaaa1111-aaaa-4aaa-8aaa-000000000002', 'CONVERTED', now() + INTERVAL '5 minutes', now(), now());
INSERT INTO public."CHI_TIET_GIU_CHO" ("GiuChoID", "KhuVucID", "GheID", "MaVe", "SoLuong", "DonGiaChot") VALUES
  ('bbbb0000-0000-4000-8000-000000000001', 997111, NULL, 'T9-VE-1', 2, 500000),
  ('bbbb0000-0000-4000-8000-000000000002', 997112, NULL, 'T9-VE-2', 1, 500000),
  ('bbbb0000-0000-4000-8000-000000000003', 997111, NULL, 'T9-VE-3', 1, 500000),
  ('bbbb0000-0000-4000-8000-000000000004', 997117, NULL, 'T9-VE-4', 3, 500000);

-- ---- 1-6. Danh muc: lich pg_cron, trigger, quyen
SELECT ok(EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tinh-gia-moi-phut' AND active), 'co lich pg_cron tinh-gia-moi-phut dang bat');
SELECT has_trigger('public', 'GIU_CHO', 'trg_tinh_gia_sau_thanh_toan', 'GIU_CHO co trigger tinh gia sau thanh toan');
SELECT ok(NOT has_function_privilege('anon', 'public.tu_duyet_he_thong(bigint)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.tu_duyet_he_thong(bigint)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.tu_duyet_he_thong(bigint)', 'EXECUTE'),
  'tu_duyet_he_thong chi cho service_role');
SELECT ok(NOT has_function_privilege('authenticated', 'public.goi_ham_tinh_gia(integer)', 'EXECUTE')
      AND NOT has_function_privilege('anon', 'public.goi_ham_tinh_gia(integer)', 'EXECUTE'),
  'goi_ham_tinh_gia khong goi duoc tu client');
SELECT ok(NOT has_table_privilege('authenticated', 'public."CAU_HINH_LICH_TINH_GIA"', 'SELECT')
      AND NOT has_table_privilege('anon', 'public."CAU_HINH_LICH_TINH_GIA"', 'SELECT'),
  'bi mat goi ham khong doc duoc tu client');
SELECT lives_ok($$SELECT public.goi_ham_tinh_gia(997101)$$, 'goi_ham_tinh_gia khong cau hinh: im lang, khong loi');

-- ---- 7-8. Cau hinh sai/khong ket noi duoc van khong lam hong giao dich mua ve
INSERT INTO public."CAU_HINH_LICH_TINH_GIA" ("Khoa", "GiaTri") VALUES
  ('URL_HAM', 'http://127.0.0.1:1/khong-ton-tai'), ('CRON_SECRET', 'bi-mat-thu');
SELECT lives_ok($$SELECT public.goi_ham_tinh_gia(997101)$$, 'goi_ham_tinh_gia voi URL khong ket noi duoc van khong nem loi');
SELECT lives_ok($$UPDATE public."GIU_CHO" SET "TrangThai" = 'CONVERTED' WHERE "GiuChoID" = 'bbbb0000-0000-4000-8000-000000000003'$$,
  'thanh toan xong (CONVERTED) van thanh cong du trigger goi ham loi');
-- Dua luot giu cho ACTIVE ve nhu cu cho cac phep kiem hoat dong ben duoi.
UPDATE public."GIU_CHO" SET "TrangThai" = 'ACTIVE' WHERE "GiuChoID" = 'bbbb0000-0000-4000-8000-000000000003';

-- ---- 9-10. Nguoi dung thuong khong goi duoc tu_duyet_he_thong
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','aaaa1111-aaaa-4aaa-8aaa-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"aaaa1111-aaaa-4aaa-8aaa-000000000001"}',true);
SELECT throws_ok($$SELECT public.tu_duyet_he_thong(997131)$$, '42501', NULL, 'chu so huu dang nhap cung khong goi duoc tu_duyet_he_thong');
RESET ROLE;

-- ---- 11-31. tu_duyet_he_thong duoi vai tro service_role
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',true), set_config('request.jwt.claims','{"role":"service_role"}',true);
CREATE TEMP TABLE t9_res (step TEXT PRIMARY KEY, res JSONB NOT NULL) ON COMMIT DROP;
GRANT INSERT, SELECT ON t9_res TO service_role;
INSERT INTO t9_res SELECT 'a', public.tu_duyet_he_thong(997131);
INSERT INTO t9_res SELECT 'b', public.tu_duyet_he_thong(997132);
INSERT INTO t9_res SELECT 'c', public.tu_duyet_he_thong(997133);
INSERT INTO t9_res SELECT 'd', public.tu_duyet_he_thong(997134);
INSERT INTO t9_res SELECT 'e', public.tu_duyet_he_thong(997135);
INSERT INTO t9_res SELECT 'f', public.tu_duyet_he_thong(997136);
INSERT INTO t9_res SELECT 'a2', public.tu_duyet_he_thong(997131);
INSERT INTO t9_res SELECT 'x', public.tu_duyet_he_thong(999999999);
RESET ROLE;

SELECT is((SELECT res->>'ketQua' FROM t9_res WHERE step = 'a'), 'DA_DUYET', 'khu A: +8% trong nguong 10% -> he thong tu duyet');
SELECT is((SELECT (res->>'heThong')::boolean FROM t9_res WHERE step = 'a'), TRUE, 'ket qua danh dau heThong');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 997111), 540000::numeric, 'gia khu A doi sang 540.000');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997131), 'APPROVED', 'de xuat APPROVED');
SELECT is((SELECT "NguoiDuyetID" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997131), NULL::uuid, 'khong co nguoi duyet (he thong)');
SELECT is(
  (SELECT count(*)::int FROM public."NHAT_KY_GIA"
    WHERE "DeXuatID" = 997131 AND "NguoiThucHienID" IS NULL AND "LyDoThayDoi" LIKE '[TU_DONG] He thong tu duyet%'
      AND "GiaCu" = 500000 AND "GiaMoi" = 540000),
  1, 'NHAT_KY_GIA bat bien ghi lan he thong tu duyet, khong co nguoi thuc hien');
SELECT is((SELECT res->>'ma' FROM t9_res WHERE step = 'b'), 'KHONG_BAT_TU_DUYET', 'khu B o che do THU_CONG: khong tu duyet');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997132), 'PENDING', 'khu B van PENDING cho BTC');
SELECT is((SELECT res->>'ma' FROM t9_res WHERE step = 'c'), 'NGOAI_KHUNG_GIA', 'khu C: de xuat duoi gia san bi chan dù trong nguong');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 997113), 360000::numeric, 'gia khu C khong doi');
SELECT is((SELECT res->>'ma' FROM t9_res WHERE step = 'd'), 'GIA_DA_THAY_DOI', 'khu D: gia da doi so voi luc de xuat -> bo qua');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 997114), 520000::numeric, 'gia khu D khong bi ghi de');
SELECT is((SELECT res->>'ketQua' FROM t9_res WHERE step = 'e'), 'HET_HAN', 'khu E: de xuat qua 120 phut -> het han');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997135), 'EXPIRED', 'khu E: trang thai EXPIRED');
SELECT is((SELECT res->>'ma' FROM t9_res WHERE step = 'f'), 'VUOT_NGUONG_TU_DUYET', 'khu F: +20% vuot nguong 10% -> can BTC duyet');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997136), 'PENDING', 'khu F van PENDING');
SELECT is((SELECT res->>'ma' FROM t9_res WHERE step = 'a2'), 'DE_XUAT_DA_XU_LY', 'goi lai tren de xuat da duyet: khong duyet doi');
SELECT is((SELECT count(*)::int FROM public."NHAT_KY_GIA" WHERE "DeXuatID" = 997131), 1, 'khong them dong nhat ky khi goi lai');
SELECT is((SELECT res->>'ma' FROM t9_res WHERE step = 'x'), 'DE_XUAT_KHONG_TON_TAI', 'de xuat khong ton tai: bo qua, khong loi');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997137), 'PENDING', 'de xuat cua su kien khac khong bi dung vao');

-- ---- 32-44. Nhat ky hoat dong
SELECT is(public.che_email_nguoi_dung('buyer1@example.com'), 'b***1@example.com', 'che email: giu ky tu dau/cuoi va ten mien');
SELECT is(public.che_email_nguoi_dung('ab@demo.vn'), 'a***@demo.vn', 'che email ngan');
SELECT is(public.che_email_nguoi_dung(NULL), 'Khach an danh', 'khong co email: khach an danh');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','aaaa1111-aaaa-4aaa-8aaa-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"aaaa1111-aaaa-4aaa-8aaa-000000000001"}',true);
CREATE TEMP TABLE t9_hd (res JSONB NOT NULL) ON COMMIT DROP;
GRANT INSERT, SELECT ON t9_hd TO authenticated;
INSERT INTO t9_hd SELECT public.lay_hoat_dong_su_kien(997101, 100);

SELECT is((SELECT count(*)::int FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'THANH_TOAN'), 1, 'co 1 dong thanh toan');
SELECT is((SELECT (e->>'soLuong')::int FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'THANH_TOAN'), 2, 'thanh toan 2 ve');
SELECT is((SELECT e->>'nguoi' FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'THANH_TOAN'), 'b***1@example.com',
  'ten nguoi mua bi che mot phan, khong lo email day du');
SELECT is((SELECT count(*)::int FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'HET_HAN_GIU_CHO'), 1, 'co 1 dong het han giu cho');
SELECT is((SELECT count(*)::int FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'GIU_CHO'), 3, '3 luot giu cho cua su kien (moi luot mot dong)');
SELECT is((SELECT e->>'nguoi' FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'GIU_CHO' AND (e->>'khuVucId')::int = 997111 AND e->>'nguoi' = 'Khach an danh'),
  'Khach an danh', 'luot giu cho khong co tai khoan: khach an danh');
SELECT is((SELECT count(*)::int FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'DOI_GIA'), 1, 'co 1 dong doi gia (lan he thong tu duyet)');
SELECT is((SELECT e->>'nguoi' FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'DOI_GIA'), 'He thong', 'lan doi gia do he thong: nguoi = He thong');
SELECT is((SELECT (e->>'tuDong')::boolean FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'DOI_GIA'), TRUE, 'danh dau tu dong');
SELECT is((SELECT count(*)::int FROM t9_hd, jsonb_array_elements(res) e WHERE e->>'loai' = 'DE_XUAT'), 6, '6 de xuat cua su kien A (khong lan de xuat su kien B)');
SELECT is((SELECT count(*)::int FROM t9_hd, jsonb_array_elements(res) e WHERE (e->>'khuVucId')::int = 997117), 0, 'khong lan hoat dong cua su kien khac');
SELECT is((SELECT jsonb_array_length(public.lay_hoat_dong_su_kien(997101, 3))), 3, 'gioi han so dong');
SELECT throws_ok($$SELECT public.lay_hoat_dong_su_kien(997102, 10)$$, '42501', NULL, 'chu so huu to chuc khac khong xem duoc hoat dong su kien nay');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
