export function resolveAssetUrl(url?: string | null): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  // Đã có tiền tố base (đường dẫn đã được xử lý một lần) thì giữ nguyên, tránh lặp /EVENTTICKETING/EVENTTICKETING.
  if (baseUrl !== '' && (url === baseUrl || url.startsWith(`${baseUrl}/`))) return url;
  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return `${baseUrl}${cleanPath}`;
}
