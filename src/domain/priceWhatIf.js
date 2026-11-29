// Mô phỏng what-if: giữ giá cố định hay để hệ thống đổi giá theo từng chu kỳ?
// Thuần tính toán, không gọi mạng, không ghi dữ liệu. Dùng đúng computePriceProposal của engine để giá động
// đi qua cùng các bước (biên độ mỗi chu kỳ, làm tròn theo bước giá, kẹp sàn–trần, deadband).
//
// Đây là phép thử theo GIẢ ĐỊNH do Ban tổ chức chọn (kịch bản cầu và độ nhạy giá), không phải dự báo nhu cầu.
import {computePriceProposal} from './pricingEngine.js';

/** Một chu kỳ tính giá trong mô phỏng (giờ). Khớp cửa sổ 6 giờ của Demand Simulator. */
export const CHU_KY_GIO = 6;
export const TOI_DA_CHU_KY = 200;

/**
 * Hệ số cầu so với tốc độ "bán đều hết số vé còn lại trước giờ diễn" (=1), theo vị trí trong thời gian bán (0..1).
 */
export const KICH_BAN_CAU = Object.freeze([
  {ma: 'yeu', nhan: 'Cầu yếu', moTa: 'Bán bằng nửa tốc độ cần để hết vé', he: () => 0.5},
  {ma: 'dung', nhan: 'Đúng kỳ vọng', moTa: 'Bán đều, vừa hết vé sát giờ diễn', he: () => 1},
  {ma: 'manh', nhan: 'Cầu mạnh', moTa: 'Bán nhanh gấp 1,6 lần tốc độ cần thiết', he: () => 1.6},
  {
    ma: 'bung_no_cuoi',
    nhan: 'Chậm rồi bùng nổ cuối',
    moTa: 'Bán chậm 60% thời gian đầu, sau đó gấp 2 lần',
    he: (vitri) => (vitri < 0.6 ? 0.6 : 2),
  },
]);

/** Độ nhạy giá ε: cầu tại giá P = cầu tại giá cố định × (giá cố định / P)^ε. */
export const DO_NHAY_GIA = Object.freeze([
  {ma: 'thap', nhan: 'Thấp', moTa: 'Khán giả ít để ý giá', epsilon: 0.3},
  {ma: 'vua', nhan: 'Vừa', moTa: 'Giá tăng 10% thì lượng mua giảm khoảng 8%', epsilon: 0.8},
  {ma: 'cao', nhan: 'Cao', moTa: 'Khán giả rất nhạy giá', epsilon: 1.5},
]);

const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * @param {object} p
 * @param {object} p.quyTac  {giaGoc, giaSan, giaTran, buocNhay, bienDo, nguongThap, nguongCao, trongSoLapDay, trongSoTocDo, trongSoThoiGian}
 * @param {number} p.giaHienHanh giá khán giả đang thấy; giá cố định giữ nguyên mức này
 * @param {number} p.nTotal
 * @param {number} p.nSold
 * @param {number} [p.nHold]  vé đang giữ chỗ, coi như chưa bán nhưng không còn trống
 * @param {number} p.gioConLai số giờ từ bây giờ tới giờ diễn
 * @param {string} p.kichBan  mã trong KICH_BAN_CAU
 * @param {string} p.doNhay   mã trong DO_NHAY_GIA
 * @param {number} [p.u0]     tốc độ bán so với kỳ vọng ở thời điểm hiện tại (nếu biết), dùng cho chu kỳ đầu
 */
export function moPhongWhatIf(p) {
  const kb = KICH_BAN_CAU.find((k) => k.ma === p?.kichBan);
  const dn = DO_NHAY_GIA.find((d) => d.ma === p?.doNhay);
  const nTotal = so(p?.nTotal);
  const nSold = so(p?.nSold);
  const nHold = so(p?.nHold) ?? 0;
  const gia0 = so(p?.giaHienHanh);
  const gio = so(p?.gioConLai);
  if (!kb || !dn || !p?.quyTac || nTotal === null || nSold === null || gia0 === null || gio === null) {
    return {ok: false, lyDo: 'THIEU_DU_LIEU'};
  }
  if (!(nTotal > 0) || nSold < 0 || nHold < 0 || !(gia0 > 0) || !(gio > 0)) return {ok: false, lyDo: 'DU_LIEU_KHONG_HOP_LE'};
  const conTrong0 = Math.max(0, nTotal - nSold - nHold);
  if (conTrong0 === 0) return {ok: false, lyDo: 'HET_VE_TRONG'};

  const q = p.quyTac;
  const rule = {
    basePrice: q.giaGoc, floor: q.giaSan, ceiling: q.giaTran, step: q.buocNhay, maxChange: q.bienDo,
    lowFill: q.nguongThap, highFill: q.nguongCao, wFill: q.trongSoLapDay, wVelocity: q.trongSoTocDo,
    wTime: q.trongSoThoiGian,
  };

  const soChuKy = Math.min(TOI_DA_CHU_KY, Math.max(1, Math.ceil(gio / CHU_KY_GIO)));
  // Tốc độ kỳ vọng mỗi chu kỳ = số vé còn trống chia đều cho các chu kỳ còn lại.
  const kyVong = conTrong0 / soChuKy;

  const chay = (laDong) => {
    let sold = nSold;
    let gia = gia0;
    let doanhThu = 0;
    let banKyTruoc = null;
    let soLanDoi = 0;
    let hetVeLuc = null;
    const diemGia = [{h: 0, gia}];
    const diemDoanhThu = [{h: 0, v: 0}];
    for (let k = 1; k <= soChuKy; k += 1) {
      const gioBatDau = (k - 1) * CHU_KY_GIO;
      const conLai = Math.max(0, nTotal - sold - nHold);
      if (conLai <= 0) {
        if (hetVeLuc === null) hetVeLuc = gioBatDau;
        diemGia.push({h: Math.min(gio, k * CHU_KY_GIO), gia});
        diemDoanhThu.push({h: Math.min(gio, k * CHU_KY_GIO), v: doanhThu});
        continue;
      }
      if (laDong) {
        const kq = computePriceProposal({
          rule,
          currentPrice: gia,
          totalSeats: nTotal,
          soldSeats: sold,
          heldSeats: nHold,
          hoursRemaining: Math.max(0, gio - gioBatDau),
          velocityRatio: banKyTruoc === null ? (so(p.u0) ?? 1) : banKyTruoc / kyVong,
        });
        const moi = kq.proposedPrice;
        if (typeof moi === 'number' && Number.isFinite(moi) && moi > 0 && moi !== gia) {
          const chiDeadband = !kq.shouldPropose && kq.skipReasons.some((s) => s !== 'CHENH_LECH_DUOI_BUOC_NHAY');
          if (!chiDeadband && kq.shouldPropose) {
            gia = moi;
            soLanDoi += 1;
          }
        }
      }
      const viTri = (k - 1) / soChuKy;
      const cauCoDinh = kyVong * kb.he(viTri);
      const cau = cauCoDinh * Math.pow(gia0 / gia, dn.epsilon);
      const ban = Math.min(conLai, cau);
      sold += ban;
      doanhThu += ban * gia;
      banKyTruoc = ban;
      if (conLai - ban <= 1e-9 && hetVeLuc === null) hetVeLuc = gioBatDau + (ban / cau) * CHU_KY_GIO;
      diemGia.push({h: Math.min(gio, k * CHU_KY_GIO), gia});
      diemDoanhThu.push({h: Math.min(gio, k * CHU_KY_GIO), v: doanhThu});
    }
    if (hetVeLuc !== null) hetVeLuc = Math.min(hetVeLuc, gio);
    return {
      doanhThu,
      daBan: sold - nSold,
      conLai: Math.max(0, nTotal - sold - nHold),
      hetVeLuc,
      soLanDoi,
      giaCuoi: gia,
      diemGia,
      diemDoanhThu,
    };
  };

  const coDinh = chay(false);
  const dong = chay(true);
  const chenhLech = dong.doanhThu - coDinh.doanhThu;
  return {
    ok: true,
    chuKyGio: CHU_KY_GIO,
    soChuKy,
    conTrongBanDau: conTrong0,
    giaCoDinh: gia0,
    coDinh,
    dong,
    chenhLech,
    tyLe: coDinh.doanhThu > 0 ? chenhLech / coDinh.doanhThu : null,
    huong: chenhLech > 0.5 ? 'TANG' : chenhLech < -0.5 ? 'GIAM' : 'NGANG',
  };
}
