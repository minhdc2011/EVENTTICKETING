import {useMemo} from 'react';
import type {SoLieuDinhGiaRow} from '../../services/pricingService';
import {THANG_YEU_TO_TOI_DA, dinhDangPhanTram, giaiThichYeuTo, kePhachDeXuatGia} from '../../domain/priceInsight.js';
import type {YeuToGia} from '../../domain/priceInsight';
import {gioDaMoBan} from '../../domain/pricingEngine.js';
import {tomTatDeXuat} from '../../domain/proposalSummary.js';
import {IconArrowDown, IconArrowUp} from './OrganizerIcons';

export type ProposalExplainProps = {
  /** Số liệu tại thời điểm đề xuất. */
  r: number | null;
  u: number | null;
  tRem: number | null;
  giaHienHanh: number | null;
  giaDeXuat: number | null;
  /** Tốc độ bán thực tế, kỳ vọng (vé/giờ) và thời điểm lúc đề xuất được tạo. */
  tocDoThucTe?: number | null;
  tocDoKyVong?: number | null;
  thoiGianDeXuat?: string | null;
  /** Dòng số liệu hiện tại của khu (ngưỡng, trọng số, số vé); thiếu thì dùng mặc định và bỏ phần doanh thu. */
  row: SoLieuDinhGiaRow | null;
};

function Thanh({yeuTo}: {yeuTo: YeuToGia}) {
  const d = yeuTo.delta;
  const rong = d === null ? 0 : Math.min(Math.abs(d) / THANG_YEU_TO_TOI_DA, 1) * 50;
  const lop = yeuTo.huong === 'TANG' ? 'is-up' : yeuTo.huong === 'GIAM' ? 'is-down' : 'is-flat';
  return (
    <span className="org-pe-track" aria-hidden="true">
      <span className="org-pe-mid" />
      {d !== null && d !== 0 && (
        <span
          className={`org-pe-bar ${lop}`}
          style={d > 0 ? {left: '50%', width: `${rong}%`} : {right: '50%', width: `${rong}%`}}
        />
      )}
    </span>
  );
}

function yeuToCuaDeXuat({r, u, tRem, tocDoThucTe = null, tocDoKyVong = null, thoiGianDeXuat = null, row}: ProposalExplainProps) {
  return giaiThichYeuTo({
    r,
    u,
    tRem,
    tocDoThucTe,
    tocDoKyVong,
    gioDaMo: gioDaMoBan(row?.thoi_gian_mo_ban, thoiGianDeXuat),
    tongGioBan: row?.tong_gio_mo_ban,
    duongCong: row?.duong_cong,
    giaGoc: row?.gia_goc,
    giaSan: row?.gia_san,
    giaTran: row?.gia_tran,
    nguongThap: row?.nguong_thap,
    nguongCao: row?.nguong_cao,
    trongSoLapDay: row?.trong_so_lap_day,
    trongSoTocDo: row?.trong_so_toc_do,
    trongSoThoiGian: row?.trong_so_thoi_gian,
  });
}

/** Phần đầu thẻ đề xuất: tăng hay giảm, từ bao nhiêu sang bao nhiêu, vì sao, bằng lời thường. */
export function ProposalSummary(props: ProposalExplainProps & {giaCuText: string; giaMoiText: string; phanTramText: string; hanText: string}) {
  const tomTat = tomTatDeXuat({
    giaHienHanh: props.giaHienHanh,
    giaDeXuat: props.giaDeXuat,
    yeuTo: yeuToCuaDeXuat(props).yeuTo,
    r: props.r,
    tocDoThucTe: props.tocDoThucTe ?? null,
    tRem: props.tRem,
  });
  return (
    <div className="org-proposal-summary" data-od-id="proposal-summary">
      <p className="org-proposal-summary-title">
        {tomTat?.huong === 'TANG' && <IconArrowUp size={16} />}
        {tomTat?.huong === 'GIAM' && <IconArrowDown size={16} />}
        <span>{tomTat?.tieuDe ?? 'Đề xuất giá'}</span>
      </p>
      <p className="org-proposal-summary-price org-proposal-num">
        <span className="org-proposal-summary-old">{props.giaCuText}</span>
        <span aria-label="đổi thành">→</span>
        <strong>{props.giaMoiText}</strong>
        <span className="org-proposal-summary-pct">({props.phanTramText})</span>
      </p>
      {tomTat && (
        <>
          <p className="org-proposal-summary-why">Vì sao?</p>
          <ul>
            {tomTat.lyDo.map((chu) => (
              <li key={chu}>{chu}</li>
            ))}
          </ul>
        </>
      )}
      <p className="org-proposal-summary-note">
        Mỗi lần chỉ đổi một phần rồi theo dõi người mua. Giá chỉ đổi khi được duyệt. Hạn xử lý: {props.hanText}.
      </p>
    </div>
  );
}

/** Giải thích "vì sao đề xuất này" (đóng góp ba yếu tố) và tác động doanh thu nếu duyệt so với giữ giá. */
export function ProposalExplain({
  r, u, tRem, tocDoThucTe = null, tocDoKyVong = null, thoiGianDeXuat = null, giaHienHanh, giaDeXuat, row,
}: ProposalExplainProps) {
  const giaiThich = useMemo(
    () => yeuToCuaDeXuat({r, u, tRem, tocDoThucTe, tocDoKyVong, thoiGianDeXuat, giaHienHanh, giaDeXuat, row}),
    [r, u, tRem, tocDoThucTe, tocDoKyVong, thoiGianDeXuat, giaHienHanh, giaDeXuat, row],
  );
  const kePhach = useMemo(
    () =>
      kePhachDeXuatGia({
        giaHienHanh,
        giaDeXuat,
        giaGoc: row?.gia_goc,
        bienDo: row?.bien_do,
        giaSan: row?.gia_san,
        giaTran: row?.gia_tran,
        buocNhay: row?.buoc_nhay,
        giaiThich,
      }),
    [giaHienHanh, giaDeXuat, row, giaiThich],
  );

  return (
    <div className="org-pe">
      <div className="org-pe-block">
        <h5 className="org-pe-title">Vì sao hệ thống đề xuất giá này</h5>
        <ul className="org-pe-list">
          {giaiThich.yeuTo.map((y) => (
            <li key={y.ma} className="org-pe-item">
              <div className="org-pe-row">
                <span className="org-pe-name">{y.nhan}</span>
                <Thanh yeuTo={y} />
                <span className={`org-pe-value org-pe-num ${y.huong === 'TANG' ? 'is-up' : y.huong === 'GIAM' ? 'is-down' : ''}`}>
                  {y.huong === 'TANG' && <IconArrowUp size={12} />}
                  {y.huong === 'GIAM' && <IconArrowDown size={12} />}
                  {y.delta === null ? 'Thiếu dữ liệu' : dinhDangPhanTram(y.delta, {dau: true})}
                </span>
              </div>
              <p className="org-pe-note">{y.giaiThich}</p>
            </li>
          ))}
        </ul>
      </div>

      {kePhach && (
        <div className="org-pe-block">
          <h5 className="org-pe-title">Từ giá hiện tại đến giá đề xuất</h5>
          <ol className="org-pe-steps">
            {kePhach.map((d) => (
              <li key={d.ma} className={`org-pe-step${d.ma === 'DE_XUAT' ? ' is-main' : ''}`}>
                <span className="org-pe-step-label">{d.nhan}</span>
                <span className="org-pe-step-text">{d.noiDung}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
