-- Huyen / Module A: du lieu gia tham chieu dung chung (ToChucID = NULL) de demo kNN gia thi truong.
--
-- Gia ve chinh thuc (gia goc, khong phai gia phe ve) cua 7 concert tai Ha Noi va TP.HCM, moi dong co link nguon
-- (bao chi / trang tong hop gia ve). ViTriHangVe tinh tu thu hang gia trong cung su kien: 0 = re nhat, 1 = dat nhat.
-- SucChua: so khan gia / suc chua theo bai bao duoc dan (Ha Anh Tuan: suc chua san khau chinh Rap Xiec Phu Tho).
-- TyLeLapDay = 1 khi bai bao xac nhan ban het ve; con lai de NULL (khong doan).
-- Chay lai an toan: chi them dong chua co (theo TenSuKien + TenHangVe, ToChucID NULL).

WITH su_kien (ten, the_loai, thanh_pho, suc_chua, hang, ngay, lap_day, nguon_suc_chua) AS (
  VALUES
    ('BLACKPINK World Tour [BORN PINK] Hà Nội',       'AM_NHAC', 'Hà Nội',      40000, 5, DATE '2023-07-29', NULL::NUMERIC, 'https://vnexpress.net/concert-big-bang-chay-ve-5110090.html'),
    ('G-DRAGON 2025 World Tour [Übermensch] Hà Nội',  'AM_NHAC', 'Hà Nội',      50000, 5, DATE '2025-11-08', NULL,          'https://vnexpress.net/concert-big-bang-chay-ve-5110090.html'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội',           'AM_NHAC', 'Hà Nội',      40000, 5, DATE '2026-10-24', 1.0,           'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3',              'AM_NHAC', 'Hà Nội',      40000, 4, DATE '2026-11-14', 1.0,           'https://vietbao.vn/cuoc-dua-concert-nong-dinh-diem-610497.html'),
    ('Mỹ Tâm - See The Light Day 2',                  'AM_NHAC', 'Hồ Chí Minh', 10000, 4, DATE '2026-11-21', 1.0,           'https://tienphong.vn/my-tam-ban-het-sach-10000-ve-trong-5-phut-post1885524.tpo'),
    ('Hà Anh Tuấn - Circus of Friends',               'AM_NHAC', 'Hồ Chí Minh',  2000, 4, DATE '2026-12-17', NULL,          'https://baovanhoa.vn/van-hoa/tphcm-moi-tham-quan-rap-xiec-va-bieu-dien-da-nang-phu-tho-219961.html'),
    ('Tùng Dương - Bay Về Phía Mặt Trời',             'AM_NHAC', 'Hà Nội',      40000, 4, DATE '2026-12-19', NULL,          'https://tienphong.vn/cuoc-dua-concert-nong-dinh-diem-post1883275.tpo')
),
hang_ve (ten, hang_ve, gia, nguon) AS (
  VALUES
    -- BLACKPINK: VIP 9,8tr ... CAT 5 1,2tr
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'VIP (ngồi)',      9800000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'Platinum (ngồi)', 7800000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'CAT 1 (ngồi)',    6800000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'CAT 1 (đứng)',    5800000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'CAT 2 (ngồi)',    5800000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'CAT 3 (ngồi)',    3800000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'CAT 4 (ngồi)',    1800000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    ('BLACKPINK World Tour [BORN PINK] Hà Nội', 'CAT 5 (ngồi)',    1200000, 'https://hoanghamobile.com/tin-tuc/hot-ve-concert-blackpink-se-duoc-mo-ban-hom-nay/'),
    -- G-DRAGON (8Wonder Ocean City): VVIP 8tr, VIP 7,3tr, GA 2 3,8tr, GA 1 3,3tr; thap nhat 2tr
    ('G-DRAGON 2025 World Tour [Übermensch] Hà Nội', 'VVIP (ngồi)',    8000000, 'https://tienphong.vn/danh-gia-cac-khu-tai-concert-g-dragon-ngoai-hang-vvip-dau-la-khu-vuc-ngon-nhi-post1783697.html'),
    ('G-DRAGON 2025 World Tour [Übermensch] Hà Nội', 'VIP (ngồi)',     7300000, 'https://tienphong.vn/danh-gia-cac-khu-tai-concert-g-dragon-ngoai-hang-vvip-dau-la-khu-vuc-ngon-nhi-post1783697.html'),
    ('G-DRAGON 2025 World Tour [Übermensch] Hà Nội', 'GA 2 (đứng)',    3800000, 'https://tienphong.vn/danh-gia-cac-khu-tai-concert-g-dragon-ngoai-hang-vvip-dau-la-khu-vuc-ngon-nhi-post1783697.html'),
    ('G-DRAGON 2025 World Tour [Übermensch] Hà Nội', 'GA 1 (đứng)',    3300000, 'https://tienphong.vn/danh-gia-cac-khu-tai-concert-g-dragon-ngoai-hang-vvip-dau-la-khu-vuc-ngon-nhi-post1783697.html'),
    ('G-DRAGON 2025 World Tour [Übermensch] Hà Nội', 'Hạng thấp nhất', 2000000, 'https://tuoitre.vn/hanh-trinh-cam-xuc-doc-ban-cung-g-dragon-2025-world-tour-bermensch-tai-8wonder-ocean-city-20251006142427611.htm'),
    -- BIGBANG (My Dinh): 10 hang 1tr .. 10,5tr
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'Ultimate VIP Package', 10500000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'Diamond VIP Package',   9800000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'Gold VIP Package',      8500000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'Premium Seating',       7500000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'CAT 1',                 6500000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'CAT 2',                 5500000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'Standing Zone',         4500000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'CAT 3',                 3500000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'CAT 4',                 2000000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    ('BIGBANG World Tour XX:COSMOS Hà Nội', 'CAT 5 Restricted View', 1000000, 'https://cafef.vn/co-gi-dac-biet-trong-2-dem-dien-cua-bigbang-tai-ha-noi-18826101914534641.chn'),
    -- Tinh Ha "Say Hi" dem 3 (VEC Dong Anh): 9 hang 0,8tr .. 10tr
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'SKY LOUNGE',      10000000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'SVIP A & B',       5000000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'VIP A & B',        4000000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'FANZONE A & B (đứng)', 2500000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'CAT 1A & 1B',      2500000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'CAT 2A & 2B',      1800000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'CAT 3A & 3B',      1500000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'GA 1A & 1B (đứng)', 1100000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    ('Tinh Hà "Say Hi" Concert - Đêm 3', 'GA 2A & 2B (đứng)',  800000, 'https://www.finhay.com.vn/tinh-ha-say-hi-concert-dem-3-dem-4'),
    -- My Tam See The Light Day 2 (Van Phuc): 6 hang 1,5tr .. 4,6tr
    ('Mỹ Tâm - See The Light Day 2', 'SVIP (ngồi)',     4600000, 'https://tienphong.vn/my-tam-ban-het-sach-10000-ve-trong-5-phut-post1885524.tpo'),
    ('Mỹ Tâm - See The Light Day 2', 'Ngồi 4,0 triệu',  4000000, 'https://tienphong.vn/my-tam-ban-het-sach-10000-ve-trong-5-phut-post1885524.tpo'),
    ('Mỹ Tâm - See The Light Day 2', 'Ngồi 3,4 triệu',  3400000, 'https://tienphong.vn/my-tam-ban-het-sach-10000-ve-trong-5-phut-post1885524.tpo'),
    ('Mỹ Tâm - See The Light Day 2', 'Ngồi 2,7 triệu',  2700000, 'https://tienphong.vn/my-tam-ban-het-sach-10000-ve-trong-5-phut-post1885524.tpo'),
    ('Mỹ Tâm - See The Light Day 2', 'Fanzone (đứng)',  2500000, 'https://tienphong.vn/my-tam-ban-het-sach-10000-ve-trong-5-phut-post1885524.tpo'),
    ('Mỹ Tâm - See The Light Day 2', 'Đứng',            1500000, 'https://tienphong.vn/my-tam-ban-het-sach-10000-ve-trong-5-phut-post1885524.tpo'),
    -- Ha Anh Tuan Circus of Friends (Rap Xiec Phu Tho): 6 hang 1,2tr .. 5,2tr
    ('Hà Anh Tuấn - Circus of Friends', 'HAT20',     5200000, 'https://cafef.vn/cai-gia-cua-ca-si-ha-anh-tuan-18826110111141311.chn'),
    ('Hà Anh Tuấn - Circus of Friends', 'Soulmate',  4000000, 'https://cafef.vn/cai-gia-cua-ca-si-ha-anh-tuan-18826110111141311.chn'),
    ('Hà Anh Tuấn - Circus of Friends', 'Buddy',     3000000, 'https://cafef.vn/cai-gia-cua-ca-si-ha-anh-tuan-18826110111141311.chn'),
    ('Hà Anh Tuấn - Circus of Friends', 'Companion', 2500000, 'https://cafef.vn/cai-gia-cua-ca-si-ha-anh-tuan-18826110111141311.chn'),
    ('Hà Anh Tuấn - Circus of Friends', 'Friend',    1800000, 'https://cafef.vn/cai-gia-cua-ca-si-ha-anh-tuan-18826110111141311.chn'),
    ('Hà Anh Tuấn - Circus of Friends', 'Fellow',    1200000, 'https://cafef.vn/cai-gia-cua-ca-si-ha-anh-tuan-18826110111141311.chn'),
    -- Tung Duong Bay Ve Phia Mat Troi (My Dinh): 11 hang 1,3tr .. 12tr
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'SKYBOX: Phượng Hoàng',   12000000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'SVIP: Mặt Trời',          6000000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'VVIP: Trời và Đất',       5000000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'VIP Gold: Tái Sinh',      4200000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'Đầm Sâu',                 3500000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'Ánh Sáng',                3000000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'Khán Piêu (đứng)',        2800000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'Quê Nhà',                 1900000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'Human',                   1600000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'Mây (đứng)',              1500000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn'),
    ('Tùng Dương - Bay Về Phía Mặt Trời', 'Con Cò',                  1300000, 'https://cafef.vn/cai-gia-cua-tung-duong-188261020155121451.chn')
),
du_lieu AS (
  SELECT sk.*, hv.hang_ve, hv.gia, hv.nguon,
         round(percent_rank() OVER (PARTITION BY sk.ten ORDER BY hv.gia)::NUMERIC, 3) AS vi_tri
  FROM hang_ve hv JOIN su_kien sk USING (ten)
)
INSERT INTO public."GIA_THAM_CHIEU"
  ("ToChucID", "TenSuKien", "TheLoai", "ThanhPho", "SucChua", "HangNgheSi", "TenHangVe", "ViTriHangVe",
   "GiaVe", "TyLeLapDay", "NgayDienRa", "NguonURL")
SELECT NULL, d.ten, d.the_loai, d.thanh_pho, d.suc_chua, d.hang, d.hang_ve, d.vi_tri, d.gia, d.lap_day, d.ngay, d.nguon
FROM du_lieu d
WHERE NOT EXISTS (
  SELECT 1 FROM public."GIA_THAM_CHIEU" g
  WHERE g."ToChucID" IS NULL AND g."TenSuKien" = d.ten AND g."TenHangVe" = d.hang_ve
);
