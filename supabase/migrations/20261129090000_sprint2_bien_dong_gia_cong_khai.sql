-- Chi bao bien dong gia cho khan gia: "Tang/Giam bao nhieu, doi luc nao" ben canh gia ve.
--
-- NHAT_KY_GIA chi cho thanh vien to chuc doc (RLS) vi co nguoi duyet va ly do noi bo. Ham nay la cua so doc
-- an toan cho khan gia: SECURITY DEFINER, chi tra ve lan doi gia GAN NHAT cua tung khu vuc, chi voi su kien
-- dang CONG_KHAI, va chi gom gia cu, gia moi, ty le, thoi diem. KHONG tra nguoi thuc hien, ly do, de xuat, quy tac.
-- Lan KHOI_TAO (dat gia ban dau) khong phai bien dong nen bi loai.

CREATE OR REPLACE FUNCTION public.lay_bien_dong_gia_cong_khai(p_suat_dien_id INT)
RETURNS TABLE (
  khu_vuc_id INT,
  gia_cu NUMERIC,
  gia_moi NUMERIC,
  ty_le_phan_tram NUMERIC,
  thoi_gian_ap_dung TIMESTAMPTZ
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT ON (nk."KhuVucID")
    nk."KhuVucID"::INT,
    nk."GiaCu",
    nk."GiaMoi",
    nk."TyLeThayDoiPhanTram",
    nk."ThoiGianApDung"
  FROM public."NHAT_KY_GIA" nk
  JOIN public."KHU_VUC" kv ON kv."KhuVucID" = nk."KhuVucID"
  JOIN public."SU_KIEN" sk ON sk."SuKienID" = kv."SuKienID"
  WHERE kv."SuatDienID" = p_suat_dien_id
    AND sk."TrangThaiCongBo" = 'CONG_KHAI'
    AND nk."LoaiBienDong" <> 'KHOI_TAO'
    AND nk."GiaCu" <> nk."GiaMoi"
  ORDER BY nk."KhuVucID", nk."ThoiGianApDung" DESC, nk."NhatKyGiaID" DESC;
$$;

REVOKE ALL ON FUNCTION public.lay_bien_dong_gia_cong_khai(INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lay_bien_dong_gia_cong_khai(INT) TO anon, authenticated;

COMMENT ON FUNCTION public.lay_bien_dong_gia_cong_khai(INT) IS
  'Lan doi gia gan nhat moi khu vuc cua suat dien thuoc su kien CONG_KHAI; khong lo nguoi duyet hay ly do noi bo.';

NOTIFY pgrst, 'reload schema';
