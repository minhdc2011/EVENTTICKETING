import {useEffect, useId, useMemo, useRef, useState} from 'react';
import * as pricingService from '../../services/pricingService';
import type {NhatKyGiaResult, SoLieuDinhGiaRow} from '../../services/pricingService';
import {dinhDangPhanTram, xayChuoiGia} from '../../domain/priceInsight.js';
import {docLyDoTuDong} from '../../domain/approvalMode.js';
import type {NhatKyGiaDong} from '../../domain/priceInsight';
import {PriceTimelineChart} from './PriceTimelineChart';
import {IconAlertTriangle, IconArrowDown, IconArrowUp, IconInfoCircle, IconSpinner} from './OrganizerIcons';
import './organizer-price-insight.css';

export type PriceHistoryServices = {
  layNhatKyGia: (suKienId: number, khuVucIds: number[]) => Promise<NhatKyGiaResult>;
};

const defaultServices: PriceHistoryServices = {
  layNhatKyGia: (suKienId, khuVucIds) => pricingService.layNhatKyGia(suKienId, khuVucIds),
};

const vnd = new Intl.NumberFormat('vi-VN');
const ngayGio = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const NHAN_LOAI: Record<string, string> = {
  DUYET_DE_XUAT_AI: 'Duyệt đề xuất của hệ thống',
  DIEU_CHINH_THU_CONG: 'Duyệt với giá điều chỉnh',
};

function nhanLoai(loai: string, lyDo: string): string {
  if (docLyDoTuDong(lyDo)) return 'Tự duyệt trong giới hạn';
  return NHAN_LOAI[loai] ?? (loai || 'Không rõ');
}

function lyDoHienThi(lyDo: string): string {
  const td = docLyDoTuDong(lyDo);
  if (!td) return lyDo || '—';
  const f = (v: number | null) => (v === null ? '—' : `${String(v).replace('.', ',')}%`);
  return `Mức đổi ${f(td.tyLe)} nằm trong giới hạn tự duyệt ${f(td.nguong)}`;
}

function nhanKhu(row: SoLieuDinhGiaRow): string {
  return row.ten_khu_vuc ?? row.ma_khu_vuc ?? `Khu #${row.khu_vuc_id}`;
}

type TrangThai = 'loading' | 'ready' | 'error';

function daiDienDong(d: NhatKyGiaDong[]): string {
  return d.map((x) => `${x.nhatKyId ?? x.thoiGian}:${x.giaMoi}`).join('|');
}

/** Mỗi khu giữ từ dòng KHOI_TAO (đặt lại) gần nhất trở đi; khu chưa từng đặt lại giữ nguyên. */
function locTuLanDatLai(dong: NhatKyGiaDong[]): NhatKyGiaDong[] {
  const moc = new Map<number, number>();
  for (const d of dong) {
    if (d.loaiBienDong === 'KHOI_TAO' && d.thoiGian >= (moc.get(d.khuVucId) ?? -Infinity)) moc.set(d.khuVucId, d.thoiGian);
  }
  return dong.filter((d) => d.thoiGian >= (moc.get(d.khuVucId) ?? -Infinity));
}

export type OrganizerPriceHistoryProps = {
  suKienId: number;
  rows: SoLieuDinhGiaRow[];
  /** Dữ liệu mô phỏng thì gắn nhãn, tránh nhầm với giá bán thật. */
  moPhong: boolean;
  services?: PriceHistoryServices;
  /** Thời điểm hiện tại (kiểm thử); mặc định đồng hồ trình duyệt. */
  now?: number;
};

export function OrganizerPriceHistory({suKienId, rows, moPhong, services = defaultServices, now}: OrganizerPriceHistoryProps) {
  const [trangThai, setTrangThai] = useState<TrangThai>('loading');
  const [loi, setLoi] = useState<string | null>(null);
  const [dong, setDong] = useState<NhatKyGiaDong[]>([]);
  const [chon, setChon] = useState<number | null>(null);
  const [tatCaKhu, setTatCaKhu] = useState(false);
  const [lanTai, setLanTai] = useState(0);
  const toggleId = useId();

  // Khóa ổn định: đọc lại số liệu mỗi 5 giây tạo mảng rows mới, không được coi là "đổi khu" (tránh nháy "đang tải").
  const khuKey = rows.map((r) => r.khu_vuc_id).join(',');
  // Giá hiện hành đổi thì đọc lại nhật ký ngầm để biểu đồ có điểm mới.
  const giaKey = rows.map((r) => `${r.khu_vuc_id}:${r.gia_hien_hanh ?? ''}`).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const khuIds = useMemo(() => rows.map((r) => r.khu_vuc_id), [khuKey]);
  const daCoDuLieu = useRef(false);
  const khuChon = rows.find((r) => r.khu_vuc_id === chon) ?? rows[0] ?? null;

  useEffect(() => {
    let huy = false;
    // Lần đầu hoặc bấm "Tải lại" mới hiện trạng thái đang tải; cập nhật ngầm giữ nguyên biểu đồ đang xem.
    if (!daCoDuLieu.current) setTrangThai('loading');
    Promise.resolve()
      .then(() => services.layNhatKyGia(suKienId, khuIds))
      .then((kq) => {
        if (huy) return;
        daCoDuLieu.current = true;
        setDong((cu) => (daiDienDong(cu) === daiDienDong(kq.dong) ? cu : kq.dong));
        setLoi(null);
        setTrangThai('ready');
      })
      .catch((e: unknown) => {
        if (huy) return;
        setLoi(e instanceof Error ? e.message : 'Không tải được lịch sử giá.');
        setTrangThai('error');
      });
    return () => {
      huy = true;
    };
  }, [services, suKienId, khuIds, lanTai, giaKey]);

  const bayGio = now ?? Date.now();

  // Chỉ vẽ từ lần đặt lại gần nhất của từng khu (nhật ký cũ vẫn lưu trong CSDL để kiểm toán).
  const dongHienThi = useMemo(() => locTuLanDatLai(dong), [dong]);

  const chuoi = useMemo(() => {
    if (!khuChon) return null;
    const cuaKhu = dongHienThi.filter((d) => d.khuVucId === khuChon.khu_vuc_id);
    return xayChuoiGia(cuaKhu, {giaHienHanh: khuChon.gia_hien_hanh, now: bayGio});
  }, [dongHienThi, khuChon, bayGio]);

  const bang = useMemo(() => {
    const loc = tatCaKhu || !khuChon ? dongHienThi : dongHienThi.filter((d) => d.khuVucId === khuChon.khu_vuc_id);
    return loc.slice().sort((a, b) => b.thoiGian - a.thoiGian);
  }, [dongHienThi, khuChon, tatCaKhu]);

  const tenKhuTheoId = useMemo(() => new Map(rows.map((r) => [r.khu_vuc_id, nhanKhu(r)])), [rows]);

  if (rows.length === 0 || !khuChon) return null;

  return (
    <section className="org-pricing-section org-ph" aria-labelledby="price-history-title">
      <div className="org-ph-head">
        <h3 id="price-history-title" className="org-pricing-section-title">
          Biến động giá
        </h3>
        {moPhong && <span className="org-chip">[MÔ PHỎNG]</span>}
        <button
          type="button"
          className="org-btn org-btn-secondary org-ph-reload"
          onClick={() => setLanTai((n) => n + 1)}
          disabled={trangThai === 'loading'}
        >
          Tải lại
        </button>
      </div>

      <div className="org-ph-zones" role="tablist" aria-label="Chọn khu vực để xem biểu đồ giá">
        {rows.map((r) => {
          const dangChon = r.khu_vuc_id === khuChon.khu_vuc_id;
          return (
            <button
              key={`${r.suat_dien_id}-${r.khu_vuc_id}`}
              type="button"
              role="tab"
              aria-selected={dangChon}
              className={`org-ph-zone${dangChon ? ' is-active' : ''}`}
              onClick={() => setChon(r.khu_vuc_id)}
            >
              <span className="org-ph-zone-name">{nhanKhu(r)}</span>
              {!r.co_quy_tac && <span className="org-ph-zone-off">Chưa bật giá động</span>}
              <span className="org-ph-zone-price">
                {r.gia_hien_hanh !== null ? `${vnd.format(r.gia_hien_hanh)} đ` : '—'}
              </span>
            </button>
          );
        })}
      </div>

      {trangThai === 'loading' && (
        <div className="org-pricing-state" role="status">
          <IconSpinner size={18} />
          <span>Đang tải lịch sử giá…</span>
        </div>
      )}

      {trangThai === 'error' && (
        <div className="org-alert org-alert-danger" role="alert">
          <IconAlertTriangle size={16} className="org-alert-icon" />
          <div className="org-alert-body">
            <p>{loi}</p>
            <button type="button" className="org-btn org-btn-secondary" onClick={() => setLanTai((n) => n + 1)}>
              Thử lại
            </button>
          </div>
        </div>
      )}

      {trangThai === 'ready' && chuoi && (
        <>
          <div role="tabpanel">
            {!khuChon.co_quy_tac ? (
              <div className="org-pricing-state" role="status">
                <IconInfoCircle size={18} />
                <span>
                  Khu này chưa bật định giá động nên chưa có khung sàn–trần và chưa có biểu đồ. Giá đang là{' '}
                  {khuChon.gia_hien_hanh !== null ? `${vnd.format(khuChon.gia_hien_hanh)} đ` : '—'}. Cấu hình bằng mẫu thiết lập
                  nhanh ở mục bên dưới để theo dõi biến động.
                </span>
              </div>
            ) : (
            <PriceTimelineChart
              diem={chuoi.diem}
              moc={chuoi.moc}
              giaSan={khuChon.gia_san}
              giaTran={khuChon.gia_tran}
              giaHienHanh={khuChon.gia_hien_hanh}
              tenKhu={nhanKhu(khuChon)}
            />
            )}
          </div>

          <div className="org-ph-log-head">
            <h4 className="org-ph-log-title">Nhật ký đổi giá</h4>
            <div className="org-ph-toggle">
              <input id={toggleId} type="checkbox" checked={tatCaKhu} onChange={(e) => setTatCaKhu(e.target.checked)} />
              <label htmlFor={toggleId}>Hiện mọi khu</label>
            </div>
          </div>

          {bang.length === 0 ? (
            <div className="org-pricing-state" role="status">
              <IconInfoCircle size={18} />
              <span>Chưa có lần đổi giá nào được ghi nhận{tatCaKhu ? '' : ' cho khu này'}.</span>
            </div>
          ) : (
            <div className="org-ph-table-wrap">
              <table className="org-ph-table">
                <thead>
                  <tr>
                    <th scope="col">Thời điểm</th>
                    {tatCaKhu && <th scope="col">Khu</th>}
                    <th scope="col">Giá cũ → giá mới</th>
                    <th scope="col">Đổi</th>
                    <th scope="col">Cách đổi</th>
                    <th scope="col">Người thực hiện</th>
                    <th scope="col">Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {bang.map((d, i) => {
                    const tang = d.giaMoi >= d.giaCu;
                    return (
                      <tr key={d.nhatKyId ?? `${d.thoiGian}-${i}`}>
                        <td className="org-ph-nowrap">{ngayGio.format(d.thoiGian)}</td>
                        {tatCaKhu && <td>{tenKhuTheoId.get(d.khuVucId) ?? `#${d.khuVucId}`}</td>}
                        <td className="org-ph-num org-ph-nowrap">
                          {vnd.format(d.giaCu)} → {vnd.format(d.giaMoi)}
                        </td>
                        <td className={`org-ph-num org-ph-nowrap ${tang ? 'org-ph-up' : 'org-ph-down'}`}>
                          <span className="org-ph-delta">
                            {tang ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />}
                            {dinhDangPhanTram(d.tyLePhanTram !== null ? d.tyLePhanTram / 100 : null, {dau: true})}
                          </span>
                        </td>
                        <td>{nhanLoai(d.loaiBienDong, d.lyDo)}</td>
                        <td className="org-ph-num">{d.nguoiThucHienId ? d.nguoiThucHienId.slice(0, 8) : 'Hệ thống'}</td>
                        <td className="org-ph-reason">{lyDoHienThi(d.lyDo)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
