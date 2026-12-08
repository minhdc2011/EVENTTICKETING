import {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type React from 'react';
import * as pricingService from '../../services/pricingService';
import type {
  SoLieuDinhGiaRow,
} from '../../services/pricingService';
import type {OrganizerEvent} from '../../services/organizerService';
import {OrganizerPricingConfig} from './OrganizerPricingConfig';
import {OrganizerNhipBan} from './OrganizerNhipBan';
import {OrganizerPriceProposals} from './OrganizerPriceProposals';
import {OrganizerPriceOverview} from './OrganizerPriceOverview';
import {OrganizerActivityLog} from './OrganizerActivityLog';
import {OrganizerTimeLapse} from './OrganizerTimeLapse';
import {OrganizerPriceHistory} from './OrganizerPriceHistory';
import {OrganizerAntiBot} from './OrganizerAntiBot';
import {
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
  storageWarning,
} from './pricingPanelController.js';
import type {
  DuLieuMeta,
  PricingOrgLike,
  PricingServices,
} from './pricingPanelController';
import {IconAlertTriangle, IconArrowRight, IconClose, IconInfoCircle, IconSpinner} from './OrganizerIcons';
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
const CHU_KY_CAP_NHAT_MS = 5000;

export type PricingProposalsContext = {
  suKienId: number;
  rows: SoLieuDinhGiaRow[];
  refreshMetrics: () => Promise<void>;
};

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

// Huyền: mục Doanh thu tải lười, chỉ khi BTC mở đúng mục (không kéo dịch vụ Supabase vào các mục khác).
const OrganizerRevenue = lazy(() => import('./OrganizerRevenue').then((m) => ({default: m.OrganizerRevenue})));

export type PanelView = 'tong-quan' | 'bien-dong' | 'cau-hinh' | 'de-xuat' | 'gia-lap' | 'chong-bot' | 'doanh-thu';

const NAV_ITEMS: Array<{view: PanelView; nhan: string; moTa: string}> = [
  {view: 'tong-quan', nhan: 'Tổng quan', moTa: 'Đã bán và giá hiện tại'},
  {view: 'bien-dong', nhan: 'Biến động giá', moTa: 'Biểu đồ và nhật ký đổi giá'},
  {view: 'cau-hinh', nhan: 'Cấu hình', moTa: 'Khung giá và chế độ duyệt'},
  {view: 'de-xuat', nhan: 'Đề xuất giá', moTa: 'Tính và duyệt đề xuất'},
  {view: 'gia-lap', nhan: 'Chạy nhanh thời gian', moTa: 'Xem nhiều ngày bán vé, đặt lại demo'},
  {view: 'chong-bot', nhan: 'Chống bot', moTa: 'Chế độ và báo cáo lượt giữ chỗ đáng ngờ'},
  {view: 'doanh-thu', nhan: 'Doanh thu', moTa: 'Hòa vốn, kịch bản, RevenueGuard'},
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

  const [view, setView] = useState<PanelView | 'tat-ca'>(initialView);

  const [thuNghiemBusy, setThuNghiemBusy] = useState(false);
  const [thuNghiemNote, setThuNghiemNote] = useState<{loai: 'ok' | 'loi'; text: string} | null>(null);
  const [xacNhanDatLai, setXacNhanDatLai] = useState(false);


  const submitting = configBusy || thuNghiemBusy;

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

  // Đổi tổ chức/sự kiện (hoặc đóng panel): đặt lại dữ liệu cũ, vô hiệu phản hồi đang bay, nạp lại.
  useEffect(() => {
    session.reset();
    setRows([]);
    setMeta(null);
    setConfigBusy(false);
    setLoadError(null);
    if (!hasPricingAccess(ctxRef.current.activeOrg, ctxRef.current.event)) {
      setLoadState('error');
      setLoadError('Bạn không có quyền cấu hình giá cho sự kiện này.');
      return () => session.reset();
    }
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

  // Cập nhật số liệu và danh sách đề xuất vài giây một lần khi trang đang mở (chỉ đọc; máy chủ tự tính giá).
  useEffect(() => {
    if (loadState !== 'ready') return undefined;
    const timer = window.setInterval(() => {
      if (session.busy) return;
      // Làm mới số liệu là đủ: danh sách đề xuất tự nạp lại khi `rows` đổi, không cần thêm một nhịp riêng (trước đây
      // mỗi chu kỳ nạp đề xuất hai lần).
      void refreshMetrics();
    }, CHU_KY_CAP_NHAT_MS);
    return () => window.clearInterval(timer);
  }, [loadState, refreshMetrics, session]);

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
            {NAV_ITEMS.map((n) => (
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
                <OrganizerActivityLog suKienId={event.id} />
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
                    <strong>Hệ thống tự tính đề xuất</strong> trên máy chủ, mỗi phút kiểm tra một lần (kể cả khi không ai mở trang
                    này), bằng công thức cố định từ số vé đã bán, tốc độ bán và thời gian còn lại. Đây không phải AI và không
                    phải mẫu soạn sẵn. Đề xuất mới hiện ở mục Đề xuất giá, bạn không cần bấm nút tính.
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
                <OrganizerNhipBan key={event.id} suKienId={event.id} disabled={locked} onSaved={() => void refreshMetrics()} />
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


              <div hidden={view !== 'chong-bot'}>
                {view === 'chong-bot' && <OrganizerAntiBot suKienId={event.id} disabled={locked} />}
              </div>

              {view === 'doanh-thu' && (
                <Suspense fallback={<p className="org-live-sub" role="status">Đang tải…</p>}>
                  <OrganizerRevenue rows={rows} toChucId={orgId === null ? null : String(orgId)} />
                </Suspense>
              )}

              <div hidden={view !== 'de-xuat' && view !== 'tat-ca'}>
              </div>

              <div hidden={view !== 'gia-lap' && view !== 'tat-ca'}>
              <OrganizerTimeLapse rows={rows} />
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
                />
              ))}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
