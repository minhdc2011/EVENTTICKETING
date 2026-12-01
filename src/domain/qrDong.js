// Huyền / Idea 5: sinh mã QR động phía client (chạy cả khi offline).
// Cùng công thức với SQL public._chu_ky_qr: HMAC-SHA256(khoa, "VeID.PhienBan.CuaSo") → 20 ký tự hex đầu.
// Khoá lấy một lần qua RPC lay_khoa_qr (gắn với 1 thiết bị); mỗi 30 giây ra mã mới,
// nên ảnh chụp màn hình hết hạn sau ≤ 60 giây (cổng chấp nhận lệch ±1 cửa sổ).

export const QR_STEP_SECONDS = 30;
export const QR_PREFIX = 'ET1';

export function qrWindowAt(epochMs) {
  return Math.floor(epochMs / 1000 / QR_STEP_SECONDS);
}

export function secondsUntilRotate(epochMs) {
  const s = epochMs / 1000;
  return Math.ceil(QR_STEP_SECONDS - (s % QR_STEP_SECONDS));
}

function base64ToBytes(b64) {
  const clean = String(b64).replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(clean, 'base64'));
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function signQrWindow({ veId, phienBan, keyBase64, window }) {
  if (!veId || !Number.isInteger(phienBan) || phienBan < 1 || !Number.isInteger(window)) {
    throw new TypeError('QR_THAM_SO_KHONG_HOP_LE');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('KHONG_CO_WEB_CRYPTO');
  const key = await subtle.importKey('raw', base64ToBytes(keyBase64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const msg = new TextEncoder().encode(`${veId}.${phienBan}.${window}`);
  return toHex(await subtle.sign('HMAC', key, msg)).slice(0, 20);
}

/** Mã đưa vào ảnh QR. `nowMs` để test; app truyền Date.now() (đồng hồ máy, lệch ≤ 30s vẫn qua cổng). */
export async function makeQrToken({ veId, phienBan, keyBase64, nowMs = Date.now() }) {
  const window = qrWindowAt(nowMs);
  const mac = await signQrWindow({ veId, phienBan, keyBase64, window });
  return `${QR_PREFIX}.${veId}.${phienBan}.${window}.${mac}`;
}

export function parseQrToken(token) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 5 || parts[0] !== QR_PREFIX) return null;
  const [, veId, phien, window, mac] = parts;
  if (!/^[0-9a-f-]{36}$/.test(veId) || !/^\d+$/.test(phien) || !/^\d+$/.test(window) || !/^[0-9a-f]{20}$/.test(mac)) return null;
  return { veId, phienBan: Number(phien), window: Number(window), mac };
}
