BEGIN;
SELECT plan(8);

-- Du lieu co ban: to chuc, su kien, suat dien, khu vuc
INSERT INTO auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at)
VALUES
  ('77771111-1111-4111-8111-000000000001', 'btc_khop@eventticketing.test', '{}', '{}', NOW() - INTERVAL '30 days'),
  ('77771111-1111-4111-8111-000000000002', 'buyer_khop@demo.vn', '{}', '{}', NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan")
VALUES
  ('77771111-1111-4111-8111-000000000001', 'BTC Khop', 'ORGANIZER'),
  ('77771111-1111-4111-8111-000000000002', 'Demo Buyer', 'USER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";

INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug", "TrangThai")
VALUES ('77772222-2222-4222-8222-000000000001', 'TC Khop', 'tc-khop', 'HOAT_DONG')
ON CONFLICT ("ToChucID") DO NOTHING;

INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('77772222-2222-4222-8222-000000000001', '77771111-1111-4111-8111-000000000001', 'CHU_SO_HUU')
ON CONFLICT DO NOTHING;

SELECT set_config('request.jwt.claim.sub', '77771111-1111-4111-8111-000000000001', TRUE),
       set_config('request.jwt.claim.role', 'authenticated', TRUE),
       set_config('request.jwt.claims', '{"sub":"77771111-1111-4111-8111-000000000001","role":"authenticated"}', TRUE);

INSERT INTO public."SU_KIEN" ("SuKienID", "ToChucID", "TenSuKien", "Slug", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo")
VALUES (99701, '77772222-2222-4222-8222-000000000001', 'Su kien Khop', 'su-kien-khop', NOW() + INTERVAL '5 days', NOW() + INTERVAL '6 days', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '4 days', 'Ha Noi', 'San Khop', 'DANG_MO_BAN', 'BAN_NHAP')
ON CONFLICT ("SuKienID") DO NOTHING;

INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "SoVeToiDaMoiDon", "YeuCauXacMinhOTP", "TuyChonMoRong")
VALUES (99701, 4, FALSE, '{}'::jsonb)
ON CONFLICT ("SuKienID") DO UPDATE SET "YeuCauXacMinhOTP" = FALSE, "TuyChonMoRong" = '{}'::jsonb;

INSERT INTO public."SUAT_DIEN" ("SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai")
VALUES (99701, 99701, 'khop-s1', 'Suat Khop', NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 3 hours', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '4 days', 'DANG_MO_BAN')
ON CONFLICT ("SuatDienID") DO NOTHING;

INSERT INTO public."KHU_VUC" ("KhuVucID", "SuatDienID", "SuKienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe")
VALUES (99701, 99701, 99701, 'GA_KHOP', 'Khu Khop', 'DUNG_STAND', 500000, '#2BB5B0', 100)
ON CONFLICT ("KhuVucID") DO NOTHING;

SET LOCAL ROLE authenticated;
UPDATE public."SU_KIEN" SET "TrangThaiCongBo" = 'CONG_KHAI' WHERE "SuKienID" = 99701;
RESET ROLE;

-- [1] Nguoi mua khong co quyen ghi nhat ky tu giu gia
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77771111-1111-4111-8111-000000000002', true),
       set_config('request.jwt.claims', json_build_object('sub', '77771111-1111-4111-8111-000000000002', 'role', 'authenticated')::text, true);
SELECT throws_ok(
  $$ SELECT public.ghi_nhat_ky_tu_giu_gia(99701, 'TAM_GIU_GIA_CAU_BAT_THUONG', 500000, 550000) $$,
  '42501',
  'Khong co quyen ghi nhat ky dinh gia',
  'Nguoi mua khong duoc ghi nhat ky tu giu gia'
);

-- [2-4] service_role ghi nhat ky tu giu gia + chong trung 15 phut + ma sai bi chan
RESET ROLE;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true);
SELECT is(
  (public.ghi_nhat_ky_tu_giu_gia(99701, 'TAM_GIU_GIA_CAU_BAT_THUONG', 500000, 550000) ->> 'ketQua'),
  'DA_GHI',
  'service_role ghi duoc nhat ky tu giu gia'
);
SELECT is(
  (public.ghi_nhat_ky_tu_giu_gia(99701, 'TAM_GIU_GIA_CAU_BAT_THUONG', 500000, 550000) ->> 'ketQua'),
  'BO_QUA_TRUNG_LAP',
  'Ghi lap cung ma trong 15 phut bi chong trung'
);
SELECT throws_ok(
  $$ SELECT public.ghi_nhat_ky_tu_giu_gia(99701, 'MA_KHONG_HOP_LE', 500000, 550000) $$,
  '22023',
  'Ma tu giu gia khong hop le',
  'Tu choi ma chan khong thuoc danh muc'
);

-- [5] lay_hoat_dong_su_kien tra ve nhanh TU_GIU_GIA cho BTC
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77771111-1111-4111-8111-000000000001', true),
       set_config('request.jwt.claims', json_build_object('sub', '77771111-1111-4111-8111-000000000001', 'role', 'authenticated')::text, true);
SELECT ok(
  EXISTS (
    SELECT 1
      FROM jsonb_array_elements(public.lay_hoat_dong_su_kien(99701, 20)) elem
     WHERE elem ->> 'loai' = 'TU_GIU_GIA'
       AND elem ->> 'maChan' = 'TAM_GIU_GIA_CAU_BAT_THUONG'
  ),
  'lay_hoat_dong_su_kien hien thi dong TU_GIU_GIA'
);

-- [6-8] @demo.vn trong che do BAO_VE khi su kien tat OTP: khong ma demo bi 42501, ma demo sai bi 42501, ma demo dung thanh cong
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77771111-1111-4111-8111-000000000001', true),
       set_config('request.jwt.claim.role', 'authenticated', true),
       set_config('request.jwt.claims', json_build_object('sub', '77771111-1111-4111-8111-000000000001', 'role', 'authenticated')::text, true);
SELECT public.luu_cau_hinh_chong_bot(99701, 'BAO_VE', 5);
RESET ROLE;
INSERT INTO public."CAU_HINH_DEMO" ("Khoa", "GiaTri")
VALUES ('MA_DEMO_BO_QUA_OTP', encode(sha256(convert_to('DEMO1234', 'UTF8')), 'hex'))
ON CONFLICT ("Khoa") DO UPDATE SET "GiaTri" = EXCLUDED."GiaTri";

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77771111-1111-4111-8111-000000000002', true),
       set_config('request.jwt.claims', json_build_object('sub', '77771111-1111-4111-8111-000000000002', 'role', 'authenticated')::text, true);
SELECT (public.tao_giu_cho_theo_suat(99701, '77773333-3333-4333-8333-000000000001'::uuid, '[{"zoneCode":"GA_KHOP","quantity":1}]'::jsonb) ->> 'holdId')::uuid AS hold_id \gset

RESET ROLE;
INSERT INTO public."DIEM_RUI_RO_GIU_CHO" ("GiuChoID", "SuKienID", "NguoiDungID", "Diem", "VuotNguong", "LyDo", "DacTrung", "PhienBanMoHinh")
VALUES (:'hold_id'::uuid, 99701, '77771111-1111-4111-8111-000000000002', 0.91, TRUE, '[]'::jsonb, '{}'::jsonb, 'CAU_GIA@v1')
ON CONFLICT ("GiuChoID") DO UPDATE SET "VuotNguong" = TRUE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '77771111-1111-4111-8111-000000000002', true),
       set_config('request.jwt.claims', json_build_object('sub', '77771111-1111-4111-8111-000000000002', 'role', 'authenticated')::text, true);
SELECT throws_ok(
  format($$ SELECT public.xac_nhan_thanh_toan(%L::uuid, '77773333-3333-4333-8333-000000000001'::uuid) $$, :'hold_id'),
  '42501',
  'Can xac minh OTP de xac nhan thanh toan (luot giu can xac minh them)',
  'Tai khoan @demo.vn rui ro cao trong BAO_VE khong nhap ma van bi yeu cau OTP'
);
SELECT throws_ok(
  format($$ SELECT public.xac_nhan_thanh_toan(%L::uuid, '77773333-3333-4333-8333-000000000001'::uuid, 'SAI_MA') $$, :'hold_id'),
  '42501',
  'Can xac minh OTP de xac nhan thanh toan',
  'Ma demo sai bi tu choi 42501'
);
SELECT is(
  (public.xac_nhan_thanh_toan(:'hold_id'::uuid, '77773333-3333-4333-8333-000000000001'::uuid, 'DEMO1234') ->> 'status'),
  'CONVERTED',
  'Ma demo dung cho @demo.vn duoc chap nhan qua trigger BAO_VE'
);

SELECT * FROM finish();
ROLLBACK;
