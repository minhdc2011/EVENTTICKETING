-- pgTAP: BTC chọn sơ đồ Super Concert và để hệ thống tự chia chỗ.
-- Kế hoạch hạng vé do src/domain/seatMapPlan.js sinh ra cho tổng 1.000 vé, giá hạng rẻ nhất 800.000 đ.
-- Kiểm: lưu một lần tạo đúng 6 khu có mã trùng sơ đồ SVG, ghế ngồi sinh đủ số lượng, khu đứng không có ghế.
BEGIN;
SELECT plan(11);

INSERT INTO auth.users (id, aud, role, email) VALUES
  ('99990000-9999-4999-9999-000000000001', 'authenticated', 'authenticated', 'sodo-owner@example.com')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan") VALUES
  ('99990000-9999-4999-9999-000000000001', 'So Do Owner', 'ORGANIZER')
ON CONFLICT ("NguoiDungID") DO UPDATE SET "LoaiTaiKhoan" = EXCLUDED."LoaiTaiKhoan";
INSERT INTO public."TO_CHUC" ("ToChucID", "TenToChuc", "Slug")
VALUES ('99990000-0000-4999-9999-0000000000a1', 'So Do Org', 'so-do-org') ON CONFLICT ("ToChucID") DO NOTHING;
INSERT INTO public."THANH_VIEN_TO_CHUC" ("ToChucID", "NguoiDungID", "VaiTro")
VALUES ('99990000-0000-4999-9999-0000000000a1', '99990000-9999-4999-9999-000000000001', 'CHU_SO_HUU')
ON CONFLICT DO NOTHING;

SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claim.sub" = '99990000-9999-4999-9999-000000000001';

SELECT set_config(
  'app.sodo_event_id',
  (public.luu_su_kien_toan_dien(jsonb_build_object(
    'organizationId', '99990000-0000-4999-9999-0000000000a1',
    'name', 'So Do Super Concert Test',
    'slug', 'so-do-super-concert-test',
    'category', 'AM_NHAC',
    'locationMode', 'OFFLINE',
    'venueName', 'SVD Test',
    'address', 'Hà Nội',
    'seatingMapUrl', '/maps/super-concert-stadium.svg',
    'shows', jsonb_build_array(jsonb_build_object(
      'slug', 'dem-1',
      'name', 'Đêm 1',
      'startsAt', (NOW() + INTERVAL '10 days')::text,
      'endsAt', (NOW() + INTERVAL '10 days 3 hours')::text,
      'saleStartsAt', (NOW() + INTERVAL '1 day')::text,
      'saleEndsAt', (NOW() + INTERVAL '9 days')::text,
      'ticketTiers', jsonb_build_array(
        jsonb_build_object('code', 'VVIP_DIAMOND',   'name', 'VVIP Diamond Lounge',      'price', 4500000, 'capacity', 15,  'type', 'GHE_NGOI'),
        jsonb_build_object('code', 'VIP_PLATINUM_1', 'name', 'VIP Platinum',             'price', 3500000, 'capacity', 46,  'type', 'GHE_NGOI'),
        jsonb_build_object('code', 'GA_STAND_1',     'name', 'GA Fanzone Standing',      'price', 2200000, 'capacity', 152, 'type', 'DUNG_STAND'),
        jsonb_build_object('code', 'ZONE_A_T1',      'name', 'Khán đài A Tầng 1',        'price', 1500000, 'capacity', 242, 'type', 'GHE_NGOI'),
        jsonb_build_object('code', 'ZONE_B_T2',      'name', 'Khán đài B Tầng 2',        'price', 1200000, 'capacity', 303, 'type', 'GHE_NGOI'),
        jsonb_build_object('code', 'ZONE_CD_UP',     'name', 'Khán đài C-D Tầng cao',    'price', 800000,  'capacity', 242, 'type', 'GHE_NGOI')
      )
    ))
  ))->>'eventId'),
  true
);
RESET ROLE;

SELECT is(
  (SELECT "SoDoTongQuanURL" FROM public."SU_KIEN" WHERE "SuKienID" = current_setting('app.sodo_event_id')::int),
  '/maps/super-concert-stadium.svg',
  'sơ đồ Super Concert được lưu vào sự kiện'
);
SELECT is(
  (SELECT COUNT(*)::int FROM public."KHU_VUC" WHERE "SuKienID" = current_setting('app.sodo_event_id')::int),
  6,
  'sáu khu được tạo'
);
SELECT is(
  (SELECT array_agg("MaKhuVuc" ORDER BY "MaKhuVuc") FROM public."KHU_VUC" WHERE "SuKienID" = current_setting('app.sodo_event_id')::int),
  ARRAY['GA_STAND_1','VIP_PLATINUM_1','VVIP_DIAMOND','ZONE_A_T1','ZONE_B_T2','ZONE_CD_UP']::varchar[],
  'mã khu trùng data-zone-code trong sơ đồ SVG'
);
SELECT is((SELECT "LoaiKhuVuc" FROM public."KHU_VUC" WHERE "SuKienID" = current_setting('app.sodo_event_id')::int AND "MaKhuVuc" = 'GA_STAND_1'),
  'DUNG_STAND', 'GA_STAND_1 là khu đứng');
SELECT is((SELECT "LoaiKhuVuc" FROM public."KHU_VUC" WHERE "SuKienID" = current_setting('app.sodo_event_id')::int AND "MaKhuVuc" = 'ZONE_B_T2'),
  'GHE_NGOI', 'ZONE_B_T2 là khu ghế ngồi');

SELECT is(
  (SELECT COUNT(*)::int FROM public."GHE" g JOIN public."KHU_VUC" kv ON kv."KhuVucID" = g."KhuVucID"
   WHERE kv."SuKienID" = current_setting('app.sodo_event_id')::int AND kv."MaKhuVuc" = 'ZONE_B_T2'),
  303, 'khu B có đúng 303 ghế');
SELECT is(
  (SELECT COUNT(*)::int FROM public."GHE" g JOIN public."KHU_VUC" kv ON kv."KhuVucID" = g."KhuVucID"
   WHERE kv."SuKienID" = current_setting('app.sodo_event_id')::int AND kv."MaKhuVuc" = 'VVIP_DIAMOND'),
  15, 'VVIP có đúng 15 ghế');
SELECT is(
  (SELECT COUNT(*)::int FROM public."GHE" g JOIN public."KHU_VUC" kv ON kv."KhuVucID" = g."KhuVucID"
   WHERE kv."SuKienID" = current_setting('app.sodo_event_id')::int AND kv."MaKhuVuc" = 'GA_STAND_1'),
  0, 'khu đứng không có ghế');
SELECT is(
  (SELECT COUNT(*)::int FROM public."GHE" g JOIN public."KHU_VUC" kv ON kv."KhuVucID" = g."KhuVucID"
   WHERE kv."SuKienID" = current_setting('app.sodo_event_id')::int),
  848, 'tổng ghế ngồi = 15 + 46 + 242 + 303 + 242');
SELECT is(
  (SELECT SUM("TongSoGhe")::int FROM public."KHU_VUC" WHERE "SuKienID" = current_setting('app.sodo_event_id')::int),
  1000, 'tổng sức chứa các khu bằng số vé BTC nhập');
SELECT is(
  (SELECT COUNT(*)::int FROM public."GHE" g JOIN public."KHU_VUC" kv ON kv."KhuVucID" = g."KhuVucID"
   WHERE kv."SuKienID" = current_setting('app.sodo_event_id')::int AND g."TrangThai" <> 'TRONG'),
  0, 'mọi ghế sinh ra đều ở trạng thái TRONG');

SELECT * FROM finish();
ROLLBACK;
