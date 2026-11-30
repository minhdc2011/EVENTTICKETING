export type TruongThu = 'bienDoPhanTram' | 'nguongThap' | 'nguongCao' | 'trongSoLapDay' | 'trongSoTocDo' | 'trongSoThoiGian';
export type ThuThongSo = {mau: string | null; truong: Partial<Record<TruongThu, string>>};

export const TRUONG_THU: ReadonlyArray<{ma: TruongThu; nhan: string}>;
export const THU_RONG: ThuThongSo;
export function dangThu(thu: ThuThongSo | null | undefined): boolean;
export function chonMauThu(ma: string): ThuThongSo;
export function kiemTraTruongThu(truong: Partial<Record<TruongThu, string>> | null | undefined): Partial<Record<TruongThu, string>>;

export type QuyTacThu = {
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
export function taoQuyTacThu(quyTacLuu: QuyTacThu, thu: ThuThongSo | null | undefined): {quyTac: QuyTacThu; loi: string | null};

export interface ChiSoOnDinh {
  soLanDoiGia: number;
  daoDongPhanTram: number;
  giaCuoi: number;
  ngayChamSan: number;
  ngayChamTran: number;
  buocLonNhatPhanTram: number;
}
export function chiSoOnDinh(kq: unknown, quyTac: QuyTacThu): ChiSoOnDinh | null;
export function dienThongSoThuVaoForm<T extends Record<string, unknown>>(values: T, thu: ThuThongSo | null | undefined): T;
