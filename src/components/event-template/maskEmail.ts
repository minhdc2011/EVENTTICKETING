/** Che bớt địa chỉ email khi hiển thị (giữ ký tự đầu của phần tên và toàn bộ tên miền). */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return email;
  const name = email.slice(0, at);
  return `${name[0]}${'*'.repeat(Math.max(2, Math.min(name.length - 1, 6)))}${email.slice(at)}`;
}
