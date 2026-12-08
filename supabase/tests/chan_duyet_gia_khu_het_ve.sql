-- pgTAP: khu het ve thi khong duyet duoc de xuat gia (20261208150000_chan_duyet_gia_khu_het_ve.sql).
-- Khu 1 ban het; khu 2 ban + dang giu du cho; khu 3 con 1 cho; khu 4 chi co luot giu da het han.
BEGIN;
SELECT plan(8);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('88888888-8888-8888-8888-888888888801', 'authenticated', 'authenticated', 'hetve-1@example.com'),
  ('88888888-8888-8888-8888-888888888802', 'authenticated', 'authenticated', 'hetve-2@example.com'),
  ('88888888-8888-8888-8888-888888888803', 'authenticated', 'authenticated', 'hetve-3@example.com'),
  ('88888888-8888-8888-8888-888888888804', 'authenticated', 'authenticated', 'hetve-4@example.com'),
  ('88888888-8888-8888-8888-888888888805', 'authenticated', 'authenticated', 'hetve-5@example.com'),
  ('88888888-8888-8888-8888-888888888806', 'authenticated', 'authenticated', 'hetve-6@example.com')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('88888888-8888-8888-8888-888888888801', 'HetVe 1', 'ORGANIZER'),
  ('88888888-8888-8888-8888-888888888802', 'HetVe 2', 'USER'),
  ('88888888-8888-8888-8888-888888888803', 'HetVe 3', 'USER'),
  ('88888888-8888-8888-8888-888888888804', 'HetVe 4', 'USER'),
  ('88888888-8888-8888-8888-888888888805', 'HetVe 5', 'USER'),
  ('88888888-8888-8888-8888-888888888806', 'HetVe 6', 'USER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";

INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug")
VALUES ('88888888-0000-0000-0000-0000000000a1', 'HetVe Org', 'hetve-org');
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('88888888-0000-0000-0000-0000000000a1', '88888888-8888-8888-8888-888888888801', 'CHU_SO_HUU');

INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
) VALUES (
  998801, 'HetVe Event', 'hetve-event', '88888888-0000-0000-0000-0000000000a1',
  NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
  NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'Ha Noi', 'San', 'DANG_MO_BAN', 'BAN_NHAP'
);
INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
) VALUES (
  998801, 998801, 'hetve-suat', 'Suat', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 3 hours',
  NOW() - INTERVAL '1 day', NOW() + INTERVAL '9 days', 'DANG_MO_BAN'
);
INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
)
SELECT 998800 + n, 998801, 998801, 'HETVE_Z' || n, 'Khu ' || n, 'DUNG_STAND', 200000, '#123456', 4
  FROM generate_series(1, 4) AS n;
INSERT INTO public."QUY_TAC_GIA" ("QuyTacGiaID", "KhuVucID", "GiaGoc", "GiaSan", "GiaTran")
SELECT 998900 + n, 998800 + n, 200000, 150000, 300000 FROM generate_series(1, 4) AS n;
INSERT INTO public."DE_XUAT_GIA" (
  "DeXuatID", "QuyTacGiaID", "KhuVucID", "TyLeLapDay", "TocDoBanThucTe", "TocDoBanKyVong",
  "SoGioConLai", "GiaHienTai", "GiaTinhToanTho", "GiaDeXuat", "TrangThaiDuyet", "LyDoDeXuat", "ThoiGianDeXuat"
)
SELECT 998700 + n, 998900 + n, 998800 + n, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'AI tang gia', now()
  FROM generate_series(1, 4) AS n;

INSERT INTO public."GIU_CHO" ("GiuChoID", "SuKienID", "SuatDienID", "PhienNguoiDung", "TrangThai", "HetHanLuc") VALUES
  ('88888888-0000-0000-0000-000000000001', 998801, 998801, '88888888-8888-8888-8888-888888888802', 'CONVERTED', now() - INTERVAL '1 hour'),
  ('88888888-0000-0000-0000-000000000002', 998801, 998801, '88888888-8888-8888-8888-888888888803', 'CONVERTED', now() - INTERVAL '1 hour'),
  ('88888888-0000-0000-0000-000000000003', 998801, 998801, '88888888-8888-8888-8888-888888888804', 'ACTIVE', now() + INTERVAL '5 minutes'),
  ('88888888-0000-0000-0000-000000000004', 998801, 998801, '88888888-8888-8888-8888-888888888805', 'CONVERTED', now() - INTERVAL '1 hour'),
  ('88888888-0000-0000-0000-000000000005', 998801, 998801, '88888888-8888-8888-8888-888888888806', 'ACTIVE', now() - INTERVAL '1 minute');
INSERT INTO public."CHI_TIET_GIU_CHO" ("GiuChoID", "KhuVucID", "MaVe", "SoLuong") VALUES
  ('88888888-0000-0000-0000-000000000001', 998801, 'HETVE-1', 4),
  ('88888888-0000-0000-0000-000000000002', 998802, 'HETVE-2', 2),
  ('88888888-0000-0000-0000-000000000003', 998802, 'HETVE-3', 2),
  ('88888888-0000-0000-0000-000000000004', 998803, 'HETVE-4', 3),
  ('88888888-0000-0000-0000-000000000005', 998804, 'HETVE-5', 4);

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.role" = 'authenticated';
SET LOCAL "request.jwt.claim.sub" = '88888888-8888-8888-8888-888888888801';

SELECT throws_ok('SELECT public.duyet_de_xuat_gia(998701, NULL)', 'PT409', 'KHU_HET_VE', 'ban het: khong duyet');
SELECT throws_ok('SELECT public.duyet_de_xuat_gia(998702, NULL)', 'PT409', 'KHU_HET_VE', 'ban + dang giu du cho: khong duyet');
SELECT lives_ok('SELECT public.duyet_de_xuat_gia(998703, NULL)', 'con 1 cho: duyet duoc');
SELECT lives_ok('SELECT public.duyet_de_xuat_gia(998704, NULL)', 'luot giu het han khong tinh: duyet duoc');
RESET ROLE;

SELECT is(
  (SELECT array_agg("GiaVeNiemYet"::int ORDER BY "KhuVucID") FROM public."KHU_VUC" WHERE "SuKienID" = 998801),
  ARRAY[200000, 200000, 210000, 210000], 'khu het ve giu nguyen gia');
SELECT is(
  (SELECT array_agg("TrangThaiDuyet"::text ORDER BY "DeXuatID") FROM public."DE_XUAT_GIA" WHERE "DeXuatID" BETWEEN 998701 AND 998704),
  ARRAY['PENDING', 'PENDING', 'APPROVED', 'APPROVED'], 'de xuat cua khu het ve van PENDING');
SELECT is(
  (SELECT count(*)::int FROM public."NHAT_KY_GIA" WHERE "KhuVucID" IN (998801, 998802)), 0, 'khong ghi nhat ky doi gia');
SELECT ok(
  NOT has_function_privilege('authenticated', 'public._khu_het_ve(integer)', 'EXECUTE'), 'client khong goi duoc ham noi bo');

SELECT * FROM finish();
ROLLBACK;
