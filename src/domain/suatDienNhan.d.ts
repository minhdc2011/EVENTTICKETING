export type NhanSuatDien = {
  viTri: number;
  tong: number;
  gio: string;
  trangThai: string;
  nhan: string;
  nhanNgan: string;
};

export function nhanTrangThaiSuat(ma: string | null | undefined): string;
export function dinhDangGioSuat(thoiGianBatDau: string | number | Date | null | undefined): string;
export function nhanCacSuatDien(
  rows: ReadonlyArray<{suat_dien_id: number; thoi_gian_bat_dau?: string | null; trang_thai_suat?: string | null}>,
): Map<number, NhanSuatDien>;
