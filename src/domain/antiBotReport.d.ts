export type CheDoChongBot = 'TAT' | 'GIAM_SAT' | 'BAO_VE';
export const CHE_DO_CHONG_BOT: ReadonlyArray<{ma: CheDoChongBot; ten: string; moTa: string}>;
export function nhanLyDo(ma: unknown): string;
export type BaoCaoChongBot = {
  cheDo: CheDoChongBot;
  mohinh: string | null;
  soLuotDaCham: number;
  soLuotBiGanCo: number;
  tyLeGanCo: number;
  soVeBiGanCoDangGiu: number;
  lyDoPhoBien: Array<{ma: string; nhan: string; soLuot: number}>;
  luotNghiNgo: Array<{giuChoId: string; taiKhoan: string; diem: number | null; lyDo: string[]; trangThai: string; luc: string | null}>;
  cumTaiKhoanCungPhien: Array<{soTaiKhoan: number; soVe: number}>;
  taiKhoanChamNguongTocDo: number;
  soKhuCauBatThuong: number;
};
export function chuanHoaBaoCao(raw: unknown): BaoCaoChongBot;
