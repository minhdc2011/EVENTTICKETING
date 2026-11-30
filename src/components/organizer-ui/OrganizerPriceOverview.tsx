import {Fragment} from 'react';
import type {SoLieuDinhGiaRow} from '../../services/pricingService';
import {danhGiaGiaKhu} from '../../domain/priceOverview.js';
import {nhanCacSuatDien} from '../../domain/suatDienNhan.js';
import type {MucGia} from '../../domain/priceOverview';
import {IconArrowDown, IconArrowUp, IconCheck, IconInfoCircle} from './OrganizerIcons';
import './organizer-price-overview.css';

const vnd = new Intl.NumberFormat('vi-VN');

function tenKhu(r: SoLieuDinhGiaRow): string {
  return r.ten_khu_vuc ?? r.ma_khu_vuc ?? `Khu #${r.khu_vuc_id}`;
}

const NHAN_MUC: Record<MucGia, string> = {
  HOP_LY: 'Hợp lý',
  NEN_TANG: 'Có thể tăng',
  NEN_GIAM: 'Cân nhắc giảm',
  CHO_DUYET: 'Chờ bạn duyệt',
  CHUA_BAT: 'Chưa bật giá động',
  HET_VE: 'Hết vé',
  THIEU_SO_LIEU: 'Thiếu số liệu',
};

export type OrganizerPriceOverviewProps = {
  rows: SoLieuDinhGiaRow[];
  moPhong: boolean;
  /** Chuyển sang mục khác trong thanh bên trái. */
  onGoto?: (view: 'bien-dong' | 'cau-hinh' | 'de-xuat') => void;
};

/** Tình hình bán và giá hiện tại của từng khu, kèm nhận xét "giá có hợp lý không" bằng ngôn ngữ BTC. */
export function OrganizerPriceOverview({rows, moPhong, onGoto}: OrganizerPriceOverviewProps) {
  if (rows.length === 0) return null;
  // Sự kiện nhiều suất: cùng một tên khu xuất hiện ở mỗi suất, nên thêm dòng tiêu đề để biết dòng nào của suất nào.
  const nhanSuat = nhanCacSuatDien(rows);
  const nhieuSuat = nhanSuat.size > 1;
  const tong = rows.reduce((s, r) => s + (r.n_total ?? 0), 0);
  const ban = rows.reduce((s, r) => s + (r.n_sold ?? 0), 0);
  const giu = rows.reduce((s, r) => s + (r.n_hold ?? 0), 0);
  const cho = rows.filter((r) => r.co_pending).length;
  const canXem = rows.filter((r) => {
    const m = danhGiaGiaKhu({
      nTotal: r.n_total, nSold: r.n_sold, nHold: r.n_hold, giaHienHanh: r.gia_hien_hanh, giaGoc: r.gia_goc,
      giaSan: r.gia_san, giaTran: r.gia_tran, tRemGio: r.t_rem_gio, coQuyTac: r.co_quy_tac, kichHoat: r.kich_hoat,
      coPending: r.co_pending,
    }).muc;
    return m === 'NEN_TANG' || m === 'NEN_GIAM';
  }).length;

  return (
    <section className="org-pricing-section org-ov" aria-labelledby="price-overview-title">
      <div className="org-ph-head">
        <h3 id="price-overview-title" className="org-pricing-section-title">
          Tình hình bán và giá hiện tại
        </h3>
        {moPhong && <span className="org-chip">[MÔ PHỎNG]</span>}
      </div>

      <p className="org-ov-sum">
        Đã bán <strong className="org-ov-num">{vnd.format(ban)}</strong> / {vnd.format(tong)} vé
        {giu > 0 ? <> (đang giữ chỗ {vnd.format(giu)})</> : null}.{' '}
        {cho > 0 ? (
          <>
            Có <strong>{cho}</strong> khu đang chờ bạn duyệt giá.{' '}
            {onGoto && (
              <button type="button" className="org-ov-link" onClick={() => onGoto('de-xuat')}>
                Xem đề xuất
              </button>
            )}
          </>
        ) : canXem > 0 ? (
          <>
            <strong>{canXem}</strong> khu có giá nên xem lại.{' '}
            {onGoto && (
              <button type="button" className="org-ov-link" onClick={() => onGoto('de-xuat')}>
                Xem đề xuất
              </button>
            )}
          </>
        ) : (
          'Giá các khu đang hợp lý với tình hình bán.'
        )}
      </p>

      <p className="org-ph-scroll-hint">Vuốt ngang để xem đủ các cột.</p>
      <div className="org-ph-table-wrap" role="region" aria-label="Bảng tình hình bán và giá hiện tại, cuộn ngang để xem thêm cột" tabIndex={0}>
        <table className="org-ph-table">
          <thead>
            <tr>
              <th scope="col">Khu</th>
              <th scope="col">Đã bán</th>
              <th scope="col">Giá hiện tại</th>
              <th scope="col">So với giá gốc</th>
              <th scope="col">Nhận xét</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const dauSuat = nhieuSuat && (i === 0 || rows[i - 1].suat_dien_id !== r.suat_dien_id);
              const d = danhGiaGiaKhu({
                nTotal: r.n_total, nSold: r.n_sold, nHold: r.n_hold, giaHienHanh: r.gia_hien_hanh, giaGoc: r.gia_goc,
                giaSan: r.gia_san, giaTran: r.gia_tran, tRemGio: r.t_rem_gio, coQuyTac: r.co_quy_tac, kichHoat: r.kich_hoat,
                coPending: r.co_pending,
              });
              const tang = d.soVoiGoc !== null && d.soVoiGoc > 0.0005;
              const giam = d.soVoiGoc !== null && d.soVoiGoc < -0.0005;
              return (
                <Fragment key={`${r.suat_dien_id}-${r.khu_vuc_id}`}>
                  {dauSuat && (
                    <tr className="org-ov-suat-row">
                      <th scope="rowgroup" colSpan={5}>
                        {nhanSuat.get(r.suat_dien_id)?.nhan ?? 'Suất diễn'}
                      </th>
                    </tr>
                  )}
                  <tr>
                  <td className="org-ov-name">{tenKhu(r)}</td>
                  <td className="org-ph-nowrap">
                    <span className="org-ov-num">
                      {d.daBan !== null ? vnd.format(d.daBan) : '—'} / {r.n_total !== null ? vnd.format(r.n_total) : '—'}
                    </span>
                    {d.tyLeBan !== null && <span className="org-ov-sub"> ({Math.round(d.tyLeBan * 100)}%)</span>}
                  </td>
                  <td className="org-ph-num org-ph-nowrap">
                    {r.gia_hien_hanh !== null ? `${vnd.format(r.gia_hien_hanh)} đ` : '—'}
                  </td>
                  <td className={`org-ph-nowrap ${tang ? 'org-ph-up' : giam ? 'org-ph-down' : ''}`}>
                    {d.soVoiGoc === null ? (
                      '—'
                    ) : (
                      <span className="org-ph-delta">
                        {tang && <IconArrowUp size={13} />}
                        {giam && <IconArrowDown size={13} />}
                        {tang ? '+' : giam ? '−' : ''}
                        {String(Math.abs(Math.round(d.soVoiGoc * 1000) / 10)).replace('.', ',')}%
                      </span>
                    )}
                  </td>
                  <td className="org-ov-note">
                    <span className={`org-ov-chip org-ov-chip-${d.muc.toLowerCase().replace('_', '-')}`}>
                      {d.muc === 'HOP_LY' && <IconCheck size={12} />}
                      {d.muc === 'CHUA_BAT' && <IconInfoCircle size={12} />}
                      {NHAN_MUC[d.muc]}
                    </span>
                    <span className="org-ov-text">{d.nhanXet}</span>
                  </td>
                </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
