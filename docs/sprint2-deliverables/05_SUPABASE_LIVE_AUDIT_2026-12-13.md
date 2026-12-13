# 05 — Audit CSDL Supabase LIVE (2026-12-13)

> **Loại tài liệu:** Kiểm toán chỉ đọc (read-only) đối chiếu CSDL production với migrations trong repo và các tài liệu Sprint 2.
> **Nguyên tắc:** Mọi con số dưới đây được lấy trực tiếp từ CSDL live bằng lệnh ghi kèm. Không có thay đổi nào được thực hiện trên production.
> **Script tái lập:** [`scripts/audit_supabase_live.sql`](../../scripts/audit_supabase_live.sql) — chạy lại sẽ ra đúng các số trong tài liệu này.

---

## 1. Phạm vi & thời điểm kiểm tra

| Hạng mục | Giá trị | Cách xác minh |
|---|---|---|
| Dự án | EventTicketing | `supabase migration list --linked` |
| Project ref | `qxkgkbayxxaakkwtepss` | cùng lệnh trên (dòng `Target:`) |
| Môi trường | production (nhánh linked) | cùng lệnh trên |
| Supabase CLI | `3.6.0` | `supabase --version` |
| PostgreSQL | `17.6` | `select current_setting('server_version')` |
| CSDL / user thực thi | `postgres` / `postgres` | `select current_database(), current_user` |
| Thời điểm chụp số liệu | `2026-12-13 10:30:14 UTC` | `select now() at time zone 'UTC'` |
| Commit repo tham chiếu | `6321445` (main, clean) | `git rev-parse --short HEAD` |

**Phạm vi:** schema `public` (bảng, view, hàm, trigger, quyền), `cron.job` + `cron.job_run_details`, `pg_extension`, `supabase_migrations.schema_migrations`, danh sách Edge Functions. Không kiểm tra dữ liệu nghiệp vụ theo nội dung, không kiểm thử tải.

**Lệnh gốc dùng xuyên suốt:**

```bash
cd /home/xloxkwize/Desktop/EVENTTICKETING
supabase db query --linked --yes "<SQL>"
```

> Lưu ý CLI: `--linked` đã deprecated ở CLI 3.6.0, tương đương `--remote`. Script dùng `--remote --read-only` để không cần xác nhận và không thể ghi.

---

## 2. Bảng trong schema `public`

Truy vấn đếm theo loại object (`scripts/audit_supabase_live.sql` khối `[02]`):

```sql
select c.relkind, count(*) from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','v','m','p','f')
group by 1 order by 1;
```

Kết quả: **`r` = 27, `v` = 2**. Tức **27 bảng thật** (26 nghiệp vụ + 1 hạ tầng) và **2 view không phải nghiệp vụ** (do `pgtap` tạo).

### 2.1. 26 bảng nghiệp vụ

Số dòng là **đếm chính xác** bằng `query_to_xml(...)` trên từng bảng, không dùng `reltuples` (ước lượng) — khối `[03]`/`[04]`. Tổng: **278 cột, 10.188 dòng**.

| # | Bảng | Nhóm | Cột | Dòng | RLS |
|---:|---|---|---:|---:|:--:|
| 1 | `TO_CHUC` | Sprint 1/3 | 6 | 3 | bật |
| 2 | `THANH_VIEN_TO_CHUC` | Sprint 1/3 | 5 | 5 | bật |
| 3 | `HO_SO_NGUOI_DUNG` | Sprint 1/3 | 6 | 22 | bật |
| 4 | `DIA_DIEM` | Sprint 1/3 | 7 | 1 | bật |
| 5 | `SU_KIEN` | Sprint 1/3 | 33 | 15 | bật |
| 6 | `SU_KIEN_NGHE_SI` | Sprint 1/3 | 5 | 10 | bật |
| 7 | `NGHE_SI` | Sprint 1/3 | 7 | 10 | bật |
| 8 | `PHIEN_BAN_SO_DO` | Sprint 1/3 | 7 | 0 | bật |
| 9 | `SUAT_DIEN` | Sprint 1/3 | 15 | 17 | bật |
| 10 | `KHU_VUC` | Sprint 1/3 | 12 | 82 | bật |
| 11 | `GHE` | Sprint 1/3 | 9 | 2.954 | bật |
| 12 | `GIU_CHO` | Sprint 1/3 | 11 | 0 | bật |
| 13 | `CHI_TIET_GIU_CHO` | Sprint 1/3 | 7 | 0 | bật |
| 14 | `CAU_HINH_SU_KIEN` | Sprint 1/3 | 9 | 15 | bật |
| 15 | `QUY_TAC_GIA` | Định giá/Audit | 18 | 73 | bật |
| 16 | `DE_XUAT_GIA` | Định giá/Audit | 18 | 5.644 | bật |
| 17 | `NHAT_KY_GIA` | Định giá/Audit | 10 | 330 | bật |
| 18 | `NHAT_KY_DINH_GIA` | Định giá/Audit | 20 | 911 | bật |
| 19 | `NHAT_KY_CAU_HINH_MUA_VE` | Định giá/Audit | 9 | 8 | bật |
| 20 | `MO_PHONG_GHE` | Demo/Mô phỏng | 9 | 0 | bật |
| 21 | `CAU_HINH_DEMO` | Demo/Mô phỏng | 3 | 0 | bật |
| 22 | `MO_HINH_AI` | Anti-Bot/Doanh thu | 11 | 2 | bật |
| 23 | `CAU_HINH_CHONG_BOT` | Anti-Bot/Doanh thu | 5 | 3 | bật |
| 24 | `DIEM_RUI_RO_GIU_CHO` | Anti-Bot/Doanh thu | 9 | 0 | bật |
| 25 | `GIA_THAM_CHIEU` | Anti-Bot/Doanh thu | 15 | 78 | bật |
| 26 | `KE_HOACH_DOANH_THU` | Anti-Bot/Doanh thu | 9 | 3 | bật |

Cộng theo nhóm: 14 + 5 + 2 + 5 = **26 bảng** — khớp cách phân nhóm tại `docs/sprint2-deliverables/03_SPRINT2_DATABASE_DESIGN_21_TABLES.md`.

### 2.2. 1 bảng hạ tầng

| Bảng | Cột | Dòng | RLS | Ghi chú |
|---|---:|---:|:--:|---|
| `CAU_HINH_LICH_TINH_GIA` | 3 | 2 | bật | Lưu `URL_HAM` + `CRON_SECRET` cho `goi_ham_tinh_gia()`; đã `REVOKE ALL` khỏi `PUBLIC, anon, authenticated` trong `20261130120000_sprint2_lich_tinh_gia_may_chu.sql` |

Kiểm tra quyền (khối `[21]`): `anon_select=false`, `authenticated_select=false`, `anon_insert=false`, `authenticated_insert=false`.

### 2.3. Object KHÔNG phải bảng nghiệp vụ trong `public`

| Object | Loại | Cột | Nguồn | Quyền đọc |
|---|---|---:|---|---|
| `tap_funky` | view | 13 | extension `pgtap` | `anon=true`, `authenticated=true` |
| `pg_all_foreign_keys` | view | 16 | extension `pgtap` | `anon=true`, `authenticated=true` |

Đây **không phải** bảng ứng dụng, không nằm trong ERD, và không có trong migrations của repo — chúng xuất hiện vì extension `pgtap` được cài vào `public`. Đếm bảng nghiệp vụ **phải loại 2 view này**.

---

## 3. RPC ứng dụng trong `public`

Truy vấn loại trừ hàm của extension (`pg_depend.deptype='e'`) và tiền tố `tap_` (khối `[06]`–`[08]`):

```sql
select count(*) from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
where n.nspname = 'public' and d.objid is null and p.proname not like 'tap_%';
```

Kết quả phân tầng:

| Tầng | Số lượng |
|---|---:|
| Tổng số hàm trong `public` | 1.164 |
| Hàm thuộc extension (toàn bộ là `pgtap`) | 1.079 |
| **Hàm ứng dụng** (`1164 − 1079`) | **85** |
| — trong đó `RETURNS trigger` | 19 |
| — trong đó gọi được qua API (callable) | 66 |
| — callable mà role `anon` được `EXECUTE` | 9 |

> 64/66 hàm callable là `SECURITY DEFINER`; hai hàm **không** `SECURITY DEFINER` là `che_email_nguoi_dung(text)` và `nhan_hang_ghe(integer)`.

Nhóm theo chức năng (nêu hàm tiêu biểu; danh sách đầy đủ 85 hàm ở khối `[08]`):

| Nhóm | Hàm tiêu biểu |
|---|---|
| **Giữ chỗ / thanh toán** | `tao_giu_cho`, `tao_giu_cho_theo_suat`, `gia_han_giu_cho`, `huy_giu_cho`, `xac_nhan_thanh_toan`, `expire_seat_holds`, `ve_cua_toi` |
| **Định giá** | `luu_quy_tac_gia`, `luu_de_xuat_gia`, `duyet_de_xuat_gia`, `tu_choi_de_xuat_gia`, `tu_duyet_he_thong`, `goi_ham_tinh_gia`, `tinh_gia_tham_chieu`, `lay_goi_y_khung_gia` |
| **Anti-bot / doanh thu** | `cham_diem_ai`, `bao_cao_chong_bot`, `luu_cau_hinh_chong_bot`, `chi_so_doanh_thu`, `tinh_kich_ban_doanh_thu`, `luu_ke_hoach_doanh_thu`, `uoc_luong_do_co_gian` |
| **Cấu hình** | `luu_su_kien_toan_dien`, `tao_ban_nhap_su_kien`, `cong_bo_su_kien`, `luu_cau_hinh_mua_ve`, `dat_che_do_duyet_gia`, `bat_che_do_thu_nghiem` |
| **Tiện ích / phân quyền** | `lay_loai_tai_khoan`, `la_ban_to_chuc`, `la_thanh_vien_to_chuc`, `co_quyen_dinh_gia`, `co_quyen_bien_tap_to_chuc`, `lay_nhip_ban`, `lay_hoat_dong_su_kien` |

**Bề mặt API thực tế rất hẹp:** chỉ 9 hàm callable cho `anon` (khối `[09]`–`[10]`):

```
co_quyen_bien_tap_to_chuc(uuid), huy_giu_cho(uuid, uuid), la_ban_to_chuc(),
la_ban_to_chuc(uuid), la_thanh_vien_to_chuc(uuid),
lay_bien_dong_gia_cong_khai(integer), lay_loai_tai_khoan(),
lay_loai_tai_khoan(uuid), lay_ton_kho_khu_dung(integer)
```

Phần lớn RPC còn lại chỉ `authenticated`/`service_role` gọi được — phù hợp thiết kế "mọi ghi dữ liệu đi qua SECURITY DEFINER".

---

## 4. Trigger trên các bảng trọng yếu

Tổng trigger phi hệ thống trong `public`: **21** (khối `[13]`). Trong đó **19 trigger nằm trên 9 bảng trọng yếu** dưới đây; 2 trigger còn lại là `HO_SO_NGUOI_DUNG.trg_kiem_tra_khong_tu_nang_cap` và `SU_KIEN.trg_kiem_tra_cong_bo_su_kien`.

| Bảng | Trigger | Thời điểm / sự kiện | Hàm |
|---|---|---|---|
| `GIU_CHO` | `trg_chan_btc_giu_cho` | BEFORE INSERT | `chan_btc_giu_cho()` |
| `GIU_CHO` | `trg_chong_bot_cham_diem` | CONSTRAINT AFTER INSERT, DEFERRABLE INITIALLY DEFERRED | `trg_chong_bot_cham_diem()` |
| `GIU_CHO` | `trg_chong_bot_otp_theo_rui_ro` | BEFORE UPDATE OF `TrangThai` | `trg_chong_bot_otp_theo_rui_ro()` |
| `GIU_CHO` | `trg_chong_bot_toc_do_giu_cho` | BEFORE INSERT | `trg_chong_bot_toc_do_giu_cho()` |
| `GIU_CHO` | `trg_giucho_suatdien_sukien` | BEFORE INSERT OR UPDATE OF `SuatDienID`,`SuKienID` | `kiem_tra_suat_dien_thuoc_su_kien()` |
| `GIU_CHO` | `trg_tinh_gia_sau_thanh_toan` | AFTER UPDATE OF `TrangThai` | `trg_tinh_gia_sau_thanh_toan()` |
| `GHE` | `trg_ghi_thoi_diem_doi_trang_thai_ghe` | BEFORE UPDATE OF `TrangThai` | `ghi_thoi_diem_doi_trang_thai_ghe()` |
| `KHU_VUC` | `trg_khuvuc_suatdien_sukien` | BEFORE INSERT OR UPDATE OF `SuatDienID`,`SuKienID` | `kiem_tra_suat_dien_thuoc_su_kien()` |
| `KHU_VUC` | `trg_kiem_soat_doi_gia_truc_tiep` | BEFORE UPDATE OF `GiaVeNiemYet` | `kiem_soat_doi_gia_truc_tiep()` |
| `QUY_TAC_GIA` | `trg_huy_de_xuat_khi_doi_cau_hinh` | AFTER UPDATE (WHEN 13 cột cấu hình thay đổi) | `huy_de_xuat_khi_doi_cau_hinh()` |
| `DE_XUAT_GIA` | `trg_chan_duyet_gia_khu_het_ve` | BEFORE UPDATE OF `TrangThaiDuyet` | `trg_chan_duyet_gia_khu_het_ve()` |
| `DE_XUAT_GIA` | `trg_chong_bot_tam_dung_tu_duyet` | BEFORE UPDATE OF `TrangThaiDuyet` | `trg_chong_bot_tam_dung_tu_duyet()` |
| `CAU_HINH_SU_KIEN` | `trg_khoa_cau_hinh_mua_ve` | BEFORE INSERT OR UPDATE | `khoa_cau_hinh_mua_ve()` |
| `CAU_HINH_SU_KIEN` | `trg_kiem_soat_cau_hinh_mua_ve` | AFTER INSERT OR DELETE OR UPDATE | `kiem_soat_cau_hinh_mua_ve()` |
| `NHAT_KY_GIA` | `chan_sua_xoa_nhat_ky_gia` | BEFORE DELETE OR UPDATE | `chan_sua_xoa_nhat_ky_gia()` |
| `NHAT_KY_DINH_GIA` | `trg_chan_sua_xoa_nhat_ky_dinh_gia` | BEFORE DELETE OR UPDATE | `chan_sua_xoa_nhat_ky_dinh_gia()` |
| `NHAT_KY_DINH_GIA` | `trg_chan_truncate_nhat_ky_dinh_gia` | BEFORE TRUNCATE (FOR EACH STATEMENT) | `chan_sua_xoa_nhat_ky_dinh_gia()` |
| `NHAT_KY_CAU_HINH_MUA_VE` | `trg_chan_sua_xoa_nhat_ky_cau_hinh_mua_ve` | BEFORE DELETE OR UPDATE | `chan_sua_xoa_nhat_ky_cau_hinh_mua_ve()` |
| `NHAT_KY_CAU_HINH_MUA_VE` | `trg_chan_truncate_nhat_ky_cau_hinh_mua_ve` | BEFORE TRUNCATE (FOR EACH STATEMENT) | `chan_sua_xoa_nhat_ky_cau_hinh_mua_ve()` |

Quan sát: 3 bảng nhật ký (`NHAT_KY_GIA`, `NHAT_KY_DINH_GIA`, `NHAT_KY_CAU_HINH_MUA_VE`) đều bị chặn `UPDATE/DELETE` và (2 bảng sau) chặn cả `TRUNCATE` — đúng tính chất bất biến. `GIU_CHO` có 6 trigger, là bảng bị kiểm soát dày nhất (anti-bot + toàn vẹn sự kiện + tính lại giá).

---

## 5. pg_cron

Khối `[15]`:

```sql
select jobid, jobname, schedule, active, command from cron.job order by jobid;
```

| jobid | jobname | schedule | active | Lệnh |
|---:|---|---|:--:|---|
| 1 | `eventticketing-expire-seat-holds` | `10 seconds` | true | `SELECT public.expire_seat_holds();` |
| 2 | `tinh-gia-moi-phut` | `* * * * *` | true | `select public.goi_ham_tinh_gia(null)` |

- **Job 1 — giải phóng giữ chỗ hết hạn:** gọi `expire_seat_holds()` mỗi 10 giây; hàm quét `GIU_CHO` quá hạn và trả ghế về trạng thái trống (định nghĩa tại `20260929120000_sprint1_hold_hardening.sql`).
- **Job 2 — tính giá mỗi phút:** gọi `goi_ham_tinh_gia(null)`; hàm đọc `URL_HAM` + `CRON_SECRET` từ `CAU_HINH_LICH_TINH_GIA` rồi `net.http_post` sang Edge Function `tinh-gia` kèm header `x-cron-secret` (`20261130120000_sprint2_lich_tinh_gia_may_chu.sql`).

Bằng chứng job thực sự chạy (khối `[16]`): 4 lần gần nhất đều `succeeded`, ví dụ `tinh-gia-moi-phut | succeeded | 2026-12-13 10:30:00.124 UTC` và `eventticketing-expire-seat-holds | succeeded | 2026-12-13 10:29:52.397 UTC`.

---

## 6. Extensions & schema

Khối `[17]`:

| Extension | Phiên bản | Schema cài (`extnamespace`) |
|---|---|---:|
| `pg_cron` | 1.6.4 | `pg_catalog` |
| `pg_net` | 0.20.4 | **`public`** |
| `pg_stat_statements` | 1.11 | `extensions` |
| `pgcrypto` | 1.3 | `extensions` |
| `pgtap` | 1.3.3 | **`public`** |
| `plpgsql` | 1.0 | `pg_catalog` |
| `supabase_vault` | 0.3.1 | `vault` |
| `uuid-ossp` | 1.1 | `extensions` |

Danh sách schema (khối `[19]`): `auth, cron, extensions, graphql, graphql_public, net, public, realtime, storage, supabase_migrations, vault`.

### Hệ quả của việc `pgtap` nằm trong `public`

1. **1.079 hàm** của `pgtap` nằm trong `public`, và **`anon` + `authenticated` đều có `EXECUTE`** trên toàn bộ (khối `[11]`). Vì `public` là schema được PostgREST expose, các hàm này trở thành endpoint `/rest/v1/rpc/*` công khai (ví dụ `plan`, `ok`, `is`, `finish`, `runtests`).
2. **2 view** `tap_funky`, `pg_all_foreign_keys` nằm trong `public` và **đọc được bởi `anon`/`authenticated`** (khối `[05]`) → lộ metadata hàm và khoá ngoại.
3. **Nhiễu công cụ:** 1.079/1.164 hàm `public` là của `pgtap`. Các lệnh `db diff`/`db dump`/fingerprint buộc phải lọc thủ công — chính repo đã phải làm việc này tại `docs/sprint2-supabase/fingerprint-cau-truc.sql` ("Bỏ các dòng liên quan pg_all_foreign_keys, tap_funky (pgTAP)").
4. **Sai lệch với thông lệ Supabase:** extension kiểm thử không nên cài vào schema expose API ở môi trường production.

### Hệ quả của việc `pg_net` nằm trong `public`

`extnamespace = public` nhưng **toàn bộ 12 hàm của `pg_net` thực tế nằm ở schema `net`** (khối `[18]`), nên `public` không bị cộng thêm hàm `pg_net`. Rủi ro thấp hơn `pgtap`, chủ yếu là cấu hình `extnamespace` trỏ sai chỗ và có thể khiến object mới của extension rơi vào `public` ở lần nâng cấp sau.

---

## 7. Edge Functions

`supabase functions list`:

| slug | status | version | verify_jwt | created_at | updated_at |
|---|---|---:|---:|---|---|
| `tinh-gia` | ACTIVE | 9 | `false` | 2026-11-29 17:59 UTC | 2026-12-09 00:30 UTC |

Chỉ có **1 Edge Function**. `verify_jwt=false` là chủ ý: hàm tự xác thực bằng header `x-cron-secret` do `goi_ham_tinh_gia()` gửi kèm (secret đọc từ `CAU_HINH_LICH_TINH_GIA`, không nằm trong mã nguồn). Cần bảo đảm secret này đủ mạnh và không bị log ra ngoài.

---

## 8. Đối chiếu migration local ↔ remote

`supabase migration list --linked`:

| Chỉ số | Local | Remote |
|---|---:|---:|
| Số migration | **62** | **62** |
| Migration lệch (chỉ có ở một bên) | **0** | **0** |
| Version mới nhất | `20261208150000` | `20261208150000` |

Kiểm tra chéo trong CSDL (khối `[20]`): `select count(*), max(version) from supabase_migrations.schema_migrations` → **62**, `20261208150000`.

Kết luận: **parity tuyệt đối 62/62**, không có migration "trôi" (drift) giữa repo và production.

---

## 9. Lệch phát hiện & Khuyến nghị

> Mục này **chỉ khuyến nghị**. Không có thay đổi nào được thực hiện trên production.

| # | Phát hiện | Mức độ | Bằng chứng | Khuyến nghị |
|---|---|---|---|---|
| **F1** | `pgtap` 1.3.3 cài trong `public`: 1.079 hàm + 2 view, `anon`/`authenticated` có `EXECUTE`/`SELECT` | **Trung bình** (bảo mật + vệ sinh schema) | Khối `[11]`, `[05]` | Khi có cửa sổ bảo trì: `ALTER EXTENSION pgtap SET SCHEMA tests;` (tạo schema `tests` trước), sau đó `REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tests FROM PUBLIC, anon, authenticated;` và kiểm tra lại `/rest/v1/rpc/*` không còn `tap_*`. Cân nhắc **không cài `pgtap` trên production**, chỉ cài ở local/CI. |
| **F2** | Tài liệu ghi **56 migrations** trong khi live và repo là **62** | **Trung bình** (tài liệu lệch thực tế) | `docs/sprint2-deliverables/00_README.md:4`, `03_..._21_TABLES.md:3,168`, `docs/sprint1-deliverables/05_...md:29` | Cập nhật 56 → 62 và ghi rõ 6 migration phát sinh sau mốc `20261204` (đến `20261208150000`). Nên thêm bước CI so `ls supabase/migrations | wc -l` với số trong README. |
| **F3** | Danh sách extension trong tài liệu thiếu `pg_net 0.20.4` | **Thấp** | `docs/sprint2-supabase/P1-kiem-tra-truoc-staging.md` §5.1 liệt kê 7 extension; live có 8 | Bổ sung `pg_net 0.20.4` vào bảng extension và ghi schema `public`. |
| **F4** | 10/27 bảng bật RLS nhưng **không có policy nào** (`CAU_HINH_CHONG_BOT`, `CAU_HINH_DEMO`, `CAU_HINH_LICH_TINH_GIA`, `CHI_TIET_GIU_CHO`, `DIEM_RUI_RO_GIU_CHO`, `GIA_THAM_CHIEU`, `GIU_CHO`, `KE_HOACH_DOANH_THU`, `MO_HINH_AI`, `MO_PHONG_GHE`) | **Thấp** (là chủ ý "deny-all", nhưng dễ hiểu nhầm) | Khối `[22]` | Ghi rõ trong tài liệu thiết kế rằng các bảng này **cố tình** không có policy và chỉ truy cập qua hàm `SECURITY DEFINER`. Không thêm policy đại trà. |
| **F5** | `pg_net` có `extnamespace = public` nhưng hàm nằm ở schema `net` | **Thấp** (cấu hình lệch) | Khối `[17]`, `[18]` | (Tuỳ chọn) `ALTER EXTENSION pg_net SET SCHEMA net;` để `extnamespace` phản ánh đúng vị trí object. |
| **F6** | Quyền ghi bảng vẫn cấp ở mức GRANT cho `authenticated` trên một số bảng (`GIU_CHO`, `KHU_VUC`, `CAU_HINH_SU_KIEN`, `SU_KIEN` có `INSERT=true`) | **Thông tin** | `has_table_privilege('authenticated', ..., 'INSERT')` | Hiện RLS chặn ghi thực tế (bảng không policy hoặc policy chặt), nhưng nên thu hẹp GRANT để phòng thủ nhiều lớp: `REVOKE INSERT/UPDATE/DELETE ... FROM authenticated` trên các bảng chỉ ghi qua RPC. |
| **F7** | 2 cron job chạy đúng, không có job lỗi | **Không phải lệch** | Khối `[15]`, `[16]` | Giữ nguyên; nên có cảnh báo khi `cron.job_run_details.status <> 'succeeded'` quá N lần liên tiếp. |

**Đối chiếu nhanh với 5 "fact" ban đầu:**

| Fact | Kết quả | Trạng thái |
|---|---|---|
| 62 migration, parity 62/62 | 62/62, max `20261208150000` | ✅ đúng |
| 26 bảng nghiệp vụ + 1 hạ tầng | 26 + `CAU_HINH_LICH_TINH_GIA` | ✅ đúng |
| 2 cron job (10s, mỗi phút) | `eventticketing-expire-seat-holds`, `tinh-gia-moi-phut` | ✅ đúng |
| `tinh-gia` ACTIVE v9, `verify_jwt=false` | ACTIVE, v9, false | ✅ đúng |
| `pgtap` ở `public` ~1079 hàm + 2 view; `pg_net` ở `public` | 1.079 hàm + 2 view; `pg_net` extnamespace `public` | ✅ đúng (làm rõ: hàm `pg_net` nằm ở schema `net`) |

---

## 10. Cách chạy lại

```bash
# 1. Vào repo gốc (nơi có supabase/ đã link project qxkgkbayxxaakkwtepss)
cd /home/xloxkwize/Desktop/EVENTTICKETING

# 2. Chạy toàn bộ script audit (chỉ SELECT, chế độ read-only, không cần xác nhận)
supabase db query --remote --read-only --file scripts/audit_supabase_live.sql

# 3. Đối chiếu migration local ↔ remote
supabase migration list --linked

# 4. Liệt kê Edge Functions
supabase functions list
```

Ghi chú:

- File SQL: [`scripts/audit_supabase_live.sql`](../../scripts/audit_supabase_live.sql) — mỗi khối là **một câu `SELECT`**, có đánh số `[01]`…`[22]` tương ứng các mục trong tài liệu này.
- `--read-only` đặt transaction ở chế độ chỉ đọc; **không** dùng `db push`, `db reset`, `db diff` ghi ngược, hay bất kỳ `ALTER/DROP/INSERT`.
- CLI 3.6.0 có thể dùng `--linked` thay `--remote` (sẽ in cảnh báo deprecated).
- Nếu chạy trên Supabase SQL Editor, dán từng khối `[nn]`; các khối độc lập nhau.
