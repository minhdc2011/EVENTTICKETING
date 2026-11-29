-- Su kien demo moi cho Dynamic Pricing: 3 khu DUNG (khong chon ghe, chon so luong), mo ban 12:00 trua 30/11/2026,
-- bieu do va nhat ky gia trong (khu moi), gia ban dau = gia goc. Thay cho su kien demo cu (khu ngoi), bi an (DA_AN).
--   Demo VIP        10 cho dung, 500.000
--   Demo Tieu chuan 20 cho dung, 300.000
--   Demo Pho thong  40 cho dung, 150.000
-- Quy tac: khung 70%-150% gia goc, nguong lap day 10%/50%, doi toi da 20% moi chu ky, TU DONG den 20%, che do thu nghiem BAT.
-- Idempotent theo Slug.

DO $$
DECLARE
  v_org CONSTANT UUID := '00000000-0000-0000-0000-000000000001';
  v_sk INT;
  v_sd BIGINT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public."TO_CHUC" WHERE "ToChucID" = v_org) THEN
    RAISE NOTICE 'Bo qua seed demo: thieu to chuc BTC demo %', v_org;
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public."SU_KIEN" WHERE "Slug" = 'demo-dinh-gia-dong-khu-dung') THEN
    RETURN;
  END IF;

  INSERT INTO public."SU_KIEN" (
    "TenSuKien", "Slogan", "MoTaChiTiet", "ThoiGianBatDau", "ThoiGianKetThuc", "ThoiGianMoBanVe", "ThoiGianDongBanVe",
    "DiaDiem", "TenSanVanDong", "SucChua", "SoDoTongQuanURL", "TrangThaiMoBan",
    "QuyDinhDoTuoi", "TrangThaiCongBo", "Slug", "ToChucID", "TemplateKey", "TheLoai", "LoaiHinhSuKien",
    "ChinhSachHoanHuy", "EmailLienHe", "HotlineLienHe"
  ) VALUES (
    'DEMO Định giá động (vé đứng)', 'SỰ KIỆN THỬ NGHIỆM: GIÁ ĐỔI THEO SỐ VÉ BÁN',
    'Sự kiện nhỏ để trình diễn Dynamic Pricing: vài vé bán ra thì giá khu đó tăng, khu không ai mua thì giá giảm. Dữ liệu thử nghiệm, có thể đặt lại bất cứ lúc nào.',
    '2026-12-31T19:00:00+07', '2026-12-31T22:00:00+07', '2026-11-30T12:00:00+07', '2026-12-31T18:00:00+07',
    'Hà Nội', 'Địa điểm thử nghiệm', 70, NULL, 'DANG_MO_BAN',
    'All ages', 'BAN_NHAP', 'demo-dinh-gia-dong-khu-dung', v_org, 'DEFAULT', 'AM_NHAC', 'OFFLINE',
    'Sự kiện thử nghiệm, không có giao dịch thật.', 'demo@eventticketing.vn', '1900-0000'
  ) RETURNING "SuKienID" INTO v_sk;

  INSERT INTO public."SUAT_DIEN" ("SuKienID", "Slug", "TenSuatDien", "MuiGio", "ThoiGianBatDau", "ThoiGianKetThuc",
                                  "ThoiGianMoBanVe", "ThoiGianDongBanVe", "ThoiGianMoCua", "TrangThai")
  VALUES (v_sk, 'suat-demo', 'Suất demo', 'Asia/Ho_Chi_Minh', '2026-12-31T19:00:00+07', '2026-12-31T22:00:00+07',
          '2026-11-30T12:00:00+07', '2026-12-31T18:00:00+07', '2026-12-31T18:00:00+07', 'DANG_MO_BAN')
  RETURNING "SuatDienID" INTO v_sd;

  INSERT INTO public."KHU_VUC" ("SuKienID", "SuatDienID", "MaKhuVuc", "TenKhuVuc", "LoaiKhuVuc", "GiaVeNiemYet",
                                "MauSacHex", "TongSoGhe", "SoVeToiThieuMoiDon", "SoVeToiDaMoiDon")
  VALUES
    (v_sk, v_sd, 'DEMO_VIP',      'Demo VIP',        'DUNG_STAND', 500000, '#d8ff3e', 10, 1, 4),
    (v_sk, v_sd, 'DEMO_STANDARD', 'Demo Tiêu chuẩn', 'DUNG_STAND', 300000, '#6ea8ff', 20, 1, 4),
    (v_sk, v_sd, 'DEMO_STANDING', 'Demo Phổ thông',  'DUNG_STAND', 150000, '#4ade80', 40, 1, 4);

  INSERT INTO public."QUY_TAC_GIA" (
    "KhuVucID", "GiaGoc", "GiaSan", "GiaTran", "BuocNhayGia", "BienDoToiDaMoiChuKy",
    "NguongLapDayThap", "NguongLapDayCao", "TrongSoLapDay", "TrongSoTocDoBan", "TrongSoThoiGian",
    "TrangThaiKichHoat", "CheDoDuyet", "NguongTuDuyetPhanTram"
  )
  SELECT z."KhuVucID", z."GiaVeNiemYet",
         ROUND(z."GiaVeNiemYet" * 0.70 / 5000) * 5000, ROUND(z."GiaVeNiemYet" * 1.50 / 5000) * 5000, 5000, 0.2000,
         0.1000, 0.5000, 1.0000, 1.0000, 1.0000, TRUE, 'TU_DONG', 20.00
  FROM public."KHU_VUC" z
  WHERE z."SuKienID" = v_sk;

  INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "TuyChonMoRong")
  VALUES (v_sk, jsonb_build_object('moPhong', TRUE))
  ON CONFLICT ("SuKienID") DO UPDATE
    SET "TuyChonMoRong" = COALESCE(public."CAU_HINH_SU_KIEN"."TuyChonMoRong", '{}'::JSONB) || jsonb_build_object('moPhong', TRUE);
END $$;

-- Cong bo su kien moi va an su kien demo cu (khu ngoi).
ALTER TABLE public."SU_KIEN" DISABLE TRIGGER USER;
UPDATE public."SU_KIEN" SET "TrangThaiCongBo" = 'CONG_KHAI', "NgayCapNhat" = NOW()
 WHERE "Slug" = 'demo-dinh-gia-dong-khu-dung' AND "TrangThaiCongBo" = 'BAN_NHAP';
UPDATE public."SU_KIEN" SET "TrangThaiCongBo" = 'DA_AN', "NgayCapNhat" = NOW()
 WHERE "Slug" = 'demo-dinh-gia-dong' AND "TrangThaiCongBo" <> 'DA_AN';
ALTER TABLE public."SU_KIEN" ENABLE TRIGGER USER;
