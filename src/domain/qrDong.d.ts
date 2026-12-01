export const QR_STEP_SECONDS: 30;
export const QR_PREFIX: 'ET1';
export function qrWindowAt(epochMs: number): number;
export function secondsUntilRotate(epochMs: number): number;
export function signQrWindow(args: { veId: string; phienBan: number; keyBase64: string; window: number }): Promise<string>;
export function makeQrToken(args: { veId: string; phienBan: number; keyBase64: string; nowMs?: number }): Promise<string>;
export function parseQrToken(token: unknown): { veId: string; phienBan: number; window: number; mac: string } | null;
