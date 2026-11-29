/**
 * Địa chỉ riêng cho trang giá động của một sự kiện: giữ nguyên đường dẫn hiện tại, chỉ thêm ?gia=<mã sự kiện>.
 * Nhờ vậy nút Quay lại của trình duyệt đóng trang giá động và có thể dán đường dẫn để mở thẳng.
 */

/** Mã sự kiện trong ?gia=…; null nếu thiếu hoặc không phải số nguyên dương. */
export function docMaGiaTuSearch(search) {
  const raw = new URLSearchParams(typeof search === 'string' ? search : '').get('gia');
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Search mới có (hoặc không còn) ?gia, giữ các tham số khác; trả chuỗi bắt đầu bằng "?" hoặc rỗng. */
export function taoSearchGia(search, maSuKien) {
  const p = new URLSearchParams(typeof search === 'string' ? search : '');
  if (Number.isSafeInteger(maSuKien) && maSuKien > 0) p.set('gia', String(maSuKien));
  else p.delete('gia');
  const s = p.toString();
  return s ? `?${s}` : '';
}
