/**
 * Purchase limits shown/enforced by the client.
 * Giới hạn là SỐ VÉ MỖI ĐƠN (mỗi lượt giữ chỗ) do BTC cấu hình cho từng sự kiện (1..20). Máy chủ
 * (tao_giu_cho_theo_suat) là nơi cưỡng chế cuối cùng và dùng cùng mức trần 20 như màn cấu hình.
 */
export const SERVER_MAX_TICKETS_PER_ORDER = 20;
export const DEFAULT_MAX_TICKETS_PER_ORDER = 4;
export const DEFAULT_HOLD_MINUTES = 5;

function positiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * configuredMax = số vé tối đa mỗi đơn của sự kiện (mẫu số bộ đếm, mặc định 4);
 * maxPerOrder = trần cho một lượt chọn/giữ chỗ = min(configuredMax, trần máy chủ 20).
 * @param {{maxTicketsPerOrder?: unknown, holdMinutes?: unknown} | null | undefined} config
 * @returns {{maxPerOrder: number, configuredMax: number, holdMinutes: number, cappedByServer: boolean}}
 */
export function resolvePurchaseLimits(config) {
  const configuredMax = positiveInt(config?.maxTicketsPerOrder) ?? DEFAULT_MAX_TICKETS_PER_ORDER;
  const holdMinutes = positiveInt(config?.holdMinutes) ?? DEFAULT_HOLD_MINUTES;
  const maxPerOrder = Math.min(configuredMax, SERVER_MAX_TICKETS_PER_ORDER);
  return {maxPerOrder, configuredMax, holdMinutes, cappedByServer: configuredMax > maxPerOrder};
}

export function formatHoldLabel(holdMinutes) {
  return `${holdMinutes} phút`;
}
