-- pgTAP: che do duyet gia THU_CONG / TU_DONG trong gioi han X%.
-- Migration duoc kiem: 20261129100000_sprint2_che_do_tu_duyet_gia.sql
--   public.dat_che_do_duyet_gia(int, text, numeric) va public.tu_duyet_de_xuat_gia(bigint)
-- Fixture: ID 9968xx, UUID 88881111-..., slug t7-*; tat ca bi ROLLBACK.
BEGIN;

SELECT plan(30);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('88881111-8888-4888-8888-000000000001', 'authenticated', 'authenticated', 't7-owner@example.com'),
  ('88881111-8888-4888-8888-000000000002', 'authenticated', 'authenticated', 't7-editor@example.com'),
  ('88881111-8888-4888-8888-000000000003', 'authenticated', 'authenticated', 't7-audience@example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('88881111-8888-4888-8888-000000000001', 'T7 Owner', 'ORGANIZER'),
  ('88881111-8888-4888-8888-000000000002', 'T7 Editor', 'ORGANIZER'),
  ('88881111-8888-4888-8888-000000000003', 'T7 Audience', 'USER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug")
VALUES ('88881111-0000-4888-8888-0000000000a1', 'T7 Org', 't7-org') ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro") VALUES
  ('88881111-0000-4888-8888-0000000000a1', '88881111-8888-4888-8888-000000000001', 'CHU_SO_HUU'),
  ('88881111-0000-4888-8888-0000000000a1', '88881111-8888-4888-8888-000000000002', 'BIEN_TAP')
ON CONFLICT DO NOTHING;

INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
) VALUES (
  996801, 'T7 Event', 't7-event', '88881111-0000-4888-8888-0000000000a1',
  NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days',
  'Ha Noi', 'San T7', 'DANG_MO_BAN', 'BAN_NHAP');
INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
) VALUES (
  996801, 996801, 't7-suat', 'T7 Suat', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
  NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'DANG_MO_BAN');

-- Z1: 5% (trong gioi han)  Z2: 25% (vuot)  Z3: giu THU_CONG  Z4: TU_DONG roi tat quy tac  Z5: trong nguong nhung duoi san
INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
)
SELECT 996800 + g, 996801, 996801, 'T7_Z' || g, 'Khu ' || g, 'DUNG_STAND', 200000, '#123456', 100
  FROM generate_series(1, 5) AS g;
INSERT INTO public."QUY_TAC_GIA" ("QuyTacGiaID", "KhuVucID", "GiaGoc", "GiaSan", "GiaTran")
SELECT 996900 + g, 996800 + g, 200000, 150000, 300000 FROM generate_series(1, 5) AS g;
INSERT INTO public."DE_XUAT_GIA" (
  "DeXuatID", "QuyTacGiaID", "KhuVucID", "TyLeLapDay", "TocDoBanThucTe", "TocDoBanKyVong",
  "SoGioConLai", "GiaHienTai", "GiaTinhToanTho", "GiaDeXuat", "TrangThaiDuyet", "LyDoDeXuat", "ThoiGianDeXuat"
) VALUES
  (996851, 996901, 996801, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'AI tang nhe', now()),
  (996852, 996902, 996802, 0.5, 5, 4, 48, 200000, 250000, 250000, 'PENDING', 'AI tang manh', now()),
  (996853, 996903, 996803, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'AI tang nhe', now()),
  (996854, 996904, 996804, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'AI tang nhe', now()),
  (996855, 996905, 996805, 0.5, 5, 4, 48, 150000, 148500, 148500, 'PENDING', 'Gia duoi san', now());

UPDATE public."KHU_VUC" SET "GiaVeNiemYet" = 150000 WHERE "KhuVucID" = 996805;

CREATE TEMP TABLE t7_res (step TEXT PRIMARY KEY, res JSONB NOT NULL) ON COMMIT DROP;
GRANT SELECT, INSERT ON t7_res TO authenticated;

-- 1-3. Danh muc va mac dinh
SELECT has_column('public', 'QUY_TAC_GIA', 'CheDoDuyet', 'QUY_TAC_GIA co cot CheDoDuyet');
SELECT is((SELECT "CheDoDuyet" FROM public."QUY_TAC_GIA" WHERE "KhuVucID" = 996801), 'THU_CONG', 'mac dinh THU_CONG: hanh vi hien tai khong doi');
SELECT ok(NOT has_function_privilege('anon', 'public.tu_duyet_de_xuat_gia(bigint)', 'EXECUTE')
      AND NOT has_function_privilege('anon', 'public.dat_che_do_duyet_gia(integer,text,numeric)', 'EXECUTE'),
  'anon khong goi duoc hai ham moi');

-- 4-5. Rang buoc CHECK o muc bang (nguoi dung co quyen cao cung khong tao duoc trang thai sai)
SELECT throws_ok(
  $$UPDATE public."QUY_TAC_GIA" SET "CheDoDuyet" = 'TU_DONG' WHERE "KhuVucID" = 996801$$,
  '23514', NULL, 'TU_DONG ma khong co nguong bi CHECK chan');
SELECT throws_ok(
  $$UPDATE public."QUY_TAC_GIA" SET "CheDoDuyet" = 'THU_CONG', "NguongTuDuyetPhanTram" = 5 WHERE "KhuVucID" = 996801$$,
  '23514', NULL, 'THU_CONG ma con nguong bi CHECK chan');

-- ---- Chu so huu
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','88881111-8888-4888-8888-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88881111-8888-4888-8888-000000000001"}',true);

-- 6-10. dat_che_do_duyet_gia
INSERT INTO t7_res SELECT 'bat1', public.dat_che_do_duyet_gia(996801, 'TU_DONG', 10);
SELECT is((SELECT res->>'cheDoDuyet' FROM t7_res WHERE step = 'bat1'), 'TU_DONG', 'bat TU_DONG 10% cho khu 1');
SELECT is((SELECT "NguongTuDuyetPhanTram" FROM public."QUY_TAC_GIA" WHERE "KhuVucID" = 996801), 10.00::numeric, 'nguong 10% duoc luu');
SELECT throws_ok($$SELECT public.dat_che_do_duyet_gia(996801, 'TU_DONG', 30)$$, '22023', 'NGUONG_VUOT_BIEN_DO',
  'nguong 30% vuot bien do toi da 20% moi chu ky thi bi tu choi');
SELECT throws_ok($$SELECT public.dat_che_do_duyet_gia(996801, 'TU_DONG', NULL)$$, '22023', 'NGUONG_TU_DUYET_KHONG_HOP_LE', 'TU_DONG thieu nguong bi tu choi');
SELECT throws_ok($$SELECT public.dat_che_do_duyet_gia(996801, 'TU_DONG', 0)$$, '22023', 'NGUONG_TU_DUYET_KHONG_HOP_LE', 'nguong 0 bi tu choi');
SELECT throws_ok($$SELECT public.dat_che_do_duyet_gia(996801, 'AUTO', 10)$$, '22023', 'CHE_DO_KHONG_HOP_LE', 'che do la bi tu choi');
SELECT is(
  (SELECT count(*)::int FROM public."NHAT_KY_DINH_GIA"
    WHERE "KhuVucID" = 996801 AND "LoaiHanhDong" = 'CAP_NHAT_QUY_TAC' AND "ThamSo"->>'thayDoi' = 'CHE_DO_DUYET'
      AND "DuLieuSau"->>'CheDoDuyet' = 'TU_DONG' AND "DuLieuTruoc"->>'CheDoDuyet' = 'THU_CONG'),
  1, 'doi che do duoc ghi vao nhat ky dinh gia bat bien (truoc va sau)');

-- Khu 2, 4, 5 cung TU_DONG (khu 3 giu THU_CONG)
SELECT public.dat_che_do_duyet_gia(996802, 'TU_DONG', 10);
SELECT public.dat_che_do_duyet_gia(996804, 'TU_DONG', 10);
SELECT public.dat_che_do_duyet_gia(996805, 'TU_DONG', 10);

-- Doi che do da huy cac de xuat PENDING cu (xem huy_de_xuat_khi_doi_cau_hinh_*.sql). Dung lai de xuat PENDING
-- nhu chu ky tinh gia vua luu chung sau khi cau hinh da doi, de kiem tra cac nhanh tu duyet ben duoi.
RESET ROLE;
UPDATE public."DE_XUAT_GIA" SET "TrangThaiDuyet" = 'PENDING', "GhiChuDuyet" = NULL
 WHERE "DeXuatID" BETWEEN 996851 AND 996855;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','88881111-8888-4888-8888-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88881111-8888-4888-8888-000000000001"}',true);

-- 12-16. tu_duyet_de_xuat_gia
INSERT INTO t7_res SELECT 'td1', public.tu_duyet_de_xuat_gia(996851);
SELECT is((SELECT res->>'ketQua' FROM t7_res WHERE step = 'td1'), 'DA_DUYET', 'de xuat +5% trong gioi han 10%: duoc tu duyet');
SELECT is((SELECT (res->>'tuDong')::boolean FROM t7_res WHERE step = 'td1'), TRUE, 'ket qua danh dau tuDong');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 996801), 210000::numeric, 'gia khan gia doi sang 210.000');
SELECT is(
  (SELECT count(*)::int FROM public."NHAT_KY_GIA"
    WHERE "KhuVucID" = 996801 AND "DeXuatID" = 996851 AND "LyDoThayDoi" LIKE '[TU_DONG]%'
      AND "NguoiThucHienID" = '88881111-8888-4888-8888-000000000001'),
  1, 'NHAT_KY_GIA ghi lan tu duyet, co nguoi bam va nhan [TU_DONG] (khong an danh)');

INSERT INTO t7_res SELECT 'td2', public.tu_duyet_de_xuat_gia(996852);
SELECT is((SELECT res->>'ma' FROM t7_res WHERE step = 'td2'), 'VUOT_NGUONG_TU_DUYET', 'de xuat +25% vuot gioi han 10%: can BTC duyet');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 996852), 'PENDING', 'de xuat vuot nguong van PENDING cho BTC');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 996802), 200000::numeric, 'gia khu 2 khong doi');

INSERT INTO t7_res SELECT 'td3', public.tu_duyet_de_xuat_gia(996853);
SELECT is((SELECT res->>'ma' FROM t7_res WHERE step = 'td3'), 'KHONG_BAT_TU_DUYET', 'khu o che do THU_CONG: khong tu duyet');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 996853), 'PENDING', 'khu THU_CONG: de xuat van PENDING');

SELECT is((SELECT public.tu_duyet_de_xuat_gia(996851)->>'ma'), 'DE_XUAT_DA_XU_LY', 'goi lai tren de xuat da duyet: bo qua, khong duyet hai lan');

-- PriceGuard van hieu luc: de xuat -1% nhung duoi gia san khong duoc tu duyet
SELECT throws_ok($$SELECT public.tu_duyet_de_xuat_gia(996855)$$, '22023', 'NGOAI_KHUNG_GIA', 'duoi gia san: PriceGuard chan, tu duyet khong vuot duoc');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 996805), 150000::numeric, 'gia khu 5 khong doi sau khi bi chan');

-- Tat quy tac thi khong tu duyet
RESET ROLE;
UPDATE public."QUY_TAC_GIA" SET "TrangThaiKichHoat" = FALSE WHERE "KhuVucID" = 996804;
-- Tat quy tac cung huy de xuat PENDING; dung lai de kiem tra rieng nhanh "khong tu duyet khi quy tac tat".
UPDATE public."DE_XUAT_GIA" SET "TrangThaiDuyet" = 'PENDING', "GhiChuDuyet" = NULL WHERE "DeXuatID" = 996854;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','88881111-8888-4888-8888-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88881111-8888-4888-8888-000000000001"}',true);
SELECT is((SELECT public.tu_duyet_de_xuat_gia(996854)->>'ma'), 'KHONG_BAT_TU_DUYET', 'quy tac dang tat: khong tu duyet');
SELECT throws_ok($$SELECT public.dat_che_do_duyet_gia(996804, 'TU_DONG', 10)$$, '22023', 'QUY_TAC_DANG_TAT', 'khong bat tu duyet khi quy tac dang tat');

-- Ve THU_CONG xoa nguong
SELECT public.dat_che_do_duyet_gia(996802, 'THU_CONG', NULL);
SELECT is((SELECT "NguongTuDuyetPhanTram" FROM public."QUY_TAC_GIA" WHERE "KhuVucID" = 996802), NULL::numeric, 've THU_CONG xoa nguong');

-- ---- Bien tap (BIEN_TAP) khong co quyen duyet gia
SELECT set_config('request.jwt.claim.sub','88881111-8888-4888-8888-000000000002',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88881111-8888-4888-8888-000000000002"}',true);
SELECT throws_ok($$SELECT public.dat_che_do_duyet_gia(996801, 'THU_CONG', NULL)$$, '42501', NULL, 'BIEN_TAP khong doi duoc che do duyet');
SELECT throws_ok($$SELECT public.tu_duyet_de_xuat_gia(996852)$$, '42501', NULL, 'BIEN_TAP khong goi duoc tu duyet');

-- ---- Khan gia dang nhap
SELECT set_config('request.jwt.claim.sub','88881111-8888-4888-8888-000000000003',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88881111-8888-4888-8888-000000000003"}',true);
SELECT throws_ok($$SELECT public.tu_duyet_de_xuat_gia(996852)$$, '42501', NULL, 'khan gia khong goi duoc tu duyet');
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
