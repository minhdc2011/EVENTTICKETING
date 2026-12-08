export type MaNhipBan = 'HAI_DAU' | 'DON_DAU' | 'DON_CUOI' | 'DEU';
export const NHIP_BAN: ReadonlyArray<{ma: MaNhipBan; nhan: string; phanBo: ReadonlyArray<number>}>;
export const NHIP_MAC_DINH: MaNhipBan;
export const HE_SO_HOC: number;
export function laMaNhip(ma: unknown): boolean;
export function taoDuongCong(thongTin: {nhip?: unknown; soVeHoc?: unknown; phanBoHoc?: unknown} | null | undefined): number[];
export function ganDuongCong<T extends object>(
  rows: T[],
  thongTin: {nhip?: unknown; soVeHoc?: unknown; phanBoHoc?: unknown} | null | undefined,
): Array<T & {duong_cong: number[]}>;
export function docNhipBan(
  client: {rpc: (ten: string, tham: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>},
  suKienId: number,
): Promise<{nhip?: string; soVeHoc?: number; phanBoHoc?: number[]} | null>;
