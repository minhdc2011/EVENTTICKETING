-- Khop noi phan code Dinh gia / Booking-OTP voi Anti-Bot & RevenueGuard (PR #130 - #140):
--   1. Bo sung LoaiHanhDong 'TU_GIU_GIA_BOT_DOANH_THU' vao NHAT_KY_DINH_GIA + RPC ghi_nhat_ky_tu_giu_gia
--      (co chong spam trung lap trong 15 phut) va hien thi trong lay_hoat_dong_su_kien.
--   2. Dong bo xac_nhan_thanh_toan + trg_chong_bot_otp_theo_rui_ro cho tai khoan @demo.vn khi su kien
--      tat OTP nhung BAO_VE bat nhap OTP: ma demo hop le van duoc chap nhan thay cho OTP email.

-- ----------------------------------------------------------------------------
-- 1. NHAT_KY_DINH_GIA: bo sung TU_GIU_GIA_BOT_DOANH_THU
-- ----------------------------------------------------------------------------
ALTER TABLE public."NHAT_KY_DINH_GIA" DROP CONSTRAINT IF EXISTS "chk_nhatky_dinhgia_loai_hanh_dong";
ALTER TABLE public."NHAT_KY_DINH_GIA" ADD CONSTRAINT "chk_nhatky_dinhgia_loai_hanh_dong" CHECK (
    "LoaiHanhDong" IN (
        'TAO_QUY_TAC',
        'CAP_NHAT_QUY_TAC',
        'HET_HIEU_LUC_DO_DOI_KHUNG',
        'HET_HIEU_LUC_DO_DOI_CAU_HINH',
        'CHAN_DE_XUAT',
        'TU_GIU_GIA_BOT_DOANH_THU'
    )
);

ALTER TABLE public."NHAT_KY_DINH_GIA" DROP CONSTRAINT IF EXISTS "chk_nhatky_dinhgia_chan_de_xuat";
ALTER TABLE public."NHAT_KY_DINH_GIA" ADD CONSTRAINT "chk_nhatky_dinhgia_chan_de_xuat" CHECK (
    "LoaiHanhDong" NOT IN ('CHAN_DE_XUAT', 'TU_GIU_GIA_BOT_DOANH_THU')
    OR ("MaChan" IS NOT NULL AND BTRIM("MaChan") <> '')
);

CREATE INDEX IF NOT EXISTS "idx_nhatky_dinhgia_tugiugia_dedup"
    ON public."NHAT_KY_DINH_GIA" ("KhuVucID", "MaChan", "ThoiGian" DESC)
    WHERE "LoaiHanhDong" = 'TU_GIU_GIA_BOT_DOANH_THU';

CREATE OR REPLACE FUNCTION public.ghi_nhat_ky_tu_giu_gia(
    p_khu_vuc_id INT,
    p_ma_chan TEXT,
    p_gia_hien_hanh NUMERIC DEFAULT NULL,
    p_gia_thu NUMERIC DEFAULT NULL,
    p_tham_so JSONB DEFAULT '{}'::JSONB,
    p_ly_do TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_role TEXT := COALESCE(auth.role(), 'unknown');
    v_su_kien_id INT;
    v_suat_dien_id BIGINT;
    v_qt_id BIGINT;
    v_vai_tro_to_chuc VARCHAR(20);
    v_ma_chan TEXT := NULLIF(BTRIM(COALESCE(p_ma_chan, '')), '');
    v_ly_do TEXT;
    v_nhat_ky_id BIGINT;
BEGIN
    IF p_khu_vuc_id IS NULL OR v_ma_chan IS NULL THEN
        RAISE EXCEPTION 'Thieu khu vuc hoac ma tu giu gia' USING ERRCODE = '22023';
    END IF;

    IF v_ma_chan NOT IN ('TAM_GIU_GIA_CAU_BAT_THUONG', 'GIAM_GIA_KHONG_BU_DOANH_THU') THEN
        RAISE EXCEPTION 'Ma tu giu gia khong hop le' USING ERRCODE = '22023';
    END IF;

    SELECT kv."SuKienID", kv."SuatDienID", qt."QuyTacGiaID"
      INTO v_su_kien_id, v_suat_dien_id, v_qt_id
      FROM public."KHU_VUC" kv
      LEFT JOIN public."QUY_TAC_GIA" qt ON qt."KhuVucID" = kv."KhuVucID"
     WHERE kv."KhuVucID" = p_khu_vuc_id;

    IF v_su_kien_id IS NULL THEN
        RAISE EXCEPTION 'Khu vuc khong ton tai' USING ERRCODE = 'P0002';
    END IF;

    IF v_role <> 'service_role' AND NOT COALESCE(public.co_quyen_dinh_gia(v_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen ghi nhat ky dinh gia' USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM public."NHAT_KY_DINH_GIA" nk
         WHERE nk."KhuVucID" = p_khu_vuc_id
           AND nk."LoaiHanhDong" = 'TU_GIU_GIA_BOT_DOANH_THU'
           AND nk."MaChan" = v_ma_chan
           AND nk."ThoiGian" > NOW() - INTERVAL '15 minutes'
    ) THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA_TRUNG_LAP', 'khuVucId', p_khu_vuc_id, 'maChan', v_ma_chan);
    END IF;

    IF v_uid IS NOT NULL THEN
        SELECT tv."VaiTro"
          INTO v_vai_tro_to_chuc
          FROM public."SU_KIEN" sk
          JOIN public."THANH_VIEN_TO_CHUC" tv ON tv."ToChucID" = sk."ToChucID"
         WHERE sk."SuKienID" = v_su_kien_id
           AND tv."NguoiDungID" = v_uid
         LIMIT 1;
    END IF;

    v_ly_do := COALESCE(
        NULLIF(BTRIM(p_ly_do), ''),
        CASE v_ma_chan
            WHEN 'TAM_GIU_GIA_CAU_BAT_THUONG' THEN 'He thong tu giu gia do phat hien cau bat thuong (>=30% luot giu bi AI gan co).'
            ELSE 'RevenueGuard chan de xuat giam gia vi khong bu duoc doanh thu du kien.'
        END
    );

    INSERT INTO public."NHAT_KY_DINH_GIA" (
        "LoaiHanhDong", "KhuVucID", "SuatDienID", "SuKienID", "QuyTacGiaID",
        "KhuVucIDDauVao", "NguoiThucHienID", "VaiTroXacThuc", "VaiTroToChuc",
        "GiaHienHanh", "GiaThu", "ThamSo", "MaChan", "LyDo"
    ) VALUES (
        'TU_GIU_GIA_BOT_DOANH_THU', p_khu_vuc_id, v_suat_dien_id, v_su_kien_id, v_qt_id,
        p_khu_vuc_id, v_uid, v_role, v_vai_tro_to_chuc,
        p_gia_hien_hanh, p_gia_thu, COALESCE(p_tham_so, '{}'::JSONB), v_ma_chan, v_ly_do
    )
    RETURNING "NhatKyDinhGiaID" INTO v_nhat_ky_id;

    RETURN jsonb_build_object(
        'ketQua', 'DA_GHI',
        'nhatKyId', v_nhat_ky_id,
        'khuVucId', p_khu_vuc_id,
        'maChan', v_ma_chan
    );
END;
$$;

REVOKE ALL ON FUNCTION public.ghi_nhat_ky_tu_giu_gia(INT, TEXT, NUMERIC, NUMERIC, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ghi_nhat_ky_tu_giu_gia(INT, TEXT, NUMERIC, NUMERIC, JSONB, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. lay_hoat_dong_su_kien: bo sung nhanh TU_GIU_GIA tu NHAT_KY_DINH_GIA
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lay_hoat_dong_su_kien(p_su_kien_id INT, p_gioi_han INT DEFAULT 60)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_gioi_han INT := LEAST(GREATEST(COALESCE(p_gioi_han, 60), 1), 200);
BEGIN
    IF p_su_kien_id IS NULL OR NOT COALESCE(public.co_quyen_dinh_gia(p_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen xem hoat dong cua su kien' USING ERRCODE = '42501';
    END IF;

    RETURN COALESCE((
        SELECT jsonb_agg(t.dong ORDER BY t.luc DESC, t.thu_tu DESC)
        FROM (
            SELECT x.luc, x.thu_tu, x.dong
            FROM (
                -- Giu cho (moi luot, moi khu)
                SELECT gc."NgayTao" AS luc, 1 AS thu_tu,
                       jsonb_build_object('luc', gc."NgayTao", 'loai', 'GIU_CHO', 'khuVucId', ct."KhuVucID", 'tenKhu', kv."TenKhuVuc",
                                          'soLuong', ct.sl, 'nguoi', public.che_email_nguoi_dung(u.email)) AS dong
                  FROM public."GIU_CHO" gc
                  JOIN (SELECT c."GiuChoID", c."KhuVucID", SUM(c."SoLuong")::INT AS sl
                          FROM public."CHI_TIET_GIU_CHO" c GROUP BY c."GiuChoID", c."KhuVucID") ct ON ct."GiuChoID" = gc."GiuChoID"
                  JOIN public."KHU_VUC" kv ON kv."KhuVucID" = ct."KhuVucID"
                  LEFT JOIN auth.users u ON u.id = gc."NguoiDungID"
                 WHERE gc."SuKienID" = p_su_kien_id
                UNION ALL
                -- Ket cuc cua luot giu cho: thanh toan / het han / huy
                SELECT gc."NgayCapNhat", 2,
                       jsonb_build_object('luc', gc."NgayCapNhat",
                                          'loai', CASE gc."TrangThai" WHEN 'CONVERTED' THEN 'THANH_TOAN' WHEN 'EXPIRED' THEN 'HET_HAN_GIU_CHO' ELSE 'HUY_GIU_CHO' END,
                                          'khuVucId', ct."KhuVucID", 'tenKhu', kv."TenKhuVuc", 'soLuong', ct.sl,
                                          'nguoi', public.che_email_nguoi_dung(u.email))
                  FROM public."GIU_CHO" gc
                  JOIN (SELECT c."GiuChoID", c."KhuVucID", SUM(c."SoLuong")::INT AS sl
                          FROM public."CHI_TIET_GIU_CHO" c GROUP BY c."GiuChoID", c."KhuVucID") ct ON ct."GiuChoID" = gc."GiuChoID"
                  JOIN public."KHU_VUC" kv ON kv."KhuVucID" = ct."KhuVucID"
                  LEFT JOIN auth.users u ON u.id = gc."NguoiDungID"
                 WHERE gc."SuKienID" = p_su_kien_id AND gc."TrangThai" IN ('CONVERTED', 'EXPIRED', 'RELEASED')
                UNION ALL
                -- Gia doi (da ap dung)
                SELECT nk."ThoiGianApDung", 3,
                       jsonb_build_object('luc', nk."ThoiGianApDung", 'loai', 'DOI_GIA', 'khuVucId', nk."KhuVucID", 'tenKhu', kv."TenKhuVuc",
                                          'giaCu', nk."GiaCu", 'giaMoi', nk."GiaMoi", 'tyLe', nk."TyLeThayDoiPhanTram",
                                          'tuDong', left(nk."LyDoThayDoi", 9) = '[TU_DONG]',
                                          'nguoi', CASE WHEN nk."NguoiThucHienID" IS NULL THEN 'He thong'
                                                        ELSE public.che_email_nguoi_dung(u.email) END)
                  FROM public."NHAT_KY_GIA" nk
                  JOIN public."KHU_VUC" kv ON kv."KhuVucID" = nk."KhuVucID"
                  LEFT JOIN auth.users u ON u.id = nk."NguoiThucHienID"
                 WHERE kv."SuKienID" = p_su_kien_id AND nk."LoaiBienDong" <> 'KHOI_TAO'
                UNION ALL
                -- De xuat moi
                SELECT dx."ThoiGianDeXuat", 0,
                       jsonb_build_object('luc', dx."ThoiGianDeXuat", 'loai', 'DE_XUAT', 'khuVucId', dx."KhuVucID", 'tenKhu', kv."TenKhuVuc",
                                          'giaCu', dx."GiaHienTai", 'giaMoi', dx."GiaDeXuat", 'trangThai', dx."TrangThaiDuyet")
                  FROM public."DE_XUAT_GIA" dx
                  JOIN public."KHU_VUC" kv ON kv."KhuVucID" = dx."KhuVucID"
                 WHERE kv."SuKienID" = p_su_kien_id
                UNION ALL
                -- He thong tu giu gia do Anti-Bot / RevenueGuard
                SELECT nd."ThoiGian", 4,
                       jsonb_build_object('luc', nd."ThoiGian", 'loai', 'TU_GIU_GIA', 'khuVucId', nd."KhuVucID", 'tenKhu', kv."TenKhuVuc",
                                          'maChan', nd."MaChan", 'giaCu', nd."GiaHienHanh", 'giaMoi', nd."GiaThu", 'lyDo', nd."LyDo")
                  FROM public."NHAT_KY_DINH_GIA" nd
                  JOIN public."KHU_VUC" kv ON kv."KhuVucID" = nd."KhuVucID"
                 WHERE nd."SuKienID" = p_su_kien_id AND nd."LoaiHanhDong" = 'TU_GIU_GIA_BOT_DOANH_THU'
            ) x
            ORDER BY x.luc DESC, x.thu_tu DESC
            LIMIT v_gioi_han
        ) t
    ), '[]'::JSONB);
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. xac_nhan_thanh_toan + trg_chong_bot_otp_theo_rui_ro: chap nhan p_ma_demo cho @demo.vn
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.xac_nhan_thanh_toan(
  p_giu_cho_id UUID,
  p_phien_id UUID,
  p_ma_demo TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_hold public."GIU_CHO"%ROWTYPE;
  v_otp_required BOOLEAN;
  v_email TEXT;
  v_hash TEXT;
  v_demo_ok BOOLEAN := FALSE;
  v_moc_otp NUMERIC;
  v_dung_moc_otp NUMERIC := NULL;
  v_so_ve INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Can dang nhap de xac nhan thanh toan' USING ERRCODE = '28000';
  END IF;
  IF p_giu_cho_id IS NULL OR p_phien_id IS NULL THEN
    RAISE EXCEPTION 'Yeu cau xac nhan thanh toan khong hop le' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_hold FROM public."GIU_CHO"
  WHERE "GiuChoID" = p_giu_cho_id AND "NguoiDungID" = v_user_id AND "PhienNguoiDung" = p_phien_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Khong tim thay giu cho' USING ERRCODE = 'P0002';
  END IF;

  IF v_hold."TrangThai" = 'CONVERTED' THEN
    RETURN jsonb_build_object('holdId', v_hold."GiuChoID", 'status', 'CONVERTED', 'daXacNhanTruoc', TRUE);
  END IF;

  IF v_hold."TrangThai" <> 'ACTIVE' OR v_hold."HetHanLuc" <= NOW() THEN
    RAISE EXCEPTION 'GIU_CHO_HET_HAN' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE("YeuCauXacMinhOTP", FALSE) INTO v_otp_required
  FROM public."CAU_HINH_SU_KIEN" WHERE "SuKienID" = v_hold."SuKienID";
  v_otp_required := COALESCE(v_otp_required, FALSE);

  IF v_otp_required THEN
    v_moc_otp := public.moc_otp_moi_nhat();
    IF v_moc_otp IS NOT NULL
       AND v_moc_otp >= floor(extract(epoch FROM v_hold."NgayTao"))
       AND NOT EXISTS (
         SELECT 1 FROM public."GIU_CHO" g
         WHERE g."NguoiDungID" = v_user_id AND g."GiuChoID" <> p_giu_cho_id AND g."MocOtpDaDung" = v_moc_otp
       ) THEN
      v_dung_moc_otp := v_moc_otp;
    ELSE
      IF p_ma_demo IS NOT NULL AND length(p_ma_demo) BETWEEN 4 AND 64 THEN
        SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_user_id;
        SELECT c."GiaTri" INTO v_hash FROM public."CAU_HINH_DEMO" c WHERE c."Khoa" = 'MA_DEMO_BO_QUA_OTP';
        v_demo_ok := v_email IS NOT NULL AND v_email LIKE '%@demo.vn'
          AND v_hash IS NOT NULL AND length(v_hash) > 0
          AND encode(sha256(convert_to(p_ma_demo, 'UTF8')), 'hex') = lower(v_hash);
      END IF;
      IF NOT v_demo_ok THEN
        RAISE EXCEPTION 'Can xac minh OTP de xac nhan thanh toan' USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSIF p_ma_demo IS NOT NULL AND length(p_ma_demo) BETWEEN 4 AND 64 THEN
    -- Su kien tat OTP nhung trigger chong bot (BAO_VE) co the yeu cau OTP: chap nhan ma demo hop le cho @demo.vn.
    SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_user_id;
    SELECT c."GiaTri" INTO v_hash FROM public."CAU_HINH_DEMO" c WHERE c."Khoa" = 'MA_DEMO_BO_QUA_OTP';
    v_demo_ok := v_email IS NOT NULL AND v_email LIKE '%@demo.vn'
      AND v_hash IS NOT NULL AND length(v_hash) > 0
      AND encode(sha256(convert_to(p_ma_demo, 'UTF8')), 'hex') = lower(v_hash);
    IF NOT v_demo_ok THEN
      RAISE EXCEPTION 'Can xac minh OTP de xac nhan thanh toan' USING ERRCODE = '42501';
    END IF;
    PERFORM set_config('app.demo_otp_verified', '1', true);
  END IF;

  UPDATE public."GHE" g
  SET "TrangThai" = 'DA_BAN'
  WHERE g."TrangThai" = 'DANG_GIU'
    AND g."GheID" IN (
      SELECT ct."GheID" FROM public."CHI_TIET_GIU_CHO" ct
      WHERE ct."GiuChoID" = p_giu_cho_id AND ct."GheID" IS NOT NULL
    );

  UPDATE public."GIU_CHO"
  SET "TrangThai" = 'CONVERTED', "NgayCapNhat" = NOW(), "MocOtpDaDung" = v_dung_moc_otp
  WHERE "GiuChoID" = p_giu_cho_id;

  SELECT COALESCE(SUM(ct."SoLuong"), 0)::INT INTO v_so_ve
  FROM public."CHI_TIET_GIU_CHO" ct WHERE ct."GiuChoID" = p_giu_cho_id;

  RETURN jsonb_build_object('holdId', p_giu_cho_id, 'status', 'CONVERTED', 'soVe', v_so_ve);
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_chong_bot_otp_theo_rui_ro()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_moc NUMERIC;
BEGIN
  IF NEW."TrangThai" <> 'CONVERTED' OR OLD."TrangThai" <> 'ACTIVE' THEN RETURN NEW; END IF;
  IF public._che_do_chong_bot(NEW."SuKienID") <> 'BAO_VE' THEN RETURN NEW; END IF;
  IF COALESCE((SELECT "YeuCauXacMinhOTP" FROM public."CAU_HINH_SU_KIEN" WHERE "SuKienID" = NEW."SuKienID"), FALSE) THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public."DIEM_RUI_RO_GIU_CHO" WHERE "GiuChoID" = NEW."GiuChoID" AND "VuotNguong") THEN
    RETURN NEW;
  END IF;
  IF current_setting('app.demo_otp_verified', true) = '1' THEN
    RETURN NEW;
  END IF;
  IF COALESCE((SELECT LOWER(ch."TuyChonMoRong"->>'moPhong') = 'true' FROM public."CAU_HINH_SU_KIEN" ch
               WHERE ch."SuKienID" = NEW."SuKienID"), FALSE)
     AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW."NguoiDungID" AND lower(u.email) LIKE '%@demo.vn') THEN
    RETURN NEW;
  END IF;
  v_moc := public.moc_otp_moi_nhat();
  IF v_moc IS NULL OR v_moc < floor(extract(epoch FROM NEW."NgayTao"))
     OR EXISTS (SELECT 1 FROM public."GIU_CHO" g WHERE g."NguoiDungID" = NEW."NguoiDungID"
                  AND g."GiuChoID" <> NEW."GiuChoID" AND g."MocOtpDaDung" = v_moc) THEN
    RAISE EXCEPTION 'Can xac minh OTP de xac nhan thanh toan (luot giu can xac minh them)' USING ERRCODE = '42501';
  END IF;
  NEW."MocOtpDaDung" := v_moc;
  RETURN NEW;
END $$;

NOTIFY pgrst, 'reload schema';
