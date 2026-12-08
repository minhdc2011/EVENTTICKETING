/**
 * Dịch vụ client cho các RPC định giá W2 + T1 duyệt/từ chối giá (luu_quy_tac_gia,
 * lay_so_lieu_dinh_gia, luu_de_xuat_gia, het_han_de_xuat_gia, mo_phong_nhu_cau,
 * duyet_de_xuat_gia, tu_choi_de_xuat_gia).
 *
 * - Nhánh thật: chỉ gọi RPC bằng phiên Supabase hiện có (requireSupabaseClient, khóa anon).
 *   Không ghi trực tiếp bảng nào; chỉ ĐỌC QUY_TAC_GIA.NgayCapNhat (PriceGuard) và
 *   DE_XUAT_GIA (danh sách đề xuất theo khu vực thuộc sự kiện) và NHAT_KY_GIA (lịch sử giá, RLS chỉ
 *   cho thành viên tổ chức đọc).
 *   Lỗi mạng/quyền/thiếu cấu hình được ném ra, không bao giờ chuyển sang mock.
 * - Nhánh mock: chỉ khi runtimeConfig.useMockData bật; dùng src/domain/mockPricing.js (T6)
 *   và lưu trạng thái vào localStorage dưới khóa riêng.
 * - Cờ mở bán lấy từ dang_mo_ban do T2 trả về; không suy ra từ TrangThai/TrangThaiMoBan.
 */
import type {SupabaseClient} from '@supabase/supabase-js';
import {runtimeConfig} from '../config/runtime';
import type {Database} from '../types/database.types';
import {requireSupabaseClient} from './supabaseClient';
import {computePriceProposal, gioDaMoBan, ruleFromQuyTacGia} from '../domain/pricingEngine.js';
import {layNguCanhDoanhThu} from '../domain/revenueGuard.js';
import {NHIP_MAC_DINH, docNhipBan, ganDuongCong, laMaNhip} from '../domain/duongCongBan.js';
import {gomBienDongTheoKhu, type BienDongCongKhai} from '../domain/priceChangeBadge.js';
import type {
  PriceProposalResult,
  PricingAlertType,
  PricingInput,
  PricingSkipReason,
} from '../domain/pricingEngine';
import {
  NHAN_MO_PHONG,
  createMockState,
  datCheDoDuyetGia as datCheDoDuyetMock,
  datCheDoThuNghiem as datCheDoThuNghiemMock,
  datLaiSuKienThuNghiem as datLaiSuKienThuNghiemMock,
  deXuatTuDong,
  duyetDeXuatGia as duyetDeXuatMock,
  hetHanDeXuatGia,
  layDeXuatGia as layDeXuatMock,
  laySoLieuDinhGia as laySoLieuMock,
  luuQuyTacGia as luuQuyTacMock,
  moPhongNhuCau as moPhongNhuCauMock,
  toIso,
  tuChoiDeXuatGia as tuChoiDeXuatMock,
  tuDuyetDeXuatGia as tuDuyetDeXuatMock,
} from '../domain/mockPricing.js';
import {
  LY_DO_QUY_TAC_THAY_DOI,
  PricingServiceError,
  chayDinhGiaNgayLogic,
  docDanhSachDeXuatThat,
  duyetDeXuatGiaThat,
  formatLyDoDeXuat,
  ghepDanhSachDeXuat,
  nangCapTrangThaiV1,
  phanHoiKhongHopLe,
  taoKhoPhienMock,
  tuChoiDeXuatGiaThat,
} from '../domain/pricingServiceCore.js';
import type {
  KetQuaDaDuyetCore,
  KetQuaDaTuChoiCore,
  KetQuaHetHanCore,
  PhienMockCore,
  PricingServiceErrorOptions,
  RpcClientLike,
} from '../domain/pricingServiceCore';
import type {
  CanhBaoNgoaiKhung,
  KichBanMoPhong,
  MockLoiDuyet,
  MockMaChan,
  MockNguoiDung,
  MockNow,
  MockPricingSeed,
  MockPricingState,
  MoPhongNhuCauResult,
} from '../domain/mockPricing';
import {DEMO_KHU_IDS, DEMO_NGUOI_DUNG, docGiaDemo, khoiTaoDemoPricing} from '../domain/pricingMockDemo.js';
import {phatThongBaoGiaMock} from '../domain/priceRealtime.js';
import {chuanHoaNhatKy} from '../domain/priceInsight.js';
import type {NhatKyGiaDong} from '../domain/priceInsight';

export {PricingServiceError, DEMO_NGUOI_DUNG};
export type {PricingServiceErrorOptions};

// ---------------------------------------------------------------------------
// Kiểu công khai
// ---------------------------------------------------------------------------

export const KHOA_LUU_TRU_MO_PHONG = 'eventticketing.pricing.mock.v1';

export type NguonDuLieu = 'THAT' | 'MO_PHONG';

export interface ThongTinLuuTru {
  /** Nơi trạng thái mock đang được giữ. */
  luuTru: 'LOCAL_STORAGE' | 'BO_NHO';
  /** true nếu dữ liệu đã lưu bị hỏng/sai dạng và đã được đặt lại. */
  duLieuHong: boolean;
  /** Mô tả bằng tiếng Việt khi luuTru = BO_NHO hoặc duLieuHong; ngược lại null. */
  canhBao: string | null;
}

export interface DichVuMeta {
  nguon: NguonDuLieu;
  /** Chỉ có ở nhánh mock; nhánh thật luôn null. */
  luuTru: ThongTinLuuTru | null;
}

export interface KhoLuuTru {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PricingServiceOptions {
  /** Chỉ dùng ở nhánh thật; mặc định requireSupabaseClient(). */
  client?: SupabaseClient<Database>;
  /** Nhánh mock: kho lưu trữ; null = không có localStorage; bỏ trống = localStorage của trình duyệt. */
  storage?: KhoLuuTru | null;
  /** Nhánh mock: dữ liệu gieo khi chưa có/hỏng trạng thái đã lưu. */
  seed?: MockPricingSeed;
  /** Nhánh mock: thời điểm giả lập; mặc định Date.now(). */
  now?: MockNow;
  /** Nhánh mock: thông tin người dùng hiện tại để kiểm quyền đọc/duyệt/từ chối đề xuất. */
  nguoiDung?: MockNguoiDung | null;
}

export interface QuyTacHienHanh {
  quyTacGiaId: number;
  kichHoat: boolean;
  giaGoc: number | null;
  giaSan: number | null;
  giaTran: number | null;
  buocNhayGia: number | null;
  bienDoToiDa: number | null;
  nguongLapDayThap: number | null;
  nguongLapDayCao: number | null;
  trongSoLapDay: number | null;
  trongSoTocDoBan: number | null;
  trongSoThoiGian: number | null;
}

export interface DeXuatGiaItem {
  deXuatId: number;
  trangThai: string;
  giaHienTai: number | null;
  giaDeXuat: number;
  giaTinhToanTho: number | null;
  tyLeLapDay: number | null;
  tocDoThucTe: number | null;
  tocDoKyVong: number | null;
  soGioConLai: number | null;
  loaiCanhBao: string | null;
  coCanhBaoVuotKhung: boolean;
  lyDo: string | null;
  thoiGianDeXuat: string;
  hetHanLuc: string | null;
  conHieuLuc: boolean;
}

export interface KhuVucDeXuatItem {
  khuVucId: number;
  suatDienId: number;
  maKhuVuc: string | null;
  tenKhuVuc: string | null;
  giaHienHanh: number | null;
  dangMoBan: boolean;
  quyTac: QuyTacHienHanh | null;
  r: number | null;
  u: number | null;
  tRem: number | null;
  deXuat: DeXuatGiaItem[];
}

export type LayDanhSachDeXuatResult = DichVuMeta & {
  suKienId: number;
  khuVuc: KhuVucDeXuatItem[];
};

export interface DuyetDeXuatParams {
  ghiChu?: string | null;
  giaDieuChinh?: number | null;
}

export interface TuChoiDeXuatParams {
  lyDo?: string | null;
}

export type DuyetDeXuatGiaResult = DichVuMeta & (KetQuaDaDuyetCore | KetQuaHetHanCore);
export type TuChoiDeXuatGiaResult = DichVuMeta & (KetQuaDaTuChoiCore | KetQuaHetHanCore);

export interface LuuCauHinhGiaParams {
  giaGoc: number;
  giaSan: number;
  giaTran: number;
  buocNhayGia: number;
  bienDoToiDa: number;
  nguongLapDayThap: number;
  nguongLapDayCao: number;
  trongSoLapDay: number;
  trongSoTocDoBan: number;
  trongSoThoiGian: number;
  trangThaiKichHoat: boolean;
}

/** Nhánh thật ném lỗi khi dữ liệu sai (22023/42501...), nhánh mock trả ok:false. */
export type LuuCauHinhGiaResult = DichVuMeta &
  (
    | {
        ok: true;
        quyTacGiaId: number;
        khuVucId: number;
        suatDienId: number;
        suKienId: number;
        taoMoi: boolean;
        canhBao: CanhBaoNgoaiKhung[];
        deXuatHetHieuLuc: number[];
        /** null khi RPC không ghi nhật ký (không có auth.uid()). */
        nhatKyId: number | null;
      }
    | {
        ok: false;
        loi: 'KHU_VUC_KHONG_TON_TAI' | 'QUY_TAC_GIA_KHONG_HOP_LE';
        truong?: string;
      }
  );

export type SoLieuDinhGiaRaw =
  Database['public']['Functions']['lay_so_lieu_dinh_gia']['Returns'][number];

export type SoLieuDinhGiaRow = Omit<
  SoLieuDinhGiaRaw,
  'khu_vuc_id' | 'suat_dien_id' | 'su_kien_id' | 'dang_mo_ban'
> & {
  khu_vuc_id: number;
  suat_dien_id: number;
  su_kien_id: number;
  /** Cờ mở bán do T2 tính theo khu/suất; null từ DB được coi là false (như COALESCE trong SQL). */
  dang_mo_ban: boolean;
  /** Đường cong bán lũy kế (11 điểm) của sự kiện, dùng để tính tốc độ kỳ vọng. */
  duong_cong?: number[];
};

export type SoLieuDinhGiaResult = DichVuMeta & {hang: SoLieuDinhGiaRow[]};

export type HetHanDeXuatResult = DichVuMeta & {
  suKienId: number;
  deXuatHetHan: number[];
  soLuong: number;
};

export type MoPhongNhuCauServiceResult = MoPhongNhuCauResult & DichVuMeta;

export type LyDoBoQuaKhu =
  | PricingSkipReason
  | 'SUAT_DIEN_KHONG_MO_BAN'
  | typeof LY_DO_QUY_TAC_THAY_DOI;

interface KhuBase {
  khuVucId: number;
  suatDienId: number;
}

export type KetQuaKhu =
  | (KhuBase & {
      ketQua: 'DA_LUU';
      deXuatId: number;
      giaDeXuat: number;
      giaHienTai: number;
      loaiCanhBao: PricingAlertType;
      deXuatHetHan: number[];
    })
  | (KhuBase & {
      ketQua: 'BI_CHAN';
      maChan: MockMaChan;
      nhatKyId: number | null;
      deXuatHetHan: number[];
    })
  | (KhuBase & {
      ketQua: 'BO_QUA';
      lyDoBoQua: LyDoBoQuaKhu[];
    })
  | (KhuBase & {
      ketQua: 'LOI';
      loi: string;
    });

export type ChayDinhGiaNgayResult = DichVuMeta & {
  suKienId: number;
  hetHan: {deXuatHetHan: number[]; soLuong: number};
  theoKhu: KetQuaKhu[];
};

// ---------------------------------------------------------------------------
// Kiểu phản hồi RPC thật (khác mock: không có nhan/moPhong ở vài nhánh, không có LOI)
// ---------------------------------------------------------------------------

type LuuQuyTacGiaThat = {
  quyTacGiaId: number;
  khuVucId: number;
  suatDienId: number;
  suKienId: number;
  taoMoi: boolean;
  canhBao: CanhBaoNgoaiKhung[];
  deXuatHetHieuLuc: number[];
  nhatKyId: number | null;
};

type LuuDeXuatGiaThat =
  | {
      ketQua: 'DA_LUU';
      deXuatId: number;
      khuVucId: number;
      suKienId: number;
      giaDeXuat: number;
      giaHienTai: number;
      loaiCanhBao: PricingAlertType;
      moPhong: boolean;
      deXuatHetHan: number[];
    }
  | {
      ketQua: 'BI_CHAN';
      maChan: MockMaChan;
      nhatKyId: number | null;
      deXuatHetHan: number[];
    };

type HetHanThat = {suKienId: number; deXuatHetHan: number[]; soLuong: number};

// ---------------------------------------------------------------------------
// Type guard nhỏ cho JSONB
// ---------------------------------------------------------------------------

type JsonRecord = Record<string, unknown>;

function laBanGhi(v: unknown): v is JsonRecord {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function laSo(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function laSoHoacNull(v: unknown): v is number | null {
  return v === null || laSo(v);
}

function laMangSo(v: unknown): v is number[] {
  return Array.isArray(v) && v.every(laSo);
}

const MA_CHAN_HOP_LE: readonly MockMaChan[] = [
  'QUY_TAC_KHONG_TON_TAI',
  'LIEN_KET_KHONG_HOP_LE',
  'QUY_TAC_DA_THAY_DOI',
  'QUY_TAC_TAT',
  'SUAT_DIEN_KHONG_MO_BAN',
  'GIA_KHONG_HOP_LE',
  'GIA_HIEN_HANH_KHONG_HOP_LE',
  'NGOAI_KHUNG_GIA',
  'VUOT_BIEN_DO',
  'DUOI_BUOC_NHAY',
  'DA_CO_PENDING',
  'THIEU_DU_LIEU',
];

function laMaChan(v: unknown): v is MockMaChan {
  return typeof v === 'string' && MA_CHAN_HOP_LE.some((m) => m === v);
}

function laLoaiCanhBao(v: unknown): v is PricingAlertType {
  return v === 'BINH_THUONG' || v === 'CHAM_GIA_TRAN' || v === 'CHAM_GIA_SAN';
}

function laKichBan(v: unknown): v is KichBanMoPhong {
  return v === 'ban_nhanh' || v === 'ban_cham' || v === 'ban_deu';
}

function laCanhBaoNgoaiKhung(v: unknown): v is CanhBaoNgoaiKhung {
  return (
    laBanGhi(v) &&
    v.ma === 'GIA_HIEN_HANH_NGOAI_KHUNG' &&
    laSo(v.giaHienHanh) &&
    laSo(v.giaSan) &&
    laSo(v.giaTran)
  );
}

function docLuuQuyTacGia(v: unknown): LuuQuyTacGiaThat | null {
  if (!laBanGhi(v)) return null;
  const {canhBao} = v;
  if (
    !laSo(v.quyTacGiaId) ||
    !laSo(v.khuVucId) ||
    !laSo(v.suatDienId) ||
    !laSo(v.suKienId) ||
    typeof v.taoMoi !== 'boolean' ||
    !Array.isArray(canhBao) ||
    !canhBao.every(laCanhBaoNgoaiKhung) ||
    !laMangSo(v.deXuatHetHieuLuc) ||
    !laSoHoacNull(v.nhatKyId)
  ) {
    return null;
  }
  return {
    quyTacGiaId: v.quyTacGiaId,
    khuVucId: v.khuVucId,
    suatDienId: v.suatDienId,
    suKienId: v.suKienId,
    taoMoi: v.taoMoi,
    canhBao,
    deXuatHetHieuLuc: v.deXuatHetHieuLuc,
    nhatKyId: v.nhatKyId,
  };
}

function docHetHan(v: unknown): HetHanThat | null {
  if (!laBanGhi(v)) return null;
  if (!laSo(v.suKienId) || !laMangSo(v.deXuatHetHan) || !laSo(v.soLuong)) return null;
  return {suKienId: v.suKienId, deXuatHetHan: v.deXuatHetHan, soLuong: v.soLuong};
}

function docLuuDeXuatGia(v: unknown): LuuDeXuatGiaThat | null {
  if (!laBanGhi(v) || !laMangSo(v.deXuatHetHan)) return null;
  if (v.ketQua === 'DA_LUU') {
    if (
      !laSo(v.deXuatId) ||
      !laSo(v.khuVucId) ||
      !laSo(v.suKienId) ||
      !laSo(v.giaDeXuat) ||
      !laSo(v.giaHienTai) ||
      !laLoaiCanhBao(v.loaiCanhBao) ||
      typeof v.moPhong !== 'boolean'
    ) {
      return null;
    }
    return {
      ketQua: 'DA_LUU',
      deXuatId: v.deXuatId,
      khuVucId: v.khuVucId,
      suKienId: v.suKienId,
      giaDeXuat: v.giaDeXuat,
      giaHienTai: v.giaHienTai,
      loaiCanhBao: v.loaiCanhBao,
      moPhong: v.moPhong,
      deXuatHetHan: v.deXuatHetHan,
    };
  }
  if (v.ketQua === 'BI_CHAN') {
    if (!laMaChan(v.maChan) || !laSoHoacNull(v.nhatKyId)) return null;
    return {
      ketQua: 'BI_CHAN',
      maChan: v.maChan,
      nhatKyId: v.nhatKyId,
      deXuatHetHan: v.deXuatHetHan,
    };
  }
  return null;
}

function docMoPhongNhuCau(v: unknown): MoPhongNhuCauResult | null {
  if (!laBanGhi(v) || v.nhan !== NHAN_MO_PHONG || v.moPhong !== true) return null;
  if (!laKichBan(v.kichBan) || !laSo(v.suKienId)) return null;
  const {suatBoQua} = v;
  const boQua: Array<{suatDienId: number; lyDo: 'KHONG_MO_BAN'}> = [];
  if (!Array.isArray(suatBoQua)) return null;
  for (const s of suatBoQua) {
    if (!laBanGhi(s) || !laSo(s.suatDienId) || s.lyDo !== 'KHONG_MO_BAN') return null;
    boQua.push({suatDienId: s.suatDienId, lyDo: 'KHONG_MO_BAN'});
  }

  if (v.ketQua === 'KHONG_CO_SUAT_HOP_LE') {
    return {
      ketQua: 'KHONG_CO_SUAT_HOP_LE',
      nhan: NHAN_MO_PHONG,
      moPhong: true,
      kichBan: v.kichBan,
      suKienId: v.suKienId,
      suatBoQua: boQua,
    };
  }

  if (v.ketQua !== 'DA_MO_PHONG') return null;
  const {khuVuc, datLai} = v;
  if (typeof v.thoiDiemNeo !== 'string' || !laMangSo(v.suatDaMoPhong)) return null;
  if (!Array.isArray(khuVuc) || !laBanGhi(datLai)) return null;
  if (
    !laSo(datLai.tong) ||
    !laSo(datLai.boQuaDaThayDoi) ||
    !laSo(datLai.boQuaDangKhoa) ||
    !laSo(datLai.chuaDatLai)
  ) {
    return null;
  }
  const khu: Array<Extract<MoPhongNhuCauResult, {ketQua: 'DA_MO_PHONG'}>['khuVuc'][number]> = [];
  for (const k of khuVuc) {
    if (
      !laBanGhi(k) ||
      !laSo(k.khuVucId) ||
      !laSo(k.suatDienId) ||
      !laSo(k.ghiMoi) ||
      !laSo(k.datLai) ||
      !laSo(k.boQuaDangGiu) ||
      typeof k.khongCoGhe !== 'boolean' ||
      !laSo(k.biKepVaoCuaSo6h)
    ) {
      return null;
    }
    khu.push({
      khuVucId: k.khuVucId,
      suatDienId: k.suatDienId,
      ghiMoi: k.ghiMoi,
      datLai: k.datLai,
      boQuaDangGiu: k.boQuaDangGiu,
      khongCoGhe: k.khongCoGhe,
      biKepVaoCuaSo6h: k.biKepVaoCuaSo6h,
    });
  }
  return {
    ketQua: 'DA_MO_PHONG',
    nhan: NHAN_MO_PHONG,
    moPhong: true,
    kichBan: v.kichBan,
    suKienId: v.suKienId,
    thoiDiemNeo: v.thoiDiemNeo,
    suatDaMoPhong: v.suatDaMoPhong,
    suatBoQua: boQua,
    khuVuc: khu,
    datLai: {
      tong: datLai.tong,
      boQuaDaThayDoi: datLai.boQuaDaThayDoi,
      boQuaDangKhoa: datLai.boQuaDangKhoa,
      chuaDatLai: datLai.chuaDatLai,
    },
  };
}

// ---------------------------------------------------------------------------
// Tiện ích chung
// ---------------------------------------------------------------------------

function thongBaoLoi(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function kiemTraSuKienId(suKienId: number): void {
  if (!Number.isInteger(suKienId) || suKienId <= 0) {
    throw new PricingServiceError('suKienId không hợp lệ.', 'THAM_SO_KHONG_HOP_LE');
  }
}

function kiemTraKhuVucId(khuVucId: number): void {
  if (!Number.isInteger(khuVucId) || khuVucId <= 0) {
    throw new PricingServiceError('khuVucId không hợp lệ.', 'THAM_SO_KHONG_HOP_LE');
  }
}

function kiemTraDeXuatId(deXuatId: number): void {
  if (!Number.isInteger(deXuatId) || deXuatId <= 0) {
    throw new PricingServiceError('deXuatId không hợp lệ.', 'THAM_SO_KHONG_HOP_LE');
  }
}

function loiMockSangError(loi: MockLoiDuyet): PricingServiceError {
  const code = loi.status === 403 ? '42501' : loi.status === 409 ? 'PT409' : '22023';
  return new PricingServiceError(loi.ma, code, {
    status: loi.status,
    ma: loi.ma,
    chiTiet: loi.chiTiet,
  });
}

/** Chỉ cấu hình runtime quyết định nhánh mock; không có tùy chọn nào của caller được ghi đè. */
function dungMock(_opts: PricingServiceOptions): boolean {
  return runtimeConfig.useMockData;
}

function layClient(opts: PricingServiceOptions): SupabaseClient<Database> {
  // Ném lỗi khi thiếu cấu hình; tuyệt đối không chuyển sang mock.
  return opts.client ?? requireSupabaseClient();
}

function taoRpcClient(client: SupabaseClient<Database>): RpcClientLike {
  function rpc(fn: 'lay_so_lieu_dinh_gia', args: {p_su_kien_id: number}): PromiseLike<{data: unknown; error: unknown}>;
  function rpc(
    fn: 'duyet_de_xuat_gia',
    args: {p_de_xuat_id: number; p_ghi_chu: string; p_gia_dieu_chinh?: number},
  ): PromiseLike<{data: unknown; error: unknown}>;
  function rpc(
    fn: 'tu_choi_de_xuat_gia',
    args: {p_de_xuat_id: number; p_ly_do: string},
  ): PromiseLike<{data: unknown; error: unknown}>;
  function rpc(fn: string, args: Record<string, unknown>): PromiseLike<{data: unknown; error: unknown}> {
    if (fn === 'lay_so_lieu_dinh_gia') {
      return client.rpc('lay_so_lieu_dinh_gia', args as Database['public']['Functions']['lay_so_lieu_dinh_gia']['Args']);
    }
    if (fn === 'duyet_de_xuat_gia') {
      return client.rpc('duyet_de_xuat_gia', args as Database['public']['Functions']['duyet_de_xuat_gia']['Args']);
    }
    if (fn === 'tu_choi_de_xuat_gia') {
      return client.rpc('tu_choi_de_xuat_gia', args as Database['public']['Functions']['tu_choi_de_xuat_gia']['Args']);
    }
    if (fn === 'lay_nhip_ban') {
      return (client as unknown as RpcNguLieu).rpc('lay_nhip_ban', args);
    }
    // Tên lạ phải báo lỗi: không được rơi vào một lệnh ghi.
    return Promise.resolve({data: null, error: {message: `RPC không được hỗ trợ: ${fn}`}});
  }

  return {
    rpc,
    from: (table) => ({
      select: (_columns) => ({
        in: async (column, values) => {
          const {data, error} = await client
            .from(table)
            .select(
              'DeXuatID,KhuVucID,QuyTacGiaID,TrangThaiDuyet,GiaHienTai,GiaDeXuat,GiaTinhToanTho,TyLeLapDay,TocDoBanThucTe,TocDoBanKyVong,SoGioConLai,LoaiCanhBao,CoCanhBaoVuotKhung,LyDoDeXuat,ThoiGianDeXuat,GhiChuDuyet,NguoiDuyetID,ThoiGianDuyet',
            )
            .in(column, [...values])
            // Máy chủ chỉ trả tối đa 1000 dòng: lấy mới nhất trước để đề xuất đang chờ không bị cắt.
            .order('DeXuatID', {ascending: false});
          return {data, error};
        },
      }),
    }),
  };
}

function datMeta(luuTru: ThongTinLuuTru | null): DichVuMeta {
  return luuTru ? {nguon: 'MO_PHONG', luuTru} : {nguon: 'THAT', luuTru: null};
}

function thuHepHang(raw: SoLieuDinhGiaRaw): SoLieuDinhGiaRow {
  if (raw.khu_vuc_id === null || raw.suat_dien_id === null || raw.su_kien_id === null) {
    throw phanHoiKhongHopLe('lay_so_lieu_dinh_gia');
  }
  return {
    ...raw,
    khu_vuc_id: raw.khu_vuc_id,
    suat_dien_id: raw.suat_dien_id,
    su_kien_id: raw.su_kien_id,
    dang_mo_ban: raw.dang_mo_ban === true,
  };
}

function isoHoacNull(v: MockNow | null): string | null {
  return v === null || v === undefined ? null : toIso(v);
}

/** Đầu vào engine từ một dòng số liệu T2; không đụng tới TrangThai/TrangThaiMoBan. */
function dauVaoEngine(row: SoLieuDinhGiaRow): PricingInput {
  const quyTac =
    row.co_quy_tac === true
      ? {
          GiaGoc: row.gia_goc,
          GiaSan: row.gia_san,
          GiaTran: row.gia_tran,
          BuocNhayGia: row.buoc_nhay,
          BienDoToiDaMoiChuKy: row.bien_do,
          NguongLapDayThap: row.nguong_thap,
          NguongLapDayCao: row.nguong_cao,
          TrongSoLapDay: row.trong_so_lap_day,
          TrongSoTocDoBan: row.trong_so_toc_do,
          TrongSoThoiGian: row.trong_so_thoi_gian,
          TrangThaiKichHoat: row.kich_hoat === true,
        }
      : null;
  return {
    rule: ruleFromQuyTacGia(quyTac),
    currentPrice: row.gia_hien_hanh,
    totalSeats: row.n_total,
    soldSeats: row.n_sold,
    heldSeats: row.n_hold,
    hoursRemaining: row.t_rem_gio,
    actualVelocity: row.v_actual,
    targetVelocity: row.v_target,
    hoursSinceOpen: gioDaMoBan(row.thoi_gian_mo_ban, row.thoi_diem_tinh),
    salesCurve: row.duong_cong,
    hasPendingProposal: row.co_pending === true,
  };
}

function lyDoMacDinh(engine: PriceProposalResult): string {
  return formatLyDoDeXuat(engine);
}

// ---------------------------------------------------------------------------
// Nhánh thật: gọi RPC
// ---------------------------------------------------------------------------

async function rpcSoLieu(client: SupabaseClient<Database>, suKienId: number): Promise<SoLieuDinhGiaRow[]> {
  const {data, error} = await client.rpc('lay_so_lieu_dinh_gia', {p_su_kien_id: suKienId});
  if (error) throw new PricingServiceError(error.message, error.code);
  if (!Array.isArray(data)) throw phanHoiKhongHopLe('lay_so_lieu_dinh_gia');
  return ganDuongCong(data.map(thuHepHang), await docNhipBan(client as unknown as RpcNguLieu, suKienId));
}

async function rpcHetHan(client: SupabaseClient<Database>, suKienId: number): Promise<HetHanThat> {
  const {data, error} = await client.rpc('het_han_de_xuat_gia', {p_su_kien_id: suKienId});
  if (error) throw new PricingServiceError(error.message, error.code);
  const parsed = docHetHan(data);
  if (!parsed) throw phanHoiKhongHopLe('het_han_de_xuat_gia');
  return parsed;
}

async function rpcLuuDeXuat(
  client: SupabaseClient<Database>,
  args: Database['public']['Functions']['luu_de_xuat_gia']['Args'],
): Promise<LuuDeXuatGiaThat> {
  const {data, error} = await client.rpc('luu_de_xuat_gia', args);
  if (error) throw new PricingServiceError(error.message, error.code);
  const parsed = docLuuDeXuatGia(data);
  if (!parsed) throw phanHoiKhongHopLe('luu_de_xuat_gia');
  return parsed;
}

async function chayDinhGiaNgayThat(
  client: SupabaseClient<Database>,
  suKienId: number,
): Promise<ChayDinhGiaNgayResult> {
  // Đọc QUY_TAC_GIA (QuyTacGiaID, NgayCapNhat) của các khu thuộc sự kiện: metrics RPC không trả NgayCapNhat
  // (guard.sql so p_quy_tac_ngay_cap_nhat với bản hiện hành). Lỗi đọc được ném ra, không nuốt.
  const docQuyTac = async (id: number) => {
    const khu = await client.from('KHU_VUC').select('KhuVucID').eq('SuKienID', id);
    if (khu.error) throw new PricingServiceError(khu.error.message, khu.error.code);
    const khuIds = khu.data.map((k) => k.KhuVucID);
    if (khuIds.length === 0) return [];
    const qt = await client.from('QUY_TAC_GIA').select('QuyTacGiaID,NgayCapNhat').in('KhuVucID', khuIds);
    if (qt.error) throw new PricingServiceError(qt.error.message, qt.error.code);
    return qt.data;
  };

  const {hetHan, theoKhu} = await chayDinhGiaNgayLogic<SoLieuDinhGiaRow, PriceProposalResult, LuuDeXuatGiaThat>(
    {
      hetHan: (id) => rpcHetHan(client, id),
      docQuyTac,
      soLieu: (id) => rpcSoLieu(client, id),
      tinh: (row) => computePriceProposal(dauVaoEngine(row)),
      nguCanhDoanhThu: (rows) => layNguCanhDoanhThu(client, rows),
      ghiTuGiuGia: (row, engine, maChan, ctx) =>
        client.rpc('ghi_nhat_ky_tu_giu_gia', {
          p_khu_vuc_id: row.khu_vuc_id,
          p_ma_chan: maChan,
          p_gia_hien_hanh: row.gia_hien_hanh,
          p_gia_thu: engine.proposedPrice ?? engine.intermediate.rawPrice ?? null,
          p_tham_so: {
            doanhThuTruoc: engine.doanhThu?.truoc ?? null,
            doanhThuSau: engine.doanhThu?.sau ?? null,
            coBatThuong: ctx?.co_bat_thuong === true,
          },
        }),
      luuDeXuat: (row, engine, ngay) => {
        if (row.quy_tac_gia_id === null || engine.proposedPrice === null || engine.intermediate.rawPrice === null) {
          throw new PricingServiceError('Thiếu dữ liệu để lưu đề xuất.', 'THAM_SO_KHONG_HOP_LE');
        }
        return rpcLuuDeXuat(client, {
          p_khu_vuc_id: row.khu_vuc_id,
          p_quy_tac_gia_id: row.quy_tac_gia_id,
          p_quy_tac_ngay_cap_nhat: ngay,
          p_gia_de_xuat: engine.proposedPrice,
          p_gia_tinh_toan_tho: engine.intermediate.rawPrice,
          p_ly_do: lyDoMacDinh(engine),
        });
      },
    },
    suKienId,
  );

  return {...datMeta(null), suKienId, hetHan, theoKhu};
}

// ---------------------------------------------------------------------------
// Nhánh mock: trạng thái + localStorage
// ---------------------------------------------------------------------------

const khoMock = taoKhoPhienMock<MockPricingState, MockNow, MockPricingSeed>({
  khoa: KHOA_LUU_TRU_MO_PHONG,
  taoState: (seed) => createMockState(seed),
  layKhoMacDinh: () => layKhoMacDinh(),
  chuanHoa: nangCapTrangThaiV1,
});

/** Xóa trạng thái bộ nhớ tạm và cờ ưu tiên bộ nhớ (sau lỗi ghi localStorage). Dùng cho kiểm thử. */
export function datLaiBoNhoMoPhong(): void {
  khoMock.datLai();
}

/** Khởi tạo hoặc khôi phục bộ dữ liệu demo định giá trong kho mô phỏng (chỉ nhánh mock). */
export async function khoiTaoDemoDinhGia(
  opts: PricingServiceOptions = {},
): Promise<DichVuMeta> {
  if (!dungMock(opts)) {
    throw new PricingServiceError(
      'Khởi tạo dữ liệu demo định giá chỉ hỗ trợ ở chế độ mô phỏng.',
      'KHONG_HO_TRO_NHANH_THAT',
    );
  }
  const phien = moPhien(opts);
  const nextState = khoiTaoDemoPricing(phien.state, phien.now);
  luuPhien(phien, nextState);
  phatThongBaoGiaMockAnToan({khoiTaoDemo: true});
  return datMeta(phien.meta);
}

/** Đọc trạng thái mô phỏng hiện tại từ kho pricing mà không ghi (chỉ nhánh mock). */
export async function docTrangThaiMoPhong(
  opts: PricingServiceOptions = {},
): Promise<DichVuMeta & {state: MockPricingState}> {
  if (!dungMock(opts)) {
    throw new PricingServiceError(
      'Đọc trạng thái mô phỏng chỉ hỗ trợ ở chế độ mô phỏng.',
      'KHONG_HO_TRO_NHANH_THAT',
    );
  }
  const phien = moPhien(opts);
  return {...datMeta(phien.meta), state: phien.state};
}

/**
 * Bảng MaKhuVuc → GiaVeNiemYet hiện hành của các khu demo, đọc không ghi (chỉ nhánh mock).
 * Dùng để chốt giá khi tạo giữ chỗ; không khởi tạo lại seed demo.
 */
export async function docBangGiaChotDemo(
  opts: PricingServiceOptions = {},
): Promise<ReadonlyMap<string, number>> {
  if (!dungMock(opts)) {
    throw new PricingServiceError(
      'Đọc bảng giá chốt demo chỉ hỗ trợ ở chế độ mô phỏng.',
      'KHONG_HO_TRO_NHANH_THAT',
    );
  }
  const {state} = moPhien(opts);
  const giaTheoKhu = docGiaDemo(state);
  const bang = new Map<string, number>();
  for (const khuId of DEMO_KHU_IDS) {
    const gia = giaTheoKhu.get(khuId);
    const ma = state.khuVuc[khuId]?.MaKhuVuc;
    if (gia !== undefined && typeof ma === 'string' && ma !== '') bang.set(ma, gia);
  }
  return bang;
}

function layKhoMacDinh(): KhoLuuTru | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    // Truy cập localStorage có thể ném SecurityError (chặn cookie/trang riêng tư).
    return null;
  }
}

type PhienMock = PhienMockCore<MockPricingState, MockNow>;

function layEventTarget(): EventTarget | null {
  if (typeof globalThis === 'undefined') return null;
  const candidate = globalThis as {dispatchEvent?: unknown};
  return typeof candidate.dispatchEvent === 'function'
    ? (globalThis as unknown as EventTarget)
    : null;
}

function phatThongBaoGiaMockAnToan(detail: unknown): void {
  try {
    phatThongBaoGiaMock(layEventTarget(), detail);
  } catch {
    // Lỗi phát thông báo thay đổi giá mock không làm hỏng lệnh đã lưu.
  }
}

function moPhien(opts: PricingServiceOptions): PhienMock {
  return khoMock.moPhien({storage: opts.storage, seed: opts.seed, now: opts.now ?? Date.now()});
}

function luuPhien(phien: PhienMock, state: MockPricingState): void {
  khoMock.luuPhien(phien, state);
}

// ---------------------------------------------------------------------------
// API cho W3
// ---------------------------------------------------------------------------

export async function luuCauHinhGia(
  khuVucId: number,
  params: LuuCauHinhGiaParams,
  opts: PricingServiceOptions = {},
): Promise<LuuCauHinhGiaResult> {
  kiemTraKhuVucId(khuVucId);

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = luuQuyTacMock(phien.state, khuVucId, params, phien.now);
    luuPhien(phien, state);
    const meta = datMeta(phien.meta);
    if ('loi' in result) {
      return {...meta, ok: false, loi: result.loi, ...(result.truong === undefined ? {} : {truong: result.truong})};
    }
    return {
      ...meta,
      ok: true,
      quyTacGiaId: result.quyTacGiaId,
      khuVucId: result.khuVucId,
      suatDienId: result.suatDienId,
      suKienId: result.suKienId,
      taoMoi: result.taoMoi,
      canhBao: result.canhBao,
      deXuatHetHieuLuc: result.deXuatHetHieuLuc,
      nhatKyId: result.nhatKyId,
    };
  }

  const client = layClient(opts);
  const {data, error} = await client.rpc('luu_quy_tac_gia', {
    p_khu_vuc_id: khuVucId,
    p_gia_goc: params.giaGoc,
    p_gia_san: params.giaSan,
    p_gia_tran: params.giaTran,
    p_buoc_nhay_gia: params.buocNhayGia,
    p_bien_do_toi_da: params.bienDoToiDa,
    p_nguong_lap_day_thap: params.nguongLapDayThap,
    p_nguong_lap_day_cao: params.nguongLapDayCao,
    p_trong_so_lap_day: params.trongSoLapDay,
    p_trong_so_toc_do_ban: params.trongSoTocDoBan,
    p_trong_so_thoi_gian: params.trongSoThoiGian,
    p_trang_thai_kich_hoat: params.trangThaiKichHoat,
  });
  if (error) throw new PricingServiceError(error.message, error.code);
  const parsed = docLuuQuyTacGia(data);
  if (!parsed) throw phanHoiKhongHopLe('luu_quy_tac_gia');
  return {...datMeta(null), ok: true, ...parsed};
}

export async function laySoLieuDinhGia(
  suKienId: number,
  opts: PricingServiceOptions = {},
): Promise<SoLieuDinhGiaResult> {
  kiemTraSuKienId(suKienId);

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const hang = laySoLieuMock(phien.state, suKienId, phien.now).map(
      (r): SoLieuDinhGiaRow => ({
        ...r,
        // Tên khu lấy từ state mô phỏng như RPC thật trả về, để các panel không phải hiện "Khu #id".
        ma_khu_vuc: phien.state.khuVuc?.[r.khu_vuc_id]?.MaKhuVuc ?? null,
        ten_khu_vuc: phien.state.khuVuc?.[r.khu_vuc_id]?.TenKhuVuc ?? null,
        thoi_gian_mo_ban: isoHoacNull(r.thoi_gian_mo_ban),
        thoi_gian_dong_ban: isoHoacNull(r.thoi_gian_dong_ban),
        thoi_gian_bat_dau: isoHoacNull(r.thoi_gian_bat_dau),
      }),
    );
    return {...datMeta(phien.meta), hang};
  }

  return {...datMeta(null), hang: await rpcSoLieu(layClient(opts), suKienId)};
}

export async function hetHanDeXuat(
  suKienId: number,
  opts: PricingServiceOptions = {},
): Promise<HetHanDeXuatResult> {
  kiemTraSuKienId(suKienId);

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = hetHanDeXuatGia(phien.state, suKienId, phien.now);
    luuPhien(phien, state);
    return {
      ...datMeta(phien.meta),
      suKienId: result.suKienId,
      deXuatHetHan: result.deXuatHetHan,
      soLuong: result.soLuong,
    };
  }

  return {...datMeta(null), ...(await rpcHetHan(layClient(opts), suKienId))};
}

export async function chayDinhGiaNgay(
  suKienId: number,
  opts: PricingServiceOptions = {},
): Promise<ChayDinhGiaNgayResult> {
  kiemTraSuKienId(suKienId);

  if (!dungMock(opts)) {
    return chayDinhGiaNgayThat(layClient(opts), suKienId);
  }

  const phien = moPhien(opts);
  const hetHan = hetHanDeXuatGia(phien.state, suKienId, phien.now);
  let state = hetHan.state;
  const theoKhu: KetQuaKhu[] = [];
  try {
    const rows = laySoLieuMock(state, suKienId, phien.now);
    for (const row of rows) {
      const base: KhuBase = {khuVucId: row.khu_vuc_id, suatDienId: row.suat_dien_id};
      try {
        const step = deXuatTuDong(state, row.khu_vuc_id, phien.now);
        state = step.state;
        const r = step.result;
        if (r.ketQua === 'DA_LUU') {
          theoKhu.push({
            ...base,
            ketQua: 'DA_LUU',
            deXuatId: r.deXuatId,
            giaDeXuat: r.giaDeXuat,
            giaHienTai: r.giaHienTai,
            loaiCanhBao: r.loaiCanhBao,
            deXuatHetHan: r.deXuatHetHan,
          });
        } else if (r.ketQua === 'BI_CHAN') {
          theoKhu.push({
            ...base,
            ketQua: 'BI_CHAN',
            maChan: r.maChan,
            nhatKyId: r.nhatKyId,
            deXuatHetHan: r.deXuatHetHan,
          });
        } else if (r.ketQua === 'BO_QUA') {
          theoKhu.push({...base, ketQua: 'BO_QUA', lyDoBoQua: r.lyDoBoQua});
        } else {
          theoKhu.push({...base, ketQua: 'LOI', loi: r.loi});
        }
      } catch (e) {
        theoKhu.push({...base, ketQua: 'LOI', loi: thongBaoLoi(e)});
      }
    }
  } finally {
    luuPhien(phien, state);
  }

  return {
    ...datMeta(phien.meta),
    suKienId,
    hetHan: {deXuatHetHan: hetHan.result.deXuatHetHan, soLuong: hetHan.result.soLuong},
    theoKhu,
  };
}

export async function moPhongNhuCau(
  suKienId: number,
  kichBan: KichBanMoPhong,
  opts: PricingServiceOptions = {},
): Promise<MoPhongNhuCauServiceResult> {
  kiemTraSuKienId(suKienId);

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = moPhongNhuCauMock(phien.state, suKienId, kichBan, phien.now);
    luuPhien(phien, state);
    return {...result, ...datMeta(phien.meta)};
  }

  const client = layClient(opts);
  const {data, error} = await client.rpc('mo_phong_nhu_cau', {
    p_su_kien_id: suKienId,
    p_kich_ban: kichBan,
  });
  if (error) throw new PricingServiceError(error.message, error.code);
  const parsed = docMoPhongNhuCau(data);
  if (!parsed) throw phanHoiKhongHopLe('mo_phong_nhu_cau');
  return {...parsed, ...datMeta(null)};
}

export async function layDanhSachDeXuat(
  suKienId: number,
  opts: PricingServiceOptions = {},
): Promise<LayDanhSachDeXuatResult> {
  kiemTraSuKienId(suKienId);

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {result} = layDeXuatMock(phien.state, suKienId, opts.nguoiDung, phien.now);
    if ('loi' in result) throw loiMockSangError(result.loi);
    const khuVuc = ghepDanhSachDeXuat(result.soLieu, result.deXuat, phien.now);
    return {...datMeta(phien.meta), suKienId: result.suKienId, khuVuc};
  }

  const data = await docDanhSachDeXuatThat(taoRpcClient(layClient(opts)), suKienId, opts.now);
  return {...datMeta(null), ...data};
}

export async function duyetDeXuatGia(
  deXuatId: number,
  params: DuyetDeXuatParams = {},
  opts: PricingServiceOptions = {},
): Promise<DuyetDeXuatGiaResult> {
  kiemTraDeXuatId(deXuatId);

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = duyetDeXuatMock(
      phien.state,
      {
        deXuatId,
        ghiChu: params.ghiChu ?? null,
        giaDieuChinh: params.giaDieuChinh,
        nguoiDung: opts.nguoiDung,
      },
      phien.now,
    );
    if (state !== phien.state) luuPhien(phien, state);
    if ('loi' in result) throw loiMockSangError(result.loi);
    const meta = datMeta(phien.meta);
    if (result.ketQua === 'HET_HAN') {
      const {nhan: _nhan, ...hetHan} = result;
      return {...meta, ...hetHan};
    }
    if (result.ketQua === 'DA_DUYET') {
      phatThongBaoGiaMockAnToan({khuVucId: result.khuVucId, giaMoi: result.giaMoi});
    }
    const {nhan: _nhan, ...daDuyet} = result;
    return {...meta, ...daDuyet};
  }

  const res = await duyetDeXuatGiaThat(taoRpcClient(layClient(opts)), deXuatId, params);
  return {...datMeta(null), ...res};
}

export async function tuChoiDeXuatGia(
  deXuatId: number,
  params: TuChoiDeXuatParams = {},
  opts: PricingServiceOptions = {},
): Promise<TuChoiDeXuatGiaResult> {
  kiemTraDeXuatId(deXuatId);

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = tuChoiDeXuatMock(
      phien.state,
      {
        deXuatId,
        lyDo: params.lyDo ?? null,
        nguoiDung: opts.nguoiDung,
      },
      phien.now,
    );
    if (state !== phien.state) luuPhien(phien, state);
    if ('loi' in result) throw loiMockSangError(result.loi);
    const meta = datMeta(phien.meta);
    if (result.ketQua === 'HET_HAN') {
      const {nhan: _nhan, ...hetHan} = result;
      return {...meta, ...hetHan};
    }
    const {nhan: _nhan, ...daTuChoi} = result;
    return {...meta, ...daTuChoi};
  }

  const res = await tuChoiDeXuatGiaThat(taoRpcClient(layClient(opts)), deXuatId, params);
  return {...datMeta(null), ...res};
}

export type NhatKyGiaResult = DichVuMeta & {suKienId: number; dong: NhatKyGiaDong[]};

const COT_NHAT_KY_GIA =
  'NhatKyGiaID,KhuVucID,DeXuatID,LoaiBienDong,GiaCu,GiaMoi,TyLeThayDoiPhanTram,LyDoThayDoi,NguoiThucHienID,ThoiGianApDung';
const GIOI_HAN_DONG_NHAT_KY = 1000;

/**
 * Lịch sử giá đã áp dụng (NHAT_KY_GIA) của các khu thuộc một sự kiện, sắp xếp cũ đến mới.
 * Chỉ đọc. Nhánh thật dựa vào RLS (thành viên tổ chức); lỗi quyền/mạng được ném ra, không đổi sang mock.
 */
export async function layNhatKyGia(
  suKienId: number,
  khuVucIds: number[],
  opts: PricingServiceOptions = {},
): Promise<NhatKyGiaResult> {
  kiemTraSuKienId(suKienId);
  const ids = [...new Set(khuVucIds.filter((x) => Number.isInteger(x) && x > 0))];

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const dong = (phien.state.nhatKyGia ?? [])
      .filter((r: {KhuVucID: number}) => ids.includes(r.KhuVucID))
      .map(chuanHoaNhatKy)
      .filter((x: NhatKyGiaDong | null): x is NhatKyGiaDong => x !== null)
      .sort((a: NhatKyGiaDong, b: NhatKyGiaDong) => a.thoiGian - b.thoiGian);
    return {...datMeta(phien.meta), suKienId, dong};
  }

  if (ids.length === 0) return {...datMeta(null), suKienId, dong: []};
  const {data, error} = await layClient(opts)
    .from('NHAT_KY_GIA')
    .select(COT_NHAT_KY_GIA)
    .in('KhuVucID', ids)
    .order('ThoiGianApDung', {ascending: true})
    .limit(GIOI_HAN_DONG_NHAT_KY);
  if (error) throw new PricingServiceError(error.message, error.code);
  const dong = (data ?? [])
    .map(chuanHoaNhatKy)
    .filter((x): x is NhatKyGiaDong => x !== null);
  return {...datMeta(null), suKienId, dong};
}

export type BienDongGiaCongKhaiResult = DichVuMeta & {
  suatDienId: number;
  /** Lần đổi giá gần nhất của từng khu vực, khóa theo khuVucId. */
  theoKhu: Map<number, BienDongCongKhai>;
};

/**
 * Lần đổi giá gần nhất của từng khu trong một suất, để khán giả thấy "tăng/giảm bao nhiêu, đổi lúc nào".
 * Không cần đăng nhập. Nhánh thật gọi RPC lay_bien_dong_gia_cong_khai (chỉ trả giá cũ, giá mới, mức đổi và thời điểm,
 * không lộ người duyệt hay lý do nội bộ). Chỉ để hiển thị: lỗi được ném ra để giao diện bỏ qua chỉ báo, không ảnh hưởng đặt vé.
 */
export async function layBienDongGiaCongKhai(
  suatDienId: number,
  opts: PricingServiceOptions = {},
): Promise<BienDongGiaCongKhaiResult> {
  if (!Number.isInteger(suatDienId) || suatDienId <= 0) {
    throw new PricingServiceError('Mã suất diễn không hợp lệ.', 'invalid_input');
  }

  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const khuTrongSuat = new Set(
      Object.entries(phien.state.khuVuc ?? {})
        .filter(([, kv]) => (kv as {SuatDienID?: number}).SuatDienID === suatDienId)
        .map(([id]) => Number(id)),
    );
    const dong = (phien.state.nhatKyGia ?? []).filter(
      (r: {KhuVucID: number; LoaiBienDong?: string}) => khuTrongSuat.has(r.KhuVucID) && r.LoaiBienDong !== 'KHOI_TAO',
    );
    return {...datMeta(phien.meta), suatDienId, theoKhu: gomBienDongTheoKhu(dong)};
  }

  // RPC mới chưa có trong database.types.ts (sinh từ lược đồ); gọi qua kiểu rộng nhưng vẫn chuẩn hoá từng dòng.
  const client = layClient(opts) as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: {message: string; code?: string} | null}>;
  };
  const {data, error} = await client.rpc('lay_bien_dong_gia_cong_khai', {p_suat_dien_id: suatDienId});
  if (error) throw new PricingServiceError(error.message, error.code);
  return {...datMeta(null), suatDienId, theoKhu: gomBienDongTheoKhu(data)};
}

// ---------------------------------------------------------------------------
// Chế độ duyệt giá: THU_CONG (mặc định) hoặc TU_DONG trong giới hạn X%
// ---------------------------------------------------------------------------

export type CheDoDuyet = 'THU_CONG' | 'TU_DONG';

export type CheDoDuyetKhu = {
  khuVucId: number;
  cheDo: CheDoDuyet;
  /** Ngưỡng % (0, 100]; null khi THU_CONG. */
  nguongPhanTram: number | null;
};

type RpcNguLieu = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: {message: string; code?: string} | null}>;
};

function docCheDoDuyet(row: unknown): CheDoDuyetKhu | null {
  const r = (row ?? {}) as Record<string, unknown>;
  const khuVucId = Number(r.KhuVucID);
  if (!Number.isInteger(khuVucId)) return null;
  const nguong =
    r.NguongTuDuyetPhanTram === null || r.NguongTuDuyetPhanTram === undefined ? null : Number(r.NguongTuDuyetPhanTram);
  const cheDo: CheDoDuyet =
    r.CheDoDuyet === 'TU_DONG' && nguong !== null && Number.isFinite(nguong) && nguong > 0 ? 'TU_DONG' : 'THU_CONG';
  return {khuVucId, cheDo, nguongPhanTram: cheDo === 'TU_DONG' ? nguong : null};
}

export type CheDoDuyetResult = DichVuMeta & {theoKhu: Map<number, CheDoDuyetKhu>};

/** Chế độ duyệt hiện tại của các khu. Khu chưa có quy tắc không có trong kết quả (coi như THU_CONG). */
export async function layCheDoDuyet(khuVucIds: number[], opts: PricingServiceOptions = {}): Promise<CheDoDuyetResult> {
  const ids = [...new Set(khuVucIds.filter((x) => Number.isInteger(x) && x > 0))];
  const theoKhu = new Map<number, CheDoDuyetKhu>();
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    for (const id of ids) {
      const qt = phien.state.quyTacGia?.[id];
      if (qt) {
        const v = docCheDoDuyet(qt);
        if (v) theoKhu.set(id, {...v, khuVucId: id});
      }
    }
    return {...datMeta(phien.meta), theoKhu};
  }
  if (ids.length === 0) return {...datMeta(null), theoKhu};
  // Cột mới chưa có trong database.types.ts; chỉ chọn ba cột, RLS chỉ cho thành viên tổ chức đọc.
  const client = layClient(opts) as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        in: (c: string, v: number[]) => PromiseLike<{data: unknown[] | null; error: {message: string; code?: string} | null}>;
      };
    };
  };
  const {data, error} = await client
    .from('QUY_TAC_GIA')
    .select('KhuVucID,CheDoDuyet,NguongTuDuyetPhanTram')
    .in('KhuVucID', ids);
  if (error) throw new PricingServiceError(error.message, error.code);
  for (const row of data ?? []) {
    const v = docCheDoDuyet(row);
    if (v) theoKhu.set(v.khuVucId, v);
  }
  return {...datMeta(null), theoKhu};
}

/** Bật/tắt tự duyệt cho một khu. Máy chủ kiểm tra quyền, ngưỡng không vượt biên độ và quy tắc đang bật. */
export async function datCheDoDuyet(
  khuVucId: number,
  cheDo: CheDoDuyet,
  nguongPhanTram: number | null,
  opts: PricingServiceOptions = {},
): Promise<DichVuMeta & CheDoDuyetKhu> {
  if (!Number.isInteger(khuVucId) || khuVucId <= 0) {
    throw new PricingServiceError('khuVucId không hợp lệ.', 'THAM_SO_KHONG_HOP_LE');
  }
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = datCheDoDuyetMock(
      phien.state,
      {khuVucId, cheDo, nguongPhanTram, nguoiDung: opts.nguoiDung ?? DEMO_NGUOI_DUNG},
      phien.now,
    );
    if ('loi' in result) throw loiMockSangError(result.loi);
    luuPhien(phien, state);
    return {...datMeta(phien.meta), khuVucId, cheDo: result.cheDoDuyet, nguongPhanTram: result.nguongTuDuyetPhanTram};
  }
  const client = layClient(opts) as unknown as RpcNguLieu;
  const {data, error} = await client.rpc('dat_che_do_duyet_gia', {
    p_khu_vuc_id: khuVucId,
    p_che_do: cheDo,
    p_nguong_phan_tram: cheDo === 'TU_DONG' ? nguongPhanTram : null,
  });
  if (error) throw new PricingServiceError(error.message, error.code);
  const d = (data ?? {}) as Record<string, unknown>;
  const cheDoMoi: CheDoDuyet = d.cheDoDuyet === 'TU_DONG' ? 'TU_DONG' : 'THU_CONG';
  const nguong =
    d.nguongTuDuyetPhanTram === null || d.nguongTuDuyetPhanTram === undefined ? null : Number(d.nguongTuDuyetPhanTram);
  return {...datMeta(null), khuVucId, cheDo: cheDoMoi, nguongPhanTram: cheDoMoi === 'TU_DONG' ? nguong : null};
}

export type TuDuyetMotDeXuat =
  | {
      ketQua: 'DA_DUYET';
      deXuatId: number;
      khuVucId: number;
      giaCu: number;
      giaMoi: number;
      tyLePhanTram: number;
      nguongPhanTram: number | null;
    }
  | {
      ketQua: 'CAN_BTC_DUYET';
      deXuatId: number;
      khuVucId: number;
      ma: string;
      tyLePhanTram: number | null;
      nguongPhanTram: number | null;
    }
  | {ketQua: 'BO_QUA'; deXuatId: number; khuVucId: number; ma: string};

/** Duyệt ngay một đề xuất nếu khu ở TU_DONG và mức đổi trong giới hạn; ngược lại giữ PENDING cho BTC. */
export async function tuDuyetDeXuatGia(
  deXuatId: number,
  opts: PricingServiceOptions = {},
): Promise<DichVuMeta & TuDuyetMotDeXuat> {
  kiemTraDeXuatId(deXuatId);
  let d: Record<string, unknown>;
  let meta: DichVuMeta;
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = tuDuyetDeXuatMock(phien.state, {deXuatId, nguoiDung: opts.nguoiDung ?? DEMO_NGUOI_DUNG}, phien.now);
    if (state !== phien.state) luuPhien(phien, state);
    if ('loi' in result) throw loiMockSangError(result.loi);
    if (result.ketQua === 'HET_HAN') {
      throw new PricingServiceError('DE_XUAT_HET_HAN', 'PT409', {status: 409, ma: 'DE_XUAT_HET_HAN', chiTiet: null});
    }
    if (result.ketQua === 'DA_DUYET') {
      phatThongBaoGiaMockAnToan({khuVucId: result.khuVucId, giaMoi: result.giaMoi});
    }
    d = result as unknown as Record<string, unknown>;
    meta = datMeta(phien.meta);
  } else {
    const client = layClient(opts) as unknown as RpcNguLieu;
    const {data, error} = await client.rpc('tu_duyet_de_xuat_gia', {p_de_xuat_id: deXuatId});
    if (error) throw new PricingServiceError(error.message, error.code);
    d = (data ?? {}) as Record<string, unknown>;
    meta = datMeta(null);
  }
  const khuVucId = Number(d.khuVucId);
  const nguong = d.nguongPhanTram === undefined || d.nguongPhanTram === null ? null : Number(d.nguongPhanTram);
  if (d.ketQua === 'DA_DUYET') {
    return {
      ...meta,
      ketQua: 'DA_DUYET',
      deXuatId,
      khuVucId,
      giaCu: Number(d.giaCu),
      giaMoi: Number(d.giaMoi),
      tyLePhanTram: Number(d.tyLeThayDoiPhanTram),
      nguongPhanTram: nguong,
    };
  }
  if (d.ketQua === 'CAN_BTC_DUYET') {
    return {
      ...meta,
      ketQua: 'CAN_BTC_DUYET',
      deXuatId,
      khuVucId,
      ma: String(d.ma ?? ''),
      tyLePhanTram: d.tyLePhanTram === undefined || d.tyLePhanTram === null ? null : Number(d.tyLePhanTram),
      nguongPhanTram: nguong,
    };
  }
  if (d.ketQua === 'BO_QUA') return {...meta, ketQua: 'BO_QUA', deXuatId, khuVucId, ma: String(d.ma ?? '')};
  throw phanHoiKhongHopLe('tu_duyet_de_xuat_gia');
}

export type TuDuyetTongKet = {
  /** Đề xuất đã được áp giá ngay trong lần chạy này. */
  daDuyet: Array<{
    khuVucId: number;
    deXuatId: number;
    giaCu: number;
    giaMoi: number;
    tyLePhanTram: number;
    nguongPhanTram: number | null;
  }>;
  /** Khu ở TU_DONG nhưng mức đổi vượt ngưỡng: nằm lại hàng chờ BTC. */
  canBtc: Array<{khuVucId: number; deXuatId: number; tyLePhanTram: number | null; nguongPhanTram: number | null}>;
  /** Tự duyệt thất bại (PriceGuard, giá đã đổi, hết hạn...): đề xuất vẫn chờ BTC. */
  loi: Array<{khuVucId: number; deXuatId: number; loi: string}>;
  /** Không đọc được chế độ duyệt: coi như THU_CONG, không tự duyệt gì. */
  khongDocDuocCheDo: string | null;
};

export type ChayDinhGiaNgayCoTuDuyetResult = ChayDinhGiaNgayResult & {tuDuyet: TuDuyetTongKet};

/**
 * "Chạy ngay" = tính đề xuất cho mọi khu rồi áp ngay những đề xuất của khu ở chế độ TU_DONG có mức đổi <= X%.
 * Không có tiến trình nền: tự duyệt chỉ xảy ra trong lúc Ban tổ chức bấm. Mỗi lần duyệt vẫn đi qua PriceGuard,
 * khóa dòng và nhật ký bất biến phía máy chủ.
 */
export async function chayDinhGiaNgayCoTuDuyet(
  suKienId: number,
  opts: PricingServiceOptions = {},
): Promise<ChayDinhGiaNgayCoTuDuyetResult> {
  const run = await chayDinhGiaNgay(suKienId, opts);
  const tuDuyet: TuDuyetTongKet = {daDuyet: [], canBtc: [], loi: [], khongDocDuocCheDo: null};
  const daLuu = run.theoKhu.filter((k): k is Extract<KetQuaKhu, {ketQua: 'DA_LUU'}> => k.ketQua === 'DA_LUU');
  if (daLuu.length === 0) return {...run, tuDuyet};

  let cheDo = new Map<number, CheDoDuyetKhu>();
  try {
    cheDo = (await layCheDoDuyet(daLuu.map((k) => k.khuVucId), opts)).theoKhu;
  } catch (e) {
    tuDuyet.khongDocDuocCheDo = thongBaoLoi(e);
    return {...run, tuDuyet};
  }

  for (const k of daLuu) {
    if (cheDo.get(k.khuVucId)?.cheDo !== 'TU_DONG') continue;
    try {
      const r = await tuDuyetDeXuatGia(k.deXuatId, opts);
      if (r.ketQua === 'DA_DUYET') {
        tuDuyet.daDuyet.push({
          khuVucId: r.khuVucId,
          deXuatId: r.deXuatId,
          giaCu: r.giaCu,
          giaMoi: r.giaMoi,
          tyLePhanTram: r.tyLePhanTram,
          nguongPhanTram: r.nguongPhanTram,
        });
      } else if (r.ketQua === 'CAN_BTC_DUYET') {
        tuDuyet.canBtc.push({
          khuVucId: r.khuVucId,
          deXuatId: r.deXuatId,
          tyLePhanTram: r.tyLePhanTram,
          nguongPhanTram: r.nguongPhanTram,
        });
      }
    } catch (e) {
      tuDuyet.loi.push({khuVucId: k.khuVucId, deXuatId: k.deXuatId, loi: thongBaoLoi(e)});
    }
  }
  return {...run, tuDuyet};
}

// ---------------------------------------------------------------------------
// Chế độ thử nghiệm theo sự kiện và đặt lại sự kiện thử nghiệm
// ---------------------------------------------------------------------------

export type DatLaiSuKienResult = DichVuMeta & {
  suKienId: number;
  luotGiuChoDaXoa: number;
  gheDaTraVeTrong: number;
  soGiaLapDaXoa: number;
  deXuatDaHetHan: number;
  khuDuaVeGiaGoc: number;
};

/** Bật/tắt chế độ thử nghiệm của một sự kiện (chủ sở hữu/quản trị). Chỉ khi bật mới có Giả lập và Đặt lại. */
export async function batCheDoThuNghiem(
  suKienId: number,
  bat: boolean,
  opts: PricingServiceOptions = {},
): Promise<DichVuMeta & {suKienId: number; cheDoThuNghiem: boolean}> {
  kiemTraSuKienId(suKienId);
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = datCheDoThuNghiemMock(phien.state, {suKienId, bat, nguoiDung: opts.nguoiDung ?? DEMO_NGUOI_DUNG}, phien.now);
    if ('loi' in result) throw loiMockSangError(result.loi);
    luuPhien(phien, state);
    return {...datMeta(phien.meta), suKienId, cheDoThuNghiem: result.cheDoThuNghiem};
  }
  const client = layClient(opts) as unknown as RpcNguLieu;
  const {data, error} = await client.rpc('bat_che_do_thu_nghiem', {p_su_kien_id: suKienId, p_bat: bat});
  if (error) throw new PricingServiceError(error.message, error.code);
  const d = (data ?? {}) as Record<string, unknown>;
  return {...datMeta(null), suKienId, cheDoThuNghiem: d.cheDoThuNghiem === true};
}

/**
 * Đặt lại sự kiện thử nghiệm: xóa lượt mua, trả ghế về trống, hết hạn đề xuất chờ, đưa giá về giá gốc.
 * Máy chủ từ chối khi sự kiện chưa bật chế độ thử nghiệm. Nhật ký đổi giá không bị xóa.
 */
export async function datLaiSuKienThuNghiem(suKienId: number, opts: PricingServiceOptions = {}): Promise<DatLaiSuKienResult> {
  kiemTraSuKienId(suKienId);
  let d: Record<string, unknown>;
  let meta: DichVuMeta;
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const {state, result} = datLaiSuKienThuNghiemMock(phien.state, {suKienId, nguoiDung: opts.nguoiDung ?? DEMO_NGUOI_DUNG}, phien.now);
    if ('loi' in result) throw loiMockSangError(result.loi);
    luuPhien(phien, state);
    d = result as unknown as Record<string, unknown>;
    meta = datMeta(phien.meta);
  } else {
    const client = layClient(opts) as unknown as RpcNguLieu;
    const {data, error} = await client.rpc('dat_lai_su_kien_thu_nghiem', {p_su_kien_id: suKienId});
    if (error) throw new PricingServiceError(error.message, error.code);
    d = (data ?? {}) as Record<string, unknown>;
    meta = datMeta(null);
  }
  const n = (k: string) => (Number.isFinite(Number(d[k])) ? Number(d[k]) : 0);
  return {
    ...meta,
    suKienId,
    luotGiuChoDaXoa: n('luotGiuChoDaXoa'),
    gheDaTraVeTrong: n('gheDaTraVeTrong'),
    soGiaLapDaXoa: n('soGiaLapDaXoa'),
    deXuatDaHetHan: n('deXuatDaHetHan'),
    khuDuaVeGiaGoc: n('khuDuaVeGiaGoc'),
  };
}

// ---------------------------------------------------------------------------
// Nhật ký hoạt động của sự kiện (BTC)
// ---------------------------------------------------------------------------

export type HoatDongSuKienResult = DichVuMeta & {suKienId: number; dong: unknown[]};

/**
 * Hoạt động gần đây của sự kiện: giữ chỗ, thanh toán, hết hạn, đổi giá, đề xuất. Chỉ đọc.
 * Nhánh thật: RPC lay_hoat_dong_su_kien (chỉ chủ sở hữu/quản trị; tên người dùng đã che một phần ở máy chủ).
 * Nhánh mô phỏng: dựng từ nhật ký giá và đề xuất trong trạng thái mô phỏng (không có lượt giữ chỗ).
 */
export async function layHoatDongSuKien(
  suKienId: number,
  gioiHan = 60,
  opts: PricingServiceOptions = {},
): Promise<HoatDongSuKienResult> {
  kiemTraSuKienId(suKienId);
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const khuIds = new Set(
      Object.entries(phien.state.khuVuc ?? {})
        .filter(([, kv]) => (kv as {SuKienID?: number}).SuKienID === suKienId)
        .map(([id]) => Number(id)),
    );
    const ten = (id: number) => (phien.state.khuVuc?.[id] as {TenKhuVuc?: string} | undefined)?.TenKhuVuc ?? `Khu #${id}`;
    const dong: unknown[] = [];
    for (const r of phien.state.nhatKyGia ?? []) {
      if (khuIds.has(r.KhuVucID) && (r.LoaiBienDong as string) !== 'KHOI_TAO') {
        dong.push({
          luc: r.ThoiGianApDung, loai: 'DOI_GIA', khuVucId: r.KhuVucID, tenKhu: ten(r.KhuVucID), giaCu: r.GiaCu, giaMoi: r.GiaMoi,
          tuDong: typeof r.LyDoThayDoi === 'string' && r.LyDoThayDoi.startsWith('[TU_DONG]'),
          nguoi: r.NguoiThucHienID ? String(r.NguoiThucHienID) : 'He thong',
        });
      }
    }
    for (const d of phien.state.deXuatGia ?? []) {
      if (khuIds.has(d.KhuVucID)) {
        dong.push({
          luc: d.ThoiGianDeXuat, loai: 'DE_XUAT', khuVucId: d.KhuVucID, tenKhu: ten(d.KhuVucID), giaCu: d.GiaHienTai, giaMoi: d.GiaDeXuat,
          trangThai: d.TrangThaiDuyet,
        });
      }
    }
    dong.sort((a, b) => Date.parse(String((b as {luc: string}).luc)) - Date.parse(String((a as {luc: string}).luc)));
    return {...datMeta(phien.meta), suKienId, dong: dong.slice(0, gioiHan)};
  }
  const client = layClient(opts) as unknown as RpcNguLieu;
  const {data, error} = await client.rpc('lay_hoat_dong_su_kien', {p_su_kien_id: suKienId, p_gioi_han: gioiHan});
  if (error) throw new PricingServiceError(error.message, error.code);
  return {...datMeta(null), suKienId, dong: Array.isArray(data) ? data : []};
}

export type NhipBanResult = DichVuMeta & {suKienId: number; nhip: string; soVeHoc: number};

/** Nhịp mua vé BTC chọn cho sự kiện và số vé thật đã dùng để học (RPC lay_nhip_ban). */
export async function layNhipBan(suKienId: number, opts: PricingServiceOptions = {}): Promise<NhipBanResult> {
  kiemTraSuKienId(suKienId);
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const nhip = (phien.state as {nhipBan?: Record<number, string>}).nhipBan?.[suKienId] ?? NHIP_MAC_DINH;
    return {...datMeta(phien.meta), suKienId, nhip, soVeHoc: 0};
  }
  const client = layClient(opts) as unknown as RpcNguLieu;
  const {data, error} = await client.rpc('lay_nhip_ban', {p_su_kien_id: suKienId});
  if (error) throw new PricingServiceError(error.message, error.code);
  const d = (data ?? {}) as Record<string, unknown>;
  const nhip = typeof d.nhip === 'string' && laMaNhip(d.nhip) ? d.nhip : NHIP_MAC_DINH;
  return {...datMeta(null), suKienId, nhip, soVeHoc: Number(d.soVeHoc) || 0};
}

export async function luuNhipBan(suKienId: number, nhip: string, opts: PricingServiceOptions = {}): Promise<void> {
  kiemTraSuKienId(suKienId);
  if (!laMaNhip(nhip)) throw new PricingServiceError('NHIP_BAN_KHONG_HOP_LE', '22023');
  if (dungMock(opts)) {
    const phien = moPhien(opts);
    const cu = phien.state as typeof phien.state & {nhipBan?: Record<number, string>};
    const moi = {...cu, nhipBan: {...cu.nhipBan, [suKienId]: nhip}};
    luuPhien(phien, moi);
    return;
  }
  const client = layClient(opts) as unknown as RpcNguLieu;
  const {error} = await client.rpc('luu_nhip_ban', {p_su_kien_id: suKienId, p_nhip: nhip});
  if (error) throw new PricingServiceError(error.message, error.code);
}
