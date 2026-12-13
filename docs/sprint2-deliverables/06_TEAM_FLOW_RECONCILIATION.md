# 06 — Đối soát tài liệu Sprint 2 với thay đổi của nhóm (PR #144–#162)

> Tài liệu này ghi lại **những gì đã thay đổi trong mã nguồn sau mốc tài liệu Sprint 2 (01/12/2026)**, ảnh hưởng của từng thay đổi tới sơ đồ/đặc tả, và hành động sửa tài liệu tương ứng. Mục đích: chứng minh bộ tài liệu không còn "sau" mã nguồn, đồng thời chỉ rõ phần nào chưa thể đối soát.

---

## 1. Bối cảnh & phương pháp

- **Mốc cũ của tài liệu:** bộ tài liệu được chốt theo `main` tại PR #110–#140 (56 migration, 26 bảng `public`).
- **Mốc đối soát lần này:** `main` tại PR #162 (09/12/2026), **62 migration**, vẫn **26 bảng `public`**.
- **Nguồn đối chiếu (theo thứ tự ưu tiên khi có xung đột):**
  1. `supabase/migrations/*.sql` — hành vi CSDL thật (trigger, RPC, ràng buộc).
  2. `src/domain/pricingEngine.js`, `src/domain/duongCongBan.js`, `src/domain/pricingServiceCore.js`, `supabase/functions/_shared/chuKyTinhGia.js` — công thức và luồng tính giá thật.
  3. `git log --oneline` — thứ tự PR/commit và ý định thay đổi.
  4. Tài liệu cũ (00–04) — chỉ để biết chỗ nào cần sửa.
- **Cách kiểm:** `ls supabase/migrations/*.sql | wc -l` → 62; đọc trực tiếp từng migration được nhắc tên; đọc hàm engine thay vì suy luận từ tên cột.

---

## 2. Bảng đối soát thay đổi → ảnh hưởng → hành động

| # | Thay đổi của nhóm (PR / migration) | Ảnh hưởng tới tài liệu/sơ đồ của tôi | Hành động đã thực hiện |
|---|---|---|---|
| 1 | **Giới hạn vé: theo đơn → khôi phục cộng dồn theo tài khoản.** `20261203090000_gioi_han_ve_theo_don` (PR #137) đổi sang kiểm tra từng lượt giữ chỗ; `20261203120000_gioi_han_ve_cong_don_tai_khoan` (PR #145) khôi phục: tổng vé `ACTIVE` còn hạn + `CONVERTED` của **một tài khoản trong một sự kiện** ≤ `CAU_HINH_SU_KIEN.SoVeToiDaMoiDon` (1..20, mặc định 4); `chk_giucho_soluong` chỉ còn là trần 1..20 của một dòng chi tiết. | README §3.2 và mô tả ACT/SD-S2-01 trước đây nói "1..20 mỗi đơn, không cộng dồn đa đơn" — sai nghiệp vụ. Doc 03 §7 chỉ có migration #137, thiếu #145. | Sửa `00_README.md` §3.2; viết lại tiêu đề + bước giữ chỗ của ACT-S2-01 và SD-S2-01 trong `02_...md` §2.1/§4.1; thêm dòng `20261203120000` và đánh dấu `20261203090000` "đã bị thay thế" trong `03_...md` §7. |
| 2 | **Tách BTC và người mua.** `20261205090000_tach_btc_va_user_chan_btc_mua_ve` (PR #150): đăng ký cổng BTC tạo `ORGANIZER` ngay, không tạo `ADMIN` từ metadata; trigger trên `GIU_CHO` chặn `ORGANIZER` giữ chỗ/mua vé. | Không đổi sơ đồ B-C-E (không thêm lớp), nhưng đổi điều kiện biên của luồng giữ chỗ và phân quyền đăng ký. | Ghi nhận ở `03_...md` §8 (đã có dòng migration); không vẽ lại sơ đồ vì luồng khán giả không đổi — chỉ thêm một điều kiện chặn phía CSDL. |
| 3 | **Nhịp bán & đường cong mua vé.** `20261208090000_sprint2_nhip_ban_ve` (PR #151 công thức, PR #152 đường cong, PR #153/#154 tài liệu): `lay_nhip_ban` trả nhịp BTC chọn + phân bố vé thật 10 phần; `luu_nhip_ban` ghi `CAU_HINH_SU_KIEN.TuyChonMoRong.nhipBan`; engine dùng `kyVongTheoDuongCong`/`taoDuongCong` thay cho giả định "bán đều". | §4.2 doc 02 còn mô tả công thức cũ kiểu `P0 × (1 + wrΔr + wvΔv + wtΔt)`; §2.2 chưa có đầu vào nhịp bán. | Viết lại khối Mermaid + thêm 5 điểm mô tả công thức trong `02_...md` §4.2; thêm "Nhịp bán (`lay_nhip_ban`)" vào bước tính giá §2.2; thêm dòng migration trong `03_...md` §8. |
| 4 | **Chặn duyệt giá khi khu hết vé.** `20261208150000_chan_duyet_gia_khu_het_ve` (PR #158): thêm `_khu_het_ve(p_khu_vuc_id)` và trigger `trg_chan_duyet_gia_khu_het_ve`, áp cho duyệt tay, duyệt hàng loạt và tự duyệt; lỗi `KHU_HET_VE` (`PT409`) huỷ cả giao dịch duyệt; đề xuất vẫn `PENDING` và tự hết hạn 120 phút. | §2.2, §4.3, §4.5 doc 02 thiếu nhánh chặn; §8 doc 03 thiếu migration cuối (đang ghi 61). | Thêm nhánh "Khu đã hết vé?" vào ACT-S2-02; thêm nhánh `KHU_HET_VE` vào SD-S2-03; thêm bước `_khu_het_ve` + nhánh rollback vào SD-S2-05 (`02_...md`); bổ sung dòng migration và sửa 61 → 62 trong `03_...md` §8. |
| 5 | **Danh sách đề xuất không bị cắt khi lịch sử > 1000 dòng.** PR #155: truy vấn `DE_XUAT_GIA` thêm `.order('DeXuatID', {ascending:false})` vì PostgREST trả tối đa 1000 dòng không sắp xếp, khiến đề xuất đang chờ bị rơi khỏi kết quả. | Không đổi mô hình dữ liệu hay sơ đồ tuần tự; đây là chi tiết truy vấn phía client. | Không sửa sơ đồ; ghi nhận tại đây. Nếu cần giải thích trong báo cáo, dùng đúng ý: "sắp xếp mới nhất trước để không bị giới hạn 1000 dòng của PostgREST cắt mất đề xuất PENDING". |
| 6 | **Báo cáo anti-bot: chuẩn hoá lý do và số lượt.** PR #162: `chuanHoaBaoCao` chạy lại được trên kết quả đã chuẩn hoá, nên `lyDoPhoBien` (mảng) không còn bị `Object.entries` biến thành khoá `0,1,2`; lý do từng lượt và `soKhuCauBatThuong` được giữ. | Thuộc `04_SPRINT2_ANTIBOT_AI.md` — **ngoài phạm vi sửa của lần này**. | Ghi nhận tại đây để người phụ trách 04 cập nhật; không sửa 04. |
| 7 | **Ẩn giá ở khu đã hết vé.** PR #157: `TicketTiersSection`/`StadiumOverview` không hiện giá khu hết vé, chỉ báo biến động; engine trả `skipReasons = ['HET_VE']` khi `đã bán + đang giữ ≥ TongSoGhe`. PR #158: ẩn giá trên sơ đồ Super Concert, xét hết vé trên số liệu gốc trước khi chống bot loại lượt giữ đáng ngờ. | §4.2 doc 02 (engine) chưa nêu nhánh `HET_VE`; README mô tả SD-S2-03/ACT-S2-02 chưa nhắc. | Ghi nhận ở bảng này; hành vi `HET_VE` đã được phản ánh gián tiếp qua nhánh chặn duyệt ở §2.2/§4.5 doc 02 (cùng điều kiện "đã bán + đang giữ ≥ sức chứa"). |
| 8 | **Anti-Bot AI & RevenueGuard.** PR #130–#140, migrations `20261202090000`–`20261202093000`, `20261204090000`, dữ liệu mồi `20261204100000`/`20261204110000`. | Doc 03 §7 trước đây ghi "56 migration" cho mốc này và thiếu 2 migration dữ liệu `GIA_THAM_CHIEU`. | Sửa câu tổng kết §7 (nêu rõ mốc 59 migration lúc `20261204090000`, tổng hiện tại 62); thêm dòng 2 migration dữ liệu mồi. |
| 9 | **Số migration & phạm vi PR.** 62 file `.sql`; `git log` tới PR #162. | README trước đây ghi "56 migration", "PR #110–#140"; doc 03 ghi "56". | Sửa `00_README.md` dòng đối chiếu; sửa `03_...md` header; đổi tên file 03 thành `..._26_TABLES.md` và cập nhật liên kết. |

---

## 3. Còn lệch / rủi ro (cần quyết định hoặc nằm ngoài phạm vi)

1. ~~**Ảnh sơ đồ chưa được sinh lại.**~~ **Đã xử lý (09/12):** pipeline ảnh đã được chạy lại — ERD đổi tên thành `erd_full_26_tables.{png,svg}`, header ghi đúng 62 migrations; `act_s2_02_dynamic_pricing_guard` có thêm nhánh `_khu_het_ve` và đầu vào "Nhịp bán (`lay_nhip_ban`)"; `sd_s2_05_scheduler_auto_approve_experiment` có thêm bước `_khu_het_ve` + khung `alt` rollback. Ảnh cũ `erd_full_21_tables.*` đã bị xóa và mọi liên kết trong tài liệu đã trỏ tên mới.
2. **pgTAP nằm trong schema `public`.** Extension pgTAP tạo hai view `tap_funky` và `pg_all_foreign_keys` trong `public`, nên bất kỳ truy vấn đếm "bảng trong public" đều ra 28 thay vì 26. Đã thêm ghi chú ở `03_...md` §3; script `docs/sprint2-supabase/fingerprint-cau-truc.sql` cũng đã loại các dòng này. **Chưa quyết định** có nên chuyển pgTAP sang schema riêng (`extensions`) để lược đồ `public` sạch tuyệt đối — việc này ảnh hưởng mọi test hiện có.
3. **Mã lỗi của `KHU_HET_VE` là `PT409`, không phải `22023`.** Migration dùng `RAISE EXCEPTION 'KHU_HET_VE' USING ERRCODE='PT409'`; client phân biệt bằng cặp `(code='PT409', message='KHU_HET_VE')` trong `pricingServiceCore.js`. Tài liệu đã ghi đúng `PT409`. Cần lưu ý `PT409` cũng là mã xung đột giá đồng thời, nên khi đọc log phải xem cả message.
4. **`01_SPRINT2_REQUIREMENTS_AND_TRACEABILITY.md` và `04_SPRINT2_ANTIBOT_AI.md`.** Doc 01: câu "1..20, bỏ cộng dồn đa đơn (PR #137)" và `UC-T2-02` **đã được sửa (09/12)** sang ngữ nghĩa cộng dồn; ký hiệu `u_exp` chỉ còn ở dòng mô tả kết quả RPC `lay_so_lieu_dinh_gia`, nên đọc kèm `duongCongBan.js` để hiểu. Doc 04: đã thêm ghi chú cập nhật PR #162 ở đầu tài liệu.
5. **Bốn phân bố nhịp bán mẫu là giả định của nhóm**, không phải số đo (ghi chú trong `src/domain/duongCongBan.js`). Phần trộn với dữ liệu thật (`HE_SO_HOC`, trọng số `soVe/(soVe+200)`) chỉ có ý nghĩa khi tổ chức đã có suất đóng bán; nếu chưa, engine vẫn chạy bằng phân bố mẫu. Tài liệu mô tả đúng cơ chế nhưng **không nên trình bày là đã hiệu chuẩn bằng dữ liệu thật**.
6. **Cầu mua vé trong mô phỏng vẫn là giả định**, chưa kiểm bằng dữ liệu bán vé thật — giữ nguyên cảnh báo đã có ở README §3.4.

---

## 4. Kết luận — tài liệu nào là nguồn chuẩn cho luồng nào

| Luồng / chủ đề | Nguồn chuẩn | Ghi chú |
|---|---|---|
| Lược đồ bảng, cột, trigger, migration | `03_SPRINT2_DATABASE_DESIGN_26_TABLES.md` + `supabase/migrations/*.sql` | Khi lệch, migration thắng. |
| Hành vi luồng (giữ chỗ, OTP, duyệt giá, tự duyệt, realtime) | `02_SPRINT2_ANALYSIS_AND_SYSTEM_DESIGN.md` (Mermaid) | Ảnh PNG/SVG chỉ là bản render; Mermaid trong file là bản có thể kiểm soát phiên bản. |
| Công thức giá & tham số | `src/domain/pricingEngine.js` (+ `_shared` bản Edge Function) | Tài liệu §4.2 tóm tắt; code là nguồn chuẩn cuối cùng. |
| Nhịp bán / đường cong mua vé | `src/domain/duongCongBan.js` + RPC `lay_nhip_ban` | Phân bố mẫu là giả định; phần học từ đơn thật phụ thuộc dữ liệu tổ chức. |
| Chấm điểm anti-bot & RevenueGuard | `04_SPRINT2_ANTIBOT_AI.md` (cần cập nhật PR #162) | Ngoài phạm vi lần này. |
| Truy vết yêu cầu → UC → FR | `01_SPRINT2_REQUIREMENTS_AND_TRACEABILITY.md` (cần cập nhật mục UC-T2-02) | Ngoài phạm vi lần này. |
| Số bảng / số migration hiện tại | `00_README.md` dòng "Đối chiếu mã nguồn" | 26 bảng nghiệp vụ + 1 bảng hạ tầng; 62 migration. |
