-- Huyen / Module A: bo sung 3 concert vao du lieu gia tham chieu dung chung (ToChucID = NULL), tong 10 concert.
--
-- Cung quy uoc voi 20261204100000: gia goc chinh thuc, moi dong co link nguon, ViTriHangVe = thu hang gia trong su kien
-- (0 re nhat, 1 dat nhat), TyLeLapDay = 1 chi khi bai bao xac nhan het ve. Chay lai an toan (khong nhan doi).
-- SucChua:
--   * Anh Trai Vuot Ngan Chong Gai 2026 Day 1: "gan 50.000 khan gia" (tienphong.vn post1886325).
--   * Hoang Thuy Linh Vietnamese Concert (Nha thi dau Phu Tho): bai nguon khong neu suc chua; dung 7.000 theo so khan gia
--     cua mot concert khac cung dia diem (tienphong.vn: "hon 7.000 khan gia" Phung Khanh Linh tai Nha thi dau Phu Tho).
--   * My Tam See The Light (My Dinh): khoang 40.000 khan gia theo BTC (tuoitre.vn).
-- My Tam See The Light Ha Noi: nguon chi cong bo 7 hang tu 1,5tr den 12tr va hang cao nhat la SeASoul Lounge, nen chi nap
-- 2 dau mut (khong doan 5 hang giua).

WITH su_kien (ten, the_loai, thanh_pho, suc_chua, hang, ngay, lap_day) AS (
  VALUES
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1',   'AM_NHAC', 'Hồ Chí Minh', 50000, 4, DATE '2026-10-17', 1.0::NUMERIC),
    ('Hoàng Thùy Linh - Vietnamese Concert',        'AM_NHAC', 'Hồ Chí Minh',  7000, 4, DATE '2023-09-29', NULL),
    ('Mỹ Tâm - See The Light (Hà Nội)',             'AM_NHAC', 'Hà Nội',      40000, 4, DATE '2025-12-13', NULL)
),
hang_ve (ten, hang_ve, gia, nguon) AS (
  VALUES
    -- Anh Trai Vuot Ngan Chong Gai 2026 Day 1 (The Global City, TP.HCM): 16 hang 1tr .. 10tr
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'S-VIP',                10000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Bạch Mã (đứng)',        4000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Hắc Mã (đứng)',         4000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Ngoại Ô',               3500000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Hỏa Tâm (đứng)',        3000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Vinh Quy',              3000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Hỏa Lửa',               2500000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Soạn Nhạc',             2500000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Hỏa Lệnh (đứng)',       2000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Lâm Mạnh',              2000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Mỹ Nam',                2000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Chiến Tướng (đứng)',    1500000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Điện Ảnh',              1500000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Hỏa Lộc',               1500000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Kỵ Sĩ (đứng)',          1000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    ('Anh Trai Vượt Ngàn Chông Gai 2026 - Day 1', 'Củi Lửa',               1000000, 'https://www.finhay.com.vn/concert-anh-trai-vuot-ngan-chong-gai-2026'),
    -- Hoang Thuy Linh Vietnamese Concert (Nha thi dau Phu Tho): 5 hang ban ra 1,5tr .. 3,9tr
    ('Hoàng Thùy Linh - Vietnamese Concert', 'SVIP - See Tình',                 3900000, 'https://voh.com.vn/show/concert-cua-hoang-thuy-linh-gia-ve-bo-xa-show-den-vau-btv134-493257.html'),
    ('Hoàng Thùy Linh - Vietnamese Concert', 'VIP - Gieo Quẻ',                  3500000, 'https://voh.com.vn/show/concert-cua-hoang-thuy-linh-gia-ve-bo-xa-show-den-vau-btv134-493257.html'),
    ('Hoàng Thùy Linh - Vietnamese Concert', 'Kẻ Cắp, Bà Già',                  2700000, 'https://voh.com.vn/show/concert-cua-hoang-thuy-linh-gia-ve-bo-xa-show-den-vau-btv134-493257.html'),
    ('Hoàng Thùy Linh - Vietnamese Concert', 'Bắt Vía, Duyên Âm',               2500000, 'https://voh.com.vn/show/concert-cua-hoang-thuy-linh-gia-ve-bo-xa-show-den-vau-btv134-493257.html'),
    ('Hoàng Thùy Linh - Vietnamese Concert', 'Trưởng Nữ Chạy Trốn (đứng)',      1500000, 'https://voh.com.vn/show/concert-cua-hoang-thuy-linh-gia-ve-bo-xa-show-den-vau-btv134-493257.html'),
    -- My Tam See The Light (My Dinh): 7 hang 1,5tr .. 12tr; chi nap 2 dau mut
    ('Mỹ Tâm - See The Light (Hà Nội)', 'SeASoul Lounge (cao nhất)', 12000000, 'https://vtcnews.vn/seabank-mang-co-hoi-san-ve-mien-phi-trai-nghiem-my-tam-live-concert-2025-ar972361.html'),
    ('Mỹ Tâm - See The Light (Hà Nội)', 'Hạng thấp nhất',            1500000, 'https://vtcnews.vn/seabank-mang-co-hoi-san-ve-mien-phi-trai-nghiem-my-tam-live-concert-2025-ar972361.html')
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
