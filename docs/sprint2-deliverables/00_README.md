# EVENTTICKETING — BỘ TÀI LIỆU KỸ THUẬT & SƠ ĐỒ SPRINT 2

> **Đơn vị đào tạo:** Trường Đại học Ngoại thương — Khoa Công nghệ và Khoa học Dữ liệu  
> **Đối chiếu mã nguồn:** Nhánh `main` (PR #110–#162 + Khớp nối `20261204`, cập nhật 09/12/2026) — **62 Supabase migrations**, **26 bảng `public` thật** (+ bảng cấu hình hạ tầng `CAU_HINH_LICH_TINH_GIA`). Nhật ký đối soát với các thay đổi của nhóm: [06_TEAM_FLOW_RECONCILIATION.md](./06_TEAM_FLOW_RECONCILIATION.md).

---

## 1. Danh mục tài liệu Sprint 2

| Tệp | Nội dung chính | Sơ đồ đi kèm |
|---|---|---|
| [01_SPRINT2_REQUIREMENTS_AND_TRACEABILITY.md](./01_SPRINT2_REQUIREMENTS_AND_TRACEABILITY.md) | Danh mục **18 Use Case Sprint 2** (`UC-T2-01..04`, `UC-T4-01..11`, `UC-BTC-06..08`) cho **3 tác nhân** (`Khán giả`, `Ban tổ chức`, `Hệ thống`) và Ma trận truy vết 4 chiều | `uc_sprint2_overview` |
| [02_SPRINT2_ANALYSIS_AND_SYSTEM_DESIGN.md](./02_SPRINT2_ANALYSIS_AND_SYSTEM_DESIGN.md) | Phân tích & thiết kế hướng đối tượng B-C-E: Use Case (18 UC), 3 Activity Diagrams, 1 DFD mức 1, 2 Class Diagrams (toàn hệ thống + trọng tâm Sprint 2), 6 Sequence Diagrams (`SD-S2-01..06`), **State Machine `DE_XUAT_GIA`** (kèm mã nguồn Mermaid và ảnh PNG 2x / SVG) | `uc_sprint2_overview`, `act_s2_01..03`, `dfd_s2_level1_antibot_extension`, `cd_sprint2_bce_focus`, `class_diagram_bce_overview`, `sd_s2_01..06`, `stm_s2_de_xuat_gia` |
| [03_SPRINT2_DATABASE_DESIGN_26_TABLES.md](./03_SPRINT2_DATABASE_DESIGN_26_TABLES.md) | Thiết kế CSDL đầy đủ **26 bảng `public` thật** (14 bảng Sprint 1/3 + 5 bảng Nghiệp vụ/Audit bất biến + 2 bảng Kỹ thuật Demo/Mô phỏng + 5 bảng Anti-Bot AI & Doanh thu) + hạ tầng `CAU_HINH_LICH_TINH_GIA`, từ điển dữ liệu, 3 loại quan hệ và các Trigger bảo vệ toàn vẹn | `erd_full_26_tables`, `erd_sprint2_subsystem` |
| [04_SPRINT2_ANTIBOT_AI.md](./04_SPRINT2_ANTIBOT_AI.md) | Đặc tả phân hệ Anti-Bot AI (`MO_HINH_AI`, `CAU_HINH_CHONG_BOT`, `DIEM_RUI_RO_GIU_CHO`), Module A (`GIA_THAM_CHIEU`, `KE_HOACH_DOANH_THU`), Module B (`RevenueGuard`) & Khớp nối `TU_GIU_GIA_BOT_DOANH_THU` | `act_s2_03_antibot_hold_checkout`, `dfd_s2_level1_antibot_extension`, `sd_s2_06_antibot_scoring_otp_hold` |

---

## 2. Danh mục 16 bộ ảnh sơ đồ (PNG 2x + SVG)

Toàn bộ ảnh trong thư mục [images/](./images/) được sinh đồng nhất theo chuẩn thị giác của Sprint 1 (`#2A3342` header bar, màu B-C-E 4 cột, viền cam `#F59E0B` cho thành phần Sprint 2, xuất 2x Hi-DPI qua Chrome Headless):

| Mã sơ đồ | Ảnh PNG 2x | Vector SVG | Mô tả |
|---|---|---|---|
| **ERD-FULL** | [erd_full_26_tables.png](./images/erd_full_26_tables.png) | [SVG](./images/erd_full_26_tables.svg) | ERD toàn hệ thống **26 bảng `public` thật** + khung hạ tầng `CAU_HINH_LICH_TINH_GIA` (62 migrations) |
| **ERD-S2** | [erd_sprint2_subsystem.png](./images/erd_sprint2_subsystem.png) | [SVG](./images/erd_sprint2_subsystem.svg) | ERD chi tiết **17 bảng liên quan trực tiếp Sprint 2** + `CAU_HINH_LICH_TINH_GIA` |
| **CD-ALL** | [class_diagram_bce_overview.png](./images/class_diagram_bce_overview.png) | [SVG](./images/class_diagram_bce_overview.svg) | Sơ đồ Lớp B-C-E toàn hệ thống (55 lớp: 12 Boundary, 16 Control, 26 Entity + 1 Infra) |
| **CD-S2** | [cd_sprint2_bce_focus.png](./images/cd_sprint2_bce_focus.png) | [SVG](./images/cd_sprint2_bce_focus.svg) | Sơ đồ Lớp B-C-E trọng tâm Sprint 2 (40 lớp: 9 Boundary, 13 Control, 17 Entity + 1 Infra) |
| **UC-S2** | [uc_sprint2_overview.png](./images/uc_sprint2_overview.png) | [SVG](./images/uc_sprint2_overview.svg) | Sơ đồ Use Case Sprint 2 (18 Use Cases & 3 Tác nhân: Khán giả, Ban tổ chức, Hệ thống) |
| **ACT-S2-01** | [act_s2_01_hold_otp_checkout.png](./images/act_s2_01_hold_otp_checkout.png) | [SVG](./images/act_s2_01_hold_otp_checkout.svg) | Activity Diagram: Giữ chỗ 5p (giới hạn cộng dồn 1..20 vé/tài khoản/sự kiện) → Gia hạn 1 lần → OTP mỗi lần thanh toán / theo rủi ro Bot → `CONVERTED` |
| **ACT-S2-02** | [act_s2_02_dynamic_pricing_guard.png](./images/act_s2_02_dynamic_pricing_guard.png) | [SVG](./images/act_s2_02_dynamic_pricing_guard.svg) | Activity Diagram: Bộ lập lịch `tinh-gia`, Engine 5 bước, `RevenueGuard`, PriceGuard, Tự duyệt / BTC duyệt (`PT409`) |
| **ACT-S2-03** | [act_s2_03_antibot_hold_checkout.png](./images/act_s2_03_antibot_hold_checkout.png) | [SVG](./images/act_s2_03_antibot_hold_checkout.svg) | Activity Diagram: Anti-Bot AI chấm điểm giữ chỗ, ép OTP, tạm dừng tự duyệt & `RevenueGuard` HOLD |
| **DFD-AB** | [dfd_s2_level1_antibot_extension.png](./images/dfd_s2_level1_antibot_extension.png) | [SVG](./images/dfd_s2_level1_antibot_extension.svg) | DFD mức 1 phân hệ Anti-Bot AI, Module A (Thị trường) & Module B (`RevenueGuard`) |
| **SD-S2-01** | [sd_s2_01_hold_otp_checkout.png](./images/sd_s2_01_hold_otp_checkout.png) | [SVG](./images/sd_s2_01_hold_otp_checkout.svg) | Sequence Diagram: Giữ chỗ (giới hạn cộng dồn 1..20 vé/tài khoản/sự kiện), Anti-Bot Rate Limit, gia hạn +5p & OTP xác nhận thanh toán |
| **SD-S2-02** | [sd_s2_02_dynamic_pricing_propose.png](./images/sd_s2_02_dynamic_pricing_propose.png) | [SVG](./images/sd_s2_02_dynamic_pricing_propose.svg) | Sequence Diagram: Cấu hình Quy tắc giá (Presets, chặn 3 trọng số = 0), Tổng quan bán vé & Tạo Đề xuất |
| **SD-S2-03** | [sd_s2_03_dynamic_pricing_approve_realtime.png](./images/sd_s2_03_dynamic_pricing_approve_realtime.png) | [SVG](./images/sd_s2_03_dynamic_pricing_approve_realtime.svg) | Sequence Diagram: Phê duyệt/Từ chối (`PT409`), `ProposalExplain`, Lịch sử giá & Realtime Khán giả |
| **SD-S2-04** | [sd_s2_04_purchase_config_wallet_soft_delete.png](./images/sd_s2_04_purchase_config_wallet_soft_delete.png) | [SVG](./images/sd_s2_04_purchase_config_wallet_soft_delete.svg) | Sequence Diagram: Cấu hình Mua vé (Audit), Ví Vé của tôi & Xóa mềm sự kiện (`DA_AN`) |
| **SD-S2-05** | [sd_s2_05_scheduler_auto_approve_experiment.png](./images/sd_s2_05_scheduler_auto_approve_experiment.png) | [SVG](./images/sd_s2_05_scheduler_auto_approve_experiment.svg) | Sequence Diagram: Bộ lập lịch máy chủ (`pg_cron`/`pg_net`), `RevenueGuard` (`TU_GIU_GIA`), Tự duyệt, Tín hiệu Khán giả & Thử nghiệm Time-Lapse |
| **SD-S2-06** | [sd_s2_06_antibot_scoring_otp_hold.png](./images/sd_s2_06_antibot_scoring_otp_hold.png) | [SVG](./images/sd_s2_06_antibot_scoring_otp_hold.svg) | Sequence Diagram: Anti-Bot AI chấm điểm rủi ro, ép OTP & `RevenueGuard` HOLD |
| **STM-S2** | [stm_s2_de_xuat_gia.png](./images/stm_s2_de_xuat_gia.png) | [SVG](./images/stm_s2_de_xuat_gia.svg) | State Machine Diagram: Vòng đời `DE_XUAT_GIA.TrangThaiDuyet` (`PENDING` → `APPROVED` / `REJECTED` / `EXPIRED`, gồm `HUY_DO_DOI_CAU_HINH`) |

---

## 3. Các điểm hiệu chỉnh quan trọng so với bản kế hoạch Sprint 2 ban đầu

1. **Số bảng CSDL thật là 26 bảng `public` (sau PR #130–#140):** Gồm 14 bảng Sprint 1/3 + 5 bảng Dynamic Pricing & Audit + 2 bảng Kỹ thuật Demo/Mô phỏng + 5 bảng Anti-Bot AI & Doanh thu (`MO_HINH_AI`, `CAU_HINH_CHONG_BOT`, `DIEM_RUI_RO_GIU_CHO`, `GIA_THAM_CHIEU`, `KE_HOACH_DOANH_THU`) + bảng cấu hình hạ tầng `CAU_HINH_LICH_TINH_GIA`; **loại bỏ hoàn toàn 2 bảng ảo** `DON_HANG` & `VE`.
2. **Giới hạn vé cộng dồn theo tài khoản `1..20` & Hủy đề xuất khi đổi cấu hình (PR #137–#138, khôi phục ở PR #145):** tổng vé **đang giữ còn hạn** + vé **đã thanh toán** của **một tài khoản trong một sự kiện** không vượt `CAU_HINH_SU_KIEN.SoVeToiDaMoiDon` (BTC cấu hình `1..20`, mặc định 4) — giới hạn cộng dồn theo tài khoản/sự kiện, không phải theo từng lượt đặt; ràng buộc `chk_giucho_soluong` chỉ chặn `1..20` vé trên một dòng chi tiết. Khi sửa `QUY_TAC_GIA`, trigger `trg_huy_de_xuat_khi_doi_cau_hinh` tự động chuyển đề xuất `PENDING` sang `EXPIRED` (`HUY_DO_DOI_CAU_HINH`).
3. **Luồng OTP & Khớp nối Anti-Bot / RevenueGuard (`20261204`):** `xac_nhan_thanh_toan` kiểm tra OTP tươi hoặc `app.demo_otp_verified` (cho `@demo.vn` qua `trg_chong_bot_otp_theo_rui_ro`); `RevenueGuard` ghi `TU_GIU_GIA_BOT_DOANH_THU` qua `ghi_nhat_ky_tu_giu_gia`, hiển thị trong `OrganizerActivityLog` và thẻ đề xuất `OrganizerPriceProposals`.
4. **Công thức giá (08/12/2026):** thay mô hình cộng phần trăm lên giá gốc bằng chỉ số nhu cầu ánh xạ vào khung sàn–giá gốc–trần; tốc độ bán kỳ vọng theo đường cong mua vé BTC chọn, không còn giả định vé bán đều (`20261208090000`). Chi tiết công thức: `.multiagent/briefs/sprint2-spec.md` mục 2. Cầu mua vé trong mô phỏng vẫn là giả định, chưa kiểm bằng dữ liệu bán vé thật.
