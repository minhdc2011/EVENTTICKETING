import assert from 'node:assert/strict';
import test from 'node:test';

import {docMaGiaTuSearch, taoSearchGia} from '../src/domain/pricingUrl.js';

test('docMaGiaTuSearch chỉ nhận số nguyên dương', () => {
  assert.equal(docMaGiaTuSearch('?gia=14'), 14);
  assert.equal(docMaGiaTuSearch('?a=1&gia=7&b=2'), 7);
  for (const bad of ['', '?gia=', '?gia=0', '?gia=-3', '?gia=1.5', '?gia=abc', '?gia=1e3', '?x=1', undefined, null, 5]) {
    assert.equal(docMaGiaTuSearch(bad), null, String(bad));
  }
  assert.equal(docMaGiaTuSearch('?gia=99999999999999999999'), null);
});

test('taoSearchGia thêm, đổi hoặc bỏ ?gia và giữ tham số khác', () => {
  assert.equal(taoSearchGia('', 14), '?gia=14');
  assert.equal(taoSearchGia('?a=1', 14), '?a=1&gia=14');
  assert.equal(taoSearchGia('?gia=3&a=1', 14), '?gia=14&a=1');
  assert.equal(taoSearchGia('?gia=3', null), '');
  assert.equal(taoSearchGia('?gia=3&a=1', null), '?a=1');
  assert.equal(taoSearchGia('?a=1', undefined), '?a=1');
  assert.equal(taoSearchGia('?a=1', 0), '?a=1');
});
