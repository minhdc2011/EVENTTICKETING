import {isSupabaseConfigured, runtimeConfig} from '../config/runtime';
import {chuanHoaBaoCao} from '../domain/antiBotReport.js';
import type {BaoCaoChongBot, CheDoChongBot} from '../domain/antiBotReport';
import {requireSupabaseClient} from './supabaseClient';

export class AntiBotServiceError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = 'AntiBotServiceError';
  }
}

function thongBao(error: {code?: string; message: string}): string {
  if (error.code === '42501') return 'Bạn không có quyền xem hoặc đổi cấu hình chống bot của sự kiện này.';
  if (error.code === '42883' || error.code === 'PGRST202') return 'Máy chủ chưa có tính năng chống bot (chưa áp migration).';
  return error.message;
}

function canKetNoi() {
  if (runtimeConfig.useMockData || !isSupabaseConfigured()) {
    throw new AntiBotServiceError('Chống bot cần kết nối cơ sở dữ liệu thật, không có ở chế độ mô phỏng.');
  }
}

export async function layBaoCaoChongBot(suKienId: number): Promise<BaoCaoChongBot> {
  canKetNoi();
  const {data, error} = await requireSupabaseClient().rpc('bao_cao_chong_bot', {p_su_kien_id: suKienId});
  if (error) throw new AntiBotServiceError(thongBao(error), error.code);
  return chuanHoaBaoCao(data);
}

export async function datCheDoChongBot(suKienId: number, cheDo: CheDoChongBot): Promise<void> {
  canKetNoi();
  const {error} = await requireSupabaseClient().rpc('luu_cau_hinh_chong_bot', {p_su_kien_id: suKienId, p_che_do: cheDo});
  if (error) throw new AntiBotServiceError(thongBao(error), error.code);
}
