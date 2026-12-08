/**
 * Engine định giá động thuần (Sprint 2, FR-T4-04) theo .multiagent/briefs/sprint2-spec.md mục 2.
 * Không I/O, không đọc môi trường, không sửa đầu vào. Dùng chung cho RPC, chế độ mock và script chu kỳ giá.
 *
 * Ý tưởng: ba tín hiệu (lấp đầy, tốc độ bán, thời gian) gộp thành chỉ số nhu cầu D ∈ [−1, 1], rồi ánh xạ vào
 * khung của khu: D = −1 là giá sàn, D = 0 là giá gốc, D = +1 là giá trần. Mỗi chu kỳ giá chỉ đi một phần quãng
 * đường từ giá đang bán tới giá mục tiêu.
 */

export const PRICING_DEFAULTS = Object.freeze({
  maxChange: 0.2,
  step: 10000,
  lowFill: 0.3,
  highFill: 0.6,
  wFill: 1,
  wVelocity: 1,
  wTime: 1,
});

/** Cửa sổ đo tốc độ bán thực tế (giờ). */
export const CUA_SO_TOC_DO_GIO = 6;
/** Số vé "ảo" cộng vào cả thực tế lẫn kỳ vọng, kéo tỉ lệ tốc độ về 1 khi mẫu còn nhỏ. */
export const HE_SO_MAU_N0 = 3;
/** Mỗi chu kỳ đi được bao nhiêu phần quãng đường từ giá đang bán tới giá mục tiêu. */
export const HE_SO_BAM = 0.5;
/** Khuếch đại chỉ số nhu cầu để giá chạm được sàn/trần khi tín hiệu rất mạnh (lấp đầy 100% hiếm khi trùng tốc độ gấp 4). */
export const HE_SO_KHUECH_DAI = 1.3;

// Các mốc không có cột trong QUY_TAC_GIA: dùng hằng số của spec.
const TIME_NEAR_HOURS = 72;
const TIME_FAR_HOURS = 168;
const TIME_MID_FILL = 0.55;
const TIME_HALF_BAND = 0.15;
const EPS = 1e-9;
const MAX_CHANGE_TOLERANCE = 1e-6;

/** Chuyển về số hữu hạn; trả NaN nếu không hợp lệ (null, chuỗi rác, boolean...). */
function toNum(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

/** Thiếu (null/undefined/'') thì lấy mặc định; có nhưng rác thì NaN (để engine báo dữ liệu không hợp lệ). */
function pick(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  return toNum(value);
}

function pickOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = toNum(value);
  return Number.isFinite(n) ? n : NaN;
}

const norm = (x) => Math.round(x * 1e9) / 1e9;
const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);

/**
 * Ánh xạ một dòng QUY_TAC_GIA sang tham số engine. NUMERIC có thể về dạng chuỗi.
 * Cột thiếu lấy mặc định; GiaGoc/GiaSan/GiaTran thiếu thì null (engine báo không hợp lệ).
 * @param {Record<string, unknown> | null | undefined} row
 */
export function ruleFromQuyTacGia(row) {
  const r = row && typeof row === 'object' ? row : {};
  return {
    basePrice: pickOrNull(r.GiaGoc),
    floor: pickOrNull(r.GiaSan),
    ceiling: pickOrNull(r.GiaTran),
    step: pick(r.BuocNhayGia, PRICING_DEFAULTS.step),
    maxChange: pick(r.BienDoToiDaMoiChuKy, PRICING_DEFAULTS.maxChange),
    lowFill: pick(r.NguongLapDayThap, PRICING_DEFAULTS.lowFill),
    highFill: pick(r.NguongLapDayCao, PRICING_DEFAULTS.highFill),
    wFill: pick(r.TrongSoLapDay, PRICING_DEFAULTS.wFill),
    wVelocity: pick(r.TrongSoTocDoBan, PRICING_DEFAULTS.wVelocity),
    wTime: pick(r.TrongSoThoiGian, PRICING_DEFAULTS.wTime),
    active: r.TrangThaiKichHoat !== false,
  };
}

/** r = clamp((sold + 0,5 × hold) / total, 0, 1). total ≤ 0 hoặc dữ liệu rác → null. */
export function fillRate(totalSeats, soldSeats, heldSeats = 0) {
  const total = toNum(totalSeats);
  const sold = toNum(soldSeats);
  const held = heldSeats === null || heldSeats === undefined ? 0 : toNum(heldSeats);
  if (!(total > 0) || !Number.isFinite(sold) || !Number.isFinite(held) || sold < 0 || held < 0) return null;
  return clamp((sold + 0.5 * held) / total, 0, 1);
}

/**
 * Tín hiệu lấp đầy dF ∈ [−1, 1]. Ngưỡng thấp tăng dần theo tiến độ bán (tienDo = giờ đã mở bán / tổng giờ bán), để
 * sự kiện bán đúng nhịp ở giai đoạn đầu không bị coi là ế. r > ngưỡng cao → dương, tối đa 1 khi hết vé.
 */
export function deltaFill(r, lowFill = PRICING_DEFAULTS.lowFill, highFill = PRICING_DEFAULTS.highFill, tienDo = 1) {
  const lowNow = lowFill * clamp(tienDo, 0, 1);
  if (r < lowNow) return -(lowNow - r) / lowFill;
  if (r > highFill) return (r - highFill) / (1 - highFill);
  return 0;
}

/** Tỉ lệ tốc độ đã làm mượt u* = (A + n0) / (E + n0), A và E là số vé bán thực tế và kỳ vọng trong cửa sổ đo. */
export function tocDoLamMuot(actualVelocity, targetVelocity) {
  return (actualVelocity * CUA_SO_TOC_DO_GIO + HE_SO_MAU_N0) / (targetVelocity * CUA_SO_TOC_DO_GIO + HE_SO_MAU_N0);
}

/** Tín hiệu tốc độ dV = clamp(log2(u*) / 2, −1, 1): bán gấp đôi và bán một nửa lệch nhau như nhau. */
export function deltaVelocity(u) {
  if (!(u > 0)) return -1;
  return clamp(Math.log2(u) / 2, -1, 1);
}

/** Độ gần giờ diễn κ ∈ [0, 1]: 0 khi còn từ 168 giờ trở lên, 1 khi còn từ 72 giờ trở xuống, tuyến tính ở giữa. */
export function doGanSuKien(hoursRemaining) {
  return clamp((TIME_FAR_HOURS - hoursRemaining) / (TIME_FAR_HOURS - TIME_NEAR_HOURS), 0, 1);
}

/**
 * Tín hiệu khi sát giờ ∈ [−1, 1]. Trên mốc 55% thì dương, đủ +1 khi lấp đầy ≥ 70%. Chiều âm đo so với mức đáng lẽ phải
 * đạt lúc này (55% × tienDo): sự kiện mà khách quen mua sát ngày không bị giảm giá chỉ vì chưa tới lượt họ mua.
 * Hết khoảng mở bán (tienDo = 1) thì −1 khi lấp đầy ≤ 40%.
 */
export function deltaTime(r, tienDo = 1) {
  if (r >= TIME_MID_FILL) return clamp((r - TIME_MID_FILL) / TIME_HALF_BAND, 0, 1);
  return 0 - clamp((TIME_MID_FILL * clamp(tienDo, 0, 1) - r) / TIME_HALF_BAND, 0, 1);
}

/** Tỷ lệ lũy kế của đường cong (11 điểm cách đều từ 0 tới 1) tại phần thời gian tau, nội suy tuyến tính. */
export function tienDoTheoDuongCong(duongCong, tau) {
  const x = clamp(tau, 0, 1) * (duongCong.length - 1);
  const i = Math.min(Math.floor(x), duongCong.length - 2);
  return duongCong[i] + (duongCong[i + 1] - duongCong[i]) * (x - i);
}

const laDuongCong = (d) =>
  Array.isArray(d) && d.length >= 2 && d[0] === 0 && d[d.length - 1] === 1 &&
  d.every((v, i) => Number.isFinite(v) && (i === 0 || v >= d[i - 1] - EPS));

/**
 * Tốc độ bán kỳ vọng trong cửa sổ đo và tiến độ kỳ vọng tại thời điểm tính, theo đường cong bán.
 * tocDoDeu = tổng vé / tổng giờ bán (v_target của CSDL). Thiếu đường cong, giờ đã mở hoặc tổng giờ bán thì giữ
 * cách tính "bán đều".
 *
 * @returns {{tocDo: number | null, tienDo: number | null}}
 */
export function kyVongTheoDuongCong(duongCong, tocDoDeu, tongGioBan, gioDaMo) {
  if (!laDuongCong(duongCong) || !(tocDoDeu > 0) || !(tongGioBan > 0) || !Number.isFinite(gioDaMo)) {
    return {tocDo: tocDoDeu, tienDo: null};
  }
  const den = clamp(gioDaMo / tongGioBan, 0, 1);
  const tu = clamp((gioDaMo - CUA_SO_TOC_DO_GIO) / tongGioBan, 0, 1);
  const tienDo = tienDoTheoDuongCong(duongCong, den);
  const phan = tienDo - tienDoTheoDuongCong(duongCong, tu);
  // Đã quá giờ đóng bán một cửa sổ trở lên thì không còn kỳ vọng nào để so: dùng lại tốc độ đều.
  const tocDo = den > tu ? (tocDoDeu * tongGioBan * phan) / CUA_SO_TOC_DO_GIO : tocDoDeu;
  return {tocDo, tienDo};
}

/**
 * Gộp ba tín hiệu thành chỉ số nhu cầu. Là trung bình có trọng số (không phải tổng) nên hai tín hiệu cùng chiều không
 * cộng dồn. Trọng số thời gian được nhân κ nên xa giờ diễn nó không làm loãng hai tín hiệu kia.
 * Khi mới mở bán (ρ = giờ đã mở / 12 < 1) các tín hiệu ÂM được giảm theo ρ: chưa ai kịp mua không có nghĩa là ế.
 * Thiếu hoursSinceOpen thì coi như đã bán đủ lâu (ρ = 1, ngưỡng thấp đầy đủ).
 *
 * @returns {{fill: number, velocity: number, time: number, timeWeight: number, demandIndex: number,
 *   contributions: {fill: number, velocity: number, time: number}}} contributions cộng lại đúng bằng demandIndex
 */
export function phanTichNhuCau({r, uSmoothed, hoursRemaining, hoursSinceOpen = null, saleHours = null,
  expectedProgress = null, lowFill = PRICING_DEFAULTS.lowFill, highFill = PRICING_DEFAULTS.highFill,
  wFill = PRICING_DEFAULTS.wFill, wVelocity = PRICING_DEFAULTS.wVelocity, wTime = PRICING_DEFAULTS.wTime}) {
  const known = Number.isFinite(hoursSinceOpen);
  const rho = known ? clamp(hoursSinceOpen / (2 * CUA_SO_TOC_DO_GIO), 0, 1) : 1;
  // Phần số vé đáng lẽ đã bán lúc này: theo đường cong nếu có, không thì theo phần thời gian đã trôi qua.
  const tienDo = Number.isFinite(expectedProgress)
    ? clamp(expectedProgress, 0, 1)
    : known && saleHours > 0 ? clamp(hoursSinceOpen / saleHours, 0, 1) : 1;
  const ramp = (d) => (d < 0 ? d * rho : d);

  const fill = ramp(deltaFill(r, lowFill, highFill, tienDo));
  const velocity = uSmoothed === null ? 0 : ramp(deltaVelocity(uSmoothed));
  const kappa = doGanSuKien(hoursRemaining);
  const time = kappa > 0 ? ramp(deltaTime(r, tienDo)) : 0;
  const timeWeight = wTime * kappa;

  const weightSum = wFill + wVelocity + timeWeight;
  // Tổng trọng số tràn số thì để NaN cho engine báo TRAN_SO_KHI_TINH thay vì lặng lẽ coi là nhu cầu trung tính.
  const k = !Number.isFinite(weightSum) ? NaN : weightSum > 0 ? HE_SO_KHUECH_DAI / weightSum : 0;
  const parts = {fill: k * wFill * fill, velocity: k * wVelocity * velocity, time: k * timeWeight * time};
  const sum = parts.fill + parts.velocity + parts.time;
  const demandIndex = clamp(sum, -1, 1);
  const scale = sum !== 0 ? demandIndex / sum : 1;
  return {
    fill,
    velocity,
    time,
    timeWeight,
    demandIndex,
    contributions: {fill: parts.fill * scale, velocity: parts.velocity * scale, time: parts.time * scale},
  };
}

/** Giá mục tiêu trong khung: D = −1 → sàn, D = 0 → giá gốc, D = +1 → trần. */
export function giaTheoNhuCau(demandIndex, floor, basePrice, ceiling) {
  return demandIndex >= 0 ? basePrice + (ceiling - basePrice) * demandIndex : basePrice + (basePrice - floor) * demandIndex;
}

/**
 * Quãng giá đi trong một chu kỳ: một nửa khoảng cách tới giá mục tiêu; khi khoảng cách từ một bước giá trở lên thì đi
 * ít nhất một bước (nếu không, làm tròn sẽ giữ giá lại cách sàn đúng một bước). Khoảng cách dưới một bước thì không
 * đổi giá, để nhiễu nhỏ của số liệu không làm giá rung qua lại.
 */
export function buocVeMucTieu(currentPrice, targetPrice, step) {
  const gap = targetPrice - currentPrice;
  const half = HE_SO_BAM * Math.abs(gap);
  const dist = step > 0 && Math.abs(gap) >= step ? Math.max(half, step) : half;
  return currentPrice + Math.sign(gap) * dist;
}

/** Số giờ từ lúc mở bán tới thời điểm tính (không âm); null nếu thiếu hoặc sai mốc thời gian. */
export function gioDaMoBan(thoiGianMoBan, thoiDiemTinh) {
  const mo = typeof thoiGianMoBan === 'number' ? thoiGianMoBan : Date.parse(String(thoiGianMoBan ?? ''));
  const tinh = typeof thoiDiemTinh === 'number' ? thoiDiemTinh : Date.parse(String(thoiDiemTinh ?? ''));
  if (!Number.isFinite(mo) || !Number.isFinite(tinh)) return null;
  return Math.max(0, (tinh - mo) / 3_600_000);
}

const EMPTY_INTERMEDIATE = Object.freeze({
  fillRate: null,
  u: null,
  uSmoothed: null,
  deltaFill: null,
  deltaVelocity: null,
  deltaTime: null,
  timeWeight: null,
  demandIndex: null,
  deltaTotal: null,
  rawPrice: null,
  boundedPrice: null,
  roundedPrice: null,
});

function skipped(reasons, warnings = [], intermediate = EMPTY_INTERMEDIATE) {
  return {
    shouldPropose: false,
    skipReasons: reasons,
    warnings,
    intermediate: { ...intermediate },
    proposedPrice: null,
    alertType: 'BINH_THUONG',
    outOfRangeClamped: false,
    changeRatio: null,
    exceedsMaxChange: false,
  };
}

/** Tràn số: giữ các trung gian hữu hạn đã tính, trường không hữu hạn → null; không đề xuất. */
function overflow(warnings, partial) {
  const safe = { ...EMPTY_INTERMEDIATE };
  for (const key of Object.keys(safe)) {
    const v = partial[key];
    safe[key] = typeof v === 'number' && Number.isFinite(v) ? v : null;
  }
  return skipped(['TRAN_SO_KHI_TINH'], warnings, safe);
}

/**
 * Tính đề xuất giá cho một khu vực. Thứ tự cố định, không đảo để né PriceGuard:
 * r, u* → D → giá mục tiêu (rawPrice, luôn trong khung) → đi một nửa quãng từ giá đang bán → giới hạn biên độ →
 * làm tròn theo S (lùi vào trong biên độ nếu làm tròn đẩy vượt, không có bội số nào thì giữ giá) → chặn sàn/trần → deadband.
 *
 * Quy tắc cảnh báo (kể cả sàn = trần): xét trần trước. roundedPrice ≥ ceiling →
 * CHAM_GIA_TRAN; ngược lại roundedPrice ≤ floor → CHAM_GIA_SAN; còn lại BINH_THUONG.
 * Khi sàn = trần, proposedPrice luôn bằng giá đó, và cảnh báo là CHAM_GIA_TRAN
 * nếu rounded ≥ trần, CHAM_GIA_SAN nếu rounded < sàn.
 *
 * exceedsMaxChange = true khi chặn sàn/trần (không còn do làm tròn) đẩy giá cuối vượt biên độ.
 * Engine chỉ ghi nhận, PriceGuard phía máy chủ vẫn là nơi quyết định.
 *
 * Các giá trị trung gian (r, Δ, raw, bounded, rounded) là số thực thật, không làm tròn
 * trung gian; chỉ changeRatio (để hiển thị) được làm tròn 1e-9. Làm tròn duy nhất ảnh
 * hưởng quyết định là làm tròn theo S.
 *
 * proposedPrice là null khi không tính được; khi chỉ bị deadband/PENDING chặn thì vẫn
 * có giá tính được nhưng shouldPropose = false.
 *
 * Lý do bỏ qua: DU_LIEU_KHONG_HOP_LE (quy tắc/giá/ghế sai, gồm maxChange > 1 và
 * giá gốc ngoài [sàn, trần]), DU_LIEU_TOC_DO_KHONG_HOP_LE (velocityRatio, targetVelocity
 * hoặc actualVelocity có nhưng không phải số hữu hạn ≥ 0; kiểm tra ở mọi nhánh, kể cả
 * khi targetVelocity = 0/thiếu hoặc đã có velocityRatio), TRAN_SO_KHI_TINH (có giá trị
 * tính ra không hữu hạn), THIEU_DU_LIEU_TOC_DO (không có velocityRatio hợp lệ và thiếu
 * targetVelocity, hoặc targetVelocity > 0 mà thiếu actualVelocity; thiếu = null/undefined/'';
 * trả proposedPrice = null, intermediate chỉ có fillRate), KHONG_CO_GHE, HET_VE,
 * QUY_TAC_KHONG_KICH_HOAT, CHENH_LECH_DUOI_BUOC_NHAY, DA_CO_DE_XUAT_PENDING.
 * targetVelocity = 0 là số hợp lệ, khác dữ liệu thiếu: chỉ cảnh báo, u = null, Δv = 0, vẫn tính giá.
 * Kết quả không chứa NaN/Infinity.
 * Cảnh báo: KHONG_CO_TOC_DO_KY_VONG, KHONG_CO_SO_LIEU_TOC_DO, SAN_BANG_TRAN,
 * GIA_HIEN_HANH_NGOAI_KHUNG, VUOT_BIEN_DO_SAU_LAM_TRON_HOAC_CHAN.
 *
 * velocityRatio (nếu có) được dùng thẳng làm u*; không thì u* làm mượt từ actualVelocity và targetVelocity.
 * hoursSinceOpen (tùy chọn) là số giờ từ lúc mở bán; tổng giờ bán suy ra từ totalSeats / targetVelocity.
 * salesCurve (tùy chọn) là đường cong bán lũy kế (xem duongCongBan.js); u và u* so với tốc độ kỳ vọng theo đường cong.
 *
 * @param {object} input
 */
export function computePriceProposal(input) {
  if (!input || typeof input !== 'object' || !input.rule || typeof input.rule !== 'object') {
    return skipped(['DU_LIEU_KHONG_HOP_LE']);
  }
  const rule = input.rule;
  if (rule.active === false) return skipped(['QUY_TAC_KHONG_KICH_HOAT']);

  const p0 = toNum(rule.basePrice);
  const floor = toNum(rule.floor);
  const ceiling = toNum(rule.ceiling);
  const step = pick(rule.step, PRICING_DEFAULTS.step);
  const maxChange = pick(rule.maxChange, PRICING_DEFAULTS.maxChange);
  const lowFill = pick(rule.lowFill, PRICING_DEFAULTS.lowFill);
  const highFill = pick(rule.highFill, PRICING_DEFAULTS.highFill);
  const wFill = pick(rule.wFill, PRICING_DEFAULTS.wFill);
  const wVelocity = pick(rule.wVelocity, PRICING_DEFAULTS.wVelocity);
  const wTime = pick(rule.wTime, PRICING_DEFAULTS.wTime);
  const pCur = toNum(input.currentPrice);
  const hours = toNum(input.hoursRemaining);

  // Ràng buộc QUY_TAC_GIA: GiaSan > 0, GiaSan ≤ GiaGoc ≤ GiaTran, BuocNhayGia > 0, 0 < BienDo ≤ 1.
  const invalid =
    !(p0 > 0) || !(floor > 0) || !(ceiling > 0) || floor > ceiling ||
    p0 < floor || p0 > ceiling ||
    !(pCur > 0) || !(step > 0) || !(maxChange > 0) || maxChange > 1 ||
    !(lowFill >= 0) || !(highFill <= 1) || !(lowFill < highFill) ||
    !(wFill >= 0) || !(wVelocity >= 0) || !(wTime >= 0) ||
    !(hours >= 0) ||
    ![step, maxChange, lowFill, highFill, wFill, wVelocity, wTime].every(Number.isFinite);
  if (invalid) return skipped(['DU_LIEU_KHONG_HOP_LE']);

  const total = toNum(input.totalSeats);
  if (Number.isFinite(total) && total <= 0) return skipped(['KHONG_CO_GHE']);
  const r = fillRate(input.totalSeats, input.soldSeats, input.heldSeats);
  if (r === null) return skipped(['DU_LIEU_KHONG_HOP_LE']);
  // Hết ghế để mua (đã bán + đang giữ đủ sức chứa): giữ nguyên giá. Phải đếm đủ cả ghế đang giữ vì r chỉ tính một nửa.
  if (toNum(input.soldSeats) + (toNum(input.heldSeats ?? 0)) >= total) {
    return skipped(['HET_VE'], [], { ...EMPTY_INTERMEDIATE, fillRate: r });
  }

  const warnings = [];

  // Tốc độ bán: có nhưng sai (ở bất kỳ nhánh nào) → bỏ qua; thiếu dữ liệu để tính u → bỏ qua;
  // targetVelocity = 0 là số hợp lệ → cảnh báo, Δv = 0.
  const vrGiven = pickOrNull(input.velocityRatio);
  const target = pickOrNull(input.targetVelocity);
  const actual = pickOrNull(input.actualVelocity);
  for (const x of [vrGiven, target, actual]) {
    if (x !== null && !(x >= 0)) return skipped(['DU_LIEU_TOC_DO_KHONG_HOP_LE']);
  }
  let u = null;
  if (vrGiven !== null) {
    u = vrGiven;
  } else if (target === null) {
    // Không có u và không có tốc độ kỳ vọng → thiếu dữ liệu, bỏ qua (không giả định Δv = 0).
    return skipped(['THIEU_DU_LIEU_TOC_DO'], ['KHONG_CO_TOC_DO_KY_VONG'], { ...EMPTY_INTERMEDIATE, fillRate: r });
  } else if (target === 0) {
    // targetVelocity = 0 là số hợp lệ (khác thiếu dữ liệu): Δv = 0, vẫn tính giá.
    warnings.push('KHONG_CO_TOC_DO_KY_VONG');
  } else if (actual === null) {
    return skipped(['THIEU_DU_LIEU_TOC_DO'], ['KHONG_CO_SO_LIEU_TOC_DO'], { ...EMPTY_INTERMEDIATE, fillRate: r });
  }

  const sinceOpenRaw = pickOrNull(input.hoursSinceOpen);
  const sinceOpen = Number.isFinite(sinceOpenRaw) ? Math.max(0, sinceOpenRaw) : null;
  const saleHours = target > 0 ? toNum(input.totalSeats) / target : null;
  // Tốc độ kỳ vọng và tiến độ kỳ vọng theo đường cong bán (không có đường cong thì là "bán đều").
  const kyVong = kyVongTheoDuongCong(input.salesCurve, target, saleHours, sinceOpen);

  if (vrGiven === null && target > 0) {
    u = kyVong.tocDo > 0 ? actual / kyVong.tocDo : 1;
    if (!Number.isFinite(u)) {
      return overflow(warnings, { fillRate: r });
    }
  }

  // u === null ở đây chỉ còn xảy ra khi targetVelocity === 0 (hợp lệ): dV = 0. Thiếu dữ liệu đã bị bỏ qua ở trên.
  let uSmoothed = u;
  if (vrGiven === null && u !== null) {
    uSmoothed = tocDoLamMuot(actual, kyVong.tocDo);
    if (!Number.isFinite(uSmoothed)) return overflow(warnings, { fillRate: r, u });
  }
  const im = { ...EMPTY_INTERMEDIATE, fillRate: r, u, uSmoothed };

  const nhuCau = phanTichNhuCau({
    r,
    uSmoothed,
    hoursRemaining: hours,
    hoursSinceOpen: sinceOpen,
    saleHours,
    expectedProgress: kyVong.tienDo,
    lowFill,
    highFill,
    wFill,
    wVelocity,
    wTime,
  });
  Object.assign(im, {
    deltaFill: nhuCau.fill,
    deltaVelocity: nhuCau.velocity,
    deltaTime: nhuCau.time,
    timeWeight: nhuCau.timeWeight,
    demandIndex: nhuCau.demandIndex,
  });
  if (!Number.isFinite(nhuCau.demandIndex)) return overflow(warnings, im);

  const rawPrice = giaTheoNhuCau(nhuCau.demandIndex, floor, p0, ceiling);
  im.rawPrice = rawPrice;
  im.deltaTotal = rawPrice / p0 - 1;
  if (!Number.isFinite(rawPrice) || !Number.isFinite(im.deltaTotal)) return overflow(warnings, im);
  const bienTren = pCur * (1 + maxChange);
  const bienDuoi = pCur * (1 - maxChange);
  const boundedPrice = clamp(buocVeMucTieu(pCur, rawPrice, step), bienDuoi, bienTren);
  im.boundedPrice = boundedPrice;
  if (!Number.isFinite(boundedPrice)) return overflow(warnings, im);
  // Làm tròn theo S có thể đẩy giá vượt biên độ (vd. 290.000 đ, trần 348.000 đ, S = 5.000 → 350.000 đ = +20,69%) và PriceGuard
  // sẽ chặn đề xuất đó lặp mỗi chu kỳ. Khi đó lùi về bội số của S gần nhất NẰM TRONG biên độ (345.000 đ). Biên độ hẹp hơn
  // bước giá (không có bội số nào bên trong) thì giữ giá. Ca vượt do sàn/trần (bước chặn bên dưới) không bị đụng tới.
  let roundedPrice = Math.round(boundedPrice / step) * step;
  if (roundedPrice > bienTren + MAX_CHANGE_TOLERANCE) roundedPrice = Math.floor(bienTren / step + EPS) * step;
  else if (roundedPrice < bienDuoi - MAX_CHANGE_TOLERANCE) roundedPrice = Math.ceil(bienDuoi / step - EPS) * step;
  if (roundedPrice > bienTren + MAX_CHANGE_TOLERANCE || roundedPrice < bienDuoi - MAX_CHANGE_TOLERANCE) roundedPrice = pCur;
  im.roundedPrice = roundedPrice;
  if (!Number.isFinite(roundedPrice)) return overflow(warnings, im);
  const proposedPrice = clamp(roundedPrice, floor, ceiling);

  let alertType = 'BINH_THUONG';
  if (roundedPrice >= ceiling) alertType = 'CHAM_GIA_TRAN';
  else if (roundedPrice <= floor) alertType = 'CHAM_GIA_SAN';

  const diff = proposedPrice - pCur;
  const changeRatio = norm(diff / pCur);
  if (![proposedPrice, diff, changeRatio].every(Number.isFinite)) return overflow(warnings, im);
  const exceedsMaxChange = Math.abs(diff) > pCur * maxChange + MAX_CHANGE_TOLERANCE;
  if (floor === ceiling) warnings.push('SAN_BANG_TRAN');
  if (pCur < floor || pCur > ceiling) warnings.push('GIA_HIEN_HANH_NGOAI_KHUNG');
  if (exceedsMaxChange) warnings.push('VUOT_BIEN_DO_SAU_LAM_TRON_HOAC_CHAN');

  const skipReasons = [];
  if (Math.abs(diff) + EPS < step) skipReasons.push('CHENH_LECH_DUOI_BUOC_NHAY');
  if (input.hasPendingProposal) skipReasons.push('DA_CO_DE_XUAT_PENDING');

  return {
    shouldPropose: skipReasons.length === 0,
    skipReasons,
    warnings,
    intermediate: { ...im },
    proposedPrice,
    alertType,
    outOfRangeClamped: proposedPrice !== roundedPrice,
    changeRatio,
    exceedsMaxChange,
  };
}
