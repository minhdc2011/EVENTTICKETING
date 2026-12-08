-- pgTAP: nhip mua ve (lay_nhip_ban, luu_nhip_ban). Migration: 20261208090000_sprint2_nhip_ban_ve.sql
-- Fixture: ID 9979xx, tat ca bi ROLLBACK.
BEGIN;

SELECT plan(14);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('99971111-9999-4999-8999-000000000001', 'authenticated', 'authenticated', 'nb-owner@example.com'),
  ('99971111-9999-4999-8999-000000000002', 'authenticated', 'authenticated', 'nb-editor@example.com'),
  ('99971111-9999-4999-8999-000000000003', 'authenticated', 'authenticated', 'nb-buyer@example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('99971111-9999-4999-8999-000000000001', 'NB Owner', 'ORGANIZER'),
  ('99971111-9999-4999-8999-000000000002', 'NB Editor', 'ORGANIZER'),
  ('99971111-9999-4999-8999-000000000003', 'NB Buyer', 'USER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug") VALUES
  ('99971111-0000-4999-8999-0000000000a1', 'NB Org', 'nb-org'),
  ('99971111-0000-4999-8999-0000000000b1', 'NB Org B', 'nb-org-b')
ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro") VALUES
  ('99971111-0000-4999-8999-0000000000a1', '99971111-9999-4999-8999-000000000001', 'CHU_SO_HUU'),
  ('99971111-0000-4999-8999-0000000000a1', '99971111-9999-4999-8999-000000000002', 'BIEN_TAP')
ON CONFLICT DO NOTHING;

-- 997901: su kien dang ban (can hoi nhip). 997902: da dong ban, cung to chuc (nguon hoc).
-- 997903: da dong ban, cung to chuc nhung bat moPhong (bo qua). 997904: to chuc khac (bo qua).
INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
)
SELECT v.id, 'NB ' || v.id, 'nb-' || v.id, v.org,
       v.mo + INTERVAL '11 days', v.mo + INTERVAL '11 days 3 hours', v.mo, v.mo + INTERVAL '10 days',
       'Ha Noi', 'San NB', 'DANG_MO_BAN', 'BAN_NHAP'
FROM (VALUES
  (997901, '99971111-0000-4999-8999-0000000000a1'::uuid, now() - INTERVAL '1 day'),
  (997902, '99971111-0000-4999-8999-0000000000a1'::uuid, now() - INTERVAL '30 days'),
  (997903, '99971111-0000-4999-8999-0000000000a1'::uuid, now() - INTERVAL '30 days'),
  (997904, '99971111-0000-4999-8999-0000000000b1'::uuid, now() - INTERVAL '30 days')
) AS v(id, org, mo);
INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
)
SELECT "SuKienID", "SuKienID", 'nb-s' || "SuKienID", 'NB Show', "ThoiGianBatDau", "ThoiGianKetThuc",
       "ThoiGianMoBanVe", "ThoiGianDongBanVe", 'DANG_MO_BAN'
FROM public."SU_KIEN" WHERE "SuKienID" BETWEEN 997901 AND 997904;
INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
)
SELECT "SuKienID", "SuKienID", "SuKienID", 'NB_' || "SuKienID", 'NB Stand', 'DUNG_STAND', 100000, '#111111', 500
FROM public."SU_KIEN" WHERE "SuKienID" BETWEEN 997901 AND 997904;
INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "TuyChonMoRong") VALUES (997903, '{"moPhong": true}')
ON CONFLICT ("SuKienID") DO UPDATE SET "TuyChonMoRong" = EXCLUDED."TuyChonMoRong";

-- 997902 (mo ban 30 ngay truoc, ban 10 ngay): 6 ve o phan thu 1, 4 ve o phan thu 10, 9 ve RELEASED (khong tinh).
-- 997903, 997904: moi su kien 50 ve (khong duoc tinh). 997901: chua dong ban, 7 ve (khong duoc tinh).
INSERT INTO public."GIU_CHO" ("GiuChoID", "SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "HetHanLuc", "NgayTao", "NgayCapNhat")
SELECT v.id::uuid, v.sk, v.sk, gen_random_uuid(), '99971111-9999-4999-8999-000000000003', v.tt, now() + INTERVAL '5 minutes', v.luc, v.luc
FROM (VALUES
  ('99970000-0000-4000-8000-000000000001', 997902, 'CONVERTED', now() - INTERVAL '30 days' + INTERVAL '2 hours'),
  ('99970000-0000-4000-8000-000000000002', 997902, 'CONVERTED', now() - INTERVAL '20 days' - INTERVAL '1 hour'),
  ('99970000-0000-4000-8000-000000000003', 997902, 'RELEASED',  now() - INTERVAL '25 days'),
  ('99970000-0000-4000-8000-000000000004', 997903, 'CONVERTED', now() - INTERVAL '25 days'),
  ('99970000-0000-4000-8000-000000000005', 997904, 'CONVERTED', now() - INTERVAL '25 days'),
  ('99970000-0000-4000-8000-000000000006', 997901, 'CONVERTED', now() - INTERVAL '1 hour')
) AS v(id, sk, tt, luc);
INSERT INTO public."CHI_TIET_GIU_CHO" ("GiuChoID", "KhuVucID", "GheID", "MaVe", "SoLuong", "DonGiaChot") VALUES
  ('99970000-0000-4000-8000-000000000001', 997902, NULL, 'NB-1', 6, 100000),
  ('99970000-0000-4000-8000-000000000002', 997902, NULL, 'NB-2', 4, 100000),
  ('99970000-0000-4000-8000-000000000003', 997902, NULL, 'NB-3', 9, 100000),
  ('99970000-0000-4000-8000-000000000004', 997903, NULL, 'NB-4', 20, 100000),
  ('99970000-0000-4000-8000-000000000005', 997904, NULL, 'NB-5', 20, 100000),
  ('99970000-0000-4000-8000-000000000006', 997901, NULL, 'NB-6', 7, 100000);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','99971111-9999-4999-8999-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99971111-9999-4999-8999-000000000001"}',true);

SELECT is(public.lay_nhip_ban(997901)->>'nhip', 'HAI_DAU', 'chua chon thi mac dinh HAI_DAU');
SELECT is((public.lay_nhip_ban(997901)->>'soVeHoc')::int, 10, 'chi hoc tu suat da dong ban, cung to chuc, khong mo phong, don CONVERTED');
SELECT is(public.lay_nhip_ban(997901)->'phanBoHoc', '[6,0,0,0,0,0,0,0,0,4]'::jsonb, 'phan bo dung 10 phan cua khoang mo ban');

SELECT is(public.luu_nhip_ban(997901, 'DON_CUOI')->>'nhip', 'DON_CUOI', 'chu so huu luu duoc nhip');
SELECT is(public.lay_nhip_ban(997901)->>'nhip', 'DON_CUOI', 'doc lai dung nhip da luu');
SELECT throws_ok($$ SELECT public.luu_nhip_ban(997901, 'BAY_BA') $$, '22023', NULL, 'ma nhip sai bi tu choi');
SELECT throws_ok($$ SELECT public.luu_nhip_ban(997901, NULL) $$, '22023', NULL, 'nhip NULL bi tu choi');
SELECT throws_ok($$ SELECT public.lay_nhip_ban(997904) $$, '42501', NULL, 'khong xem duoc nhip cua to chuc khac');

SELECT set_config('request.jwt.claim.sub','99971111-9999-4999-8999-000000000002',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99971111-9999-4999-8999-000000000002"}',true);
SELECT throws_ok($$ SELECT public.luu_nhip_ban(997901, 'DEU') $$, '42501', NULL, 'bien tap vien khong doi duoc nhip');
SELECT throws_ok($$ SELECT public.lay_nhip_ban(997901) $$, '42501', NULL, 'bien tap vien khong xem duoc nhip');

RESET ROLE;
SELECT is((SELECT "TuyChonMoRong"->>'nhipBan' FROM public."CAU_HINH_SU_KIEN" WHERE "SuKienID" = 997901), 'DON_CUOI',
  'nhip luu trong TuyChonMoRong');
SELECT is((SELECT "TuyChonMoRong"->>'moPhong' FROM public."CAU_HINH_SU_KIEN" WHERE "SuKienID" = 997903), 'true',
  'co moPhong khong bi dung toi');
SELECT ok(NOT has_function_privilege('anon', 'public.lay_nhip_ban(int)', 'EXECUTE'), 'anon khong goi duoc lay_nhip_ban');
SELECT ok(NOT has_function_privilege('anon', 'public.luu_nhip_ban(int, text)', 'EXECUTE'), 'anon khong goi duoc luu_nhip_ban');

SELECT * FROM finish();
ROLLBACK;
