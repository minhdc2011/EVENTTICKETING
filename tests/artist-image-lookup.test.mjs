import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeArtistName, buildWikiSearchUrl, pickBestWikiImage, findArtistImage} from '../src/domain/artistImageLookup.js';

const page = (title, src, index, extract = 'Là một ca sĩ, nhạc sĩ người Việt Nam.') => ({title, index, extract, thumbnail: {source: src}});
const wiki = (...pages) => ({query: {pages: Object.fromEntries(pages.map((p, i) => [String(i + 1), p]))}});
const okFetch = (byHost) => async (url) => {
  const host = new URL(url).host;
  const body = byHost[host];
  return {ok: body !== undefined, json: async () => body};
};

test('normalizeArtistName bỏ dấu, đ và ký tự lạ', () => {
  assert.equal(normalizeArtistName('Hà Anh Tuấn'), 'haanhtuan');
  assert.equal(normalizeArtistName('  Đen Vâu '), 'denvau');
  assert.equal(normalizeArtistName('Sơn Tùng M-TP'), 'sontungmtp');
  assert.equal(normalizeArtistName(null), '');
});

test('buildWikiSearchUrl dùng origin=* và tên đã mã hóa', () => {
  const u = new URL(buildWikiSearchUrl('vi', 'Hà Anh Tuấn'));
  assert.equal(u.host, 'vi.wikipedia.org');
  assert.equal(u.searchParams.get('origin'), '*');
  assert.equal(u.searchParams.get('gsrsearch'), 'Hà Anh Tuấn ca sĩ');
});

test('chọn đúng trang theo tên, không lấy ảnh người khác', () => {
  const json = wiki(page('Soobin Hoàng Sơn', 'https://upload.wikimedia.org/s.jpg', 1), page('Hà Anh Tuấn', 'https://upload.wikimedia.org/h.jpg', 2));
  assert.deepEqual(pickBestWikiImage(json, 'Hà Anh Tuấn'), {imageUrl: 'https://upload.wikimedia.org/h.jpg', title: 'Hà Anh Tuấn'});
  assert.equal(pickBestWikiImage(wiki(page('Soobin Hoàng Sơn', 'https://x/s.jpg', 1)), 'Hà Anh Tuấn'), null);
});

test('loại trang không phải người biểu diễn dù tiêu đề trùng tên (ví dụ cờ, họ tên chung)', () => {
  const flag = page('Vũ', 'https://x/flag.png', 1, 'Vũ là một họ của người Việt, cũng là tên lá cờ truyền thống.');
  assert.equal(pickBestWikiImage(wiki(flag), 'Vũ'), null);
  const singer = page('Vũ (ca sĩ)', 'https://x/vu.png', 2, 'Vũ là một ca sĩ kiêm nhạc sĩ người Việt Nam.');
  assert.equal(pickBestWikiImage(wiki(flag, singer), 'Vũ').imageUrl, 'https://x/vu.png');
});

test('câu tìm kiếm thêm gợi ý nghề để ưu tiên người biểu diễn', () => {
  assert.equal(new URL(buildWikiSearchUrl('vi', 'Vũ')).searchParams.get('gsrsearch'), 'Vũ ca sĩ');
  assert.equal(new URL(buildWikiSearchUrl('en', 'Vu')).searchParams.get('gsrsearch'), 'Vu singer');
});

test('bỏ qua trang không có ảnh và nâng http lên https', () => {
  assert.equal(pickBestWikiImage(wiki({title: 'Hà Anh Tuấn', index: 1}), 'Hà Anh Tuấn'), null);
  const hit = pickBestWikiImage(wiki(page('Hà Anh Tuấn', 'http://upload.wikimedia.org/h.jpg', 1)), 'Hà Anh Tuấn');
  assert.equal(hit.imageUrl, 'https://upload.wikimedia.org/h.jpg');
});

test('ưu tiên tiêu đề trùng hẳn hơn tiêu đề chỉ bắt đầu bằng tên', () => {
  const json = wiki(page('Hà Anh Tuấn (album)', 'https://x/album.jpg', 1), page('Hà Anh Tuấn', 'https://x/person.jpg', 2));
  assert.equal(pickBestWikiImage(json, 'Hà Anh Tuấn').imageUrl, 'https://x/person.jpg');
});

test('findArtistImage: vi trước, không có thì en, lỗi mạng thì null', async () => {
  const vi = wiki(page('Hà Anh Tuấn', 'https://upload.wikimedia.org/vi.jpg', 1));
  assert.equal((await findArtistImage('Hà Anh Tuấn', {fetchImpl: okFetch({'vi.wikipedia.org': vi})})).source, 'Wikipedia (vi)');
  const en = wiki(page('Obscure Singer', 'https://upload.wikimedia.org/en.jpg', 1));
  const r = await findArtistImage('Obscure Singer', {fetchImpl: okFetch({'vi.wikipedia.org': wiki(), 'en.wikipedia.org': en})});
  assert.equal(r.source, 'Wikipedia (en)');
  assert.equal(await findArtistImage('Hà Anh Tuấn', {fetchImpl: async () => { throw new Error('offline'); }}), null);
  assert.equal(await findArtistImage('x'), null);
});

test('nghệ sĩ có ảnh trong kho thì dùng luôn, không gọi mạng', async () => {
  let called = false;
  const r = await findArtistImage('Soobin Hoàng Sơn', {fetchImpl: async () => { called = true; return {ok: false}; }});
  assert.equal(called, false);
  assert.match(r.imageUrl, /soobin\.jpg$/);
});
