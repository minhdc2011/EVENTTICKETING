import {useEffect, useId, useMemo, useRef, useState} from 'react';
import type {SoLieuDinhGiaRow} from '../../services/pricingService';
import {KICH_BAN_TIME_LAPSE, SO_NGAY_MAC_DINH, chayTimeLapse} from '../../domain/timeLapse.js';
import type {KetQuaTimeLapse, NgayTimeLapse} from '../../domain/timeLapse';
import {IconArrowDown, IconArrowUp, IconInfoCircle, IconPlay} from './OrganizerIcons';
import './organizer-time-lapse.css';

const vnd = new Intl.NumberFormat('vi-VN');
const tr = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 2});

function tien(v: number): string {
  return `${vnd.format(Math.round(v))} đ`;
}
function tienGon(v: number): string {
  if (Math.abs(v) >= 1_000_000) return `${tr.format(v / 1_000_000)} tr`;
  return `${Math.round(v / 1000)}k`;
}

function tenKhu(r: SoLieuDinhGiaRow): string {
  return r.ten_khu_vuc ?? r.ma_khu_vuc ?? `Khu #${r.khu_vuc_id}`;
}

function BieuDoGia({ngay, giaGoc, ten}: {ngay: NgayTimeLapse[]; giaGoc: number; ten: string}) {
  const titleId = useId();
  const W = 460;
  const H = 150;
  const P = {t: 12, r: 12, b: 24, l: 52};
  const gia = [giaGoc, ...ngay.map((d) => d.giaSauDeXuat)];
  const lo = Math.min(...gia) * 0.97;
  const hi = Math.max(...gia) * 1.03;
  const n = Math.max(1, ngay.length);
  const x = (i: number) => P.l + (i / n) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
  const duyet = [giaGoc, ...ngay.map((d) => d.giaSauDeXuat)].map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg className="org-tl-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={titleId}>
      <title id={titleId}>{`Giá ${ten} theo ngày: nếu duyệt đề xuất và nếu giữ giá gốc`}</title>
      {[lo, (lo + hi) / 2, hi].map((v, i) => (
        <g key={i}>
          <line className="org-tl-grid" x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} />
          <text className="org-tl-axis" x={P.l - 6} y={y(v)} textAnchor="end" dominantBaseline="middle">
            {tienGon(v)}
          </text>
        </g>
      ))}
      <line className="org-tl-base" x1={x(0)} x2={x(n)} y1={y(giaGoc)} y2={y(giaGoc)} />
      <path className="org-tl-line" d={duyet} fill="none" />
      <text className="org-tl-axis" x={P.l} y={H - 6}>
        Bắt đầu
      </text>
      <text className="org-tl-axis" x={W - P.r} y={H - 6} textAnchor="end">
        Ngày {ngay.length}
      </text>
    </svg>
  );
}

export type OrganizerTimeLapseProps = {
  rows: SoLieuDinhGiaRow[];
};

/**
 * Chạy nhanh nhiều ngày bán vé theo kịch bản trên các khu đã bật định giá động. Dùng đúng engine và quy tắc thật của khu;
 * số vé bán là kịch bản (không phụ thuộc giá). Không ghi dữ liệu.
 */
export function OrganizerTimeLapse({rows}: OrganizerTimeLapseProps) {
  const khuCoQuyTac = useMemo(() => rows.filter((r) => r.co_quy_tac), [rows]);
  const [kichBan, setKichBan] = useState('cham');
  const [soNgay, setSoNgay] = useState(SO_NGAY_MAC_DINH);
  const [tuDuyet, setTuDuyet] = useState(false);
  const [nguong, setNguong] = useState('10');
  const [hienDen, setHienDen] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const idKb = useId();
  const idNgay = useId();
  const idNguong = useId();

  const nguongSo = Number(nguong.trim().replace(',', '.'));
  const cheDo = useMemo(
    () => (tuDuyet && Number.isFinite(nguongSo) && nguongSo >= 0 ? {kieu: 'TU_DUYET' as const, nguongPhanTram: nguongSo} : {kieu: 'DUYET_TAT_CA' as const}),
    [tuDuyet, nguongSo],
  );

  const ketQua = useMemo(() => {
    return khuCoQuyTac.map((r) => ({
      row: r,
      kq: chayTimeLapse({
        quyTac: {
          giaGoc: r.gia_goc, giaSan: r.gia_san, giaTran: r.gia_tran, buocNhay: r.buoc_nhay, bienDo: r.bien_do, nguongThap: r.nguong_thap,
          nguongCao: r.nguong_cao, trongSoLapDay: r.trong_so_lap_day, trongSoTocDo: r.trong_so_toc_do, trongSoThoiGian: r.trong_so_thoi_gian,
        },
        nTotal: r.n_total,
        gioMoBan: r.tong_gio_mo_ban,
        kichBan,
        soNgay,
        cheDo,
      }) as KetQuaTimeLapse,
    }));
  }, [khuCoQuyTac, kichBan, soNgay, cheDo]);

  const soNgayToiDa = useMemo(
    () => Math.max(1, ...ketQua.map((k) => (k.kq.ok ? k.kq.soNgayBan : 1))),
    [ketQua],
  );
  const soNgayChon = Math.min(soNgay, soNgayToiDa);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    },
    [],
  );
  // Đổi kịch bản/ngày/chế độ thì hiện lại toàn bộ kết quả.
  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setHienDen(null);
  }, [kichBan, soNgay, cheDo]);

  function phat() {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    const giamChuyenDong = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (giamChuyenDong) {
      setHienDen(null);
      return;
    }
    setHienDen(0);
    timerRef.current = window.setInterval(() => {
      setHienDen((h) => {
        const moi = (h ?? 0) + 1;
        if (moi >= soNgayChon) {
          if (timerRef.current !== null) window.clearInterval(timerRef.current);
          timerRef.current = null;
          return null;
        }
        return moi;
      });
    }, 450);
  }

  if (khuCoQuyTac.length === 0) {
    return (
      <section className="org-pricing-section org-tl" aria-labelledby="timelapse-title">
        <h3 id="timelapse-title" className="org-pricing-section-title">
          Chạy nhanh thời gian
        </h3>
        <div className="org-pricing-state" role="status">
          <IconInfoCircle size={18} />
          <span>Chưa có khu nào bật định giá động nên chưa có gì để mô phỏng. Cấu hình ở mục Cấu hình trước.</span>
        </div>
      </section>
    );
  }

  const kb = KICH_BAN_TIME_LAPSE.find((k) => k.ma === kichBan);

  return (
    <section className="org-pricing-section org-tl" aria-labelledby="timelapse-title">
      <h3 id="timelapse-title" className="org-pricing-section-title">
        Chạy nhanh thời gian
      </h3>
      <p className="org-tl-lead">
        Xem hệ thống phản ứng thế nào khi vé bán nhanh hay chậm trong nhiều ngày, mà không phải chờ. Mỗi ngày hệ thống tính giá
        một lần bằng đúng công thức và quy tắc của từng khu. Hai đường giá: <strong>nếu bạn duyệt</strong> đề xuất, và{' '}
        <strong>nếu không duyệt</strong> (giữ giá gốc).
      </p>

      <div className="org-tl-controls">
        <div className="org-tl-field">
          <label htmlFor={idKb}>Kịch bản bán vé</label>
          <select id={idKb} className="org-select" value={kichBan} onChange={(e) => setKichBan(e.target.value)}>
            {KICH_BAN_TIME_LAPSE.map((k) => (
              <option key={k.ma} value={k.ma}>
                {k.nhan}
              </option>
            ))}
          </select>
          <span className="org-tl-hint">{kb?.moTa}</span>
        </div>
        <div className="org-tl-field">
          <label htmlFor={idNgay}>Chạy từ ngày mở bán đến ngày</label>
          <select id={idNgay} className="org-select" value={soNgayChon} onChange={(e) => setSoNgay(Number(e.target.value))}>
            {[1, 3, 7, 14, 21, 30].filter((n) => n <= soNgayToiDa).map((n) => (
              <option key={n} value={n}>
                Ngày {n}
              </option>
            ))}
            {![1, 3, 7, 14, 21, 30].includes(soNgayToiDa) && soNgayToiDa <= 60 && <option value={soNgayToiDa}>Ngày {soNgayToiDa} (hết hạn bán)</option>}
          </select>
        </div>
        <div className="org-tl-field">
          <span className="org-tl-label">Cách bạn duyệt</span>
          <label className="org-tl-check" htmlFor={`${idNguong}-chk`}>
            <input id={`${idNguong}-chk`} type="checkbox" checked={tuDuyet} onChange={(e) => setTuDuyet(e.target.checked)} />
            <span>Chỉ tự duyệt khi mức đổi nhỏ</span>
          </label>
          {tuDuyet && (
            <div className="org-tl-inline">
              <label htmlFor={idNguong}>Ngưỡng (%)</label>
              <input id={idNguong} className="org-input org-tl-input" inputMode="decimal" value={nguong} onChange={(e) => setNguong(e.target.value)} />
            </div>
          )}
          <span className="org-tl-hint">
            {tuDuyet ? 'Đề xuất lớn hơn ngưỡng không được áp (chờ bạn duyệt tay).' : 'Giả định bạn duyệt mọi đề xuất.'}
          </span>
        </div>
        <button type="button" className="org-btn org-btn-secondary org-tl-play" onClick={phat}>
          <IconPlay size={14} />
          <span>Phát từng ngày</span>
        </button>
      </div>

      <p className="org-tl-note">
        <IconInfoCircle size={14} /> Số vé bán mỗi ngày theo kịch bản, không đổi theo giá. Vì vậy doanh thu chỉ phản ánh chênh
        lệch giá; giảm giá để kích cầu ngoài đời có thể bán thêm vé, mô phỏng này không tính phần đó. Đây là minh họa, không phải
        dự báo.
      </p>

      <div className="org-tl-zones">
        {ketQua.map(({row, kq}) => {
          if (!kq.ok) {
            return (
              <article key={`${row.suat_dien_id}-${row.khu_vuc_id}`} className="org-tl-zone">
                <h4 className="org-tl-zone-title">{tenKhu(row)}</h4>
                <p className="org-tl-hint">Không chạy được: quy tắc giá của khu chưa đủ hoặc không hợp lệ.</p>
              </article>
            );
          }
          const hien = hienDen === null ? kq.ngay : kq.ngay.slice(0, Math.max(0, Math.min(hienDen, kq.ngay.length)));
          const t = kq.tongKet;
          const cuoiHien = hien[hien.length - 1];
          return (
            <article key={`${row.suat_dien_id}-${row.khu_vuc_id}`} className="org-tl-zone">
              <h4 className="org-tl-zone-title">{tenKhu(row)}</h4>
              <div className="org-tl-sum">
                <span>
                  Đã bán <strong className="org-tl-num">{cuoiHien ? cuoiHien.daBan : 0}</strong> / {t.nTotal} vé (
                  {Math.round((cuoiHien ? cuoiHien.tyLeLapDay : 0) * 100)}%)
                </span>
                <span>
                  Nếu duyệt: giá <strong className="org-tl-num">{tien(cuoiHien ? cuoiHien.giaSauDeXuat : (row.gia_goc ?? 0))}</strong>
                </span>
                <span>
                  Nếu không duyệt: giá <strong className="org-tl-num">{tien(row.gia_goc ?? 0)}</strong>
                </span>
              </div>
              <BieuDoGia ngay={hien} giaGoc={row.gia_goc ?? 0} ten={tenKhu(row)} />
              {hienDen === null && (
                <p className="org-tl-result">
                  Sau {kq.soNgay} ngày: {t.soLanDoiGia} lần đổi giá
                  {t.soDeXuatChoDuyetTay > 0 ? `, ${t.soDeXuatChoDuyetTay} đề xuất vượt ngưỡng chờ bạn duyệt tay` : ''}. Khu còn{' '}
                  {t.nTotal - t.daBan} vé trống. Doanh thu theo kịch bản: duyệt {tien(t.doanhThuNeuDuyet)}, không duyệt{' '}
                  {tien(t.doanhThuNeuKhongDuyet)}
                  {Math.abs(t.chenhLech) >= 1 ? ` (${t.chenhLech > 0 ? '+' : '−'}${tien(Math.abs(t.chenhLech))})` : ''}.
                </p>
              )}
              <details className="org-tl-table">
                <summary>Xem từng ngày ({hien.length})</summary>
                <div className="org-ph-table-wrap">
                  <table className="org-ph-table">
                    <thead>
                      <tr>
                        <th scope="col">Ngày</th>
                        <th scope="col">Đã bán</th>
                        <th scope="col">Lấp đầy</th>
                        <th scope="col">Hệ thống đề xuất</th>
                        <th scope="col">Giá nếu duyệt</th>
                        <th scope="col">Giá nếu không duyệt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hien.map((d) => (
                        <tr key={d.ngay}>
                          <td>{d.ngay}</td>
                          <td className="org-ph-num">
                            {d.daBan} <span className="org-tl-hint">(+{d.banTrongNgay})</span>
                          </td>
                          <td className="org-ph-num">{Math.round(d.tyLeLapDay * 100)}%</td>
                          <td>
                            {d.deXuat ? (
                              <span className={`org-ph-delta ${d.deXuat.phanTram >= 0 ? 'org-ph-up' : 'org-ph-down'}`}>
                                {d.deXuat.phanTram >= 0 ? <IconArrowUp size={12} /> : <IconArrowDown size={12} />}
                                {String(Math.abs(d.deXuat.phanTram)).replace('.', ',')}% → {tien(d.deXuat.gia)}
                                {!d.deXuat.apDung && ' (chờ duyệt tay)'}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="org-ph-num">{tien(d.giaSauDeXuat)}</td>
                          <td className="org-ph-num">{tien(d.giaNeuKhongDuyet)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </article>
          );
        })}
      </div>
    </section>
  );
}
