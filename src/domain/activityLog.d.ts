export interface DongHoatDong {
  loai: string;
  luc: number | null;
  text: string;
  huong: 'TANG' | 'GIAM' | null;
  nhom: 'MUA' | 'GIA' | 'DE_XUAT';
}
export function dinhDangHoatDong(item: unknown): DongHoatDong | null;
export function dinhDangNhatKy(mang: unknown): DongHoatDong[];
