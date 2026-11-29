export type MucGia = 'CHUA_BAT' | 'HET_VE' | 'CHO_DUYET' | 'NEN_TANG' | 'NEN_GIAM' | 'HOP_LY' | 'THIEU_SO_LIEU';

export interface DanhGiaGia {
  daBan: number | null;
  conLai: number | null;
  /** (đã bán + 0,5 × đang giữ) / tổng, 0 đến 1. */
  tyLeBan: number | null;
  /** (giá hiện tại − giá gốc) / giá gốc. */
  soVoiGoc: number | null;
  /** Vị trí trong khung sàn–trần, 0 đến 1. */
  viTriKhung: number | null;
  muc: MucGia;
  nhanXet: string;
}

export function danhGiaGiaKhu(p: {
  nTotal: unknown;
  nSold: unknown;
  nHold?: unknown;
  giaHienHanh: unknown;
  giaGoc?: unknown;
  giaSan?: unknown;
  giaTran?: unknown;
  tRemGio?: unknown;
  coQuyTac?: boolean;
  kichHoat?: boolean;
  coPending?: boolean;
}): DanhGiaGia;
