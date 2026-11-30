-- ============================================================================
-- Sprint 2 - luu_quy_tac_gia: chan ba trong so cung bang 0 khi bat dinh gia dong
--
-- Van de (kiem tra cau hinh gia 30/11/2026): luu duoc (0, 0, 0) cho trong so lap day / toc do ban / thoi gian
-- trong khi che do van la "he thong de xuat, toi duyet"; gia khong bao gio doi nhung BTC khong biet.
--
-- Sua: them dung mot nhanh kiem tra vao luu_quy_tac_gia (CREATE OR REPLACE, giu nguyen moi phan khac, chu ky,
-- quyen EXECUTE). Loi tra ve cung dang QUY_TAC_GIA_KHONG_HOP_LE (ERRCODE 22023) voi truong p_trong_so_lap_day,
-- nen service/UI khong phai doi. Khi p_trang_thai_kich_hoat = FALSE thi (0, 0, 0) van hop le.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.luu_quy_tac_gia(
    p_khu_vuc_id INT,
    p_gia_goc NUMERIC,
    p_gia_san NUMERIC,
    p_gia_tran NUMERIC,
    p_buoc_nhay_gia NUMERIC,
    p_bien_do_toi_da NUMERIC,
    p_nguong_lap_day_thap NUMERIC,
    p_nguong_lap_day_cao NUMERIC,
    p_trong_so_lap_day NUMERIC,
    p_trong_so_toc_do_ban NUMERIC,
    p_trong_so_thoi_gian NUMERIC,
    p_trang_thai_kich_hoat BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_role VARCHAR(30) := COALESCE(auth.role(), 'unknown');
    v_is_service BOOLEAN := (auth.role() = 'service_role');
    v_su_kien_id INT;
    v_suat_dien_id BIGINT;
    v_gia_hien_hanh NUMERIC(15,2);
    v_vai_tro_to_chuc VARCHAR(20);

    v_field TEXT;
    v_raw NUMERIC;
    v_scale INT;
    v_val NUMERIC;
    v_max NUMERIC;

    v_gia_goc NUMERIC(12,2);
    v_gia_san NUMERIC(12,2);
    v_gia_tran NUMERIC(12,2);
    v_buoc NUMERIC(12,2);
    v_bien_do NUMERIC(5,4);
    v_ng_thap NUMERIC(5,4);
    v_ng_cao NUMERIC(5,4);
    v_ts_lap_day NUMERIC(5,4);
    v_ts_toc_do NUMERIC(5,4);
    v_ts_thoi_gian NUMERIC(5,4);

    v_old_found BOOLEAN := FALSE;
    v_old_json JSONB;
    v_old_san NUMERIC(12,2);
    v_old_tran NUMERIC(12,2);

    v_qt_id BIGINT;
    v_new_json JSONB;
    v_ids BIGINT[] := '{}';
    v_dx_id BIGINT;
    v_tham_so JSONB;
    v_nhat_ky_id BIGINT;
    v_canh_bao JSONB := '[]'::JSONB;
BEGIN
    -- Step 1 (unlocked): resolve the verified event, then check permission.
    SELECT kv."SuKienID", kv."SuatDienID"
      INTO v_su_kien_id, v_suat_dien_id
      FROM public."KHU_VUC" kv
      JOIN public."SUAT_DIEN" sd
        ON sd."SuatDienID" = kv."SuatDienID"
       AND sd."SuKienID" = kv."SuKienID"
     WHERE kv."KhuVucID" = p_khu_vuc_id;

    IF NOT FOUND THEN
        IF v_is_service THEN
            RAISE EXCEPTION 'Khu vuc khong ton tai'
                USING ERRCODE = 'P0002';
        END IF;
        RAISE EXCEPTION 'Khong co quyen cau hinh quy tac gia'
            USING ERRCODE = '42501';
    END IF;

    IF NOT COALESCE(public.co_quyen_dinh_gia(v_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen cau hinh quy tac gia'
            USING ERRCODE = '42501';
    END IF;

    -- Validation: one 22023 per field, in parameter order. Per field the order is
    -- NULL -> non-finite (on the RAW value, before ROUND) -> ROUND to column scale
    -- -> column precision -> (below) domain rules on the rounded values.
    FOR v_field, v_raw, v_scale, v_max IN
        SELECT t.f, t.v, t.s, t.m
          FROM (VALUES
              (1, 'p_gia_goc',              p_gia_goc,              2, 10000000000::NUMERIC),
              (2, 'p_gia_san',              p_gia_san,              2, 10000000000::NUMERIC),
              (3, 'p_gia_tran',             p_gia_tran,             2, 10000000000::NUMERIC),
              (4, 'p_buoc_nhay_gia',        p_buoc_nhay_gia,        2, 10000000000::NUMERIC),
              (5, 'p_bien_do_toi_da',       p_bien_do_toi_da,       4, 10::NUMERIC),
              (6, 'p_nguong_lap_day_thap',  p_nguong_lap_day_thap,  4, 10::NUMERIC),
              (7, 'p_nguong_lap_day_cao',   p_nguong_lap_day_cao,   4, 10::NUMERIC),
              (8, 'p_trong_so_lap_day',     p_trong_so_lap_day,     4, 10::NUMERIC),
              (9, 'p_trong_so_toc_do_ban',  p_trong_so_toc_do_ban,  4, 10::NUMERIC),
              (10, 'p_trong_so_thoi_gian',  p_trong_so_thoi_gian,   4, 10::NUMERIC)
          ) AS t(n, f, v, s, m)
         ORDER BY t.n
    LOOP
        IF v_raw IS NULL THEN
            RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: %', v_field
                USING ERRCODE = '22023', DETAIL = format('Tham so %s khong duoc NULL', v_field);
        END IF;
        IF v_raw IN ('NaN'::NUMERIC, 'Infinity'::NUMERIC, '-Infinity'::NUMERIC) THEN
            RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: %', v_field
                USING ERRCODE = '22023', DETAIL = format('Tham so %s phai la so huu han', v_field);
        END IF;
        v_val := ROUND(v_raw, v_scale);
        IF ABS(v_val) >= v_max THEN
            RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: %', v_field
                USING ERRCODE = '22023', DETAIL = format('Tham so %s vuot do chinh xac cua cot', v_field);
        END IF;
    END LOOP;

    IF p_trang_thai_kich_hoat IS NULL THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_trang_thai_kich_hoat'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_trang_thai_kich_hoat khong duoc NULL';
    END IF;

    v_gia_goc := ROUND(p_gia_goc, 2);
    v_gia_san := ROUND(p_gia_san, 2);
    v_gia_tran := ROUND(p_gia_tran, 2);
    v_buoc := ROUND(p_buoc_nhay_gia, 2);
    v_bien_do := ROUND(p_bien_do_toi_da, 4);
    v_ng_thap := ROUND(p_nguong_lap_day_thap, 4);
    v_ng_cao := ROUND(p_nguong_lap_day_cao, 4);
    v_ts_lap_day := ROUND(p_trong_so_lap_day, 4);
    v_ts_toc_do := ROUND(p_trong_so_toc_do_ban, 4);
    v_ts_thoi_gian := ROUND(p_trong_so_thoi_gian, 4);

    IF v_gia_san <= 0 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_gia_san'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_gia_san phai > 0';
    END IF;
    IF v_gia_goc < v_gia_san THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_gia_goc'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_gia_goc phai >= p_gia_san';
    END IF;
    IF v_gia_tran < v_gia_goc THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_gia_tran'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_gia_tran phai >= p_gia_goc';
    END IF;
    IF v_buoc <= 0 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_buoc_nhay_gia'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_buoc_nhay_gia phai > 0';
    END IF;
    IF v_bien_do <= 0 OR v_bien_do > 1 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_bien_do_toi_da'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_bien_do_toi_da phai thuoc (0, 1]';
    END IF;
    IF v_ng_thap < 0 OR v_ng_thap > 1 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_nguong_lap_day_thap'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_nguong_lap_day_thap phai thuoc [0, 1]';
    END IF;
    IF v_ng_cao < 0 OR v_ng_cao > 1 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_nguong_lap_day_cao'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_nguong_lap_day_cao phai thuoc [0, 1]';
    END IF;
    IF v_ng_thap >= v_ng_cao THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_nguong_lap_day_thap'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_nguong_lap_day_thap phai < p_nguong_lap_day_cao';
    END IF;
    IF v_ts_lap_day < 0 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_trong_so_lap_day'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_trong_so_lap_day phai >= 0';
    END IF;
    IF v_ts_toc_do < 0 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_trong_so_toc_do_ban'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_trong_so_toc_do_ban phai >= 0';
    END IF;
    IF v_ts_thoi_gian < 0 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_trong_so_thoi_gian'
            USING ERRCODE = '22023', DETAIL = 'Tham so p_trong_so_thoi_gian phai >= 0';
    END IF;
    -- Ba trong so cung bang 0 khi dang bat dinh gia dong: cong thuc luon cho muc doi 0%, gia khong bao gio doi nhung
    -- BTC van tuong dinh gia dong dang chay. Tat dinh gia dong (p_trang_thai_kich_hoat = FALSE) thi 0 la hop le.
    -- p_trang_thai_kich_hoat da duoc kiem tra khac NULL o buoc tren.
    IF p_trang_thai_kich_hoat IS TRUE
       AND v_ts_lap_day = 0 AND v_ts_toc_do = 0 AND v_ts_thoi_gian = 0 THEN
        RAISE EXCEPTION 'QUY_TAC_GIA_KHONG_HOP_LE: p_trong_so_lap_day'
            USING ERRCODE = '22023',
                  DETAIL = 'Ba tham so trong so khong duoc cung bang 0 khi p_trang_thai_kich_hoat = TRUE';
    END IF;

    -- Step 2a (locked): KHU_VUC FOR UPDATE, then re-verify the link under the lock.
    SELECT kv."GiaVeNiemYet"
      INTO v_gia_hien_hanh
      FROM public."KHU_VUC" kv
      JOIN public."SUAT_DIEN" sd
        ON sd."SuatDienID" = kv."SuatDienID"
       AND sd."SuKienID" = kv."SuKienID"
     WHERE kv."KhuVucID" = p_khu_vuc_id
       AND kv."SuKienID" = v_su_kien_id
       AND kv."SuatDienID" = v_suat_dien_id
       FOR UPDATE OF kv;

    IF NOT FOUND THEN
        IF v_is_service THEN
            RAISE EXCEPTION 'Khu vuc khong con ton tai hoac da doi lien ket'
                USING ERRCODE = 'P0002';
        END IF;
        RAISE EXCEPTION 'Khong co quyen cau hinh quy tac gia'
            USING ERRCODE = '42501';
    END IF;

    -- Step 2b: QUY_TAC_GIA FOR UPDATE (if it exists); capture the old snapshot.
    SELECT TRUE, to_jsonb(qt.*), qt."GiaSan", qt."GiaTran"
      INTO v_old_found, v_old_json, v_old_san, v_old_tran
      FROM public."QUY_TAC_GIA" qt
     WHERE qt."KhuVucID" = p_khu_vuc_id
       FOR UPDATE;
    v_old_found := COALESCE(v_old_found, FALSE);

    -- Step 2c: PENDING proposals outside the NEW frame, FOR UPDATE ORDER BY DeXuatID.
    FOR v_dx_id IN
        SELECT dx."DeXuatID"
          FROM public."DE_XUAT_GIA" dx
         WHERE dx."KhuVucID" = p_khu_vuc_id
           AND dx."TrangThaiDuyet" = 'PENDING'
           AND (dx."GiaDeXuat" < v_gia_san OR dx."GiaDeXuat" > v_gia_tran)
         ORDER BY dx."DeXuatID"
           FOR UPDATE
    LOOP
        v_ids := v_ids || v_dx_id;
    END LOOP;

    -- Write the rule (the zone lock also serializes the very first creation).
    INSERT INTO public."QUY_TAC_GIA" AS qt (
        "KhuVucID", "GiaGoc", "GiaSan", "GiaTran", "BuocNhayGia",
        "BienDoToiDaMoiChuKy", "NguongLapDayThap", "NguongLapDayCao",
        "TrongSoLapDay", "TrongSoTocDoBan", "TrongSoThoiGian",
        "TrangThaiKichHoat", "NguoiCapNhatID", "NgayTao", "NgayCapNhat"
    ) VALUES (
        p_khu_vuc_id, v_gia_goc, v_gia_san, v_gia_tran, v_buoc,
        v_bien_do, v_ng_thap, v_ng_cao,
        v_ts_lap_day, v_ts_toc_do, v_ts_thoi_gian,
        p_trang_thai_kich_hoat, v_uid, now(), now()
    )
    ON CONFLICT ("KhuVucID") DO UPDATE SET
        "GiaGoc" = EXCLUDED."GiaGoc",
        "GiaSan" = EXCLUDED."GiaSan",
        "GiaTran" = EXCLUDED."GiaTran",
        "BuocNhayGia" = EXCLUDED."BuocNhayGia",
        "BienDoToiDaMoiChuKy" = EXCLUDED."BienDoToiDaMoiChuKy",
        "NguongLapDayThap" = EXCLUDED."NguongLapDayThap",
        "NguongLapDayCao" = EXCLUDED."NguongLapDayCao",
        "TrongSoLapDay" = EXCLUDED."TrongSoLapDay",
        "TrongSoTocDoBan" = EXCLUDED."TrongSoTocDoBan",
        "TrongSoThoiGian" = EXCLUDED."TrongSoThoiGian",
        "TrangThaiKichHoat" = EXCLUDED."TrangThaiKichHoat",
        "NguoiCapNhatID" = EXCLUDED."NguoiCapNhatID",
        "NgayCapNhat" = now()
    RETURNING qt."QuyTacGiaID", to_jsonb(qt.*)
         INTO v_qt_id, v_new_json;

    -- Narrowing: expire PENDING proposals outside the new frame (TTL ignored).
    IF COALESCE(array_length(v_ids, 1), 0) > 0 THEN
        UPDATE public."DE_XUAT_GIA" dx
           SET "TrangThaiDuyet" = 'EXPIRED',
               "GhiChuDuyet" = 'CAU_HINH_THU_HEP_KHUNG',
               "NguoiDuyetID" = NULL,
               "ThoiGianDuyet" = NULL
         WHERE dx."DeXuatID" = ANY (v_ids)
           AND dx."TrangThaiDuyet" = 'PENDING';
    END IF;

    IF v_gia_hien_hanh IS NOT NULL
       AND (v_gia_hien_hanh < v_gia_san OR v_gia_hien_hanh > v_gia_tran) THEN
        v_canh_bao := jsonb_build_array(jsonb_build_object(
            'ma', 'GIA_HIEN_HANH_NGOAI_KHUNG',
            'giaHienHanh', v_gia_hien_hanh,
            'giaSan', v_gia_san,
            'giaTran', v_gia_tran
        ));
    END IF;

    -- Audit (same transaction).
    IF v_uid IS NOT NULL THEN
        SELECT tv."VaiTro"
          INTO v_vai_tro_to_chuc
          FROM public."SU_KIEN" sk
          JOIN public."THANH_VIEN_TO_CHUC" tv ON tv."ToChucID" = sk."ToChucID"
         WHERE sk."SuKienID" = v_su_kien_id
           AND tv."NguoiDungID" = v_uid
         LIMIT 1;
    END IF;

    v_tham_so := jsonb_build_object(
        'giaGoc', v_gia_goc, 'giaSan', v_gia_san, 'giaTran', v_gia_tran,
        'buocNhayGia', v_buoc, 'bienDoToiDaMoiChuKy', v_bien_do,
        'nguongLapDayThap', v_ng_thap, 'nguongLapDayCao', v_ng_cao,
        'trongSoLapDay', v_ts_lap_day, 'trongSoTocDoBan', v_ts_toc_do,
        'trongSoThoiGian', v_ts_thoi_gian,
        'trangThaiKichHoat', p_trang_thai_kich_hoat
    );

    INSERT INTO public."NHAT_KY_DINH_GIA" (
        "LoaiHanhDong", "KhuVucID", "SuatDienID", "SuKienID", "QuyTacGiaID",
        "KhuVucIDDauVao", "NguoiThucHienID", "VaiTroXacThuc", "VaiTroToChuc",
        "DuLieuTruoc", "DuLieuSau", "GiaHienHanh", "ThamSo"
    ) VALUES (
        CASE WHEN v_old_found THEN 'CAP_NHAT_QUY_TAC' ELSE 'TAO_QUY_TAC' END,
        p_khu_vuc_id, v_suat_dien_id, v_su_kien_id, v_qt_id,
        p_khu_vuc_id, v_uid, v_role, v_vai_tro_to_chuc,
        CASE WHEN v_old_found THEN v_old_json ELSE NULL END,
        v_new_json, v_gia_hien_hanh, v_tham_so
    )
    RETURNING "NhatKyDinhGiaID" INTO v_nhat_ky_id;

    IF COALESCE(array_length(v_ids, 1), 0) > 0 THEN
        INSERT INTO public."NHAT_KY_DINH_GIA" (
            "LoaiHanhDong", "KhuVucID", "SuatDienID", "SuKienID", "QuyTacGiaID",
            "DeXuatID", "KhuVucIDDauVao", "DeXuatIDDauVao",
            "NguoiThucHienID", "VaiTroXacThuc", "VaiTroToChuc",
            "DuLieuTruoc", "DuLieuSau", "GiaHienHanh", "GiaThu", "ThamSo", "LyDo"
        )
        SELECT
            'HET_HIEU_LUC_DO_DOI_KHUNG',
            p_khu_vuc_id, v_suat_dien_id, v_su_kien_id, dx."QuyTacGiaID",
            dx."DeXuatID", p_khu_vuc_id, dx."DeXuatID",
            v_uid, v_role, v_vai_tro_to_chuc,
            jsonb_build_object(
                'trangThaiDuyet', 'PENDING',
                'giaDeXuat', dx."GiaDeXuat",
                'khungGia', jsonb_build_object('giaSan', v_old_san, 'giaTran', v_old_tran)
            ),
            jsonb_build_object(
                'trangThaiDuyet', dx."TrangThaiDuyet",
                'ghiChuDuyet', dx."GhiChuDuyet",
                'giaDeXuat', dx."GiaDeXuat",
                'khungGia', jsonb_build_object('giaSan', v_gia_san, 'giaTran', v_gia_tran)
            ),
            v_gia_hien_hanh, dx."GiaDeXuat", v_tham_so,
            'CAU_HINH_THU_HEP_KHUNG: GiaDeXuat nam ngoai khung gia moi ['
                || v_gia_san::TEXT || ', ' || v_gia_tran::TEXT || ']'
        FROM public."DE_XUAT_GIA" dx
        WHERE dx."DeXuatID" = ANY (v_ids)
        ORDER BY dx."DeXuatID";
    END IF;

    RETURN jsonb_build_object(
        'quyTacGiaId', v_qt_id,
        'khuVucId', p_khu_vuc_id,
        'suatDienId', v_suat_dien_id,
        'suKienId', v_su_kien_id,
        'taoMoi', NOT v_old_found,
        'canhBao', v_canh_bao,
        'deXuatHetHieuLuc', to_jsonb(v_ids),
        'nhatKyId', v_nhat_ky_id
    );
END;
$$;

REVOKE ALL ON FUNCTION public.luu_quy_tac_gia(
    INT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
    NUMERIC, NUMERIC, NUMERIC, BOOLEAN
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.luu_quy_tac_gia(
    INT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
    NUMERIC, NUMERIC, NUMERIC, BOOLEAN
) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
