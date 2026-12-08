-- Khu het ve thi khong duyet de xuat gia (duyet tay, duyet hang loat, tu duyet).
--
-- Het ve = da ban + dang giu con han >= TongSoGhe, dem cung cach voi lay_so_lieu_dinh_gia. De xuat tao truoc khi khu
-- het ve van o PENDING va tu het han sau 120 phut; neu co ghe duoc nha ra trong thoi gian do thi duyet lai duoc.
-- Trigger nem loi nen ca giao dich duyet (gia, trang thai de xuat, nhat ky) duoc huy tron ven.

CREATE OR REPLACE FUNCTION public._khu_het_ve(p_khu_vuc_id INT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT kv."TongSoGhe" > 0 AND (
        (SELECT COUNT(*) FROM public."GHE" g
          WHERE g."KhuVucID" = kv."KhuVucID" AND g."TrangThai" = 'DA_BAN')
      + (SELECT COALESCE(SUM(ct."SoLuong"), 0)
           FROM public."CHI_TIET_GIU_CHO" ct
           JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
          WHERE ct."KhuVucID" = kv."KhuVucID"
            AND gc."SuKienID" = kv."SuKienID"
            AND gc."SuatDienID" = kv."SuatDienID"
            AND ((gc."TrangThai" = 'CONVERTED' AND ct."GheID" IS NULL)
                 OR (gc."TrangThai" = 'ACTIVE' AND gc."HetHanLuc" > now())))
    ) >= kv."TongSoGhe"
    FROM public."KHU_VUC" kv
    WHERE kv."KhuVucID" = p_khu_vuc_id
  ), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.trg_chan_duyet_gia_khu_het_ve()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW."TrangThaiDuyet" = 'APPROVED' AND OLD."TrangThaiDuyet" = 'PENDING'
     AND public._khu_het_ve(NEW."KhuVucID") THEN
    RAISE EXCEPTION 'KHU_HET_VE' USING ERRCODE = 'PT409',
      DETAIL = 'Khu vuc da het ve nen khong doi gia.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_chan_duyet_gia_khu_het_ve ON public."DE_XUAT_GIA";
CREATE TRIGGER trg_chan_duyet_gia_khu_het_ve BEFORE UPDATE OF "TrangThaiDuyet" ON public."DE_XUAT_GIA"
  FOR EACH ROW EXECUTE FUNCTION public.trg_chan_duyet_gia_khu_het_ve();

REVOKE ALL ON FUNCTION public._khu_het_ve(INT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_chan_duyet_gia_khu_het_ve() FROM PUBLIC, anon, authenticated;
