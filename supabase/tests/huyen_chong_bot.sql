-- pgTAP: Anti-Bot Sprint 2 — AI cham rui ro luot giu cho gan vao luong Sprint 2.
-- Migration duoc kiem: 20261202091000_huyen_chong_bot_giu_cho.sql (+ 20261202090000_huyen_mo_hinh_ai.sql)
-- Fixture: ID 998501.., UUID 88885555-...; tat ca bi ROLLBACK.
BEGIN;
SELECT plan(24);

CREATE FUNCTION pg_temp.la(p UUID) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p::text, true), set_config('request.jwt.claim.role', 'authenticated', true),
          set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.la(UUID) TO authenticated;

INSERT INTO auth.users (id, aud, role, email, created_at) VALUES
  ('88885555-8888-4888-8888-000000000001', 'authenticated', 'authenticated', 'cb-org@example.com',   now() - interval '900 days'),
  ('88885555-8888-4888-8888-000000000011', 'authenticated', 'authenticated', 'cb-fan@example.com',   now() - interval '700 days'),
  ('88885555-8888-4888-8888-000000000012', 'authenticated', 'authenticated', 'cb-fan2@example.com',  now() - interval '500 days'),
  ('88885555-8888-4888-8888-000000000013', 'authenticated', 'authenticated', 'cb-fan3@example.com',  now() - interval '300 days'),
  ('88885555-8888-4888-8888-000000000061', 'authenticated', 'authenticated', 'cb-bot1@example.com',  now()),
  ('88885555-8888-4888-8888-000000000062', 'authenticated', 'authenticated', 'cb-bot2@example.com',  now())
ON CONFLICT DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan")
SELECT id, email, CASE WHEN email = 'cb-org@example.com' THEN 'ORGANIZER' ELSE 'USER' END FROM auth.users WHERE email LIKE 'cb-%'
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug") VALUES ('88885555-0000-4888-8888-0000000000a1', 'CB Org', 'cb-org') ON CONFLICT DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('88885555-0000-4888-8888-0000000000a1', '88885555-8888-4888-8888-000000000001', 'CHU_SO_HUU') ON CONFLICT DO NOTHING;
INSERT INTO public."SU_KIEN" ("SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo")
VALUES (998501, 'CB Concert', 'cb-concert', '88885555-0000-4888-8888-0000000000a1', now() + interval '10 days', now() + interval '11 days',
  now() - interval '10 seconds', now() + interval '5 days', 'Ha Noi', 'San CB', 'DANG_MO_BAN', 'BAN_NHAP');
SELECT pg_temp.la('88885555-8888-4888-8888-000000000001');
INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "SoVeToiDaMoiDon", "YeuCauXacMinhOTP") VALUES (998501, 4, FALSE);
INSERT INTO public."SUAT_DIEN" ("SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai")
VALUES (998501, 998501, 'cb-s1', 'CB Show', now() + interval '10 days', now() + interval '10 days 3 hours', now() - interval '10 seconds', now() + interval '5 days', 'DANG_MO_BAN');
INSERT INTO public."KHU_VUC" ("KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe") VALUES
  (998501, 998501, 998501, 'CB_GA', 'CB Standing', 'DUNG_STAND', 500000, '#222222', 100),
  (998502, 998501, 998501, 'CB_C1', 'CB Cat 1',    'DUNG_STAND', 800000, '#333333', 100);
SET LOCAL ROLE authenticated; SELECT public.cong_bo_su_kien(998501); RESET ROLE;

-- Lich su 2 bot: 40 luot giu bo het han trong 24h (15..405 phut truoc, ngoai cua so 10 phut)
INSERT INTO public."GIU_CHO" ("SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "NgayTao", "HetHanLuc")
SELECT 998501, 998501, gen_random_uuid(), b, 'EXPIRED', now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval + interval '5 minutes'
FROM generate_series(15, 405, 10) g,
     unnest(ARRAY['88885555-8888-4888-8888-000000000061'::uuid, '88885555-8888-4888-8888-000000000062'::uuid]) b;

CREATE TEMP TABLE r (step TEXT PRIMARY KEY, res JSONB) ON COMMIT DROP;
GRANT SELECT, INSERT ON r TO authenticated, service_role;

-- [1] Che do mac dinh TAT: giu cho khong bi cham diem (hanh vi y nhu Sprint 2)
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88885555-8888-4888-8888-000000000011');
INSERT INTO r SELECT 'h_tat', public.tao_giu_cho_theo_suat(998501, '11111111-5555-0000-0000-000000000011'::uuid, '[{"zoneCode":"CB_C1","quantity":1}]');
RESET ROLE; SET CONSTRAINTS trg_chong_bot_cham_diem IMMEDIATE;
SELECT is((SELECT count(*)::int FROM public."DIEM_RUI_RO_GIU_CHO" WHERE "SuKienID" = 998501), 0, 'Che do TAT (mac dinh): khong cham diem, khong doi luong Sprint 2');
SET LOCAL ROLE authenticated;
SELECT public.huy_giu_cho((SELECT (res->>'holdId')::uuid FROM r WHERE step='h_tat'), '11111111-5555-0000-0000-000000000011'::uuid);

-- [2-4] cau hinh
SELECT pg_temp.la('88885555-8888-4888-8888-000000000011');
SELECT throws_ok($$ SELECT public.luu_cau_hinh_chong_bot(998501, 'BAO_VE') $$, '42501', 'KHONG_CO_QUYEN', 'Khan gia khong doi duoc che do chong bot');
SELECT pg_temp.la('88885555-8888-4888-8888-000000000001');
SELECT throws_ok($$ SELECT public.luu_cau_hinh_chong_bot(998501, 'MANH') $$, '22023', 'CHE_DO_KHONG_HOP_LE', 'Che do sai -> 22023');
INSERT INTO r SELECT 'cfg', public.luu_cau_hinh_chong_bot(998501, 'GIAM_SAT');
SELECT is((SELECT res->>'cheDo' FROM r WHERE step='cfg'), 'GIAM_SAT', 'BTC bat che do GIAM_SAT');

-- GIAM_SAT: bot1 giu 3 ve GA, fan giu 2 ve GA
SELECT pg_temp.la('88885555-8888-4888-8888-000000000061');
INSERT INTO r SELECT 'h_bot1', public.tao_giu_cho_theo_suat(998501, '66666666-5555-0000-0000-000000000061'::uuid, '[{"zoneCode":"CB_GA","quantity":3}]');
SELECT pg_temp.la('88885555-8888-4888-8888-000000000011');
INSERT INTO r SELECT 'h_fan', public.tao_giu_cho_theo_suat(998501, '11111111-5555-0000-0000-000000000011'::uuid, '[{"zoneCode":"CB_GA","quantity":2}]');
RESET ROLE; SET CONSTRAINTS trg_chong_bot_cham_diem IMMEDIATE;
-- [5-7]
SELECT ok((SELECT "VuotNguong" AND jsonb_array_length("LyDo") > 0 FROM public."DIEM_RUI_RO_GIU_CHO"
           WHERE "GiuChoID" = (SELECT (res->>'holdId')::uuid FROM r WHERE step='h_bot1')),
  'Luot giu cua bot (tai khoan moi, 40 luot bo trong 24h) bi gan co, kem ly do');
SELECT ok((SELECT NOT "VuotNguong" FROM public."DIEM_RUI_RO_GIU_CHO" WHERE "GiuChoID" = (SELECT (res->>'holdId')::uuid FROM r WHERE step='h_fan')),
  'Luot giu cua fan lau nam (du giu o giay thu 10 sau mo ban) khong bi gan co');
SELECT ok(public._khu_co_cau_bat_thuong(998501) AND NOT public._khu_co_cau_bat_thuong(998502),
  'Khu GA: 3/5 ve dang giu bi gan co -> cau bat thuong; khu C1 binh thuong');

-- [8] GIAM_SAT khong doi luong mua: bot1 van thanh toan duoc (chi bao cao)
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88885555-8888-4888-8888-000000000061');
SELECT lives_ok($$ SELECT public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='h_bot1'), '66666666-5555-0000-0000-000000000061'::uuid) $$,
  'GIAM_SAT: chi giam sat, khong them buoc nao cho khach');
RESET ROLE;

-- UC-T4-08: tam dung tu duyet khi khu co cau bat thuong. Bot1 da mua; dung bot2 giu (GIAM_SAT) de khu GA lai bat thuong.
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88885555-8888-4888-8888-000000000062');
INSERT INTO r SELECT 'h_bot2', public.tao_giu_cho_theo_suat(998501, '66666666-5555-0000-0000-000000000062'::uuid, '[{"zoneCode":"CB_GA","quantity":3}]');
SELECT pg_temp.la('88885555-8888-4888-8888-000000000001');
SELECT public.luu_quy_tac_gia(k, g, g * 0.5, g * 1.5, 10000, 0.2, 0.3, 0.6, 1, 1, 1, TRUE) FROM (VALUES (998501, 500000), (998502, 800000)) v(k, g);
SELECT public.dat_che_do_duyet_gia(k, 'TU_DONG', 10) FROM (VALUES (998501), (998502)) v(k);
RESET ROLE; SET CONSTRAINTS trg_chong_bot_cham_diem IMMEDIATE;
INSERT INTO public."DE_XUAT_GIA" ("QuyTacGiaID", "KhuVucID", "TyLeLapDay", "TocDoBanThucTe", "TocDoBanKyVong", "SoGioConLai",
  "GiaHienTai", "GiaTinhToanTho", "GiaDeXuat")
SELECT qt."QuyTacGiaID", qt."KhuVucID", 0.5, 1, 1, 100, kv."GiaVeNiemYet", kv."GiaVeNiemYet" * 1.05, kv."GiaVeNiemYet" * 1.05
FROM public."QUY_TAC_GIA" qt JOIN public."KHU_VUC" kv ON kv."KhuVucID" = qt."KhuVucID" WHERE qt."KhuVucID" IN (998501, 998502);
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true);
-- [9-11]
SELECT throws_ok($$ SELECT public.tu_duyet_he_thong((SELECT "DeXuatID" FROM public."DE_XUAT_GIA" WHERE "KhuVucID" = 998501 AND "TrangThaiDuyet" = 'PENDING')) $$,
  'P0001', 'TAM_DUNG_TU_DUYET_CAU_BAT_THUONG', 'Khu GA cau bat thuong: may chu KHONG tu duyet');
INSERT INTO r SELECT 'td_c1', public.tu_duyet_he_thong((SELECT "DeXuatID" FROM public."DE_XUAT_GIA" WHERE "KhuVucID" = 998502 AND "TrangThaiDuyet" = 'PENDING'));
RESET ROLE;
SELECT ok((SELECT "GiaVeNiemYet" = 500000 FROM public."KHU_VUC" WHERE "KhuVucID" = 998501)
          AND (SELECT "TrangThaiDuyet" = 'PENDING' FROM public."DE_XUAT_GIA" WHERE "KhuVucID" = 998501),
  'Tu duyet TANG gia bi huy tron ven: gia GA khong doi; de xuat tu het han sau 120 phut (BTC khong phai xu ly)');
SELECT is((SELECT res->>'ketQua' FROM r WHERE step='td_c1'), 'DA_DUYET', 'Khu C1 binh thuong: tu duyet van chay nhu Sprint 2');
-- [12] cau bat thuong chi chan TANG gia; de xuat GIAM gia van tu duyet (bot chi lam cau trong cao hon that)
UPDATE public."DE_XUAT_GIA" SET "GiaDeXuat" = 475000, "GiaTinhToanTho" = 475000 WHERE "KhuVucID" = 998501 AND "TrangThaiDuyet" = 'PENDING';
SET LOCAL ROLE service_role;
INSERT INTO r SELECT 'td_ga_giam', public.tu_duyet_he_thong((SELECT "DeXuatID" FROM public."DE_XUAT_GIA" WHERE "KhuVucID" = 998501 AND "TrangThaiDuyet" = 'PENDING'));
RESET ROLE;
SELECT is((SELECT res->>'ketQua' FROM r WHERE step='td_ga_giam'), 'DA_DUYET', 'Cau bat thuong nhung de xuat GIAM gia: van tu duyet');

-- BAO_VE: luot giu rui ro cao phai nhap OTP o buoc thanh toan (su kien dang TAT OTP)
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88885555-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'cfg2', public.luu_cau_hinh_chong_bot(998501, 'BAO_VE', 2);
SELECT pg_temp.la('88885555-8888-4888-8888-000000000062');
-- [12]
SELECT throws_ok($$ SELECT public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='h_bot2'), '66666666-5555-0000-0000-000000000062'::uuid) $$,
  '42501', 'Can xac minh OTP de xac nhan thanh toan (luot giu can xac minh them)',
  'BAO_VE + rui ro cao: bat buoc OTP (cung ma loi 42501 ma client da xu ly: gia han + mo hop thoai OTP)');
-- [13]
RESET ROLE;
SELECT is((SELECT "TrangThai" FROM public."GIU_CHO" WHERE "GiuChoID" = (SELECT (res->>'holdId')::uuid FROM r WHERE step='h_bot2')), 'ACTIVE'::varchar,
  'Bi doi OTP: luot giu van ACTIVE (khach that van con ghe de nhap OTP)');
SET LOCAL ROLE authenticated;
-- [14] co OTP moi (sau khi giu cho) -> thanh toan duoc, moc OTP duoc ghi
SELECT set_config('request.jwt.claims', json_build_object('sub','88885555-8888-4888-8888-000000000062','role','authenticated',
  'amr', json_build_array(json_build_object('method','otp','timestamp', floor(extract(epoch from now()))::bigint)))::text, true);
INSERT INTO r SELECT 'x_bot2', public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='h_bot2'), '66666666-5555-0000-0000-000000000062'::uuid);
RESET ROLE;
SELECT ok((SELECT res->>'status' = 'CONVERTED' FROM r WHERE step='x_bot2')
          AND (SELECT "MocOtpDaDung" IS NOT NULL FROM public."GIU_CHO" WHERE "GiuChoID" = (SELECT (res->>'holdId')::uuid FROM r WHERE step='h_bot2')),
  'Nhap OTP xong -> thanh toan duoc; moc OTP da dung duoc ghi (khong dung lai)');
-- [15] fan trong BAO_VE: khong bi hoi OTP
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88885555-8888-4888-8888-000000000011');
SELECT lives_ok($$ SELECT public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='h_fan'), '11111111-5555-0000-0000-000000000011'::uuid) $$,
  'BAO_VE: fan rui ro thap thanh toan binh thuong, khong them OTP');

-- [16b] su kien thu nghiem (moPhong) + tai khoan @demo.vn: khong bi ep OTP (demo khong ket), van duoc cham diem
RESET ROLE;
INSERT INTO auth.users (id, aud, role, email, created_at) VALUES
  ('88885555-8888-4888-8888-000000000063', 'authenticated', 'authenticated', 'cb-bot3@demo.vn', now()) ON CONFLICT DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "LoaiTaiKhoan") VALUES ('88885555-8888-4888-8888-000000000063', 'USER') ON CONFLICT DO NOTHING;
INSERT INTO public."GIU_CHO" ("SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "NgayTao", "HetHanLuc")
SELECT 998501, 998501, gen_random_uuid(), '88885555-8888-4888-8888-000000000063', 'EXPIRED', now() - (g || ' minutes')::interval, now() - (g || ' minutes')::interval + interval '5 minutes'
FROM generate_series(15, 405, 10) g;
SELECT pg_temp.la('88885555-8888-4888-8888-000000000001');
UPDATE public."CAU_HINH_SU_KIEN" SET "TuyChonMoRong" = jsonb_build_object('moPhong', true) WHERE "SuKienID" = 998501;
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88885555-8888-4888-8888-000000000063');
INSERT INTO r SELECT 'h_demo', public.tao_giu_cho_theo_suat(998501, '63636363-0000-0000-0000-000000000063'::uuid, '[{"zoneCode":"CB_C1","quantity":1}]');
RESET ROLE; SET CONSTRAINTS trg_chong_bot_cham_diem IMMEDIATE; SET LOCAL ROLE authenticated;
INSERT INTO r SELECT 'x_demo', public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='h_demo'), '63636363-0000-0000-0000-000000000063'::uuid);
RESET ROLE;
SELECT ok((SELECT "VuotNguong" FROM public."DIEM_RUI_RO_GIU_CHO" WHERE "GiuChoID" = (SELECT (res->>'holdId')::uuid FROM r WHERE step='h_demo'))
          AND (SELECT res->>'status' FROM r WHERE step='x_demo') = 'CONVERTED',
  'Su kien thu nghiem + tai khoan @demo.vn: bi gan co nhung khong bi ep OTP (demo khong ket)');
SELECT pg_temp.la('88885555-8888-4888-8888-000000000001');
UPDATE public."CAU_HINH_SU_KIEN" SET "TuyChonMoRong" = '{}'::jsonb WHERE "SuKienID" = 998501;
SET LOCAL ROLE authenticated;

-- [16-17] BAO_VE gioi han toc do: toi da 2 luot giu / 10 phut / tai khoan
SELECT pg_temp.la('88885555-8888-4888-8888-000000000013');
INSERT INTO r SELECT 'g1', public.tao_giu_cho_theo_suat(998501, '13131313-0000-0000-0000-000000000013'::uuid, '[{"zoneCode":"CB_C1","quantity":1}]');
SELECT public.huy_giu_cho((SELECT (res->>'holdId')::uuid FROM r WHERE step='g1'), '13131313-0000-0000-0000-000000000013'::uuid);
INSERT INTO r SELECT 'g2', public.tao_giu_cho_theo_suat(998501, '13131313-0000-0000-0000-000000000013'::uuid, '[{"zoneCode":"CB_C1","quantity":1}]');
SELECT public.huy_giu_cho((SELECT (res->>'holdId')::uuid FROM r WHERE step='g2'), '13131313-0000-0000-0000-000000000013'::uuid);
SELECT throws_ok($$ SELECT public.tao_giu_cho_theo_suat(998501, '13131313-0000-0000-0000-000000000013'::uuid, '[{"zoneCode":"CB_C1","quantity":1}]') $$,
  'P0001', 'GIU_CHO_QUA_NHANH', 'Luot giu thu 3 trong 10 phut (giu roi bo lien tuc) bi chan');
RESET ROLE;
SELECT is((SELECT count(*)::int FROM public."GIU_CHO" WHERE "NguoiDungID" = '88885555-8888-4888-8888-000000000013'), 2,
  'Lan giu bi chan khong de lai dong GIU_CHO nao');

-- [18-21] bao cao BTC + cum tai khoan dung chung phien (lach han muc bang nhieu tai khoan)
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88885555-8888-4888-8888-000000000012');
INSERT INTO r SELECT 'cum', public.tao_giu_cho_theo_suat(998501, '13131313-0000-0000-0000-000000000013'::uuid, '[{"zoneCode":"CB_C1","quantity":1}]');
SELECT pg_temp.la('88885555-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'bc', public.bao_cao_chong_bot(998501);
RESET ROLE;
SELECT ok((SELECT (res->>'soLuotBiGanCo')::int >= 2 AND res->>'cheDo' = 'BAO_VE' FROM r WHERE step='bc'),
  'Bao cao: so luot bi gan co (bot1, bot2) va che do hien tai');
SELECT ok((SELECT bool_and(x->>'taiKhoan' LIKE '%***%') FROM r, jsonb_array_elements(res->'luotNghiNgo') x WHERE step='bc'),
  'Bao cao chi hien email da che (c***1@...)');
SELECT ok((SELECT res->'cumTaiKhoanCungPhien'->0->>'soTaiKhoan' = '2' FROM r WHERE step='bc'),
  'Phat hien cum 2 tai khoan dung chung 1 phien trinh duyet (chi bao cao, khong chan)');
SELECT ok((SELECT (res->>'taiKhoanChamNguongTocDo')::int >= 1 AND jsonb_typeof(res->'lyDoPhoBien') = 'object' FROM r WHERE step='bc'),
  'Bao cao: tai khoan cham nguong toc do, ly do pho bien');

-- [22] quyen
SELECT ok(NOT has_function_privilege('anon', 'public.bao_cao_chong_bot(integer)', 'EXECUTE')
          AND NOT has_table_privilege('authenticated', 'public."DIEM_RUI_RO_GIU_CHO"', 'SELECT')
          AND NOT has_function_privilege('authenticated', 'public._cham_diem_giu_cho(uuid)', 'EXECUTE'),
  'Client khong doc bang diem / goi ham cham diem; anon khong goi bao cao');

SELECT * FROM finish();
ROLLBACK;
