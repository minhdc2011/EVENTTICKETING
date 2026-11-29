export interface SuKienDienBien {
  loai: 'BAN' | 'GIA' | 'DE_XUAT' | 'DAT_LAI';
  khuVucId: number;
  huong: 'TANG' | 'GIAM' | null;
  text: string;
}
export function soSanhSoLieu(
  truoc: ReadonlyArray<Record<string, unknown>> | null | undefined,
  sau: ReadonlyArray<Record<string, unknown>> | null | undefined,
): SuKienDienBien[];
