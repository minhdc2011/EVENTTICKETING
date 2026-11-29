export function nguongToiDa(bienDo: unknown): number;
export function kiemTraNguong(raw: unknown, toiDa: number): {ok: true; nguong: number} | {ok: false; loi: string};
export function moTaLoiCheDoDuyet(loi: unknown): string;
export function moTaMotLanTuDuyet(p: {
  tenKhu: string;
  giaCu: number;
  giaMoi: number;
  tyLePhanTram: number;
  nguongPhanTram?: number | null;
}): string;
export function docLyDoTuDong(lyDo: unknown): {nguong: number | null; tyLe: number | null} | null;
