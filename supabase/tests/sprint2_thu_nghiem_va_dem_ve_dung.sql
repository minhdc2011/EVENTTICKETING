-- pgTAP: dem ve khu dung trong lay_so_lieu_dinh_gia, che do thu nghiem va dat lai su kien.
-- Migration duoc kiem: 20261130090000_sprint2_dem_ve_dung_trong_so_lieu_gia.sql,
--                      20261130100000_sprint2_che_do_thu_nghiem_va_dat_lai.sql
-- Fixture: ID 9969xx, UUID 99991111-..., tat ca bi ROLLBACK.
BEGIN;

SELECT plan(31);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('99991111-9999-4999-8999-000000000001', 'authenticated', 'authenticated', 't8-owner@example.com'),
  ('99991111-9999-4999-8999-000000000002', 'authenticated', 'authenticated', 't8-editor@example.com'),
  ('99991111-9999-4999-8999-000000000003', 'authenticated', 'authenticated', 't8-buyer@example.com'),
  ('99991111-9999-4999-8999-000000000004', 'authenticated', 'authenticated', 't8-other-owner@example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('99991111-9999-4999-8999-000000000001', 'T8 Owner', 'ORGANIZER'),
  ('99991111-9999-4999-8999-000000000002', 'T8 Editor', 'ORGANIZER'),
  ('99991111-9999-4999-8999-000000000003', 'T8 Buyer', 'USER'),
  ('99991111-9999-4999-8999-000000000004', 'T8 Other', 'ORGANIZER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug") VALUES
  ('99991111-0000-4999-8999-0000000000a1', 'T8 Org', 't8-org'),
  ('99991111-0000-4999-8999-0000000000b1', 'T8 Org B', 't8-org-b')
ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro") VALUES
  ('99991111-0000-4999-8999-0000000000a1', '99991111-9999-4999-8999-000000000001', 'CHU_SO_HUU'),
  ('99991111-0000-4999-8999-0000000000a1', '99991111-9999-4999-8999-000000000002', 'BIEN_TAP'),
  ('99991111-0000-4999-8999-0000000000b1', '99991111-9999-4999-8999-000000000004', 'CHU_SO_HUU')
ON CONFLICT DO NOTHING;

-- 996901: su kien cua to chuc A (khong co dong CAU_HINH_SU_KIEN luc dau). 996902: to chuc B.
INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
) VALUES
  (996901, 'T8 Event A', 't8-event-a', '99991111-0000-4999-8999-0000000000a1',
   NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days',
   'Ha Noi', 'San T8', 'DANG_MO_BAN', 'BAN_NHAP'),
  (996902, 'T8 Event B', 't8-event-b', '99991111-0000-4999-8999-0000000000b1',
   NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days',
   'Ha Noi', 'San T8', 'DANG_MO_BAN', 'BAN_NHAP');
INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
) VALUES
  (996901, 996901, 't8-s1', 'T8 Show', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'DANG_MO_BAN'),
  (996902, 996902, 't8-s2', 'T8 Show B', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
   NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'DANG_MO_BAN');

-- Khu 996911: ghe ngoi (3 ghe). Khu 996912: khu dung 40 cho. Khu 996913: ghe ngoi cua su kien B.
INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
) VALUES
  (996911, 996901, 996901, 'T8_SEAT',  'T8 Seat',  'GHE_NGOI',   500000, '#111111', 3),
  (996912, 996901, 996901, 'T8_STAND', 'T8 Stand', 'DUNG_STAND', 300000, '#222222', 40),
  (996913, 996902, 996902, 'T8_SEAT_B', 'T8 Seat B', 'GHE_NGOI', 400000, '#333333', 2);
INSERT INTO public."GHE" ("GheID", "KhuVucID", "SoHang", "SoGhe", "MaGheDayDu", "TrangThai", "NgayCapNhatTrangThai") VALUES
  (9969111, 996911, 'A', '01', 'T8S-A-01', 'DA_BAN', now() - INTERVAL '1 hour'),
  (9969112, 996911, 'A', '02', 'T8S-A-02', 'TRONG', NULL),
  (9969113, 996911, 'A', '03', 'T8S-A-03', 'DA_BAN', now() - INTERVAL '2 days'),
  (9969131, 996913, 'A', '01', 'T8B-A-01', 'DA_BAN', now() - INTERVAL '1 hour'),
  (9969132, 996913, 'A', '02', 'T8B-A-02', 'TRONG', NULL);
INSERT INTO public."QUY_TAC_GIA" ("QuyTacGiaID", "KhuVucID", "GiaGoc", "GiaSan", "GiaTran") VALUES
  (996921, 996911, 500000, 350000, 750000),
  (996922, 996912, 300000, 210000, 450000),
  (996923, 996913, 400000, 280000, 600000);

-- Khu dung: 3 ve thanh toan 1 gio truoc + 2 ve thanh toan 10 gio truoc; 1 giu cho ACTIVE 1 ve; 1 giu cho RELEASED 4 ve.
INSERT INTO public."GIU_CHO" ("GiuChoID", "SuKienID", "SuatDienID", "PhienNguoiDung", "NguoiDungID", "TrangThai", "HetHanLuc", "NgayTao", "NgayCapNhat") VALUES
  ('99990000-0000-4000-8000-000000000001', 996901, 996901, gen_random_uuid(), '99991111-9999-4999-8999-000000000003', 'CONVERTED', now() + INTERVAL '5 minutes', now() - INTERVAL '70 minutes', now() - INTERVAL '1 hour'),
  ('99990000-0000-4000-8000-000000000002', 996901, 996901, gen_random_uuid(), '99991111-9999-4999-8999-000000000003', 'CONVERTED', now() + INTERVAL '5 minutes', now() - INTERVAL '11 hours', now() - INTERVAL '10 hours'),
  ('99990000-0000-4000-8000-000000000003', 996901, 996901, gen_random_uuid(), '99991111-9999-4999-8999-000000000003', 'ACTIVE', now() + INTERVAL '4 minutes', now(), now()),
  ('99990000-0000-4000-8000-000000000004', 996901, 996901, gen_random_uuid(), '99991111-9999-4999-8999-000000000003', 'RELEASED', now() + INTERVAL '5 minutes', now(), now()),
  ('99990000-0000-4000-8000-000000000005', 996902, 996902, gen_random_uuid(), '99991111-9999-4999-8999-000000000003', 'CONVERTED', now() + INTERVAL '5 minutes', now(), now());
INSERT INTO public."CHI_TIET_GIU_CHO" ("GiuChoID", "KhuVucID", "GheID", "MaVe", "SoLuong", "DonGiaChot") VALUES
  ('99990000-0000-4000-8000-000000000001', 996912, NULL, 'T8-VE-1', 3, 300000),
  ('99990000-0000-4000-8000-000000000002', 996912, NULL, 'T8-VE-2', 2, 300000),
  ('99990000-0000-4000-8000-000000000003', 996912, NULL, 'T8-VE-3', 1, 300000),
  ('99990000-0000-4000-8000-000000000004', 996912, NULL, 'T8-VE-4', 4, 300000),
  ('99990000-0000-4000-8000-000000000001', 996911, 9969111, 'T8-VE-5', 1, 500000),
  ('99990000-0000-4000-8000-000000000005', 996913, 9969131, 'T8-VE-6', 1, 400000);

-- MO_PHONG_GHE va de xuat PENDING de kiem tra dat lai.
INSERT INTO public."MO_PHONG_GHE" ("GheID", "SuKienID", "SuatDienID", "KhuVucID", "KichBan", "TrangThaiTruoc", "ThoiDiemGiaLap")
VALUES (9969113, 996901, 996901, 996911, 'ban_deu', 'TRONG', now());
INSERT INTO public."DE_XUAT_GIA" (
  "DeXuatID", "QuyTacGiaID", "KhuVucID", "TyLeLapDay", "TocDoBanThucTe", "TocDoBanKyVong",
  "SoGioConLai", "GiaHienTai", "GiaTinhToanTho", "GiaDeXuat", "TrangThaiDuyet", "LyDoDeXuat", "ThoiGianDeXuat"
) VALUES
  (996931, 996921, 996911, 0.5, 5, 4, 48, 500000, 550000, 550000, 'PENDING', 'AI tang', now()),
  (996932, 996923, 996913, 0.5, 5, 4, 48, 400000, 440000, 440000, 'PENDING', 'AI tang B', now());

-- Gia khu 1 da bi doi so voi gia goc (de kiem tra dat lai ve gia goc).
UPDATE public."KHU_VUC" SET "GiaVeNiemYet" = 600000 WHERE "KhuVucID" = 996911;

-- ---- 1-8. lay_so_lieu_dinh_gia dem ca ve khu dung
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','99991111-9999-4999-8999-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99991111-9999-4999-8999-000000000001"}',true);

SELECT is((SELECT n_sold FROM public.lay_so_lieu_dinh_gia(996901) WHERE khu_vuc_id = 996912), 5,
  'khu dung: n_sold = 3 + 2 ve da thanh toan (khong tinh ACTIVE hay RELEASED)');
SELECT is((SELECT so_ban_6h FROM public.lay_so_lieu_dinh_gia(996901) WHERE khu_vuc_id = 996912), 3,
  'khu dung: so_ban_6h chi tinh ve thanh toan trong 6 gio gan nhat (3, khong tinh 2 ve 10 gio truoc)');
SELECT is((SELECT n_hold FROM public.lay_so_lieu_dinh_gia(996901) WHERE khu_vuc_id = 996912), 1,
  'khu dung: n_hold van la so luong giu cho ACTIVE con han');
SELECT is((SELECT n_sold FROM public.lay_so_lieu_dinh_gia(996901) WHERE khu_vuc_id = 996911), 2,
  'khu ngoi: n_sold van la so ghe DA_BAN (2), khong cong them ve cua chi tiet co GheID');
SELECT is((SELECT so_ban_6h FROM public.lay_so_lieu_dinh_gia(996901) WHERE khu_vuc_id = 996911), 1,
  'khu ngoi: so_ban_6h van tinh theo ghe (1)');
SELECT is((SELECT count(*)::int FROM public.lay_so_lieu_dinh_gia(996901)), 2, 'moi khu mot dong, khong nhan doi dong');
SELECT is((SELECT n_sold FROM public.lay_so_lieu_dinh_gia(996901) WHERE khu_vuc_id = 996912) +
          (SELECT n_hold FROM public.lay_so_lieu_dinh_gia(996901) WHERE khu_vuc_id = 996912), 6,
  'engine thay 5 da ban + 1 dang giu o khu dung');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','99991111-9999-4999-8999-000000000004',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99991111-9999-4999-8999-000000000004"}',true);
SELECT throws_ok($$SELECT * FROM public.lay_so_lieu_dinh_gia(996901)$$, '42501', NULL,
  'to chuc khac khong xem duoc so lieu dinh gia');
RESET ROLE;

-- ---- 9-14. bat_che_do_thu_nghiem
SELECT ok(NOT has_function_privilege('anon', 'public.bat_che_do_thu_nghiem(integer,boolean)', 'EXECUTE')
      AND NOT has_function_privilege('anon', 'public.dat_lai_su_kien_thu_nghiem(integer)', 'EXECUTE'),
  'anon khong goi duoc hai ham moi');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','99991111-9999-4999-8999-000000000002',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99991111-9999-4999-8999-000000000002"}',true);
SELECT throws_ok($$SELECT public.bat_che_do_thu_nghiem(996901, TRUE)$$, '42501', NULL, 'BIEN_TAP khong bat duoc che do thu nghiem');
SELECT throws_ok($$SELECT public.dat_lai_su_kien_thu_nghiem(996901)$$, '42501', NULL, 'BIEN_TAP khong dat lai duoc');

SELECT set_config('request.jwt.claim.sub','99991111-9999-4999-8999-000000000004',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99991111-9999-4999-8999-000000000004"}',true);
SELECT throws_ok($$SELECT public.bat_che_do_thu_nghiem(996901, TRUE)$$, '42501', NULL, 'to chuc khac khong bat duoc cho su kien nay');

SELECT set_config('request.jwt.claim.sub','99991111-9999-4999-8999-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99991111-9999-4999-8999-000000000001"}',true);
-- Chua bat thi khong dat lai duoc
SELECT throws_ok($$SELECT public.dat_lai_su_kien_thu_nghiem(996901)$$, '22023', 'SU_KIEN_KHONG_O_CHE_DO_THU_NGHIEM',
  'chua bat che do thu nghiem thi khong dat lai (bao ve su kien that)');
SELECT throws_ok($$SELECT public.bat_che_do_thu_nghiem(996901, NULL)$$, '22023', NULL, 'p_bat NULL bi tu choi');
SELECT is((SELECT public.bat_che_do_thu_nghiem(996901, TRUE)->>'cheDoThuNghiem'), 'true',
  'chu so huu bat che do thu nghiem (su kien chua co dong cau hinh: tu tao dong)');
RESET ROLE;
SELECT is((SELECT "TuyChonMoRong"->>'moPhong' FROM public."CAU_HINH_SU_KIEN" WHERE "SuKienID" = 996901), 'true', 'co moPhong duoc ghi');
SELECT is((SELECT "TuyChonMoRong"->>'moPhongBatBoi' FROM public."CAU_HINH_SU_KIEN" WHERE "SuKienID" = 996901),
  '99991111-9999-4999-8999-000000000001', 'ghi lai ai bat');
-- ---- 15-30. dat_lai_su_kien_thu_nghiem
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','99991111-9999-4999-8999-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"99991111-9999-4999-8999-000000000001"}',true);
CREATE TEMP TABLE t8_res (res JSONB NOT NULL) ON COMMIT DROP;
GRANT INSERT, SELECT ON t8_res TO authenticated;
INSERT INTO t8_res SELECT public.dat_lai_su_kien_thu_nghiem(996901);
RESET ROLE;

SELECT is((SELECT (res->>'luotGiuChoDaXoa')::int FROM t8_res), 4, 'xoa 4 luot giu cho cua su kien');
SELECT is((SELECT (res->>'chiTietDaXoa')::int FROM t8_res), 5, 'xoa 5 dong chi tiet');
SELECT is((SELECT (res->>'gheDaTraVeTrong')::int FROM t8_res), 2, 'tra 2 ghe DA_BAN ve TRONG');
SELECT is((SELECT (res->>'soGiaLapDaXoa')::int FROM t8_res), 1, 'xoa so ghi cua Simulator');
SELECT is((SELECT (res->>'deXuatDaHetHan')::int FROM t8_res), 1, 'het han 1 de xuat dang cho duyet cua su kien');
SELECT is((SELECT (res->>'khuDuaVeGiaGoc')::int FROM t8_res), 1, 'dua 1 khu ve gia goc');
SELECT is((SELECT count(*)::int FROM public."GHE" WHERE "KhuVucID" IN (996911) AND "TrangThai" <> 'TRONG'), 0, 'khong con ghe da ban o khu 1');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 996911), 500000::numeric, 'gia khan gia ve gia goc 500.000');
SELECT is((SELECT count(*)::int FROM public."NHAT_KY_GIA" WHERE "KhuVucID" = 996911 AND "LoaiBienDong" = 'KHOI_TAO'
            AND "GiaCu" = 600000 AND "GiaMoi" = 500000 AND "NguoiThucHienID" = '99991111-9999-4999-8999-000000000001'), 1,
  'viec dua gia ve gia goc de lai 1 dong NHAT_KY_GIA bat bien (KHOI_TAO)');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 996931), 'EXPIRED', 'de xuat PENDING bi het han');
SELECT is((SELECT count(*)::int FROM public."GIU_CHO" WHERE "SuKienID" = 996901), 0, 'khong con giu cho cua su kien');
-- Su kien khac khong bi dung vao
SELECT is((SELECT count(*)::int FROM public."GIU_CHO" WHERE "SuKienID" = 996902), 1, 'giu cho cua su kien khac nguyen ven');
SELECT is((SELECT "TrangThai" FROM public."GHE" WHERE "GheID" = 9969131), 'DA_BAN', 'ghe cua su kien khac nguyen ven');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 996932), 'PENDING', 'de xuat cua su kien khac nguyen ven');

SELECT * FROM finish();
ROLLBACK;
