export const REVENUE_GUARD_VERSION: 'v1';
export const DEFAULT_ELASTICITY: number;

export type RevenueWarning =
  | 'DUOI_MUC_HOA_VON'
  | 'CAO_HON_THI_TRUONG'
  | 'TIN_HIEU_CAU_BAT_THUONG'
  | 'GIAM_GIA_KHONG_BU_DOANH_THU';

/** Một dòng của RPC chi_so_doanh_thu (hợp đồng (2), phiên bản v1). */
export interface NguCanhDoanhThu {
  khu_vuc_id: number;
  doanh_thu_da_chot: number;
  so_giu_sach: number;
  so_ban_6h_sach: number;
  ve_du_kien_con_lai: number;
  do_co_gian: number;
  co_bat_thuong: boolean;
  trang_thai: 'DA_LOC' | 'KHONG_LOC';
  phien_ban: 'v1';
  so_giu_tho?: number;
  so_ban_6h_tho?: number;
  ve_con_trong?: number;
  gia_hien_hanh?: number;
  gia_hoa_von?: number | null;
  gia_tham_chieu_p75?: number | null;
}

export interface RevenueGuardOptions {
  mode?: 'CHAN' | 'CANH_BAO';
  marketMarkup?: number;
  currentPrice?: number;
}

export interface RevenueGuardResult {
  allow: boolean;
  skipReason: 'GIAM_GIA_KHONG_BU_DOANH_THU' | null;
  warnings: RevenueWarning[];
  revenueBefore: number | null;
  revenueAfter: number | null;
}

export function evaluateRevenue(
  proposal: { currentPrice: number; proposedPrice: number | null; shouldPropose?: boolean } | null,
  ctx: Partial<NguCanhDoanhThu> | null,
  opts?: RevenueGuardOptions,
): RevenueGuardResult;

export function apDungCauSach<R extends { n_hold?: unknown; so_ban_6h?: unknown; v_actual?: unknown }>(
  row: R,
  ctx: NguCanhDoanhThu | null | undefined,
): R;

/** Lý do bỏ qua thêm sau engine: RevenueGuard hoặc tạm giữ giá khi cầu bất thường (chống bot). */
export type LyDoBoQuaSauEngine = 'GIAM_GIA_KHONG_BU_DOANH_THU' | 'TAM_GIU_GIA_CAU_BAT_THUONG';

export function ketHopRevenueGuard<E extends { shouldPropose: boolean; skipReasons: string[]; warnings: string[]; proposedPrice: number | null }>(
  engine: E,
  ctx: NguCanhDoanhThu | null | undefined,
  opts?: RevenueGuardOptions,
): E & { doanhThu?: { truoc: number; sau: number } | null };

export function layNguCanhDoanhThu(
  client: unknown,
  rows: ReadonlyArray<{ suat_dien_id: number; dang_mo_ban: boolean }>,
  onLoi?: (suatDienId: number, error: unknown) => void,
): Promise<Map<number, NguCanhDoanhThu>>;
