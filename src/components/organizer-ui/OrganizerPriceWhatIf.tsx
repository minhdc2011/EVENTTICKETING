import {useId, useMemo, useState} from 'react';
import type {SoLieuDinhGiaRow} from '../../services/pricingService';
import {DO_NHAY_GIA, KICH_BAN_CAU, moPhongWhatIf} from '../../domain/priceWhatIf.js';
import {dinhDangPhanTram} from '../../domain/priceInsight.js';
import {IconArrowDown, IconArrowUp, IconInfoCircle} from './OrganizerIcons';
import {WhatIfChart} from './WhatIfChart';
import './organizer-price-insight.css';
import './organizer-price-whatif.css';

const vnd = new Intl.NumberFormat('vi-VN');
const tr = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 1});

function tien(v: number): string {
  return `${vnd.format(Math.round(v))} đ`;
}

function tienGon(v: number): string {
  if (Math.abs(v) >= 1_000_000_000) return `${tr.format(v / 1_000_000_000)} tỷ`;
  if (Math.abs(v) >= 1_000_000) return `${tr.format(v / 1_000_000)} tr`;
  if (Math.abs(v) >= 1000) return `${Math.round(v / 1000)}k`;
  return String(Math.round(v));
}

function nhanGio(h: number): string {
  if (h <= 0) return 'Bây giờ';
  if (h >= 48) return `Sau ${tr.format(h / 24)} ngày`;
  return `Sau ${Math.round(h)} giờ`;
}

function nhanKhu(row: SoLieuDinhGiaRow): string {
  return row.ten_khu_vuc ?? row.ma_khu_vuc ?? `Khu #${row.khu_vuc_id}`;
}

const LY_DO_KHONG_CHAY: Record<string, string> = {
  THIEU_DU_LIEU: 'Chưa đủ số liệu của khu này (giá hiện hành, số vé, thời gian còn lại) để mô phỏng.',
  DU_LIEU_KHONG_HOP_LE: 'Số liệu của khu này chưa hợp lệ để mô phỏng. Kiểm tra lại cấu hình giá.',
  CHUA_BAT_GIA_DONG: 'Khu này chưa bật định giá động nên không có khung giá để mô phỏng. Chọn khu khác hoặc cấu hình giá cho khu này.',
  HET_VE_TRONG: 'Khu này đã hết vé trống nên đổi giá không còn tác động tới doanh thu.',
};

export type OrganizerPriceWhatIfProps = {
  rows: SoLieuDinhGiaRow[];
  moPhong: boolean;
};

/** "Nếu cứ giữ giá thì sao?": so doanh thu còn lại giữa giá cố định và giá để hệ thống đổi, theo kịch bản cầu do BTC chọn. */
export function OrganizerPriceWhatIf({rows, moPhong}: OrganizerPriceWhatIfProps) {
  const [khuId, setKhuId] = useState<number | null>(null);
  const [kichBan, setKichBan] = useState<string>('dung');
  const [doNhay, setDoNhay] = useState<string>('vua');
  const idKhu = useId();
  const idKb = useId();
  const idDn = useId();

  // Mặc định chọn khu còn vé trống đầu tiên; khu hết vé không có gì để mô phỏng.
  const khuMacDinh =
    rows.find((r) => r.co_quy_tac && (r.n_total ?? 0) - (r.n_sold ?? 0) - (r.n_hold ?? 0) > 0) ??
    rows.find((r) => (r.n_total ?? 0) - (r.n_sold ?? 0) - (r.n_hold ?? 0) > 0) ??
    rows[0] ??
    null;
  const khu = rows.find((r) => r.khu_vuc_id === khuId) ?? khuMacDinh;

  const kq = useMemo(() => {
    if (!khu) return null;
    if (!khu.co_quy_tac) return {ok: false as const, lyDo: 'CHUA_BAT_GIA_DONG' as const};
    return moPhongWhatIf({
      quyTac: {
        giaGoc: khu.gia_goc,
        giaSan: khu.gia_san,
        giaTran: khu.gia_tran,
        buocNhay: khu.buoc_nhay,
        bienDo: khu.bien_do,
        nguongThap: khu.nguong_thap,
        nguongCao: khu.nguong_cao,
        trongSoLapDay: khu.trong_so_lap_day,
        trongSoTocDo: khu.trong_so_toc_do,
        trongSoThoiGian: khu.trong_so_thoi_gian,
      },
      giaHienHanh: khu.gia_hien_hanh,
      nTotal: khu.n_total,
      nSold: khu.n_sold,
      nHold: khu.n_hold,
      gioConLai: khu.t_rem_gio,
      kichBan,
      doNhay,
    });
  }, [khu, kichBan, doNhay]);

  if (rows.length === 0 || !khu) return null;
  const kbChon = KICH_BAN_CAU.find((k) => k.ma === kichBan);
  const dnChon = DO_NHAY_GIA.find((d) => d.ma === doNhay);

  return (
    <section className="org-pricing-section org-wi" aria-labelledby="price-whatif-title">
      <div className="org-ph-head">
        <h3 id="price-whatif-title" className="org-pricing-section-title">
          Nếu giữ giá thì sao?
        </h3>
        {moPhong && <span className="org-chip">[MÔ PHỎNG]</span>}
      </div>
      <p className="org-wi-lead">
        So doanh thu của số vé còn trống giữa hai cách: giữ nguyên giá hiện hành, hoặc để hệ thống đổi giá mỗi chu kỳ như
        thật. Kết quả phụ thuộc kịch bản cầu bạn chọn, nên đây là phép thử giả định, không phải dự báo.
      </p>

      <div className="org-wi-controls">
        <div className="org-wi-field">
          <label htmlFor={idKhu}>Khu vực</label>
          <select id={idKhu} className="org-select" value={khu.khu_vuc_id} onChange={(e) => setKhuId(Number(e.target.value))}>
            {rows.map((r) => (
              <option key={`${r.suat_dien_id}-${r.khu_vuc_id}`} value={r.khu_vuc_id}>
                {nhanKhu(r)}
                {r.co_quy_tac ? '' : ' (chưa bật giá động)'}
              </option>
            ))}
          </select>
        </div>
        <div className="org-wi-field">
          <label htmlFor={idKb}>Kịch bản cầu</label>
          <select id={idKb} className="org-select" value={kichBan} onChange={(e) => setKichBan(e.target.value)}>
            {KICH_BAN_CAU.map((k) => (
              <option key={k.ma} value={k.ma}>
                {k.nhan}
              </option>
            ))}
          </select>
          <span className="org-wi-hint">{kbChon?.moTa}</span>
        </div>
        <div className="org-wi-field">
          <label htmlFor={idDn}>Độ nhạy giá của khán giả</label>
          <select id={idDn} className="org-select" value={doNhay} onChange={(e) => setDoNhay(e.target.value)}>
            {DO_NHAY_GIA.map((d) => (
              <option key={d.ma} value={d.ma}>
                {d.nhan}
              </option>
            ))}
          </select>
          <span className="org-wi-hint">{dnChon?.moTa}</span>
        </div>
      </div>

      {kq && !kq.ok && (
        <div className="org-pricing-state" role="status">
          <IconInfoCircle size={18} />
          <span>{LY_DO_KHONG_CHAY[kq.lyDo] ?? 'Không mô phỏng được khu này.'}</span>
        </div>
      )}

      {kq && kq.ok && (
        <>
          <div className="org-pe-compare org-wi-result" aria-live="polite">
            <div className="org-pe-cell">
              <span className="org-pe-cell-label">Giữ giá {tien(kq.giaCoDinh)}</span>
              <strong className="org-pe-num">{tien(kq.coDinh.doanhThu)}</strong>
              <span className="org-wi-sub">
                {kq.coDinh.hetVeLuc !== null
                  ? `Hết vé: ${nhanGio(kq.coDinh.hetVeLuc).toLowerCase()}`
                  : `Còn ${Math.round(kq.coDinh.conLai)} vé khi tới giờ diễn`}
              </span>
            </div>
            <div className="org-pe-cell org-pe-cell-main">
              <span className="org-pe-cell-label">Hệ thống đổi giá ({kq.dong.soLanDoi} lần)</span>
              <strong className="org-pe-num">{tien(kq.dong.doanhThu)}</strong>
              <span className="org-wi-sub">
                {kq.dong.hetVeLuc !== null
                  ? `Hết vé: ${nhanGio(kq.dong.hetVeLuc).toLowerCase()}`
                  : `Còn ${Math.round(kq.dong.conLai)} vé khi tới giờ diễn`}
              </span>
            </div>
            <div className="org-pe-cell">
              <span className="org-pe-cell-label">Chênh lệch</span>
              <strong
                className={`org-pe-num org-wi-diff ${kq.huong === 'TANG' ? 'is-up' : kq.huong === 'GIAM' ? 'is-down' : ''}`}
              >
                {kq.huong === 'TANG' && <IconArrowUp size={13} />}
                {kq.huong === 'GIAM' && <IconArrowDown size={13} />}
                {kq.chenhLech > 0.5 ? '+' : kq.chenhLech < -0.5 ? '−' : ''}
                {tien(Math.abs(kq.chenhLech))}
              </strong>
              <span className="org-wi-sub">
                {kq.tyLe === null ? '—' : `${dinhDangPhanTram(kq.tyLe, {dau: true})} so với giữ giá`}
              </span>
            </div>
          </div>

          <p className="org-wi-verdict">
            {kq.huong === 'TANG' &&
              `Với giả định này, để hệ thống đổi giá cho doanh thu cao hơn ${tien(kq.chenhLech)}. Giá cuối cùng là ${tien(kq.dong.giaCuoi)}.`}
            {kq.huong === 'GIAM' &&
              `Với giả định này, giữ giá lại cho doanh thu cao hơn ${tien(-kq.chenhLech)}: khán giả đủ nhạy giá để việc đổi giá làm mất nhiều vé hơn phần giá thu thêm. Đây là lúc Ban tổ chức nên thu hẹp biên độ hoặc đặt trần thấp hơn.`}
            {kq.huong === 'NGANG' && 'Với giả định này, hai cách cho doanh thu gần như nhau.'}
          </p>

          <div className="org-wi-charts">
            <WhatIfChart
              tieuDe="Giá theo thời gian"
              moTa={`Giữ giá ở ${tien(kq.giaCoDinh)}; giá do hệ thống đổi kết thúc ở ${tien(kq.dong.giaCuoi)} sau ${kq.dong.soLanDoi} lần đổi.`}
              bac
              dinhDang={tienGon}
              nhanX={nhanGio}
              series={[
                {nhan: 'Hệ thống đổi giá', kieu: 'dong', diem: kq.dong.diemGia.map((d) => ({x: d.h, y: d.gia}))},
                {nhan: 'Giữ giá', kieu: 'codinh', diem: kq.coDinh.diemGia.map((d) => ({x: d.h, y: d.gia}))},
              ]}
            />
            <WhatIfChart
              tieuDe="Doanh thu cộng dồn của số vé còn trống"
              moTa={`Cuối kỳ: giữ giá ${tien(kq.coDinh.doanhThu)}, hệ thống đổi giá ${tien(kq.dong.doanhThu)}.`}
              dinhDang={tienGon}
              nhanX={nhanGio}
              series={[
                {nhan: 'Hệ thống đổi giá', kieu: 'dong', diem: kq.dong.diemDoanhThu.map((d) => ({x: d.h, y: d.v}))},
                {nhan: 'Giữ giá', kieu: 'codinh', diem: kq.coDinh.diemDoanhThu.map((d) => ({x: d.h, y: d.v}))},
              ]}
            />
          </div>

          <p className="org-wi-note">
            Giả định chu kỳ đầu bán đúng kỳ vọng. Cách tính: chia {Math.round(kq.conTrongBanDau)} vé còn trống cho {kq.soChuKy} chu kỳ {kq.chuKyGio} giờ; mỗi chu
            kỳ cầu = tốc độ cần để bán hết × hệ số kịch bản × (giá giữ ÷ giá đang bán)^{dnChon?.epsilon}. Giá động đi qua
            đúng công thức, biên độ mỗi chu kỳ, bước giá và sàn–trần của cấu hình hiện tại. Không có yếu tố ngẫu nhiên: cùng
            đầu vào luôn ra cùng kết quả.
          </p>
        </>
      )}
    </section>
  );
}
