export interface MauThietLap {
  ma: string;
  nhan: string;
  moTa: string;
  sanPhanTram: number;
  tranPhanTram: number;
  bienDo: number;
}
export const MAU_THIET_LAP: ReadonlyArray<MauThietLap>;
export function buocGiaTheoGia(gia: number): number;
export function tinhMauThietLap(
  ma: string,
  giaGoc: unknown,
): {
  giaGoc: string;
  giaSan: string;
  giaTran: string;
  buocNhayGia: string;
  bienDoToiDa: string;
  nguongLapDayThap: string;
  nguongLapDayCao: string;
  trongSoLapDay: string;
  trongSoTocDoBan: string;
  trongSoThoiGian: string;
  trangThaiKichHoat: boolean;
} | null;
export function moTaMauDaDien(ma: string, giaTri: ReturnType<typeof tinhMauThietLap>): string;
