-- Doi cau hinh gia cua mot khu thi huy cac de xuat gia dang cho (PENDING) cua khu do.
--
-- Vi sao: de xuat la ket qua TINH RA tu cau hinh (quy tac gia, che do duyet, nguong) tai luc tinh. Neu BTC doi cau hinh
-- ma de xuat cu van nam do thi (a) duyet hoi to se ap mot muc gia tinh tu cau hinh/so lieu cu, roi chu ky sau tinh lai co
-- the keo gia nguoc lai, (b) BTC duyet nham mot de xuat khong con khop cau hinh dang hien thi.
-- Nay: moi thay doi cau hinh anh huong den tinh gia hoac cach duyet -> de xuat PENDING cua khu chuyen EXPIRED
-- (GhiChuDuyet = 'HUY_DO_DOI_CAU_HINH'), moi de xuat co mot dong nhat ky bat bien; chu ky tinh gia ke tiep (moi phut)
-- tinh de xuat moi bang cau hinh moi va, neu khu o che do TU_DONG va muc doi trong nguong, tu duyet.
-- Khong duyet hoi to de xuat cu. Cac de xuat da duyet/tu choi/het han khong bi dung toi; gia niem yet khong doi.
--
-- Truong hop thu hep khung gia di qua luu_quy_tac_gia van giu nguyen: de xuat nam NGOAI khung moi do ham do het hieu luc
-- voi ghi chu CAU_HINH_THU_HEP_KHUNG va nhat ky rieng; trigger nay chi lay cac de xuat con lai.

-- ----------------------------------------------------------------------------
-- 1. Nhat ky: them loai hanh dong HET_HIEU_LUC_DO_DOI_CAU_HINH
-- ----------------------------------------------------------------------------
ALTER TABLE public."NHAT_KY_DINH_GIA" DROP CONSTRAINT IF EXISTS "chk_nhatky_dinhgia_loai_hanh_dong";
ALTER TABLE public."NHAT_KY_DINH_GIA" ADD CONSTRAINT "chk_nhatky_dinhgia_loai_hanh_dong" CHECK (
    "LoaiHanhDong" IN (
        'TAO_QUY_TAC',
        'CAP_NHAT_QUY_TAC',
        'HET_HIEU_LUC_DO_DOI_KHUNG',
        'HET_HIEU_LUC_DO_DOI_CAU_HINH',
        'CHAN_DE_XUAT'
    )
);

ALTER TABLE public."NHAT_KY_DINH_GIA" DROP CONSTRAINT IF EXISTS "chk_nhatky_dinhgia_het_hieu_luc";
ALTER TABLE public."NHAT_KY_DINH_GIA" ADD CONSTRAINT "chk_nhatky_dinhgia_het_hieu_luc" CHECK (
    "LoaiHanhDong" NOT IN ('HET_HIEU_LUC_DO_DOI_KHUNG', 'HET_HIEU_LUC_DO_DOI_CAU_HINH')
    OR (
        "DeXuatID" IS NOT NULL
        AND "KhuVucID" IS NOT NULL
        AND "DuLieuTruoc" IS NOT NULL
        AND "DuLieuSau" IS NOT NULL
        AND "LyDo" IS NOT NULL
        AND BTRIM("LyDo") <> ''
    )
);

-- ----------------------------------------------------------------------------
-- 2. Trigger: huy de xuat dang cho khi cau hinh cua khu doi
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.huy_de_xuat_khi_doi_cau_hinh()
RETURNS TRIGGER
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_ids BIGINT[] := '{}';
    v_id BIGINT;
    v_su_kien_id INT;
    v_suat_dien_id BIGINT;
    v_uid UUID := auth.uid();
    v_role VARCHAR(30) := COALESCE(auth.role(), 'unknown');
    v_vai_tro_to_chuc VARCHAR(20);
BEGIN
    -- Khoa theo thu tu T2 (QUY_TAC_GIA da bi khoa boi UPDATE) -> DE_XUAT_GIA theo DeXuatID tang dan.
    -- De xuat NGOAI khung moi de luu_quy_tac_gia xu ly (ghi chu va nhat ky rieng cua truong hop thu hep khung).
    FOR v_id IN
        SELECT dx."DeXuatID"
          FROM public."DE_XUAT_GIA" dx
         WHERE dx."KhuVucID" = NEW."KhuVucID"
           AND dx."TrangThaiDuyet" = 'PENDING'
           AND dx."GiaDeXuat" >= NEW."GiaSan"
           AND dx."GiaDeXuat" <= NEW."GiaTran"
         ORDER BY dx."DeXuatID" ASC
           FOR UPDATE
    LOOP
        v_ids := v_ids || v_id;
    END LOOP;

    IF COALESCE(array_length(v_ids, 1), 0) = 0 THEN
        RETURN NEW;
    END IF;

    SELECT kv."SuKienID", kv."SuatDienID"
      INTO v_su_kien_id, v_suat_dien_id
      FROM public."KHU_VUC" kv
     WHERE kv."KhuVucID" = NEW."KhuVucID";

    IF v_uid IS NOT NULL THEN
        SELECT tv."VaiTro"
          INTO v_vai_tro_to_chuc
          FROM public."SU_KIEN" sk
          JOIN public."THANH_VIEN_TO_CHUC" tv ON tv."ToChucID" = sk."ToChucID"
         WHERE sk."SuKienID" = v_su_kien_id
           AND tv."NguoiDungID" = v_uid
         LIMIT 1;
    END IF;

    UPDATE public."DE_XUAT_GIA" dx
       SET "TrangThaiDuyet" = 'EXPIRED',
           "GhiChuDuyet" = 'HUY_DO_DOI_CAU_HINH',
           "NguoiDuyetID" = NULL,
           "ThoiGianDuyet" = NULL
     WHERE dx."DeXuatID" = ANY (v_ids)
       AND dx."TrangThaiDuyet" = 'PENDING';

    INSERT INTO public."NHAT_KY_DINH_GIA" (
        "LoaiHanhDong", "KhuVucID", "SuatDienID", "SuKienID", "QuyTacGiaID",
        "DeXuatID", "KhuVucIDDauVao", "DeXuatIDDauVao",
        "NguoiThucHienID", "VaiTroXacThuc", "VaiTroToChuc",
        "DuLieuTruoc", "DuLieuSau", "GiaHienHanh", "GiaThu", "ThamSo", "LyDo"
    )
    SELECT
        'HET_HIEU_LUC_DO_DOI_CAU_HINH',
        NEW."KhuVucID", v_suat_dien_id, v_su_kien_id, NEW."QuyTacGiaID",
        dx."DeXuatID", NEW."KhuVucID", dx."DeXuatID",
        v_uid, v_role, v_vai_tro_to_chuc,
        jsonb_build_object('trangThaiDuyet', 'PENDING', 'giaDeXuat', dx."GiaDeXuat"),
        jsonb_build_object('trangThaiDuyet', dx."TrangThaiDuyet", 'ghiChuDuyet', dx."GhiChuDuyet", 'giaDeXuat', dx."GiaDeXuat"),
        dx."GiaHienTai", dx."GiaDeXuat",
        jsonb_build_object(
            'cheDoDuyet', NEW."CheDoDuyet", 'nguongTuDuyetPhanTram', NEW."NguongTuDuyetPhanTram",
            'trangThaiKichHoat', NEW."TrangThaiKichHoat"
        ),
        'HUY_DO_DOI_CAU_HINH: de xuat tinh theo cau hinh cu, chu ky tiep theo se tinh lai'
    FROM public."DE_XUAT_GIA" dx
    WHERE dx."DeXuatID" = ANY (v_ids)
    ORDER BY dx."DeXuatID";

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.huy_de_xuat_khi_doi_cau_hinh() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_huy_de_xuat_khi_doi_cau_hinh ON public."QUY_TAC_GIA";
CREATE TRIGGER trg_huy_de_xuat_khi_doi_cau_hinh
    AFTER UPDATE ON public."QUY_TAC_GIA"
    FOR EACH ROW
    WHEN (
        (OLD."GiaGoc", OLD."GiaSan", OLD."GiaTran", OLD."BuocNhayGia", OLD."BienDoToiDaMoiChuKy",
         OLD."NguongLapDayThap", OLD."NguongLapDayCao", OLD."TrongSoLapDay", OLD."TrongSoTocDoBan",
         OLD."TrongSoThoiGian", OLD."TrangThaiKichHoat", OLD."CheDoDuyet", OLD."NguongTuDuyetPhanTram")
        IS DISTINCT FROM
        (NEW."GiaGoc", NEW."GiaSan", NEW."GiaTran", NEW."BuocNhayGia", NEW."BienDoToiDaMoiChuKy",
         NEW."NguongLapDayThap", NEW."NguongLapDayCao", NEW."TrongSoLapDay", NEW."TrongSoTocDoBan",
         NEW."TrongSoThoiGian", NEW."TrangThaiKichHoat", NEW."CheDoDuyet", NEW."NguongTuDuyetPhanTram")
    )
    EXECUTE FUNCTION public.huy_de_xuat_khi_doi_cau_hinh();

NOTIFY pgrst, 'reload schema';
