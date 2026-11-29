// Edge Function tinh-gia: bộ lập lịch phía máy chủ của Dynamic Pricing.
// Được gọi (1) mỗi phút bởi pg_cron và (2) ngay sau mỗi lần thanh toán thành công (trigger trên GIU_CHO), qua pg_net.
// Xác thực bằng tiêu đề x-cron-secret (biến môi trường CRON_SECRET), không dùng JWT người dùng.
// @ts-nocheck: chạy trên Deno, không thuộc tsc của giao diện.
import {createClient} from 'npm:@supabase/supabase-js@2';
import {chayChuKyTinhGia} from '../_shared/chuKyTinhGia.js';

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) {
    return new Response(JSON.stringify({loi: 'Không có quyền'}), {status: 401, headers: {'content-type': 'application/json'}});
  }
  let suKienId: number | null = null;
  try {
    const body = await req.json();
    suKienId = Number.isInteger(body?.suKienId) ? body.suKienId : null;
  } catch {
    // không có thân yêu cầu: tính mọi sự kiện
  }
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: {persistSession: false, autoRefreshToken: false},
  });
  try {
    const kq = await chayChuKyTinhGia(client, {suKienId});
    return new Response(JSON.stringify({ok: true, ...kq}), {headers: {'content-type': 'application/json'}});
  } catch (e) {
    return new Response(JSON.stringify({ok: false, loi: String(e?.message ?? e)}), {status: 500, headers: {'content-type': 'application/json'}});
  }
});
