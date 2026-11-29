import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type React from 'react';
import * as pricingService from '../../services/pricingService';
import type {
  ChayDinhGiaNgayResult,
  TuDuyetTongKet,
  KetQuaKhu,
  MoPhongNhuCauServiceResult,
  SoLieuDinhGiaRow,
} from '../../services/pricingService';
import type {OrganizerEvent} from '../../services/organizerService';
import {OrganizerPricingConfig} from './OrganizerPricingConfig';
import {OrganizerPriceProposals} from './OrganizerPriceProposals';
import {OrganizerPriceOverview} from './OrganizerPriceOverview';
import {soSanhSoLieu} from '../../domain/liveFeed.js';
import type {SuKienDienBien} from '../../domain/liveFeed';
import {AutoApproveResult} from './AutoApproveResult';
import {OrganizerPriceHistory} from './OrganizerPriceHistory';
import {
  KICH_BAN_MO_PHONG,
  NHAN_MO_PHONG_UI,
  createDialogFocusScope,
  createPricingSession,
  findRow,
  getFocusableElements,
  hasPricingAccess,
  isSimulatedView,
  isSimulationEnabled,
  loadMetrics,
  resolveDialogKeyDown,
  runPricingNow,
  runSimulation,
  storageWarning,
} from './pricingPanelController.js';
import type {
  DuLieuMeta,
  KichBan,
  PricingOrgLike,
  PricingServices,
  RunSummary,
} from './pricingPanelController';
import {IconAlertTriangle, IconArrowRight, IconClose, IconInfoCircle, IconPlay, IconSpinner} from './OrganizerIcons';
import './organizer-pricing.css';
import './organizer-approval-mode.css';

const defaultServices: PricingServices = {
  laySoLieuDinhGia: pricingService.laySoLieuDinhGia,
  luuCauHinhGia: pricingService.luuCauHinhGia,
  chayDinhGiaNgay: pricingService.chayDinhGiaNgayCoTuDuyet,
  moPhongNhuCau: pricingService.moPhongNhuCau,
};

/** Dịch vụ chế độ thử nghiệm; tách riêng để bài kiểm thử cũ không cần stub. */
export type ThuNghiemServices = {
  batCheDoThuNghiem: (suKienId: number, bat: boolean) => Promise<unknown>;
  datLaiSuKienThuNghiem: (suKienId: number) => Promise<pricingService.DatLaiSuKienResult>;
};
const defaultThuNghiem: ThuNghiemServices = {
  batCheDoThuNghiem: (id, bat) => pricingService.batCheDoThuNghiem(id, bat),
  datLaiSuKienThuNghiem: (id) => pricingService.datLaiSuKienThuNghiem(id),
};
const CHU_KY_THEO_DOI_MS = 15_000;

export type PricingProposalsContext = {
  suKienId: number;
  rows: SoLieuDinhGiaRow[];
  refreshMetrics: () => Promise<void>;
};

const moneyFormatter = new Intl.NumberFormat('vi-VN');
const dateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const KICH_BAN_LABELS: Record<KichBan, string> = {
  ban_nhanh: 'Bán nhanh (nhiều vé bán trong 6 giờ gần nhất)',
  ban_cham: 'Bán chậm (gần như không bán được)',
  ban_deu: 'Bán đều (đúng tiến độ)',
};

const ALERT_TYPE_LABELS: Record<'BINH_THUONG' | 'CHAM_GIA_TRAN' | 'CHAM_GIA_SAN', string> = {
  BINH_THUONG: 'BINH_THUONG (Bình thường)',
  CHAM_GIA_TRAN: 'CHAM_GIA_TRAN (Chạm giá trần)',
  CHAM_GIA_SAN: 'CHAM_GIA_SAN (Chạm giá sàn)',
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateTimeFormatter.format(date);
}

function describeKhu(rows: SoLieuDinhGiaRow[], khuVucId: number, suatDienId: number): string {
  const matched = findRow(rows, khuVucId);
  const name = matched?.ten_khu_vuc ?? matched?.ma_khu_vuc ?? `Khu #${khuVucId}`;
  return `${name} (Suất #${suatDienId})`;
}

export type OrganizerPricingPanelProps = {
  key?: React.Key;
  event: OrganizerEvent;
  /** Membership của tổ chức đang chọn (canManagePricing kiểm tra vai trò + tổ chức sở hữu sự kiện). */
  activeOrg: PricingOrgLike;
  onClose: () => void;
  services?: PricingServices;
  /** Điểm tích hợp riêng cho màn hình Đề xuất giá (T8). */
  renderProposals?: (ctx: PricingProposalsContext) => React.ReactNode;
  /** Mục mở đầu; 'tat-ca' hiện mọi mục cùng lúc (dùng khi kiểm thử). */
  initialView?: PanelView | 'tat-ca';
  thuNghiemServices?: ThuNghiemServices;
};

type LoadState = 'loading' | 'ready' | 'error';

export type PanelView = 'tong-quan' | 'bien-dong' | 'cau-hinh' | 'de-xuat' | 'gia-lap';

const NAV_ITEMS: Array<{view: PanelView; nhan: string; moTa: string; chiKhiMoPhong?: boolean}> = [
  {view: 'tong-quan', nhan: 'Tổng quan', moTa: 'Đã bán và giá hiện tại'},
  {view: 'bien-dong', nhan: 'Biến động giá', moTa: 'Biểu đồ và nhật ký đổi giá'},
  {view: 'cau-hinh', nhan: 'Cấu hình', moTa: 'Khung giá và chế độ duyệt'},
  {view: 'de-xuat', nhan: 'Đề xuất giá', moTa: 'Tính và duyệt đề xuất'},
  {view: 'gia-lap', nhan: 'Giả lập (demo)', moTa: 'Tạo dữ liệu bán vé giả', chiKhiMoPhong: true},
];

export function OrganizerPricingPanel({
  event,
  activeOrg,
  onClose,
  services = defaultServices,
  renderProposals,
  initialView = 'tong-quan',
  thuNghiemServices = defaultThuNghiem,
}: OrganizerPricingPanelProps) {
  const sessionRef = useRef(createPricingSession());
  const session = sessionRef.current;
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const orgId = (activeOrg && !Array.isArray(activeOrg) ? activeOrg.organizationId : null) ?? null;
  const allowed = hasPricingAccess(activeOrg, event);

  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [rows, setRows] = useState<SoLieuDinhGiaRow[]>([]);
  const [meta, setMeta] = useState<DuLieuMeta | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [configBusy, setConfigBusy] = useState(false);
  const [runningNow, setRunningNow] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [runResult, setRunResult] = useState<{result: ChayDinhGiaNgayResult & {tuDuyet?: TuDuyetTongKet}; summary: RunSummary} | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [kichBan, setKichBan] = useState<KichBan>('ban_deu');
  const [simResult, setSimResult] = useState<MoPhongNhuCauServiceResult | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  const [view, setView] = useState<PanelView | 'tat-ca'>(initialView);

  const [liveOn, setLiveOn] = useState(false);
  const [liveAt, setLiveAt] = useState<Date | null>(null);
  const [feed, setFeed] = useState<Array<SuKienDienBien & {luc: Date}>>([]);
  const [thuNghiemBusy, setThuNghiemBusy] = useState(false);
  const [thuNghiemNote, setThuNghiemNote] = useState<{loai: 'ok' | 'loi'; text: string} | null>(null);
  const [xacNhanDatLai, setXacNhanDatLai] = useState(false);
  const prevRowsRef = useRef<SoLieuDinhGiaRow[] | null>(null);

  const submitting = configBusy || runningNow || simulating || thuNghiemBusy;

  const servicesRef = useRef(services);
  servicesRef.current = services;
  const ctxRef = useRef({activeOrg, event});
  ctxRef.current = {activeOrg, event};

  const refreshMetrics = useCallback(async () => {
    setLoadError(null);
    const outcome = await loadMetrics(session, servicesRef.current, ctxRef.current);
    if (outcome.status === 'ok') {
      setRows(outcome.rows);
      setMeta(outcome.meta);
      setLoadState('ready');
    } else if (outcome.status === 'error') {
      setLoadError(outcome.error.message);
      setLoadState('error');
    } else if (outcome.status === 'forbidden') {
      setLoadState('error');
      setLoadError('Bạn không có quyền cấu hình giá cho sự kiện này.');
    }
    // stale: phiên đã đổi, bỏ qua hoàn toàn.
  }, [session]);

  // Diễn biến: so sánh với lần đọc trước mỗi khi số liệu đổi.
  useEffect(() => {
    if (loadState !== 'ready') return;
    const truoc = prevRowsRef.current;
    prevRowsRef.current = rows;
    if (!truoc) return;
    const moi = soSanhSoLieu(truoc as unknown as Array<Record<string, unknown>>, rows as unknown as Array<Record<string, unknown>>);
    if (moi.length > 0) {
      const luc = new Date();
      setFeed((f) => [...moi.map((m) => ({...m, luc})), ...f].slice(0, 40));
    }
  }, [rows, loadState]);

  // Đổi tổ chức/sự kiện (hoặc đóng panel): đặt lại dữ liệu cũ, vô hiệu phản hồi đang bay, nạp lại.
  useEffect(() => {
    session.reset();
    setRows([]);
    setMeta(null);
    setRunResult(null);
    setRunError(null);
    setSimResult(null);
    setSimError(null);
    setConfigBusy(false);
    setRunningNow(false);
    setSimulating(false);
    setLoadError(null);
    if (!hasPricingAccess(ctxRef.current.activeOrg, ctxRef.current.event)) {
      setLoadState('error');
      setLoadError('Bạn không có quyền cấu hình giá cho sự kiện này.');
      return () => session.reset();
    }
    prevRowsRef.current = null;
    setFeed([]);
    setLiveOn(false);
    setLoadState('loading');
    void refreshMetrics();
    return () => session.reset();
  }, [session, refreshMetrics, orgId, event.id]);

  // Bẫy focus + đánh dấu inert nền khi hộp thoại mở; khôi phục nền và focus về opener khi đóng.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const scope = createDialogFocusScope({
      dialog,
      overlay: overlayRef.current ?? undefined,
      ownerDocument: dialog.ownerDocument,
    });
    return () => scope.cleanup();
  }, []);

  // Theo dõi trực tiếp: khi bật, định kỳ tính lại đề xuất (kèm tự duyệt) rồi nạp số liệu. Chỉ chạy khi trang còn mở.
  const tickRef = useRef<() => Promise<void>>(async () => {});
  tickRef.current = async () => {
    if (session.busy || loadState !== 'ready') return;
    const outcome = await runPricingNow(session, servicesRef.current, ctxRef.current);
    if (outcome.status === 'done') setRunResult({result: outcome.result, summary: outcome.summary});
    await refreshMetrics();
    setLiveAt(new Date());
  };
  useEffect(() => {
    if (!liveOn) return undefined;
    void tickRef.current();
    const timer = window.setInterval(() => void tickRef.current(), CHU_KY_THEO_DOI_MS);
    return () => window.clearInterval(timer);
  }, [liveOn]);

  async function handleBatThuNghiem(bat: boolean) {
    if (thuNghiemBusy || session.busy) return;
    setThuNghiemBusy(true);
    setThuNghiemNote(null);
    try {
      await thuNghiemServices.batCheDoThuNghiem(event.id, bat);
      setThuNghiemNote({loai: 'ok', text: bat ? 'Đã bật chế độ thử nghiệm.' : 'Đã tắt chế độ thử nghiệm.'});
      await refreshMetrics();
    } catch (e) {
      setThuNghiemNote({loai: 'loi', text: e instanceof Error ? e.message : 'Không đổi được chế độ thử nghiệm.'});
    } finally {
      setThuNghiemBusy(false);
    }
  }

  async function handleDatLai() {
    if (thuNghiemBusy || session.busy) return;
    setThuNghiemBusy(true);
    setThuNghiemNote(null);
    setXacNhanDatLai(false);
    try {
      const kq = await thuNghiemServices.datLaiSuKienThuNghiem(event.id);
      setThuNghiemNote({
        loai: 'ok',
        text: `Đã đặt lại: trả ${kq.gheDaTraVeTrong} ghế về trống, xóa ${kq.luotGiuChoDaXoa} lượt giữ chỗ/mua, hết hạn ${kq.deXuatDaHetHan} đề xuất, đưa ${kq.khuDuaVeGiaGoc} khu về giá gốc.`,
      });
      setRunResult(null);
      await refreshMetrics();
    } catch (e) {
      setThuNghiemNote({loai: 'loi', text: e instanceof Error ? e.message : 'Không đặt lại được.'});
    } finally {
      setThuNghiemBusy(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Hộp thoại con (vd. duyệt đề xuất) tự xử lý phím; panel cha không can thiệp.
    const target = e.target as Element | null;
    const nested = target && typeof target.closest === 'function' ? target.closest('[role="dialog"]') : null;
    if ((nested && nested !== dialog) || dialog.querySelector('[role="dialog"]')) return;
    const decision = resolveDialogKeyDown({
      key: e.key,
      shiftKey: e.shiftKey,
      activeElement: dialog.ownerDocument?.activeElement ?? null,
      dialogElement: dialog,
      focusables: getFocusableElements(dialog),
      canClose: !submitting,
    });
    if (e.key === 'Escape' && submitting) {
      e.preventDefault();
      e.stopPropagation();
    } else if (decision.action === 'close') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (decision.action === 'wrap') {
      e.preventDefault();
      e.stopPropagation();
      decision.target.focus();
    }
  }

  const eventFlags = event as OrganizerEvent & {moPhong?: boolean};
  const simulationEnabled = isSimulationEnabled(eventFlags, rows);
  const simulated = isSimulatedView({meta, rows, event: eventFlags});
  const warning = storageWarning(meta);
  const locked = submitting;

  async function handleRunNow() {
    if (locked || session.busy) return;
    setRunError(null);
    setRunningNow(true);
    const outcome = await runPricingNow(session, servicesRef.current, ctxRef.current);
    if (outcome.status === 'stale') return;
    setRunningNow(false);
    if (outcome.status === 'busy') {
      setRunError('Đang có thao tác khác đang chạy. Vui lòng đợi hoàn tất.');
      return;
    }
    if (outcome.status === 'done') {
      setRunResult({result: outcome.result, summary: outcome.summary});
      void refreshMetrics();
    } else if (outcome.status === 'error') {
      setRunError(outcome.error.message);
    } else {
      setRunError('Bạn không có quyền chạy định giá cho sự kiện này.');
    }
  }

  async function handleSimulate() {
    if (locked || session.busy) return;
    setSimError(null);
    setSimulating(true);
    const outcome = await runSimulation(session, servicesRef.current, {...ctxRef.current, rows, kichBan});
    if (outcome.status === 'stale') return;
    setSimulating(false);
    if (outcome.status === 'busy') {
      setSimError('Đang có thao tác khác đang chạy. Vui lòng đợi hoàn tất.');
      return;
    }
    if (outcome.status === 'done') {
      setSimResult(outcome.result);
      void refreshMetrics();
    } else if (outcome.status === 'error') {
      setSimError(outcome.error.message);
    } else if (outcome.status === 'not_available') {
      setSimError('Simulator chỉ khả dụng cho sự kiện mô phỏng.');
    } else {
      setSimError('Không thể chạy mô phỏng.');
    }
  }

  const proposalsCtx = useMemo<PricingProposalsContext>(
    () => ({suKienId: event.id, rows, refreshMetrics}),
    [event.id, rows, refreshMetrics],
  );

  return (
    <div ref={overlayRef} className="org-pricing-overlay org-pp-overlay" role="presentation" onKeyDown={handleKeyDown}>
      <div
        ref={dialogRef}
        className="org-pricing-panel org-pp-page"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pricing-panel-title"
        tabIndex={-1}
        aria-busy={loadState === 'loading' || submitting}
      >
        <nav className="org-pp-nav" aria-label="Các mục giá động">
          <button type="button" className="org-pp-back" onClick={onClose} disabled={locked}>
            <IconArrowRight size={14} className="org-pp-back-icon" />
            <span>Quay lại danh sách sự kiện</span>
          </button>
          <p className="org-pp-event">{event.name}</p>
          <ul className="org-pp-nav-list">
            {NAV_ITEMS.filter((n) => !n.chiKhiMoPhong || simulationEnabled).map((n) => (
              <li key={n.view}>
                <button
                  type="button"
                  className={`org-pp-nav-item${view === n.view ? ' is-active' : ''}`}
                  aria-current={view === n.view ? 'page' : undefined}
                  onClick={() => setView(n.view)}
                >
                  <span className="org-pp-nav-name">{n.nhan}</span>
                  <span className="org-pp-nav-sub">{n.moTa}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="org-pp-main">
        <header className="org-pricing-header">
          <div>
            <h2 id="pricing-panel-title" className="org-pricing-title">
              Giá động
              {simulated && <span className="org-chip org-pricing-sim-label"> {NHAN_MO_PHONG_UI}</span>}
            </h2>
            <p className="org-pricing-subtitle">{event.name}</p>
          </div>
          <button type="button" className="org-btn org-btn-secondary" onClick={onClose} disabled={locked} aria-label="Đóng cấu hình giá">
            <IconClose size={16} />
          </button>
        </header>

        <div className="org-pricing-body">
          {warning && (
            <div className="org-alert org-alert-warning" role="alert">
              <IconAlertTriangle size={16} className="org-alert-icon" />
              <div className="org-alert-body">{warning}</div>
            </div>
          )}

          {loadState === 'loading' && (
            <div className="org-pricing-state" role="status">
              <IconSpinner size={18} />
              <span>Đang tải số liệu định giá…</span>
            </div>
          )}

          {loadState === 'error' && (
            <div className="org-alert org-alert-danger" role="alert">
              <IconAlertTriangle size={16} className="org-alert-icon" />
              <div className="org-alert-body">
                <p>{loadError ?? 'Không tải được số liệu định giá.'}</p>
                {allowed && (
                  <button
                    type="button"
                    className="org-btn org-btn-secondary"
                    onClick={() => {
                      setLoadState('loading');
                      void refreshMetrics();
                    }}
                  >
                    Thử lại
                  </button>
                )}
              </div>
            </div>
          )}

          {loadState === 'ready' && rows.length === 0 && (
            <div className="org-pricing-state" role="status">
              <IconInfoCircle size={18} />
              <span>Sự kiện chưa có suất diễn hoặc khu vực nào để cấu hình giá.</span>
            </div>
          )}

          {loadState === 'ready' && rows.length > 0 && (
            <>
              <div hidden={view !== 'tong-quan' && view !== 'tat-ca'}>
                <OrganizerPriceOverview rows={rows} moPhong={simulated} onGoto={(v) => setView(v)} />
                <section className="org-pricing-section org-live" aria-labelledby="pricing-live-title">
                  <div className="org-ph-head">
                    <h3 id="pricing-live-title" className="org-pricing-section-title">
                      Theo dõi trực tiếp
                    </h3>
                    {liveOn && <span className="org-chip org-live-chip">Đang theo dõi</span>}
                  </div>
                  <label className="org-live-toggle" htmlFor="pricing-live-toggle">
                    <input
                      id="pricing-live-toggle"
                      type="checkbox"
                      checked={liveOn}
                      onChange={(e) => setLiveOn(e.target.checked)}
                      disabled={locked && !liveOn}
                    />
                    <span>
                      <strong>Tự tính lại đề xuất mỗi 15 giây</strong>
                      <span className="org-live-sub">
                        Chỉ chạy khi trang này đang mở (không có tiến trình nền). Khu để chế độ tự duyệt sẽ tự đổi giá khi mức đổi
                        nằm trong ngưỡng; còn lại vào danh sách chờ duyệt.
                        {liveAt ? ` Cập nhật lúc ${liveAt.toLocaleTimeString('vi-VN')}.` : ''}
                      </span>
                    </span>
                  </label>
                  {feed.length === 0 ? (
                    <p className="org-live-empty">
                      Chưa có thay đổi nào. Khi có người mua vé hoặc giá đổi, diễn biến hiện ở đây theo thời gian.
                    </p>
                  ) : (
                    <ul className="org-live-feed" aria-live="polite">
                      {feed.map((f, i) => (
                        <li key={`${f.luc.getTime()}-${i}`} className={`org-live-item${f.huong === 'TANG' ? ' is-up' : f.huong === 'GIAM' ? ' is-down' : ''}`}>
                          <time className="org-live-time" dateTime={f.luc.toISOString()}>
                            {f.luc.toLocaleTimeString('vi-VN')}
                          </time>
                          <span>{f.text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              <section className="org-pricing-section org-guide" aria-labelledby="pricing-guide-title">
                <h3 id="pricing-guide-title" className="org-pricing-section-title">
                  Cách hoạt động
                </h3>
                <ol className="org-guide-steps">
                  <li>
                    <strong>Bạn đặt khung giá</strong> cho từng khu: giá sàn, giá trần và mức đổi tối đa mỗi lần. Dùng mẫu thiết lập
                    nhanh ở mục Cấu hình, không cần nhập từng chỉ số.
                  </li>
                  <li>
                    <strong>Hệ thống tính đề xuất</strong> bằng công thức cố định từ số vé đã bán, tốc độ bán và thời gian còn
                    lại. Đây không phải AI và không phải mẫu soạn sẵn. Bấm <em>Tính đề xuất giá ngay</em> để tính.
                  </li>
                  <li>
                    <strong>Bạn quyết định</strong>: duyệt từng đề xuất, hoặc cho khu tự duyệt khi mức đổi nhỏ. Giá chỉ đổi sau
                    bước này; khán giả thấy giá mới ngay.
                  </li>
                </ol>
              </section>
              </div>

              <div hidden={view !== 'bien-dong' && view !== 'tat-ca'}>
                <OrganizerPriceHistory suKienId={event.id} rows={rows} moPhong={simulated} />
              </div>

              <div hidden={view !== 'cau-hinh' && view !== 'tat-ca'}>
              <section className="org-pricing-section" aria-labelledby="pricing-config-title">
                <h3 id="pricing-config-title" className="org-pricing-section-title">
                  Cấu hình theo khu vực
                </h3>
                <OrganizerPricingConfig
                  key={`${orgId}:${event.id}`}
                  session={session}
                  activeOrg={activeOrg}
                  event={event}
                  rows={rows}
                  locked={locked}
                  services={services}
                  onSaved={() => void refreshMetrics()}
                  onBusyChange={setConfigBusy}
                />
              </section>
              <section className="org-pricing-section" aria-labelledby="pricing-thunghiem-title">
                <h3 id="pricing-thunghiem-title" className="org-pricing-section-title">
                  Chế độ thử nghiệm
                </h3>
                <label className="org-live-toggle" htmlFor="pricing-thunghiem-toggle">
                  <input
                    id="pricing-thunghiem-toggle"
                    type="checkbox"
                    checked={rows.some((r) => r.mo_phong === true)}
                    onChange={(e) => void handleBatThuNghiem(e.target.checked)}
                    disabled={thuNghiemBusy || locked}
                  />
                  <span>
                    <strong>Đây là sự kiện thử nghiệm</strong>
                    <span className="org-live-sub">
                      Bật để dùng Giả lập nhu cầu và nút Đặt lại sự kiện (xóa lượt mua, trả ghế về trống, đưa giá về giá gốc). Chỉ
                      bật cho sự kiện demo; không bật cho sự kiện đang bán vé thật.
                    </span>
                  </span>
                </label>
                {thuNghiemNote && (
                  <p className={thuNghiemNote.loai === 'ok' ? 'org-am-ok' : 'org-am-error'} role={thuNghiemNote.loai === 'ok' ? 'status' : 'alert'}>
                    {thuNghiemNote.text}
                  </p>
                )}
              </section>
              </div>


              <div hidden={view !== 'de-xuat' && view !== 'tat-ca'}>
              <section className="org-pricing-section" aria-labelledby="pricing-run-title">
                <h3 id="pricing-run-title" className="org-pricing-section-title">
                  Tính đề xuất giá
                </h3>
                <p className="org-pricing-hint">
                  Hệ thống chưa tự chạy nền, nên bạn bấm nút này mỗi khi muốn cập nhật đề xuất. Nó tính cho mọi khu đã bật định giá
                  động và đưa kết quả vào danh sách chờ duyệt bên dưới. Giá khán giả chưa đổi, trừ khu bạn cho tự duyệt.
                </p>
                <div className="org-pricing-run-controls">
                  <button type="button" className="org-btn org-btn-primary" onClick={handleRunNow} disabled={locked}>
                    {runningNow ? (
                      <>
                        <IconSpinner size={15} />
                        <span>Đang gửi…</span>
                      </>
                    ) : (
                      <>
                        <IconPlay size={15} />
                        <span>Tính đề xuất giá ngay</span>
                      </>
                    )}
                  </button>
                </div>
                {runError && (
                  <div className="org-alert org-alert-danger" role="alert">
                    <IconAlertTriangle size={16} className="org-alert-icon" />
                    <div className="org-alert-body">{runError}</div>
                  </div>
                )}
                <div className="org-pricing-run-result" data-pricing-run-result aria-live="polite">
                  {runResult && (
                    <>
                      <div className="org-pricing-summary-grid">
                        <div className="org-pricing-summary-card">
                          <span className="org-pricing-summary-label">Đã lưu đề xuất</span>
                          <strong className="org-pricing-summary-value">{runResult.summary.counts.DA_LUU}</strong>
                        </div>
                        <div className="org-pricing-summary-card">
                          <span className="org-pricing-summary-label">Bỏ qua (không cần đổi hoặc thiếu dữ liệu)</span>
                          <strong className="org-pricing-summary-value">{runResult.summary.counts.BO_QUA}</strong>
                        </div>
                        <div className="org-pricing-summary-card">
                          <span className="org-pricing-summary-label">PriceGuard chặn</span>
                          <strong className="org-pricing-summary-value">{runResult.summary.counts.BI_CHAN}</strong>
                        </div>
                        <div className="org-pricing-summary-card">
                          <span className="org-pricing-summary-label">Lỗi</span>
                          <strong className="org-pricing-summary-value">{runResult.summary.counts.LOI}</strong>
                        </div>
                      </div>

                      <AutoApproveResult tuDuyet={runResult.result.tuDuyet} rows={rows} />

                      <p className="org-pricing-hint">
                        Đề xuất cũ hết hạn:{' '}
                        <strong className="org-pricing-num">{runResult.result.hetHan.soLuong}</strong>
                        {runResult.result.hetHan.deXuatHetHan.length > 0 && (
                          <>
                            {' '}
                            (mã:{' '}
                            <span className="org-pricing-num">
                              {runResult.result.hetHan.deXuatHetHan.join(', ')}
                            </span>
                            )
                          </>
                        )}
                        .
                      </p>

                      {runResult.result.theoKhu.length === 0 ? (
                        <p className="org-pricing-hint">Không có khu vực nào được xử lý trong lần chạy này.</p>
                      ) : (
                        <div className="org-pricing-table-wrap">
                          <table className="org-pricing-table">
                            <thead>
                              <tr>
                                <th scope="col">Khu vực</th>
                                <th scope="col">Kết quả</th>
                                <th scope="col">Chi tiết</th>
                              </tr>
                            </thead>
                            <tbody>
                              {runResult.result.theoKhu.map((item: KetQuaKhu, idx: number) => (
                                <tr key={`${item.suatDienId}-${item.khuVucId}-${idx}`}>
                                  <td>{describeKhu(rows, item.khuVucId, item.suatDienId)}</td>
                                  <td>
                                    {item.ketQua === 'DA_LUU' && (
                                      <span className="org-pricing-badge org-pricing-badge-saved">Đã lưu</span>
                                    )}
                                    {item.ketQua === 'BO_QUA' && (
                                      <span className="org-pricing-badge org-pricing-badge-skipped">Bỏ qua</span>
                                    )}
                                    {item.ketQua === 'BI_CHAN' && (
                                      <span className="org-pricing-badge org-pricing-badge-blocked">Bị chặn</span>
                                    )}
                                    {item.ketQua === 'LOI' && (
                                      <span className="org-pricing-badge org-pricing-badge-error">Lỗi</span>
                                    )}
                                  </td>
                                  <td>
                                    {item.ketQua === 'DA_LUU' && (
                                      <div className="org-pricing-price-arrow">
                                        <span>
                                          Đề xuất <strong className="org-pricing-num">#{item.deXuatId}</strong>:
                                        </span>
                                        <span className="org-pricing-num">{moneyFormatter.format(item.giaHienTai)}</span>
                                        <IconArrowRight size={13} />
                                        <strong className="org-pricing-num">{moneyFormatter.format(item.giaDeXuat)}</strong>
                                        <span>({ALERT_TYPE_LABELS[item.loaiCanhBao] ?? item.loaiCanhBao})</span>
                                      </div>
                                    )}
                                    {item.ketQua === 'BO_QUA' && (
                                      <span>
                                        Lý do:{' '}
                                        {item.lyDoBoQua.length > 0 ? item.lyDoBoQua.join(', ') : 'Không rõ lý do'}
                                      </span>
                                    )}
                                    {item.ketQua === 'BI_CHAN' && (
                                      <span>
                                        Mã chặn: <strong>{item.maChan}</strong> · Nhật ký:{' '}
                                        <span className="org-pricing-num">
                                          {item.nhatKyId !== null ? `#${item.nhatKyId}` : '—'}
                                        </span>
                                      </span>
                                    )}
                                    {item.ketQua === 'LOI' && <span>{item.loi}</span>}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>
              </div>

              <div hidden={view !== 'gia-lap' && view !== 'tat-ca'}>
              {simulationEnabled && (
                <section className="org-pricing-section" aria-labelledby="pricing-sim-title">
                  <h3 id="pricing-sim-title" className="org-pricing-section-title">
                    Giả lập nhu cầu <span className="org-chip org-pricing-sim-label">{NHAN_MO_PHONG_UI}</span>
                  </h3>
                  <p className="org-pricing-hint">
                    Chưa có khán giả thật mua vé, nên công cụ này tạo dữ liệu bán vé giả (một số ghế chuyển sang Đã bán) theo kịch
                    bản bạn chọn. Giả lập xong, bấm <em>Tính đề xuất giá ngay</em> để xem hệ thống phản ứng. Các ghế giả lập được
                    đặt lại mỗi lần giả lập.
                  </p>
                  <div className="org-pricing-sim-controls">
                    <div className="org-pricing-sim-select-wrap">
                      <label className="org-label" htmlFor="pricing-kich-ban">
                        Kịch bản mô phỏng
                      </label>
                      <select
                        id="pricing-kich-ban"
                        className="org-select"
                        value={kichBan}
                        onChange={(e) => setKichBan(e.target.value as KichBan)}
                        disabled={locked}
                      >
                        {KICH_BAN_MO_PHONG.map((k: KichBan) => (
                          <option key={k} value={k}>
                            {KICH_BAN_LABELS[k] ?? k}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button type="button" className="org-btn org-btn-secondary" onClick={handleSimulate} disabled={locked}>
                      {simulating ? (
                        <>
                          <IconSpinner size={15} />
                          <span>Đang giả lập…</span>
                        </>
                      ) : (
                        <span>Giả lập nhu cầu</span>
                      )}
                    </button>
                  </div>
                  {simError && (
                    <div className="org-alert org-alert-danger" role="alert">
                      <IconAlertTriangle size={16} className="org-alert-icon" />
                      <div className="org-alert-body">{simError}</div>
                    </div>
                  )}
                  <div className="org-pricing-sim-result" data-pricing-sim-result aria-live="polite">
                    {simResult && (
                      <>
                        {simResult.ketQua === 'DA_MO_PHONG' && (
                          <>
                            <p className="org-pricing-hint">
                              <span className="org-chip org-pricing-sim-label">{NHAN_MO_PHONG_UI}</span> Đã mô phỏng kịch
                              bản <strong>{simResult.kichBan}</strong> tại mốc{' '}
                              <span className="org-pricing-num">{formatDateTime(simResult.thoiDiemNeo)}</span>. Suất đã mô
                              phỏng: <strong className="org-pricing-num">{simResult.suatDaMoPhong.length}</strong> · Suất bỏ
                              qua: <strong className="org-pricing-num">{simResult.suatBoQua.length}</strong>.
                            </p>

                            <div className="org-pricing-sim-stats">
                              <div className="org-pricing-summary-card">
                                <span className="org-pricing-summary-label">Đặt lại tổng</span>
                                <strong className="org-pricing-summary-value">{simResult.datLai.tong}</strong>
                              </div>
                              <div className="org-pricing-summary-card">
                                <span className="org-pricing-summary-label">Bỏ qua đã đổi</span>
                                <strong className="org-pricing-summary-value">{simResult.datLai.boQuaDaThayDoi}</strong>
                              </div>
                              <div className="org-pricing-summary-card">
                                <span className="org-pricing-summary-label">Bỏ qua đang khóa</span>
                                <strong className="org-pricing-summary-value">{simResult.datLai.boQuaDangKhoa}</strong>
                              </div>
                              <div className="org-pricing-summary-card">
                                <span className="org-pricing-summary-label">Chưa đặt lại</span>
                                <strong className="org-pricing-summary-value">{simResult.datLai.chuaDatLai}</strong>
                              </div>
                            </div>

                            {simResult.khuVuc.length > 0 && (
                              <div className="org-pricing-table-wrap">
                                <table className="org-pricing-table">
                                  <thead>
                                    <tr>
                                      <th scope="col">Khu vực</th>
                                      <th scope="col">Ghi mới</th>
                                      <th scope="col">Đặt lại</th>
                                      <th scope="col">Bỏ qua đang giữ</th>
                                      <th scope="col">Kẹp cửa sổ 6h</th>
                                      <th scope="col">Ghi chú</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {simResult.khuVuc.map((k) => (
                                      <tr key={`${k.suatDienId}-${k.khuVucId}`}>
                                        <td>{describeKhu(rows, k.khuVucId, k.suatDienId)}</td>
                                        <td className="org-pricing-num">{k.ghiMoi}</td>
                                        <td className="org-pricing-num">{k.datLai}</td>
                                        <td className="org-pricing-num">{k.boQuaDangGiu}</td>
                                        <td className="org-pricing-num">{k.biKepVaoCuaSo6h}</td>
                                        <td>{k.khongCoGhe ? 'Không có ghế' : '—'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            <div className="org-pricing-next-step">
                              <span>
                                Bước tiếp theo: bấm Tính đề xuất giá ngay để hệ thống tính đề xuất mới từ dữ liệu giả lập này.
                              </span>
                              <button
                                type="button"
                                className="org-btn org-btn-primary"
                                onClick={handleRunNow}
                                disabled={locked}
                              >
                                {runningNow ? (
                                  <>
                                    <IconSpinner size={15} />
                                    <span>Đang gửi…</span>
                                  </>
                                ) : (
                                  <>
                                    <IconPlay size={15} />
                                    <span>Tính đề xuất giá tiếp</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </>
                        )}

                        {simResult.ketQua === 'KHONG_CO_SUAT_HOP_LE' && (
                          <div className="org-alert org-alert-warning" role="status">
                            <IconAlertTriangle size={16} className="org-alert-icon" />
                            <div className="org-alert-body">
                              <strong>{NHAN_MO_PHONG_UI} Không có suất diễn hợp lệ để mô phỏng</strong> (
                              {simResult.ketQua}). Số suất bỏ qua:{' '}
                              <span className="org-pricing-num">{simResult.suatBoQua.length}</span>. Hãy mở bán ít nhất
                              một suất trước khi chạy mô phỏng.
                            </div>
                          </div>
                        )}

                        {simResult.ketQua === 'LOI' && (
                          <div className="org-alert org-alert-danger" role="alert">
                            <IconAlertTriangle size={16} className="org-alert-icon" />
                            <div className="org-alert-body">Không thể mô phỏng: {simResult.loi}.</div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </section>
              )}
              {simulationEnabled && (
                <section className="org-pricing-section" aria-labelledby="pricing-datlai-title">
                  <h3 id="pricing-datlai-title" className="org-pricing-section-title">
                    Đặt lại sự kiện thử nghiệm
                  </h3>
                  <p className="org-pricing-hint">
                    Xóa mọi lượt giữ chỗ và mua vé, trả tất cả ghế về trống, hết hạn đề xuất đang chờ và đưa giá khán giả về giá gốc để
                    demo lại từ đầu. Nhật ký đổi giá là bất biến nên vẫn giữ các lần đổi cũ.
                  </p>
                  {!xacNhanDatLai ? (
                    <button type="button" className="org-btn org-btn-secondary" onClick={() => setXacNhanDatLai(true)} disabled={locked}>
                      Đặt lại sự kiện này
                    </button>
                  ) : (
                    <div className="org-alert org-alert-warning" role="alert">
                      <IconAlertTriangle size={16} className="org-alert-icon" />
                      <div className="org-alert-body">
                        <p>Thao tác này xóa dữ liệu mua vé của sự kiện này và không hoàn tác được. Tiếp tục?</p>
                        <button type="button" className="org-btn org-btn-primary" onClick={() => void handleDatLai()} disabled={thuNghiemBusy}>
                          Xác nhận đặt lại
                        </button>{' '}
                        <button type="button" className="org-btn org-btn-secondary" onClick={() => setXacNhanDatLai(false)}>
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}
                  {thuNghiemNote && (
                    <p className={thuNghiemNote.loai === 'ok' ? 'org-am-ok' : 'org-am-error'} role={thuNghiemNote.loai === 'ok' ? 'status' : 'alert'}>
                      {thuNghiemNote.text}
                    </p>
                  )}
                </section>
              )}
              </div>
            </>
          )}

          {/* Điểm tích hợp riêng cho màn hình Đề xuất giá (T8). */}
          <div data-pricing-proposals-slot hidden={view !== 'de-xuat' && view !== 'tat-ca'}>
            {loadState === 'ready' &&
              (renderProposals ? (
                renderProposals(proposalsCtx)
              ) : (
                <OrganizerPriceProposals
                  event={event}
                  activeOrg={activeOrg}
                  rows={rows}
                  refreshMetrics={refreshMetrics}
                  refreshTrigger={runResult}
                />
              ))}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
