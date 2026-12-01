-- pgTAP: Idea 5 — ve QR dong, chuyen nhuong, ban lai <= gia goc, quet cong.
-- Migration duoc kiem: 20261202091000_huyen_ve_dong_chuyen_nhuong.sql (+ 20261202090000_huyen_mo_hinh_ai.sql)
-- Fixture: ID 998xxx, UUID 88881111-..., slug h5-*; tat ca bi ROLLBACK.
BEGIN;
SELECT plan(33);

CREATE FUNCTION pg_temp.la(p UUID) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p::text, true),
          set_config('request.jwt.claim.role', 'authenticated', true),
          set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
END $$;
-- Ma QR "dung" o cua so lech d so voi hien tai (chi test duoc doc khoa vi chay bang postgres).
CREATE FUNCTION pg_temp.qr(p_ve UUID, d INT DEFAULT 0, p_phien INT DEFAULT NULL) RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'ET1.' || v."VeID" || '.' || COALESCE(p_phien, v."PhienBanKhoa") || '.' || (floor(extract(epoch FROM now()) / 30)::BIGINT + d)
         || '.' || public._chu_ky_qr(v."VeID", COALESCE(p_phien, v."PhienBanKhoa"), floor(extract(epoch FROM now()) / 30)::BIGINT + d, v."KhoaBiMat")
  FROM public."VE_DIEN_TU" v WHERE v."VeID" = p_ve $$;
GRANT EXECUTE ON FUNCTION pg_temp.la(UUID) TO authenticated, anon;

INSERT INTO auth.users (id, aud, role, email, created_at) VALUES
  ('88881111-8888-4888-8888-000000000001', 'authenticated', 'authenticated', 'h5-org@example.com',   now() - interval '400 days'),
  ('88881111-8888-4888-8888-000000000011', 'authenticated', 'authenticated', 'h5-a@example.com',     now() - interval '400 days'),
  ('88881111-8888-4888-8888-000000000012', 'authenticated', 'authenticated', 'h5-b@example.com',     now() - interval '300 days'),
  ('88881111-8888-4888-8888-000000000013', 'authenticated', 'authenticated', 'h5-c@example.com',     now() - interval '200 days'),
  ('88881111-8888-4888-8888-000000000014', 'authenticated', 'authenticated', 'h5-d@example.com',     now() - interval '100 days')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('88881111-8888-4888-8888-000000000001', 'H5 Org', 'ORGANIZER'),
  ('88881111-8888-4888-8888-000000000011', 'Nguyen Van A', 'USER'),
  ('88881111-8888-4888-8888-000000000012', 'Tran Thi B', 'USER'),
  ('88881111-8888-4888-8888-000000000013', 'Le Van C', 'USER'),
  ('88881111-8888-4888-8888-000000000014', 'Pham Thi D', 'USER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan", "HoTen" = EXCLUDED."HoTen";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug")
VALUES ('88881111-0000-4888-8888-0000000000a1', 'H5 Org', 'h5-org') ON CONFLICT DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('88881111-0000-4888-8888-0000000000a1', '88881111-8888-4888-8888-000000000001', 'CHU_SO_HUU') ON CONFLICT DO NOTHING;

INSERT INTO public."SU_KIEN" ("SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "DiaDiem", "TenSanVanDong", "TrangThaiMoBan", "TrangThaiCongBo")
VALUES (998201, 'H5 Concert', 'h5-concert', '88881111-0000-4888-8888-0000000000a1', now() + interval '10 days',
  now() + interval '12 days', now() - interval '1 day', now() + interval '5 days', 'Ha Noi', 'San H5', 'DANG_MO_BAN', 'BAN_NHAP');
SELECT pg_temp.la('88881111-8888-4888-8888-000000000001');
INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "SoVeToiDaMoiDon", "YeuCauXacMinhOTP") VALUES (998201, 4, FALSE);
INSERT INTO public."SUAT_DIEN" ("SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "TrangThai")
VALUES (998201, 998201, 'h5-s1', 'H5 Show', now() + interval '10 days', now() + interval '10 days 3 hours',
  now() - interval '1 day', now() + interval '5 days', 'DANG_MO_BAN');
INSERT INTO public."KHU_VUC" ("KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe")
VALUES (998201, 998201, 998201, 'H5_SEAT', 'H5 Seated', 'GHE_NGOI', 1000000.00, '#111111', 10),
       (998202, 998201, 998201, 'H5_GA', 'H5 Standing', 'DUNG_STAND', 500000.00, '#222222', 20);
INSERT INTO public."GHE" ("GheID", "KhuVucID", "SoHang", "SoGhe", "MaGheDayDu", "TrangThai")
SELECT 9982000 + g, 998201, 'A', lpad(g::text, 2, '0'), 'H5-A-' || lpad(g::text, 2, '0'), 'TRONG' FROM generate_series(1, 6) g;
SET LOCAL ROLE authenticated; SELECT public.cong_bo_su_kien(998201); RESET ROLE;

CREATE TEMP TABLE r (step TEXT PRIMARY KEY, res JSONB) ON COMMIT DROP;
GRANT SELECT, INSERT ON r TO authenticated, anon;

-- Nguoi A mua ghe A-01 va 2 ve dung; B mua 1 ve dung.
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000011');
INSERT INTO r SELECT 'h1', public.tao_giu_cho_theo_suat(998201, '58580000-0000-0000-0000-000000000001'::uuid, '[{"ticketCode":"H5-A-01","zoneCode":"H5_SEAT"}]');
INSERT INTO r SELECT 'x1', public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='h1'), '58580000-0000-0000-0000-000000000001'::uuid);
INSERT INTO r SELECT 'h2', public.tao_giu_cho_theo_suat(998201, '58580000-0000-0000-0000-000000000001'::uuid, '[{"zoneCode":"H5_GA","quantity":2}]');
INSERT INTO r SELECT 'x2', public.xac_nhan_thanh_toan((SELECT (res->>'holdId')::uuid FROM r WHERE step='h2'), '58580000-0000-0000-0000-000000000001'::uuid);
INSERT INTO r SELECT 've_a', public.ve_dien_tu_cua_toi();
INSERT INTO r SELECT 've_cu', public.ve_cua_toi();
RESET ROLE;

-- [1-3] phat hanh ve
SELECT is(jsonb_array_length((SELECT res FROM r WHERE step='ve_a')), 3, 'Thanh toan xong: A co 3 ve dien tu (1 ghe + 2 ve dung tach rieng)');
SELECT is((SELECT count(*)::int FROM public."VE_DIEN_TU" WHERE "KhuVucID" = 998202 AND "ChuSoHuuID" = '88881111-8888-4888-8888-000000000011'), 2,
  'Ve dung SoLuong=2 -> 2 dong VE_DIEN_TU (ThuTu 1, 2)');
SELECT ok((SELECT bool_and((SELECT res->0 FROM r WHERE step='ve_a') ? k) FROM jsonb_object_keys((SELECT res->0 FROM r WHERE step='ve_cu')) k),
  've_dien_tu_cua_toi co du moi truong cua ve_cua_toi (chuanHoaVe dung lai duoc)');
SELECT is((SELECT "GiaGoc" FROM public."VE_DIEN_TU" WHERE "KhuVucID" = 998201 LIMIT 1), 1000000.00::numeric(12,2), 'GiaGoc = gia da chot luc mua');

CREATE TEMP TABLE ids ON COMMIT DROP AS
SELECT (SELECT "VeID" FROM public."VE_DIEN_TU" WHERE "KhuVucID" = 998201) AS ghe,
       (SELECT "VeID" FROM public."VE_DIEN_TU" WHERE "KhuVucID" = 998202 AND "ThuTu" = 1) AS ga1,
       (SELECT "VeID" FROM public."VE_DIEN_TU" WHERE "KhuVucID" = 998202 AND "ThuTu" = 2) AS ga2;
GRANT SELECT ON ids TO authenticated, anon;

-- [4] QR chua mo (show con 10 ngay, mac dinh mo truoc 48h)
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000011');
SELECT throws_ok($$ SELECT public.lay_khoa_qr((SELECT ghe FROM ids), 'device-aaaa-aaaa-aaaa') $$, 'P0001', 'QR_CHUA_MO',
  'Chua toi gio mo QR -> QR_CHUA_MO (chong chup ma ban som)');
-- [5] BTC doi cau hinh: mo QR truoc 30 ngay
SELECT pg_temp.la('88881111-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'cfg', public.luu_cau_hinh_ve_dong(998201, '{"soGioMoQr":720,"yeuCauDinhDanh":"TAI_CONG"}');
SELECT pg_temp.la('88881111-8888-4888-8888-000000000011');
INSERT INTO r SELECT 'k1', public.lay_khoa_qr((SELECT ghe FROM ids), 'device-aaaa-aaaa-aaaa');
SELECT throws_ok($$ SELECT public.lay_khoa_qr((SELECT ghe FROM ids), 'device-bbbb-bbbb-bbbb') $$, 'P0001', 'VE_DA_GAN_THIET_BI_KHAC',
  'Ve da gan may 1: may thu 2 lay khoa bi tu choi');
RESET ROLE;
SELECT ok((SELECT res->>'khoa' FROM r WHERE step='k1') = encode((SELECT "KhoaBiMat" FROM public."VE_DIEN_TU" WHERE "VeID" = (SELECT ghe FROM ids)), 'base64')
          AND (SELECT (res->>'chuKyGiay')::int FROM r WHERE step='k1') = 30,
  'Sau khi mo: chu ve lay duoc khoa (base64) va chu ky 30s');

-- [7] nguoi khac khong lay duoc khoa
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000012');
SELECT throws_ok($$ SELECT public.lay_khoa_qr((SELECT ghe FROM ids), 'device-cccc-cccc-cccc') $$, 'P0002', 'KHONG_TIM_THAY_VE',
  'Nguoi khong so huu khong lay duoc khoa');
RESET ROLE;

-- Quet cong: tao ma truoc (doc khoa bang postgres), roi nhan vien quet.
INSERT INTO r SELECT 'tok_ok', to_jsonb(pg_temp.qr((SELECT ghe FROM ids)));
INSERT INTO r SELECT 'tok_old', to_jsonb(pg_temp.qr((SELECT ga1 FROM ids), -4));
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'q1', public.quet_ve(998201, (SELECT res #>> '{}' FROM r WHERE step='tok_ok'), 'VAO_CONG', 'Cong A');
INSERT INTO r SELECT 'q2', public.quet_ve(998201, (SELECT res #>> '{}' FROM r WHERE step='tok_ok'), 'VAO_CONG', 'Cong B');
INSERT INTO r SELECT 'q3', public.quet_ve(998201, (SELECT res #>> '{}' FROM r WHERE step='tok_old'), 'VAO_CONG', 'Cong A');
INSERT INTO r SELECT 'q4', public.quet_ve(998201, 'ET1.' || (SELECT ga2 FROM ids) || '.1.' || floor(extract(epoch FROM now())/30)::bigint || '.00000000000000000000', 'VAO_CONG', 'Cong A');
INSERT INTO r SELECT 'q5', public.quet_ve(998201, 'khong-phai-ma', 'VAO_CONG', 'Cong A');
RESET ROLE;
-- [8-12]
SELECT is((SELECT res->>'ketQua' FROM r WHERE step='q1'), 'HOP_LE', 'Ma dung cua so hien tai -> HOP_LE');
SELECT ok((SELECT (res->>'kiemTraDinhDanh')::boolean AND res->>'tenChuSoHuu' = 'Nguyen Van A' FROM r WHERE step='q1'),
  'YeuCauDinhDanh=TAI_CONG: tra ho ten de doi chieu CCCD bang mat (khong luu so CCCD)');
SELECT is((SELECT res->>'ketQua' FROM r WHERE step='q2'), 'DA_SU_DUNG', 'Quet lai cung ve o cong khac -> DA_SU_DUNG');
SELECT is((SELECT res->>'ketQua' FROM r WHERE step='q3'), 'HET_HAN', 'Ma cua 2 phut truoc (anh chup man hinh) -> HET_HAN');
SELECT ok((SELECT res->>'ketQua' FROM r WHERE step='q4') = 'SAI_CHU_KY' AND (SELECT res->>'ketQua' FROM r WHERE step='q5') = 'SAI_DINH_DANG',
  'Ma gia chu ky -> SAI_CHU_KY; chuoi rac -> SAI_DINH_DANG; khong nem loi');
-- [13]
SELECT is((SELECT count(*)::int FROM public."LUOT_QUET_VE" WHERE "SuKienID" = 998201), 5, 'Moi lan quet (ke ca sai) deu ghi nhat ky');

-- [14] nguoi mua khong duoc quet ve
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000011');
SELECT throws_ok($$ SELECT public.quet_ve(998201, 'x', 'VAO_CONG') $$, '42501', 'KHONG_CO_QUYEN', 'Chi thanh vien BTC duoc quet ve');

-- Chuyen nhuong ga1 tu A sang B (rui ro thap -> CHO_NHAN)
INSERT INTO r SELECT 'tok_ga1_v1', to_jsonb('placeholder'::text);
INSERT INTO r SELECT 'c1', public.tao_chuyen_nhuong((SELECT ga1 FROM ids), 'H5-B@example.com');
RESET ROLE;
UPDATE r SET res = to_jsonb(pg_temp.qr((SELECT ga1 FROM ids))) WHERE step = 'tok_ga1_v1';
-- [15-16]
SELECT is((SELECT res->>'trangThai' FROM r WHERE step='c1'), 'CHO_NHAN', 'Tai khoan lau nam, it ve -> AI cho qua thang (CHO_NHAN)');
SELECT is((SELECT "TrangThai" FROM public."VE_DIEN_TU" WHERE "VeID" = (SELECT ga1 FROM ids)), 'DANG_CHUYEN', 'Ve dang chuyen bi khoa');
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'q6', public.quet_ve(998201, (SELECT res #>> '{}' FROM r WHERE step='tok_ga1_v1'), 'VAO_CONG', 'Cong A');
SELECT pg_temp.la('88881111-8888-4888-8888-000000000012');
INSERT INTO r SELECT 'n1', public.nhan_chuyen_nhuong((SELECT (res->>'chuyenNhuongId')::uuid FROM r WHERE step='c1'));
SELECT pg_temp.la('88881111-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'q7', public.quet_ve(998201, (SELECT res #>> '{}' FROM r WHERE step='tok_ga1_v1'), 'VAO_CONG', 'Cong A');
RESET ROLE;
-- [17-20]
SELECT is((SELECT res->>'ketQua' FROM r WHERE step='q6'), 'VE_DANG_KHOA', 'Dang chuyen nhuong: QR khong vao cong duoc');
SELECT ok((SELECT "ChuSoHuuID" = '88881111-8888-4888-8888-000000000012' AND "PhienBanKhoa" = 2 AND "TrangThai" = 'CON_HIEU_LUC' AND "SoLanChuyen" = 1
           FROM public."VE_DIEN_TU" WHERE "VeID" = (SELECT ga1 FROM ids)),
  'B nhan ve: doi chu, xoay khoa (phien ban 2), dem 1 lan chuyen');
SELECT is((SELECT res->>'ketQua' FROM r WHERE step='q7'), 'PHIEN_BAN_CU', 'QR cu cua A sau khi da chuyen -> PHIEN_BAN_CU (chong ban 1 ve cho nhieu nguoi)');
SELECT ok((SELECT res->'veNghiBanTrung' @> to_jsonb(ARRAY[(SELECT ga1 FROM ids)]) FROM (SELECT public.bao_cao_ve_dong(998201) AS res) x),
  'Bao cao BTC liet ke ve nghi ban trung');

-- [21] AI vuot nguong -> CHO_XAC_MINH, can OTP
UPDATE public."MO_HINH_AI" SET "NguongCanhBao" = 0.001 WHERE "MaMoHinh" = 'RUI_RO_CHUYEN_NHUONG' AND "KichHoat";
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000011');
INSERT INTO r SELECT 'c2', public.tao_chuyen_nhuong((SELECT ga2 FROM ids), 'h5-c@example.com');
SELECT is((SELECT res->>'trangThai' FROM r WHERE step='c2'), 'CHO_XAC_MINH', 'Diem rui ro vuot nguong -> CHO_XAC_MINH, khong chan thang');
-- [22]
SELECT throws_ok($$ SELECT public.xac_minh_chuyen_nhuong((SELECT (res->>'chuyenNhuongId')::uuid FROM r WHERE step='c2')) $$, '42501', 'CAN_XAC_MINH_OTP',
  'Chua co OTP moi -> CAN_XAC_MINH_OTP');
SELECT set_config('request.jwt.claims', json_build_object('sub','88881111-8888-4888-8888-000000000011','role','authenticated',
  'amr', json_build_array(json_build_object('method','otp','timestamp', extract(epoch from now())::bigint - 5)))::text, true);
INSERT INTO r SELECT 'v2', public.xac_minh_chuyen_nhuong((SELECT (res->>'chuyenNhuongId')::uuid FROM r WHERE step='c2'));
-- [23]
SELECT is((SELECT res->>'trangThai' FROM r WHERE step='v2'), 'CHO_NHAN', 'Co OTP trong 24h -> mo khoa sang CHO_NHAN');
INSERT INTO r SELECT 'hc2', public.huy_chuyen_nhuong((SELECT (res->>'chuyenNhuongId')::uuid FROM r WHERE step='c2'));
RESET ROLE;
SELECT is((SELECT "TrangThai" FROM public."VE_DIEN_TU" WHERE "VeID" = (SELECT ga2 FROM ids)), 'CON_HIEU_LUC', 'Huy chuyen nhuong -> ve tro lai binh thuong');

-- Ban lai <= gia goc + hang cho
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000011');
-- [25]
SELECT throws_ok($$ SELECT public.dang_ban_lai((SELECT ga2 FROM ids), 600000) $$, 'P0001', 'GIA_BAN_VUOT_GIA_GOC',
  'Ban lai cao hon gia goc 500k -> bi tu choi');
SELECT pg_temp.la('88881111-8888-4888-8888-000000000013');
INSERT INTO r SELECT 'w_c', public.vao_hang_cho_ban_lai(998202);
SELECT pg_temp.la('88881111-8888-4888-8888-000000000014');
INSERT INTO r SELECT 'w_d', public.vao_hang_cho_ban_lai(998202);
SELECT pg_temp.la('88881111-8888-4888-8888-000000000011');
INSERT INTO r SELECT 'tin', public.dang_ban_lai((SELECT ga2 FROM ids), 500000);
RESET ROLE;
-- [26-27]
SELECT ok((SELECT res->>'trangThai' = 'DA_GHEP' AND (res->>'phiNenTang')::numeric = 25000 AND (res->>'tienNguoiBanNhan')::numeric = 475000 FROM r WHERE step='tin'),
  'Dang ban 500k: ghep ngay voi nguoi dau hang cho; phi 5% tru vao nguoi ban (nguoi mua tra dung 500k)');
SELECT is((SELECT "NguoiMuaID" FROM public."TIN_BAN_LAI" WHERE "TinID" = (SELECT (res->>'tinId')::uuid FROM r WHERE step='tin')),
  '88881111-8888-4888-8888-000000000013'::uuid, 'FIFO: C vao hang cho truoc D nen duoc ghep');
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000014');
-- [28]
SELECT throws_ok($$ SELECT public.mua_ve_ban_lai((SELECT (res->>'tinId')::uuid FROM r WHERE step='tin')) $$, 'P0001', 'TIN_DANG_GIU_CHO_NGUOI_KHAC',
  'D khong cuop duoc tin dang giu cho C (bot khong ban tia duoc)');
SELECT pg_temp.la('88881111-8888-4888-8888-000000000013');
INSERT INTO r SELECT 'mua', public.mua_ve_ban_lai((SELECT (res->>'tinId')::uuid FROM r WHERE step='tin'));
RESET ROLE;
-- [29]
SELECT ok((SELECT "ChuSoHuuID" = '88881111-8888-4888-8888-000000000013' AND "PhienBanKhoa" = 2 AND "TrangThai" = 'CON_HIEU_LUC'
           FROM public."VE_DIEN_TU" WHERE "VeID" = (SELECT ga2 FROM ids))
          AND (SELECT "TrangThai" FROM public."HANG_CHO_BAN_LAI" WHERE "NguoiDungID" = '88881111-8888-4888-8888-000000000013' AND "KhuVucID" = 998202) = 'DA_MUA',
  'C mua xong: doi chu + xoay khoa; hang cho cua C = DA_MUA');

-- [30] han muc: B dang co 1 ve; dat han muc 1 -> khong vao hang cho duoc nua
SELECT pg_temp.la('88881111-8888-4888-8888-000000000001');
UPDATE public."CAU_HINH_SU_KIEN" SET "SoVeToiDaMoiDon" = 1 WHERE "SuKienID" = 998201;
SET LOCAL ROLE authenticated;
SELECT pg_temp.la('88881111-8888-4888-8888-000000000012');
SELECT throws_ok($$ SELECT public.vao_hang_cho_ban_lai(998202) $$, 'P0001', 'VUOT_HAN_MUC_VE',
  'Han muc ve/tai khoan ap dung ca cho ve mua lai (khong gom ve qua thi truong thu cap)');

-- [31-32] quyen
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('request.jwt.claim.sub', '', true);
SELECT throws_ok($$ SELECT public.ve_dien_tu_cua_toi() $$, '42501', NULL, 'anon khong goi duoc RPC ve dong');
RESET ROLE;
SELECT ok(NOT has_table_privilege('authenticated', 'public."VE_DIEN_TU"', 'SELECT')
          AND NOT has_table_privilege('anon', 'public."TIN_BAN_LAI"', 'SELECT')
          AND NOT has_function_privilege('authenticated', 'public._chu_ky_qr(uuid,integer,bigint,bytea)', 'EXECUTE')
          AND NOT has_function_privilege('authenticated', 'public.cham_diem_ai(text,jsonb)', 'EXECUTE'),
  'Client khong doc truc tiep bang ve/khoa, khong goi ham noi bo/AI');

SELECT * FROM finish();
ROLLBACK;
