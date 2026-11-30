/**
 * Giá trị cho <input type="datetime-local"> (dạng YYYY-MM-DDTHH:mm theo giờ của trình duyệt).
 * Chuỗi có múi giờ (Z hoặc +07:00, ví dụ từ CSDL) được đổi sang giờ địa phương; chuỗi chưa có múi giờ
 * (đang nhập dở) giữ nguyên. Khi lưu, new Date("YYYY-MM-DDTHH:mm") hiểu là giờ địa phương nên vòng đổi khớp nhau.
 */
export function toLocalInput(value) {
  if (typeof value !== 'string' || value === '') return '';
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(value)) return value.slice(0, 16);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 16);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
