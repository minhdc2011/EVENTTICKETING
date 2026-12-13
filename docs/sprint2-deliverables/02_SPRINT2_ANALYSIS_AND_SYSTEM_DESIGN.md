# 02 — Phân tích và Thiết kế Hệ thống Sprint 2 (B-C-E)

> Tài liệu này cung cấp đầy đủ bộ sơ đồ phân tích & thiết kế cho Sprint 2 dưới cả 2 định dạng: **ảnh độ phân giải cao (PNG 2x + SVG)** đồng nhất chuẩn thị giác Sprint 1 và **mã nguồn Mermaid** có thể kiểm soát phiên bản trực tiếp trong Git.

---

## 1. Sơ đồ Use Case Sprint 2

![Sơ đồ Use Case Sprint 2](./images/uc_sprint2_overview.png)

*(Vector: [uc_sprint2_overview.svg](./images/uc_sprint2_overview.svg))*

```mermaid
flowchart LR
  KG([Khán giả])
  BTC([Ban tổ chức])
  HT([Hệ thống])
  subgraph S2K["Cụm Khán giả — Giữ chỗ, OTP thanh toán, Ví vé & Chỉ báo giá"]
    T201([UC-T2-01 Giữ chỗ & Xác minh OTP thanh toán])
    T202([UC-T2-02 Kiểm soát giới hạn vé mỗi đơn 1..20])
    T204([UC-T2-04 Chấm điểm Bot, ép OTP & tạm dừng])
    EXT([Gia hạn giữ chỗ +5p 1 lần / Mã Demo])
    T203([UC-T2-03 Xem Ví Vé của tôi])
    T404([UC-T4-04 Xem giá Realtime & % Biến động])
    T409([UC-T4-09 Xem chỉ báo giá & gợi ý thời điểm mua])
  end
  subgraph S2B["Cụm Ban tổ chức & Hệ thống — Dynamic Pricing, Tự duyệt & Vận hành"]
    T401([UC-T4-01 Cấu hình Quy tắc giá])
    T402([UC-T4-02 Tính đề xuất giá 5 bước])
    T403([UC-T4-03 Phê duyệt / Từ chối & Audit Trail])
    T405([UC-T4-05 Kiểm soát PriceGuard & Khóa sửa giá])
    T406([UC-T4-06 Xem lịch sử giá & giải thích đề xuất])
    T407([UC-T4-07 Tổng quan bán vé, nhận xét giá])
    T408([UC-T4-08 Chọn chế độ duyệt, gồm tự duyệt])
    T410([UC-T4-10 Chế độ thử nghiệm, chạy nhanh TG, đặt lại])
    T411([UC-T4-11 Bộ lập lịch máy chủ tính giá & tự duyệt])
    B06([UC-BTC-06 Cấu hình hạn mức vé & OTP])
    B07([UC-BTC-07 Xóa mềm sự kiện DA_AN])
  end
  KG --- T201
  KG --- T202
  KG --- T203
  KG --- T404
  KG --- T409
  T201 -. include .-> T202
  EXT -. extend .-> T201
  T409 -. extend .-> T404
  BTC --- T401
  BTC --- T402
  BTC --- T403
  BTC --- T406
  BTC --- T407
  BTC --- T408
  BTC --- T410
  BTC --- B06
  BTC --- B07
  HT --- T411
  T411 -. include .-> T402
  T411 -. include .-> T403
  T411 -. include .-> T405
  T402 -. include .-> T405
  T408 -. include .-> T401
  T406 -. extend .-> T403
  T403 -. Realtime KHU_VUC .-> T404
```

---

## 2. Activity Diagrams (Sơ đồ Hoạt động theo Swimlane)

### 2.1 ACT-S2-01: Giữ chỗ, Hạn mức vé cộng dồn, Gia hạn 1 lần & OTP Xác nhận thanh toán

![Activity Diagram 01 — Giữ chỗ & OTP thanh toán](./images/act_s2_01_hold_otp_checkout.png)

*(Vector: [act_s2_01_hold_otp_checkout.svg](./images/act_s2_01_hold_otp_checkout.svg))*

```mermaid
flowchart TD
  S([Bắt đầu]) --> A[Khán giả chọn ghế trên sơ đồ - không cần đăng nhập]
  A --> B[Kiểm tra phiên đăng nhập -> BuyerAuthModal nếu chưa login]
  B --> C[Gọi RPC tao_giu_cho_theo_suat: KHÔNG check OTP, Advisory Lock theo tài khoản+sự kiện, đếm vé ACTIVE còn hạn + CONVERTED của tài khoản trong sự kiện]
  C --> D{Còn đủ số vé trong hạn mức cộng dồn SoVeToiDaMoiDon?}
  D -- Không --> E[Toast lỗi tranh chấp / vượt hạn mức -> Chọn lại]
  E --> A
  D -- Có --> F[Tạo GIU_CHO ACTIVE 5p + Chốt DonGiaChot + GHE = DANG_GIU]
  F --> G[Mở HoldConfirmationDialog phase=held + gắn holdSessionGuard]
  G --> H{Hành động khán giả?}
  H -- Hủy / Đăng xuất / Hết 5p --> I[huy_giu_cho hoặc pg_cron expire_seat_holds -> Trả ghế TRONG]
  H -- Bấm Xác nhận thanh toán --> J[Gọi RPC xac_nhan_thanh_toan]
  J --> K{YeuCauXacMinhOTP = TRUE & chưa có OTP tươi sau NgayTao?}
  K -- Có - Mã 42501 --> L[Gọi gia_han_giu_cho +5p 1 lần duy nhất DaGiaHan=TRUE & Mở CheckoutOtpDialog]
  L --> M[Nhập OTP 6 số Email hoặc Mã Demo @demo.vn]
  M --> N[verifyOtp hoặc truyền p_ma_demo -> Gọi lại xac_nhan_thanh_toan]
  N --> O[Xác thực moc_otp_moi_nhat / SHA-256 CAU_HINH_DEMO]
  K -- Không cần OTP --> O
  O --> P[Ghi MocOtpDaDung + GIU_CHO=CONVERTED + GHE=DA_BAN]
  P --> Q[Hiển thị phase=paid & Xem vé tại /my-tickets]
  Q --> Z([Kết thúc])
```

### 2.2 ACT-S2-02: Bộ lập lịch `tinh-gia`, Pricing Engine, PriceGuard, Tự duyệt & Human-in-the-Loop

![Activity Diagram 02 — Dynamic Pricing & PriceGuard](./images/act_s2_02_dynamic_pricing_guard.png)

*(Vector: [act_s2_02_dynamic_pricing_guard.svg](./images/act_s2_02_dynamic_pricing_guard.svg))*

```mermaid
flowchart TD
  S([Bắt đầu]) --> A[BTC cấu hình QUY_TAC_GIA: Mẫu nhanh, Sàn-Trần, 3 trọng số != 0 & CheDoDuyet]
  A --> B[RPC luu_quy_tac_gia & dat_che_do_duyet_gia -> UPSERT QUY_TAC_GIA + NHAT_KY_DINH_GIA]
  B --> C[pg_cron 1p hoặc trg_tinh_gia_sau_thanh_toan -> pg_net POST Edge Function tinh-gia]
  C --> D[RPC lay_so_lieu_dinh_gia đếm ghế ngồi + vé đứng CONVERTED & het_han_de_xuat_gia]
  D --> E[RPC lay_nhip_ban lấy nhịp bán BTC chọn + PricingEngine: 3 tín hiệu -> chỉ số nhu cầu D -> giá mục tiêu trong khung, bám một phần quãng tới mục tiêu (HE_SO_BAM), apChuKy cooldown/warmup -> P_propose]
  E --> F[RPC luu_de_xuat_gia: PriceGuard kiểm tra NgayCapNhat & khung giá]
  F --> G{PriceGuard hợp lệ?}
  G -- Không --> H[Chặn lưu & ghi NHAT_KY_DINH_GIA CHAN_DE_XUAT]
  G -- Có --> I[Tạo DE_XUAT_GIA PENDING - TTL 120 phút]
  I --> P{_khu_het_ve KhuVucID?}
  P -- Có - khu đã hết vé --> Q[Chặn duyệt: huỷ giao dịch duyệt, giữ nguyên giá; đề xuất vẫn PENDING và tự hết hạn sau 120 phút]
  P -- Không --> J{Khu TU_DONG & mức đổi <= Ngưỡng X%?}
  J -- Đạt tự duyệt --> K[RPC tu_duyet_he_thong service_role -> DE_XUAT_GIA = APPROVED]
  J -- Chờ BTC --> L{BTC quyết định?}
  L -- Từ chối / Hết hạn --> M[RPC tu_choi_de_xuat_gia -> REJECTED hoặc EXPIRED, giữ giá cũ]
  L -- BTC Duyệt / Duyệt điều chỉnh --> N[RPC duyet_de_xuat_gia: SELECT FOR UPDATE, check PT409 -> APPROVED]
  K --> O[Cập nhật KHU_VUC.GiaVeNiemYet + NHAT_KY_GIA bất biến + Realtime TicketTiersSection & Map]
  N --> O
  M --> Z([Kết thúc])
  Q --> Z
  O --> Z
```

---

### 2.3 ACT-S2-03 & DFD Mức 1: Anti-Bot AI, Module A (Thị trường) & Module B (RevenueGuard)

![ACT-S2-03: Anti-Bot AI Chấm điểm, Ép OTP & RevenueGuard](./images/act_s2_03_antibot_hold_checkout.png)

*(Vector: [act_s2_03_antibot_hold_checkout.svg](./images/act_s2_03_antibot_hold_checkout.svg))*

![DFD Mức 1: Anti-Bot AI, Module A & Module B](./images/dfd_s2_level1_antibot_extension.png)

*(Vector: [dfd_s2_level1_antibot_extension.svg](./images/dfd_s2_level1_antibot_extension.svg))*

---

## 3. Sơ đồ Lớp Kiến trúc B-C-E (Class Diagrams)

### 3.1 Sơ đồ Lớp B-C-E Trọng tâm Sprint 2 (40 lớp)

![Sơ đồ Lớp B-C-E trọng tâm Sprint 2](./images/cd_sprint2_bce_focus.png)

*(Vector: [cd_sprint2_bce_focus.svg](./images/cd_sprint2_bce_focus.svg))*

> **Cách đọc các lớp gộp (không phải thiếu lớp):** sơ đồ gộp theo cặp để vừa khung hình — `PricingService + Engine` = `PricingService` + `pricingEngine` (`src/domain/pricingEngine.js`); `Ticket & SeatRealtimeSvc` = `TicketDataService` + `SeatRealtimeService`. Mỗi khối gộp vẫn là hai lớp riêng trong mã nguồn.

### 3.2 Sơ đồ Lớp B-C-E Toàn hệ thống Sprint 1 + Sprint 2 (55 lớp — 26 bảng Entity thật + 1 Infra)

![Sơ đồ Lớp B-C-E toàn hệ thống](./images/class_diagram_bce_overview.png)

*(Vector: [class_diagram_bce_overview.svg](./images/class_diagram_bce_overview.svg))*

> **Cách đọc các lớp gộp (không phải thiếu lớp):** `Schedule & ArtistSvc` = `ScheduleService` + `ArtistService`; ngoài ra các cặp `Ticket & SeatRealtimeSvc` (`TicketDataService` + `SeatRealtimeService`) và `PricingService + Engine` (`PricingService` + `pricingEngine`) giữ nguyên cách gộp như sơ đồ trọng tâm Sprint 2. Lớp `CAU_HINH_LICH_TINH_GIA` chỉ là thực thể hạ tầng, không phải bảng nghiệp vụ.

---

## 4. Sequence Diagrams Sprint 2 (6 sơ đồ chuẩn `:ObjectName` & B-C-E)

### 4.1 SD-S2-01: Giữ chỗ (1..20 vé/đơn), Anti-Bot Rate Limit & OTP Xác nhận thanh toán

![SD-S2-01: Giữ chỗ & OTP thanh toán](./images/sd_s2_01_hold_otp_checkout.png)

*(Vector: [sd_s2_01_hold_otp_checkout.svg](./images/sd_s2_01_hold_otp_checkout.svg))*

```mermaid
sequenceDiagram
  autonumber
  actor U as Người mua
  participant UI as <<Boundary>> :OfficialSeatingMap
  participant OTPUI as <<Boundary>> :CheckoutOtpDialog
  participant BS as <<Control>> :BookingService
  participant OTPS as <<Control>> :OtpService
  participant AUTH as <<Control>> :SupabaseAuth
  participant DB as <<Entity>> :PostgreSQL

  U->>UI: Chọn ghế (xem tự do) -> Đăng nhập & Giữ chỗ
  UI->>BS: createSeatHold(suatDienId, seats)
  BS->>DB: RPC tao_giu_cho_theo_suat() [Không check OTP]
  DB->>DB: pg_advisory_xact_lock + Đếm ACTIVE+CONVERTED <= SoVeToiDaMoiDon
  DB->>DB: Chốt CHI_TIET_GIU_CHO.DonGiaChot = GiaVeNiemYet
  DB-->>UI: holdId (ACTIVE, 5 phút) -> Mở HoldConfirmationDialog
  U->>UI: Bấm Xác nhận thanh toán
  UI->>BS: confirmSeatHoldPayment(holdId)
  BS->>DB: RPC xac_nhan_thanh_toan(holdId, phienId, NULL)
  alt YeuCauXacMinhOTP = TRUE & chưa có OTP tươi sau GIU_CHO.NgayTao
    DB-->>UI: Lỗi 42501 (Yêu cầu OTP xác nhận thanh toán)
    UI->>BS: extendSeatHold -> RPC gia_han_giu_cho() (+5p, 1 lần)
    BS->>DB: UPDATE GIU_CHO SET DaGiaHan=TRUE, ThoiGianHetHan + 5m
    UI->>OTPUI: Mở CheckoutOtpDialog
    alt Nhập OTP 6 số gửi qua Email
      OTPUI->>OTPS: requestOtp(email) -> signInWithOtp()
      OTPS->>AUTH: Gửi mã OTP 6 chữ số (TTL 120s, chờ 60s)
      U->>OTPUI: Nhập mã OTP 6 số
      OTPUI->>AUTH: verifyOtp(email, token)
      OTPUI->>DB: xac_nhan_thanh_toan() -> Check moc_otp_moi_nhat()
    else Tài khoản @demo.vn nhập Mã demo
      U->>OTPUI: Nhập mã demo (p_ma_demo)
      OTPUI->>DB: xac_nhan_thanh_toan(p_ma_demo) -> Check SHA-256 CAU_HINH_DEMO
    end
  end
  DB->>DB: Ghi MocOtpDaDung + GIU_CHO=CONVERTED + GHE=DA_BAN
  DB-->>UI: Thanh toán thành công (phase=paid) & Lưu Vé của tôi
```

### 4.2 SD-S2-02: Dynamic Pricing — Cấu hình Quy tắc, Tổng quan & Tạo Đề xuất (PriceGuard)

![SD-S2-02: Dynamic Pricing đề xuất giá](./images/sd_s2_02_dynamic_pricing_propose.png)

*(Vector: [sd_s2_02_dynamic_pricing_propose.svg](./images/sd_s2_02_dynamic_pricing_propose.svg))*

```mermaid
sequenceDiagram
  autonumber
  actor O as Ban tổ chức
  participant UI as <<Boundary>> :OrganizerPricingConfig / Overview
  participant PS as <<Control>> :PricingService
  participant ENG as <<Control>> :PricingEngine
  participant DB as <<Entity>> :PostgreSQL

  O->>UI: Chọn Preset/Cấu hình Giá gốc, Sàn, Trần, Bước nhảy, Biên độ mỗi chu kỳ, 3 trọng số & CheDoDuyet
  UI->>PS: savePriceRule(khuVucId, rule) + setApprovalMode(dat_che_do)
  PS->>DB: RPC luu_quy_tac_gia() [Chặn wr=wv=wt=0 nếu bật] -> UPSERT QUY_TAC_GIA
  DB->>DB: INSERT NHAT_KY_DINH_GIA (CAP_NHAT_QUY_TAC) & EXPIRED đề xuất cũ
  DB-->>UI: Trả về quy tắc đã lưu & trạng thái tổng quan bán vé
  O->>UI: Xem Tổng quan bán vé (OrganizerPriceOverview -> buildPriceOverviewSummary)
  O->>UI: Bấm Tính đề xuất giá khu vực
  UI->>PS: loadPricingMetrics(khuVucId)
  PS->>DB: RPC lay_so_lieu_dinh_gia() [Vé ngồi GHE + Vé đứng CHI_TIET_GIU_CHO]
  PS->>DB: RPC lay_nhip_ban(suKienId) -> nhịp BTC chọn + phân bố vé thật theo 10 phần
  DB-->>PS: Trả về r, u, u*, Trem + đường cong mua vé kỳ vọng
  PS->>ENG: computePriceProposal(rule, metrics, salesCurve)
  ENG->>ENG: r, u* -> 3 tín hiệu -> chỉ số nhu cầu D trong [-1, 1]
  ENG->>ENG: giaTheoNhuCau(D) -> giá mục tiêu trong [GiaSan, GiaTran]
  ENG->>ENG: buocVeMucTieu(HE_SO_BAM) -> biên độ tối đa mỗi chu kỳ -> làm tròn theo BuocNhayGia -> kẹp khung
  ENG-->>PS: P_propose, CoCanhBaoVuotKhung, LyDoDeXuat
  PS->>DB: RPC luu_de_xuat_gia() [PriceGuard]
  alt PriceGuard chặn (Quy tắc vừa đổi / Ngoài [GiaSan, GiaTran])
    DB->>DB: INSERT NHAT_KY_DINH_GIA (CHAN_DE_XUAT)
    DB-->>UI: Từ chối lưu & Yêu cầu tính lại
  else Hợp lệ
    DB->>DB: INSERT DE_XUAT_GIA (PENDING)
    DB-->>UI: Hiển thị thẻ Đề xuất kèm giải trình r, u, Trem
  end
```

**Công thức đang chạy trong `pricingEngine.js`:**

1. **Ba tín hiệu → chỉ số nhu cầu `D ∈ [−1, 1]`.** `deltaFill(r)` so tỉ lệ lấp đầy với ngưỡng thấp/cao đã hiệu chỉnh theo tiến độ bán; `deltaVelocity(u*)` lấy `log2` của tỉ lệ tốc độ đã làm mượt (`tocDoLamMuot`, đo trong cửa sổ `CUA_SO_TOC_DO_GIO` = 6 giờ và cộng mẫu nền `HE_SO_MAU_N0` để mẫu nhỏ không gây nhiễu); `deltaTime(r)` đo độ gần giờ diễn với trọng số thời gian nhân thêm hệ số `κ`. Gộp bằng **trung bình có trọng số chuẩn hoá** — không phải tổng phần trăm cộng dồn:
   `D = clamp( k · (wF·Δf + wV·Δv + wT·κ·Δt), −1, +1 )`, với `k = HE_SO_KHUECH_DAI / (wF + wV + wT·κ)`.
2. **Ánh xạ giá mục tiêu:** `giaTheoNhuCau(D)` — `D ≥ 0` thì `P0 + (GiaTran − P0)·D`, `D < 0` thì `P0 + (P0 − GiaSan)·D`. Vậy `D = −1` là sàn, `D = 0` là giá gốc, `D = +1` là trần.
3. **Một chu kỳ chỉ đi một phần quãng đường:** `buocVeMucTieu` bám `HE_SO_BAM` (0,5) khoảng cách tới giá mục tiêu (nếu khoảng cách đã ≥ một bước giá thì đi ít nhất một bước), rồi chặn biên độ `BienDoToiDaMoiChuKy` (mặc định 20%/chu kỳ), làm tròn theo `BuocNhayGia` (mặc định 10.000đ) và kẹp `[GiaSan, GiaTran]`.
4. **Đường cong mua vé kỳ vọng:** tốc độ kỳ vọng `u*` lấy từ `RPC lay_nhip_ban` (`CAU_HINH_SU_KIEN.TuyChonMoRong.nhipBan`) trộn với phân bố vé thật của tổ chức (`taoDuongCong`), không còn giả định vé bán đều theo thời gian.
5. **PriceGuard vẫn là cửa chặn cuối:** `luu_de_xuat_gia` kiểm tra quy tắc chưa đổi trong lúc tính và giá nằm trong khung; nhánh chặn ghi `NHAT_KY_DINH_GIA` (`CHAN_DE_XUAT`) và không tạo đề xuất.

### 4.3 SD-S2-03: Dynamic Pricing — Phê duyệt (`PT409`), Lịch sử giá & Realtime

![SD-S2-03: Dynamic Pricing phê duyệt & Realtime](./images/sd_s2_03_dynamic_pricing_approve_realtime.png)

*(Vector: [sd_s2_03_dynamic_pricing_approve_realtime.svg](./images/sd_s2_03_dynamic_pricing_approve_realtime.svg))*

```mermaid
sequenceDiagram
  autonumber
  actor O as Ban tổ chức
  participant UI as <<Boundary>> :OrganizerPriceProposals / History
  participant PS as <<Control>> :PricingService
  participant DB as <<Entity>> :PostgreSQL
  participant WS as <<Control>> :SupabaseRealtime
  participant PRS as <<Control>> :PriceRealtimeService
  participant BUI as <<Boundary>> :TicketTiersSection / Map

  O->>UI: Xem danh sách DE_XUAT_GIA (PENDING) & ProposalExplain (priceInsight.js)
  alt BTC Phê duyệt / Duyệt điều chỉnh / Duyệt tất cả (APPROVED)
    O->>UI: Bấm Duyệt (deXuatId, giaDieuChinh?, ghiChuDuyet)
    UI->>PS: approvePriceProposal(deXuatId, giaDieuChinh?, ghiChu)
    PS->>DB: RPC duyet_de_xuat_gia() [SELECT FOR UPDATE]
    alt Khu đã hết vé (_khu_het_ve = TRUE)
      DB-->>UI: ROLLBACK giao dịch duyệt + lỗi KHU_HET_VE (PT409); đề xuất vẫn PENDING
    else GiaVeNiemYet != GiaHienTai (Xung đột đồng thời)
      DB-->>UI: ROLLBACK + Mã lỗi PT409
    else Khớp giá hiện tại
      DB->>DB: UPDATE DE_XUAT_GIA = APPROVED + NguoiDuyetID
      DB->>DB: UPDATE KHU_VUC.GiaVeNiemYet = GiaCuoiCung
      DB->>DB: INSERT NHAT_KY_GIA (Immutable trigger)
      DB-->>WS: Phát UPDATE KHU_VUC
      WS-->>PRS: Payload giá mới
      PRS-->>BUI: Cập nhật giá, Badge % (lay_bien_dong_gia_cong_khai) & buyTimingHint
      DB-->>UI: Cập nhật OrganizerPriceHistory & PriceTimelineChart (layNhatKyGia)
    end
  else BTC Từ chối (REJECTED)
    O->>UI: Bấm Từ chối & Nhập lý do
    UI->>PS: rejectPriceProposal(deXuatId, ghiChu)
    PS->>DB: RPC tu_choi_de_xuat_gia() -> REJECTED (Giữ giá cũ)
    DB-->>UI: Cập nhật trạng thái Đã từ chối
  end
```

### 4.4 SD-S2-04: Cấu hình Mua vé (Audit), Ví Vé của tôi & Xóa mềm Sự kiện

![SD-S2-04: Cấu hình Mua vé, Ví vé & Xóa mềm](./images/sd_s2_04_purchase_config_wallet_soft_delete.png)

*(Vector: [sd_s2_04_purchase_config_wallet_soft_delete.svg](./images/sd_s2_04_purchase_config_wallet_soft_delete.svg))*

```mermaid
sequenceDiagram
  autonumber
  actor O as Ban tổ chức
  actor U as Khán giả
  participant OUI as <<Boundary>> :OrganizerPortal
  participant WUI as <<Boundary>> :MyTickets
  participant PCS as <<Control>> :PurchaseConfigService
  participant TWS as <<Control>> :TicketWalletService
  participant OS as <<Control>> :OrganizerService
  participant DB as <<Entity>> :PostgreSQL

  opt 1. BTC cập nhật Cấu hình mua vé & Ghi Audit bất biến
    O->>OUI: Đổi SoVeToiDaMoiDon (1..20) & YeuCauXacMinhOTP
    OUI->>PCS: savePurchaseConfig(suKienId, payload)
    PCS->>DB: RPC luu_cau_hinh_mua_ve() -> UPDATE CAU_HINH_SU_KIEN
    DB->>DB: Trigger trg_kiem_soat -> INSERT NHAT_KY_CAU_HINH_MUA_VE
    DB-->>OUI: Lưu thành công & Hiện lịch sử thay đổi
  end
  opt 2. Khán giả xem Ví Vé của tôi (/my-tickets)
    U->>WUI: Truy cập /my-tickets
    WUI->>TWS: loadMyTickets()
    TWS->>DB: RPC ve_cua_toi() [JOIN GIU_CHO=CONVERTED, CHI_TIET, GHE]
    DB-->>WUI: Danh sách vé (MaVe, DonGiaChot, SuatDien, KhuVuc)
  end
  opt 3. BTC xóa mềm sự kiện (DA_AN)
    O->>OUI: Bấm Xóa sự kiện (Bản nháp hoặc Đã kết thúc)
    OUI->>OS: deleteEvent(suKienId)
    OS->>DB: RPC xoa_su_kien() [Check quyền & 0 GIU_CHO ACTIVE]
    DB->>DB: UPDATE SU_KIEN SET TrangThaiCongBo = 'DA_AN'
    DB-->>OUI: Ẩn sự kiện khỏi Marketplace & Cổng BTC
  end
```

### 4.5 SD-S2-05: Bộ lập lịch Máy chủ, Tự duyệt, Tín hiệu Khán giả & Thử nghiệm (`UC-T4-08..UC-T4-11`)

![SD-S2-05: Bộ lập lịch, Tự duyệt & Thử nghiệm](./images/sd_s2_05_scheduler_auto_approve_experiment.png)

*(Vector: [sd_s2_05_scheduler_auto_approve_experiment.svg](./images/sd_s2_05_scheduler_auto_approve_experiment.svg))*

Việc tính đề xuất **không còn phụ thuộc trang BTC**: `pg_cron` gọi mỗi phút và trigger `trg_tinh_gia_sau_thanh_toan` gọi ngay sau mỗi lần thanh toán. Tự duyệt **không bỏ qua** PriceGuard: `tu_duyet_he_thong` chỉ áp giá khi khu ở `TU_DONG` và mức đổi `<= NguongTuDuyetPhanTram`, còn lại đề xuất chờ BTC. Từ `20261208150000`, **mọi đường duyệt** (tay, hàng loạt, tự duyệt) đều gọi `_khu_het_ve(KhuVucID)` trước khi ghi giá: khu đã hết vé thì cả giao dịch duyệt bị huỷ và trả lỗi `KHU_HET_VE` (`PT409`), đề xuất vẫn `PENDING` và tự hết hạn sau 120 phút.

```mermaid
sequenceDiagram
  autonumber
  actor O as Ban tổ chức
  actor SYS as pg_cron / Trigger
  participant UI as <<Boundary>> :OrganizerPricing / TimeLapse
  participant EF as <<Control>> :tinh-gia (EdgeFn)
  participant DB as <<Entity>> :PostgreSQL
  participant BUI as <<Boundary>> :TicketTiersSection

  opt UC-T4-08: BTC chọn chế độ duyệt & ngưỡng tự duyệt
    O->>UI: Chọn THU_CONG (tôi duyệt) hoặc TU_DONG (tự duyệt, ngưỡng ±X%)
    UI->>DB: RPC dat_che_do_duyet_gia(khuVucId, cheDo, nguong) -> QUY_TAC_GIA
  end
  loop UC-T4-11: pg_cron (1p) & trg_tinh_gia_sau_thanh_toan -> pg_net
    SYS->>DB: goi_ham_tinh_gia() đọc CAU_HINH_LICH_TINH_GIA -> net.http_post
    SYS->>EF: POST /functions/v1/tinh-gia (chuKyTinhGia.js + pricingEngine.js)
    EF->>DB: Đọc QUY_TAC_GIA & lay_so_lieu_dinh_gia() -> apChuKy (cooldown/warmup)
    EF->>DB: RPC luu_de_xuat_gia() -> INSERT DE_XUAT_GIA (PENDING)
    EF->>DB: _khu_het_ve(KhuVucID) trước khi duyệt/tự duyệt
    alt _khu_het_ve = TRUE (đã bán + đang giữ còn hạn >= TongSoGhe)
      DB-->>EF: ROLLBACK giao dịch duyệt + lỗi KHU_HET_VE (PT409)
      Note over DB: Đề xuất vẫn PENDING, tự hết hạn sau 120 phút
    else _khu_het_ve = FALSE
      alt CheDoDuyet = TU_DONG và mức đổi trong ngưỡng X%
        EF->>DB: RPC tu_duyet_he_thong(service_role) -> APPROVED + KHU_VUC + NHAT_KY_GIA
        DB-->>BUI: UC-T4-09: Realtime + lay_bien_dong_gia_cong_khai -> Badge & buyTimingHint
      else Chế độ THU_CONG hoặc vượt ngưỡng ±X%
        DB-->>UI: Giữ PENDING chờ BTC duyệt tại OrganizerPriceProposals
      end
    end
  end
  opt UC-T4-10: Chế độ Thử nghiệm, Time-Lapse (client-only) & Đặt lại
    O->>UI: Bật Thử nghiệm -> bat_che_do_thu_nghiem() & Polling lay_hoat_dong_su_kien (5s)
    UI->>DB: UPDATE CAU_HINH_SU_KIEN.TuyChonMoRong.moPhong = true
    O->>UI: Chạy nhanh Time-Lapse trên OrganizerTimeLapse (Preview local, không ghi DB)
    O->>UI: Bấm Đặt lại dữ liệu thử nghiệm -> dat_lai_su_kien_thu_nghiem()
    UI->>DB: Reset GHE, GIU_CHO, KHU_VUC = GiaGoc & INSERT NHAT_KY_GIA ('KHOI_TAO')
  end
```

---

### 4.6 SD-S2-06: Anti-Bot AI Chấm điểm Rủi ro, Ép OTP & RevenueGuard HOLD (`UC-T2-04`, `UC-BTC-08`)

![SD-S2-06: Anti-Bot AI & RevenueGuard](./images/sd_s2_06_antibot_scoring_otp_hold.png)

*(Vector: [sd_s2_06_antibot_scoring_otp_hold.svg](./images/sd_s2_06_antibot_scoring_otp_hold.svg))*

---

## 5. Sơ đồ Trạng thái (State Machine Diagram) — Vòng đời `DE_XUAT_GIA`

![STM-S2: Vòng đời DE_XUAT_GIA](./images/stm_s2_de_xuat_gia.png)

*(Vector: [stm_s2_de_xuat_gia.svg](./images/stm_s2_de_xuat_gia.svg))*

```mermaid
stateDiagram-v2
  [*] --> PENDING: luu_de_xuat_gia() [PriceGuard hợp lệ]
  PENDING --> APPROVED: BTC duyệt hoặc hệ thống tự duyệt (tu_duyet_he_thong)
  PENDING --> REJECTED: BTC từ chối (tu_choi_de_xuat_gia)
  PENDING --> EXPIRED: Quá hạn 120p / Đổi khung giá / Đổi cấu hình (HUY_DO_DOI_CAU_HINH) / Đặt lại thử nghiệm
  APPROVED --> [*]
  REJECTED --> [*]
  EXPIRED --> [*]
```
