-- pgTAP: dang ky BTC khong can duyet; ORGANIZER khong giu cho / mua ve duoc.
-- Migration duoc kiem: 20261205090000_tach_btc_va_user_chan_btc_mua_ve.sql. Fixture 9976xx; ROLLBACK.
BEGIN;
SELECT plan(9);

INSERT INTO auth.users (id, aud, role, email, raw_user_meta_data) VALUES
  ('88883333-8888-4888-8888-000000000001', 'authenticated', 'authenticated', 't9-btc@example.com', '{"loai_tai_khoan":"ORGANIZER"}'),
  ('88883333-8888-4888-8888-000000000002', 'authenticated', 'authenticated', 't9-user@example.com', '{}'),
  ('88883333-8888-4888-8888-000000000003', 'authenticated', 'authenticated', 't9-admin@example.com', '{"loai_tai_khoan":"ADMIN"}'),
  ('88883333-8888-4888-8888-000000000004', 'authenticated', 'authenticated', 't9-thuong@example.com', '{"loai_tai_khoan":"organizer"}');

SELECT is((SELECT "LoaiTaiKhoan" FROM public."HO_SO_NGUOI_DUNG" WHERE "NguoiDungID" = '88883333-8888-4888-8888-000000000001'), 'ORGANIZER',
  'dang ky voi loai_tai_khoan=ORGANIZER: ho so la ORGANIZER ngay, khong can duyet');
SELECT is((SELECT "LoaiTaiKhoan" FROM public."HO_SO_NGUOI_DUNG" WHERE "NguoiDungID" = '88883333-8888-4888-8888-000000000002'), 'USER',
  'dang ky khong metadata: ho so la USER');
SELECT is((SELECT "LoaiTaiKhoan" FROM public."HO_SO_NGUOI_DUNG" WHERE "NguoiDungID" = '88883333-8888-4888-8888-000000000003'), 'USER',
  'metadata ADMIN khong bao gio tao ADMIN (chi ORGANIZER duoc nhan)');
SELECT is((SELECT "LoaiTaiKhoan" FROM public."HO_SO_NGUOI_DUNG" WHERE "NguoiDungID" = '88883333-8888-4888-8888-000000000004'), 'ORGANIZER',
  'metadata chu thuong organizer van duoc nhan la ORGANIZER');

-- Phien nguoi dung van khong tu nang cap/doi loai sau khi tao
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','88883333-8888-4888-8888-000000000002',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88883333-8888-4888-8888-000000000002"}',true);
SELECT throws_ok(
  $$UPDATE public."HO_SO_NGUOI_DUNG" SET "LoaiTaiKhoan" = 'ORGANIZER' WHERE "NguoiDungID" = '88883333-8888-4888-8888-000000000002'$$,
  '42501', NULL, 'USER van khong tu nang cap len ORGANIZER sau khi da dang ky');
RESET ROLE;

-- Giu cho: fixture toi thieu
ALTER TABLE public."SU_KIEN" DISABLE TRIGGER trg_kiem_tra_cong_bo_su_kien;
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug") VALUES ('88883333-0000-4888-8888-0000000000a1', 'T9 Org', 't9-org');
INSERT INTO public."SU_KIEN" ("SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "ThoiGianDongBanVe",
  "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo")
VALUES (997601, 'T9 Event', 't9-event', '88883333-0000-4888-8888-0000000000a1', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 3 hours',
  NOW() - INTERVAL '1 day', NOW() + INTERVAL '2 days', 'Ha Noi', 'San T9', 'DANG_MO_BAN', 'CONG_KHAI');
ALTER TABLE public."SU_KIEN" ENABLE TRIGGER trg_kiem_tra_cong_bo_su_kien;
INSERT INTO public."SUAT_DIEN" ("SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai")
VALUES (997601, 997601, 't9-suat', 'T9 Suat', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '2 days', 'DANG_MO_BAN');
INSERT INTO public."KHU_VUC" ("KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe")
VALUES (997601, 997601, 997601, 'T9_STAND', 'Khu dung', 'DUNG_STAND', 100000, '#123456', 50);

SELECT throws_ok(
  $$INSERT INTO public."GIU_CHO" ("SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "HetHanLuc")
    VALUES (997601, 997601, gen_random_uuid(), '88883333-8888-4888-8888-000000000001', 'ACTIVE', now() + interval '5 minutes')$$,
  'P0001', 'BTC_KHONG_DUOC_MUA_VE', 'tai khoan ORGANIZER khong tao duoc giu cho (chan o tang CSDL)');
SELECT lives_ok(
  $$INSERT INTO public."GIU_CHO" ("SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "HetHanLuc")
    VALUES (997601, 997601, gen_random_uuid(), '88883333-8888-4888-8888-000000000002', 'ACTIVE', now() + interval '5 minutes')$$,
  'tai khoan USER van giu cho binh thuong');

-- Qua RPC that su cua khan gia: BTC bi chan, thong diep ro
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','88883333-8888-4888-8888-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88883333-8888-4888-8888-000000000001"}',true);
SELECT throws_ok(
  $$SELECT public.tao_giu_cho_theo_suat(997601, gen_random_uuid(), '[{"ticketCode":"T9-1","zoneCode":"T9_STAND","quantity":1}]'::jsonb)$$,
  'P0001', 'BTC_KHONG_DUOC_MUA_VE', 'goi tao_giu_cho_theo_suat bang tai khoan BTC bi tu choi');
RESET ROLE;

SELECT ok(NOT has_function_privilege('authenticated', 'public.chan_btc_giu_cho()', 'EXECUTE'), 'ham trigger khong goi truc tiep duoc tu client');
SELECT * FROM finish();
ROLLBACK;
