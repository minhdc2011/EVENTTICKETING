-- pgTAP: lay_bien_dong_gia_cong_khai(p_suat_dien_id) - chi bao tang/giam gia cho khan gia.
-- Migration duoc kiem: 20261129090000_sprint2_bien_dong_gia_cong_khai.sql
-- Fixture: ID 996xxx, UUID 66661111-..., tat ca bi ROLLBACK.
BEGIN;

SELECT plan(12);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('66661111-6666-4666-8666-000000000001', 'authenticated', 'authenticated', 't6-org@example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan")
VALUES ('66661111-6666-4666-8666-000000000001', 'T6 Org Owner', 'ORGANIZER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug")
VALUES ('66661111-0000-4666-8666-0000000000a1', 'T6 Test Org', 't6-test-org') ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('66661111-0000-4666-8666-0000000000a1', '66661111-6666-4666-8666-000000000001', 'CHU_SO_HUU') ON CONFLICT DO NOTHING;

-- 996201: se duoc cong bo. 996202: giu BAN_NHAP (khong duoc lo bien dong).
INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
) VALUES
  (996201, 'T6 Pub', 't6-pub', '66661111-0000-4666-8666-0000000000a1',
   NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '5 days',
   'Ha Noi', 'San T6', 'DANG_MO_BAN', 'BAN_NHAP'),
  (996202, 'T6 Draft', 't6-draft', '66661111-0000-4666-8666-0000000000a1',
   NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '5 days',
   'Ha Noi', 'San T6', 'DANG_MO_BAN', 'BAN_NHAP');

INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
) VALUES
  (996201, 996201, 't6-s1', 'T6 Show 1', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '5 days', 'DANG_MO_BAN'),
  (996202, 996202, 't6-s2', 'T6 Show 2', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '5 days', 'DANG_MO_BAN');

INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
) VALUES
  (996201, 996201, 996201, 'T6_A', 'T6 A', 'DUNG_STAND', 1800000, '#111111', 50),
  (996202, 996201, 996201, 'T6_B', 'T6 B', 'DUNG_STAND', 800000,  '#222222', 50),
  (996203, 996201, 996201, 'T6_C', 'T6 C', 'DUNG_STAND', 500000,  '#333333', 50),
  (996204, 996202, 996202, 'T6_D', 'T6 D', 'DUNG_STAND', 900000,  '#444444', 50);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','66661111-6666-4666-8666-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"66661111-6666-4666-8666-000000000001"}',true);
SELECT public.cong_bo_su_kien(996201);
RESET ROLE;

-- Khu A: khoi tao, roi tang 1.5 tr -> 1.8 tr (2 lan: lan moi nhat phai thang). Khu B: chi khoi tao. Khu C: giam.
-- Khu D thuoc su kien chua cong bo. Cac dong co nguoi duyet va ly do noi bo de kiem tra khong bi lo.
INSERT INTO public."NHAT_KY_GIA" (
  "NhatKyGiaID", "KhuVucID", "LoaiBienDong", "GiaCu", "GiaMoi", "TyLeThayDoiPhanTram", "LyDoThayDoi",
  "NguoiThucHienID", "ThoiGianApDung"
) VALUES
  (996001, 996201, 'KHOI_TAO',          1500000, 1500000, 0.00,  'Khoi tao A', NULL, NOW() - INTERVAL '3 days'),
  (996002, 996201, 'DUYET_DE_XUAT_AI',  1500000, 1650000, 10.00, 'LY DO NOI BO A1', '66661111-6666-4666-8666-000000000001', NOW() - INTERVAL '2 days'),
  (996003, 996201, 'DUYET_DE_XUAT_AI',  1650000, 1800000, 9.09,  'LY DO NOI BO A2', '66661111-6666-4666-8666-000000000001', NOW() - INTERVAL '1 hour'),
  (996004, 996202, 'KHOI_TAO',          800000,  800000,  0.00,  'Khoi tao B', NULL, NOW() - INTERVAL '3 days'),
  (996005, 996203, 'DIEU_CHINH_THU_CONG', 600000, 500000, -16.67, 'LY DO NOI BO C', '66661111-6666-4666-8666-000000000001', NOW() - INTERVAL '30 minutes'),
  (996006, 996204, 'DUYET_DE_XUAT_AI',  800000,  900000,  12.50, 'LY DO NOI BO D', '66661111-6666-4666-8666-000000000001', NOW() - INTERVAL '2 hours');

-- 1-3. Danh muc
SELECT has_function('public', 'lay_bien_dong_gia_cong_khai', ARRAY['integer'], 'ham ton tai');
SELECT ok(has_function_privilege('anon', 'public.lay_bien_dong_gia_cong_khai(integer)', 'EXECUTE'), 'anon duoc goi ham');
SELECT is(
  (SELECT proargnames FROM pg_proc WHERE oid = 'public.lay_bien_dong_gia_cong_khai(integer)'::regprocedure),
  ARRAY['p_suat_dien_id', 'khu_vuc_id', 'gia_cu', 'gia_moi', 'ty_le_phan_tram', 'thoi_gian_ap_dung']::text[],
  'ham chi tra khu vuc, gia cu, gia moi, ty le, thoi diem (khong ly do, nguoi duyet, de xuat)'
);

-- 4-10. Khan gia an danh
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.role','anon',true), set_config('request.jwt.claims','{"role":"anon"}',true);

SELECT is((SELECT count(*)::int FROM public.lay_bien_dong_gia_cong_khai(996201)), 2,
  'su kien cong khai: chi khu A (da doi) va khu C (giam); khu B chi co khoi tao thi khong co dong');
SELECT is((SELECT gia_cu FROM public.lay_bien_dong_gia_cong_khai(996201) WHERE khu_vuc_id = 996201), 1650000::numeric,
  'khu A: lay lan doi gia GAN NHAT (gia cu 1.650.000)');
SELECT is((SELECT gia_moi FROM public.lay_bien_dong_gia_cong_khai(996201) WHERE khu_vuc_id = 996201), 1800000::numeric,
  'khu A: gia moi 1.800.000');
SELECT is((SELECT ty_le_phan_tram FROM public.lay_bien_dong_gia_cong_khai(996201) WHERE khu_vuc_id = 996203), -16.67::numeric,
  'khu C: giam -16,67%');
SELECT is((SELECT count(*)::int FROM public.lay_bien_dong_gia_cong_khai(996201) WHERE khu_vuc_id = 996202), 0,
  'khu B chi co lan KHOI_TAO nen khong bao bien dong');
SELECT is((SELECT count(*)::int FROM public.lay_bien_dong_gia_cong_khai(996202)), 0,
  'su kien chua cong bo (BAN_NHAP): khong lo bien dong');
SELECT is((SELECT count(*)::int FROM public.lay_bien_dong_gia_cong_khai(-1)), 0,
  'suat khong ton tai: tra rong, khong loi');

-- 11-12. Bang goc van khoa voi khan gia
SELECT throws_ok($$SELECT count(*) FROM public."NHAT_KY_GIA"$$, '42501', NULL, 'anon van khong doc truc tiep NHAT_KY_GIA');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','00000000-0000-4000-8000-0000000000ff',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-0000000000ff"}',true);
SELECT is((SELECT count(*)::int FROM public."NHAT_KY_GIA" WHERE "KhuVucID" IN (996201, 996203)), 0,
  'nguoi dang nhap khong phai thanh vien van khong doc duoc NHAT_KY_GIA');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
