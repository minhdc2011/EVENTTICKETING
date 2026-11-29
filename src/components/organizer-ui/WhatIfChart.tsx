import {useId} from 'react';

export type WhatIfSeries = {
  nhan: string;
  /** 'dong' = nét liền màu chủ đạo, 'codinh' = nét đứt màu trung tính. */
  kieu: 'dong' | 'codinh';
  diem: Array<{x: number; y: number}>;
};

export type WhatIfChartProps = {
  tieuDe: string;
  moTa: string;
  series: WhatIfSeries[];
  /** Định dạng giá trị trục dọc và bảng. */
  dinhDang: (v: number) => string;
  /** Nhãn trục ngang: x là số giờ kể từ bây giờ. */
  nhanX: (x: number) => string;
  /** Bước ngang: vẽ dạng bậc thang (giá) hay đường nối (doanh thu tích lũy). */
  bac?: boolean;
};

const W = 480;
const H = 210;
const PAD = {top: 16, right: 20, bottom: 30, left: 64};

/** Biểu đồ đường nhỏ cho what-if. SVG thuần, có bản bảng thay thế cho trình đọc màn hình. */
export function WhatIfChart({tieuDe, moTa, series, dinhDang, nhanX, bac = false}: WhatIfChartProps) {
  const titleId = useId();
  const descId = useId();
  const tatCa = series.flatMap((s) => s.diem);
  if (tatCa.length === 0) return null;
  const yMax = Math.max(...tatCa.map((d) => d.y), 1);
  const yMin = Math.min(0, ...tatCa.map((d) => d.y));
  const lo = bac ? Math.min(...tatCa.map((d) => d.y)) * 0.97 : yMin;
  const hi = bac ? yMax * 1.03 : yMax * 1.05;
  const xMax = Math.max(...tatCa.map((d) => d.x), 1);
  const x = (v: number) => PAD.left + (v / xMax) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);

  const duong = (s: WhatIfSeries) =>
    s.diem
      .map((d, i, arr) => {
        if (i === 0) return `M${x(d.x).toFixed(1)},${y(d.y).toFixed(1)}`;
        return bac
          ? `L${x(d.x).toFixed(1)},${y(arr[i - 1].y).toFixed(1)} L${x(d.x).toFixed(1)},${y(d.y).toFixed(1)}`
          : `L${x(d.x).toFixed(1)},${y(d.y).toFixed(1)}`;
      })
      .join(' ');

  const ticks = [0, 0.5, 1].map((t) => lo + (hi - lo) * t);
  const mocX = [0, xMax / 2, xMax];
  const dong = series.find((s) => s.kieu === 'dong');
  const codinh = series.find((s) => s.kieu === 'codinh');
  const mau = Math.max(1, Math.ceil(((dong ?? series[0]).diem.length - 1) / 6));
  const hang = (dong ?? series[0]).diem.filter((_, i, a) => i % mau === 0 || i === a.length - 1);

  return (
    <figure className="org-wic">
      <figcaption className="org-wic-title">{tieuDe}</figcaption>
      <div className="org-wic-scroll">
        <svg
          className="org-wic-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-labelledby={`${titleId} ${descId}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <title id={titleId}>{tieuDe}</title>
          <desc id={descId}>{moTa}</desc>
          {ticks.map((v, i) => (
            <g key={i}>
              <line className="org-wic-grid" x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} />
              <text className="org-wic-axis" x={PAD.left - 10} y={y(v)} textAnchor="end" dominantBaseline="middle">
                {dinhDang(v)}
              </text>
            </g>
          ))}
          {codinh && <path className="org-wic-line org-wic-line-fixed" d={duong(codinh)} fill="none" />}
          {dong && <path className="org-wic-line org-wic-line-dyn" d={duong(dong)} fill="none" />}
          {mocX.map((v, i) => (
            <text
              key={i}
              className="org-wic-axis"
              x={x(v)}
              y={H - 8}
              textAnchor={i === 0 ? 'start' : i === mocX.length - 1 ? 'end' : 'middle'}
            >
              {nhanX(v)}
            </text>
          ))}
        </svg>
      </div>
      <ul className="org-wic-legend">
        {series.map((s) => (
          <li key={s.nhan}>
            <span className={`org-wic-swatch ${s.kieu === 'dong' ? 'is-dyn' : 'is-fixed'}`} aria-hidden="true" />
            {s.nhan}
          </li>
        ))}
      </ul>
      <details className="org-wic-table">
        <summary>Xem dạng bảng</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Mốc</th>
              {series.map((s) => (
                <th key={s.nhan} scope="col">
                  {s.nhan}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hang.map((d) => (
              <tr key={d.x}>
                <td>{nhanX(d.x)}</td>
                {series.map((s) => {
                  const g = s.diem.find((p) => p.x === d.x);
                  return (
                    <td key={s.nhan} className="org-wic-num">
                      {g ? dinhDang(g.y) : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
