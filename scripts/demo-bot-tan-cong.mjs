#!/usr/bin/env node
/**
 * Demo Anti-Bot (UC-T2-04, UC-BTC-08): mô phỏng một cụm tài khoản bot dùng chung MỘT phiên trình duyệt, giữ chỗ rồi bỏ
 * liên tục ngay lúc mở bán. Đi đúng đường của khán giả (tao_giu_cho_theo_suat, huy_giu_cho), không đụng bảng trực tiếp.
 *
 *   # 1) Tạo/đặt lại bot (cần khóa service role, chỉ đặt trong biến môi trường, không commit)
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   node scripts/demo-bot-tan-cong.mjs --su-kien <slug> --khu <MA_KHU_DUNG> [--so-bot 8] [--so-vong 8] [--mo-ban-lai] [--giu-lai] [--bao-cao]
 *
 *   # 2) Sau demo: xóa tài khoản bot
 *   node scripts/demo-bot-tan-cong.mjs --don-dep
 *
 * Bot dùng email bot01@eventticketing.test... (KHÔNG dùng @demo.vn vì @demo.vn được miễn OTP). Mật khẩu bot sinh ngẫu
 * nhiên mỗi lần chạy, không in ra, không lưu. --mo-ban-lai đặt lại mốc mở bán của sự kiện về "bây giờ" (mô hình chỉ gắn
 * cờ khi tấn công ngay lúc mở bán). --giu-lai: mỗi bot KHÔNG hủy lượt giữ thành công cuối cùng, để vé còn ở trạng thái
 * ACTIVE (hết hạn sau khoảng 5 phút) — Module B chỉ đếm lượt giữ đang ACTIVE, nên cần cờ này để tab Doanh thu thấy
 * "Đang giữ thô → sạch" và khu "cầu bất thường". --bao-cao đăng nhập BTC demo (mật khẩu từ src/config/demoAccounts.ts) để in báo cáo.
 * Chỉ chạy trên project demo/thử nghiệm.
 */
import {createClient} from '@supabase/supabase-js';
import {randomBytes, randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';

const DUOI_EMAIL = '@eventticketing.test';
const arg = (ten, macDinh) => {
  const i = process.argv.indexOf(`--${ten}`);
  return i >= 0 && !process.argv[i + 1]?.startsWith('--') ? process.argv[i + 1] : macDinh;
};
const co = (ten) => process.argv.includes(`--${ten}`);

const {SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: serviceKey} = process.env;
const donDep = co('don-dep');
for (const [k, v] of Object.entries({SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: serviceKey})) {
  if (!v) { console.error(`Missing environment variable: ${k}`); process.exit(2); }
}
const opts = {auth: {persistSession: false, autoRefreshToken: false}};
const admin = createClient(url, serviceKey, opts);
const must = ({data, error}, what) => { if (error) throw new Error(`${what}: ${error.code ?? ''} ${error.message}`); return data; };

async function layBot() {
  const out = [];
  for (let page = 1; ; page += 1) {
    const {data, error} = await admin.auth.admin.listUsers({page, perPage: 1000});
    if (error) throw new Error(`listUsers: ${error.message}`);
    out.push(...data.users.filter((u) => u.email?.endsWith(DUOI_EMAIL)));
    if (data.users.length < 1000) return out;
  }
}

if (donDep) {
  const ds = await layBot();
  const bao = {daXoa: 0, khongXoaDuoc: []};
  for (const u of ds) {
    const {error} = await admin.auth.admin.deleteUser(u.id);
    if (error) bao.khongXoaDuoc.push(`${u.email}: ${error.message}`);
    else bao.daXoa += 1;
  }
  console.log(JSON.stringify(bao, null, 2));
  process.exit(bao.khongXoaDuoc.length ? 1 : 0);
}

const suKienSlug = arg('su-kien');
const khu = arg('khu');
const soBot = Math.min(20, Math.max(2, Number(arg('so-bot', '8'))));
const soVong = Math.min(20, Math.max(1, Number(arg('so-vong', '8'))));
const giuLai = co('giu-lai');
if (!suKienSlug || !khu) { console.error('Cần --su-kien <slug> và --khu <mã khu đứng>'); process.exit(2); }

const suKien = must(await admin.from('SU_KIEN').select('SuKienID').eq('Slug', suKienSlug).limit(1), 'tìm sự kiện');
if (!suKien.length) throw new Error(`Không thấy sự kiện ${suKienSlug}`);
const suKienId = suKien[0].SuKienID;
const suat = must(await admin.from('SUAT_DIEN').select('SuatDienID').eq('SuKienID', suKienId).order('SuatDienID').limit(1), 'tìm suất');
if (!suat.length) throw new Error('Sự kiện chưa có suất');
const suatId = suat[0].SuatDienID;

// Một phiên trình duyệt dùng chung cho cả cụm bot: đặc trưng "nhiều tài khoản cùng phiên".
const phien = randomUUID();
const matKhau = randomBytes(18).toString('base64url');
const bot = [];
for (let i = 1; i <= soBot; i += 1) {
  const email = `bot${String(i).padStart(2, '0')}${DUOI_EMAIL}`;
  const {error} = await admin.auth.admin.createUser({email, password: matKhau, email_confirm: true});
  if (error) {
    if (!/already|exists|registered/i.test(error.message)) throw new Error(`createUser(${email}): ${error.message}`);
    const u = (await layBot()).find((x) => x.email === email);
    if (!u) throw new Error(`Không tìm thấy ${email}`);
    must(await admin.auth.admin.updateUserById(u.id, {password: matKhau, email_confirm: true}), `updateUser(${email})`);
  }
  bot.push(email);
}

const bao = {suKienId, khu, soBot, soVong, giuDuoc: 0, biChan: 0, loiKhac: 0, lyDoBiChan: {}, dangGiuLai: 0};

// Đăng nhập cả cụm trước, rồi mới đặt mốc mở bán: lượt giữ đầu tiên rơi đúng vào những giây đầu mở bán.
const clients = [];
for (const email of bot) {
  const client = createClient(url, anon, opts);
  must(await client.auth.signInWithPassword({email, password: matKhau}), `đăng nhập ${email}`);
  clients.push(client);
}

if (co('mo-ban-lai')) {
  const bayGio = new Date().toISOString();
  must(await admin.from('SUAT_DIEN').update({ThoiGianMoBanVe: bayGio}).eq('SuatDienID', suatId), 'đặt mốc mở bán (suất)');
  console.error(`Đã đặt mốc mở bán của suất ${suatId} về ${bayGio}`);
}

// Cả cụm tấn công CÙNG LÚC (như bot thật): các vòng của một bot nối tiếp nhau, các bot chạy song song.
// Chạy lần lượt từng bot thì bot sau giữ chỗ muộn vài chục giây sau mở bán và các lượt đầu chưa thấy
// "nhiều tài khoản cùng phiên", nên gần như không lượt nào vượt ngưỡng gắn cờ.
async function chayBot(client) {
  let giuCuoi = null; // --giu-lai: lượt giữ thành công gần nhất, chưa hủy
  for (let v = 0; v < soVong; v += 1) {
    const {data, error} = await client.rpc('tao_giu_cho_theo_suat', {
      p_suat_dien_id: suatId,
      p_phien_id: phien,
      p_items: [{ticketCode: `${khu.slice(0, 13)}-${randomUUID().slice(0, 8)}`, zoneCode: khu, quantity: 1}],
    });
    if (error) {
      const msg = String(error.message);
      if (/GIU_CHO_QUA_NHANH|CHONG_BOT/i.test(`${error.code} ${msg}`)) {
        bao.biChan += 1;
        bao.lyDoBiChan[msg.slice(0, 80)] = (bao.lyDoBiChan[msg.slice(0, 80)] ?? 0) + 1;
      } else {
        bao.loiKhac += 1;
        bao.lyDoBiChan[`lỗi: ${msg.slice(0, 80)}`] = (bao.lyDoBiChan[`lỗi: ${msg.slice(0, 80)}`] ?? 0) + 1;
      }
      continue;
    }
    bao.giuDuoc += 1;
    const holdId = data?.holdId ?? data?.giuChoId ?? data?.id;
    if (!holdId) continue;
    // Giữ rồi bỏ: đặc trưng "tỉ lệ giữ rồi bỏ" và "số lượt giữ 24h" của bot. Với --giu-lai, lượt vừa giữ được để lại,
    // lượt trước đó mới bị hủy, nên cuối vòng mỗi bot còn đúng một lượt ACTIVE (kể cả khi các vòng cuối bị BAO_VE chặn).
    if (giuLai) {
      if (giuCuoi) await client.rpc('huy_giu_cho', {p_giu_cho_id: giuCuoi, p_phien_id: phien});
      giuCuoi = holdId;
    } else {
      await client.rpc('huy_giu_cho', {p_giu_cho_id: holdId, p_phien_id: phien});
    }
  }
  if (giuCuoi) bao.dangGiuLai += 1;
}
await Promise.all(clients.map(chayBot));
if (giuLai) {
  bao.ghiChu = `${bao.dangGiuLai} vé đang bị bot giữ, hết hạn sau khoảng 5 phút: mở tab Doanh thu → RevenueGuard → Tải lại ngay.`;
}

if (co('bao-cao')) {
  const src = readFileSync(new URL('../src/config/demoAccounts.ts', import.meta.url), 'utf8');
  const matKhauBtc = src.match(/DEMO_PASSWORD = '([^']+)'/)?.[1];
  const btc = src.match(/DEMO_ORGANIZER = \{email: '([^']+)'/)?.[1];
  if (matKhauBtc && btc) {
    const c = createClient(url, anon, opts);
    must(await c.auth.signInWithPassword({email: btc, password: matKhauBtc}), 'đăng nhập BTC');
    const r = must(await c.rpc('bao_cao_chong_bot', {p_su_kien_id: suKienId}), 'bao_cao_chong_bot');
    bao.baoCao = {
      cheDo: r.cheDo, soLuotDaCham: r.soLuotDaCham, soLuotBiGanCo: r.soLuotBiGanCo,
      lyDoPhoBien: r.lyDoPhoBien, cumTaiKhoanCungPhien: r.cumTaiKhoanCungPhien, khuCauBatThuong: r.khuCauBatThuong,
    };
  }
}
console.log(JSON.stringify(bao, null, 2));
