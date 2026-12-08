/**
 * Đường cong bán vé: đến mỗi phần của khoảng mở bán thì đáng lẽ đã bán được bao nhiêu phần số vé.
 * Thay cho giả định "vé bán đều" khi tính tốc độ kỳ vọng.
 *
 * Nguồn, theo thứ tự: nhịp mua BTC chọn cho sự kiện (mặc định HAI_DAU), trộn dần với phân bố đo được từ đơn hàng thật
 * của các suất đã đóng bán của cùng tổ chức (RPC lay_nhip_ban). Bốn phân bố mẫu là GIẢ ĐỊNH của nhóm về hình dạng,
 * không phải số đo từ dữ liệu.
 *
 * Phân bố = 10 số (phần vé bán trong mỗi 1/10 khoảng mở bán). Đường cong = 11 số lũy kế từ 0 tới 1.
 */
export const NHIP_BAN = Object.freeze([
  Object.freeze({
    ma: 'HAI_DAU',
    nhan: 'Đông lúc mở bán và sát ngày (phổ biến)',
    phanBo: Object.freeze([18, 11, 8, 7, 6, 6, 7, 8, 11, 18]),
  }),
  Object.freeze({
    ma: 'DON_DAU',
    nhan: 'Dồn vào lúc mở bán (concert hot, lễ hội)',
    phanBo: Object.freeze([35, 18, 12, 9, 7, 6, 5, 4, 2, 2]),
  }),
  Object.freeze({
    ma: 'DON_CUOI',
    nhan: 'Dồn vào sát ngày diễn (thể thao, sự kiện địa phương)',
    phanBo: Object.freeze([5, 4, 5, 6, 7, 8, 10, 13, 18, 24]),
  }),
  Object.freeze({ma: 'DEU', nhan: 'Rải đều cả kỳ', phanBo: Object.freeze([10, 10, 10, 10, 10, 10, 10, 10, 10, 10])}),
]);

export const NHIP_MAC_DINH = 'HAI_DAU';
/** Số vé thật cần có để dữ liệu đo được chiếm một nửa trọng lượng so với phân bố mẫu. */
export const HE_SO_HOC = 200;

export const laMaNhip = (ma) => NHIP_BAN.some((n) => n.ma === ma);

const phanBoMau = (ma) => (NHIP_BAN.find((n) => n.ma === ma) ?? NHIP_BAN.find((n) => n.ma === NHIP_MAC_DINH)).phanBo;

/** Chuẩn hóa về tổng 1; không đủ 10 số không âm hoặc tổng bằng 0 thì null. */
function chuanHoa(phanBo) {
  if (!Array.isArray(phanBo) || phanBo.length !== 10) return null;
  const so = phanBo.map(Number);
  if (!so.every((x) => Number.isFinite(x) && x >= 0)) return null;
  const tong = so.reduce((a, b) => a + b, 0);
  return tong > 0 ? so.map((x) => x / tong) : null;
}

/**
 * @param {{nhip?: unknown, soVeHoc?: unknown, phanBoHoc?: unknown} | null | undefined} thongTin kết quả lay_nhip_ban
 * @returns {number[]} 11 số lũy kế, bắt đầu 0, kết thúc 1
 */
export function taoDuongCong(thongTin) {
  const mau = chuanHoa(phanBoMau(thongTin?.nhip));
  const hoc = chuanHoa(thongTin?.phanBoHoc);
  const soVe = Number(thongTin?.soVeHoc);
  const w = hoc && Number.isFinite(soVe) && soVe > 0 ? soVe / (soVe + HE_SO_HOC) : 0;
  const duong = [0];
  for (let i = 0; i < 10; i += 1) duong.push(duong[i] + (1 - w) * mau[i] + (w > 0 ? w * hoc[i] : 0));
  duong[10] = 1;
  return duong;
}

/** Gắn đường cong của sự kiện vào từng dòng số liệu định giá. */
export function ganDuongCong(rows, thongTin) {
  const duong = taoDuongCong(thongTin);
  return rows.map((r) => ({...r, duong_cong: duong}));
}

/**
 * Đọc nhịp bán của sự kiện qua RPC. Lỗi hoặc máy chủ chưa có hàm thì trả null (dùng phân bố mặc định),
 * không làm hỏng chu kỳ giá.
 * @param {{rpc: (ten: string, tham: object) => PromiseLike<{data: unknown, error: unknown}>}} client
 */
export async function docNhipBan(client, suKienId) {
  try {
    const {data, error} = await client.rpc('lay_nhip_ban', {p_su_kien_id: suKienId});
    return error || !data || typeof data !== 'object' || Array.isArray(data) ? null : data;
  } catch {
    return null;
  }
}
