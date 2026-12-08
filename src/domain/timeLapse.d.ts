export interface KichBanTimeLapse {
  ma: string;
  nhan: string;
  moTa: string;
  he: number;
}
export const KICH_BAN_TIME_LAPSE: ReadonlyArray<KichBanTimeLapse>;
export const SO_NGAY_MAC_DINH: number;
export const SO_NGAY_TOI_DA: number;

export type CheDoTimeLapse = {kieu: 'DUYET_TAT_CA'} | {kieu: 'TU_DUYET'; nguongPhanTram: number};

export interface NgayTimeLapse {
  ngay: number;
  banTrongNgay: number;
  daBan: number;
  tyLeLapDay: number;
  giaNeuDuyet: number;
  giaNeuKhongDuyet: number;
  deXuat: {gia: number; phanTram: number; apDung: boolean; tyLeLapDay: number | null} | null;
  giaSauDeXuat: number;
}

export interface TongKetTimeLapse {
  daBan: number;
  nTotal: number;
  tyLeLapDay: number;
  giaCuoiNeuDuyet: number;
  giaCuoiNeuKhongDuyet: number;
  doanhThuNeuDuyet: number;
  doanhThuNeuKhongDuyet: number;
  chenhLech: number;
  soLanDoiGia: number;
  soDeXuatChoDuyetTay: number;
}

export type KetQuaTimeLapse =
  | {ok: false; lyDo: 'THIEU_DU_LIEU' | 'KHUNG_GIA_KHONG_HOP_LE'}
  | {ok: true; soNgay: number; soNgayBan: number; cheDo: CheDoTimeLapse; kichBan: string; ngay: NgayTimeLapse[]; tongKet: TongKetTimeLapse};

export function chayTimeLapse(p: {
  quyTac: {
    giaGoc: unknown;
    giaSan: unknown;
    giaTran: unknown;
    buocNhay?: unknown;
    bienDo?: unknown;
    nguongThap?: unknown;
    nguongCao?: unknown;
    trongSoLapDay?: unknown;
    trongSoTocDo?: unknown;
    trongSoThoiGian?: unknown;
  };
  nTotal: unknown;
  gioMoBan?: unknown;
  duongCong?: readonly number[] | null;
  kichBan: string;
  soNgay: number;
  cheDo?: CheDoTimeLapse;
}): KetQuaTimeLapse;
