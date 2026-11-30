-- pgTAP: sau migration 20261201110000 khu VIP_PLATINUM_2 da bi bo, VIP Platinum doi ten, nhat ky van bat bien.
BEGIN;
SELECT plan(5);

SELECT is((SELECT count(*)::INT FROM public."KHU_VUC" WHERE "MaKhuVuc" = 'VIP_PLATINUM_2'), 0, 'khu VIP_PLATINUM_2 da bi bo');
SELECT is((SELECT "TenKhuVuc" FROM public."KHU_VUC" WHERE "MaKhuVuc" = 'VIP_PLATINUM_1' LIMIT 1), 'VIP Platinum', 'VIP_PLATINUM_1 hien thi la VIP Platinum');
SELECT is((SELECT tgenabled::TEXT FROM pg_trigger WHERE tgname = 'chan_sua_xoa_nhat_ky_gia' AND tgrelid = 'public."NHAT_KY_GIA"'::regclass), 'O',
  'trigger bat bien cua NHAT_KY_GIA da duoc bat lai');
SELECT is((SELECT count(*)::INT FROM public."NHAT_KY_GIA" nk WHERE NOT EXISTS (SELECT 1 FROM public."KHU_VUC" kv WHERE kv."KhuVucID" = nk."KhuVucID")), 0,
  'khong con dong nhat ky mo coi');

-- Nhat ky van bat bien sau don dep.
INSERT INTO public."NHAT_KY_GIA" ("KhuVucID", "LoaiBienDong", "GiaCu", "GiaMoi", "TyLeThayDoiPhanTram", "LyDoThayDoi")
SELECT "KhuVucID", 'KHOI_TAO', 100, 100, 0, 'kiem thu bat bien' FROM public."KHU_VUC" LIMIT 1;
SELECT throws_ok($$DELETE FROM public."NHAT_KY_GIA" WHERE "LyDoThayDoi" = 'kiem thu bat bien'$$, '42501', NULL, 'van khong xoa duoc nhat ky');

SELECT * FROM finish();
ROLLBACK;
