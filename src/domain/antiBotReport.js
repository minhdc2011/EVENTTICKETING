/**
 * Trình bày báo cáo chống bot cho BTC bằng ngôn ngữ thường. Chỉ chuẩn hóa dữ liệu RPC bao_cao_chong_bot,
 * không tính điểm và không quyết định gì (AI chỉ gắn cờ, việc chặn do luật và OTP).
 */
export const CHE_DO_CHONG_BOT = [
  {ma: 'TAT', ten: 'Tắt', moTa: 'Mua vé chạy như bình thường, không chấm điểm.'},
  {
    ma: 'GIAM_SAT',
    ten: 'Giám sát',
    moTa: 'AI chấm điểm từng lượt giữ chỗ và báo cáo cho bạn. Khách không bị ảnh hưởng. Bot bị loại khỏi số liệu tính giá.',
  },
  {
    ma: 'BAO_VE',
    ten: 'Bảo vệ',
    moTa: 'Như Giám sát, thêm giới hạn số lượt giữ chỗ mỗi tài khoản và yêu cầu OTP khi thanh toán với lượt có rủi ro cao.',
  },
];

const NHAN_LY_DO = {
  log_tuoi_tk_gio: 'Tài khoản mới tạo',
  so_giu_cho_24h: 'Giữ chỗ rất nhiều lần trong 24 giờ',
  ty_le_het_han_7d: 'Hay giữ rồi bỏ, để hết hạn',
  so_tk_cung_phien: 'Nhiều tài khoản dùng chung một trình duyệt',
  log_giay_tu_mo_ban: 'Giữ chỗ ngay những giây đầu mở bán',
  so_ve_trong_giu: 'Giữ nhiều vé cùng lúc',
};

export function nhanLyDo(ma) {
  return NHAN_LY_DO[String(ma)] ?? 'Hành vi bất thường';
}

const NHAN_DA_DICH = new Set(Object.values(NHAN_LY_DO));
// Lý do có thể là dữ liệu RPC ({dacTrung}) hoặc nhãn đã dịch (báo cáo đã chuẩn hóa một lần).
const docLyDo = (l) => (typeof l === 'string' && NHAN_DA_DICH.has(l) ? l : nhanLyDo(l?.dacTrung ?? l));

const so = (v, macDinh = 0) => (Number.isFinite(Number(v)) ? Number(v) : macDinh);

/**
 * Chuẩn hóa báo cáo. Gọi lại trên kết quả đã chuẩn hóa vẫn cho đúng kết quả đó (service và component đều gọi).
 */
export function chuanHoaBaoCao(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const lyDoPhoBien = (Array.isArray(r.lyDoPhoBien)
    ? r.lyDoPhoBien.map((l) => ({ma: String(l?.ma ?? ''), nhan: nhanLyDo(l?.ma), soLuot: so(l?.soLuot)}))
    : Object.entries(r.lyDoPhoBien && typeof r.lyDoPhoBien === 'object' ? r.lyDoPhoBien : {})
      .map(([ma, n]) => ({ma, nhan: nhanLyDo(ma), soLuot: so(n)})))
    .sort((a, b) => b.soLuot - a.soLuot);
  const luotNghiNgo = (Array.isArray(r.luotNghiNgo) ? r.luotNghiNgo : []).map((x) => ({
    giuChoId: String(x?.giuChoId ?? ''),
    taiKhoan: String(x?.taiKhoan ?? '—'),
    diem: x?.diem === null || x?.diem === undefined ? null : so(x.diem, null),
    lyDo: (Array.isArray(x?.lyDo) ? x.lyDo : []).map(docLyDo),
    trangThai: String(x?.trangThai ?? ''),
    luc: x?.luc ? String(x.luc) : null,
  }));
  const soLuotDaCham = so(r.soLuotDaCham);
  const soLuotBiGanCo = so(r.soLuotBiGanCo);
  return {
    cheDo: CHE_DO_CHONG_BOT.some((c) => c.ma === r.cheDo) ? r.cheDo : 'TAT',
    mohinh: r.mohinh ? String(r.mohinh) : null,
    soLuotDaCham,
    soLuotBiGanCo,
    tyLeGanCo: soLuotDaCham > 0 ? soLuotBiGanCo / soLuotDaCham : 0,
    soVeBiGanCoDangGiu: so(r.soVeBiGanCoDangGiu),
    lyDoPhoBien,
    luotNghiNgo,
    cumTaiKhoanCungPhien: (Array.isArray(r.cumTaiKhoanCungPhien) ? r.cumTaiKhoanCungPhien : []).map((c) => ({
      soTaiKhoan: so(c?.soTaiKhoan),
      soVe: so(c?.soVe),
    })),
    taiKhoanChamNguongTocDo: so(r.taiKhoanChamNguongTocDo),
    soKhuCauBatThuong: Array.isArray(r.khuCauBatThuong) ? r.khuCauBatThuong.length : so(r.soKhuCauBatThuong),
  };
}
