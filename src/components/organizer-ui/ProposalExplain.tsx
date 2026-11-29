import {useMemo} from 'react';
import type {SoLieuDinhGiaRow} from '../../services/pricingService';
import {THANG_YEU_TO_TOI_DA, dinhDangPhanTram, giaiThichYeuTo, tacDongDoanhThu} from '../../domain/priceInsight.js';
import type {YeuToGia} from '../../domain/priceInsight';
import {IconArrowDown, IconArrowUp} from './OrganizerIcons';

const vnd = new Intl.NumberFormat('vi-VN');

export type ProposalExplainProps = {
  /** Số liệu tại thời điểm đề xuất. */
  r: number | null;
  u: number | null;
  tRem: number | null;
  giaHienHanh: number | null;
  giaDeXuat: number | null;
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

/** Giải thích "vì sao đề xuất này" (đóng góp ba yếu tố) và tác động doanh thu nếu duyệt so với giữ giá. */
export function ProposalExplain({r, u, tRem, giaHienHanh, giaDeXuat, row}: ProposalExplainProps) {
  const giaiThich = useMemo(
    () =>
      giaiThichYeuTo({
        r,
        u,
        tRem,
        giaGoc: row?.gia_goc,
        nguongThap: row?.nguong_thap,
        nguongCao: row?.nguong_cao,
        trongSoLapDay: row?.trong_so_lap_day,
        trongSoTocDo: row?.trong_so_toc_do,
        trongSoThoiGian: row?.trong_so_thoi_gian,
      }),
    [r, u, tRem, row],
  );
  const doanhThu = useMemo(
    () =>
      row
        ? tacDongDoanhThu({giaHienHanh, giaDeXuat, nTotal: row.n_total, nSold: row.n_sold, nHold: row.n_hold})
        : null,
    [giaHienHanh, giaDeXuat, row],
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
        {giaiThich.tong !== null && (
          <p className="org-pe-sum">
            Cộng ba yếu tố: <strong className="org-pe-num">{dinhDangPhanTram(giaiThich.tong, {dau: true})}</strong> so với
            giá gốc
            {giaiThich.giaTho !== null && (
              <>
                {' '}
                (giá thô <span className="org-pe-num">{vnd.format(Math.round(giaiThich.giaTho))} đ</span>)
              </>
            )}
            . Giá đề xuất còn qua giới hạn biên độ mỗi chu kỳ, làm tròn theo bước giá và kẹp trong sàn–trần.
          </p>
        )}
      </div>

      {doanhThu && (
        <div className="org-pe-block">
          <h5 className="org-pe-title">Duyệt so với giữ giá</h5>
          {doanhThu.conTrong === 0 ? (
            <p className="org-pe-note">Khu đã hết vé trống nên đổi giá không còn tác động tới doanh thu.</p>
          ) : (
            <>
              <div className="org-pe-compare">
                <div className="org-pe-cell">
                  <span className="org-pe-cell-label">Giữ giá hiện hành</span>
                  <strong className="org-pe-num">{vnd.format(doanhThu.doanhThuGiu)} đ</strong>
                </div>
                <div className="org-pe-cell org-pe-cell-main">
                  <span className="org-pe-cell-label">Duyệt giá đề xuất</span>
                  <strong className="org-pe-num">{vnd.format(doanhThu.doanhThuDuyet)} đ</strong>
                </div>
                <div className="org-pe-cell">
                  <span className="org-pe-cell-label">Chênh lệch</span>
                  <strong
                    className={`org-pe-num ${doanhThu.chenhLech > 0 ? 'is-up' : doanhThu.chenhLech < 0 ? 'is-down' : ''}`}
                  >
                    {doanhThu.chenhLech > 0 ? '+' : doanhThu.chenhLech < 0 ? '−' : ''}
                    {vnd.format(Math.abs(doanhThu.chenhLech))} đ
                  </strong>
                </div>
              </div>
              <p className="org-pe-note">
                Tính trên {vnd.format(doanhThu.conTrong)} vé còn trống, giả định bán được như nhau ở hai mức giá. Hòa vốn:{' '}
                {doanhThu.huong === 'TANG'
                  ? `doanh thu không giảm nếu số vé bán được còn từ ${dinhDangPhanTram(doanhThu.hoaVonKhoiLuong)} so với khi giữ giá.`
                  : doanhThu.huong === 'GIAM'
                    ? `cần bán được ít nhất ${dinhDangPhanTram(doanhThu.hoaVonKhoiLuong)} số vé so với khi giữ giá mới bù được phần giảm.`
                    : 'hai mức giá như nhau.'}{' '}
                Đây không phải dự báo nhu cầu.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
