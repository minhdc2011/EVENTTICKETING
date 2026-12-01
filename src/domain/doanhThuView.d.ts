import type {NguCanhDoanhThu} from './revenueGuard';
export function dinhDangTien(v: unknown): string;
export function dinhDangTyLe(v: unknown, soLe?: number): string;
export function dinhDangTienGon(v: unknown): string;
export type TruongKeHoach = 'chiPhiCoDinh' | 'chiPhiBienDoiMoiVe' | 'phiNenTangPhanTram' | 'loiNhuanMucTieu' | 'hangNgheSi';
export const TRUONG_KE_HOACH: ReadonlyArray<{key: TruongKeHoach; nhan: string; goiY: string; min: number; max: number; batBuoc?: boolean; nguyen?: boolean}>;
export function kiemTraKeHoach(form: Partial<Record<TruongKeHoach, string>>): {
  ok: boolean;
  loi: Partial<Record<TruongKeHoach, string>>;
  payload: Partial<Record<TruongKeHoach, number>>;
};
export interface KichBanDoanhThu {
  coKeHoach: true;
  doCoGian: number | null;
  tyLeHoaVon: number | null;
  tyLeDatMucTieu: number | null;
  canhBao: string | null;
  kichBan: Array<{ma: string; nhan: string; heSo: number | null; soVeBan: number | null; doanhThuGop: number | null; loiNhuan: number | null}>;
  khuVuc: Array<{khuVucId: number | null; soVe: number | null; gia: number | null; p25: number | null; p50: number | null; p75: number | null;
    doTinCay: string; tyLeLapDayDuBao: number | null; giaHoaVon: number | null; duoiHoaVon: boolean}>;
}
export function docKichBan(raw: unknown): KichBanDoanhThu | {coKeHoach: false};
export const NHAN_DO_TIN_CAY: Readonly<Record<string, string>>;
export function docThamChieu(raw: unknown): {
  soMau: number; p25: number | null; p50: number | null; p75: number | null; doTinCay: string;
  langGieng: Array<{ten: string; hangVe: string; gia: number | null; khoangCach: number | null; nguon: string | null}>;
};
export const NHAN_NGUON_GOI_Y: Readonly<Record<string, string>>;
export function thuRevenueGuard(ctx: Partial<NguCanhDoanhThu> | null | undefined, giaMoi: unknown):
  | {hopLe: false; loi: string}
  | {hopLe: true; choPhep: boolean; ketLuan: string; truoc: number | null; sau: number | null; canhBao: string[]};
export type TruongThamChieu = 'tenSuKien' | 'theLoai' | 'thanhPho' | 'ngayDienRa' | 'sucChua' | 'hangNgheSi' | 'tenHangVe' | 'viTriHangVe' | 'giaVe' | 'nguonURL';
export const TRUONG_THAM_CHIEU: ReadonlyArray<{key: TruongThamChieu; nhan: string; kieu: 'chu' | 'so' | 'url' | 'ngay' | 'chon'; goiY?: string; min?: number; max?: number; nguyen?: boolean}>;
export function kiemTraThamChieu(form: Partial<Record<TruongThamChieu, string>>): {
  ok: boolean;
  loi: Partial<Record<TruongThamChieu, string>>;
  payload: Record<string, string | number>;
};
export function docSoNhap(v: unknown): number | null;
export const THE_LOAI_SU_KIEN: ReadonlyArray<{ma: string; nhan: string}>;
