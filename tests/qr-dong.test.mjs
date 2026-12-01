import test from 'node:test';
import assert from 'node:assert/strict';
import { makeQrToken, parseQrToken, qrWindowAt, secondsUntilRotate, signQrWindow } from '../src/domain/qrDong.js';

const VE = '11111111-2222-4333-8444-555555555555';
const KEY = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';

test('chữ ký JS khớp từng ký tự với SQL public._chu_ky_qr (giá trị lấy từ Postgres)', async () => {
  assert.equal(await signQrWindow({ veId: VE, phienBan: 3, keyBase64: KEY, window: 58800000 }), '96e49b27f0792a7b1081');
});

test('mã đổi sau mỗi 30 giây, giữ nguyên trong cùng cửa sổ', async () => {
  const t0 = 58800000 * 30_000;
  const a = await makeQrToken({ veId: VE, phienBan: 1, keyBase64: KEY, nowMs: t0 + 1_000 });
  const b = await makeQrToken({ veId: VE, phienBan: 1, keyBase64: KEY, nowMs: t0 + 29_000 });
  const c = await makeQrToken({ veId: VE, phienBan: 1, keyBase64: KEY, nowMs: t0 + 31_000 });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(qrWindowAt(t0 + 31_000), 58800001);
  assert.equal(secondsUntilRotate(t0 + 1_000), 29);
});

test('đổi phiên bản khoá (sau chuyển nhượng) cho ra mã khác', async () => {
  const a = await makeQrToken({ veId: VE, phienBan: 1, keyBase64: KEY, nowMs: 0 });
  const b = await makeQrToken({ veId: VE, phienBan: 2, keyBase64: KEY, nowMs: 0 });
  assert.notEqual(a.split('.')[4], b.split('.')[4]);
});

test('parseQrToken nhận đúng định dạng, từ chối rác', async () => {
  const tok = await makeQrToken({ veId: VE, phienBan: 2, keyBase64: KEY, nowMs: 90_000 });
  assert.deepEqual(parseQrToken(tok), { veId: VE, phienBan: 2, window: 3, mac: tok.split('.')[4] });
  for (const bad of ['', 'ET1.x.1.1.abc', 'ET2.' + tok.slice(4), null]) assert.equal(parseQrToken(bad), null);
});

test('tham số sai thì ném lỗi, không sinh mã rỗng', async () => {
  await assert.rejects(signQrWindow({ veId: VE, phienBan: 0, keyBase64: KEY, window: 1 }), /QR_THAM_SO_KHONG_HOP_LE/);
});
