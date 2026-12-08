-- Nhip mua ve cua su kien, de dinh gia dong khong con gia dinh ve ban deu theo thoi gian.
--
-- lay_nhip_ban: tra nhip BTC chon (CAU_HINH_SU_KIEN.TuyChonMoRong->>'nhipBan', mac dinh HAI_DAU) va phan bo ve that
-- theo 10 phan bang nhau cua khoang mo ban, do tu don da thanh toan o CAC SUAT DA DONG BAN cua cung to chuc.
-- Su kien bat che do thu nghiem (moPhong) khong duoc tinh: do la du lieu gia.
-- luu_nhip_ban: chu so huu / quan tri to chuc chon nhip.
-- Khong sua ham hay bang nao dang chay.

CREATE OR REPLACE FUNCTION public.lay_nhip_ban(p_su_kien_id INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_nhip TEXT;
    v_so_ve BIGINT;
    v_phan_bo JSONB;
BEGIN
    IF p_su_kien_id IS NULL OR NOT COALESCE(public.co_quyen_dinh_gia(p_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen xem nhip ban cua su kien' USING ERRCODE = '42501';
    END IF;

    SELECT ch."TuyChonMoRong"->>'nhipBan' INTO v_nhip
    FROM public."CAU_HINH_SU_KIEN" ch
    WHERE ch."SuKienID" = p_su_kien_id;

    WITH don AS (
        SELECT
            LEAST(9, FLOOR(
                10 * EXTRACT(EPOCH FROM (gc."NgayCapNhat" - sd."ThoiGianMoBanVe"))
                / EXTRACT(EPOCH FROM (COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau") - sd."ThoiGianMoBanVe"))
            ))::INT AS phan,
            ct."SoLuong"::BIGINT AS so_luong
        FROM public."SU_KIEN" goc
        JOIN public."SU_KIEN" sk ON sk."ToChucID" = goc."ToChucID"
        JOIN public."SUAT_DIEN" sd ON sd."SuKienID" = sk."SuKienID"
        JOIN public."GIU_CHO" gc ON gc."SuKienID" = sk."SuKienID" AND gc."SuatDienID" = sd."SuatDienID"
        JOIN public."CHI_TIET_GIU_CHO" ct ON ct."GiuChoID" = gc."GiuChoID"
        LEFT JOIN public."CAU_HINH_SU_KIEN" ch ON ch."SuKienID" = sk."SuKienID"
        WHERE goc."SuKienID" = p_su_kien_id
          AND gc."TrangThai" = 'CONVERTED'
          AND COALESCE(LOWER(ch."TuyChonMoRong"->>'moPhong'), 'false') <> 'true'
          AND isfinite(sd."ThoiGianMoBanVe")
          AND isfinite(COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau"))
          AND COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau") > sd."ThoiGianMoBanVe"
          AND COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau") <= now()
          AND gc."NgayCapNhat" >= sd."ThoiGianMoBanVe"
          AND gc."NgayCapNhat" <= COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau")
    )
    SELECT
        COALESCE(SUM(t.ve), 0)::BIGINT,
        jsonb_agg(COALESCE(t.ve, 0) ORDER BY t.i)
    INTO v_so_ve, v_phan_bo
    FROM (
        SELECT g.i, SUM(don.so_luong) AS ve
        FROM generate_series(0, 9) AS g(i)
        LEFT JOIN don ON don.phan = g.i
        GROUP BY g.i
    ) t;

    RETURN jsonb_build_object(
        'nhip', CASE WHEN v_nhip IN ('HAI_DAU', 'DON_DAU', 'DON_CUOI', 'DEU') THEN v_nhip ELSE 'HAI_DAU' END,
        'soVeHoc', v_so_ve,
        'phanBoHoc', v_phan_bo
    );
END;
$$;

REVOKE ALL ON FUNCTION public.lay_nhip_ban(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lay_nhip_ban(INT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.luu_nhip_ban(p_su_kien_id INT, p_nhip TEXT)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF COALESCE(auth.role(), 'unknown') = 'service_role' OR v_uid IS NULL
       OR p_su_kien_id IS NULL OR NOT COALESCE(public.co_quyen_dinh_gia(p_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen doi nhip ban cua su kien' USING ERRCODE = '42501';
    END IF;
    IF p_nhip IS NULL OR p_nhip NOT IN ('HAI_DAU', 'DON_DAU', 'DON_CUOI', 'DEU') THEN
        RAISE EXCEPTION 'NHIP_BAN_KHONG_HOP_LE' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "TuyChonMoRong")
    VALUES (p_su_kien_id, jsonb_build_object('nhipBan', p_nhip, 'nhipBanBoi', v_uid, 'nhipBanLuc', now()))
    ON CONFLICT ("SuKienID") DO UPDATE
        SET "TuyChonMoRong" = COALESCE(public."CAU_HINH_SU_KIEN"."TuyChonMoRong", '{}'::JSONB)
            || jsonb_build_object('nhipBan', p_nhip, 'nhipBanBoi', v_uid, 'nhipBanLuc', now());

    RETURN jsonb_build_object('suKienId', p_su_kien_id, 'nhip', p_nhip);
END;
$$;

REVOKE ALL ON FUNCTION public.luu_nhip_ban(INT, TEXT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.luu_nhip_ban(INT, TEXT) TO authenticated;
