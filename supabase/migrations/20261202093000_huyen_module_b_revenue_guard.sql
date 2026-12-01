-- Huyen / Module B: B1 loc cau gia (AI cham diem tung luot giu cho) + so lieu cho B2 RevenueGuard (JS).
-- Hop dong (2): chi_so_doanh_thu(p_suat_dien_id). Khong co mo hinh CAU_GIA kich hoat -> tra so tho, KHONG_LOC.
-- So "tho" tinh y het lay_so_lieu_dinh_gia cua Sprint 2 de teammate thay the 1-1.

-- Dac trung cua 1 luot giu cho, tinh tai thoi diem tao giu cho (giai thich trong tai lieu, muc 5.1).
CREATE OR REPLACE FUNCTION public._dac_trung_giu_cho(p_giu_cho_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'log_tuoi_tk_gio', ln(1 + GREATEST(COALESCE(extract(epoch FROM gc."NgayTao" - u.created_at) / 3600.0, 0), 0)),
    'so_giu_cho_24h', (SELECT count(*) FROM public."GIU_CHO" x
                       WHERE x."NguoiDungID" = gc."NguoiDungID"
                         AND x."NgayTao" > gc."NgayTao" - INTERVAL '24 hours' AND x."NgayTao" <= gc."NgayTao"),
    'ty_le_het_han_7d', (SELECT avg(CASE WHEN x."TrangThai" IN ('EXPIRED', 'RELEASED') THEN 1.0 ELSE 0.0 END)
                         FROM public."GIU_CHO" x
                         WHERE x."NguoiDungID" = gc."NguoiDungID" AND x."GiuChoID" <> gc."GiuChoID"
                           AND x."NgayTao" > gc."NgayTao" - INTERVAL '7 days' AND x."NgayTao" < gc."NgayTao"),
    'so_tk_cung_phien', (SELECT count(DISTINCT x."NguoiDungID") FROM public."GIU_CHO" x
                         WHERE x."PhienNguoiDung" = gc."PhienNguoiDung"
                           AND x."NgayTao" > gc."NgayTao" - INTERVAL '24 hours'),
    'log_giay_tu_mo_ban', ln(1 + GREATEST(extract(epoch FROM gc."NgayTao" - sd."ThoiGianMoBanVe"), 0)),
    'so_ve_trong_giu', (SELECT COALESCE(sum(ct."SoLuong"), 0) FROM public."CHI_TIET_GIU_CHO" ct WHERE ct."GiuChoID" = gc."GiuChoID"))
  FROM public."GIU_CHO" gc
  JOIN public."SUAT_DIEN" sd ON sd."SuatDienID" = gc."SuatDienID"
  LEFT JOIN auth.users u ON u.id = gc."NguoiDungID"
  WHERE gc."GiuChoID" = p_giu_cho_id;
$$;

-- Trong so cua 1 luot giu cho: vuot nguong -> 0; diem 0.5..nguong -> 1 - diem; con lai -> 1.
CREATE OR REPLACE FUNCTION public._trong_so_giu_cho(p_giu_cho_id UUID)
RETURNS NUMERIC
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT CASE WHEN (s->>'diem') IS NULL THEN 1
              WHEN (s->>'vuotNguong')::BOOLEAN THEN 0
              WHEN (s->>'diem')::NUMERIC >= 0.5 THEN 1 - (s->>'diem')::NUMERIC
              ELSE 1 END
  FROM (SELECT public.cham_diem_ai('CAU_GIA', public._dac_trung_giu_cho(p_giu_cho_id)) AS s) t;
$$;

-- Do co gian theo suat: trung binh cac lan doi gia da qua 24h, co rut ve tien nghiem (Bayesian shrinkage).
--   e_i = ln(q_sau/q_truoc) / ln(p_moi/p_cu),  eps = (sum e_i + k*eps0) / (n + k),  k = 3.
CREATE OR REPLACE FUNCTION public.uoc_luong_do_co_gian(p_suat_dien_id BIGINT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_eps0 NUMERIC;
  v_n INTEGER; v_tong NUMERIC; v_eps NUMERIC;
  k CONSTANT NUMERIC := 3;
BEGIN
  IF NOT public.co_quyen_dinh_gia(public._su_kien_cua_suat(p_suat_dien_id)) THEN
    RAISE EXCEPTION 'KHONG_CO_QUYEN' USING ERRCODE = '42501';
  END IF;
  v_eps0 := COALESCE((SELECT "DoCoGianMacDinh" FROM public."KE_HOACH_DOANH_THU" WHERE "SuatDienID" = p_suat_dien_id), -1.2);
  WITH thay_doi AS (
    SELECT nk."KhuVucID", nk."GiaCu", nk."GiaMoi", nk."ThoiGianApDung" AS t
    FROM public."NHAT_KY_GIA" nk JOIN public."KHU_VUC" kv ON kv."KhuVucID" = nk."KhuVucID"
    WHERE kv."SuatDienID" = p_suat_dien_id AND nk."LoaiBienDong" <> 'KHOI_TAO'
      AND nk."GiaCu" > 0 AND nk."GiaMoi" > 0 AND abs(ln(nk."GiaMoi" / nk."GiaCu")) >= 0.01
      AND nk."ThoiGianApDung" <= NOW() - INTERVAL '24 hours'
  ), luong AS (
    SELECT td.*,
      (SELECT COALESCE(sum(ct."SoLuong"), 0) FROM public."CHI_TIET_GIU_CHO" ct JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
       WHERE ct."KhuVucID" = td."KhuVucID" AND gc."TrangThai" = 'CONVERTED'
         AND gc."NgayCapNhat" >= td.t - INTERVAL '24 hours' AND gc."NgayCapNhat" < td.t) AS q0,
      (SELECT COALESCE(sum(ct."SoLuong"), 0) FROM public."CHI_TIET_GIU_CHO" ct JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
       WHERE ct."KhuVucID" = td."KhuVucID" AND gc."TrangThai" = 'CONVERTED'
         AND gc."NgayCapNhat" >= td.t AND gc."NgayCapNhat" < td.t + INTERVAL '24 hours') AS q1
    FROM thay_doi td
  )
  SELECT count(*), sum(LEAST(GREATEST(ln(q1::NUMERIC / q0) / ln("GiaMoi" / "GiaCu"), -5), 1))
  INTO v_n, v_tong
  FROM luong WHERE q0 > 0 AND q1 > 0;
  v_eps := LEAST(GREATEST((COALESCE(v_tong, 0) + k * v_eps0) / (v_n + k), -5), -0.1);
  RETURN jsonb_build_object('doCoGian', round(v_eps, 3), 'soQuanSat', v_n, 'tienNghiem', v_eps0,
                            'trongSoDuLieu', round(v_n / (v_n + k), 3));
END $$;

-- Hop dong (2), phien ban v1.
CREATE OR REPLACE FUNCTION public.chi_so_doanh_thu(p_suat_dien_id BIGINT)
RETURNS TABLE (
  khu_vuc_id INTEGER, doanh_thu_da_chot NUMERIC, so_giu_sach NUMERIC, so_ban_6h_sach NUMERIC,
  ve_du_kien_con_lai INTEGER, do_co_gian NUMERIC, co_bat_thuong BOOLEAN, trang_thai TEXT, phien_ban TEXT,
  -- truong bo sung (additive, de RevenueGuard canh bao); de xuat dua vao v1 khi chot hop dong
  so_giu_tho INTEGER, so_ban_6h_tho INTEGER, ve_con_trong INTEGER, gia_hien_hanh NUMERIC,
  gia_hoa_von NUMERIC, gia_tham_chieu_p75 NUMERIC)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_loc BOOLEAN;
  v_eps NUMERIC;
  v_co_ke_hoach BOOLEAN;
BEGIN
  IF NOT public.co_quyen_dinh_gia(public._su_kien_cua_suat(p_suat_dien_id)) THEN
    RAISE EXCEPTION 'KHONG_CO_QUYEN' USING ERRCODE = '42501';
  END IF;
  v_loc := EXISTS (SELECT 1 FROM public."MO_HINH_AI" WHERE "MaMoHinh" = 'CAU_GIA' AND "KichHoat");
  v_eps := (public.uoc_luong_do_co_gian(p_suat_dien_id)->>'doCoGian')::NUMERIC;
  v_co_ke_hoach := EXISTS (SELECT 1 FROM public."KE_HOACH_DOANH_THU" WHERE "SuatDienID" = p_suat_dien_id);

  RETURN QUERY
  WITH kv AS (
    SELECT k."KhuVucID" AS kid, k."TongSoGhe" AS n_total, k."GiaVeNiemYet" AS gia, k."SuKienID" AS skid,
           sd."ThoiGianDongBanVe", sd."ThoiGianBatDau"
    FROM public."KHU_VUC" k JOIN public."SUAT_DIEN" sd ON sd."SuatDienID" = k."SuatDienID"
    WHERE k."SuatDienID" = p_suat_dien_id
  ), giu AS (           -- luot giu ACTIVE, kem trong so AI
    SELECT ct."KhuVucID" AS kid, ct."SoLuong" AS sl,
           CASE WHEN v_loc THEN public._trong_so_giu_cho(gc."GiuChoID") ELSE 1 END AS w
    FROM public."CHI_TIET_GIU_CHO" ct JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
    WHERE gc."SuatDienID" = p_suat_dien_id AND gc."TrangThai" = 'ACTIVE' AND gc."HetHanLuc" > v_now
  ), ban AS (           -- da thanh toan: doanh thu + phan 6h do luot bi AI gan co (de tru khoi toc do ban)
    SELECT ct."KhuVucID" AS kid,
           sum(ct."SoLuong" * COALESCE(ct."DonGiaChot", k."GiaVeNiemYet")) AS dt,
           sum(ct."SoLuong") FILTER (WHERE ct."GheID" IS NULL) AS n_dung,
           sum(ct."SoLuong") FILTER (WHERE ct."GheID" IS NULL AND gc."NgayCapNhat" >= v_now - INTERVAL '6 hours'
                                       AND gc."NgayCapNhat" <= v_now) AS n_dung_6h,
           sum(ct."SoLuong") FILTER (WHERE v_loc AND gc."NgayCapNhat" >= v_now - INTERVAL '6 hours'
                                       AND gc."NgayCapNhat" <= v_now
                                       AND public._trong_so_giu_cho(gc."GiuChoID") = 0) AS n_bot_6h
    FROM public."CHI_TIET_GIU_CHO" ct JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
    JOIN public."KHU_VUC" k ON k."KhuVucID" = ct."KhuVucID"
    WHERE gc."SuatDienID" = p_suat_dien_id AND gc."TrangThai" = 'CONVERTED'
    GROUP BY ct."KhuVucID"
  ), ghe AS (
    SELECT g."KhuVucID" AS kid,
           count(*) FILTER (WHERE g."TrangThai" = 'DA_BAN') AS n_ghe,
           count(*) FILTER (WHERE g."TrangThai" = 'DA_BAN' AND g."NgayCapNhatTrangThai" >= v_now - INTERVAL '6 hours'
                              AND g."NgayCapNhatTrangThai" <= v_now) AS ghe_6h
    FROM public."GHE" g JOIN kv ON kv.kid = g."KhuVucID" GROUP BY g."KhuVucID"
  ), tong AS (
    SELECT kv.*,
      COALESCE(b.dt, 0) AS dt,
      (COALESCE(gh.n_ghe, 0) + COALESCE(b.n_dung, 0))::INT AS n_sold,
      (COALESCE(gh.ghe_6h, 0) + COALESCE(b.n_dung_6h, 0))::INT AS ban6_tho,
      COALESCE(b.n_bot_6h, 0)::INT AS bot6,
      COALESCE((SELECT sum(sl) FROM giu WHERE giu.kid = kv.kid), 0)::INT AS giu_tho,
      COALESCE((SELECT sum(sl * w) FROM giu WHERE giu.kid = kv.kid), 0) AS giu_sach,
      GREATEST(EXTRACT(EPOCH FROM (COALESCE(kv."ThoiGianDongBanVe", kv."ThoiGianBatDau") - v_now)) / 3600.0, 0) AS t_rem
    FROM kv LEFT JOIN ban b ON b.kid = kv.kid LEFT JOIN ghe gh ON gh.kid = kv.kid
  ), du AS (
    SELECT t.*, d.s_ky_vong, d.gia_hoa_von AS hv, d.p75,
      GREATEST(t.n_total - t.n_sold, 0) AS con_trong,
      GREATEST(t.ban6_tho - t.bot6, 0) AS ban6_sach
    FROM tong t LEFT JOIN public._du_bao_suat(p_suat_dien_id) d ON d.khu_vuc_id = t.kid
  )
  SELECT du.kid, du.dt,
    round(du.giu_sach, 2),
    du.ban6_sach::NUMERIC,
    -- ve con ban duoc: toc do sach x thoi gian con lai; co ke hoach thi trung binh voi du bao Module A
    LEAST(du.con_trong,
          CASE WHEN v_co_ke_hoach AND du.s_ky_vong IS NOT NULL
               THEN round(0.5 * (du.ban6_sach / 6.0 * du.t_rem) + 0.5 * GREATEST(du.n_total * du.s_ky_vong - du.n_sold, 0))
               ELSE round(du.ban6_sach / 6.0 * du.t_rem) END)::INT,
    v_eps,
    (du.giu_tho > 0 AND du.giu_sach < 0.7 * du.giu_tho) OR (du.ban6_tho > 0 AND du.bot6 > 0.3 * du.ban6_tho),
    CASE WHEN v_loc THEN 'DA_LOC' ELSE 'KHONG_LOC' END,
    'v1'::TEXT,
    du.giu_tho, du.ban6_tho, du.con_trong::INT, du.gia, du.hv, du.p75
  FROM du ORDER BY du.kid;
END $$;

REVOKE ALL ON FUNCTION public._dac_trung_giu_cho(UUID), public._trong_so_giu_cho(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.uoc_luong_do_co_gian(BIGINT), public.chi_so_doanh_thu(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uoc_luong_do_co_gian(BIGINT), public.chi_so_doanh_thu(BIGINT) TO authenticated, service_role;
