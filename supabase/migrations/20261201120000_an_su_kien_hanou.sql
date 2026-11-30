-- An su kien thu "Hanou" khoi trang cong khai (30/11/2026): du lieu thu tu dau thang 10, khong co ve ban ra,
-- khong nam trong kich ban demo. Chuyen sang DA_AN (khong xoa, hoan tac duoc). Idempotent.
UPDATE public."SU_KIEN"
SET "TrangThaiCongBo" = 'DA_AN'
WHERE "Slug" = 'hanou' AND "TrangThaiCongBo" = 'CONG_KHAI';
