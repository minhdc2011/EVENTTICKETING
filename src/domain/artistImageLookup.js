import {resolveCuratedArtistImage} from './curatedMedia.js';

/**
 * Tự tìm ảnh nghệ sĩ theo tên.
 * Thứ tự: ảnh có sẵn trong kho của EventTicketing, rồi Wikipedia tiếng Việt, rồi Wikipedia tiếng Anh.
 * Chỉ nhận kết quả khi tiêu đề trang chứa đúng tên đã nhập, để không gán nhầm ảnh người khác;
 * không chắc thì trả null và BTC tự nhập đường dẫn ảnh.
 */

/** Bỏ dấu, hạ chữ thường, bỏ ký tự không phải chữ hoặc số. */
export function normalizeArtistName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Từ khóa cho biết trang nói về một nghệ sĩ biểu diễn, không phải cờ, địa danh hay họ tên chung chung. */
const PERFORMER_HINT = /(ca sĩ|ca sỹ|nhạc sĩ|nhạc sỹ|nghệ sĩ|diễn viên|rapper|nhà soạn nhạc|ban nhạc|nhóm nhạc|dj|singer|songwriter|musician|rapper|actor|actress|band|record producer|composer)/i;
const SEARCH_HINT = {vi: 'ca sĩ', en: 'singer'};

export function buildWikiSearchUrl(lang, name) {
  const hint = SEARCH_HINT[lang] ?? '';
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrsearch: `${String(name).trim()} ${hint}`.trim(),
    gsrlimit: '6',
    prop: 'pageimages|extracts',
    piprop: 'thumbnail',
    pithumbsize: '480',
    exintro: '1',
    explaintext: '1',
    exsentences: '2',
    exlimit: 'max',
  });
  return `https://${lang}.wikipedia.org/w/api.php?${params.toString()}`;
}

/**
 * Chọn ảnh tốt nhất từ phản hồi MediaWiki: tiêu đề phải khớp tên (bỏ dấu), ưu tiên tiêu đề trùng hẳn, sau đó thứ hạng tìm kiếm.
 * @returns {{imageUrl: string, title: string} | null}
 */
export function pickBestWikiImage(json, name) {
  const want = normalizeArtistName(name);
  if (!want) return null;
  const pages = Object.values(json?.query?.pages ?? {});
  const candidates = pages
    .filter((p) => p?.thumbnail?.source && typeof p.title === 'string')
    // Phần giới thiệu phải nói về người biểu diễn: loại trang cờ, họ tên chung, địa danh trùng tên.
    .filter((p) => PERFORMER_HINT.test(`${p.title} ${p.extract ?? ''}`))
    .map((p) => ({p, title: normalizeArtistName(p.title)}))
    .filter(({title}) => title === want || title.startsWith(want) || (want.length >= 5 && title.includes(want)))
    .sort((a, b) => (b.title === want) - (a.title === want) || (a.p.index ?? 99) - (b.p.index ?? 99));
  if (!candidates.length) return null;
  const best = candidates[0].p;
  const src = String(best.thumbnail.source).replace(/^http:\/\//i, 'https://');
  return /^https:\/\//i.test(src) ? {imageUrl: src, title: best.title} : null;
}

/**
 * @param {string} name tên nghệ danh
 * @param {{fetchImpl?: typeof fetch, langs?: string[], timeoutMs?: number}} [options]
 * @returns {Promise<{imageUrl: string, title: string, source: string} | null>}
 */
export async function findArtistImage(name, options = {}) {
  const clean = String(name ?? '').trim();
  if (clean.length < 2) return null;
  const curated = resolveCuratedArtistImage(clean);
  if (curated) return {imageUrl: curated, title: clean, source: 'EventTicketing'};
  const doFetch = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) return null;
  for (const lang of options.langs ?? ['vi', 'en']) {
    try {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), options.timeoutMs ?? 6000) : null;
      let res;
      try {
        res = await doFetch(buildWikiSearchUrl(lang, clean), controller ? {signal: controller.signal} : undefined);
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (!res || !res.ok) continue;
      const hit = pickBestWikiImage(await res.json(), clean);
      if (hit) return {imageUrl: hit.imageUrl, title: hit.title, source: `Wikipedia (${lang})`};
    } catch {
      // Mạng lỗi hoặc quá hạn: thử ngôn ngữ kế tiếp, cuối cùng trả null.
    }
  }
  return null;
}
