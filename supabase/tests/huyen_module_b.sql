-- pgTAP: Module B — chi_so_doanh_thu (hop dong 2), loc cau gia bang AI, uoc luong do co gian.
-- Migration duoc kiem: 20261202093000_huyen_module_b_revenue_guard.sql
BEGIN;
SELECT plan(12);

CREATE FUNCTION pg_temp.la(p UUID) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p::text, true), set_config('request.jwt.claim.role', 'authenticated', true),
          set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.la(UUID) TO authenticated;

INSERT INTO auth.users (id, aud, role, email, created_at) VALUES
  ('88883333-8888-4888-8888-000000000001', 'authenticated', 'authenticated', 'hb-org@example.com', now() - interval '900 days'),
  ('88883333-8888-4888-8888-000000000011', 'authenticated', 'authenticated', 'hb-fan@example.com', now() - interval '700 days'),
  ('88883333-8888-4888-8888-000000000066', 'authenticated', 'authenticated', 'hb-bot@example.com', now())
ON CONFLICT DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('88883333-8888-4888-8888-000000000001', 'HB Org', 'ORGANIZER'), ('88883333-8888-4888-8888-000000000011', 'HB Fan', 'USER'),
  ('88883333-8888-4888-8888-000000000066', 'HB Bot', 'USER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug") VALUES ('88883333-0000-4888-8888-0000000000a1', 'HB Org', 'hb-org') ON CONFLICT DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('88883333-0000-4888-8888-0000000000a1', '88883333-8888-4888-8888-000000000001', 'CHU_SO_HUU') ON CONFLICT DO NOTHING;
INSERT INTO public."SU_KIEN" ("SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo")
VALUES (998401, 'HB Concert', 'hb-concert', '88883333-0000-4888-8888-0000000000a1', now() + interval '10 days', now() + interval '11 days',
  now() - interval '10 seconds', now() + interval '5 days', 'Ha Noi', 'San HB', 'DANG_MO_BAN', 'BAN_NHAP');
SELECT pg_temp.la('88883333-8888-4888-8888-000000000001');
INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "SoVeToiDaMoiDon", "YeuCauXacMinhOTP") VALUES (998401, 4, FALSE);
INSERT INTO public."SUAT_DIEN" ("SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai")
VALUES (998401, 998401, 'hb-s1', 'HB Show', now() + interval '10 days', now() + interval '10 days 3 hours', now() - interval '10 seconds', now() + interval '5 days', 'DANG_MO_BAN');
INSERT INTO public."KHU_VUC" ("KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe")
VALUES (998401, 998401, 998401, 'HB_GA', 'HB Standing', 'DUNG_STAND', 500000, '#222222', 100);
SET LOCAL ROLE authenticated; SELECT public.cong_bo_su_kien(998401);
SELECT public.luu_cau_hinh_chong_bot(998401, 'GIAM_SAT'); RESET ROLE;

-- Lich su bot: 40 luot giu bo het han trong 24h (giu cho de chiem ton kho roi bo)
INSERT INTO public."GIU_CHO" ("SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "NgayTao", "HetHanLuc")
SELECT 998401, 998401, '66666666-0000-0000-0000-000000000066', '88883333-8888-4888-8888-000000000066', 'EXPIRED',
       now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval + interval '5 minutes'
FROM generate_series(10, 400, 10) g;

CREATE TEMP TABLE r (step TEXT PRIMARY KEY, res JSONB) ON COMMIT DROP;
GRANT SELECT, INSERT ON r TO authenticated, service_role;

SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88883333-8888-4888-8888-000000000066');
INSERT INTO r SELECT 'hb', public.tao_giu_cho_theo_suat(998401, '66666666-0000-0000-0000-000000000066'::uuid, '[{"zoneCode":"HB_GA","quantity":3}]');
SELECT pg_temp.la('88883333-8888-4888-8888-000000000011');
INSERT INTO r SELECT 'hf', public.tao_giu_cho_theo_suat(998401, '11111111-0000-0000-0000-000000000011'::uuid, '[{"zoneCode":"HB_GA","quantity":2}]');
INSERT INTO r SELECT 'hf2', public.tao_giu_cho_theo_suat(998401, '11111111-0000-0000-0000-000000000011'::uuid, '[{"zoneCode":"HB_GA","quantity":1}]');
INSERT INTO r SELECT 'xf2', public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='hf2'), '11111111-0000-0000-0000-000000000011'::uuid);
RESET ROLE;
SET CONSTRAINTS trg_chong_bot_cham_diem IMMEDIATE;   -- trong test khong COMMIT: cham diem ngay

-- [1-2] su kien o che do TAT -> KHONG_LOC, so sach = so tho
UPDATE public."CAU_HINH_CHONG_BOT" SET "CheDo" = 'TAT' WHERE "SuKienID" = 998401;
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88883333-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'tat', to_jsonb(c) FROM public.chi_so_doanh_thu(998401) c;
RESET ROLE;
SELECT ok((SELECT res->>'trang_thai' = 'KHONG_LOC' AND (res->>'so_giu_sach')::numeric = (res->>'so_giu_tho')::numeric
                  AND (res->>'so_giu_tho')::int = 5 AND res->>'phien_ban' = 'v1' FROM r WHERE step='tat'),
  'Che do TAT: KHONG_LOC, so_giu_sach = so tho = 5 (hanh vi bang Sprint 2)');
SELECT is((SELECT (res->>'so_giu_tho')::int FROM r WHERE step='tat'),
          (SELECT n_hold FROM public.lay_so_lieu_dinh_gia(998401) WHERE khu_vuc_id = 998401),
  'So giu tho khop 1-1 voi n_hold cua lay_so_lieu_dinh_gia (teammate thay the khong lech)');
UPDATE public."CAU_HINH_CHONG_BOT" SET "CheDo" = 'GIAM_SAT' WHERE "SuKienID" = 998401;

-- [3-4] diem AI tung luot giu
SELECT ok((public.cham_diem_ai('CAU_GIA', public._dac_trung_giu_cho((SELECT (res->>'holdId')::uuid FROM r WHERE step='hb')))->>'vuotNguong')::boolean,
  'Luot giu cua bot (tai khoan moi tao, 40 luot bo trong 24h) vuot nguong');
SELECT ok(NOT (public.cham_diem_ai('CAU_GIA', public._dac_trung_giu_cho((SELECT (res->>'holdId')::uuid FROM r WHERE step='hf')))->>'vuotNguong')::boolean,
  'Luot giu cua fan lau nam (du giu ngay giay thu 10 sau mo ban) khong bi gan co');

SET LOCAL ROLE authenticated; SELECT pg_temp.la('88883333-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'bat', to_jsonb(c) FROM public.chi_so_doanh_thu(998401) c;
RESET ROLE;
-- [5-8]
SELECT ok((SELECT res->>'trang_thai' = 'DA_LOC' AND (res->>'so_giu_sach')::numeric = 2 AND (res->>'so_giu_tho')::int = 5 FROM r WHERE step='bat'),
  'Bat AI: 3 ve bot giu bi loai, chi con 2 ve cua fan (so_giu_sach = 2)');
SELECT ok((SELECT (res->>'co_bat_thuong')::boolean FROM r WHERE step='bat'), 'Sach < 70% tho -> co_bat_thuong = true');
SELECT ok((SELECT (res->>'so_giu_sach')::numeric <= (res->>'so_giu_tho')::numeric AND (res->>'so_ban_6h_sach')::numeric <= (res->>'so_ban_6h_tho')::numeric
                  AND (res->>'so_giu_sach')::numeric >= 0 AND (res->>'ve_du_kien_con_lai')::int >= 0 FROM r WHERE step='bat'),
  'Bat bien hop dong: sach <= tho, khong am');
SELECT ok((SELECT (res->>'doanh_thu_da_chot')::numeric = 500000 AND (res->>'ve_con_trong')::int = 99 AND (res->>'so_ban_6h_tho')::int = 1 FROM r WHERE step='bat'),
  'Doanh thu da chot = 1 ve x 500k; con trong 99; ban 6h = 1');

-- [9] chua doi gia lan nao -> eps = tien nghiem -1,2
SELECT pg_temp.la('88883333-8888-4888-8888-000000000001');
SELECT ok((SELECT (x->>'doCoGian')::numeric = -1.2 AND (x->>'soQuanSat')::int = 0 FROM (SELECT public.uoc_luong_do_co_gian(998401) x) t),
  'Chua co quan sat doi gia -> eps = tien nghiem -1,2');

-- [10] 1 lan tang 10% (30h truoc): 24h truoc ban 8, 24h sau ban 4 -> e = ln(0,5)/ln(1,1) = -7,3 -> kep -5
--      eps = (-5 + 3 x -1,2) / 4 = -2,15
INSERT INTO public."NHAT_KY_GIA" ("KhuVucID", "LoaiBienDong", "GiaCu", "GiaMoi", "TyLeThayDoiPhanTram", "LyDoThayDoi", "ThoiGianApDung")
VALUES (998401, 'DIEU_CHINH_THU_CONG', 500000, 550000, 10, 'test', now() - interval '30 hours');
WITH g AS (
  INSERT INTO public."GIU_CHO" ("SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "NgayTao", "NgayCapNhat")
  VALUES (998401, 998401, gen_random_uuid(), '88883333-8888-4888-8888-000000000011', 'CONVERTED', now() - interval '40 hours', now() - interval '40 hours'),
         (998401, 998401, gen_random_uuid(), '88883333-8888-4888-8888-000000000011', 'CONVERTED', now() - interval '35 hours', now() - interval '35 hours'),
         (998401, 998401, gen_random_uuid(), '88883333-8888-4888-8888-000000000011', 'CONVERTED', now() - interval '20 hours', now() - interval '20 hours')
  RETURNING "GiuChoID", "NgayTao")
INSERT INTO public."CHI_TIET_GIU_CHO" ("GiuChoID", "KhuVucID", "MaVe", "SoLuong")
SELECT "GiuChoID", 998401, 'HB-T-' || row_number() OVER (), 4 FROM g;
SELECT ok((SELECT (x->>'doCoGian')::numeric = -2.15 AND (x->>'soQuanSat')::int = 1 AND (x->>'trongSoDuLieu')::numeric = 0.25
           FROM (SELECT public.uoc_luong_do_co_gian(998401) x) t),
  '1 quan sat: eps rut ve tien nghiem = (-5 + 3 x -1,2)/4 = -2,15 (du lieu chi chiem 25%)');

-- [11] USER khong xem duoc so lieu doanh thu
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88883333-8888-4888-8888-000000000011');
SELECT throws_ok($$ SELECT * FROM public.chi_so_doanh_thu(998401) $$, '42501', 'KHONG_CO_QUYEN', 'USER khong goi duoc chi_so_doanh_thu');
RESET ROLE;
-- [12] cron cua teammate (service_role) goi duoc
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true), set_config('request.jwt.claim.sub', '', true);
SELECT lives_ok($$ SELECT * FROM public.chi_so_doanh_thu(998401) $$, 'service_role (scripts/run-pricing-cycle.mjs) goi duoc hop dong (2)');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
