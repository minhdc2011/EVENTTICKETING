-- pgTAP: Module A — gia tham chieu kNN, Revenue Planner, hop dong (1) lay_goi_y_khung_gia.
-- Migration duoc kiem: 20261202092000_huyen_module_a_ke_hoach_doanh_thu.sql
BEGIN;
SELECT plan(14);
-- Bo du lieu tham chieu dung chung (migration 20261204100000) trong giao dich nay: test tu tao du lieu rieng.
DELETE FROM public."GIA_THAM_CHIEU" WHERE "ToChucID" IS NULL;

CREATE FUNCTION pg_temp.la(p UUID) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p::text, true), set_config('request.jwt.claim.role', 'authenticated', true),
          set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
END $$;
GRANT EXECUTE ON FUNCTION pg_temp.la(UUID) TO authenticated;

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('88882222-8888-4888-8888-000000000001', 'authenticated', 'authenticated', 'ha-org@example.com'),
  ('88882222-8888-4888-8888-000000000011', 'authenticated', 'authenticated', 'ha-user@example.com') ON CONFLICT DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('88882222-8888-4888-8888-000000000001', 'HA Org', 'ORGANIZER'), ('88882222-8888-4888-8888-000000000011', 'HA User', 'USER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug") VALUES ('88882222-0000-4888-8888-0000000000a1', 'HA Org', 'ha-org') ON CONFLICT DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('88882222-0000-4888-8888-0000000000a1', '88882222-8888-4888-8888-000000000001', 'CHU_SO_HUU') ON CONFLICT DO NOTHING;
INSERT INTO public."SU_KIEN" ("SuKienID", "TenSuKien", "Slug", "ToChucID", "ThoiGianBatDau", "ThoiGianKetThuc",
  "ThoiGianMoBanVe", "DiaDiem", "TenSanVanDong", "SucChua", "TheLoai")
VALUES (998301, 'HA Concert', 'ha-concert', '88882222-0000-4888-8888-0000000000a1', now() + interval '60 days', now() + interval '61 days',
  now() + interval '7 days', 'Ha Noi', 'My Dinh', 20000, 'AM_NHAC');
INSERT INTO public."SUAT_DIEN" ("SuatDienID", "SuKienID", "Slug", "TenSuatDien", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "TrangThai")
VALUES (998301, 998301, 'ha-s1', 'HA Show', now() + interval '60 days', now() + interval '60 days 3 hours', now() + interval '7 days', 'SAP_MO_BAN');
INSERT INTO public."KHU_VUC" ("KhuVucID", "SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet", "MauSacHex", "TongSoGhe") VALUES
  (998301, 998301, 998301, 'HA_VIP', 'VIP',  'DUNG_STAND', 3000000, '#111111', 1000),
  (998302, 998301, 998301, 'HA_C1',  'CAT1', 'DUNG_STAND', 1500000, '#222222', 4000),
  (998303, 998301, 998301, 'HA_GA',  'GA',   'DUNG_STAND',  800000, '#333333', 10000);

CREATE TEMP TABLE r (step TEXT PRIMARY KEY, res JSONB) ON COMMIT DROP;
GRANT SELECT, INSERT ON r TO authenticated;

-- [1] chua co ke hoach, chua co du lieu thi truong -> rong (hanh vi Sprint 2)
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88882222-8888-4888-8888-000000000001');
SELECT is((SELECT count(*)::int FROM public.lay_goi_y_khung_gia(998301)), 0, 'Khong ke hoach + khong du lieu thi truong -> hop dong (1) tra rong');
RESET ROLE;

-- Du lieu thi truong mau (nguon bat buoc). 8 dong am nhac + 1 dong the thao (xa).
INSERT INTO public."GIA_THAM_CHIEU" ("ToChucID", "TenSuKien", "TheLoai", "ThanhPho", "SucChua", "HangNgheSi", "TenHangVe", "ViTriHangVe", "GiaVe", "TyLeLapDay", "NgayDienRa", "NguonURL") VALUES
  (NULL, 'Show A', 'AM_NHAC', 'Ha Noi', 20000, 3, 'VIP',  1.0, 3200000, 0.95, current_date - 200, 'https://example.vn/a'),
  (NULL, 'Show A', 'AM_NHAC', 'Ha Noi', 20000, 3, 'CAT1', 0.5, 1600000, 0.90, current_date - 200, 'https://example.vn/a'),
  (NULL, 'Show A', 'AM_NHAC', 'Ha Noi', 20000, 3, 'GA',   0.0,  700000, 0.85, current_date - 200, 'https://example.vn/a'),
  (NULL, 'Show B', 'AM_NHAC', 'TP HCM', 30000, 4, 'VIP',  1.0, 4000000, 1.00, current_date - 100, 'https://example.vn/b'),
  (NULL, 'Show B', 'AM_NHAC', 'TP HCM', 30000, 4, 'CAT1', 0.5, 2000000, 0.95, current_date - 100, 'https://example.vn/b'),
  (NULL, 'Show B', 'AM_NHAC', 'TP HCM', 30000, 4, 'GA',   0.0,  900000, 0.90, current_date - 100, 'https://example.vn/b'),
  (NULL, 'Show C', 'AM_NHAC', 'Ha Noi', 15000, 3, 'VIP',  1.0, 2500000, 0.80, current_date - 400, 'https://example.vn/c'),
  (NULL, 'Show C', 'AM_NHAC', 'Ha Noi', 15000, 3, 'GA',   0.0,  600000, 0.70, current_date - 400, 'https://example.vn/c'),
  (NULL, 'Tran bong', 'THE_THAO', 'Da Nang', 40000, 5, 'VIP', 1.0, 9000000, 1.00, current_date - 900, 'https://example.vn/d');

SET LOCAL ROLE authenticated; SELECT pg_temp.la('88882222-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'tc_vip', public.tinh_gia_tham_chieu(998301, 5);
INSERT INTO r SELECT 'tc_ga', public.tinh_gia_tham_chieu(998303, 5);
RESET ROLE;
-- [2-4]
SELECT ok((SELECT (res->>'viTriHang')::numeric = 1 FROM r WHERE step='tc_vip') AND (SELECT (res->>'viTriHang')::numeric = 0 FROM r WHERE step='tc_ga'),
  'Vi tri hang ve suy tu thu tu gia trong suat: VIP = 1, GA = 0');
SELECT ok((SELECT (res->>'soMau')::int = 5 AND (res->>'p25')::numeric <= (res->>'p50')::numeric AND (res->>'p50')::numeric <= (res->>'p75')::numeric
           AND (res->>'p50')::numeric BETWEEN 2500000 AND 4000000 FROM r WHERE step='tc_vip'),
  'kNN cho VIP: 5 lang gieng, P25 <= P50 <= P75, P50 nam trong dai gia VIP');
SELECT ok(NOT EXISTS (SELECT 1 FROM r, jsonb_array_elements(res->'langGieng') g WHERE step='tc_vip' AND g->>'ten' = 'Tran bong')
          AND (SELECT res->'langGieng'->0->>'nguon' FROM r WHERE step='tc_vip') LIKE 'https://%',
  'Su kien the thao 40k cho (xa) khong lot vao lang gieng; moi lang gieng co nguon');

-- [5] nguoi dung thuong khong luu ke hoach
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88882222-8888-4888-8888-000000000011');
SELECT throws_ok($$ SELECT public.luu_ke_hoach_doanh_thu(998301, '{"chiPhiCoDinh": 1}') $$, '42501', 'KHONG_CO_QUYEN', 'USER khong luu duoc ke hoach');
SELECT pg_temp.la('88882222-8888-4888-8888-000000000001');
INSERT INTO r SELECT 'kh', public.luu_ke_hoach_doanh_thu(998301,
  '{"chiPhiCoDinh": 8000000000, "chiPhiBienDoiMoiVe": 50000, "phiNenTangPhanTram": 5, "loiNhuanMucTieu": 2000000000, "hangNgheSi": 3}');
INSERT INTO r SELECT 'kb', public.tinh_kich_ban_doanh_thu(998301);
INSERT INTO r SELECT 'gy', COALESCE(jsonb_agg(to_jsonb(g)), '[]') FROM public.lay_goi_y_khung_gia(998301) g;
RESET ROLE;
-- [6] s* = F / sum N (p(1-f) - c)
SELECT is((SELECT (res->>'tyLeHoaVon')::numeric FROM r WHERE step='kb'),
  round(8000000000 / (1000 * (3000000 * 0.95 - 50000) + 4000 * (1500000 * 0.95 - 50000) + 10000 * (800000 * 0.95 - 50000))::numeric, 4),
  'Ty le lap day hoa von dung cong thuc F / sum N(p(1-f) - c)');
SELECT ok((SELECT (res->>'tyLeDatMucTieu')::numeric > (res->>'tyLeHoaVon')::numeric FROM r WHERE step='kb'),
  'Muc lap day dat loi nhuan muc tieu cao hon muc hoa von');
-- [8]
SELECT ok((SELECT (res->'kichBan'->0->>'loiNhuan')::numeric < (res->'kichBan'->1->>'loiNhuan')::numeric
            AND (res->'kichBan'->1->>'loiNhuan')::numeric <= (res->'kichBan'->2->>'loiNhuan')::numeric
            AND res->'kichBan'->0->>'kichBan' = 'BI_QUAN' FROM r WHERE step='kb'),
  '3 kich ban: bi quan < co so <= lac quan');
-- [9]
SELECT ok((SELECT bool_and((d->>'tyLeLapDayDuBao')::numeric BETWEEN 0.05 AND 1) FROM r, jsonb_array_elements(res->'khuVuc') d WHERE step='kb'),
  'Du bao lap day moi khu nam trong [0,05; 1]');
-- [10-11] hop dong (1)
SELECT is((SELECT jsonb_array_length(res) FROM r WHERE step='gy'), 3, 'Co ke hoach + du lieu: goi y cho ca 3 khu');
SELECT ok((SELECT bool_and((g->>'gia_san_goi_y')::numeric >= 1000
             AND (g->>'gia_san_goi_y')::numeric <= kv."GiaVeNiemYet" AND kv."GiaVeNiemYet" <= (g->>'gia_tran_goi_y')::numeric
             AND g->>'nguon' IN ('HOA_VON', 'THI_TRUONG'))
           FROM r, jsonb_array_elements(res) g JOIN public."KHU_VUC" kv ON kv."KhuVucID" = (g->>'khu_vuc_id')::int WHERE step='gy'),
  'Moi goi y thoa 0 < san <= gia goc <= tran (dung rang buoc QUY_TAC_GIA)');
-- [12] dung goi y luu QUY_TAC_GIA that qua RPC cua teammate
SET LOCAL ROLE authenticated; SELECT pg_temp.la('88882222-8888-4888-8888-000000000001');
SELECT lives_ok($$ SELECT public.luu_quy_tac_gia(g.khu_vuc_id, kv."GiaVeNiemYet", g.gia_san_goi_y, g.gia_tran_goi_y, 10000, 0.2, 0.3, 0.6, 1, 1, 1, TRUE)
                   FROM public.lay_goi_y_khung_gia(998301) g JOIN public."KHU_VUC" kv ON kv."KhuVucID" = g.khu_vuc_id $$,
  'Goi y dua thang vao luu_quy_tac_gia (Sprint 2) khong vi pham rang buoc');
-- [13] chi phi qua lon -> canh bao, san bi day len bang gia (nguon HOA_VON)
INSERT INTO r SELECT 'kh2', public.luu_ke_hoach_doanh_thu(998301, '{"chiPhiCoDinh": 99000000000}');
INSERT INTO r SELECT 'kb2', public.tinh_kich_ban_doanh_thu(998301);
RESET ROLE;
SELECT ok((SELECT res->>'canhBao' = 'KHONG_THE_HOA_VON_KE_CA_BAN_HET' FROM r WHERE step='kb2')
          AND (SELECT bool_and(nguon = 'HOA_VON') FROM public.lay_goi_y_khung_gia(998301)) IS NOT FALSE,
  'Chi phi co dinh vuot doanh thu toi da -> canh bao KHONG_THE_HOA_VON_KE_CA_BAN_HET');
-- [14]
SELECT ok(NOT has_function_privilege('anon', 'public.lay_goi_y_khung_gia(bigint)', 'EXECUTE')
          AND NOT has_table_privilege('authenticated', 'public."KE_HOACH_DOANH_THU"', 'SELECT')
          AND NOT has_function_privilege('authenticated', 'public._du_bao_suat(bigint)', 'EXECUTE'),
  'Quyen: anon khong goi RPC; client khong doc bang ke hoach / ham noi bo');

SELECT * FROM finish();
ROLLBACK;
