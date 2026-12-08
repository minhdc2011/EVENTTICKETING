export const MA_YEU_TO: Readonly<{LAP_DAY: 'LAP_DAY'; TOC_DO: 'TOC_DO'; THOI_GIAN: 'THOI_GIAN'}>;
export const THANG_YEU_TO_TOI_DA: number;

export function dinhDangPhanTram(x: unknown, opts?: {dau?: boolean}): string;

export type HuongYeuTo = 'TANG' | 'GIAM' | 'GIU';

export interface YeuToGia {
  ma: 'LAP_DAY' | 'TOC_DO' | 'THOI_GIAN';
  nhan: string;
  /** Đóng góp vào giá mục tiêu, tính theo giá gốc (0,13 = +13%); null khi thiếu dữ liệu. */
  delta: number | null;
  huong: HuongYeuTo;
  giaiThich: string;
}

export interface GiaiThichYeuToInput {
  r?: unknown;
  u?: unknown;
  tRem?: unknown;
  /** Vé/giờ lúc đề xuất; có cả hai thì tốc độ được làm mượt như engine, không thì dùng thẳng u. */
  tocDoThucTe?: unknown;
  tocDoKyVong?: unknown;
  /** Giờ từ lúc mở bán tới lúc đề xuất và tổng giờ bán. */
  gioDaMo?: unknown;
  tongGioBan?: unknown;
  duongCong?: readonly number[] | null;
  giaGoc?: unknown;
  giaSan?: unknown;
  giaTran?: unknown;
  nguongThap?: unknown;
  nguongCao?: unknown;
  trongSoLapDay?: unknown;
  trongSoTocDo?: unknown;
  trongSoThoiGian?: unknown;
}

export interface GiaiThichYeuToResult {
  yeuTo: YeuToGia[];
  tong: number | null;
  giaTho: number | null;
  duDuLieu: boolean;
}

export function giaiThichYeuTo(input: GiaiThichYeuToInput | null | undefined): GiaiThichYeuToResult;

export interface TacDongDoanhThu {
  conTrong: number;
  doanhThuGiu: number;
  doanhThuDuyet: number;
  chenhLech: number;
  hoaVonKhoiLuong: number;
  huong: HuongYeuTo;
}

export function tacDongDoanhThu(input?: {
  giaHienHanh?: unknown;
  giaDeXuat?: unknown;
  nTotal?: unknown;
  nSold?: unknown;
  nHold?: unknown;
}): TacDongDoanhThu | null;

export interface NhatKyGiaDong {
  nhatKyId: number | null;
  khuVucId: number;
  deXuatId: number | null;
  giaCu: number;
  giaMoi: number;
  tyLePhanTram: number | null;
  loaiBienDong: string;
  lyDo: string;
  nguoiThucHienId: string | null;
  thoiGian: number;
}

export function chuanHoaNhatKy(row: unknown): NhatKyGiaDong | null;

export interface DiemGia {
  t: number;
  gia: number;
}
export interface MocDoiGia {
  t: number;
  giaCu: number;
  giaMoi: number;
  loai: string;
}

export function xayChuoiGia(
  nhatKy: Array<NhatKyGiaDong | null> | null | undefined,
  opts: {giaHienHanh?: unknown; now: number},
): {diem: DiemGia[]; moc: MocDoiGia[]; coBienDong: boolean};
export interface DongKePhach {
  ma: 'DANG_BAN' | 'MUON' | 'GIOI_HAN' | 'DE_XUAT';
  nhan: string;
  noiDung: string;
}
export function kePhachDeXuatGia(p: {
  giaHienHanh: unknown;
  giaDeXuat: unknown;
  giaGoc?: unknown;
  bienDo?: unknown;
  giaSan?: unknown;
  giaTran?: unknown;
  buocNhay?: unknown;
  giaiThich: GiaiThichYeuToResult;
}): DongKePhach[] | null;
