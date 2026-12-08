export interface PricingRule {
  basePrice: number | null;
  floor: number | null;
  ceiling: number | null;
  step?: number;
  maxChange?: number;
  lowFill?: number;
  highFill?: number;
  wFill?: number;
  wVelocity?: number;
  wTime?: number;
  active?: boolean;
}

export const PRICING_DEFAULTS: Readonly<{
  maxChange: number;
  step: number;
  lowFill: number;
  highFill: number;
  wFill: number;
  wVelocity: number;
  wTime: number;
}>;

export type PricingAlertType = 'BINH_THUONG' | 'CHAM_GIA_TRAN' | 'CHAM_GIA_SAN';

export type PricingSkipReason =
  | 'DU_LIEU_KHONG_HOP_LE'
  | 'DU_LIEU_TOC_DO_KHONG_HOP_LE'
  | 'THIEU_DU_LIEU_TOC_DO'
  | 'TRAN_SO_KHI_TINH'
  | 'KHONG_CO_GHE'
  | 'HET_VE'
  | 'QUY_TAC_KHONG_KICH_HOAT'
  | 'CHENH_LECH_DUOI_BUOC_NHAY'
  | 'DA_CO_DE_XUAT_PENDING'
  | 'GIAM_GIA_KHONG_BU_DOANH_THU' // RevenueGuard (Module B) gắn vào sau engine
  | 'TAM_GIU_GIA_CAU_BAT_THUONG'; // chống bot: cầu bất thường thì không tăng giá chu kỳ này

export type PricingWarning =
  | 'KHONG_CO_TOC_DO_KY_VONG'
  | 'KHONG_CO_SO_LIEU_TOC_DO'
  | 'SAN_BANG_TRAN'
  | 'GIA_HIEN_HANH_NGOAI_KHUNG'
  | 'VUOT_BIEN_DO_SAU_LAM_TRON_HOAC_CHAN'
  // RevenueGuard (Module B)
  | 'DUOI_MUC_HOA_VON'
  | 'CAO_HON_THI_TRUONG'
  | 'TIN_HIEU_CAU_BAT_THUONG'
  | 'GIAM_GIA_KHONG_BU_DOANH_THU';

export interface PricingInput {
  rule: Partial<PricingRule> | null | undefined;
  currentPrice: unknown;
  totalSeats: unknown;
  soldSeats: unknown;
  heldSeats?: unknown;
  hoursRemaining: unknown;
  velocityRatio?: unknown;
  /**
   * Có nhưng không phải số hữu hạn ≥ 0 thì bỏ qua (DU_LIEU_TOC_DO_KHONG_HOP_LE) ở mọi nhánh.
   * Không có velocityRatio hợp lệ mà thiếu targetVelocity, hoặc targetVelocity > 0 thiếu actualVelocity
   * (null/undefined/'') thì bỏ qua (THIEU_DU_LIEU_TOC_DO). targetVelocity = 0 là số hợp lệ, khác thiếu.
   */
  actualVelocity?: unknown;
  targetVelocity?: unknown;
  /** Số giờ từ lúc mở bán; thiếu thì coi như đã bán đủ lâu. */
  hoursSinceOpen?: unknown;
  /** Đường cong bán lũy kế (11 điểm từ 0 tới 1); thiếu thì coi vé bán đều. */
  salesCurve?: readonly number[] | null;
  hasPendingProposal?: boolean;
}

/** Giá trị trung gian là số thực thật, không làm tròn (chỉ làm tròn theo S ở roundedPrice). */
export interface PricingIntermediate {
  fillRate: number | null;
  u: number | null;
  /** Tỉ lệ tốc độ đã làm mượt, dùng để tính deltaVelocity. */
  uSmoothed: number | null;
  /** Ba tín hiệu trong [−1, 1]. */
  deltaFill: number | null;
  deltaVelocity: number | null;
  deltaTime: number | null;
  /** Trọng số hiệu dụng của thời gian (wTime × độ gần giờ diễn). */
  timeWeight: number | null;
  /** Chỉ số nhu cầu D ∈ [−1, 1]. */
  demandIndex: number | null;
  /** rawPrice (giá mục tiêu, trong khung) so với giá gốc. */
  deltaTotal: number | null;
  rawPrice: number | null;
  boundedPrice: number | null;
  roundedPrice: number | null;
}

export interface PriceProposalResult {
  shouldPropose: boolean;
  skipReasons: PricingSkipReason[];
  warnings: PricingWarning[];
  intermediate: PricingIntermediate;
  proposedPrice: number | null;
  alertType: PricingAlertType;
  outOfRangeClamped: boolean;
  changeRatio: number | null;
  exceedsMaxChange: boolean;
}

export function ruleFromQuyTacGia(row: Record<string, unknown> | null | undefined): PricingRule;
export function fillRate(totalSeats: unknown, soldSeats: unknown, heldSeats?: unknown): number | null;
export function deltaFill(r: number, lowFill?: number, highFill?: number, tienDo?: number): number;
export function tocDoLamMuot(actualVelocity: number, targetVelocity: number): number;
export function deltaVelocity(u: number): number;
export function doGanSuKien(hoursRemaining: number): number;
export function deltaTime(r: number, tienDo?: number): number;
export function tienDoTheoDuongCong(duongCong: readonly number[], tau: number): number;
export function kyVongTheoDuongCong(
  duongCong: unknown,
  tocDoDeu: number | null,
  tongGioBan: number | null,
  gioDaMo: number | null,
): {tocDo: number | null; tienDo: number | null};
export function phanTichNhuCau(input: {
  r: number;
  uSmoothed: number | null;
  hoursRemaining: number;
  hoursSinceOpen?: number | null;
  saleHours?: number | null;
  expectedProgress?: number | null;
  lowFill?: number;
  highFill?: number;
  wFill?: number;
  wVelocity?: number;
  wTime?: number;
}): {
  fill: number;
  velocity: number;
  time: number;
  timeWeight: number;
  demandIndex: number;
  contributions: {fill: number; velocity: number; time: number};
};
export function giaTheoNhuCau(demandIndex: number, floor: number, basePrice: number, ceiling: number): number;
export function buocVeMucTieu(currentPrice: number, targetPrice: number, step: number): number;
export function gioDaMoBan(thoiGianMoBan: unknown, thoiDiemTinh: unknown): number | null;
export function computePriceProposal(input: PricingInput): PriceProposalResult;
export const CUA_SO_TOC_DO_GIO: 6;
export const HE_SO_MAU_N0: 3;
export const HE_SO_BAM: 0.5;
export const HE_SO_KHUECH_DAI: 1.3;
