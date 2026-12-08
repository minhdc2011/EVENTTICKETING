import assert from 'node:assert/strict';
import test from 'node:test';

import {giaiThichYeuTo} from '../src/domain/priceInsight.js';
import {tomTatDeXuat} from '../src/domain/proposalSummary.js';

const yt = (ma, huong) => ({ma, huong, nhan: '', delta: 0, giaiThich: ''});

test('giảm giá vì ế: nói bằng lời thường, bỏ yếu tố không đẩy giá', () => {
  const kq = tomTatDeXuat({
    giaHienHanh: 4_500_000, giaDeXuat: 4_110_000, r: 0, tocDoThucTe: 0, tRem: 69.25,
    yeuTo: [yt('LAP_DAY', 'GIU'), yt('TOC_DO', 'GIAM'), yt('THOI_GIAN', 'GIAM')],
  });
  assert.equal(kq.tieuDe, 'Gợi ý giảm giá');
  assert.deepEqual(kq.lyDo, ['Mấy giờ gần đây không ai mua.', 'Còn khoảng 3 ngày tới giờ diễn mà vé còn nhiều.']);
});

test('giá tăng trong khi tín hiệu đều âm: không đưa lý do ngược chiều', () => {
  const kq = tomTatDeXuat({giaHienHanh: 1_650_000, giaDeXuat: 1_810_000, r: 0, tocDoThucTe: 0, tRem: 70, yeuTo: [yt('TOC_DO', 'GIAM')]});
  assert.equal(kq.tieuDe, 'Gợi ý tăng giá');
  assert.deepEqual(kq.lyDo, ['Giá đang bán thấp hơn mức phù hợp với tình hình bán, nên nâng dần lên.']);
});

test('trọng số 0: câu giải thích không nói yếu tố đó đang kéo giá', () => {
  const {yeuTo} = giaiThichYeuTo({r: 0, u: 0, tRem: 69, giaGoc: 100, giaSan: 70, giaTran: 150, trongSoLapDay: 0});
  assert.match(yeuTo[0].giaiThich, /không ảnh hưởng tới giá/);
});
