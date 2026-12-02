-- Huyen / Module A: du lieu gia tham chieu dung chung (migration 20261204100000 + 20261204110000).
BEGIN;
SELECT plan(6);

SELECT is((SELECT count(*)::int FROM public."GIA_THAM_CHIEU" WHERE "ToChucID" IS NULL), 78, '78 hang ve tham chieu dung chung');
SELECT is((SELECT count(DISTINCT "TenSuKien")::int FROM public."GIA_THAM_CHIEU" WHERE "ToChucID" IS NULL), 10, '10 su kien');
SELECT ok((SELECT bool_and("NguonURL" ~ '^https://') FROM public."GIA_THAM_CHIEU" WHERE "ToChucID" IS NULL), 'moi dong co link nguon https');
SELECT is((SELECT count(*)::int FROM (
  SELECT "TenSuKien" FROM public."GIA_THAM_CHIEU" WHERE "ToChucID" IS NULL
  GROUP BY "TenSuKien" HAVING min("ViTriHangVe") = 0 AND max("ViTriHangVe") = 1) t), 10,
  'moi su kien: hang re nhat vi tri 0, dat nhat vi tri 1');
SELECT ok((SELECT bool_and("TheLoai" = 'AM_NHAC') FROM public."GIA_THAM_CHIEU" WHERE "ToChucID" IS NULL), 'the loai dung ma SU_KIEN.TheLoai');

-- Khong trung (TenSuKien, TenHangVe): migration chi them dong chua co nen chay lai khong nhan doi.
SELECT is((SELECT count(*)::int FROM (SELECT 1 FROM public."GIA_THAM_CHIEU" WHERE "ToChucID" IS NULL
  GROUP BY "TenSuKien", "TenHangVe" HAVING count(*) > 1) t), 0, 'khong co hang ve trung lap');

SELECT * FROM finish();
ROLLBACK;
