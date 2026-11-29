export const HIEU_LUC_CHI_BAO_GIO: number;

export interface BienDongCongKhai {
  khuVucId: number;
  giaCu: number;
  giaMoi: number;
  thoiGian: number;
}

export interface ChiBaoGia {
  huong: 'TANG' | 'GIAM';
  giaCu: number;
  phanTram: number;
  thoiGianText: string;
  nhanNgan: string;
  mota: string;
}

export function chuanHoaBienDongCongKhai(row: unknown): BienDongCongKhai | null;
export function thoiGianDoiGia(thoiGian: number, now: number): string;
export function chiBaoBienDongGia(p: {
  bienDong: BienDongCongKhai | null | undefined;
  giaHienHanh: unknown;
  now: number;
}): ChiBaoGia | null;
export function gomBienDongTheoKhu(rows: unknown): Map<number, BienDongCongKhai>;
