# 03 — Thiết kế Cơ sở Dữ liệu Sprint 2 (Đầy đủ 26 Bảng `public` thật)

> **Đối chiếu trực tiếp 62 Supabase migrations** trên nhánh `main` (PR #110–#162 + Khớp nối `20261204`, cập nhật 09/12/2026). Toàn bộ lược đồ gồm **26 bảng `public` thật**: 14 bảng Sprint 1/3 + 5 bảng Dynamic Pricing & Audit bất biến + 2 bảng Kỹ thuật Demo/Mô phỏng + 5 bảng Anti-Bot AI & Quản trị Doanh thu (kèm bảng cấu hình hạ tầng `CAU_HINH_LICH_TINH_GIA`). **Đã loại bỏ hoàn toàn 2 bảng ảo `DON_HANG` và `VE`** từng xuất hiện nhầm trong bản nháp kế hoạch ban đầu.

---

## 1. Sơ đồ ERD Toàn hệ thống (26 Bảng `public`)

![ERD Toàn hệ thống 26 bảng public](./images/erd_full_26_tables.png)

*(Vector: [erd_full_26_tables.svg](./images/erd_full_26_tables.svg))*

---

## 2. Sơ đồ ERD Chi tiết Phân hệ Sprint 2 (17 Bảng liên quan trực tiếp)

![ERD chi tiết phân hệ Sprint 2](./images/erd_sprint2_subsystem.png)

*(Vector: [erd_sprint2_subsystem.svg](./images/erd_sprint2_subsystem.svg))*

```mermaid
erDiagram
  SU_KIEN ||--|| CAU_HINH_SU_KIEN : "1-1 (PK=FK SuKienID)"
  SU_KIEN ||--|{ SUAT_DIEN : "1-N"
  SUAT_DIEN ||--|{ KHU_VUC : "1-N"
  KHU_VUC ||--o{ GHE : "1-N"
  SUAT_DIEN ||--o{ GIU_CHO : "1-N"
  GIU_CHO ||--|{ CHI_TIET_GIU_CHO : "1-N"
  KHU_VUC ||--o{ CHI_TIET_GIU_CHO : "1-N"
  GHE |o--o{ CHI_TIET_GIU_CHO : "0..1-N (NULLable khu đứng)"
  KHU_VUC ||--o| QUY_TAC_GIA : "1-1 (UNIQUE KhuVucID)"
  QUY_TAC_GIA ||--o{ DE_XUAT_GIA : "1-N"
  KHU_VUC ||--o{ DE_XUAT_GIA : "1-N"
  KHU_VUC ||--o{ NHAT_KY_GIA : "1-N (ON DELETE RESTRICT)"
  DE_XUAT_GIA |o--o| NHAT_KY_GIA : "0..1-0..1 (UNIQUE DeXuatID)"

  CAU_HINH_SU_KIEN {
    int SuKienID PK,FK
    int ThoiGianGiuChoGiay
    int SoVeToiDaMoiDon "1..20 (S2)"
    boolean YeuCauXacMinhOTP "S2"
    jsonb TuyChonMoRong
  }
  KHU_VUC {
    int KhuVucID PK
    int SuatDienID FK
    int SuKienID FK
    numeric GiaGoc "S2"
    numeric GiaVeNiemYet
  }
  GHE {
    int GheID PK
    int KhuVucID FK
    text MaGhe
    text TrangThai "TRONG|DANG_GIU|DA_BAN"
    timestamptz NgayCapNhatTrangThai "S2"
  }
  GIU_CHO {
    int GiuChoID PK
    int SuatDienID FK
    uuid NguoiDungID "S2"
    text TrangThai "ACTIVE|CONVERTED|RELEASED|EXPIRED"
    boolean DaGiaHan "S2"
    numeric MocOtpDaDung "S2"
  }
  CHI_TIET_GIU_CHO {
    int ChiTietGiuChoID PK
    int GiuChoID FK
    int KhuVucID FK
    int GheID FK "NULLable"
    text MaVe
    numeric DonGiaChot "S2"
  }
  QUY_TAC_GIA {
    bigint QuyTacGiaID PK
    int KhuVucID FK,UK
    numeric GiaGoc
    numeric GiaSan
    numeric GiaTran
    numeric BuocNhayGia
    numeric BienDoToiDaMoiChuKy
    boolean TrangThaiKichHoat
    varchar CheDoDuyet "THU_CONG hoặc TU_DONG"
    numeric NguongTuDuyetPhanTram "S2 đợt 4"
    timestamptz NgayCapNhat
  }
  DE_XUAT_GIA {
    bigint DeXuatID PK
    bigint QuyTacGiaID FK
    int KhuVucID FK
    numeric TyLeLapDay
    numeric TocDoBanThucTe
    numeric SoGioConLai
    numeric GiaHienTai
    numeric GiaDeXuat
    text TrangThaiDuyet "PENDING|APPROVED|REJECTED|EXPIRED"
  }
  NHAT_KY_GIA {
    bigint NhatKyGiaID PK
    int KhuVucID FK
    bigint DeXuatID FK,UK
    text LoaiBienDong "KHOI_TAO|DUYET_DE_XUAT_AI|DIEU_CHINH_THU_CONG"
    numeric GiaCu
    numeric GiaMoi
    uuid NguoiThucHienID "NULLable khi tu_duyet_he_thong"
    timestamptz ThoiGianApDung
  }
```

---

## 3. Phân loại đầy đủ 26 Bảng `public` thật

| Nhóm | Số bảng | Danh sách bảng |
|---|:---:|---|
| **1. Nền tảng Sprint 1** | 12 | `TO_CHUC`, `HO_SO_NGUOI_DUNG`, `THANH_VIEN_TO_CHUC`, `DIA_DIEM`, `PHIEN_BAN_SO_DO`, `SU_KIEN` (+`DA_AN`), `CAU_HINH_SU_KIEN` (+`YeuCauXacMinhOTP`), `SUAT_DIEN`, `NGHE_SI`, `SU_KIEN_NGHE_SI`, `KHU_VUC` (+`GiaGoc`), `GHE` (+`NgayCapNhatTrangThai`) |
| **2. Giữ chỗ & Vé Sprint 3/2** | 2 | `GIU_CHO` (+`NguoiDungID`, `DaGiaHan`, `MocOtpDaDung`), `CHI_TIET_GIU_CHO` (+`MaVe`, `DonGiaChot`, `1..20/đơn`) |
| **3. Nghiệp vụ & Audit bất biến Sprint 2** | 5 | `QUY_TAC_GIA`, `DE_XUAT_GIA`, `NHAT_KY_GIA`, `NHAT_KY_DINH_GIA`, `NHAT_KY_CAU_HINH_MUA_VE` |
| **4. Kỹ thuật Demo & Mô phỏng Sprint 2** | 2 | `MO_PHONG_GHE`, `CAU_HINH_DEMO` *(0 FK, bị RLS chặn đọc/ghi từ client, chỉ truy cập qua `SECURITY DEFINER` RPC)* |
| **5. Anti-Bot AI & Quản trị Doanh thu (PR #130–#140)** | 5 | `MO_HINH_AI`, `CAU_HINH_CHONG_BOT`, `DIEM_RUI_RO_GIU_CHO`, `GIA_THAM_CHIEU`, `KE_HOACH_DOANH_THU` |
| **Tổng cộng** | **26** | **0 bảng ảo** (xác nhận không tồn tại bảng `DON_HANG` hay `VE`) |

> **Ghi chú đọc lược đồ (tránh đếm nhầm):**
> - Hai view `tap_funky` và `pg_all_foreign_keys` nằm trong schema `public` là **của extension pgTAP** (dùng cho `supabase/tests/*.sql`), **không phải bảng nghiệp vụ** và không tính vào 26 bảng. Script đối chiếu `docs/sprint2-supabase/fingerprint-cau-truc.sql` cũng đã loại các dòng này trước khi so sánh.
> - Bảng hạ tầng `CAU_HINH_LICH_TINH_GIA` (mục 5) nằm **ngoài** 26 bảng nghiệp vụ: chỉ chứa cấu hình bộ lập lịch (`URL_HAM`, `CRON_SECRET`, chu kỳ), không có quan hệ FK với miền nghiệp vụ.

---

## 4. Từ điển dữ liệu 7 bảng mới & các cột bổ sung Sprint 2

### 4.1 Các bảng mới Sprint 2

1. **`QUY_TAC_GIA`** (`20261112090000`): Quan hệ 1–1 với `KHU_VUC` (`KhuVucID INT NOT NULL UNIQUE`). Lưu `GiaGoc`, `GiaSan`, `GiaTran`, `BuocNhayGia`, `BienDoToiDaMoiChuKy`, `NguongLapDayThap`, `NguongLapDayCao`, `TrongSoLapDay`, `TrongSoTocDoBan`, `TrongSoThoiGian`, `TrangThaiKichHoat`, `CheDoDuyet` (`THU_CONG` mặc định hoặc `TU_DONG`, `20261129100000`), `NguongTuDuyetPhanTram` (bắt buộc và thuộc (0, 100] khi `TU_DONG`, NULL khi `THU_CONG`; CHECK `chk_che_do_duyet`), `NguoiCapNhatID`, `NgayCapNhat`.
2. **`DE_XUAT_GIA`** (`20261112090000`): Lưu thông số đầu vào (`TyLeLapDay`, `TocDoBanThucTe`, `TocDoBanKyVong`, `SoGioConLai`), giá (`GiaHienTai`, `GiaTinhToanTho`, `GiaDeXuat`), cảnh báo (`CoCanhBaoVuotKhung`, `LoaiCanhBao`), phê duyệt (`TrangThaiDuyet`, `NguoiDuyetID`, `LyDoDeXuat`, `GhiChuDuyet`, `ThoiGianDeXuat`, `ThoiGianDuyet`).
3. **`NHAT_KY_GIA`** (`20261112090000`): Nhật ký bất biến giá vé (`KhuVucID ON DELETE RESTRICT`, `DeXuatID BIGINT UNIQUE ON DELETE RESTRICT`, `LoaiBienDong`, `GiaCu`, `GiaMoi`, `TyLeThayDoiPhanTram`, `LyDoThayDoi`, `NguoiThucHienID ON DELETE RESTRICT`, `ThoiGianApDung`). Trigger `chan_sua_xoa_nhat_ky_gia` chặn mọi lệnh `UPDATE`/`DELETE`.
4. **`NHAT_KY_DINH_GIA`** (`20261113090000`): Nhật ký bất biến các sự kiện vận hành định giá (`TAO_QUY_TAC`, `CAP_NHAT_QUY_TAC`, `HET_HIEU_LUC_DO_DOI_KHUNG`, `CHAN_DE_XUAT`), không ràng buộc FK để giữ log ngay cả khi đối tượng thay đổi; bảo vệ bởi trigger `chan_sua_xoa_nhat_ky_dinh_gia`.
5. **`NHAT_KY_CAU_HINH_MUA_VE`** (`20261115100000`): Nhật ký bất biến mọi thay đổi `SoVeToiDaMoiDon` và `YeuCauXacMinhOTP`, chỉ được ghi tự động qua `AFTER UPDATE` trigger `trg_kiem_soat_cau_hinh_mua_ve` trên `CAU_HINH_SU_KIEN` và bảo vệ bởi trigger `chan_sua_xoa_nhat_ky_cau_hinh_mua_ve`.
6. **`MO_PHONG_GHE`** (`20261113100000`): Bảng kỹ thuật đánh dấu ghế được bán mô phỏng bởi RPC `mo_phong_nhu_cau` (`ban_nhanh`, `ban_cham`, `ban_deu`) để phục vụ kiểm thử & trình diễn.
7. **`CAU_HINH_DEMO`** (`20261124100000`): Bảng kỹ thuật lưu hash SHA-256 của `MA_DEMO_BO_QUA_OTP` dành riêng cho tài khoản `@demo.vn` khi chạy demo không gửi email thật.

### 4.2 Các cột bổ sung lên bảng Sprint 1/3

- **`CAU_HINH_SU_KIEN`**: thêm `YeuCauXacMinhOTP BOOLEAN NOT NULL DEFAULT FALSE`, cờ `TuyChonMoRong.moPhong` cho chế độ thử nghiệm (`20261130100000`); gắn `trg_khoa_cau_hinh_mua_ve` + `trg_kiem_soat_cau_hinh_mua_ve`.
- **`KHU_VUC`**: thêm `GiaGoc NUMERIC(12,2)`; gắn trigger `kiem_soat_doi_gia_truc_tiep` chặn sửa trực tiếp `GiaVeNiemYet`.
- **`GHE`**: thêm `NgayCapNhatTrangThai TIMESTAMPTZ` tự động cập nhật bởi trigger `ghi_thoi_diem_doi_trang_thai_ghe` (phục vụ tính tốc độ bán thực tế `u`).
- **`GIU_CHO`**: thêm `NguoiDungID UUID`, `DaGiaHan BOOLEAN NOT NULL DEFAULT FALSE` (chỉ gia hạn +5p đúng 1 lần), `MocOtpDaDung NUMERIC` (chống dùng lại 1 mã OTP cho 2 giao dịch), và trigger `trg_tinh_gia_sau_thanh_toan` (`20261130120000`) gọi `goi_ham_tinh_gia` qua `pg_net` ngay khi `TrangThai = 'CONVERTED'`.
- **`CHI_TIET_GIU_CHO`**: thêm `DonGiaChot NUMERIC(12,2)` (chốt giá tại thời điểm giữ chỗ, bất biến khi BTC duyệt giá mới) và `MaVe` (không tồn tại cột `GiaTien`).


## 5. Cấu hình hạ tầng ngoài ERD nghiệp vụ (30/11/2026)

- `CAU_HINH_LICH_TINH_GIA` (`20261130120000`): khóa `URL_HAM`, `CRON_SECRET` (bắt buộc), `GIAN_CACH_DOI_GIA_PHUT`, `KHOI_DONG_GIAM_PHUT` (tùy chọn) cho bộ lập lịch phía máy chủ. RLS bật, `REVOKE` cho `anon`/`authenticated`; chỉ hàm `SECURITY DEFINER goi_ham_tinh_gia` và `service_role` đọc. Không thuộc 26 bảng nghiệp vụ; giá trị thật không nằm trong mã nguồn.
- Hàm mới: `goi_ham_tinh_gia`, `trg_tinh_gia_sau_thanh_toan` (trigger trên `GIU_CHO`), `tu_duyet_he_thong` (chỉ `service_role`), `lay_hoat_dong_su_kien` và `che_email_nguoi_dung` (nhật ký hoạt động, che tên), `bat_che_do_thu_nghiem`, `dat_lai_su_kien_thu_nghiem`.
- Lịch `pg_cron` `tinh-gia-moi-phut` gọi Edge Function `tinh-gia` mỗi phút.

## 6. Migration dọn dữ liệu và bổ sung ngày 01/12/2026

Không thêm bảng mới; 21 bảng `public` giữ nguyên tại thời điểm 01/12/2026 (con số lịch sử của mốc này, không phải tổng hiện tại — nay là 26 bảng).

| Migration | Nội dung | Ghi chú |
|---|---|---|
| `20261201090000_ton_kho_ve_dung_cong_khai` | RPC `lay_ton_kho_khu_dung(p_suat_dien_id)`: số vé đã đặt của khu đứng (`GIU_CHO` còn hạn `ACTIVE` + `CONVERTED`). Chỉ trả `khu_vuc_id`, `da_dat`; chỉ sự kiện `CONG_KHAI`. | Khu đứng không có dòng `GHE`, nên khán giả cần RPC này để thấy số còn lại đúng. pgTAP 7 ca. |
| `20261201100000_don_du_lieu_cong_khai_va_so_ghe` | Ẩn sự kiện thử (`UAT `, `TEST `); `KHU_VUC.TongSoGhe` của khu ghế ngồi bằng số ghế thật. | Khai báo sức chứa không còn lệch với sơ đồ. |
| `20261201110000_bo_khu_vip_platinum_2_va_doi_ten` | Xóa khu `VIP_PLATINUM_2` của SUPER CONCERT 2026 (khai báo 2000 chỗ nhưng không có ghế, không hiện trên sơ đồ); đổi tên `VIP Platinum 1` thành `VIP Platinum`. | `NHAT_KY_GIA` là nhật ký bất biến (trigger `chan_sua_xoa_nhat_ky_gia` và FK `RESTRICT`). Migration tắt trigger **một lần, trong đúng một giao dịch**, chỉ xóa nhật ký của khu đã kiểm tra chưa từng bán vé (không có `GHE`, không có `CHI_TIET_GIU_CHO`), rồi bật lại. Có thể chạy lại mà không đổi gì. pgTAP 5 ca. |
| `20261201120000_an_su_kien_hanou` | Chuyển sự kiện Hanou sang `DA_AN`. | Không xóa dữ liệu. |
| `20261201130000_chan_trong_so_ba_so_khong` | `luu_quy_tac_gia` từ chối ba trọng số cùng bằng 0 khi quy tắc đang bật (`QUY_TAC_GIA_KHONG_HOP_LE`, 22023). | Khi tắt quy tắc, (0, 0, 0) vẫn hợp lệ. |

---

## 7. Mở rộng PR #130–#140 & Khớp nối (`20261204090000`)

Bổ sung **5 bảng mới** (`MO_HINH_AI`, `CAU_HINH_CHONG_BOT`, `DIEM_RUI_RO_GIU_CHO`, `GIA_THAM_CHIEU`, `KE_HOACH_DOANH_THU`) nâng tổng số bảng `public` từ 21 lên **26 bảng**; tại mốc `20261204090000` lược đồ có 59 migration, còn tổng hiện tại là **62 migration** (xem mục 8):

| Migration | Nội dung chính | Ghi chú khớp nối |
|---|---|---|
| `20261202090000`–`20261202093000` | Anti-Bot AI (`MO_HINH_AI`, `CAU_HINH_CHONG_BOT`, `DIEM_RUI_RO_GIU_CHO`), Module A (`GIA_THAM_CHIEU`, `KE_HOACH_DOANH_THU`), `chi_so_doanh_thu()` | 4 triggers trên `GIU_CHO` & `DE_XUAT_GIA`; chi tiết xem `04_SPRINT2_ANTIBOT_AI.md`. |
| `20261203090000_gioi_han_ve_theo_don` (PR #137) | Đổi giới hạn vé sang kiểm tra theo từng lượt giữ chỗ (`SoVeToiDaMoiDon` `1..20`, `chk_giucho_soluong BETWEEN 1 AND 20`), không cộng dồn các lượt khác. | Khớp `purchaseLimitError.js` & `SeatMapSection.tsx`. **Đã bị thay thế** bởi `20261203120000`. |
| `20261203100000_huy_de_xuat_khi_doi_cau_hinh` (PR #138) | `NHAT_KY_DINH_GIA` thêm `'HET_HIEU_LUC_DO_DOI_CAU_HINH'`; trigger `trg_huy_de_xuat_khi_doi_cau_hinh` tự động chuyển đề xuất `PENDING` sang `EXPIRED` (`HUY_DO_DOI_CAU_HINH`) khi sửa `QUY_TAC_GIA`. | Đồng bộ `stm_s2_de_xuat_gia` và `act_s2_02_dynamic_pricing_guard`. |
| `20261203120000_gioi_han_ve_cong_don_tai_khoan` (PR #145) | Khôi phục giới hạn **cộng dồn theo tài khoản + sự kiện**: `tao_giu_cho_theo_suat` đếm vé `ACTIVE` còn hạn + `CONVERTED` của `auth.uid()` trong sự kiện, chặn khi vượt `SoVeToiDaMoiDon` (`VUOT_GIOI_HAN_VE`, 22023, kèm `gioiHan/dangGiu/conLai`). | `chk_giucho_soluong` vẫn `1..20` cho một dòng chi tiết — đây là trần của màn cấu hình, không phải hạn mức của khách. |
| `20261204090000_sprint2_khop_noi_chong_bot_doanh_thu` | Thêm `TU_GIU_GIA_BOT_DOANH_THU` vào `NHAT_KY_DINH_GIA`, RPC `ghi_nhat_ky_tu_giu_gia` (chống spam 15 phút), nhánh `TU_GIU_GIA` trong `lay_hoat_dong_su_kien`, và biến `app.demo_otp_verified` trong `xac_nhan_thanh_toan` / `trg_chong_bot_otp_theo_rui_ro` cho `@demo.vn`. | 8 pgTAP checks trong `supabase/tests/sprint2_khop_noi_chong_bot_doanh_thu.sql`. |
| `20261204100000_huyen_du_lieu_gia_tham_chieu` & `20261204110000_huyen_bo_sung_gia_tham_chieu` | Nạp dữ liệu `GIA_THAM_CHIEU` dùng chung (`ToChucID = NULL`): 10 concert tại Hà Nội/TP.HCM, mỗi dòng có link nguồn, `ViTriHangVe` theo thứ hạng giá, `TyLeLapDay` chỉ điền khi nguồn xác nhận hết vé. | Dữ liệu mồi cho Module A; chạy lại an toàn. |

---

## 8. Migration ngày 05/12 và 08/12/2026

Không thêm bảng hay cột; tổng số bảng `public` vẫn là 26, tổng số migration là **62**.

| Migration | Nội dung | Ghi chú |
|---|---|---|
| `20261205090000_tach_btc_va_user_chan_btc_mua_ve` | Đăng ký ở cổng Ban tổ chức tạo hồ sơ `ORGANIZER` ngay, không cần duyệt; không bao giờ tạo `ADMIN` từ metadata. Trigger trên `GIU_CHO` chặn tài khoản `ORGANIZER` giữ chỗ và mua vé. | Quyết định đơn giản hóa có chủ ý. |
| `20261208090000_sprint2_nhip_ban_ve` | RPC `lay_nhip_ban(p_su_kien_id)`: nhịp mua vé BTC chọn và phân bố vé thật theo 10 phần của khoảng mở bán, đo từ các suất đã đóng bán của cùng tổ chức (bỏ sự kiện thử nghiệm). RPC `luu_nhip_ban(p_su_kien_id, p_nhip)`: lưu vào `CAU_HINH_SU_KIEN.TuyChonMoRong.nhipBan`. | `anon` không gọi được. 14 ca trong `supabase/tests/sprint2_nhip_ban_ve.sql`. |
| `20261208150000_chan_duyet_gia_khu_het_ve` | Thêm `_khu_het_ve(p_khu_vuc_id)` và trigger `trg_chan_duyet_gia_khu_het_ve` chặn duyệt đề xuất giá khi khu đã hết vé (đã bán + đang giữ còn hạn ≥ `TongSoGhe`), áp cho duyệt tay, duyệt hàng loạt và tự duyệt. | Lỗi `KHU_HET_VE` (`PT409`), cả giao dịch duyệt bị huỷ; đề xuất cũ vẫn `PENDING` và tự hết hạn sau 120 phút. 8 ca trong `supabase/tests/chan_duyet_gia_khu_het_ve.sql`. |
