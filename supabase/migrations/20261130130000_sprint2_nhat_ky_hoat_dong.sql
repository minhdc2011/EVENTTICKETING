-- Nhat ky hoat dong cua mot su kien cho Ban to chức: ai giu cho / thanh toan / het han, gia doi, de xuat moi.
--
-- Bang giu cho bi khoa RLS (nguoi mua khong doc duoc cua nhau), nen dung ham SECURITY DEFINER chi cho chu so huu / quan tri
-- (co_quyen_dinh_gia). Ten nguoi dung bi CHE MOT PHAN (vi du d***1@demo.vn): BTC khong can email day du cua khach.
-- Chi doc, khong ghi gi.

CREATE OR REPLACE FUNCTION public.che_email_nguoi_dung(p_email TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_email IS NULL OR btrim(p_email) = '' THEN 'Khach an danh'
        WHEN position('@' IN p_email) = 0 THEN left(p_email, 1) || '***'
        ELSE
            CASE
                WHEN length(split_part(p_email, '@', 1)) <= 2 THEN left(split_part(p_email, '@', 1), 1) || '***'
                ELSE left(split_part(p_email, '@', 1), 1) || '***' || right(split_part(p_email, '@', 1), 1)
            END || '@' || split_part(p_email, '@', 2)
    END;
$$;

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
            ) x
            ORDER BY x.luc DESC, x.thu_tu DESC
            LIMIT v_gioi_han
        ) t
    ), '[]'::JSONB);
END;
$$;

REVOKE ALL ON FUNCTION public.lay_hoat_dong_su_kien(INT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lay_hoat_dong_su_kien(INT, INT) TO authenticated;
REVOKE ALL ON FUNCTION public.che_email_nguoi_dung(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.che_email_nguoi_dung(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
