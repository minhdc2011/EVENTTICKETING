/**
 * Một chu kỳ định giá phía máy chủ: với mỗi sự kiện đã công khai có quy tắc giá đang bật, tính đề xuất bằng ĐÚNG engine
 * của giao diện (computePriceProposal), lưu qua luu_de_xuat_gia (PriceGuard), rồi để tu_duyet_he_thong áp giá cho khu
 * ở chế độ TU_DONG khi mức đổi nằm trong ngưỡng. Khu để tay duyệt thì đề xuất nằm lại chờ BTC.
 *
 * Module thuần: nhận `client` kiểu supabase-js (khóa service_role). Chạy được trong Deno (Edge Function) và Node (kiểm thử).
 */
import {computePriceProposal, gioDaMoBan, ruleFromQuyTacGia} from './pricingEngine.js';
import {docNhipBan, ganDuongCong} from './duongCongBan.js';
import {chayDinhGiaNgayLogic, formatLyDoDeXuat} from './pricingServiceCore.js';
import {layNguCanhDoanhThu} from './revenueGuard.js';

const so = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

const COT_SO = [
  'gia_hien_hanh', 'gia_goc', 'gia_san', 'gia_tran', 'buoc_nhay', 'bien_do', 'nguong_thap', 'nguong_cao',
  'trong_so_lap_day', 'trong_so_toc_do', 'trong_so_thoi_gian', 'n_total', 'n_sold', 'n_hold', 'so_ban_6h', 'v_actual',
  't_rem_gio', 'tong_gio_mo_ban', 'v_target',
];

export function chuanHoaDong(raw) {
  const r = {...raw};
  for (const k of COT_SO) r[k] = so(r[k]);
  r.dang_mo_ban = raw.dang_mo_ban === true;
  return r;
}

export function dauVaoEngine(row) {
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

export const lyDoMacDinh = (engine) => formatLyDoDeXuat(engine);

const loiRpc = (what, error) => new Error(`${what}: ${error.code ?? ''} ${error.message}`);

/**
 * Hai tham số chống đổi giá dồn dập (lấy từ CAU_HINH_LICH_TINH_GIA, mặc định cho môi trường demo; sản phẩm thật nên đặt lớn hơn):
 *  - GIAN_CACH_DOI_GIA_PHUT: sau một lần đổi giá thật của khu, nghỉ ngần này phút mới đề xuất tiếp (chu kỳ định giá).
 *  - KHOI_DONG_GIAM_PHUT: không đề xuất GIẢM giá khi chưa đủ ngần này phút kể từ lúc mở bán, lần đổi hoặc đặt lại gần nhất
 *    (khu vừa mở bán chưa có vé nào bán không có nghĩa là ế).
 *  - TU_CHOI_NGHI_PHUT: sau khi BTC TỪ CHỐI một đề xuất của khu, nghỉ ngần này phút mới đề xuất lại (từ chối không đổi giá
 *    nên không tính vào GIAN_CACH_DOI_GIA_PHUT; thiếu quãng nghỉ này thì đề xuất y hệt hiện lại sau vài phút).
 */
export const THAM_SO_MAC_DINH = Object.freeze({GIAN_CACH_DOI_GIA_PHUT: 3, KHOI_DONG_GIAM_PHUT: 5, TU_CHOI_NGHI_PHUT: 15});

export async function docThamSo(client) {
  const kq = {...THAM_SO_MAC_DINH};
  try {
    const {data, error} = await client.from('CAU_HINH_LICH_TINH_GIA').select('Khoa,GiaTri').in('Khoa', Object.keys(THAM_SO_MAC_DINH));
    if (!error) {
      for (const r of data ?? []) {
        const n = Number(r.GiaTri);
        if (Number.isFinite(n) && n >= 0) kq[r.Khoa] = n;
      }
    }
  } catch {
    // dùng mặc định
  }
  return kq;
}

/**
 * Với mỗi khu: thời điểm đổi giá thật gần nhất (không tính KHOI_TAO), thời điểm có bất kỳ dòng nhật ký giá nào gần nhất
 * và thời điểm BTC từ chối đề xuất gần nhất (tuChoiGanNhat).
 */
export async function docMocDoiGia(client, khuIds) {
  const moc = new Map();
  if (khuIds.length === 0) return moc;
  const {data, error} = await client.from('NHAT_KY_GIA').select('KhuVucID,LoaiBienDong,ThoiGianApDung').in('KhuVucID', khuIds);
  if (error) throw loiRpc('NHAT_KY_GIA', error);
  for (const r of data ?? []) {
    const t = Date.parse(r.ThoiGianApDung);
    if (!Number.isFinite(t)) continue;
    const m = moc.get(r.KhuVucID) ?? {thatGanNhat: null, batKyGanNhat: null, tuChoiGanNhat: null};
    if (m.batKyGanNhat === null || t > m.batKyGanNhat) m.batKyGanNhat = t;
    if (r.LoaiBienDong !== 'KHOI_TAO' && (m.thatGanNhat === null || t > m.thatGanNhat)) m.thatGanNhat = t;
    moc.set(r.KhuVucID, m);
  }
  // Quãng nghỉ sau từ chối chỉ là tiện ích: lỗi đọc thì bỏ qua (không có quãng nghỉ), không làm hỏng chu kỳ giá.
  try {
    const tc = await client.from('DE_XUAT_GIA').select('KhuVucID,TrangThaiDuyet,ThoiGianDuyet').in('KhuVucID', khuIds).in('TrangThaiDuyet', ['REJECTED']);
    if (!tc.error) {
      for (const r of tc.data ?? []) {
        if (r.TrangThaiDuyet !== 'REJECTED') continue;
        const t = Date.parse(r.ThoiGianDuyet);
        if (!Number.isFinite(t)) continue;
        const m = moc.get(r.KhuVucID) ?? {thatGanNhat: null, batKyGanNhat: null, tuChoiGanNhat: null};
        if (m.tuChoiGanNhat === null || t > m.tuChoiGanNhat) m.tuChoiGanNhat = t;
        moc.set(r.KhuVucID, m);
      }
    }
  } catch {
    // dùng không có quãng nghỉ
  }
  return moc;
}

/** Áp hai tham số trên lên kết quả engine: trả bản không đề xuất (kèm lý do) nếu chưa đến lúc. */
export function apChuKy(engine, row, moc, tham, bayGio) {
  if (!engine.shouldPropose) return engine;
  const m = moc.get(row.khu_vuc_id) ?? {thatGanNhat: null, batKyGanNhat: null, tuChoiGanNhat: null};
  if (m.thatGanNhat !== null && bayGio - m.thatGanNhat < tham.GIAN_CACH_DOI_GIA_PHUT * 60000) {
    return {...engine, shouldPropose: false, skipReasons: [...engine.skipReasons, 'DANG_NGHI_GIUA_HAI_LAN_DOI']};
  }
  if (m.tuChoiGanNhat !== null && bayGio - m.tuChoiGanNhat < (tham.TU_CHOI_NGHI_PHUT ?? 15) * 60000) {
    return {...engine, shouldPropose: false, skipReasons: [...engine.skipReasons, 'DANG_NGHI_SAU_KHI_TU_CHOI']};
  }
  const giam = typeof engine.proposedPrice === 'number' && engine.proposedPrice < row.gia_hien_hanh;
  if (giam) {
    const mocBatDau = Math.max(m.batKyGanNhat ?? 0, Date.parse(row.thoi_gian_mo_ban ?? '') || 0);
    if (bayGio - mocBatDau < tham.KHOI_DONG_GIAM_PHUT * 60000) {
      return {...engine, shouldPropose: false, skipReasons: [...engine.skipReasons, 'CHO_KHOI_DONG_TRUOC_KHI_GIAM']};
    }
  }
  return engine;
}

/** Sự kiện CONG_KHAI có ít nhất một quy tắc giá đang bật. */
export async function docSuKienCanTinh(client) {
  const qt = await client.from('QUY_TAC_GIA').select('KhuVucID').eq('TrangThaiKichHoat', true);
  if (qt.error) throw loiRpc('QUY_TAC_GIA', qt.error);
  const khuIds = (qt.data ?? []).map((r) => r.KhuVucID);
  if (khuIds.length === 0) return [];
  const kv = await client.from('KHU_VUC').select('SuKienID').in('KhuVucID', khuIds);
  if (kv.error) throw loiRpc('KHU_VUC', kv.error);
  const ids = [...new Set((kv.data ?? []).map((r) => r.SuKienID))];
  const sk = await client.from('SU_KIEN').select('SuKienID').in('SuKienID', ids).eq('TrangThaiCongBo', 'CONG_KHAI');
  if (sk.error) throw loiRpc('SU_KIEN', sk.error);
  return (sk.data ?? []).map((r) => r.SuKienID).sort((a, b) => a - b);
}

export async function chayChoSuKien(client, suKienId, {bayGio = Date.now()} = {}) {
  const khuTruoc = await client.from('KHU_VUC').select('KhuVucID').eq('SuKienID', suKienId);
  if (khuTruoc.error) throw loiRpc('KHU_VUC', khuTruoc.error);
  const tham = await docThamSo(client);
  const moc = await docMocDoiGia(client, (khuTruoc.data ?? []).map((k) => k.KhuVucID));

  const docQuyTac = async (id) => {
    const khu = await client.from('KHU_VUC').select('KhuVucID').eq('SuKienID', id);
    if (khu.error) throw loiRpc('KHU_VUC', khu.error);
    const khuIds = (khu.data ?? []).map((k) => k.KhuVucID);
    if (khuIds.length === 0) return [];
    const qt = await client.from('QUY_TAC_GIA').select('QuyTacGiaID,NgayCapNhat').in('KhuVucID', khuIds);
    if (qt.error) throw loiRpc('QUY_TAC_GIA', qt.error);
    return qt.data ?? [];
  };

  const {hetHan, theoKhu} = await chayDinhGiaNgayLogic(
    {
      hetHan: async (id) => {
        const {data, error} = await client.rpc('het_han_de_xuat_gia', {p_su_kien_id: id});
        if (error) throw loiRpc('het_han_de_xuat_gia', error);
        return {deXuatHetHan: data?.deXuatHetHan ?? [], soLuong: Number(data?.soLuong ?? 0)};
      },
      docQuyTac,
      soLieu: async (id) => {
        const {data, error} = await client.rpc('lay_so_lieu_dinh_gia', {p_su_kien_id: id});
        if (error) throw loiRpc('lay_so_lieu_dinh_gia', error);
        if (!Array.isArray(data)) throw new Error('lay_so_lieu_dinh_gia: phản hồi không phải mảng');
        return ganDuongCong(data.map(chuanHoaDong), await docNhipBan(client, id));
      },
      tinh: (row) => apChuKy(computePriceProposal(dauVaoEngine(row)), row, moc, tham, bayGio),
      // Module B (Huyền): cầu đã lọc + RevenueGuard; lỗi/chưa có migration → như Sprint 2.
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
      luuDeXuat: async (row, engine, ngay) => {
        const {data, error} = await client.rpc('luu_de_xuat_gia', {
          p_khu_vuc_id: row.khu_vuc_id,
          p_quy_tac_gia_id: row.quy_tac_gia_id,
          p_quy_tac_ngay_cap_nhat: ngay,
          p_gia_de_xuat: engine.proposedPrice,
          p_gia_tinh_toan_tho: engine.intermediate.rawPrice,
          p_ly_do: lyDoMacDinh(engine),
        });
        if (error) throw loiRpc('luu_de_xuat_gia', error);
        if (data?.ketQua === 'DA_LUU') {
          return {
            ketQua: 'DA_LUU',
            deXuatId: Number(data.deXuatId),
            giaDeXuat: Number(data.giaDeXuat),
            giaHienTai: Number(data.giaHienTai),
            loaiCanhBao: data.loaiCanhBao,
            deXuatHetHan: data.deXuatHetHan ?? [],
          };
        }
        return {ketQua: 'BI_CHAN', maChan: data?.maChan ?? 'KHONG_RO', nhatKyId: data?.nhatKyId ?? null, deXuatHetHan: data?.deXuatHetHan ?? []};
      },
    },
    suKienId,
  );

  const tuDuyet = [];
  for (const k of theoKhu) {
    if (k.ketQua !== 'DA_LUU') continue;
    try {
      const {data, error} = await client.rpc('tu_duyet_he_thong', {p_de_xuat_id: k.deXuatId});
      if (error) throw loiRpc('tu_duyet_he_thong', error);
      tuDuyet.push({khuVucId: k.khuVucId, deXuatId: k.deXuatId, ketQua: data?.ketQua ?? 'KHONG_RO', ma: data?.ma ?? null});
    } catch (e) {
      tuDuyet.push({khuVucId: k.khuVucId, deXuatId: k.deXuatId, ketQua: 'LOI', ma: String(e.message ?? e)});
    }
  }
  return {
    suKienId,
    hetHan: hetHan.soLuong,
    daLuu: theoKhu.filter((k) => k.ketQua === 'DA_LUU').length,
    biChan: theoKhu.filter((k) => k.ketQua === 'BI_CHAN').map((k) => k.maChan),
    loi: theoKhu.filter((k) => k.ketQua === 'LOI').map((k) => k.loi),
    tuDuyet,
  };
}

/**
 * @param {*} client supabase-js với khóa service_role
 * @param {{suKienId?: number | null}} [tuyChon] có suKienId thì chỉ tính sự kiện đó (gọi sau thanh toán), không thì mọi sự kiện cần tính
 */
export async function chayChuKyTinhGia(client, {suKienId = null, bayGio = Date.now()} = {}) {
  const ids = Number.isInteger(suKienId) && suKienId > 0 ? [suKienId] : await docSuKienCanTinh(client);
  const ketQua = [];
  for (const id of ids) {
    try {
      ketQua.push(await chayChoSuKien(client, id, {bayGio}));
    } catch (e) {
      ketQua.push({suKienId: id, loiChung: String(e.message ?? e)});
    }
  }
  return {soSuKien: ids.length, ketQua};
}
