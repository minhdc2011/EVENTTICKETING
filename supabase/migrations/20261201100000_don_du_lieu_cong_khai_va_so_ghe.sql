-- Don du lieu cong khai (30/11/2026, theo nhan xet kiem thu cuoi ky). Idempotent.
--
-- 1) An su kien kiem thu/UAT khoi trang cong khai (khong xoa; chuyen sang DA_AN).
-- 2) TongSoGhe cua khu ghe ngoi khop voi so dong GHE thuc te (truoc day khai bao 10000 nhung chi co 12 ghe nen
--    giao dien bao "Con 12/10000" va dong thoi "Da ban 100%"; ty le lap day cua dinh gia cung bi sai).
--    Khu ghe ngoi khong co dong GHE nao (0) duoc giu nguyen de khong vi pham rang buoc.

UPDATE public."SU_KIEN"
SET "TrangThaiCongBo" = 'DA_AN'
WHERE "TrangThaiCongBo" = 'CONG_KHAI'
  AND ("TenSuKien" ILIKE 'UAT %' OR "TenSuKien" ILIKE 'TEST %');

UPDATE public."KHU_VUC" z
SET "TongSoGhe" = c.n
FROM (SELECT "KhuVucID", count(*)::INT AS n FROM public."GHE" GROUP BY "KhuVucID") c
WHERE c."KhuVucID" = z."KhuVucID"
  AND z."LoaiKhuVuc" = 'GHE_NGOI'
  AND z."TongSoGhe" <> c.n;
