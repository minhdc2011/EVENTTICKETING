import {useEffect, useId, useMemo, useRef, useState} from 'react';
import type {SoLieuDinhGiaRow} from '../../services/pricingService';
import {KICH_BAN_TIME_LAPSE, SO_NGAY_TOI_DA, chayTimeLapse} from '../../domain/timeLapse.js';
import type {KetQuaTimeLapse, NgayTimeLapse} from '../../domain/timeLapse';
import {MAU_THIET_LAP, bienDoSangPhanTram} from '../../domain/pricingPresets.js';
import {
  THU_RONG,
  TRUONG_THU,
  chiSoOnDinh,
  chonMauThu,
  dangThu,
  kiemTraTruongThu,
  taoQuyTacThu,
} from '../../domain/thuThongSo.js';
import type {ChiSoOnDinh, QuyTacThu, ThuThongSo, TruongThu} from '../../domain/thuThongSo';
import {IconArrowDown, IconArrowUp, IconInfoCircle, IconPlay} from './OrganizerIcons';
import './organizer-time-lapse.css';

const vnd = new Intl.NumberFormat('vi-VN');
const tr = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 2});
const pt1 = new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 1});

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

function quyTacCua(r: SoLieuDinhGiaRow): QuyTacThu {
  return {
    giaGoc: r.gia_goc,
    giaSan: r.gia_san,
    giaTran: r.gia_tran,
    buocNhay: r.buoc_nhay,
    bienDo: r.bien_do,
    nguongThap: r.nguong_thap,
    nguongCao: r.nguong_cao,
    trongSoLapDay: r.trong_so_lap_day,
    trongSoTocDo: r.trong_so_toc_do,
    trongSoThoiGian: r.trong_so_thoi_gian,
  };
}

function chuoiSo(v: unknown): string {
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}

function BieuDoGia({
  ngay,
  ngayThu,
  giaGoc,
  ten,
}: {
  ngay: NgayTimeLapse[];
  ngayThu?: NgayTimeLapse[] | null;
  giaGoc: number;
  ten: string;
}) {
  const titleId = useId();
  const W = 460;
  const H = 150;
  const P = {t: 12, r: 12, b: 24, l: 52};
  const gia = [giaGoc, ...ngay.map((d) => d.giaSauDeXuat), ...(ngayThu ?? []).map((d) => d.giaSauDeXuat)];
  const lo = Math.min(...gia) * 0.97;
  const hi = Math.max(...gia) * 1.03;
  const n = Math.max(1, ngay.length, ngayThu?.length ?? 0);
  const x = (i: number) => P.l + (i / n) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
  const duong = (ds: NgayTimeLapse[]) =>
    [giaGoc, ...ds.map((d) => d.giaSauDeXuat)].map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg className="org-tl-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={titleId}>
      <title id={titleId}>
        {ngayThu
          ? `Giá ${ten} theo ngày: cấu hình đang lưu, thông số đang thử và giữ giá gốc`
          : `Giá ${ten} theo ngày: nếu duyệt đề xuất và nếu giữ giá gốc`}
      </title>
      {[lo, (lo + hi) / 2, hi].map((v, i) => (
        <g key={i}>
          <line className="org-tl-grid" x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} />
          <text className="org-tl-axis" x={P.l - 6} y={y(v)} textAnchor="end" dominantBaseline="middle">
            {tienGon(v)}
          </text>
        </g>
      ))}
      <line className="org-tl-base" x1={x(0)} x2={x(n)} y1={y(giaGoc)} y2={y(giaGoc)} />
      <path className="org-tl-line" d={duong(ngay)} fill="none" />
      {ngayThu && <path className="org-tl-line-thu" d={duong(ngayThu)} fill="none" />}
      <text className="org-tl-axis" x={P.l} y={H - 6}>
        Bắt đầu
      </text>
      <text className="org-tl-axis" x={W - P.r} y={H - 6} textAnchor="end">
        Ngày {ngay.length}
      </text>
    </svg>
  );
}

function BangChiSo({luu, thu}: {luu: ChiSoOnDinh | null; thu: ChiSoOnDinh | null}) {
  if (!luu || !thu) return null;
  const dong: Array<[string, string, string]> = [
    ['Số lần đổi giá', String(luu.soLanDoiGia), String(thu.soLanDoiGia)],
    ['Bước đổi lớn nhất', `${pt1.format(luu.buocLonNhatPhanTram)}%`, `${pt1.format(thu.buocLonNhatPhanTram)}%`],
    ['Dao động giá (cao nhất trừ thấp nhất, so với giá gốc)', `${pt1.format(luu.daoDongPhanTram)}%`, `${pt1.format(thu.daoDongPhanTram)}%`],
    ['Giá cuối', tien(luu.giaCuoi), tien(thu.giaCuoi)],
    ['Số ngày chạm giá sàn', String(luu.ngayChamSan), String(thu.ngayChamSan)],
    ['Số ngày chạm giá trần', String(luu.ngayChamTran), String(thu.ngayChamTran)],
  ];
  return (
    <div className="org-ph-table-wrap">
      <table className="org-ph-table org-tl-metrics">
        <thead>
          <tr>
            <th scope="col">Chỉ số</th>
            <th scope="col">Đang lưu</th>
            <th scope="col">Đang thử</th>
          </tr>
        </thead>
        <tbody>
          {dong.map(([ten, a, b]) => (
            <tr key={ten}>
              <th scope="row">{ten}</th>
              <td className="org-ph-num">{a}</td>
              <td className="org-ph-num">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export type OrganizerTimeLapseProps = {
  rows: SoLieuDinhGiaRow[];
  /** Điền thông số đang thử vào form Cấu hình (chưa lưu). Không có thì ẩn nút. */
  onDungThongSo?: (thu: ThuThongSo) => void;
};

/**
 * Chạy nhanh toàn bộ thời gian mở bán theo kịch bản trên các khu đã bật định giá động. Dùng đúng engine và quy tắc thật của khu;
 * số vé bán là kịch bản (không phụ thuộc giá). Có thể thử thông số khác (mẫu hoặc tự sửa) và so với cấu hình đang lưu.
 * Không ghi dữ liệu.
 */
export function OrganizerTimeLapse({rows, onDungThongSo}: OrganizerTimeLapseProps) {
  const khuCoQuyTac = useMemo(() => rows.filter((r) => r.co_quy_tac), [rows]);
  const [kichBan, setKichBan] = useState('cham');
  const [tuDuyet, setTuDuyet] = useState(false);
  const [nguong, setNguong] = useState('10');
  const [hienDen, setHienDen] = useState<number | null>(null);
  const [thu, setThu] = useState<ThuThongSo>(THU_RONG as ThuThongSo);
  const [moThu, setMoThu] = useState(false);
  const timerRef = useRef<number | null>(null);
  const idKb = useId();
  const idNguong = useId();
  const idThu = useId();

  const nguongSo = Number(nguong.trim().replace(',', '.'));
  const cheDo = useMemo(
    () => (tuDuyet && Number.isFinite(nguongSo) && nguongSo >= 0 ? {kieu: 'TU_DUYET' as const, nguongPhanTram: nguongSo} : {kieu: 'DUYET_TAT_CA' as const}),
    [tuDuyet, nguongSo],
  );

  const loiTruong = useMemo(() => kiemTraTruongThu(thu.truong), [thu]);
  const thuBat = dangThu(thu) && Object.keys(loiTruong).length === 0;

  const ketQua = useMemo(() => {
    return khuCoQuyTac.map((r) => {
      const quyTac = quyTacCua(r);
      const chung = {nTotal: r.n_total, gioMoBan: r.tong_gio_mo_ban, kichBan, soNgay: SO_NGAY_TOI_DA, cheDo};
      const kq = chayTimeLapse({quyTac, ...chung}) as KetQuaTimeLapse;
      let thuKq: KetQuaTimeLapse | null = null;
      let thuQuyTac: QuyTacThu | null = null;
      let thuLoi: string | null = null;
      if (thuBat) {
        const t = taoQuyTacThu(quyTac, thu);
        if (t.loi) thuLoi = t.loi;
        else {
          thuQuyTac = t.quyTac;
          thuKq = chayTimeLapse({quyTac: t.quyTac, ...chung}) as KetQuaTimeLapse;
        }
      }
      return {row: r, quyTac, kq, thuKq, thuQuyTac, thuLoi};
    });
  }, [khuCoQuyTac, kichBan, cheDo, thu, thuBat]);

  // Mô phỏng luôn chạy hết thời gian mở bán (tối đa SO_NGAY_TOI_DA ngày); bảng từng ngày của mỗi khu cho xem chi tiết.
  const soNgayToiDa = useMemo(() => Math.max(1, ...ketQua.map((k) => (k.kq.ok ? k.kq.soNgay : 1))), [ketQua]);
  const biCatBot = ketQua.some((k) => k.kq.ok && k.kq.soNgayBan > k.kq.soNgay);

  // Giá trị hiển thị ở ô thử khi BTC chưa sửa: lấy theo khu đầu tiên (các khu khác giữ theo quy tắc riêng của chúng).
  const macDinh = useMemo<Record<TruongThu, string>>(() => {
    const d = khuCoQuyTac[0];
    return {
      bienDoPhanTram: d ? bienDoSangPhanTram(d.bien_do) : '',
      nguongThap: d ? chuoiSo(d.nguong_thap) : '',
      nguongCao: d ? chuoiSo(d.nguong_cao) : '',
      trongSoLapDay: d ? chuoiSo(d.trong_so_lap_day) : '',
      trongSoTocDo: d ? chuoiSo(d.trong_so_toc_do) : '',
      trongSoThoiGian: d ? chuoiSo(d.trong_so_thoi_gian) : '',
    };
  }, [khuCoQuyTac]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    },
    [],
  );
  // Đổi kịch bản/chế độ/thông số thử thì hiện lại toàn bộ kết quả.
  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setHienDen(null);
  }, [kichBan, cheDo, thu]);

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
        if (moi >= soNgayToiDa) {
          if (timerRef.current !== null) window.clearInterval(timerRef.current);
          timerRef.current = null;
          return null;
        }
        return moi;
      });
    }, 450);
  }

  function datTruong(ma: TruongThu, giaTri: string) {
    setThu((t) => ({mau: t.mau, truong: {...t.truong, [ma]: giaTri}}));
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
        Xem hệ thống phản ứng thế nào khi vé bán nhanh hay chậm trong cả thời gian mở bán, mà không phải chờ. Mỗi ngày hệ thống
        tính giá một lần bằng đúng công thức và quy tắc của từng khu. Hai đường giá: <strong>nếu bạn duyệt</strong> đề xuất, và{' '}
        <strong>nếu không duyệt</strong> (giữ giá gốc). Muốn xem từng ngày, mở "Xem từng ngày" ở mỗi khu.
      </p>

      <div className="org-tl-controls">
        <div className="org-tl-field">
          <label htmlFor={idKb}>Kịch bản bán vé</label>
          <select id={idKb} name="timeLapseKichBan" className="org-select" value={kichBan} onChange={(e) => setKichBan(e.target.value)}>
            {KICH_BAN_TIME_LAPSE.map((k) => (
              <option key={k.ma} value={k.ma}>
                {k.nhan}
              </option>
            ))}
          </select>
          <span className="org-tl-hint">{kb?.moTa}</span>
        </div>
        <div className="org-tl-field">
          <span className="org-tl-label">Cách bạn duyệt</span>
          <label className="org-tl-check" htmlFor={`${idNguong}-chk`}>
            <input id={`${idNguong}-chk`} name="timeLapseTuDuyet" type="checkbox" checked={tuDuyet} onChange={(e) => setTuDuyet(e.target.checked)} />
            <span>Chỉ tự duyệt khi mức đổi nhỏ</span>
          </label>
          {tuDuyet && (
            <div className="org-tl-inline">
              <label htmlFor={idNguong}>Ngưỡng (%)</label>
              <input
                id={idNguong}
                name="timeLapseNguong"
                autoComplete="off"
                className="org-input org-tl-input"
                inputMode="decimal"
                value={nguong}
                onChange={(e) => setNguong(e.target.value)}
              />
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

      <details className="org-tl-thu" open={moThu} onToggle={(e) => setMoThu((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Thử thông số khác (không lưu){thuBat ? ' · đang thử' : ''}</summary>
        <p className="org-tl-hint">
          Chọn một mẫu hoặc sửa số để xem giá thay đổi ra sao so với cấu hình đang lưu. Ô bạn không sửa giữ theo cấu hình của
          từng khu. Không có gì được lưu vào quy tắc thật.
        </p>
        <div className="org-tl-presets" role="group" aria-label="Mẫu để thử">
          {MAU_THIET_LAP.map((m) => (
            <button
              key={m.ma}
              type="button"
              className={`org-btn org-btn-secondary org-tl-preset${thu.mau === m.ma ? ' is-active' : ''}`}
              aria-pressed={thu.mau === m.ma}
              onClick={() => setThu(chonMauThu(m.ma) as ThuThongSo)}
            >
              <strong>{m.nhan}</strong>
              <span className="org-tl-hint">{m.moTa}</span>
            </button>
          ))}
        </div>
        <div className="org-tl-thu-grid">
          {TRUONG_THU.map((f) => {
            const id = `${idThu}-${f.ma}`;
            const loi = loiTruong[f.ma];
            return (
              <div key={f.ma} className="org-tl-field">
                <label htmlFor={id}>{f.nhan}</label>
                <input
                  id={id}
                  name={`thu-${f.ma}`}
                  className="org-input"
                  inputMode="decimal"
                  autoComplete="off"
                  value={f.ma in thu.truong ? (thu.truong[f.ma] ?? '') : macDinh[f.ma]}
                  onChange={(e) => datTruong(f.ma, e.target.value)}
                  aria-invalid={loi ? true : undefined}
                  aria-describedby={loi ? `${id}-loi` : undefined}
                />
                {loi && (
                  <span id={`${id}-loi`} className="org-field-error" role="alert">
                    {loi}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="org-tl-thu-actions">
          <button type="button" className="org-btn org-btn-secondary" onClick={() => setThu(THU_RONG as ThuThongSo)} disabled={!dangThu(thu)}>
            Về cấu hình đang lưu
          </button>
          {onDungThongSo && (
            <button type="button" className="org-btn org-btn-primary" onClick={() => onDungThongSo(thu)} disabled={!thuBat}>
              Dùng thông số này ở Cấu hình
            </button>
          )}
        </div>
        {onDungThongSo && <span className="org-tl-hint">Nút trên chỉ điền vào biểu mẫu Cấu hình của khu đang chọn; bạn vẫn phải bấm Lưu cấu hình.</span>}
      </details>

      <p className="org-tl-note">
        <IconInfoCircle size={14} /> Số vé bán mỗi ngày theo kịch bản, không đổi theo giá. Vì vậy doanh thu chỉ phản ánh chênh
        lệch giá, và khi so hai bộ thông số chỉ nên nhìn độ ổn định của giá (số lần đổi, dao động, ngày chạm sàn/trần), không so
        doanh thu. Giảm giá để kích cầu ngoài đời có thể bán thêm vé, mô phỏng này không tính phần đó. Đây là minh họa, không phải
        dự báo.
        {biCatBot ? ` Khoảng mở bán dài hơn ${SO_NGAY_TOI_DA} ngày nên chỉ hiển thị ${SO_NGAY_TOI_DA} ngày đầu.` : ''}
      </p>

      {thuBat && (
        <p className="org-tl-legend" aria-label="Chú thích đường giá">
          <span className="org-tl-legend-item">
            <span className="org-tl-swatch org-tl-swatch-luu" aria-hidden="true" /> Cấu hình đang lưu
          </span>
          <span className="org-tl-legend-item">
            <span className="org-tl-swatch org-tl-swatch-thu" aria-hidden="true" /> Thông số đang thử
          </span>
          <span className="org-tl-legend-item">
            <span className="org-tl-swatch org-tl-swatch-goc" aria-hidden="true" /> Giữ giá gốc
          </span>
        </p>
      )}

      <div className="org-tl-zones">
        {ketQua.map(({row, quyTac, kq, thuKq, thuQuyTac, thuLoi}) => {
          if (!kq.ok) {
            return (
              <article key={`${row.suat_dien_id}-${row.khu_vuc_id}`} className="org-tl-zone">
                <h4 className="org-tl-zone-title">{tenKhu(row)}</h4>
                <p className="org-tl-hint">Không chạy được: quy tắc giá của khu chưa đủ hoặc không hợp lệ.</p>
              </article>
            );
          }
          const hien = hienDen === null ? kq.ngay : kq.ngay.slice(0, Math.max(0, Math.min(hienDen, kq.ngay.length)));
          const thuOk = thuKq && thuKq.ok ? thuKq : null;
          const hienThu = thuOk ? (hienDen === null ? thuOk.ngay : thuOk.ngay.slice(0, Math.max(0, Math.min(hienDen, thuOk.ngay.length)))) : null;
          const t = kq.tongKet;
          const cuoiHien = hien[hien.length - 1];
          const cuoiThu = hienThu ? hienThu[hienThu.length - 1] : undefined;
          return (
            <article key={`${row.suat_dien_id}-${row.khu_vuc_id}`} className="org-tl-zone">
              <h4 className="org-tl-zone-title">{tenKhu(row)}</h4>
              <div className="org-tl-sum">
                <span>
                  Đã bán <strong className="org-tl-num">{cuoiHien ? cuoiHien.daBan : 0}</strong> / {t.nTotal} vé (
                  {Math.round((cuoiHien ? cuoiHien.tyLeLapDay : 0) * 100)}%)
                </span>
                <span>
                  {thuOk ? 'Đang lưu' : 'Nếu duyệt'}: giá <strong className="org-tl-num">{tien(cuoiHien ? cuoiHien.giaSauDeXuat : (row.gia_goc ?? 0))}</strong>
                </span>
                {thuOk && (
                  <span>
                    Đang thử: giá <strong className="org-tl-num">{tien(cuoiThu ? cuoiThu.giaSauDeXuat : (row.gia_goc ?? 0))}</strong>
                  </span>
                )}
                <span>
                  {thuOk ? 'Giữ giá gốc' : 'Nếu không duyệt'}: giá <strong className="org-tl-num">{tien(row.gia_goc ?? 0)}</strong>
                </span>
              </div>
              {thuLoi && (
                <p className="org-tl-hint org-tl-warn" role="status">
                  Không thử được cho khu này: {thuLoi}
                </p>
              )}
              <BieuDoGia ngay={hien} ngayThu={hienThu} giaGoc={row.gia_goc ?? 0} ten={tenKhu(row)} />
              {hienDen === null && thuOk && thuQuyTac && (
                <BangChiSo luu={chiSoOnDinh(kq, quyTac)} thu={chiSoOnDinh(thuOk, thuQuyTac)} />
              )}
              {hienDen === null && !thuOk && (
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
                        <th scope="col">{thuOk ? 'Giá đang lưu' : 'Giá nếu duyệt'}</th>
                        {thuOk && <th scope="col">Giá đang thử</th>}
                        <th scope="col">Giá nếu không duyệt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hien.map((d, i) => (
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
                          {thuOk && <td className="org-ph-num">{hienThu && hienThu[i] ? tien(hienThu[i].giaSauDeXuat) : '—'}</td>}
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
