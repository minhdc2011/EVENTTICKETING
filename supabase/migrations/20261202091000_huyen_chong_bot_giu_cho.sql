-- Huyen / Anti-Bot Sprint 2: AI chong bot gan vao cac luong Sprint 2 (giu cho -> OTP -> thanh toan, dinh gia, tu duyet).
-- KHONG sua ham Sprint 2 nao. Chi them bang + trigger; moi su kien mac dinh che do TAT => hanh vi y nhu hien tai.
--
-- Che do theo su kien (CAU_HINH_CHONG_BOT.CheDo):
--   TAT      : khong lam gi.
--   GIAM_SAT : AI cham diem tung luot giu cho, bao cao BTC, loc cau gia cho engine (Module B), tam dung tu duyet khi bat thuong.
--   BAO_VE   : GIAM_SAT + gioi han toc do giu cho + bat buoc OTP o buoc thanh toan voi luot giu rui ro cao.
-- AI khong bao gio tu chan khach: rui ro cao chi phai nhap OTP (buoc khach da quen).

-- ---------------------------------------------------------------------------
-- Bang
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public."CAU_HINH_CHONG_BOT" (
  "SuKienID"            INTEGER PRIMARY KEY REFERENCES public."SU_KIEN"("SuKienID") ON DELETE CASCADE,
  "CheDo"               VARCHAR(10) NOT NULL DEFAULT 'TAT' CHECK ("CheDo" IN ('TAT', 'GIAM_SAT', 'BAO_VE')),
  "SoLuotGiuToiDa10Phut" INTEGER    NOT NULL DEFAULT 6 CHECK ("SoLuotGiuToiDa10Phut" BETWEEN 1 AND 50),
  "NguoiCapNhatID"      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  "NgayCapNhat"         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Diem rui ro cua tung luot giu, cham 1 lan luc tao (cuoi giao dich) va luu lai de bao cao / loc cau / OTP dung chung.
CREATE TABLE IF NOT EXISTS public."DIEM_RUI_RO_GIU_CHO" (
  "GiuChoID"        UUID PRIMARY KEY REFERENCES public."GIU_CHO"("GiuChoID") ON DELETE CASCADE,
  "SuKienID"        INTEGER NOT NULL REFERENCES public."SU_KIEN"("SuKienID") ON DELETE CASCADE,
  "NguoiDungID"     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  "Diem"            NUMERIC(5,4),
  "VuotNguong"      BOOLEAN NOT NULL DEFAULT FALSE,
  "LyDo"            JSONB   NOT NULL DEFAULT '[]'::jsonb,
  "DacTrung"        JSONB   NOT NULL,
  "PhienBanMoHinh"  TEXT,
  "NgayCham"        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_diem_rui_ro_su_kien ON public."DIEM_RUI_RO_GIU_CHO" ("SuKienID", "VuotNguong");

-- Index cho dac trung / gioi han toc do: khong co thi moi luot giu phai quet ca bang GIU_CHO (do tai: 1,1 s/luot o 200k dong).
CREATE INDEX IF NOT EXISTS idx_giucho_nguoidung_ngaytao ON public."GIU_CHO" ("NguoiDungID", "NgayTao");
CREATE INDEX IF NOT EXISTS idx_giucho_phien_ngaytao ON public."GIU_CHO" ("PhienNguoiDung", "NgayTao");
-- CHI_TIET_GIU_CHO thieu index tren khoa ngoai GiuChoID (co tu Sprint 2). Moi phep noi GIU_CHO <-> CHI_TIET (ve_cua_toi,
-- xac_nhan_thanh_toan, lay_so_lieu_dinh_gia, bao cao) deu phai quet ca bang; do tai: bao cao 194 s -> xem ben duoi.
CREATE INDEX IF NOT EXISTS idx_chitiet_giucho ON public."CHI_TIET_GIU_CHO" ("GiuChoID");

ALTER TABLE public."CAU_HINH_CHONG_BOT" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."DIEM_RUI_RO_GIU_CHO" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."CAU_HINH_CHONG_BOT", public."DIEM_RUI_RO_GIU_CHO" FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ham noi bo
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._che_do_chong_bot(p_su_kien_id INTEGER)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT COALESCE((SELECT "CheDo" FROM public."CAU_HINH_CHONG_BOT" WHERE "SuKienID" = p_su_kien_id), 'TAT'); $$;

-- 6 dac trung cua 1 luot giu, tinh tai thoi diem tao luot giu.
CREATE OR REPLACE FUNCTION public._dac_trung_giu_cho(p_giu_cho_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'log_tuoi_tk_gio', ln(1 + GREATEST(COALESCE(extract(epoch FROM gc."NgayTao" - u.created_at) / 3600.0, 0), 0)),
    'so_giu_cho_24h', (SELECT count(*) FROM public."GIU_CHO" x
                       WHERE x."NguoiDungID" = gc."NguoiDungID"
                         AND x."NgayTao" > gc."NgayTao" - INTERVAL '24 hours' AND x."NgayTao" <= gc."NgayTao"),
    'ty_le_het_han_7d', (SELECT avg(CASE WHEN x."TrangThai" IN ('EXPIRED', 'RELEASED') THEN 1.0 ELSE 0.0 END)
                         FROM public."GIU_CHO" x
                         WHERE x."NguoiDungID" = gc."NguoiDungID" AND x."GiuChoID" <> gc."GiuChoID"
                           AND x."NgayTao" > gc."NgayTao" - INTERVAL '7 days' AND x."NgayTao" < gc."NgayTao"),
    'so_tk_cung_phien', (SELECT count(DISTINCT x."NguoiDungID") FROM public."GIU_CHO" x
                         WHERE x."PhienNguoiDung" = gc."PhienNguoiDung"
                           AND x."NgayTao" > gc."NgayTao" - INTERVAL '24 hours'),
    'log_giay_tu_mo_ban', ln(1 + GREATEST(extract(epoch FROM gc."NgayTao" - sd."ThoiGianMoBanVe"), 0)),
    'so_ve_trong_giu', (SELECT COALESCE(sum(ct."SoLuong"), 0) FROM public."CHI_TIET_GIU_CHO" ct WHERE ct."GiuChoID" = gc."GiuChoID"))
  FROM public."GIU_CHO" gc
  JOIN public."SUAT_DIEN" sd ON sd."SuatDienID" = gc."SuatDienID"
  LEFT JOIN auth.users u ON u.id = gc."NguoiDungID"
  WHERE gc."GiuChoID" = p_giu_cho_id;
$$;

-- Cham va luu diem (idempotent). Loi bat ky => bo qua, KHONG bao gio lam hong luot giu cua khach.
CREATE OR REPLACE FUNCTION public._cham_diem_giu_cho(p_giu_cho_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_dt JSONB;
  v_kq JSONB;
BEGIN
  v_dt := public._dac_trung_giu_cho(p_giu_cho_id);
  v_kq := public.cham_diem_ai('CAU_GIA', v_dt);
  INSERT INTO public."DIEM_RUI_RO_GIU_CHO" ("GiuChoID", "SuKienID", "NguoiDungID", "Diem", "VuotNguong", "LyDo", "DacTrung", "PhienBanMoHinh")
  SELECT gc."GiuChoID", gc."SuKienID", gc."NguoiDungID", (v_kq->>'diem')::NUMERIC,
         COALESCE((v_kq->>'vuotNguong')::BOOLEAN, FALSE), COALESCE(v_kq->'lyDo', '[]'::jsonb), v_dt, v_kq->>'phienBan'
  FROM public."GIU_CHO" gc WHERE gc."GiuChoID" = p_giu_cho_id
  ON CONFLICT ("GiuChoID") DO NOTHING;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'cham_diem_giu_cho bo qua %: %', p_giu_cho_id, SQLERRM;
END $$;

-- Trong so cua 1 luot giu khi tinh cau (Module B): vuot nguong -> 0; diem 0,5..nguong -> 1 - diem; con lai -> 1.
-- Che do TAT hoac chua cham -> 1 (giu nguyen so tho).
CREATE OR REPLACE FUNCTION public._trong_so_giu_cho(p_giu_cho_id UUID)
RETURNS NUMERIC
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE((
    SELECT CASE WHEN d."Diem" IS NULL THEN 1
                WHEN d."VuotNguong" THEN 0
                WHEN d."Diem" >= 0.5 THEN 1 - d."Diem"
                ELSE 1 END
    FROM public."DIEM_RUI_RO_GIU_CHO" d
    WHERE d."GiuChoID" = p_giu_cho_id AND public._che_do_chong_bot(d."SuKienID") <> 'TAT'), 1);
$$;

-- Khu co cau bat thuong: >= 30% so ve dang giu (con han) thuoc luot giu bi AI gan co.
CREATE OR REPLACE FUNCTION public._khu_co_cau_bat_thuong(p_khu_vuc_id INTEGER)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(sum(ct."SoLuong") FILTER (WHERE d."VuotNguong") >= 0.3 * NULLIF(sum(ct."SoLuong"), 0), FALSE)
  FROM public."CHI_TIET_GIU_CHO" ct
  JOIN public."GIU_CHO" gc ON gc."GiuChoID" = ct."GiuChoID"
  LEFT JOIN public."DIEM_RUI_RO_GIU_CHO" d ON d."GiuChoID" = gc."GiuChoID"
  WHERE ct."KhuVucID" = p_khu_vuc_id AND gc."TrangThai" = 'ACTIVE' AND gc."HetHanLuc" > NOW()
    AND public._che_do_chong_bot(gc."SuKienID") <> 'TAT';
$$;

-- ---------------------------------------------------------------------------
-- Trigger gan vao luong Sprint 2 (khong sua ham cu)
-- ---------------------------------------------------------------------------
-- (1) UC-T2-01 giu cho: BAO_VE -> gioi han so luot giu / tai khoan / su kien trong 10 phut (chan "giu roi bo" lien tuc).
--     Client hien san "Khong the giu ghe luc nay. Vui long thu lai sau."
CREATE OR REPLACE FUNCTION public.trg_chong_bot_toc_do_giu_cho()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_gioi_han INTEGER;
BEGIN
  IF NEW."NguoiDungID" IS NULL THEN RETURN NEW; END IF;
  SELECT "SoLuotGiuToiDa10Phut" INTO v_gioi_han FROM public."CAU_HINH_CHONG_BOT"
  WHERE "SuKienID" = NEW."SuKienID" AND "CheDo" = 'BAO_VE';
  IF v_gioi_han IS NOT NULL AND (
       SELECT count(*) FROM public."GIU_CHO" x
       WHERE x."NguoiDungID" = NEW."NguoiDungID" AND x."SuKienID" = NEW."SuKienID"
         AND x."NgayTao" > NOW() - INTERVAL '10 minutes') >= v_gioi_han THEN
    RAISE EXCEPTION 'GIU_CHO_QUA_NHANH' USING ERRCODE = 'P0001',
      DETAIL = format('Toi da %s luot giu cho trong 10 phut', v_gioi_han);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_chong_bot_toc_do_giu_cho ON public."GIU_CHO";
CREATE TRIGGER trg_chong_bot_toc_do_giu_cho BEFORE INSERT ON public."GIU_CHO"
  FOR EACH ROW EXECUTE FUNCTION public.trg_chong_bot_toc_do_giu_cho();

-- (2) Cham diem moi luot giu luc cuoi giao dich (DEFERRED: luc do CHI_TIET_GIU_CHO da du).
CREATE OR REPLACE FUNCTION public.trg_chong_bot_cham_diem()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF public._che_do_chong_bot(NEW."SuKienID") <> 'TAT' THEN
    PERFORM public._cham_diem_giu_cho(NEW."GiuChoID");
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_chong_bot_cham_diem ON public."GIU_CHO";
CREATE CONSTRAINT TRIGGER trg_chong_bot_cham_diem AFTER INSERT ON public."GIU_CHO"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.trg_chong_bot_cham_diem();

-- (3) UC-T2-01 thanh toan: BAO_VE + luot giu rui ro cao + su kien KHONG bat OTP -> bat buoc OTP moi.
--     Tra dung loi 42501 "...OTP..." nhu xac_nhan_thanh_toan, nen client tu gia han 1 lan va mo hop thoai OTP.
--     (Su kien da bat OTP thi xac_nhan_thanh_toan tu kiem, trigger khong lam gi.)
CREATE OR REPLACE FUNCTION public.trg_chong_bot_otp_theo_rui_ro()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_moc NUMERIC;
BEGIN
  IF NEW."TrangThai" <> 'CONVERTED' OR OLD."TrangThai" <> 'ACTIVE' THEN RETURN NEW; END IF;
  IF public._che_do_chong_bot(NEW."SuKienID") <> 'BAO_VE' THEN RETURN NEW; END IF;
  IF COALESCE((SELECT "YeuCauXacMinhOTP" FROM public."CAU_HINH_SU_KIEN" WHERE "SuKienID" = NEW."SuKienID"), FALSE) THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public."DIEM_RUI_RO_GIU_CHO" WHERE "GiuChoID" = NEW."GiuChoID" AND "VuotNguong") THEN
    RETURN NEW;
  END IF;
  -- Su kien dang o che do thu nghiem (UC-T4-10) + tai khoan demo @demo.vn (hop thu khong nhan email that):
  -- khong ep OTP de demo/kiem thu khong bi ket o buoc thanh toan. Luot giu van duoc cham diem va bao cao.
  IF COALESCE((SELECT LOWER(ch."TuyChonMoRong"->>'moPhong') = 'true' FROM public."CAU_HINH_SU_KIEN" ch
               WHERE ch."SuKienID" = NEW."SuKienID"), FALSE)
     AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW."NguoiDungID" AND lower(u.email) LIKE '%@demo.vn') THEN
    RETURN NEW;
  END IF;
  v_moc := public.moc_otp_moi_nhat();
  IF v_moc IS NULL OR v_moc < floor(extract(epoch FROM NEW."NgayTao"))
     OR EXISTS (SELECT 1 FROM public."GIU_CHO" g WHERE g."NguoiDungID" = NEW."NguoiDungID"
                  AND g."GiuChoID" <> NEW."GiuChoID" AND g."MocOtpDaDung" = v_moc) THEN
    RAISE EXCEPTION 'Can xac minh OTP de xac nhan thanh toan (luot giu can xac minh them)' USING ERRCODE = '42501';
  END IF;
  NEW."MocOtpDaDung" := v_moc;   -- OTP nay khong dung lai cho giao dich khac
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_chong_bot_otp_theo_rui_ro ON public."GIU_CHO";
CREATE TRIGGER trg_chong_bot_otp_theo_rui_ro BEFORE UPDATE OF "TrangThai" ON public."GIU_CHO"
  FOR EACH ROW EXECUTE FUNCTION public.trg_chong_bot_otp_theo_rui_ro();

-- (4) UC-T4-08 tu duyet (luoi an toan): khu co cau bat thuong thi KHONG tu duyet de xuat TANG gia
--     (ca tu_duyet_he_thong lan tu_duyet_de_xuat_gia, nhan biet qua ghi chu '[TU_DONG]'). Giao dich tu duyet bi huy
--     tron ven; de xuat tu het han sau 120 phut nhu Sprint 2 -> BTC KHONG phai canh.
--     Binh thuong vong dinh gia da tu giu gia truoc do (revenueGuard.js: TAM_GIU_GIA_CAU_BAT_THUONG), trigger nay chi bat
--     truong hop de xuat duoc tao luc binh thuong nhung toi luc tu duyet thi khu da bat thuong.
CREATE OR REPLACE FUNCTION public.trg_chong_bot_tam_dung_tu_duyet()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW."TrangThaiDuyet" = 'APPROVED' AND OLD."TrangThaiDuyet" = 'PENDING'
     AND COALESCE(NEW."GhiChuDuyet", '') LIKE '[TU_DONG]%'
     AND NEW."GiaDeXuat" > NEW."GiaHienTai"
     AND public._khu_co_cau_bat_thuong(NEW."KhuVucID") THEN
    RAISE EXCEPTION 'TAM_DUNG_TU_DUYET_CAU_BAT_THUONG' USING ERRCODE = 'P0001',
      HINT = 'Nhieu luot giu cho cua khu nay bi AI gan co; tam giu gia, de xuat tu het han sau 120 phut.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_chong_bot_tam_dung_tu_duyet ON public."DE_XUAT_GIA";
CREATE TRIGGER trg_chong_bot_tam_dung_tu_duyet BEFORE UPDATE OF "TrangThaiDuyet" ON public."DE_XUAT_GIA"
  FOR EACH ROW EXECUTE FUNCTION public.trg_chong_bot_tam_dung_tu_duyet();

DO $$
DECLARE f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY['public._che_do_chong_bot(integer)', 'public._dac_trung_giu_cho(uuid)',
    'public._cham_diem_giu_cho(uuid)', 'public._trong_so_giu_cho(uuid)', 'public._khu_co_cau_bat_thuong(integer)',
    'public.trg_chong_bot_toc_do_giu_cho()', 'public.trg_chong_bot_cham_diem()', 'public.trg_chong_bot_otp_theo_rui_ro()',
    'public.trg_chong_bot_tam_dung_tu_duyet()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- RPC cho BTC (UC-BTC-06 mo rong + UC-T4-07 mo rong)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.luu_cau_hinh_chong_bot(p_su_kien_id INTEGER, p_che_do TEXT, p_so_luot_10_phut INTEGER DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_to_chuc UUID;
  v public."CAU_HINH_CHONG_BOT";
BEGIN
  SELECT "ToChucID" INTO v_to_chuc FROM public."SU_KIEN" WHERE "SuKienID" = p_su_kien_id;
  IF v_to_chuc IS NULL THEN RAISE EXCEPTION 'SU_KIEN_KHONG_TON_TAI' USING ERRCODE = 'P0002'; END IF;
  IF NOT public.co_quyen_bien_tap_to_chuc(v_to_chuc) THEN RAISE EXCEPTION 'KHONG_CO_QUYEN' USING ERRCODE = '42501'; END IF;
  IF p_che_do NOT IN ('TAT', 'GIAM_SAT', 'BAO_VE') THEN RAISE EXCEPTION 'CHE_DO_KHONG_HOP_LE' USING ERRCODE = '22023'; END IF;
  INSERT INTO public."CAU_HINH_CHONG_BOT" AS c ("SuKienID", "CheDo", "SoLuotGiuToiDa10Phut", "NguoiCapNhatID", "NgayCapNhat")
  VALUES (p_su_kien_id, p_che_do, COALESCE(p_so_luot_10_phut, 6), auth.uid(), NOW())
  ON CONFLICT ("SuKienID") DO UPDATE SET
    "CheDo" = EXCLUDED."CheDo",
    "SoLuotGiuToiDa10Phut" = COALESCE(p_so_luot_10_phut, c."SoLuotGiuToiDa10Phut"),
    "NguoiCapNhatID" = EXCLUDED."NguoiCapNhatID", "NgayCapNhat" = NOW()
  RETURNING * INTO v;
  RETURN jsonb_build_object('suKienId', v."SuKienID", 'cheDo', v."CheDo", 'soLuotGiuToiDa10Phut', v."SoLuotGiuToiDa10Phut");
END $$;

-- Bao cao cho BTC: bao nhieu luot giu bi gan co, ly do nao, cum tai khoan dang ngo. Email luon duoc che.
CREATE OR REPLACE FUNCTION public.bao_cao_chong_bot(p_su_kien_id INTEGER)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' SET jit TO off
AS $$
DECLARE
  v_to_chuc UUID;
  v_gioi_han INTEGER;
BEGIN
  SELECT "ToChucID" INTO v_to_chuc FROM public."SU_KIEN" WHERE "SuKienID" = p_su_kien_id;
  IF v_to_chuc IS NULL OR NOT public.la_thanh_vien_to_chuc(v_to_chuc) THEN
    RAISE EXCEPTION 'KHONG_CO_QUYEN' USING ERRCODE = '42501';
  END IF;
  v_gioi_han := COALESCE((SELECT "SoLuotGiuToiDa10Phut" FROM public."CAU_HINH_CHONG_BOT" WHERE "SuKienID" = p_su_kien_id), 6);
  RETURN jsonb_build_object(
    'cheDo', public._che_do_chong_bot(p_su_kien_id),
    'mohinh', (SELECT "MaMoHinh" || '@' || "PhienBan" FROM public."MO_HINH_AI" WHERE "MaMoHinh" = 'CAU_GIA' AND "KichHoat"),
    'soLuotDaCham', (SELECT count(*) FROM public."DIEM_RUI_RO_GIU_CHO" WHERE "SuKienID" = p_su_kien_id),
    'soLuotBiGanCo', (SELECT count(*) FROM public."DIEM_RUI_RO_GIU_CHO" WHERE "SuKienID" = p_su_kien_id AND "VuotNguong"),
    'soVeBiGanCoDangGiu', (SELECT COALESCE(sum(ct."SoLuong"), 0) FROM public."DIEM_RUI_RO_GIU_CHO" d
        JOIN public."GIU_CHO" gc ON gc."GiuChoID" = d."GiuChoID" JOIN public."CHI_TIET_GIU_CHO" ct ON ct."GiuChoID" = gc."GiuChoID"
        WHERE d."SuKienID" = p_su_kien_id AND d."VuotNguong" AND gc."TrangThai" = 'ACTIVE' AND gc."HetHanLuc" > NOW()),
    'lyDoPhoBien', COALESCE((SELECT jsonb_object_agg(t, n) FROM (
        SELECT l->>'dacTrung' AS t, count(*) AS n FROM public."DIEM_RUI_RO_GIU_CHO" d, jsonb_array_elements(d."LyDo") l
        WHERE d."SuKienID" = p_su_kien_id AND d."VuotNguong" GROUP BY 1) s), '{}'::jsonb),
    'luotNghiNgo', COALESCE((SELECT jsonb_agg(x ORDER BY (x->>'diem')::NUMERIC DESC) FROM (
        SELECT jsonb_build_object('giuChoId', d."GiuChoID", 'taiKhoan', public.che_email_nguoi_dung(u.email),
               'diem', d."Diem", 'lyDo', d."LyDo", 'trangThai', gc."TrangThai", 'luc', d."NgayCham") AS x
        FROM public."DIEM_RUI_RO_GIU_CHO" d JOIN public."GIU_CHO" gc ON gc."GiuChoID" = d."GiuChoID"
        LEFT JOIN auth.users u ON u.id = d."NguoiDungID"
        WHERE d."SuKienID" = p_su_kien_id AND d."VuotNguong" ORDER BY d."Diem" DESC LIMIT 20) s), '[]'::jsonb),
    -- UC-T2-02: lach han muc 4 ve bang nhieu tai khoan -> cum tai khoan dung chung 1 phien trinh duyet. Chi bao cao.
    'cumTaiKhoanCungPhien', COALESCE((SELECT jsonb_agg(jsonb_build_object('soTaiKhoan', n, 'soVe', ve) ORDER BY n DESC, ve DESC) FROM (
        SELECT gc."PhienNguoiDung", count(DISTINCT gc."NguoiDungID") AS n,
               COALESCE(sum(ct."SoLuong") FILTER (WHERE gc."TrangThai" IN ('ACTIVE', 'CONVERTED')), 0) AS ve
        FROM public."GIU_CHO" gc LEFT JOIN public."CHI_TIET_GIU_CHO" ct ON ct."GiuChoID" = gc."GiuChoID"
        WHERE gc."SuKienID" = p_su_kien_id
        GROUP BY gc."PhienNguoiDung" HAVING count(DISTINCT gc."NguoiDungID") >= 2 LIMIT 50) s), '[]'::jsonb),
    'taiKhoanChamNguongTocDo', (SELECT count(DISTINCT w."NguoiDungID") FROM (
        SELECT a."NguoiDungID", count(*) OVER (PARTITION BY a."NguoiDungID" ORDER BY a."NgayTao"
                                                RANGE BETWEEN INTERVAL '10 minutes' PRECEDING AND CURRENT ROW) AS c
        FROM public."GIU_CHO" a WHERE a."SuKienID" = p_su_kien_id AND a."NguoiDungID" IS NOT NULL) w
        WHERE w.c >= v_gioi_han),
    'khuCauBatThuong', COALESCE((SELECT jsonb_agg(kv."KhuVucID") FROM public."KHU_VUC" kv
        WHERE kv."SuKienID" = p_su_kien_id AND public._khu_co_cau_bat_thuong(kv."KhuVucID")), '[]'::jsonb));
END $$;

REVOKE ALL ON FUNCTION public.luu_cau_hinh_chong_bot(INTEGER, TEXT, INTEGER), public.bao_cao_chong_bot(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.luu_cau_hinh_chong_bot(INTEGER, TEXT, INTEGER), public.bao_cao_chong_bot(INTEGER) TO authenticated;
