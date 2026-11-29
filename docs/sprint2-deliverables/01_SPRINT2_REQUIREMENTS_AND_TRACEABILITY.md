# 01 — Danh mục Use Case & Ma trận Truy vết Sprint 2

> **Mục tiêu:** Liên kết xuyên suốt từ Yêu cầu chức năng/phi chức năng (`FR`/`NFR`) → Use Case → 21 bảng ERD thật → Lớp thiết kế B-C-E → Sequence / Activity Diagram → Migration & Kiểm thử tự động.

---

## 1. Sơ đồ Use Case Sprint 2

![Sơ đồ Use Case Sprint 2](./images/uc_sprint2_overview.png)

*(Bản vector: [uc_sprint2_overview.svg](./images/uc_sprint2_overview.svg))*

---

## 2. Danh mục Use Case Sprint 2 chuẩn hóa

| Mã UC | Tên Use Case | Tác nhân | FR / NFR | Dữ liệu & Nghiệp vụ cốt lõi (khớp mã nguồn) |
|---|---|---|---|---|
| **UC-T2-01** | Giữ chỗ 5 phút & Xác minh OTP khi thanh toán | Khán giả | FR-T2-01, FR-T2-04, NFR-04 | `tao_giu_cho_theo_suat` (không check OTP); `xac_nhan_thanh_toan` kiểm tra `CAU_HINH_SU_KIEN.YeuCauXacMinhOTP`, trả `42501` để gia hạn 1 lần (`gia_han_giu_cho`, `DaGiaHan=TRUE`) và mở `CheckoutOtpDialog` (OTP tươi `moc_otp_moi_nhat() > GIU_CHO.NgayTao` ghi `MocOtpDaDung`, hoặc mã demo `CAU_HINH_DEMO` cho `@demo.vn`). Đăng xuất khi đang giữ chỗ tự động gọi `huy_giu_cho` qua `holdSessionGuard.js`. |
| **UC-T2-02** | Kiểm soát hạn mức vé lũy kế (mặc định 4 vé) | Khán giả | FR-T2-02, NFR-02 | `pg_advisory_xact_lock` theo `(NguoiDungID, SuKienID)`; cộng dồn `ACTIVE` + `CONVERTED` so với `CAU_HINH_SU_KIEN.SoVeToiDaMoiDon` (1..20); chốt giá `CHI_TIET_GIU_CHO.DonGiaChot = KHU_VUC.GiaVeNiemYet`. |
| **UC-T2-03** | Xem Ví Vé của tôi (`/my-tickets`) | Khán giả | FR-T2-05 (mở rộng S2) | `MyTickets` → `TicketWalletService.loadMyTickets()` → RPC `ve_cua_toi()` đọc `GIU_CHO ('CONVERTED')` nối `CHI_TIET_GIU_CHO` (`MaVe`, `DonGiaChot`), `GHE`, `KHU_VUC`, `SUAT_DIEN`, `SU_KIEN`. |
| **UC-T4-01** | Cấu hình Quy tắc giá động (Sàn, Trần, Bước nhảy, Biên độ) | Ban tổ chức | FR-T4-02 | `OrganizerPricingConfig` → `PricingService.savePriceRule()` → RPC `luu_quy_tac_gia()` upsert `QUY_TAC_GIA` (1–1 `KHU_VUC`) & ghi bất biến `NHAT_KY_DINH_GIA`. |
| **UC-T4-02** | Mô phỏng nhu cầu & Tính Đề xuất giá 5 bước | Ban tổ chức | FR-T4-04 | `mo_phong_nhu_cau` (`ban_nhanh`/`ban_cham`/`ban_deu`, ghi `MO_PHONG_GHE`); `lay_so_lieu_dinh_gia` trả `r, u, u_exp, Trem`; `PricingEngine.computePriceProposal()` tính 5 bước; `luu_de_xuat_gia` tạo `DE_XUAT_GIA (CHO_DUYET)`. |
| **UC-T4-03** | Phê duyệt / Từ chối đề xuất giá & Xem Audit Trail | Ban tổ chức | FR-T4-04, NFR-08 | `OrganizerPriceProposals` → `duyet_de_xuat_gia` (khóa `SELECT FOR UPDATE`, kiểm tra xung đột `PT409`, cập nhật `KHU_VUC.GiaVeNiemYet`, ghi bất biến `NHAT_KY_GIA`) hoặc `tu_choi_de_xuat_gia`. |
| **UC-T4-04** | Xem giá Realtime & Badge `%` biến động | Khán giả | FR-T4-04 | `PriceRealtimeService` lắng nghe Supabase Realtime trên `KHU_VUC`; `OfficialSeatingMap` cập nhật giá & badge biến động so với `GiaGoc` (phiếu đang giữ vẫn giữ `DonGiaChot`). |
| **UC-T4-05** | Kiểm soát PriceGuard & Chặn sửa giá trực tiếp | Hệ thống / BTC | FR-T4-02, NFR-08 | `luu_de_xuat_gia` đối chiếu `QUY_TAC_GIA.NgayCapNhat` (ghi `CHAN_DE_XUAT` vào `NHAT_KY_DINH_GIA`); trigger `kiem_soat_doi_gia_truc_tiep` chặn cập nhật trực tiếp `KHU_VUC.GiaVeNiemYet`. |
| **UC-T4-06** | Xem biến động giá & nhật ký đổi giá; giải thích đề xuất (3 yếu tố) và so sánh "duyệt so với giữ giá" | Ban tổ chức | FR-T4-04, NFR-08 | `OrganizerPriceHistory` + `PriceTimelineChart` đọc `NHAT_KY_GIA` qua `pricingService.layNhatKyGia` (RLS: thành viên tổ chức); `ProposalExplain` dùng `priceInsight.js` gọi lại `deltaFill/deltaVelocity/deltaTime` của engine (con số khớp engine) và tính điểm hòa vốn khối lượng, không giả định mô hình cầu. |
| **UC-T4-07** | Xem tình hình bán và nhận xét "giá hiện tại có hợp lý không" | Ban tổ chức | FR-T4-04 | `OrganizerPriceOverview` + `priceOverview.js`: bảng từng khu gồm số vé đã bán, giá hiện tại, so với giá gốc, nhận xét bằng ngôn ngữ BTC (có thể tăng / cân nhắc giảm / hợp lý / chờ duyệt / chưa bật giá động). Quy tắc đơn giản theo mức lấp đầy, vị trí trong khung sàn–trần và thời gian còn lại; không giả định mô hình cầu. |
| **UC-T4-08** | Chọn chế độ của từng khu trong mục Cấu hình: Giữ giá cố định / Hệ thống đề xuất, tôi duyệt (mặc định) / Tự duyệt khi mức đổi <= X% | Ban tổ chức | FR-T4-04, NFR-08 | `OrganizerPricingConfig` (gộp bật/tắt định giá động và chế độ duyệt, mẫu thiết lập nhanh Thận trọng/Cân bằng/Tích cực) → `luu_quy_tac_gia` rồi `dat_che_do_duyet_gia` (cột `QUY_TAC_GIA.CheDoDuyet`, `NguongTuDuyetPhanTram`, ngưỡng <= biên độ mỗi chu kỳ, ghi `NHAT_KY_DINH_GIA`); "Chạy tính giá ngay" → `chayDinhGiaNgayCoTuDuyet` gọi `tu_duyet_de_xuat_gia`, hàm này đi qua `duyet_de_xuat_gia` nên PriceGuard, khóa dòng, sàn–trần và `NHAT_KY_GIA` bất biến giữ nguyên (lý do ghi `[TU_DONG]`, người thực hiện là người bấm). Không có tiến trình nền. |
| **UC-T4-09** | Xem chỉ báo tăng/giảm giá & gợi ý thời điểm mua | Khán giả | FR-T4-04 | `TicketTiersSection` + `priceChangeBadge.js` đọc RPC `lay_bien_dong_gia_cong_khai(p_suat_dien_id)` (SECURITY DEFINER, chỉ lần đổi gần nhất mỗi khu, sự kiện `CONG_KHAI`, không lộ người duyệt/lý do); `buyTimingHint.js` gợi ý theo quy tắc đơn giản (không phải dự đoán) từ số vé còn lại, thời gian đến khi đóng bán và lần đổi giá gần nhất. |
| **UC-T4-10** | Bật chế độ thử nghiệm, theo dõi trực tiếp và đặt lại sự kiện thử nghiệm | Ban tổ chức | FR-T4-04, NFR-08 | `OrganizerPricingPanel` (mục Cấu hình: công tắc "Đây là sự kiện thử nghiệm"; mục Tổng quan: "Theo dõi trực tiếp" tự tính lại mỗi 15 giây khi trang mở, kèm diễn biến từ `liveFeed.js`; mục Giả lập: Đặt lại) → RPC `bat_che_do_thu_nghiem`, `dat_lai_su_kien_thu_nghiem` (chỉ khi có cờ, chủ sở hữu/quản trị; xóa lượt mua, trả ghế, hết hạn đề xuất, đưa giá về giá gốc qua `NHAT_KY_GIA` loại `KHOI_TAO`; nhật ký bất biến giữ nguyên). `lay_so_lieu_dinh_gia` đếm thêm vé khu đứng đã thanh toán (`GIU_CHO CONVERTED`, `GheID IS NULL`). |
| **UC-BTC-06** | Cấu hình hạn mức vé & bật/tắt OTP cho sự kiện | Ban tổ chức | FR-T2-01, FR-T2-02 | `OrganizerPurchaseConfig` → `PurchaseConfigService` → RPC `luu_cau_hinh_mua_ve` → trigger `trg_khoa_cau_hinh_mua_ve` & `trg_kiem_soat_cau_hinh_mua_ve` ghi bất biến `NHAT_KY_CAU_HINH_MUA_VE`. |
| **UC-BTC-07** | Xóa mềm sự kiện (`DA_AN`) | Ban tổ chức | FR-T1-03 (mở rộng S2) | `OrganizerEventCard` → `OrganizerService.deleteEvent()` → RPC `xoa_su_kien(p_su_kien_id)` (chủ sở hữu/admin, bản nháp hoặc đã kết thúc, 0 giữ chỗ `ACTIVE`). |

---

## 3. Ma trận Truy vết Kiến trúc 4 chiều Sprint 2

| Mã UC | Bảng ERD thật (21 bảng) | Lớp B-C-E (`Boundary • Control • Entity`) | Sequence & Activity | Migration & Bằng chứng kiểm thử |
|---|---|---|---|---|
| **UC-T2-01** | `GIU_CHO`, `CAU_HINH_SU_KIEN`, `CAU_HINH_DEMO`, `GHE` | `HoldConfirmationDialog`, `CheckoutOtpDialog` • `BookingService`, `OtpService` • `GiuCho`, `CauHinhSuKien`, `CauHinhDemo` | **SD-S2-01**, **ACT-S2-01** | `20261115090000`, `20261124090000`, `20261124100000`, `20261124130000` • pgTAP + Node tests |
| **UC-T2-02** | `GIU_CHO`, `CHI_TIET_GIU_CHO`, `CAU_HINH_SU_KIEN`, `KHU_VUC` | `OfficialSeatingMap` • `BookingService` • `GiuCho`, `ChiTietGiuCho`, `CauHinhSuKien` | **SD-S2-01**, **ACT-S2-01** | `20261115090000`, `20261124090000` • `pg_advisory_xact_lock` + `DonGiaChot` |
| **UC-T2-03** | `GIU_CHO`, `CHI_TIET_GIU_CHO`, `GHE`, `KHU_VUC`, `SUAT_DIEN`, `SU_KIEN` | `MyTickets` • `TicketWalletService` • `GiuCho`, `ChiTietGiuCho` | **SD-S2-04** | `20261124150000_ve_cua_toi.sql` • Node tests + pgTAP |
| **UC-T4-01** | `QUY_TAC_GIA`, `KHU_VUC`, `NHAT_KY_DINH_GIA` | `OrganizerPricingPanel` • `PricingService` • `QuyTacGia`, `NhatKyDinhGia` | **SD-S2-02**, **ACT-S2-02** | `20261112090000`, `20261113090000` • `luu_quy_tac_gia` |
| **UC-T4-02** | `QUY_TAC_GIA`, `DE_XUAT_GIA`, `KHU_VUC`, `GHE`, `MO_PHONG_GHE` | `OrganizerPricingPanel` • `PricingService`, `PricingEngine` • `DeXuatGia`, `MoPhongGhe`, `Ghe` | **SD-S2-02**, **ACT-S2-02** | `20261112100000`, `20261113090000`, `20261113100000` • `pricingEngine.js` unit tests |
| **UC-T4-03** | `DE_XUAT_GIA`, `KHU_VUC`, `NHAT_KY_GIA` | `OrganizerPriceProposals` • `PricingService` • `DeXuatGia`, `KhuVuc`, `NhatKyGia` | **SD-S2-03**, **ACT-S2-02** | `20261113090000` • Concurrency `PT409` + trigger `chan_sua_xoa_nhat_ky_gia` |
| **UC-T4-04** | `KHU_VUC`, `CHI_TIET_GIU_CHO` | `OfficialSeatingMap` • `PriceRealtimeService` • `KhuVuc` | **SD-S2-03** | `priceRealtimeService.ts` + Realtime subscription |
| **UC-T4-05** | `QUY_TAC_GIA`, `DE_XUAT_GIA`, `KHU_VUC`, `NHAT_KY_DINH_GIA` | `OrganizerPricingPanel` • `PricingService` • `QuyTacGia`, `NhatKyDinhGia` | **SD-S2-02**, **ACT-S2-02** | `kiem_soat_doi_gia_truc_tiep` + `chan_sua_xoa_nhat_ky_dinh_gia` |
| **UC-T4-06** | `NHAT_KY_GIA`, `KHU_VUC`, `QUY_TAC_GIA` | `OrganizerPriceHistory`, `PriceTimelineChart`, `ProposalExplain` • `PricingService`, `priceInsight` • `NhatKyGia`, `DeXuatGia` | **SD-S2-03** | `tests/price-insight.test.mjs` (khớp ví dụ 1 tài liệu bài toán: +13,125%, +6%, giá thô 1.786.875) |
| **UC-T4-07** | `KHU_VUC`, `QUY_TAC_GIA`, `DE_XUAT_GIA` (đọc qua `lay_so_lieu_dinh_gia`) | `OrganizerPriceOverview` • `PricingService`, `priceOverview` • `KhuVuc`, `QuyTacGia` | **SD-S2-02** | `tests/price-overview.test.mjs` |
| **UC-T4-08** | `QUY_TAC_GIA`, `DE_XUAT_GIA`, `KHU_VUC`, `NHAT_KY_GIA`, `NHAT_KY_DINH_GIA` | `OrganizerPricingConfig`, `AutoApproveResult` • `PricingService` • `QuyTacGia`, `DeXuatGia`, `NhatKyGia` | **SD-S2-05** | `20261129100000_sprint2_che_do_tu_duyet_gia.sql` • pgTAP `sprint2_che_do_tu_duyet_gia.sql` (30 ca) • `tests/approval-mode.test.mjs` |
| **UC-T4-09** | `NHAT_KY_GIA`, `KHU_VUC`, `SU_KIEN` | `TicketTiersSection` • `PricingService`, `buyTimingHint` • `KhuVuc`, `NhatKyGia` | **SD-S2-03** | `20261129090000_sprint2_bien_dong_gia_cong_khai.sql` • pgTAP `sprint2_bien_dong_gia_cong_khai.sql` (12 ca) • `tests/price-change-badge.test.mjs`, `tests/buy-timing-hint.test.mjs` |
| **UC-T4-10** | `SU_KIEN`/`CAU_HINH_SU_KIEN` (cờ `TuyChonMoRong.moPhong`), `GIU_CHO`, `CHI_TIET_GIU_CHO`, `GHE`, `MO_PHONG_GHE`, `DE_XUAT_GIA`, `KHU_VUC`, `NHAT_KY_GIA` | `OrganizerPricingPanel` • `PricingService` • `SuKien`, `GiuCho`, `Ghe` | **SD-S2-05** | `20261130090000`, `20261130100000`, `20261130110000` • pgTAP `sprint2_thu_nghiem_va_dem_ve_dung.sql` (31 ca) • `tests/thu-nghiem.test.mjs`, `tests/live-feed.test.mjs` |
| **UC-BTC-06** | `CAU_HINH_SU_KIEN`, `NHAT_KY_CAU_HINH_MUA_VE` | `OrganizerPurchaseConfig` • `PurchaseConfigService` • `CauHinhSuKien`, `NhatKyCauHinhMuaVe` | **SD-S2-04** | `20261115100000_sprint2_purchase_config.sql` • `trg_kiem_soat_cau_hinh_mua_ve` |
| **UC-BTC-07** | `SU_KIEN`, `GIU_CHO` | `OrganizerPortalView` • `OrganizerService` • `SuKien` | **SD-S2-04** | RPC `xoa_su_kien` (`TrangThaiCongBo = 'DA_AN'`) |
