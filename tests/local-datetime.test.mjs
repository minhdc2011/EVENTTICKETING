import assert from 'node:assert/strict';
import test from 'node:test';
import {toLocalInput} from '../src/domain/localDateTime.js';

const p = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;

test('chuỗi có múi giờ được đổi sang giờ địa phương của trình duyệt', () => {
  const iso = '2026-12-31T12:00:00.000Z';
  assert.equal(toLocalInput(iso), local(new Date(iso)));
  const off = '2026-12-31T19:00:00+07:00';
  assert.equal(toLocalInput(off), local(new Date(off)));
});

test('chuỗi chưa có múi giờ giữ nguyên, vòng lưu rồi đọc lại không lệch giờ', () => {
  assert.equal(toLocalInput('2026-12-31T19:00'), '2026-12-31T19:00');
  const saved = new Date('2026-12-31T19:00').toISOString();
  assert.equal(toLocalInput(saved), '2026-12-31T19:00');
});

test('giá trị rỗng hoặc không hợp lệ không ném lỗi', () => {
  assert.equal(toLocalInput(''), '');
  assert.equal(toLocalInput(null), '');
  assert.equal(toLocalInput('Zxx'), 'Zxx');
});
