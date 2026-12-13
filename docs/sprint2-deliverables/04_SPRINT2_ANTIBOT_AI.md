# 04 — AI Anti-Bot trong luồng Sprint 2 (Huyền)

> **Phạm vi:** AI chống bot **gắn vào các luồng Sprint 2 đã có** (giữ chỗ → OTP → xác nhận thanh toán, Dynamic Pricing, tự duyệt). Không thêm luồng mới: vé điện tử, chuyển nhượng, soát vé QR thuộc Sprint 3.
> **Nguyên tắc:** AI **không bao giờ tự chặn khách**. Rủi ro cao chỉ phải nhập OTP (bước khách đã quen); phần còn lại là giám sát, báo cáo cho BTC và làm sạch tín hiệu giá.
> **Mặc định:** mọi sự kiện ở chế độ `TAT` → hệ thống chạy **y hệt** Sprint 2 cho tới khi BTC bật.

Migration: `20261202090000_huyen_mo_hinh_ai.sql`, `20261202091000_huyen_chong_bot_giu_cho.sql` (+ Module A `…092000`, Module B `…093000`).
Kiểm thử: `supabase/tests/huyen_chong_bot.sql` (22), `huyen_module_a.sql` (14), `huyen_module_b.sql` (12); `tests/revenue-guard.test.mjs`, `tests/khop-noi-revenue-guard.test.mjs`.

> **Cập nhật 09/12/2026 (PR #162):** báo cáo anti-bot được chuẩn hoá lại lần hai mà không mất dữ liệu — `chuanHoaBaoCao` chạy được trên kết quả đã chuẩn hoá nên `lyDoPhoBien` vẫn là mảng (không bị `Object.entries` biến thành khoá `0,1,2`), lý do từng lượt và `soKhuCauBatThuong` được giữ nguyên. Xem `src/domain/antiBotReport.js` và `tests/anti-bot-ui.test.mjs`.

---

## 1. Bot phá luồng Sprint 2 ở đâu

| Luồng Sprint 2 | Hành vi bot | Hậu quả |
|---|---|---|
| UC-T2-01 Giữ chỗ 5 phút | Giữ ghế hàng loạt rồi bỏ, lặp lại (*denial of inventory*); vào ngay giây đầu mở bán | Fan thấy "hết ghế" giả; ghế bị khóa liên tục |
| UC-T2-02 Giới hạn vé/đơn (1..20) | Nhiều tài khoản cho một người | Lách giới hạn đơn |
| UC-T4-02 / T4-11 Engine giá | Lượt giữ của bot đẩy tỉ lệ lấp đầy và tốc độ bán lên | Engine đề xuất **tăng giá sai**, fan trả đắt hơn |
| UC-T4-08 Tự duyệt | Đề xuất tăng giá do bot được hệ thống tự áp | Giá tăng sai mà không ai nhìn |

## 2. Use Case bổ sung

| Mã UC | Tên Use Case | Tác nhân | FR / NFR | Dữ liệu & nghiệp vụ cốt lõi |
|---|---|---|---|---|
| **UC-T2-04** | Chấm rủi ro lượt giữ chỗ & xử lý theo chế độ chống bot | Hệ thống (AI) / Khán giả | FR-AB-01..04, NFR-AB-01..03 | Trigger trên `GIU_CHO`: chấm điểm mô hình `CAU_GIA` lưu `DIEM_RUI_RO_GIU_CHO`; `BAO_VE`: giới hạn tốc độ giữ chỗ, bắt buộc OTP khi rủi ro cao; tự giữ giá (không tăng) khi khu có cầu bất thường. |
| **UC-BTC-08** | Cấu hình chế độ chống bot & xem báo cáo | Ban tổ chức | FR-AB-05, FR-AB-06 | RPC `luu_cau_hinh_chong_bot` (`TAT` / `GIAM_SAT` / `BAO_VE`, ngưỡng lượt giữ/10 phút) → `CAU_HINH_CHONG_BOT`; RPC `bao_cao_chong_bot` (email đã che). |

Quan hệ với UC cũ: UC-T2-04 **«extend»** UC-T2-01 (điểm mở rộng: tạo giữ chỗ, xác nhận thanh toán) và UC-T4-08 (điểm mở rộng: tự duyệt); UC-BTC-08 **«extend»** UC-BTC-06.

## 3. Yêu cầu

| Mã | Yêu cầu | Kiểm chứng |
|---|---|---|
| FR-AB-01 | Ở chế độ `GIAM_SAT`/`BAO_VE`, mỗi lượt giữ chỗ được chấm điểm rủi ro 0–1 kèm tối đa 3 lý do. | pgTAP [5–6] |
| FR-AB-02 | `BAO_VE`: một tài khoản tạo quá N lượt giữ / 10 phút / sự kiện thì lượt tiếp theo bị từ chối (`GIU_CHO_QUA_NHANH`). | pgTAP [17–18] |
| FR-AB-03 | `BAO_VE`: lượt giữ rủi ro cao phải xác minh OTP mới (sau thời điểm giữ, chưa dùng cho giao dịch khác) khi thanh toán, kể cả khi sự kiện tắt OTP. | pgTAP [13–15] |
| FR-AB-04 | Khu có cầu bất thường (≥ 30% vé đang giữ thuộc lượt bị gắn cờ): **tự giữ giá** — vòng định giá không tạo đề xuất **tăng** giá (`TAM_GIU_GIA_CAU_BAT_THUONG`); lưới an toàn ở DB chặn tự duyệt tăng giá. Giảm giá không bị ảnh hưởng. **BTC không phải xử lý gì**; hết bất thường thì chu kỳ sau chạy lại. | pgTAP [9–12], `khop-noi-revenue-guard` |
| FR-AB-05 | BTC (biên tập trở lên) đổi chế độ chống bot; khán giả không đổi được. | pgTAP [2–4] |
| FR-AB-06 | Báo cáo: số lượt bị gắn cờ, lý do phổ biến, top lượt nghi ngờ (email che), cụm tài khoản dùng chung phiên, tài khoản chạm ngưỡng tốc độ, khu có cầu bất thường. | pgTAP [19–22] |
| FR-AB-07 | Module B: engine nhận số giữ/bán đã loại lượt bị gắn cờ khi sự kiện không ở `TAT`. | `huyen_module_b` [1–6] |
| NFR-AB-01 | Chế độ `TAT` không đổi bất kỳ hành vi Sprint 2 nào; 26 bộ pgTAP cũ giữ nguyên kết quả. | pgTAP [1] + hồi quy 788/788 |
| NFR-AB-02 | Lỗi khi chấm điểm không bao giờ làm hỏng lượt giữ của khách (bắt lỗi, bỏ qua). | `_cham_diem_giu_cho` |
| NFR-AB-03 | Ngưỡng mô hình chọn để ≤ 2% người dùng thật bị yêu cầu thêm OTP (trên dữ liệu kiểm thử tổng hợp). | `scripts/ml/train_models.py` |
| NFR-AB-04 | Client không đọc trực tiếp bảng điểm / gọi hàm chấm điểm; báo cáo chỉ hiện email đã che. | pgTAP [23], [20] |
| NFR-AB-05 | Hiệu năng (đo trên 200k lượt giữ, 5.000 tài khoản): bật chống bot chỉ thêm ≈1 ms / lượt giữ (12,9 → 13,4 ms); `chi_so_doanh_thu` ≈ 26 ms / suất; `bao_cao_chong_bot` ≈ 0,5 s. 60 yêu cầu giữ chỗ đồng thời của cùng tài khoản với ngưỡng 3 → tạo đúng 3 (khóa `pg_advisory_xact_lock` của Sprint 2). | đo tải pgbench |
| NFR-AB-06 | Sự kiện ở chế độ thử nghiệm (UC-T4-10) + tài khoản `@demo.vn`: không ép OTP (hộp thư demo không nhận email), vẫn chấm điểm và báo cáo → demo không bị kẹt. | pgTAP [16] |

## 4. Ma trận truy vết

| UC | Bảng | Lớp B-C-E | SD / ACT | Migration & kiểm thử |
|---|---|---|---|---|
| **UC-T2-04** | `GIU_CHO`, `CHI_TIET_GIU_CHO`, `DIEM_RUI_RO_GIU_CHO`, `MO_HINH_AI`, `CAU_HINH_CHONG_BOT`, `DE_XUAT_GIA` | `SeatMapSection` (không đổi) • `BookingService` (không đổi) • `BoChamDiemRuiRo` (trigger/hàm SQL) • `DiemRuiRoGiuCho`, `MoHinhAI` | **SD-S2-06**, **ACT-S2-03** | `…091000_huyen_chong_bot_giu_cho.sql`; `huyen_chong_bot.sql` |
| **UC-BTC-08** | `CAU_HINH_CHONG_BOT`, `DIEM_RUI_RO_GIU_CHO` | (giao diện: bổ sung sau) • RPC `luu_cau_hinh_chong_bot`, `bao_cao_chong_bot` • `CauHinhChongBot` | **SD-S2-06** | như trên |
| UC-T4-02/11 (mở rộng) | `DIEM_RUI_RO_GIU_CHO` → `chi_so_doanh_thu` | `pricingServiceCore` (hook `nguCanhDoanhThu`) • `revenueGuard.js` | SD-S2-05 (thêm bước lọc cầu) | `…093000_huyen_module_b_revenue_guard.sql`; `huyen_module_b.sql`, `khop-noi-revenue-guard.test.mjs` |

## 5. Mô hình AI

**Bài toán:** phân loại lượt giữ chỗ "của bot / cầu giả" hay không. **Mô hình:** logistic regression, giải thích được (đóng góp từng đặc trưng → 3 lý do).

| Đặc trưng | Ý nghĩa | Hệ số (z-score) |
|---|---|---|
| `log_tuoi_tk_gio` | Tuổi tài khoản lúc giữ | −0,40 |
| `so_giu_cho_24h` | Số lượt giữ của tài khoản trong 24h | +0,35 |
| `ty_le_het_han_7d` | Tỉ lệ lượt giữ bị bỏ/hết hạn 7 ngày | +0,32 |
| `so_tk_cung_phien` | Số tài khoản dùng chung một phiên trình duyệt | +0,19 |
| `log_giay_tu_mo_ban` | Giữ ngay sau mở bán | −0,51 |
| `so_ve_trong_giu` | Số vé trong lượt giữ | +0,14 |

**Chỉ số (dữ liệu tổng hợp):** AUC 0,85; tại ngưỡng 0,733: FPR 2,0%, recall 24%, precision 68%.

**Giới hạn — cần nói rõ khi trình bày:**
- Mô hình học trên **dữ liệu tổng hợp** (có trộn ca khó: fan cuồng giống bot, phe vé tinh vi giống fan). Đây là minh họa cơ chế, chưa phải bằng chứng hiệu quả; cần huấn luyện lại bằng log thật (`train_models.py --csv`).
- `so_tk_cung_phien` dựa trên `PhienNguoiDung` do trình duyệt sinh → bot đổi được; `tuoi_tai_khoan` bị lách nếu tạo tài khoản trước nhiều tuần. Hai đặc trưng mạnh nhất là **giữ rồi bỏ nhiều lần** và **giữ dồn dập** vì bot chiếm tồn kho buộc phải làm vậy.
- OTP của hệ thống là **OTP email**: kẻ có nhiều tài khoản cũng có nhiều hộp thư. "Bắt buộc OTP" là **bước gây khó**, không phải hàng rào. Hàng rào hiệu quả hơn ở tầng tài khoản là **captcha** khi đăng ký/đăng nhập (`supabase/config.toml` đang tắt `[auth.captcha]`) — cấu hình, không phải AI, đề xuất bật trên staging.
- **Index bổ sung:** `GIU_CHO(NguoiDungID, NgayTao)`, `GIU_CHO(PhienNguoiDung, NgayTao)` và `CHI_TIET_GIU_CHO(GiuChoID)`. Index cuối là **lỗ hổng có từ Sprint 2** (khóa ngoại không có index); thiếu nó, một truy vấn báo cáo mất 194 s, có nó còn 0,5 s. Index này cũng làm nhanh `ve_cua_toi`, `xac_nhan_thanh_toan`.
- Chấm điểm người dùng là *profiling* theo Luật BVDLCN 2025: cần một dòng trong chính sách quyền riêng tư; hệ thống không tự động từ chối dịch vụ dựa trên điểm.

## 6. ACT-S2-03: Giữ chỗ → thanh toán khi bật chống bot

```mermaid
flowchart TD
  A([Khán giả chọn ghế]) --> B[RPC tao_giu_cho_theo_suat]
  B --> C{Chế độ = BAO_VE và<br/>≥ N lượt giữ / 10 phút?}
  C -- có --> C1[Từ chối GIU_CHO_QUA_NHANH<br/>client: HoldRateLimitError]
  C -- không --> D[Tạo GIU_CHO + CHI_TIET_GIU_CHO<br/>giới hạn 1..20 vé mỗi đơn]
  D --> E{Chế độ ≠ TAT?}
  E -- có --> F[Cuối giao dịch: chấm điểm CAU_GIA<br/>lưu DIEM_RUI_RO_GIU_CHO]
  E -- không --> G
  F --> G[Khán giả bấm thanh toán<br/>RPC xac_nhan_thanh_toan]
  G --> H{Sự kiện bật OTP?}
  H -- có --> H1[Kiểm OTP như Sprint 2]
  H -- không --> I{BAO_VE và lượt giữ<br/>bị gắn cờ?}
  I -- không --> K([CONVERTED])
  I -- có --> J{Có OTP mới sau lúc giữ<br/>và chưa dùng?}
  J -- có --> K
  J -- không --> L[42501 'cần xác minh OTP'<br/>client gia hạn 1 lần + mở hộp thoại OTP]
  L --> G
  H1 --> K
```

## 7. SD-S2-06: Chấm rủi ro, OTP theo rủi ro và tạm dừng tự duyệt

```mermaid
sequenceDiagram
  autonumber
  actor K as Khán giả
  actor O as Ban tổ chức
  participant UI as <<Boundary>> :SeatMapSection
  participant BS as <<Control>> :BookingService
  participant DB as <<Entity>> :PostgreSQL (GIU_CHO, DIEM_RUI_RO_GIU_CHO)
  participant AI as <<Control>> :cham_diem_ai (MO_HINH_AI CAU_GIA)
  participant EF as <<Control>> :Edge Function tinh-gia

  O->>DB: RPC luu_cau_hinh_chong_bot(suKien, 'BAO_VE', N) [co_quyen_bien_tap_to_chuc]
  K->>UI: Chọn ghế
  UI->>BS: createSeatHold
  BS->>DB: RPC tao_giu_cho_theo_suat
  DB->>DB: trg_chong_bot_toc_do_giu_cho (BEFORE INSERT) [≤ N lượt / 10 phút]
  DB->>AI: trg_chong_bot_cham_diem (DEFERRED, cuối giao dịch) → 6 đặc trưng
  AI-->>DB: diem, vuotNguong, lyDo → DIEM_RUI_RO_GIU_CHO
  K->>UI: Thanh toán
  UI->>BS: confirmSeatPayment
  BS->>DB: RPC xac_nhan_thanh_toan (không đổi)
  DB->>DB: trg_chong_bot_otp_theo_rui_ro (BEFORE UPDATE → CONVERTED)
  alt Rủi ro cao, chưa có OTP mới
    DB-->>BS: 42501 "...OTP..."
    BS-->>UI: OtpRequiredError → gia hạn 1 lần + CheckoutOtpDialog (luồng Sprint 2 sẵn có)
  else Rủi ro thấp hoặc đã có OTP
    DB-->>UI: CONVERTED
  end
  EF->>DB: chi_so_doanh_thu → số giữ/bán đã lọc + co_bat_thuong (Module B)
  alt Khu có cầu bất thường và engine muốn TĂNG giá
    EF->>EF: TAM_GIU_GIA_CAU_BAT_THUONG → không lưu đề xuất (tự giữ giá, BTC không phải làm gì)
  else Bình thường
    EF->>DB: luu_de_xuat_gia → tu_duyet_he_thong (trg_chong_bot_tam_dung_tu_duyet là lưới an toàn)
  end
  O->>DB: RPC bao_cao_chong_bot (email đã che)
```

## 8. DFD mức 1 — phần bổ sung (bản nháp để vẽ lại theo ký hiệu DFD của nhóm)

```mermaid
flowchart LR
  KG[/Khán giả/] -- yêu cầu giữ chỗ --> P1((1.0 Giữ chỗ))
  P1 -- lượt giữ --> D1[(D1 GIU_CHO)]
  P1 -- mã lượt giữ --> P7((7.0 Chấm rủi ro<br/>lượt giữ))
  D1 -- lịch sử giữ của tài khoản --> P7
  D2[(D2 MO_HINH_AI)] -- trọng số, ngưỡng --> P7
  D3[(D3 CAU_HINH_CHONG_BOT)] -- chế độ --> P7
  P7 -- điểm, lý do --> D4[(D4 DIEM_RUI_RO_GIU_CHO)]
  KG -- xác nhận thanh toán + OTP --> P2((2.0 Xác nhận<br/>thanh toán))
  D4 -- cờ rủi ro --> P2
  P2 -- yêu cầu OTP / kết quả --> KG
  D4 -- trọng số lượt giữ --> P5((5.0 Tính đề xuất giá))
  P5 -- đề xuất --> D5[(D5 DE_XUAT_GIA)]
  D4 -- cầu bất thường --> P6((6.0 Tự duyệt))
  BTC[/Ban tổ chức/] -- chế độ chống bot --> P8((8.0 Cấu hình &<br/>báo cáo chống bot))
  P8 --> D3
  D4 -- thống kê, email đã che --> P8
  P8 -- báo cáo --> BTC
```

## 9. ERD bổ sung

```mermaid
erDiagram
  SU_KIEN ||--o| CAU_HINH_CHONG_BOT : "cấu hình"
  GIU_CHO ||--o| DIEM_RUI_RO_GIU_CHO : "được chấm"
  SU_KIEN ||--o{ DIEM_RUI_RO_GIU_CHO : ""
  MO_HINH_AI ||..o{ DIEM_RUI_RO_GIU_CHO : "PhienBanMoHinh"
  CAU_HINH_CHONG_BOT { int SuKienID PK  varchar CheDo  int SoLuotGiuToiDa10Phut }
  DIEM_RUI_RO_GIU_CHO { uuid GiuChoID PK  numeric Diem  bool VuotNguong  jsonb LyDo  jsonb DacTrung  text PhienBanMoHinh }
  MO_HINH_AI { bigint MoHinhID PK  varchar MaMoHinh  varchar PhienBan  jsonb TrongSo  jsonb ChuanHoa  numeric NguongCanhBao  bool KichHoat }
```

## 10. Module A, Module B (giữ nguyên, mở rộng Dynamic Pricing)

- **Module A** — `GIA_THAM_CHIEU`, `KE_HOACH_DOANH_THU`; RPC `tinh_gia_tham_chieu` (kNN P25/P50/P75 có nguồn), `tinh_kich_ban_doanh_thu` (hòa vốn s\*, 3 kịch bản), `lay_goi_y_khung_gia` (gợi ý sàn/trần thỏa ràng buộc `QUY_TAC_GIA`).
- **Module B** — `chi_so_doanh_thu` (cầu đã lọc dùng điểm của UC-T2-04, chỉ khi sự kiện ≠ `TAT`), `uoc_luong_do_co_gian` (ε có shrinkage), `revenueGuard.js` (bước 6 sau engine; hook ở cả `pricingService.ts`, `run-pricing-cycle.mjs`, Edge `tinh-gia`). Không có migration / lỗi quyền → hành vi Sprint 2.
- Chi tiết công thức: tài liệu thiết kế Module A/B (PDF "Thiết kế schema & RPC", Mục 4–5).

## 11. BTC "duyệt một lần", hệ thống tự chạy

Không cần canh màn hình đề xuất. Sprint 2 **đã có sẵn** cơ chế này (UC-T4-08 + bộ lập lịch máy chủ UC-T4-11); chỉ cần cấu hình đúng một lần cho mỗi khu:

1. **Cấu hình giá** (`luu_quy_tac_gia`): BTC duyệt "khung" một lần: giá sàn, giá trần, biên độ tối đa mỗi lần đổi (ví dụ 10%), bước nhảy.
2. **Chế độ duyệt = Tự duyệt** (`dat_che_do_duyet_gia(khu, 'TU_DONG', X)`), đặt **ngưỡng X = biên độ tối đa** (ví dụ 10). Hệ thống cho phép tối đa đúng bằng biên độ.
3. Từ đó bộ lập lịch máy chủ tự tính và **tự áp mọi mức đổi nằm trong khung**, kể cả khi không ai mở trang BTC. Đề xuất vượt khung bị PriceGuard chặn (không tạo việc chờ duyệt).
4. Muốn đổi: BTC vào sửa khung (sàn/trần/biên độ) hoặc chuyển lại "tôi duyệt". Lịch sử đổi giá và lý do vẫn xem ở Nhật ký giá.
5. Chống bot giữ đúng tinh thần này: khi cầu bất thường, hệ thống **tự giữ giá**, không đẩy đề xuất bắt BTC xử lý.

## 12. Bật trên staging

```bash
npx --yes supabase@3.2.0 db push --remote=qxkgkbayxxaakkwtepss --dry-run   # đúng 4 file 20261202090000..093000
npx --yes supabase@3.2.0 db push --remote=qxkgkbayxxaakkwtepss
node scripts/dong-bo-ham-tinh-gia.mjs && npx --yes supabase@3.2.0 functions deploy tinh-gia
```
Sau đó BTC bật cho từng sự kiện: `select luu_cau_hinh_chong_bot(<SuKienID>, 'GIAM_SAT');` (hoặc `'BAO_VE', 6`).

## 13. Giao diện BTC (Studio → Giá động)

- **Chống bot**: tab của Minh (PR #134): chọn chế độ, báo cáo lượt đáng ngờ. Kịch bản demo: `scripts/DEMO_ANTIBOT.md`.
- **Doanh thu** (Module A + B): tab mới, tải lười (`React.lazy`), chỉ chạy khi mở đúng mục và cần Supabase thật (`VITE_USE_MOCK_DATA=false`).

| Khối | BTC thấy gì | RPC |
|---|---|---|
| Kế hoạch doanh thu (A) | Form chi phí cố định, chi phí mỗi vé, phí nền tảng, lợi nhuận mục tiêu, hạng nghệ sĩ → "Lưu và tính" | `luu_ke_hoach_doanh_thu` |
| Hòa vốn và kịch bản (A) | % vé cần bán để hòa vốn / đạt mục tiêu, ε, 3 kịch bản lợi nhuận; bảng từng khu: giá hòa vốn (tô đỏ nếu giá hiện tại thấp hơn), P25/P50/P75 thị trường + độ tin cậy, gợi ý sàn–trần; "Xem nguồn" mở các sự kiện tham chiếu có link; form thêm tham chiếu | `tinh_kich_ban_doanh_thu`, `lay_goi_y_khung_gia`, `tinh_gia_tham_chieu`, `them_gia_tham_chieu` |
| RevenueGuard (B) | Bảng số liệu vòng định giá đang dùng: đang giữ / bán 6 giờ **thô → sạch** (đã bỏ lượt bị AI gắn cờ), còn trống, doanh thu đã chốt, ε, cầu bất thường ("giữ giá"); ô "Thử một mức giá" cho biết RevenueGuard cho phép hay chặn và doanh thu trước/sau | `chi_so_doanh_thu` (+ `revenueGuard.js` chạy ở trình duyệt, chỉ để xem) |

### Dữ liệu giá tham chiếu dùng chung

Hai migration `20261204100000_huyen_du_lieu_gia_tham_chieu.sql` và `20261204110000_huyen_bo_sung_gia_tham_chieu.sql` nạp 78 hạng vé (giá gốc, không phải giá phe vé) của 10 concert tại Hà Nội và TP.HCM, mỗi dòng có link nguồn: BLACKPINK Born Pink (2023), Hoàng Thùy Linh Vietnamese Concert (2023), G-DRAGON Übermensch (2025), Mỹ Tâm See The Light Hà Nội (2025, chỉ 2 hạng đầu mút vì nguồn chỉ công bố khoảng giá), Anh Trai Vượt Ngàn Chông Gai 2026 Day 1, BIGBANG XX:COSMOS, Tinh Hà "Say Hi" Đêm 3, Mỹ Tâm See The Light Day 2, Hà Anh Tuấn Circus of Friends, Tùng Dương Bay Về Phía Mặt Trời (2026). `ToChucID = NULL` nên mọi BTC đều dùng được; BTC vẫn thêm tham chiếu riêng ở tab Doanh thu. Sức chứa Hoàng Thùy Linh là ước lượng theo số khán giả một concert khác cùng Nhà thi đấu Phú Thọ (ghi trong migration). Test: `supabase/tests/huyen_du_lieu_gia_tham_chieu.sql`.

Kết quả kNN với dữ liệu này (CSDL local): khu VVIP 4,5 triệu của SUPER CONCERT 2026 (Mỹ Đình, 40.000 chỗ) → P25/P50/P75 = 5 / 10 / 10,5 triệu, tin cậy **Cao**; khu khán đài 800.000 đ → 1 / 1,3 / 1,5 triệu, tin cậy Cao. Sự kiện DEMO 70 chỗ chỉ đạt tin cậy Trung bình vì không có sự kiện tương tự quy mô nhỏ.

### Kịch bản demo Module A/B (khoảng 3 phút, nối tiếp demo chống bot)

1. **Module A, dùng sự kiện lớn** (SUPER CONCERT 2026 hoặc sự kiện có sức chứa hàng chục nghìn ở Hà Nội): tab **Doanh thu** → nhập chi phí cố định (ví dụ 8.000.000.000) → **Lưu và tính**: % vé cần bán để hòa vốn, 3 kịch bản, khu nào đang bán dưới giá hòa vốn, giá thị trường P25/P50/P75 tin cậy Cao.
2. Bấm **Xem nguồn** ở khu VVIP: các concert tương tự (Tinh Hà Say Hi, Tùng Dương, BIGBANG…), mỗi dòng có link bài báo.
3. **Module B, dùng sự kiện DEMO đã chạy bot** (chế độ ≠ Tắt): bấm **Tải lại** ở RevenueGuard: cột "đang giữ" thô cao nhưng sạch thấp; khu bị bot dồn hiện "bất thường: giữ giá" → giá không bị bot đẩy lên.
4. Ô **Thử một mức giá**: chọn khu gần hết chỗ, nhập giá thấp hơn hiện tại → "CHẶN: giảm giá không bù doanh thu"; nhập giá cao hơn ở khu bất thường → "Hệ thống tự GIỮ GIÁ".
