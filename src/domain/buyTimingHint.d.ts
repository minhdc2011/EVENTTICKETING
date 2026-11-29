export interface GoiYMua {
  muc: 'NEN_MUA_SOM' | 'ON_DINH' | 'CO_THE_CHO';
  tieuDe: string;
  lyDo: string[];
  apLuc: number;
}

export function goiYThoiDiemMua(p: {
  tong: unknown;
  conLai: unknown;
  gioConLai: unknown;
  bienDong?: {giaCu: number; giaMoi: number; thoiGian: number} | null;
  now: number;
}): GoiYMua | null;

export const LUU_Y_GOI_Y: string;
