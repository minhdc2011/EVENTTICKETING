/**
 * Chia chỗ tự động cho sơ đồ mẫu Super Concert (sân vận động End-Stage).
 *
 * BTC chỉ nhập tổng số vé (và giá hạng rẻ nhất); hàm ở đây chia số vé vào sáu khu của sơ đồ theo đúng tỷ lệ sức chứa
 * của Super Concert gốc (khán đài tầng cao và B nhiều chỗ nhất, VVIP ít nhất) và đặt giá theo cùng bậc thang giá.
 * Mã khu phải trùng data-zone-code trong public/maps/super-concert-stadium.svg thì khu mới hiện trên sơ đồ.
 */

export const SUPER_CONCERT_MAP_URL = '/maps/super-concert-stadium.svg';

/** BR-02.7: tổng ghế ngồi một sự kiện không quá 50.000. */
export const MAX_SEATED_TOTAL = 50000;

/** Thứ tự từ khu đắt nhất đến rẻ nhất. weight = sức chứa của Super Concert gốc; basePrice theo giá gốc. */
export const MAP_ZONE_TEMPLATES = [
  {code: 'VVIP_DIAMOND', name: 'VVIP Diamond Lounge', type: 'GHE_NGOI', weight: 500, basePrice: 4500000, color: '#D500F9',
    benefits: 'Vị trí sát sân khấu trung tâm, lối check-in riêng.'},
  {code: 'VIP_PLATINUM_1', name: 'VIP Platinum', type: 'GHE_NGOI', weight: 1500, basePrice: 3500000, color: '#2979FF',
    benefits: 'Ghế trung tâm tầng 1 mặt sân, lối check-in VIP.'},
  {code: 'GA_STAND_1', name: 'GA Fanzone Standing (khu đứng)', type: 'DUNG_STAND', weight: 5000, basePrice: 2200000, color: '#00E676',
    benefits: 'Khu đứng sát sân khấu chính, không có số ghế cố định.'},
  {code: 'ZONE_A_T1', name: 'Khán đài A Tầng 1', type: 'GHE_NGOI', weight: 8000, basePrice: 1500000, color: '#FF9100',
    benefits: 'Ghế khán đài chính diện, tầm nhìn toàn cảnh sân khấu.'},
  {code: 'ZONE_B_T2', name: 'Khán đài B Tầng 2', type: 'GHE_NGOI', weight: 10000, basePrice: 1200000, color: '#FFC400',
    benefits: 'Ghế khán đài B thoáng mát, bao quát toàn cảnh.'},
  {code: 'ZONE_CD_UP', name: 'Khán đài C-D Tầng cao', type: 'GHE_NGOI', weight: 8000, basePrice: 800000, color: '#90A4AE',
    benefits: 'Ghế tiết kiệm tầng cao, xem qua màn hình LED lớn.'},
];

const CHEAPEST_BASE = Math.min(...MAP_ZONE_TEMPLATES.map((z) => z.basePrice));

/** Chia `total` theo trọng số bằng phương pháp số dư lớn nhất; tổng luôn đúng bằng total. */
export function allocateByWeight(total, weights) {
  const n = Math.max(0, Math.floor(Number(total) || 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!n || !sum) return weights.map(() => 0);
  const raw = weights.map((w) => (n * w) / sum);
  const out = raw.map(Math.floor);
  let left = n - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({i, frac: r - Math.floor(r)})).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left -= 1) out[order[k].i] += 1;
  return out;
}

/** Làm tròn giá đến bội số 10.000 đ (tối thiểu 10.000 đ). */
function roundPrice(v) {
  return Math.max(10000, Math.round(v / 10000) * 10000);
}

/**
 * Kế hoạch hạng vé cho sơ đồ Super Concert.
 * - Khu nào được chia 0 vé (tổng vé quá nhỏ) thì bị bỏ, khu đắt giữ ưu tiên.
 * - Tổng ghế ngồi bị kẹp ở 50.000; phần dư được chuyển sang khu đứng (không giới hạn ghế).
 * @param {number} total tổng số vé của suất diễn
 * @param {number} cheapestPrice giá hạng rẻ nhất (đ); các hạng khác theo tỷ lệ giá gốc
 */
export function planSuperConcertTiers(total, cheapestPrice = CHEAPEST_BASE) {
  const n = Math.max(1, Math.floor(Number(total) || 0));
  const scale = Math.max(10000, Number(cheapestPrice) || CHEAPEST_BASE) / CHEAPEST_BASE;
  const counts = allocateByWeight(n, MAP_ZONE_TEMPLATES.map((z) => z.weight));
  // Kẹp tổng ghế ngồi, đẩy phần dư sang khu đứng.
  const seatedIdx = MAP_ZONE_TEMPLATES.map((z, i) => (z.type === 'GHE_NGOI' ? i : -1)).filter((i) => i >= 0);
  const standIdx = MAP_ZONE_TEMPLATES.findIndex((z) => z.type === 'DUNG_STAND');
  let seated = seatedIdx.reduce((a, i) => a + counts[i], 0);
  if (seated > MAX_SEATED_TOTAL) {
    const cut = allocateByWeight(seated - MAX_SEATED_TOTAL, seatedIdx.map((i) => counts[i]));
    seatedIdx.forEach((i, k) => {
      counts[i] -= cut[k];
      counts[standIdx] += cut[k];
    });
    seated = MAX_SEATED_TOTAL;
  }
  return MAP_ZONE_TEMPLATES.map((z, i) => ({z, count: counts[i]}))
    .filter(({count}) => count > 0)
    .map(({z, count}) => ({
      code: z.code,
      name: z.name,
      type: z.type,
      price: roundPrice(z.basePrice * scale),
      capacity: count,
      color: z.color,
      benefits: z.benefits,
      minPerOrder: 1,
      maxPerOrder: 4,
    }));
}

/** Mọi hạng vé đều dùng mã khu của sơ đồ Super Concert chưa? */
export function tiersMatchSuperConcertMap(tiers) {
  const codes = new Set(MAP_ZONE_TEMPLATES.map((z) => z.code));
  return Array.isArray(tiers) && tiers.length > 0 && tiers.every((t) => codes.has(String(t?.code ?? '').trim().toUpperCase()));
}

/** Đổi mọi hạng vé thành vé đứng (không sơ đồ): giữ tên, giá, số lượng, màu. */
export function tiersWithoutMap(tiers) {
  return (Array.isArray(tiers) ? tiers : []).map((t) => ({...t, type: 'DUNG_STAND'}));
}

export function totalCapacity(tiers) {
  return (Array.isArray(tiers) ? tiers : []).reduce((a, t) => a + (Number(t?.capacity) || 0), 0);
}

/** Tổng ghế ngồi (GHE_NGOI) của các hạng vé. */
export function seatedCapacity(tiers) {
  return (Array.isArray(tiers) ? tiers : []).reduce((a, t) => a + (t?.type === 'GHE_NGOI' ? Number(t?.capacity) || 0 : 0), 0);
}
