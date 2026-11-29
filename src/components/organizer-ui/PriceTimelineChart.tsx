import {useId} from 'react';
import type {DiemGia, MocDoiGia} from '../../domain/priceInsight';

export type PriceTimelineChartProps = {
  diem: DiemGia[];
  moc: MocDoiGia[];
  giaSan: number | null;
  giaTran: number | null;
  giaHienHanh: number | null;
  /** Tên khu dùng cho nhãn đọc màn hình. */
  tenKhu: string;
};

const W = 720;
const H = 260;
const PAD = {top: 20, right: 104, bottom: 34, left: 78};

const vnd = new Intl.NumberFormat('vi-VN');
const hai = (n: number) => String(n).padStart(2, '0');
const ngayGio = {format: (t: number) => {
  const d = new Date(t);
  return `${hai(d.getHours())}:${hai(d.getMinutes())} ${hai(d.getDate())}/${hai(d.getMonth() + 1)}`;
}};
/** Nhãn trục: khoảng ngắn thì hiện giây để ba mốc không trùng nhau. */
function nhanTruc(t: number, nhoGon: boolean): string {
  if (!nhoGon) return ngayGio.format(t);
  const d = new Date(t);
  return `${hai(d.getHours())}:${hai(d.getMinutes())}:${hai(d.getSeconds())}`;
}

function nhanGia(v: number): string {
  if (v >= 1_000_000) return `${new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 2}).format(v / 1_000_000)} tr`;
  if (v >= 1000) return `${Math.round(v / 1000)}k`;
  return String(v);
}

/** Biểu đồ bậc thang giá theo thời gian, có dải sàn đến trần. SVG thuần, kèm bảng thay thế cho trình đọc màn hình. */
export function PriceTimelineChart({diem, moc, giaSan, giaTran, giaHienHanh, tenKhu}: PriceTimelineChartProps) {
  const titleId = useId();
  const descId = useId();

  const gia = [...diem.map((d) => d.gia), giaSan, giaTran, giaHienHanh].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v),
  );
  if (gia.length === 0) {
    return <p className="org-pc-empty">Chưa có dữ liệu giá để vẽ biểu đồ.</p>;
  }
  const lo = Math.min(...gia);
  const hi = Math.max(...gia);
  const bien = Math.max((hi - lo) * 0.12, hi * 0.02, 1);
  const yMin = Math.max(0, lo - bien);
  const yMax = hi + bien;

  const coBienDong = moc.length > 0;
  const tDau = diem.length > 0 ? diem[0].t : 0;
  const tMaxRaw = diem.length > 0 ? diem[diem.length - 1].t : 1;
  // Chừa đoạn đầu để bậc tăng/giảm đầu tiên không dính mép trái.
  const dem = coBienDong ? Math.max((tMaxRaw - tDau) * 0.2, 60_000) : 0;
  const tMin = tDau - dem;
  const tMax = tMaxRaw > tMin ? tMaxRaw : tMin + 1;
  const nhoGon = tMax - tMin < 10 * 60_000;

  const x = (t: number) => PAD.left + ((t - tMin) / (tMax - tMin)) * (W - PAD.left - PAD.right);
  const y = (g: number) => PAD.top + (1 - (g - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);

  const duongBac = coBienDong
    ? `M${x(tMin).toFixed(1)},${y(diem[0].gia).toFixed(1)} ` +
      diem.map((d) => `L${x(d.t).toFixed(1)},${y(d.gia).toFixed(1)}`).join(' ')
    : `M${PAD.left},${y(giaHienHanh ?? diem[0].gia).toFixed(1)} L${W - PAD.right},${y(giaHienHanh ?? diem[0].gia).toFixed(1)}`;

  const yTrenDai = giaTran !== null ? y(giaTran) : PAD.top;
  const yDuoiDai = giaSan !== null ? y(giaSan) : H - PAD.bottom;
  const cuoi = diem.length > 0 ? diem[diem.length - 1] : null;
  const giaCuoi = giaHienHanh ?? cuoi?.gia ?? null;

  const ticks = [yMin + (yMax - yMin) * 0.0, yMin + (yMax - yMin) * 0.5, yMin + (yMax - yMin) * 1.0].map((v) =>
    Math.round(v / 50_000) * 50_000,
  );
  const mocThoiGian = coBienDong ? [tMin, tMin + (tMax - tMin) / 2, tMax] : [];

  const moTa = coBienDong
    ? `Giá ${tenKhu} đổi ${moc.length} lần, hiện ${giaCuoi !== null ? vnd.format(giaCuoi) : 'chưa rõ'} đồng.`
    : `Giá ${tenKhu} chưa đổi lần nào, hiện ${giaCuoi !== null ? vnd.format(giaCuoi) : 'chưa rõ'} đồng.`;

  return (
    <figure className="org-pc">
      <svg
        className="org-pc-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={`${titleId} ${descId}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <title id={titleId}>{`Biến động giá theo thời gian của ${tenKhu}`}</title>
        <desc id={descId}>{moTa}</desc>

        {giaSan !== null && giaTran !== null && (
          <rect
            className="org-pc-band"
            x={PAD.left}
            y={yTrenDai}
            width={W - PAD.left - PAD.right}
            height={Math.max(0, yDuoiDai - yTrenDai)}
          />
        )}

        {ticks.map((v) => (
          <g key={v}>
            <line className="org-pc-grid" x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} />
            <text className="org-pc-axis" x={PAD.left - 10} y={y(v)} textAnchor="end" dominantBaseline="middle">
              {nhanGia(v)}
            </text>
          </g>
        ))}

        {giaTran !== null && (
          <g>
            <line className="org-pc-limit" x1={PAD.left} x2={W - PAD.right} y1={y(giaTran)} y2={y(giaTran)} />
            <text className="org-pc-limit-label" x={W - PAD.right + 8} y={y(giaTran)} dominantBaseline="middle">
              Trần {nhanGia(giaTran)}
            </text>
          </g>
        )}
        {giaSan !== null && (
          <g>
            <line className="org-pc-limit" x1={PAD.left} x2={W - PAD.right} y1={y(giaSan)} y2={y(giaSan)} />
            <text className="org-pc-limit-label" x={W - PAD.right + 8} y={y(giaSan)} dominantBaseline="middle">
              Sàn {nhanGia(giaSan)}
            </text>
          </g>
        )}

        <path className="org-pc-line" d={duongBac} fill="none" />

        {moc.map((m, i) => (
          <circle
            key={`${m.t}-${i}`}
            className={`org-pc-dot ${m.giaMoi >= m.giaCu ? 'org-pc-dot-up' : 'org-pc-dot-down'}`}
            cx={x(m.t)}
            cy={y(m.giaMoi)}
            r={5}
          >
<title>{`${ngayGio.format(m.t)}: ${vnd.format(m.giaCu)} → ${vnd.format(m.giaMoi)}`}</title>
          </circle>
        ))}

        {giaCuoi !== null && (
          <g>
            <circle className="org-pc-now" cx={coBienDong && cuoi ? x(cuoi.t) : W - PAD.right} cy={y(giaCuoi)} r={4} />
            <text
              className="org-pc-now-label"
              x={(coBienDong && cuoi ? x(cuoi.t) : W - PAD.right) + 8}
              y={y(giaCuoi) + (giaTran !== null && Math.abs(y(giaCuoi) - y(giaTran)) < 14 ? 14 : giaSan !== null && Math.abs(y(giaCuoi) - y(giaSan)) < 14 ? -14 : 0)}
              dominantBaseline="middle"
            >
              {nhanGia(giaCuoi)}
            </text>
          </g>
        )}

        {mocThoiGian.map((t, i) => (
          <text
            key={t}
            className="org-pc-axis"
            x={x(t)}
            y={H - 10}
            textAnchor={i === 0 ? 'start' : i === mocThoiGian.length - 1 ? 'end' : 'middle'}
          >
            {nhanTruc(t, nhoGon)}
          </text>
        ))}
      </svg>

      {!coBienDong && (
        <figcaption className="org-pc-caption">
          Chưa có lần đổi giá nào. Giá đang giữ ở mức {giaCuoi !== null ? `${vnd.format(giaCuoi)} đ` : 'chưa rõ'}; biểu đồ
          sẽ có bậc mới khi một đề xuất được duyệt.
        </figcaption>
      )}

      {coBienDong && (
        <details className="org-pc-table">
          <summary>Xem dạng bảng ({moc.length} lần đổi)</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">Thời điểm</th>
                <th scope="col">Giá cũ</th>
                <th scope="col">Giá mới</th>
              </tr>
            </thead>
            <tbody>
              {moc.map((m, i) => (
                <tr key={`${m.t}-${i}`}>
                  <td>{ngayGio.format(m.t)}</td>
                  <td className="org-pc-num">{vnd.format(m.giaCu)} đ</td>
                  <td className="org-pc-num">{vnd.format(m.giaMoi)} đ</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  );
}
