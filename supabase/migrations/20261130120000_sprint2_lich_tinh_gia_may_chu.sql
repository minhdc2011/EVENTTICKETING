-- Bo lap lich phia may chu cho Dynamic Pricing (thay quyet dinh B3 "khong dung pg_cron").
--
-- Engine dinh gia la JavaScript dung chung (quyet dinh B2) nen khong chay trong CSDL. Thay vao do mot Edge Function
-- `tinh-gia` chay dung engine do; CSDL chi lo goi no:
--   1. pg_cron goi moi phut (goi_ham_tinh_gia(NULL): tinh moi su kien co quy tac gia dang bat).
--   2. Trigger tren GIU_CHO: ngay khi mot luot giu cho chuyen sang CONVERTED (thanh toan xong) thi goi cho su kien do.
-- Ca hai di qua pg_net (bat dong bo, sau khi giao dich commit) va KHONG bao gio lam hong giao dich mua ve.
-- URL ham va bi mat nam trong bang CAU_HINH_LICH_TINH_GIA (khong co trong ma nguon, chi ham SECURITY DEFINER doc duoc).
--
-- tu_duyet_he_thong: phien ban tu duyet cho may chu (chi service_role). Cung kiem soat nhu duyet_de_xuat_gia
-- (khoa dong, het han TTL, gia da doi, khung san-tran) va chi ap gia khi khu o che do TU_DONG va muc doi <= nguong.
-- Nhat ky ghi NguoiThucHienID = NULL va ly do "[TU_DONG] He thong tu duyet ...": khong co ai bam.

-- ----------------------------------------------------------------------------
-- 1. Cau hinh goi ham (bi mat)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public."CAU_HINH_LICH_TINH_GIA" (
    "Khoa" VARCHAR(50) PRIMARY KEY,
    "GiaTri" TEXT NOT NULL,
    "NgayCapNhat" TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public."CAU_HINH_LICH_TINH_GIA" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."CAU_HINH_LICH_TINH_GIA" FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public."CAU_HINH_LICH_TINH_GIA" IS
    'Khoa URL_HAM va CRON_SECRET de goi Edge Function tinh-gia. Chi ham SECURITY DEFINER goi_ham_tinh_gia doc.';

-- ----------------------------------------------------------------------------
-- 2. Goi Edge Function (khong nem loi ra ngoai)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.goi_ham_tinh_gia(p_su_kien_id INT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_url TEXT;
    v_secret TEXT;
BEGIN
    SELECT c."GiaTri" INTO v_url FROM public."CAU_HINH_LICH_TINH_GIA" c WHERE c."Khoa" = 'URL_HAM';
    SELECT c."GiaTri" INTO v_secret FROM public."CAU_HINH_LICH_TINH_GIA" c WHERE c."Khoa" = 'CRON_SECRET';
    IF v_url IS NULL OR v_secret IS NULL THEN
        RETURN;
    END IF;
    PERFORM net.http_post(
        url := v_url,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
        body := jsonb_build_object('suKienId', p_su_kien_id),
        timeout_milliseconds := 5000
    );
EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'goi_ham_tinh_gia: % (%)', SQLERRM, SQLSTATE;
END;
$$;
REVOKE ALL ON FUNCTION public.goi_ham_tinh_gia(INT) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Trigger: thanh toan xong thi tinh lai gia cua su kien
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_tinh_gia_sau_thanh_toan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW."TrangThai" = 'CONVERTED' AND OLD."TrangThai" IS DISTINCT FROM 'CONVERTED' THEN
        BEGIN
            PERFORM public.goi_ham_tinh_gia(NEW."SuKienID");
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'trg_tinh_gia_sau_thanh_toan: % (%)', SQLERRM, SQLSTATE;
        END;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_tinh_gia_sau_thanh_toan() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_tinh_gia_sau_thanh_toan ON public."GIU_CHO";
CREATE TRIGGER trg_tinh_gia_sau_thanh_toan
    AFTER UPDATE OF "TrangThai" ON public."GIU_CHO"
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_tinh_gia_sau_thanh_toan();

-- ----------------------------------------------------------------------------
-- 4. tu_duyet_he_thong (chi service_role)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tu_duyet_he_thong(p_de_xuat_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_kv_id INT;
    v_su_kien_id INT;
    v_gia_hien_hanh NUMERIC;
    v_qt RECORD;
    v_dx RECORD;
    v_pct NUMERIC;
    v_gia_cu NUMERIC;
    v_gia_moi NUMERIC;
    v_ghi_chu TEXT;
    v_now TIMESTAMPTZ := now();
    v_nhat_ky_id BIGINT;
BEGIN
    IF COALESCE(auth.role(), 'unknown') <> 'service_role' THEN
        RAISE EXCEPTION 'Chi may chu duoc tu duyet he thong' USING ERRCODE = '42501';
    END IF;

    SELECT dx."KhuVucID", kv."SuKienID"
      INTO v_kv_id, v_su_kien_id
      FROM public."DE_XUAT_GIA" dx
      JOIN public."KHU_VUC" kv ON kv."KhuVucID" = dx."KhuVucID"
     WHERE dx."DeXuatID" = p_de_xuat_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'DE_XUAT_KHONG_TON_TAI', 'deXuatId', p_de_xuat_id);
    END IF;

    -- Thu tu khoa nhu duyet_de_xuat_gia: KHU_VUC -> QUY_TAC_GIA -> DE_XUAT_GIA.
    SELECT kv."GiaVeNiemYet" INTO v_gia_hien_hanh FROM public."KHU_VUC" kv WHERE kv."KhuVucID" = v_kv_id FOR UPDATE;
    SELECT qt."QuyTacGiaID", qt."GiaSan", qt."GiaTran", qt."CheDoDuyet", qt."NguongTuDuyetPhanTram", qt."TrangThaiKichHoat"
      INTO v_qt FROM public."QUY_TAC_GIA" qt WHERE qt."KhuVucID" = v_kv_id FOR UPDATE;
    SELECT dx."DeXuatID", dx."QuyTacGiaID", dx."TrangThaiDuyet", dx."GiaHienTai", dx."GiaDeXuat", dx."ThoiGianDeXuat"
      INTO v_dx FROM public."DE_XUAT_GIA" dx WHERE dx."DeXuatID" = p_de_xuat_id FOR UPDATE;

    IF v_dx."TrangThaiDuyet" <> 'PENDING' THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'DE_XUAT_DA_XU_LY', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;
    IF v_qt."QuyTacGiaID" IS NULL OR v_dx."QuyTacGiaID" IS DISTINCT FROM v_qt."QuyTacGiaID"
       OR v_qt."CheDoDuyet" <> 'TU_DONG' OR NOT v_qt."TrangThaiKichHoat" THEN
        RETURN jsonb_build_object('ketQua', 'CAN_BTC_DUYET', 'ma', 'KHONG_BAT_TU_DUYET', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;

    IF v_dx."ThoiGianDeXuat" + INTERVAL '120 minutes' < v_now THEN
        UPDATE public."DE_XUAT_GIA" dx SET "TrangThaiDuyet" = 'EXPIRED', "GhiChuDuyet" = 'HET_HAN_TTL_120_PHUT'
         WHERE dx."DeXuatID" = p_de_xuat_id AND dx."TrangThaiDuyet" = 'PENDING';
        RETURN jsonb_build_object('ketQua', 'HET_HAN', 'ma', 'DE_XUAT_HET_HAN', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;

    IF v_gia_hien_hanh IS DISTINCT FROM v_dx."GiaHienTai" THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'GIA_DA_THAY_DOI', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;

    v_gia_cu := v_gia_hien_hanh;
    v_gia_moi := v_dx."GiaDeXuat";
    IF v_gia_cu <= 0 OR v_gia_cu >= 10000000000::NUMERIC THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'GIA_HIEN_HANH_KHONG_HOP_LE', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;
    IF v_gia_moi < v_qt."GiaSan" OR v_gia_moi > v_qt."GiaTran" THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'NGOAI_KHUNG_GIA', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;
    IF v_gia_moi = v_gia_cu THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'GIA_KHONG_THAY_DOI', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;

    v_pct := ROUND((v_gia_moi - v_gia_cu) / v_gia_cu * 100, 2);
    IF v_qt."NguongTuDuyetPhanTram" IS NULL OR ABS(v_pct) > v_qt."NguongTuDuyetPhanTram" THEN
        RETURN jsonb_build_object('ketQua', 'CAN_BTC_DUYET', 'ma', 'VUOT_NGUONG_TU_DUYET', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id,
                                  'tyLePhanTram', ABS(v_pct), 'nguongPhanTram', v_qt."NguongTuDuyetPhanTram");
    END IF;
    IF ABS(v_pct) >= 10000 THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'TY_LE_THAY_DOI_VUOT_GIOI_HAN', 'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id);
    END IF;

    v_ghi_chu := format('[TU_DONG] He thong tu duyet trong gioi han %s%% (de xuat doi %s%%)', v_qt."NguongTuDuyetPhanTram", ABS(v_pct));

    UPDATE public."KHU_VUC" kv SET "GiaVeNiemYet" = v_gia_moi WHERE kv."KhuVucID" = v_kv_id;
    UPDATE public."DE_XUAT_GIA" dx
       SET "TrangThaiDuyet" = 'APPROVED', "NguoiDuyetID" = NULL, "ThoiGianDuyet" = v_now, "GhiChuDuyet" = v_ghi_chu
     WHERE dx."DeXuatID" = p_de_xuat_id AND dx."TrangThaiDuyet" = 'PENDING';
    INSERT INTO public."NHAT_KY_GIA" (
        "KhuVucID", "DeXuatID", "LoaiBienDong", "GiaCu", "GiaMoi", "TyLeThayDoiPhanTram",
        "LyDoThayDoi", "NguoiThucHienID", "ThoiGianApDung"
    ) VALUES (
        v_kv_id, p_de_xuat_id, 'DUYET_DE_XUAT_AI', v_gia_cu, v_gia_moi, v_pct, v_ghi_chu, NULL, v_now
    )
    RETURNING "NhatKyGiaID" INTO v_nhat_ky_id;

    RETURN jsonb_build_object(
        'ketQua', 'DA_DUYET', 'tuDong', TRUE, 'heThong', TRUE,
        'deXuatId', p_de_xuat_id, 'khuVucId', v_kv_id, 'suKienId', v_su_kien_id,
        'giaCu', v_gia_cu, 'giaMoi', v_gia_moi, 'tyLeThayDoiPhanTram', v_pct,
        'nguongPhanTram', v_qt."NguongTuDuyetPhanTram", 'nhatKyGiaId', v_nhat_ky_id, 'thoiGianDuyet', v_now
    );
END;
$$;
REVOKE ALL ON FUNCTION public.tu_duyet_he_thong(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tu_duyet_he_thong(BIGINT) TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Tien ich mo rong va lich pg_cron (khong lam hong migration neu moi truong thieu tien ich)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_net;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Khong bat duoc pg_net: %', SQLERRM;
END $$;

DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Khong bat duoc pg_cron: %', SQLERRM;
END $$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
        PERFORM cron.schedule('tinh-gia-moi-phut', '* * * * *', 'select public.goi_ham_tinh_gia(null)');
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Khong dat duoc lich pg_cron: %', SQLERRM;
END $$;

NOTIFY pgrst, 'reload schema';
