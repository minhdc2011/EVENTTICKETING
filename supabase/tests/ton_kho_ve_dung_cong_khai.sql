-- pgTAP: lay_ton_kho_khu_dung dem dung ve khu dung (giu cho con han + da thanh toan) cho khan gia.
-- Migration duoc kiem: 20261201090000_ton_kho_ve_dung_cong_khai.sql. Fixture ID 9970xx, tat ca bi ROLLBACK.
BEGIN;

SELECT plan(7);

INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug")
VALUES ('99971111-0000-4999-8999-0000000000a1', 'T9 Org', 't9-org') ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
) VALUES
  (997001, 'T9 Event', 't9-event', '99971111-0000-4999-8999-0000000000a1', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'Ha Noi', 'San T9', 'DANG_MO_BAN', 'BAN_NHAP');
INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
) VALUES
  (997001, 997001, 't9-s1', 'T9 Show', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'DANG_MO_BAN');
INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
) VALUES
  (997011, 997001, 997001, 'T9_STAND', 'T9 Stand', 'DUNG_STAND', 100000, '#111111', 10),
  (997012, 997001, 997001, 'T9_SEAT',  'T9 Seat',  'GHE_NGOI',   100000, '#222222', 10);

-- Cong khai ma khong qua kiem tra xuat ban (chi can cho kiem thu ham doc).
SET LOCAL session_replication_role = replica;
UPDATE public."SU_KIEN" SET "TrangThaiCongBo" = 'CONG_KHAI' WHERE "SuKienID" = 997001;
SET LOCAL session_replication_role = origin;

SELECT is((SELECT count(*)::INT FROM public.lay_ton_kho_khu_dung(997001)), 1, 'chi tra khu DUNG, khong tra khu ngoi');
SELECT is((SELECT da_dat FROM public.lay_ton_kho_khu_dung(997001) WHERE khu_vuc_id = 997011), 0, 'chua ai dat: 0');

-- 2 ve giu cho con han, 3 ve da thanh toan, 4 ve giu cho het han, 1 ve da huy.
INSERT INTO public."GIU_CHO" ("GiuChoID", "SuKienID", "SuatDienID", "PhienNguoiDung", "TrangThai", "HetHanLuc") VALUES
  ('99970000-0000-4000-8000-000000000001', 997001, 997001, gen_random_uuid(), 'ACTIVE',    now() + INTERVAL '5 minutes'),
  ('99970000-0000-4000-8000-000000000002', 997001, 997001, gen_random_uuid(), 'CONVERTED', now() - INTERVAL '1 hour'),
  ('99970000-0000-4000-8000-000000000003', 997001, 997001, gen_random_uuid(), 'ACTIVE',    now() - INTERVAL '1 minute'),
  ('99970000-0000-4000-8000-000000000004', 997001, 997001, gen_random_uuid(), 'RELEASED',  now() + INTERVAL '5 minutes');
INSERT INTO public."CHI_TIET_GIU_CHO" ("GiuChoID", "KhuVucID", "GheID", "MaVe", "SoLuong", "DonGiaChot") VALUES
  ('99970000-0000-4000-8000-000000000001', 997011, NULL, 'T9-VE-1', 2, 100000),
  ('99970000-0000-4000-8000-000000000002', 997011, NULL, 'T9-VE-2', 3, 100000),
  ('99970000-0000-4000-8000-000000000003', 997011, NULL, 'T9-VE-3', 4, 100000),
  ('99970000-0000-4000-8000-000000000004', 997011, NULL, 'T9-VE-4', 1, 100000);

SELECT is((SELECT da_dat FROM public.lay_ton_kho_khu_dung(997001) WHERE khu_vuc_id = 997011), 5,
  'tinh giu cho con han (2) + da thanh toan (3); bo qua het han va da huy');

SET LOCAL ROLE anon;
SELECT is((SELECT da_dat FROM public.lay_ton_kho_khu_dung(997001) WHERE khu_vuc_id = 997011), 5, 'khan gia (anon) goi duoc');
RESET ROLE;

SELECT is(pg_get_function_result('public.lay_ton_kho_khu_dung(integer)'::regprocedure),
  'TABLE(khu_vuc_id integer, da_dat integer)', 'chi tra khu_vuc_id va da_dat (khong lo ai giu hay mua)');

SELECT is((SELECT count(*)::INT FROM public.lay_ton_kho_khu_dung(-1)), 0, 'suat dien khong ton tai: rong');

SET LOCAL session_replication_role = replica;
UPDATE public."SU_KIEN" SET "TrangThaiCongBo" = 'BAN_NHAP' WHERE "SuKienID" = 997001;
SET LOCAL session_replication_role = origin;
SELECT is((SELECT count(*)::INT FROM public.lay_ton_kho_khu_dung(997001)), 0, 'su kien chua cong khai: khong tra gi');

SELECT * FROM finish();
ROLLBACK;
