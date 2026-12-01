# Demo Anti-Bot (khoảng 5 phút)

Mục tiêu: cho thấy AI **phát hiện và báo cáo** cụm bot, còn việc **chặn** do luật (giới hạn lượt giữ, OTP). AI không bao giờ tự chặn khách.

## Chuẩn bị (trước buổi demo)

1. Staging đã áp migration `20261202090000` đến `093000` và đã deploy `tinh-gia` (đã làm 01/12).
2. Một sự kiện thử nghiệm có khu **vé đứng** (ví dụ `demo-dinh-gia-dong-khu-dung`, khu `DEMO_STANDING`).
3. Đặt khóa service role trong biến môi trường của terminal (không ghi vào tệp, không commit):
   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
4. **Chưa bật captcha** trên Supabase Auth cho tới khi demo xong (script đăng nhập bot qua API). Bật sau buổi demo.

## Vì sao phải "mở bán lại"

Mô hình chỉ gắn cờ khi tấn công diễn ra **ngay lúc mở bán** (đặc trưng "số giây sau mở bán"). Ngưỡng được chỉnh để bắt nhầm fan tối đa 2%, nên trên sự kiện đã mở bán từ lâu, AI sẽ "không bắt được gì". Cờ `--mo-ban-lai` đặt mốc mở bán của suất về "bây giờ".

## Kịch bản

1. **Bật giám sát.** BTC chọn sự kiện thử nghiệm, chế độ `GIAM_SAT` (hoặc SQL: `select luu_cau_hinh_chong_bot(<SuKienID>, 'GIAM_SAT');`).
2. **Chạy bot** (khoảng 8 tài khoản dùng chung một phiên, giữ rồi bỏ liên tục):
   ```
   node scripts/demo-bot-tan-cong.mjs --su-kien <slug> --khu DEMO_STANDING --mo-ban-lai --bao-cao
   ```
   Cùng lúc, một người thật mua vé bình thường trên web: người này không bị gắn cờ.
3. **Mở báo cáo** (kết quả `--bao-cao` hoặc RPC `bao_cao_chong_bot`): số lượt bị gắn cờ, lý do phổ biến, cụm tài khoản dùng chung phiên. Email luôn được che.
4. **Chuyển sang `BAO_VE`**, chạy lại bot (xem lưu ý bên dưới): lượt giữ vượt giới hạn bị chặn bằng luật ("Không thể giữ ghế lúc này"); lượt rủi ro cao phải nhập OTP lúc thanh toán, bot không có hộp thư thật nên không qua được. Fan thật vẫn mua bình thường.
5. **Giá không bị bot đẩy lên:** bot được loại khỏi số liệu tính giá khi sự kiện không ở `TAT`; khu có cầu bất thường thì hệ thống tự giữ giá.

## Chạy lại

Mỗi tài khoản chỉ được giữ tối đa 6 lượt / 10 phút trong `BAO_VE`. Chạy lại ngay sẽ bị chặn hết, nên **dọn rồi chạy lại** để có số liệu mới:

```
node scripts/demo-bot-tan-cong.mjs --don-dep
```

## Sau buổi demo

- `node scripts/demo-bot-tan-cong.mjs --don-dep` xóa toàn bộ tài khoản `bot..@eventticketing.test`.
- Đặt lại chế độ: `select luu_cau_hinh_chong_bot(<SuKienID>, 'TAT');`
- Bật captcha (Turnstile hoặc hCaptcha) cho đăng ký/đăng nhập.

## Câu nên nói thẳng khi trình bày

- Mô hình học từ dữ liệu tổng hợp, AUC khoảng 0,85; ở ngưỡng chỉ làm phiền 2% fan thì bắt được khoảng 24% bot.
- OTP chỉ là bước gây khó; lớp chặn hiệu quả hơn là captcha ở bước đăng ký/đăng nhập.
- Chấm điểm người dùng là profiling theo Luật BVDLCN 2025: cần chính sách quyền riêng tư, luôn kèm lý do, không tự từ chối dịch vụ.
