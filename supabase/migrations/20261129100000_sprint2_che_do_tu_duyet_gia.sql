-- Che do duyet gia cua Ban to chuc: THU_CONG (mac dinh, BTC duyet tung de xuat) hoac TU_DONG trong gioi han X%.
--
-- TU_DONG khong phai "bo qua duyet": van di qua duyet_de_xuat_gia (PriceGuard, khoa dong, khung san-tran,
-- khoa lac quan, NHAT_KY_GIA bat bien). Chi khac la de xuat co muc doi <= X% duoc duyet ngay luc BTC bam
-- "Chay ngay"/simulator, dung quyen cua chinh nguoi bam. De xuat vuot X% hoac vuot khung van vao hang cho BTC.
-- Khong dung pg_cron (quyet dinh B3): khong co gi chay ngam khi BTC khong thao tac.

-- ----------------------------------------------------------------------------
-- 1. Cot moi tren QUY_TAC_GIA (mac dinh THU_CONG nen hanh vi hien tai khong doi)
-- ----------------------------------------------------------------------------
ALTER TABLE public."QUY_TAC_GIA"
    ADD COLUMN IF NOT EXISTS "CheDoDuyet" VARCHAR(10) NOT NULL DEFAULT 'THU_CONG',
    ADD COLUMN IF NOT EXISTS "NguongTuDuyetPhanTram" NUMERIC(5,2);

ALTER TABLE public."QUY_TAC_GIA" DROP CONSTRAINT IF EXISTS "chk_che_do_duyet";
ALTER TABLE public."QUY_TAC_GIA" ADD CONSTRAINT "chk_che_do_duyet" CHECK (
    "CheDoDuyet" IN ('THU_CONG', 'TU_DONG')
    AND (
        ("CheDoDuyet" = 'THU_CONG' AND "NguongTuDuyetPhanTram" IS NULL)
        OR ("CheDoDuyet" = 'TU_DONG' AND "NguongTuDuyetPhanTram" IS NOT NULL
            AND "NguongTuDuyetPhanTram" > 0 AND "NguongTuDuyetPhanTram" <= 100)
    )
);

-- ----------------------------------------------------------------------------
-- 2. dat_che_do_duyet_gia: bat/tat tu duyet cho mot khu vuc
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dat_che_do_duyet_gia(
    p_khu_vuc_id INT,
    p_che_do TEXT,
    p_nguong_phan_tram NUMERIC DEFAULT NULL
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
    v_qt RECORD;
    v_nguong NUMERIC(5,2);
BEGIN
    IF v_role = 'service_role' OR v_uid IS NULL THEN
        RAISE EXCEPTION 'Khong co quyen doi che do duyet gia' USING ERRCODE = '42501';
    END IF;

    SELECT kv."SuKienID", kv."SuatDienID"
      INTO v_su_kien_id, v_suat_dien_id
      FROM public."KHU_VUC" kv
     WHERE kv."KhuVucID" = p_khu_vuc_id;

    IF NOT FOUND OR NOT COALESCE(public.co_quyen_dinh_gia(v_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen doi che do duyet gia' USING ERRCODE = '42501';
    END IF;

    IF p_che_do IS NULL OR p_che_do NOT IN ('THU_CONG', 'TU_DONG') THEN
        RAISE EXCEPTION 'CHE_DO_KHONG_HOP_LE'
            USING ERRCODE = '22023', DETAIL = 'Che do duyet phai la THU_CONG hoac TU_DONG';
    END IF;

    SELECT qt."QuyTacGiaID", qt."TrangThaiKichHoat", qt."BienDoToiDaMoiChuKy",
           qt."CheDoDuyet", qt."NguongTuDuyetPhanTram"
      INTO v_qt
      FROM public."QUY_TAC_GIA" qt
     WHERE qt."KhuVucID" = p_khu_vuc_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'CHUA_CO_QUY_TAC_GIA'
            USING ERRCODE = '22023', DETAIL = 'Can luu cau hinh gia cho khu vuc truoc khi chon che do duyet';
    END IF;

    IF p_che_do = 'TU_DONG' THEN
        IF p_nguong_phan_tram IS NULL
           OR p_nguong_phan_tram IN ('NaN'::NUMERIC, 'Infinity'::NUMERIC, '-Infinity'::NUMERIC)
           OR p_nguong_phan_tram <= 0 OR p_nguong_phan_tram > 100 THEN
            RAISE EXCEPTION 'NGUONG_TU_DUYET_KHONG_HOP_LE'
                USING ERRCODE = '22023', DETAIL = 'Nguong tu duyet phai thuoc (0, 100] phan tram';
        END IF;
        v_nguong := ROUND(p_nguong_phan_tram, 2);
        IF v_nguong > v_qt."BienDoToiDaMoiChuKy" * 100 THEN
            RAISE EXCEPTION 'NGUONG_VUOT_BIEN_DO'
                USING ERRCODE = '22023',
                      DETAIL = format('Nguong tu duyet %s%% vuot bien do toi da moi chu ky %s%%',
                                      v_nguong, v_qt."BienDoToiDaMoiChuKy" * 100);
        END IF;
        IF NOT v_qt."TrangThaiKichHoat" THEN
            RAISE EXCEPTION 'QUY_TAC_DANG_TAT'
                USING ERRCODE = '22023', DETAIL = 'Phai bat dinh gia dong cho khu vuc truoc khi bat tu duyet';
        END IF;
    ELSE
        v_nguong := NULL;
    END IF;

    UPDATE public."QUY_TAC_GIA" qt
       SET "CheDoDuyet" = p_che_do,
           "NguongTuDuyetPhanTram" = v_nguong,
           "NguoiCapNhatID" = v_uid,
           "NgayCapNhat" = now()
     WHERE qt."QuyTacGiaID" = v_qt."QuyTacGiaID";

    -- Doi che do la quyet dinh quan tri: ghi vao nhat ky dinh gia bat bien.
    INSERT INTO public."NHAT_KY_DINH_GIA" (
        "LoaiHanhDong", "KhuVucID", "SuatDienID", "SuKienID", "QuyTacGiaID",
        "KhuVucIDDauVao", "NguoiThucHienID", "VaiTroXacThuc",
        "DuLieuTruoc", "DuLieuSau", "ThamSo", "LyDo"
    ) VALUES (
        'CAP_NHAT_QUY_TAC', p_khu_vuc_id, v_suat_dien_id, v_su_kien_id, v_qt."QuyTacGiaID",
        p_khu_vuc_id, v_uid, v_role,
        jsonb_build_object('CheDoDuyet', v_qt."CheDoDuyet", 'NguongTuDuyetPhanTram', v_qt."NguongTuDuyetPhanTram"),
        jsonb_build_object('CheDoDuyet', p_che_do, 'NguongTuDuyetPhanTram', v_nguong),
        jsonb_build_object('thayDoi', 'CHE_DO_DUYET'),
        'Doi che do duyet gia'
    );

    RETURN jsonb_build_object(
        'khuVucId', p_khu_vuc_id,
        'cheDoDuyet', p_che_do,
        'nguongTuDuyetPhanTram', v_nguong
    );
END;
$$;

REVOKE ALL ON FUNCTION public.dat_che_do_duyet_gia(INT, TEXT, NUMERIC) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.dat_che_do_duyet_gia(INT, TEXT, NUMERIC) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. tu_duyet_de_xuat_gia: duyet ngay mot de xuat neu khu o che do TU_DONG va muc doi trong gioi han
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tu_duyet_de_xuat_gia(p_de_xuat_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_role TEXT := COALESCE(auth.role(), 'unknown');
    v_dx RECORD;
    v_pct NUMERIC;
    v_ket_qua JSONB;
BEGIN
    IF v_role = 'service_role' OR v_uid IS NULL THEN
        RAISE EXCEPTION 'Khong co quyen duyet de xuat gia' USING ERRCODE = '42501';
    END IF;

    SELECT dx."DeXuatID", dx."KhuVucID", kv."SuKienID", dx."TrangThaiDuyet",
           dx."GiaHienTai", dx."GiaDeXuat",
           qt."CheDoDuyet", qt."NguongTuDuyetPhanTram", qt."TrangThaiKichHoat"
      INTO v_dx
      FROM public."DE_XUAT_GIA" dx
      JOIN public."KHU_VUC" kv ON kv."KhuVucID" = dx."KhuVucID"
      JOIN public."QUY_TAC_GIA" qt ON qt."QuyTacGiaID" = dx."QuyTacGiaID"
     WHERE dx."DeXuatID" = p_de_xuat_id;

    IF NOT FOUND OR NOT COALESCE(public.co_quyen_dinh_gia(v_dx."SuKienID"), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen duyet de xuat gia' USING ERRCODE = '42501';
    END IF;

    IF v_dx."TrangThaiDuyet" <> 'PENDING' THEN
        RETURN jsonb_build_object('ketQua', 'BO_QUA', 'ma', 'DE_XUAT_DA_XU_LY',
                                  'deXuatId', p_de_xuat_id, 'khuVucId', v_dx."KhuVucID");
    END IF;

    IF v_dx."CheDoDuyet" <> 'TU_DONG' OR NOT v_dx."TrangThaiKichHoat" THEN
        RETURN jsonb_build_object('ketQua', 'CAN_BTC_DUYET', 'ma', 'KHONG_BAT_TU_DUYET',
                                  'deXuatId', p_de_xuat_id, 'khuVucId', v_dx."KhuVucID");
    END IF;

    v_pct := ROUND(ABS(v_dx."GiaDeXuat" - v_dx."GiaHienTai") / NULLIF(v_dx."GiaHienTai", 0) * 100, 2);
    IF v_pct IS NULL OR v_pct > v_dx."NguongTuDuyetPhanTram" THEN
        RETURN jsonb_build_object('ketQua', 'CAN_BTC_DUYET', 'ma', 'VUOT_NGUONG_TU_DUYET',
                                  'deXuatId', p_de_xuat_id, 'khuVucId', v_dx."KhuVucID",
                                  'tyLePhanTram', v_pct, 'nguongPhanTram', v_dx."NguongTuDuyetPhanTram");
    END IF;

    -- Di qua dung ham duyet thu cong: PriceGuard, khoa, khung san-tran, nhat ky giu nguyen.
    v_ket_qua := public.duyet_de_xuat_gia(
        p_de_xuat_id,
        format('[TU_DONG] Trong gioi han %s%% (de xuat doi %s%%)', v_dx."NguongTuDuyetPhanTram", v_pct),
        NULL
    );
    RETURN v_ket_qua || jsonb_build_object('tuDong', TRUE, 'nguongPhanTram', v_dx."NguongTuDuyetPhanTram");
END;
$$;

REVOKE ALL ON FUNCTION public.tu_duyet_de_xuat_gia(BIGINT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.tu_duyet_de_xuat_gia(BIGINT) TO authenticated;

NOTIFY pgrst, 'reload schema';
