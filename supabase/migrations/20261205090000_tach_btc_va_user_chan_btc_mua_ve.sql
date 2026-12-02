-- Tach bach tai khoan BTC va USER, khong can duyet; BTC khong duoc mua ve.
--
-- 1. Dang ky o cong Ban to chuc gui raw_user_meta_data.loai_tai_khoan = 'ORGANIZER' -> ho so la ORGANIZER ngay (khong con
--    buoc Quan tri vien cap quyen). Moi truong hop khac la USER. KHONG BAO GIO tao ADMIN tu metadata: ADMIN chi do dich vu cap.
--    Doi LoaiTaiKhoan sau khi tao van bi chan voi phien nguoi dung (trigger trg_kiem_tra_khong_tu_nang_cap).
--    Luu y: day la quyet dinh don gian hoa co chu y (truoc day bo qua metadata de chong tu nang cap).
-- 2. Tai khoan ORGANIZER khong tao duoc giu cho / mua ve: trigger BEFORE INSERT tren GIU_CHO (khong sua tao_giu_cho_theo_suat
--    nen khong bi ham duoc dinh nghia lai de len). service_role va tai khoan USER/ADMIN khong bi anh huong.

CREATE OR REPLACE FUNCTION public.tao_ho_so_nguoi_dung_moi()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_loai VARCHAR(30) := CASE
    WHEN UPPER(COALESCE(NEW.raw_user_meta_data->>'loai_tai_khoan', '')) = 'ORGANIZER' THEN 'ORGANIZER'
    ELSE 'USER'
  END;
BEGIN
  INSERT INTO public."HO_SO_NGUOI_DUNG" ("NguoiDungID", "HoTen", "LoaiTaiKhoan")
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    v_loai
  )
  ON CONFLICT ("NguoiDungID") DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.chan_btc_giu_cho()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW."NguoiDungID" IS NOT NULL AND EXISTS (
    SELECT 1 FROM public."HO_SO_NGUOI_DUNG" hs
     WHERE hs."NguoiDungID" = NEW."NguoiDungID" AND hs."LoaiTaiKhoan" = 'ORGANIZER'
  ) THEN
    RAISE EXCEPTION 'BTC_KHONG_DUOC_MUA_VE' USING ERRCODE = 'P0001',
      HINT = 'Tai khoan Ban to chuc khong mua ve; dung tai khoan Khan gia.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.chan_btc_giu_cho() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_chan_btc_giu_cho ON public."GIU_CHO";
CREATE TRIGGER trg_chan_btc_giu_cho
  BEFORE INSERT ON public."GIU_CHO"
  FOR EACH ROW EXECUTE FUNCTION public.chan_btc_giu_cho();
