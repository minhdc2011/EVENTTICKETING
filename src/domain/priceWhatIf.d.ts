export const CHU_KY_GIO: number;
export const TOI_DA_CHU_KY: number;

export interface KichBanCau {
  ma: string;
  nhan: string;
  moTa: string;
  he: (viTri: number) => number;
}
export interface DoNhayGia {
  ma: string;
  nhan: string;
  moTa: string;
  epsilon: number;
}
export const KICH_BAN_CAU: ReadonlyArray<KichBanCau>;
export const DO_NHAY_GIA: ReadonlyArray<DoNhayGia>;

export interface QuyTacWhatIf {
  giaGoc: number | null;
  giaSan: number | null;
  giaTran: number | null;
  buocNhay?: number | null;
  bienDo?: number | null;
  nguongThap?: number | null;
  nguongCao?: number | null;
  trongSoLapDay?: number | null;
  trongSoTocDo?: number | null;
  trongSoThoiGian?: number | null;
}

export interface WhatIfInput {
  quyTac: QuyTacWhatIf;
  giaHienHanh: number | null;
  nTotal: number | null;
  nSold: number | null;
  nHold?: number | null;
  gioConLai: number | null;
  kichBan: string;
  doNhay: string;
  u0?: number | null;
}

export interface KetQuaChay {
  doanhThu: number;
  daBan: number;
  conLai: number;
  hetVeLuc: number | null;
  soLanDoi: number;
  giaCuoi: number;
  diemGia: Array<{h: number; gia: number}>;
  diemDoanhThu: Array<{h: number; v: number}>;
}

export type WhatIfKetQua =
  | {ok: false; lyDo: 'THIEU_DU_LIEU' | 'DU_LIEU_KHONG_HOP_LE' | 'HET_VE_TRONG'}
  | {
      ok: true;
      chuKyGio: number;
      soChuKy: number;
      conTrongBanDau: number;
      giaCoDinh: number;
      coDinh: KetQuaChay;
      dong: KetQuaChay;
      chenhLech: number;
      tyLe: number | null;
      huong: 'TANG' | 'GIAM' | 'NGANG';
    };

export function moPhongWhatIf(p: WhatIfInput | null | undefined): WhatIfKetQua;
