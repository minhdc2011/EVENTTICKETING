-- Dem ve cua khu DUNG (khong co dong GHE) vao so lieu dinh gia.
--
-- Truoc day lay_so_lieu_dinh_gia chi dem GHE.TrangThai = 'DA_BAN', nen khu dung (GA, Fanzone...) luon bi coi la
-- 0 ve ban va engine de xuat giam gia mai. Nay n_sold va so_ban_6h cong them so luong ve da thanh toan
-- (CHI_TIET_GIU_CHO.GheID IS NULL, GIU_CHO.TrangThai = 'CONVERTED'; thoi diem lay GIU_CHO.NgayCapNhat).
-- Chu ky tra ve, quyen va moi cot khac giu nguyen tu 20261113090000.

CREATE OR REPLACE FUNCTION public.lay_so_lieu_dinh_gia(p_su_kien_id INT)
RETURNS TABLE (
    khu_vuc_id INT,
    suat_dien_id BIGINT,
    su_kien_id INT,
    ma_khu_vuc VARCHAR(50),
    ten_khu_vuc VARCHAR(150),
    trang_thai_suat VARCHAR(30),
    thoi_gian_mo_ban TIMESTAMPTZ,
    thoi_gian_dong_ban TIMESTAMPTZ,
    thoi_gian_bat_dau TIMESTAMPTZ,
    dang_mo_ban BOOLEAN,
    gia_hien_hanh NUMERIC(15,2),
    quy_tac_gia_id BIGINT,
    co_quy_tac BOOLEAN,
    kich_hoat BOOLEAN,
    gia_goc NUMERIC(12,2),
    gia_san NUMERIC(12,2),
    gia_tran NUMERIC(12,2),
    buoc_nhay NUMERIC(12,2),
    bien_do NUMERIC(5,4),
    nguong_thap NUMERIC(5,4),
    nguong_cao NUMERIC(5,4),
    trong_so_lap_day NUMERIC(5,4),
    trong_so_toc_do NUMERIC(5,4),
    trong_so_thoi_gian NUMERIC(5,4),
    n_total INT,
    n_sold INT,
    n_hold INT,
    so_ban_6h INT,
    v_actual NUMERIC,
    t_rem_gio NUMERIC,
    tong_gio_mo_ban NUMERIC,
    v_target NUMERIC,
    de_xuat_pending_id BIGINT,
    co_pending BOOLEAN,
    mo_phong BOOLEAN,
    thoi_diem_tinh TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_now TIMESTAMPTZ := now();
BEGIN
    IF NOT COALESCE(public.co_quyen_dinh_gia(p_su_kien_id), FALSE) THEN
        RAISE EXCEPTION 'Khong co quyen xem so lieu dinh gia cua su kien'
            USING ERRCODE = '42501';
    END IF;

    IF p_su_kien_id IS NULL THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        kv."KhuVucID" AS khu_vuc_id,
        sd."SuatDienID" AS suat_dien_id,
        kv."SuKienID" AS su_kien_id,
        kv."MaKhuVuc" AS ma_khu_vuc,
        kv."TenKhuVuc" AS ten_khu_vuc,
        sd."TrangThai" AS trang_thai_suat,
        sd."ThoiGianMoBanVe" AS thoi_gian_mo_ban,
        sd."ThoiGianDongBanVe" AS thoi_gian_dong_ban,
        sd."ThoiGianBatDau" AS thoi_gian_bat_dau,
        public.suat_dien_dang_mo_ban(p_su_kien_id, sd."SuatDienID") AS dang_mo_ban,
        kv."GiaVeNiemYet" AS gia_hien_hanh,
        qt."QuyTacGiaID" AS quy_tac_gia_id,
        (qt."QuyTacGiaID" IS NOT NULL) AS co_quy_tac,
        COALESCE(qt."TrangThaiKichHoat", FALSE) AS kich_hoat,
        qt."GiaGoc" AS gia_goc,
        qt."GiaSan" AS gia_san,
        qt."GiaTran" AS gia_tran,
        qt."BuocNhayGia" AS buoc_nhay,
        qt."BienDoToiDaMoiChuKy" AS bien_do,
        qt."NguongLapDayThap" AS nguong_thap,
        qt."NguongLapDayCao" AS nguong_cao,
        qt."TrongSoLapDay" AS trong_so_lap_day,
        qt."TrongSoTocDoBan" AS trong_so_toc_do,
        qt."TrongSoThoiGian" AS trong_so_thoi_gian,
        kv."TongSoGhe" AS n_total,
        COALESCE(gs.n_sold, 0) AS n_sold,
        COALESCE(gh.n_hold, 0) AS n_hold,
        COALESCE(gs.so_ban_6h, 0) AS so_ban_6h,
        (COALESCE(gs.so_ban_6h, 0)::NUMERIC / 6.0) AS v_actual,
        CASE
            WHEN sd."ThoiGianBatDau" IS NOT NULL AND isfinite(sd."ThoiGianBatDau")
            THEN GREATEST(EXTRACT(EPOCH FROM (sd."ThoiGianBatDau" - v_now)) / 3600.0, 0)::NUMERIC
            ELSE NULL
        END AS t_rem_gio,
        CASE
            WHEN sd."ThoiGianMoBanVe" IS NOT NULL AND isfinite(sd."ThoiGianMoBanVe")
                 AND isfinite(COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau"))
                 AND COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau") > sd."ThoiGianMoBanVe"
            THEN (EXTRACT(EPOCH FROM (COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau") - sd."ThoiGianMoBanVe")) / 3600.0)::NUMERIC
            ELSE NULL
        END AS tong_gio_mo_ban,
        CASE
            WHEN sd."ThoiGianMoBanVe" IS NOT NULL AND isfinite(sd."ThoiGianMoBanVe")
                 AND isfinite(COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau"))
                 AND COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau") > sd."ThoiGianMoBanVe"
            THEN (
                kv."TongSoGhe"::NUMERIC
                / (EXTRACT(EPOCH FROM (COALESCE(sd."ThoiGianDongBanVe", sd."ThoiGianBatDau") - sd."ThoiGianMoBanVe")) / 3600.0)
            )::NUMERIC
            ELSE NULL
        END AS v_target,
        pd."DeXuatID" AS de_xuat_pending_id,
        (pd."DeXuatID" IS NOT NULL) AS co_pending,
        COALESCE(LOWER(ch."TuyChonMoRong"->>'moPhong') = 'true', FALSE) AS mo_phong,
        v_now AS thoi_diem_tinh
    FROM public."KHU_VUC" kv
    JOIN public."SUAT_DIEN" sd
      ON sd."SuatDienID" = kv."SuatDienID"
     AND sd."SuKienID" = kv."SuKienID"
    LEFT JOIN public."QUY_TAC_GIA" qt
      ON qt."KhuVucID" = kv."KhuVucID"
    LEFT JOIN public."CAU_HINH_SU_KIEN" ch
      ON ch."SuKienID" = kv."SuKienID"
    LEFT JOIN LATERAL (
        -- Ghe ngoi: dem ghe DA_BAN. Khu dung (khong co dong GHE): dem so luong ve da thanh toan (GIU_CHO CONVERTED).
        SELECT
            (gg.n_ghe + dd.n_dung)::INT AS n_sold,
            (gg.ghe_6h + dd.n_dung_6h)::INT AS so_ban_6h
        FROM (
            SELECT
                COUNT(*) FILTER (WHERE g."TrangThai" = 'DA_BAN')::INT AS n_ghe,
                COUNT(*) FILTER (
                    WHERE g."TrangThai" = 'DA_BAN'
                      AND g."NgayCapNhatTrangThai" IS NOT NULL
                      AND g."NgayCapNhatTrangThai" >= v_now - INTERVAL '6 hours'
                      AND g."NgayCapNhatTrangThai" <= v_now
                )::INT AS ghe_6h
            FROM public."GHE" g
            WHERE g."KhuVucID" = kv."KhuVucID"
        ) gg,
        (
            SELECT
                COALESCE(SUM(ct."SoLuong"), 0)::INT AS n_dung,
                COALESCE(SUM(ct."SoLuong") FILTER (
                    WHERE gc."NgayCapNhat" >= v_now - INTERVAL '6 hours' AND gc."NgayCapNhat" <= v_now
                ), 0)::INT AS n_dung_6h
            FROM public."CHI_TIET_GIU_CHO" ct
            JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
            WHERE ct."KhuVucID" = kv."KhuVucID"
              AND ct."GheID" IS NULL
              AND gc."SuKienID" = kv."SuKienID"
              AND gc."SuatDienID" = kv."SuatDienID"
              AND gc."TrangThai" = 'CONVERTED'
        ) dd
    ) gs ON TRUE
    LEFT JOIN LATERAL (
        SELECT COALESCE(SUM(ct."SoLuong"), 0)::INT AS n_hold
        FROM public."CHI_TIET_GIU_CHO" ct
        JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
        WHERE ct."KhuVucID" = kv."KhuVucID"
          AND gc."SuKienID" = kv."SuKienID"
          AND gc."SuatDienID" = kv."SuatDienID"
          AND gc."TrangThai" = 'ACTIVE'
          AND gc."HetHanLuc" > v_now
    ) gh ON TRUE
    LEFT JOIN LATERAL (
        SELECT dx."DeXuatID"
        FROM public."DE_XUAT_GIA" dx
        WHERE dx."KhuVucID" = kv."KhuVucID"
          AND dx."TrangThaiDuyet" = 'PENDING'
        ORDER BY dx."ThoiGianDeXuat" DESC, dx."DeXuatID" DESC
        LIMIT 1
    ) pd ON TRUE
    WHERE kv."SuKienID" = p_su_kien_id
      AND sd."SuKienID" = p_su_kien_id
    ORDER BY sd."SuatDienID" ASC, kv."KhuVucID" ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.lay_so_lieu_dinh_gia(INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lay_so_lieu_dinh_gia(INT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
