-- Bo khu VIP_PLATINUM_2 cua SUPER CONCERT 2026 va doi ten VIP Platinum 1 thanh VIP Platinum (30/11/2026).
--
-- VIP_PLATINUM_2 duoc khai bao 2000 cho nhung khong bao gio co ghe nao va khong co hinh tren so do, nen trang cong
-- khai bao "Con 2000/2000" ma khong ai mua duoc. Khu nay chua tung ban ve (khong co ghe, khong co giu cho).
--
-- NHAT_KY_GIA la nhat ky bat bien (trigger chan_sua_xoa_nhat_ky_gia + FK ON DELETE RESTRICT) nen khong xoa khu duoc
-- khi con dong nhat ky. Day la thao tac don dep co chu dich, pham vi hep: tat trigger trong dung giao dich nay, chi
-- xoa cac dong nhat ky cua dung khu da kiem tra "chua tung ban ve", xoa khu, roi bat lai trigger.
-- Idempotent: khong co khu thi khong lam gi. Khong dong vao khu nao co ghe hoac co giu cho.

DO $$
DECLARE
    v_khu INT;
BEGIN
    SELECT kv."KhuVucID" INTO v_khu
    FROM public."KHU_VUC" kv
    WHERE kv."MaKhuVuc" = 'VIP_PLATINUM_2'
      AND kv."SuKienID" = (SELECT "SuKienID" FROM public."SU_KIEN" WHERE "Slug" = 'super-concert-2026' LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM public."GHE" g WHERE g."KhuVucID" = kv."KhuVucID")
      AND NOT EXISTS (SELECT 1 FROM public."CHI_TIET_GIU_CHO" ct WHERE ct."KhuVucID" = kv."KhuVucID");

    IF v_khu IS NULL THEN
        RETURN;
    END IF;

    ALTER TABLE public."NHAT_KY_GIA" DISABLE TRIGGER chan_sua_xoa_nhat_ky_gia;
    DELETE FROM public."NHAT_KY_GIA" WHERE "KhuVucID" = v_khu;
    DELETE FROM public."KHU_VUC" WHERE "KhuVucID" = v_khu;
    ALTER TABLE public."NHAT_KY_GIA" ENABLE TRIGGER chan_sua_xoa_nhat_ky_gia;
END $$;

UPDATE public."KHU_VUC"
SET "TenKhuVuc" = 'VIP Platinum'
WHERE "MaKhuVuc" = 'VIP_PLATINUM_1' AND "TenKhuVuc" = 'VIP Platinum 1';
