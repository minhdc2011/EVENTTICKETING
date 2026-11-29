import {Fragment, useCallback, useEffect, useId, useMemo, useState} from 'react';
import * as pricingService from '../../services/pricingService';
import type {CheDoDuyet, CheDoDuyetKhu, CheDoDuyetResult, SoLieuDinhGiaRow} from '../../services/pricingService';
import {kiemTraNguong, moTaLoiCheDoDuyet, nguongToiDa} from '../../domain/approvalMode.js';
import {IconAlertTriangle, IconCheck, IconInfoCircle, IconSpinner} from './OrganizerIcons';
import './organizer-approval-mode.css';

export type ApprovalModeServices = {
  layCheDoDuyet: (khuVucIds: number[]) => Promise<CheDoDuyetResult>;
  datCheDoDuyet: (khuVucId: number, cheDo: CheDoDuyet, nguongPhanTram: number | null) => Promise<unknown>;
};

const defaultServices: ApprovalModeServices = {
  layCheDoDuyet: (ids) => pricingService.layCheDoDuyet(ids),
  datCheDoDuyet: (id, cheDo, nguong) => pricingService.datCheDoDuyet(id, cheDo, nguong),
};

function nhanKhu(row: SoLieuDinhGiaRow): string {
  return row.ten_khu_vuc ?? row.ma_khu_vuc ?? `Khu #${row.khu_vuc_id}`;
}

type Nhap = {cheDo: CheDoDuyet; nguong: string};
type TinNhan = {loai: 'ok' | 'loi'; text: string};

export type OrganizerApprovalModeProps = {
  rows: SoLieuDinhGiaRow[];
  /** Chỉ chủ sở hữu/quản trị mới đổi được; người khác chỉ xem. */
  duocSua: boolean;
  services?: ApprovalModeServices;
};

type MotKhuProps = {
  row: SoLieuDinhGiaRow;
  hienTai: CheDoDuyetKhu | undefined;
  duocSua: boolean;
  services: ApprovalModeServices;
  onSaved: (khuVucId: number) => void;
};

function MotKhu({row, hienTai, duocSua, services, onSaved}: MotKhuProps) {
  const nhomId = useId();
  const nguongId = useId();
  const batDau: Nhap = {
    cheDo: hienTai?.cheDo ?? 'THU_CONG',
    nguong: hienTai?.nguongPhanTram !== null && hienTai?.nguongPhanTram !== undefined ? String(hienTai.nguongPhanTram) : '5',
  };
  const [nhap, setNhap] = useState<Nhap>(batDau);
  const [dangLuu, setDangLuu] = useState(false);
  const [tin, setTin] = useState<TinNhan | null>(null);

  // Đồng bộ lại khi dữ liệu máy chủ đổi (sau khi lưu hoặc tải lại).
  useEffect(() => {
    setNhap({
      cheDo: hienTai?.cheDo ?? 'THU_CONG',
      nguong: hienTai?.nguongPhanTram !== null && hienTai?.nguongPhanTram !== undefined ? String(hienTai.nguongPhanTram) : '5',
    });
  }, [hienTai?.cheDo, hienTai?.nguongPhanTram]);

  const toiDa = nguongToiDa(row.bien_do);
  const coQuyTac = row.co_quy_tac;
  const dangTat = coQuyTac && !row.kich_hoat;
  const khoa = !duocSua || !coQuyTac || dangTat || dangLuu;
  const daDoi = nhap.cheDo !== (hienTai?.cheDo ?? 'THU_CONG') ||
    (nhap.cheDo === 'TU_DONG' && String(hienTai?.nguongPhanTram ?? '') !== nhap.nguong.trim().replace(',', '.'));
  const kiem = nhap.cheDo === 'TU_DONG' ? kiemTraNguong(nhap.nguong, toiDa) : null;
  const loiNguong = kiem && 'loi' in kiem ? kiem.loi : null;

  async function luu() {
    if (khoa || !daDoi || loiNguong) return;
    setDangLuu(true);
    setTin(null);
    try {
      await services.datCheDoDuyet(row.khu_vuc_id, nhap.cheDo, kiem && 'nguong' in kiem ? kiem.nguong : null);
      setTin({loai: 'ok', text: nhap.cheDo === 'TU_DONG' ? 'Đã bật tự duyệt cho khu này.' : 'Đã đưa về chế độ bạn duyệt từng đề xuất.'});
      onSaved(row.khu_vuc_id);
    } catch (e) {
      setTin({loai: 'loi', text: moTaLoiCheDoDuyet(e)});
    } finally {
      setDangLuu(false);
    }
  }

  let trangThai = 'Bạn duyệt từng đề xuất';
  if (!coQuyTac) trangThai = 'Chưa có cấu hình giá';
  else if (dangTat) trangThai = 'Định giá động đang tắt';
  else if (hienTai?.cheDo === 'TU_DONG') {
    trangThai = `Tự duyệt đến ${String(hienTai.nguongPhanTram).replace('.', ',')}%`;
  }

  return (
    <li className="org-am-row">
      <div className="org-am-head">
        <span className="org-am-name">{nhanKhu(row)}</span>
        <span className={`org-chip${hienTai?.cheDo === 'TU_DONG' && coQuyTac && !dangTat ? ' org-am-chip-auto' : ''}`}>{trangThai}</span>
      </div>

      <fieldset className="org-am-fieldset" disabled={khoa}>
        <legend className="org-am-legend">Chế độ duyệt của {nhanKhu(row)}</legend>
        <label className="org-am-option">
          <input
            type="radio"
            name={`${nhomId}-che-do`}
            checked={nhap.cheDo === 'THU_CONG'}
            onChange={() => setNhap((n) => ({...n, cheDo: 'THU_CONG'}))}
          />
          <span>
            <strong>Tôi duyệt từng đề xuất</strong>
            <span className="org-am-sub">Mặc định. Hệ thống chỉ gợi ý, giá chỉ đổi khi bạn bấm Duyệt.</span>
          </span>
        </label>
        <label className="org-am-option">
          <input
            type="radio"
            name={`${nhomId}-che-do`}
            checked={nhap.cheDo === 'TU_DONG'}
            onChange={() => setNhap((n) => ({...n, cheDo: 'TU_DONG'}))}
          />
          <span>
            <strong>Tự duyệt khi mức đổi nhỏ</strong>
            <span className="org-am-sub">Đề xuất đổi không quá ngưỡng được áp ngay khi bạn bấm Tính đề xuất giá; lớn hơn thì chờ bạn.</span>
          </span>
        </label>

        {nhap.cheDo === 'TU_DONG' && (
          <div className="org-am-threshold">
            <label htmlFor={nguongId}>Ngưỡng tự duyệt (%)</label>
            <input
              id={nguongId}
              className="org-input org-am-input"
              inputMode="decimal"
              value={nhap.nguong}
              onChange={(e) => setNhap((n) => ({...n, nguong: e.target.value}))}
              aria-invalid={loiNguong ? true : undefined}
              aria-describedby={`${nguongId}-hint`}
            />
            <span id={`${nguongId}-hint`} className={loiNguong ? 'org-am-error' : 'org-am-sub'}>
              {loiNguong ?? `Tối đa ${String(toiDa).replace('.', ',')}% (biên độ mỗi chu kỳ của khu này).`}
            </span>
          </div>
        )}
      </fieldset>

      {!duocSua && (
        <p className="org-am-sub">
          <IconInfoCircle size={14} /> Chỉ chủ sở hữu hoặc quản trị đổi được chế độ duyệt.
        </p>
      )}
      {dangTat && <p className="org-am-sub">Bật định giá động cho khu này (mục Cấu hình theo khu vực) trước khi chọn tự duyệt.</p>}

      <div className="org-am-actions">
        <button type="button" className="org-btn org-btn-primary" onClick={luu} disabled={khoa || !daDoi || Boolean(loiNguong)}>
          {dangLuu ? (
            <>
              <IconSpinner size={14} />
              <span>Đang lưu…</span>
            </>
          ) : (
            <span>Lưu chế độ</span>
          )}
        </button>
        {tin && (
          <span className={tin.loai === 'ok' ? 'org-am-ok' : 'org-am-error'} role={tin.loai === 'ok' ? 'status' : 'alert'}>
            {tin.loai === 'ok' ? <IconCheck size={14} /> : <IconAlertTriangle size={14} />} {tin.text}
          </span>
        )}
      </div>
    </li>
  );
}

/** Mỗi khu chọn: bạn duyệt từng đề xuất, hoặc tự duyệt khi mức đổi không quá X%. Vẫn qua PriceGuard và nhật ký. */
export function OrganizerApprovalMode({rows, duocSua, services = defaultServices}: OrganizerApprovalModeProps) {
  const [theoKhu, setTheoKhu] = useState<Map<number, CheDoDuyetKhu>>(new Map());
  const [trangThai, setTrangThai] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loi, setLoi] = useState<string | null>(null);
  const [lanTai, setLanTai] = useState(0);
  const khuIds = useMemo(() => rows.map((r) => r.khu_vuc_id), [rows]);

  useEffect(() => {
    let huy = false;
    setTrangThai('loading');
    Promise.resolve()
      .then(() => services.layCheDoDuyet(khuIds))
      .then((kq) => {
        if (huy) return;
        setTheoKhu(kq.theoKhu);
        setLoi(null);
        setTrangThai('ready');
      })
      .catch((e: unknown) => {
        if (huy) return;
        setLoi(e instanceof Error ? e.message : 'Không tải được chế độ duyệt.');
        setTrangThai('error');
      });
    return () => {
      huy = true;
    };
  }, [services, khuIds, lanTai]);

  const taiLai = useCallback(() => setLanTai((n) => n + 1), []);

  if (rows.length === 0) return null;
  const soTuDong = [...theoKhu.values()].filter((v) => v.cheDo === 'TU_DONG').length;

  return (
    <section className="org-pricing-section org-am" aria-labelledby="approval-mode-title">
      <div className="org-ph-head">
        <h3 id="approval-mode-title" className="org-pricing-section-title">
          Chế độ duyệt giá
        </h3>
        {soTuDong > 0 && <span className="org-chip org-am-chip-auto">{soTuDong} khu tự duyệt</span>}
      </div>
      <p className="org-am-lead">
        Hệ thống luôn tự tính đề xuất. Bạn chọn mức tự động cho từng khu: tự duyệt khi mức đổi nhỏ, còn đổi lớn vẫn chờ bạn.
        Tự duyệt không bỏ qua kiểm soát: mỗi lần đổi vẫn qua PriceGuard, kẹp sàn–trần, ghi nhật ký có tên người bấm, và chỉ
        xảy ra lúc bạn bấm Tính đề xuất giá (không có tiến trình chạy ngầm).
      </p>

      {trangThai === 'loading' && (
        <div className="org-pricing-state" role="status">
          <IconSpinner size={18} />
          <span>Đang tải chế độ duyệt…</span>
        </div>
      )}
      {trangThai === 'error' && (
        <div className="org-alert org-alert-danger" role="alert">
          <IconAlertTriangle size={16} className="org-alert-icon" />
          <div className="org-alert-body">
            <p>{loi}</p>
            <button type="button" className="org-btn org-btn-secondary" onClick={taiLai}>
              Thử lại
            </button>
          </div>
        </div>
      )}
      {trangThai === 'ready' && (
        <ul className="org-am-list">
          {rows.map((r) => (
            <Fragment key={`${r.suat_dien_id}-${r.khu_vuc_id}`}>
              <MotKhu row={r} hienTai={theoKhu.get(r.khu_vuc_id)} duocSua={duocSua} services={services} onSaved={taiLai} />
            </Fragment>
          ))}
        </ul>
      )}
    </section>
  );
}
