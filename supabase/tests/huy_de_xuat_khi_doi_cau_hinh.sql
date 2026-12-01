-- pgTAP: doi cau hinh gia cua khu thi huy de xuat PENDING cua khu do (khong duyet hoi to).
-- Migration duoc kiem: 20261203100000_huy_de_xuat_khi_doi_cau_hinh.sql
-- Fixture: ID 9975xx, UUID 88882222-..., slug t8-*; tat ca bi ROLLBACK.
BEGIN;

SELECT plan(20);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('88882222-8888-4888-8888-000000000001', 'authenticated', 'authenticated', 't8-owner@example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('88882222-8888-4888-8888-000000000001', 'T8 Owner', 'ORGANIZER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug")
VALUES ('88882222-0000-4888-8888-0000000000a1', 'T8 Org', 't8-org') ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('88882222-0000-4888-8888-0000000000a1', '88882222-8888-4888-8888-000000000001', 'CHU_SO_HUU')
ON CONFLICT DO NOTHING;

INSERT INTO public."SU_KIEN" (
  "SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo"
) VALUES (
  997501, 'T8 Event', 't8-event', '88882222-0000-4888-8888-0000000000a1',
  NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 3 hours', NOW() - INTERVAL '1 day', NOW() + INTERVAL '2 days',
  'Ha Noi', 'San T8', 'DANG_MO_BAN', 'BAN_NHAP');
INSERT INTO public."SUAT_DIEN" (
  "SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai"
) VALUES (
  997501, 997501, 't8-suat', 'T8 Suat', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 3 hours',
  NOW() - INTERVAL '1 day', NOW() + INTERVAL '2 days', 'DANG_MO_BAN');

-- Khu 1..4 co de xuat PENDING; khu 5 chi co de xuat da duyet va da tu choi (khong duoc dung toi)
INSERT INTO public."KHU_VUC" (
  "KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe"
)
SELECT 997500 + g, 997501, 997501, 'T8_Z' || g, 'Khu ' || g, 'DUNG_STAND', 200000, '#123456', 100
  FROM generate_series(1, 5) AS g;
INSERT INTO public."QUY_TAC_GIA" ("QuyTacGiaID", "KhuVucID", "GiaGoc", "GiaSan", "GiaTran")
SELECT 997600 + g, 997500 + g, 200000, 150000, 300000 FROM generate_series(1, 5) AS g;
INSERT INTO public."DE_XUAT_GIA" (
  "DeXuatID", "QuyTacGiaID", "KhuVucID", "TyLeLapDay", "TocDoBanThucTe", "TocDoBanKyVong",
  "SoGioConLai", "GiaHienTai", "GiaTinhToanTho", "GiaDeXuat", "TrangThaiDuyet", "LyDoDeXuat", "ThoiGianDeXuat"
) VALUES
  (997551, 997601, 997501, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'De xuat khu 1', now()),
  (997552, 997602, 997502, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'De xuat khu 2', now()),
  (997553, 997603, 997503, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'De xuat khu 3', now()),
  (997554, 997604, 997504, 0.5, 5, 4, 48, 200000, 210000, 210000, 'PENDING', 'De xuat khu 4', now()),
  (997555, 997605, 997505, 0.5, 5, 4, 48, 200000, 210000, 210000, 'APPROVED', 'Da duyet', now()),
  (997556, 997605, 997505, 0.5, 5, 4, 48, 200000, 190000, 190000, 'REJECTED', 'Da tu choi', now());

CREATE TEMP TABLE t8_res (step TEXT PRIMARY KEY, res JSONB NOT NULL) ON COMMIT DROP;
GRANT SELECT, INSERT ON t8_res TO authenticated;

-- 1-2. Trigger ton tai; ham khong goi duoc truc tiep tu client
SELECT has_trigger('public', 'QUY_TAC_GIA', 'trg_huy_de_xuat_khi_doi_cau_hinh', 'QUY_TAC_GIA co trigger huy de xuat khi doi cau hinh');
SELECT ok(NOT has_function_privilege('authenticated', 'public.huy_de_xuat_khi_doi_cau_hinh()', 'EXECUTE')
      AND NOT has_function_privilege('anon', 'public.huy_de_xuat_khi_doi_cau_hinh()', 'EXECUTE'),
  'authenticated va anon khong goi truc tiep ham trigger');

-- 3. Cap nhat khong lien quan toi cau hinh (chi nguoi cap nhat va ngay cap nhat) khong huy gi
UPDATE public."QUY_TAC_GIA" SET "NgayCapNhat" = now(), "NguoiCapNhatID" = '88882222-8888-4888-8888-000000000001' WHERE "KhuVucID" = 997501;
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997551), 'PENDING',
  'chi doi NgayCapNhat/NguoiCapNhatID: de xuat PENDING giu nguyen');

-- ---- Chu so huu doi che do duyet o khu 1 (THU_CONG -> TU_DONG 10%)
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true),
       set_config('request.jwt.claim.sub','88882222-8888-4888-8888-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88882222-8888-4888-8888-000000000001"}',true);
SELECT public.dat_che_do_duyet_gia(997501, 'TU_DONG', 10);
RESET ROLE;

-- 4-8. THU_CONG -> TU_DONG: huy de xuat cu, khong duyet hoi to
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997551), 'EXPIRED', 'bat TU_DONG: de xuat PENDING cu cua khu bi huy');
SELECT is((SELECT "GhiChuDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997551), 'HUY_DO_DOI_CAU_HINH', 'ghi chu huy la HUY_DO_DOI_CAU_HINH');
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 997501), 200000::numeric,
  'khong duyet hoi to: gia niem yet khong doi sau khi bat tu duyet');
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997552), 'PENDING', 'de xuat cua khu khac khong bi anh huong');
SELECT is((SELECT count(*)::int FROM public."DE_XUAT_GIA" WHERE "KhuVucID" = 997501 AND "TrangThaiDuyet" = 'PENDING'), 0,
  'khu 1 khong con de xuat PENDING nen chu ky tiep theo co the tinh de xuat moi');

-- 9. Nhat ky bat bien ghi mot dong cho de xuat bi huy
SELECT is(
  (SELECT count(*)::int FROM public."NHAT_KY_DINH_GIA"
    WHERE "LoaiHanhDong" = 'HET_HIEU_LUC_DO_DOI_CAU_HINH' AND "KhuVucID" = 997501 AND "DeXuatID" = 997551
      AND "DuLieuTruoc"->>'trangThaiDuyet' = 'PENDING' AND "DuLieuSau"->>'trangThaiDuyet' = 'EXPIRED'
      AND "DuLieuSau"->>'ghiChuDuyet' = 'HUY_DO_DOI_CAU_HINH' AND "ThamSo"->>'cheDoDuyet' = 'TU_DONG'
      AND "NguoiThucHienID" = '88882222-8888-4888-8888-000000000001'
      AND "LyDo" LIKE 'HUY_DO_DOI_CAU_HINH%'),
  1, 'nhat ky ghi dong HET_HIEU_LUC_DO_DOI_CAU_HINH co nguoi thuc hien, truoc/sau va che do moi');

-- 10. Goi tu duyet tren de xuat da huy: bo qua, khong ap gia cu
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','88882222-8888-4888-8888-000000000001',true),
       set_config('request.jwt.claims','{"role":"authenticated","sub":"88882222-8888-4888-8888-000000000001"}',true);
SELECT is((SELECT public.tu_duyet_de_xuat_gia(997551)->>'ma'), 'DE_XUAT_DA_XU_LY', 'tu duyet de xuat da huy bi bo qua (DE_XUAT_DA_XU_LY)');
RESET ROLE;
SELECT is((SELECT "GiaVeNiemYet" FROM public."KHU_VUC" WHERE "KhuVucID" = 997501), 200000::numeric, 'gia van khong doi sau khi thu tu duyet de xuat da huy');

-- 12. Cho phep luu de xuat PENDING moi sau khi huy (chi mot PENDING moi khu)
SELECT lives_ok(
  $$INSERT INTO public."DE_XUAT_GIA" ("DeXuatID", "QuyTacGiaID", "KhuVucID", "TyLeLapDay", "TocDoBanThucTe", "TocDoBanKyVong",
       "SoGioConLai", "GiaHienTai", "GiaTinhToanTho", "GiaDeXuat", "TrangThaiDuyet", "LyDoDeXuat")
     VALUES (997557, 997601, 997501, 0.5, 5, 4, 48, 200000, 205000, 205000, 'PENDING', 'De xuat moi sau doi cau hinh')$$,
  'sau khi huy, khu co the nhan de xuat PENDING moi (chu ky tinh lai)');

-- 13-14. Doi nguong tu duyet (TU_DONG 10 -> 5) huy de xuat moi nay
UPDATE public."QUY_TAC_GIA" SET "NguongTuDuyetPhanTram" = 5 WHERE "KhuVucID" = 997501;
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997557), 'EXPIRED', 'doi nguong tu duyet: de xuat PENDING bi huy');
SELECT is((SELECT count(*)::int FROM public."NHAT_KY_DINH_GIA" WHERE "LoaiHanhDong" = 'HET_HIEU_LUC_DO_DOI_CAU_HINH' AND "KhuVucID" = 997501), 2,
  'khu 1 co hai dong nhat ky huy (hai lan doi cau hinh)');

-- 15. Doi trong so thoi gian huy de xuat khu 2
UPDATE public."QUY_TAC_GIA" SET "TrongSoTocDoBan" = 0.5 WHERE "KhuVucID" = 997502;
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997552), 'EXPIRED', 'doi trong so toc do ban: de xuat PENDING bi huy');

-- 16. Doi gia san/gia tran (khong thu hep ra ngoai de xuat) huy de xuat khu 3
UPDATE public."QUY_TAC_GIA" SET "GiaSan" = 160000 WHERE "KhuVucID" = 997503;
SELECT is((SELECT "GhiChuDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997553), 'HUY_DO_DOI_CAU_HINH', 'doi gia san trong khung: de xuat PENDING bi huy');

-- 17. Tat quy tac huy de xuat khu 4
UPDATE public."QUY_TAC_GIA" SET "TrangThaiKichHoat" = FALSE WHERE "KhuVucID" = 997504;
SELECT is((SELECT "TrangThaiDuyet" FROM public."DE_XUAT_GIA" WHERE "DeXuatID" = 997554), 'EXPIRED', 'tat quy tac gia: de xuat PENDING bi huy');

-- 18-19. De xuat da duyet/da tu choi khong bi dung toi khi doi cau hinh khu 5
UPDATE public."QUY_TAC_GIA" SET "BuocNhayGia" = 5000 WHERE "KhuVucID" = 997505;
SELECT is((SELECT array_agg("TrangThaiDuyet" ORDER BY "DeXuatID") FROM public."DE_XUAT_GIA" WHERE "DeXuatID" IN (997555, 997556)),
  ARRAY['APPROVED', 'REJECTED']::varchar[], 'de xuat da duyet va da tu choi khong bi doi trang thai');
SELECT is((SELECT count(*)::int FROM public."NHAT_KY_DINH_GIA" WHERE "LoaiHanhDong" = 'HET_HIEU_LUC_DO_DOI_CAU_HINH' AND "KhuVucID" = 997505), 0,
  'khong ghi nhat ky huy khi khong co de xuat PENDING');

-- 20. Gia niem yet cua moi khu khong doi vi viec huy
SELECT is((SELECT array_agg("GiaVeNiemYet" ORDER BY "KhuVucID") FROM public."KHU_VUC" WHERE "KhuVucID" BETWEEN 997501 AND 997505),
  ARRAY[200000, 200000, 200000, 200000, 200000]::numeric[], 'huy de xuat khong dong vao GiaVeNiemYet cua bat ky khu nao');

SELECT * FROM finish();
ROLLBACK;
