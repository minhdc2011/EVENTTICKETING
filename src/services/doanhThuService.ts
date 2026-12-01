/**
 * Huyền: dịch vụ giao diện Module A (kế hoạch doanh thu) và Module B (số liệu RevenueGuard).
 * Chỉ gọi RPC bằng phiên Supabase hiện có (khóa anon + đăng nhập BTC); không có nhánh mock.
 */
import {runtimeConfig} from '../config/runtime';
import {requireSupabaseClient} from './supabaseClient';
import {docKichBan, docThamChieu} from '../domain/doanhThuView.js';
import type {KichBanDoanhThu, TruongKeHoach} from '../domain/doanhThuView';
import type {NguCanhDoanhThu} from '../domain/revenueGuard';

export class DoanhThuServiceError extends Error {
  code: string | null;
  constructor(message: string, code: string | null = null) {
    super(message);
    this.name = 'DoanhThuServiceError';
    this.code = code;
  }
}

export const THONG_BAO_CAN_SUPABASE =
  'Mục này cần nối Supabase thật (đặt VITE_USE_MOCK_DATA=false), không chạy ở chế độ dữ liệu mẫu.';

export function laCheDoMock(): boolean {
  return runtimeConfig.useMockData;
}

function dichLoi(e: {message?: string; code?: string} | null): DoanhThuServiceError {
  const code = e?.code ?? null;
  const msg = e?.message ?? '';
  if (code === '42501' || /KHONG_CO_QUYEN/.test(msg)) return new DoanhThuServiceError('Tài khoản này không có quyền với sự kiện này.', code);
  if (code === '28000') return new DoanhThuServiceError('Phiên đăng nhập đã hết, hãy đăng nhập lại.', code);
  if (code === 'PGRST202') return new DoanhThuServiceError('CSDL chưa có hàm này: hãy chạy migration của Huyền (supabase db reset).', code);
  return new DoanhThuServiceError(msg || 'Lỗi không xác định khi gọi máy chủ.', code);
}

type LooseRpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: {message?: string; code?: string} | null}>;

export async function goiRpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (laCheDoMock()) throw new DoanhThuServiceError(THONG_BAO_CAN_SUPABASE, 'MOCK');
  const client = requireSupabaseClient();
  const rpc = client.rpc.bind(client) as unknown as LooseRpc;
  const {data, error} = await rpc(fn, args);
  if (error) throw dichLoi(error);
  return data as T;
}


export type GoiYKhungGia = {khu_vuc_id: number; gia_san_goi_y: number | null; gia_tran_goi_y: number | null; nguon: string | null};
export type DongChiSoDoanhThu = NguCanhDoanhThu & {
  khu_vuc_id: number;
  so_giu_tho: number | null;
  so_ban_6h_tho: number | null;
  so_giu_sach: number | null;
  so_ban_6h_sach: number | null;
  trang_thai: string | null;
};

export async function luuKeHoachDoanhThu(suatDienId: number, keHoach: Partial<Record<TruongKeHoach, number>>): Promise<void> {
  await goiRpc('luu_ke_hoach_doanh_thu', {p_suat_dien_id: suatDienId, p_ke_hoach: keHoach});
}

export async function tinhKichBanDoanhThu(suatDienId: number): Promise<KichBanDoanhThu | {coKeHoach: false}> {
  return docKichBan(await goiRpc('tinh_kich_ban_doanh_thu', {p_suat_dien_id: suatDienId}));
}

export async function tinhGiaThamChieu(khuVucId: number) {
  return docThamChieu(await goiRpc('tinh_gia_tham_chieu', {p_khu_vuc_id: khuVucId, p_k: 7}));
}

export async function layGoiYKhungGia(suatDienId: number): Promise<GoiYKhungGia[]> {
  const data = await goiRpc<unknown>('lay_goi_y_khung_gia', {p_suat_dien_id: suatDienId});
  return (Array.isArray(data) ? data : []) as GoiYKhungGia[];
}

export async function layChiSoDoanhThu(suatDienId: number): Promise<DongChiSoDoanhThu[]> {
  const data = await goiRpc<unknown>('chi_so_doanh_thu', {p_suat_dien_id: suatDienId});
  return (Array.isArray(data) ? data : []) as DongChiSoDoanhThu[];
}

export type ThamChieuMoi = {
  tenSuKien: string; tenHangVe: string; giaVe: number; thanhPho?: string; theLoai?: string;
  sucChua?: number; hangNgheSi?: number; viTriHangVe?: number; ngayDienRa?: string; nguonURL?: string;
};
export async function themGiaThamChieu(toChucId: string, duLieu: ThamChieuMoi): Promise<void> {
  await goiRpc('them_gia_tham_chieu', {p_to_chuc_id: toChucId, p_du_lieu: duLieu});
}
