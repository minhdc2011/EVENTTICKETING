-- Ton kho ve dung cho khan gia.
--
-- Khu DUNG (khong co dong GHE) truoc day bi trang cong khai tinh "con" = TongSoGhe vi khong co ghe nao de dem,
-- nen mua xong van thay "Con 10/10". Ham nay tra so ve da dat (giu cho con han + da thanh toan) cua tung khu DUNG,
-- dung cung quy tac voi tao_giu_cho_theo_suat de con so khop voi viec may chu tu choi khi het cho.
-- SECURITY DEFINER, chi cho su kien CONG_KHAI, chi tra so luong (khong lo ai giu/mua).

CREATE OR REPLACE FUNCTION public.lay_ton_kho_khu_dung(p_suat_dien_id INT)
RETURNS TABLE (khu_vuc_id INT, da_dat INT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT kv."KhuVucID"::INT,
         COALESCE((
           SELECT SUM(ct."SoLuong")
           FROM public."CHI_TIET_GIU_CHO" ct
           JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
           WHERE ct."KhuVucID" = kv."KhuVucID"
             AND ((gc."TrangThai" = 'ACTIVE' AND gc."HetHanLuc" > now()) OR gc."TrangThai" = 'CONVERTED')
         ), 0)::INT
  FROM public."KHU_VUC" kv
  JOIN public."SU_KIEN" sk ON sk."SuKienID" = kv."SuKienID"
  WHERE kv."SuatDienID" = p_suat_dien_id
    AND kv."LoaiKhuVuc" = 'DUNG_STAND'
    AND sk."TrangThaiCongBo" = 'CONG_KHAI';
$$;

REVOKE ALL ON FUNCTION public.lay_ton_kho_khu_dung(INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lay_ton_kho_khu_dung(INT) TO anon, authenticated;

COMMENT ON FUNCTION public.lay_ton_kho_khu_dung(INT) IS
  'So ve da dat (giu cho con han + da thanh toan) cua cac khu DUNG trong suat dien cua su kien CONG_KHAI.';

NOTIFY pgrst, 'reload schema';
