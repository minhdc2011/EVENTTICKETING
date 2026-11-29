-- Che do thu nghiem theo tung su kien + dat lai de demo lap lai duoc.
--
-- Truoc day co mo phong (moPhong) duoc bat bang SQL thu cong cho Super Concert. Nay chu so huu / quan tri bat
-- duoc cho BAT KY su kien nao, va chi khi co bat thi moi co Gia lap va Dat lai (chong xoa nham su kien that).
--
--  bat_che_do_thu_nghiem(p_su_kien_id, p_bat)   ghi CAU_HINH_SU_KIEN.TuyChonMoRong: moPhong, moPhongBatBoi, moPhongBatLuc
--  dat_lai_su_kien_thu_nghiem(p_su_kien_id)     chi chay khi co che do thu nghiem: xoa luot giu cho / mua ve, tra ghe
--                                               ve TRONG, het han de xuat cho duyet, dua gia khan gia ve GiaGoc cua
--                                               quy tac (qua ham SECURITY DEFINER, vi trigger chan sua gia truc tiep).
-- NHAT_KY_GIA va NHAT_KY_DINH_GIA la nhat ky bat bien nen KHONG bi xoa; viec dua gia ve gia goc de lai mot dong
-- NHAT_KY_GIA loai KHOI_TAO (khong hien thanh "tang/giam" cho khan gia).

-- ----------------------------------------------------------------------------
-- 1. Bat / tat che do thu nghiem
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bat_che_do_thu_nghiem(p_su_kien_id INT, p_bat BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_role TEXT := COALESCE(auth.role(), 'unknown');
BEGIN
    IF v_role = 'service_role' OR v_uid IS NULL THEN
        RAISE EXCEPTION 'Khong co quyen doi che do thu nghiem' USING ERRCODE = '42501';
    END IF;
    IF p_bat IS NULL THEN
        RAISE EXCEPTION 'THAM_SO_KHONG_HOP_LE' USING ERRCODE = '22023', DETAIL = 'p_bat khong duoc NULL';
    END IF;
    IF p_su_kien_id IS NULL OR NOT COALESCE(public.co_quyen_dinh_gia(p_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen doi che do thu nghiem' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public."CAU_HINH_SU_KIEN" ("SuKienID", "TuyChonMoRong")
    VALUES (
        p_su_kien_id,
        jsonb_build_object('moPhong', p_bat, 'moPhongBatBoi', v_uid, 'moPhongBatLuc', now())
    )
    ON CONFLICT ("SuKienID") DO UPDATE
        SET "TuyChonMoRong" = COALESCE(public."CAU_HINH_SU_KIEN"."TuyChonMoRong", '{}'::JSONB)
            || jsonb_build_object('moPhong', p_bat, 'moPhongBatBoi', v_uid, 'moPhongBatLuc', now());

    RETURN jsonb_build_object('suKienId', p_su_kien_id, 'cheDoThuNghiem', p_bat);
END;
$$;

REVOKE ALL ON FUNCTION public.bat_che_do_thu_nghiem(INT, BOOLEAN) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.bat_che_do_thu_nghiem(INT, BOOLEAN) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Dat lai su kien thu nghiem
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dat_lai_su_kien_thu_nghiem(p_su_kien_id INT)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_role TEXT := COALESCE(auth.role(), 'unknown');
    v_bat BOOLEAN;
    v_so_chi_tiet INT := 0;
    v_so_giu_cho INT := 0;
    v_so_ghe INT := 0;
    v_so_mo_phong INT := 0;
    v_so_de_xuat INT := 0;
    v_so_gia INT := 0;
    r RECORD;
    v_pct NUMERIC;
BEGIN
    IF v_role = 'service_role' OR v_uid IS NULL THEN
        RAISE EXCEPTION 'Khong co quyen dat lai su kien' USING ERRCODE = '42501';
    END IF;
    IF p_su_kien_id IS NULL OR NOT COALESCE(public.co_quyen_dinh_gia(p_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen dat lai su kien' USING ERRCODE = '42501';
    END IF;

    SELECT COALESCE(LOWER(ch."TuyChonMoRong"->>'moPhong') = 'true', FALSE)
      INTO v_bat
      FROM public."CAU_HINH_SU_KIEN" ch
     WHERE ch."SuKienID" = p_su_kien_id;
    IF NOT COALESCE(v_bat, FALSE) THEN
        RAISE EXCEPTION 'SU_KIEN_KHONG_O_CHE_DO_THU_NGHIEM'
            USING ERRCODE = '22023', DETAIL = 'Chi dat lai duoc su kien da bat che do thu nghiem';
    END IF;

    -- Khoa cac khu vuc cua su kien (cung thu tu khoa KHU_VUC truoc nhu duyet_de_xuat_gia).
    PERFORM 1 FROM public."KHU_VUC" kv WHERE kv."SuKienID" = p_su_kien_id ORDER BY kv."KhuVucID" FOR UPDATE;

    UPDATE public."DE_XUAT_GIA" dx
       SET "TrangThaiDuyet" = 'EXPIRED', "GhiChuDuyet" = 'DAT_LAI_THU_NGHIEM',
           "NguoiDuyetID" = NULL, "ThoiGianDuyet" = NULL
     WHERE dx."TrangThaiDuyet" = 'PENDING'
       AND dx."KhuVucID" IN (SELECT kv."KhuVucID" FROM public."KHU_VUC" kv WHERE kv."SuKienID" = p_su_kien_id);
    GET DIAGNOSTICS v_so_de_xuat = ROW_COUNT;

    DELETE FROM public."CHI_TIET_GIU_CHO" ct
     WHERE ct."GiuChoID" IN (SELECT gc."GiuChoID" FROM public."GIU_CHO" gc WHERE gc."SuKienID" = p_su_kien_id);
    GET DIAGNOSTICS v_so_chi_tiet = ROW_COUNT;
    DELETE FROM public."GIU_CHO" gc WHERE gc."SuKienID" = p_su_kien_id;
    GET DIAGNOSTICS v_so_giu_cho = ROW_COUNT;

    UPDATE public."GHE" g
       SET "TrangThai" = 'TRONG', "NgayCapNhatTrangThai" = NULL
     WHERE g."TrangThai" <> 'TRONG'
       AND g."KhuVucID" IN (SELECT kv."KhuVucID" FROM public."KHU_VUC" kv WHERE kv."SuKienID" = p_su_kien_id);
    GET DIAGNOSTICS v_so_ghe = ROW_COUNT;

    DELETE FROM public."MO_PHONG_GHE" m WHERE m."SuKienID" = p_su_kien_id;
    GET DIAGNOSTICS v_so_mo_phong = ROW_COUNT;

    -- Dua gia khan gia ve gia goc cua quy tac. Moi lan doi de lai mot dong NHAT_KY_GIA (bat bien).
    FOR r IN
        SELECT kv."KhuVucID" AS khu_id, kv."GiaVeNiemYet" AS gia, qt."GiaGoc" AS goc
          FROM public."KHU_VUC" kv
          JOIN public."QUY_TAC_GIA" qt ON qt."KhuVucID" = kv."KhuVucID"
         WHERE kv."SuKienID" = p_su_kien_id
           AND kv."GiaVeNiemYet" IS DISTINCT FROM qt."GiaGoc"
         ORDER BY kv."KhuVucID"
    LOOP
        v_pct := CASE WHEN r.gia > 0 THEN ROUND((r.goc - r.gia) / r.gia * 100, 2) ELSE 0 END;
        UPDATE public."KHU_VUC" kv SET "GiaVeNiemYet" = r.goc WHERE kv."KhuVucID" = r.khu_id;
        INSERT INTO public."NHAT_KY_GIA" (
            "KhuVucID", "LoaiBienDong", "GiaCu", "GiaMoi", "TyLeThayDoiPhanTram",
            "LyDoThayDoi", "NguoiThucHienID", "ThoiGianApDung"
        ) VALUES (
            r.khu_id, 'KHOI_TAO', r.gia, r.goc, LEAST(GREATEST(v_pct, -9999.99), 9999.99),
            'Dat lai su kien thu nghiem ve gia goc', v_uid, now()
        );
        v_so_gia := v_so_gia + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'suKienId', p_su_kien_id,
        'luotGiuChoDaXoa', v_so_giu_cho,
        'chiTietDaXoa', v_so_chi_tiet,
        'gheDaTraVeTrong', v_so_ghe,
        'soGiaLapDaXoa', v_so_mo_phong,
        'deXuatDaHetHan', v_so_de_xuat,
        'khuDuaVeGiaGoc', v_so_gia
    );
END;
$$;

REVOKE ALL ON FUNCTION public.dat_lai_su_kien_thu_nghiem(INT) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.dat_lai_su_kien_thu_nghiem(INT) TO authenticated;

NOTIFY pgrst, 'reload schema';
