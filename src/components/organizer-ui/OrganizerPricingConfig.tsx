import {useEffect, useMemo, useRef, useState} from 'react';
import type React from 'react';
import * as pricingService from '../../services/pricingService';
import type {CheDoDuyet, CheDoDuyetKhu, CheDoDuyetResult, SoLieuDinhGiaRow} from '../../services/pricingService';
import {PRICING_FIELDS, validatePricingForm} from './pricingFormLogic.js';
import {MAU_THIET_LAP, bienDoSangPhanTram, moTaMauDaDien, phanTramSangBienDo, tinhMauThietLap, tomTatKhungGia} from '../../domain/pricingPresets.js';
import {kiemTraNguong, moTaLoiCheDoDuyet, nguongToiDa} from '../../domain/approvalMode.js';
import {nhanCacSuatDien} from '../../domain/suatDienNhan.js';
import {dienThongSoThuVaoForm} from '../../domain/thuThongSo.js';
import type {ThuThongSo} from '../../domain/thuThongSo';
import type {PricingFieldKey, PricingFormErrors} from './pricingFormLogic';
import {
  buildFormValues,
  findRow,
  groupBySuat,
  resolveSelection,
  saveConfig,
} from './pricingPanelController.js';
import type {
  PricingEventLike,
  PricingOrgLike,
  PricingServices,
  PricingFormValues,
  PricingSession,
  SaveNotice,
} from './pricingPanelController';
import {IconAlertTriangle, IconCheck, IconInfoCircle, IconSave, IconSpinner} from './OrganizerIcons';
import './organizer-approval-mode.css';

const defaultServices: Pick<PricingServices, 'luuCauHinhGia'> = {
  luuCauHinhGia: pricingService.luuCauHinhGia,
};

/** Dịch vụ chế độ duyệt; mặc định gọi pricingService. Cho phép thay khi kiểm thử. */
export type ApprovalModeServices = {
  layCheDoDuyet: (khuVucIds: number[]) => Promise<CheDoDuyetResult>;
  datCheDoDuyet: (khuVucId: number, cheDo: CheDoDuyet, nguongPhanTram: number | null) => Promise<unknown>;
};

const defaultApprovalServices: ApprovalModeServices = {
  layCheDoDuyet: (ids) => pricingService.layCheDoDuyet(ids),
  datCheDoDuyet: (id, cheDo, nguong) => pricingService.datCheDoDuyet(id, cheDo, nguong),
};

type CheDoKhu = 'TAT' | 'THU_CONG' | 'TU_DONG';

const moneyFormatter = new Intl.NumberFormat('vi-VN');

type OrganizerPricingConfigProps = {
  key?: React.Key;
  session: PricingSession;
  activeOrg: PricingOrgLike;
  event: PricingEventLike;
  rows: SoLieuDinhGiaRow[];
  /** Có thao tác gửi khác đang chạy (đổi chế độ thử nghiệm): khóa lưu. */
  locked?: boolean;
  services?: Pick<PricingServices, 'luuCauHinhGia'>;
  approvalServices?: ApprovalModeServices;
  /** Gọi sau khi lưu thành công để panel làm mới số liệu (không tự áp giá). */
  onSaved?: () => void;
  onBusyChange?: (busy: boolean) => void;
  /** Thông số vừa thử ở Chạy nhanh thời gian; mỗi `id` mới điền một lần vào biểu mẫu của khu đang chọn (chưa lưu). */
  banNhap?: {id: number; thu: ThuThongSo} | null;
};

export function OrganizerPricingConfig({
  session,
  activeOrg,
  event,
  rows,
  locked = false,
  services = defaultServices,
  approvalServices = defaultApprovalServices,
  onSaved,
  onBusyChange,
  banNhap = null,
}: OrganizerPricingConfigProps) {
  const [selection, setSelection] = useState(() => resolveSelection(rows, null));
  const [values, setValues] = useState<PricingFormValues>(() =>
    buildFormValues(findRow(rows, resolveSelection(rows, null).khuVucId)),
  );
  const [errors, setErrors] = useState<PricingFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<SaveNotice | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [mauNote, setMauNote] = useState<string | null>(null);
  // Tốc độ đổi giá nhập theo % (20), lưu dạng thập phân (0.2) trong biểu mẫu.
  const [bienDoText, setBienDoText] = useState(() => bienDoSangPhanTram(values.bienDoToiDa));
  const [cheDoMay, setCheDoMay] = useState<Map<number, CheDoDuyetKhu>>(new Map());
  const [cheDo, setCheDo] = useState<CheDoKhu>('THU_CONG');
  const [nguong, setNguong] = useState('5');
  const [lanTaiCheDo, setLanTaiCheDo] = useState(0);
  const [applyingAll, setApplyingAll] = useState(false);
  const [applyAllNote, setApplyAllNote] = useState<string | null>(null);
  // Có thay đổi chưa lưu ở khu đang chọn (ô nhập, mẫu thiết lập hoặc chế độ duyệt). Chặn làm mới nền đè lên bản nháp
  // và hỏi lại trước khi đổi suất/khu.
  const [chuaLuu, setChuaLuu] = useState(false);
  const [moNangCao, setMoNangCao] = useState(false);
  const [banNhapNote, setBanNhapNote] = useState<string | null>(null);
  const inputRefs = useRef<Partial<Record<PricingFieldKey, HTMLInputElement | null>>>({});

  // Số liệu được làm mới nền mỗi vài giây tạo mảng `rows` mới; chỉ nạp lại chế độ duyệt khi tập khu thật sự đổi.
  const khuIdsKey = rows.map((r) => r.khu_vuc_id).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const khuIds = useMemo(() => rows.map((r) => r.khu_vuc_id), [khuIdsKey]);
  useEffect(() => {
    let huy = false;
    Promise.resolve()
      .then(() => approvalServices.layCheDoDuyet(khuIds))
      .then((kq) => {
        if (!huy) setCheDoMay(kq.theoKhu);
      })
      .catch(() => {
        if (!huy) setCheDoMay(new Map());
      });
    return () => {
      huy = true;
    };
  }, [approvalServices, khuIds, lanTaiCheDo]);

  // Chế độ hiển thị theo khu đang chọn: Tắt (quy tắc có nhưng tắt), tự tay duyệt, hoặc tự duyệt kèm ngưỡng.
  // Không ghi đè khi BTC đang sửa dở (chuaLuu): làm mới nền mỗi 5 giây từng đặt lại lựa chọn về giá trị máy chủ.
  useEffect(() => {
    if (chuaLuu) return;
    const row = findRow(rows, selection.khuVucId);
    const may = selection.khuVucId !== null ? cheDoMay.get(selection.khuVucId) : undefined;
    if (row && row.co_quy_tac === true && row.kich_hoat === false) setCheDo('TAT');
    else if (may?.cheDo === 'TU_DONG') setCheDo('TU_DONG');
    else setCheDo('THU_CONG');
    setNguong(may?.nguongPhanTram !== null && may?.nguongPhanTram !== undefined ? String(may.nguongPhanTram) : '5');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection.khuVucId, cheDoMay, rows, chuaLuu]);

  const suatList = useMemo(() => groupBySuat(rows), [rows]);
  const nhanSuat = useMemo(() => nhanCacSuatDien(rows), [rows]);
  const khuList = suatList.find((s) => s.suatDienId === selection.suatDienId)?.khuVuc ?? [];

  // Số liệu được làm mới: giữ lựa chọn nếu còn hợp lệ, nếu không chuyển sang mục đầu và nạp lại.
  useEffect(() => {
    const next = resolveSelection(rows, selection);
    if (next.suatDienId !== selection.suatDienId || next.khuVucId !== selection.khuVucId) {
      setSelection(next);
      loadKhu(next.khuVucId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  function loadKhu(khuVucId: number | null) {
    setChuaLuu(false);
    setBanNhapNote(null);
    setMauNote(null);
    setValues(buildFormValues(findRow(rows, khuVucId)));
    setErrors({});
    setNotice(null);
    setFailure(null);
  }

  // Điền thông số thử vào khu đang chọn, đúng một lần cho mỗi lần bấm "Dùng thông số này". Không lưu.
  const banNhapDaDung = useRef<number | null>(null);
  useEffect(() => {
    if (!banNhap || banNhapDaDung.current === banNhap.id) return;
    banNhapDaDung.current = banNhap.id;
    const moi = dienThongSoThuVaoForm(values, banNhap.thu) as PricingFormValues;
    setValues(moi);
    setBienDoText(bienDoSangPhanTram(moi.bienDoToiDa));
    setChuaLuu(true);
    setMoNangCao(true);
    setErrors({});
    setNotice(null);
    setFailure(null);
    setBanNhapNote('Đã điền thông số vừa thử vào khu đang chọn. Kiểm tra lại rồi bấm Lưu cấu hình để áp dụng; chưa lưu thì giá thật không đổi.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banNhap]);

  function chapNhanBoThayDoi(): boolean {
    if (!chuaLuu) return true;
    if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true;
    return window.confirm('Bạn có thay đổi chưa lưu ở khu này. Chuyển sang mục khác sẽ bỏ các thay đổi đó. Tiếp tục?');
  }

  // Đóng hoặc tải lại trang khi còn bản nháp: để trình duyệt hỏi lại.
  useEffect(() => {
    if (!chuaLuu || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
    const chan = (ev: BeforeUnloadEvent) => {
      ev.preventDefault();
      ev.returnValue = '';
    };
    window.addEventListener('beforeunload', chan);
    return () => window.removeEventListener('beforeunload', chan);
  }, [chuaLuu]);

  function handleSuatChange(e: React.ChangeEvent<HTMLSelectElement>) {
    if (!chapNhanBoThayDoi()) return;
    const next = resolveSelection(rows, {suatDienId: Number(e.target.value), khuVucId: null});
    setSelection(next);
    loadKhu(next.khuVucId);
  }

  function handleKhuChange(e: React.ChangeEvent<HTMLSelectElement>) {
    if (!chapNhanBoThayDoi()) return;
    const khuVucId = Number(e.target.value);
    setSelection((s) => ({...s, khuVucId}));
    loadKhu(khuVucId);
  }

  // Giá trị biểu mẫu đổi từ bên ngoài (chọn khu, bộ mẫu): đồng bộ ô phần trăm, không ghi đè khi BTC đang gõ dở.
  useEffect(() => {
    const dangGo = phanTramSangBienDo(bienDoText);
    const dangLuu = Number(String(values.bienDoToiDa).trim().replace(',', '.'));
    if (dangGo === null || Math.abs(Number(dangGo) - dangLuu) > 1e-9) setBienDoText(bienDoSangPhanTram(values.bienDoToiDa));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values.bienDoToiDa]);

  function handleBienDoChange(raw: string) {
    setBienDoText(raw);
    const dec = phanTramSangBienDo(raw);
    handleFieldChange('bienDoToiDa', dec ?? raw);
  }

  function handleFieldChange(key: PricingFieldKey, raw: string | boolean) {
    setChuaLuu(true);
    setValues((v) => ({...v, [key]: raw}));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const {[key]: _removed, ...rest} = prev;
      return rest;
    });
  }

  function giaGocHienTai(): number | null {
    const n = Number(String(values.giaGoc).trim().replace(',', '.'));
    if (Number.isFinite(n) && n > 0) return n;
    const g = findRow(rows, selection.khuVucId)?.gia_hien_hanh;
    return typeof g === 'number' && g > 0 ? g : null;
  }

  function handleMau(ma: string) {
    const mau = tinhMauThietLap(ma, giaGocHienTai());
    if (!mau) {
      setMauNote('Chưa có giá gốc để tính mẫu. Nhập giá gốc trước.');
      return;
    }
    setValues(mau);
    setChuaLuu(true);
    setErrors({});
    setNotice(null);
    setFailure(null);
    setMauNote(moTaMauDaDien(ma, mau));
  }

  const khuChuaCauHinh = rows.filter((r) => r.co_quy_tac !== true && typeof r.gia_hien_hanh === 'number' && r.gia_hien_hanh > 0);

  /** Áp một mẫu cho mọi khu chưa có quy tắc, mỗi khu lấy giá hiện hành làm giá gốc. Khu đã cấu hình không bị đụng tới. */
  async function handleApplyAll(ma: string) {
    if (applyingAll || saving || locked || session.busy) return;
    setApplyingAll(true);
    setApplyAllNote(null);
    onBusyChange?.(true);
    let ok = 0;
    const loi: string[] = [];
    for (const r of khuChuaCauHinh) {
      const mau = tinhMauThietLap(ma, r.gia_hien_hanh);
      const check = mau ? validatePricingForm(mau) : null;
      if (!mau || !check || !check.ok) {
        loi.push(r.ten_khu_vuc ?? r.ma_khu_vuc ?? `Khu #${r.khu_vuc_id}`);
        continue;
      }
      try {
        const res = await services.luuCauHinhGia(r.khu_vuc_id, check.params);
        if (res.ok === false) loi.push(r.ten_khu_vuc ?? r.ma_khu_vuc ?? `Khu #${r.khu_vuc_id}`);
        else ok += 1;
      } catch {
        loi.push(r.ten_khu_vuc ?? r.ma_khu_vuc ?? `Khu #${r.khu_vuc_id}`);
      }
    }
    onBusyChange?.(false);
    setApplyingAll(false);
    setApplyAllNote(
      `Đã cấu hình ${ok} khu${loi.length > 0 ? `; không áp được cho: ${loi.join(', ')}` : ''}. Giá khán giả chưa đổi; máy chủ bắt đầu đề xuất trong vòng một phút.`,
    );
    onSaved?.();
  }

  function chonCheDo(c: CheDoKhu) {
    setCheDo(c);
    setChuaLuu(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || locked) return;
    if (session.busy) {
      // Thao tác khác đang chạy: không đụng tới khóa của chúng.
      setFailure('Đang có thao tác khác đang chạy. Vui lòng đợi hoàn tất.');
      return;
    }
    setNotice(null);
    setFailure(null);
    const bienDo = Number(String(values.bienDoToiDa).trim().replace(',', '.'));
    const kiemNguong = cheDo === 'TU_DONG' ? kiemTraNguong(nguong, nguongToiDa(Number.isFinite(bienDo) ? bienDo : null)) : null;
    if (kiemNguong && 'loi' in kiemNguong) {
      setFailure(kiemNguong.loi);
      return;
    }
    setSaving(true);
    onBusyChange?.(true);
    const outcome = await saveConfig(session, services, {
      activeOrg,
      event,
      khuVucId: selection.khuVucId,
      formValues: {...values, trangThaiKichHoat: cheDo !== 'TAT'},
    });
    // stale: phiên đã đổi, không ghi đè màn hình mới và không nhả khóa phiên mới.
    if (outcome.status === 'stale') return;
    setSaving(false);
    if (outcome.status === 'busy') {
      // Khóa thuộc thao tác khác: không gọi onBusyChange(false).
      setFailure('Đang có thao tác khác đang chạy. Vui lòng đợi hoàn tất.');
      return;
    }
    onBusyChange?.(false);
    // Kiểm tra biểu mẫu/quyền không chiếm khóa phiên nhưng đã báo true ở trên, nên nhả ở đây là đúng.
    switch (outcome.status) {
      case 'invalid':
        setErrors(outcome.errors);
        // Ô lỗi nằm trong mục "Tùy chỉnh nâng cao" đang thu gọn thì mở ra để BTC thấy thông báo.
        if (Object.keys(outcome.errors).some((k) => !['giaGoc', 'giaSan', 'giaTran'].includes(k))) setMoNangCao(true);
        setTimeout(() => inputRefs.current[outcome.firstInvalidField]?.focus(), 0);
        break;
      case 'saved': {
        setChuaLuu(false);
        setBanNhapNote(null);
        setErrors({});
        setNotice(outcome.notice);
        // Chế độ duyệt đi sau khi lưu quy tắc (cần quy tắc tồn tại và đang bật để tự duyệt).
        const truoc = selection.khuVucId !== null ? cheDoMay.get(selection.khuVucId)?.cheDo : undefined;
        if (selection.khuVucId !== null && (cheDo === 'TU_DONG' || truoc === 'TU_DONG')) {
          try {
            await approvalServices.datCheDoDuyet(
              selection.khuVucId,
              cheDo === 'TU_DONG' ? 'TU_DONG' : 'THU_CONG',
              cheDo === 'TU_DONG' && kiemNguong && 'nguong' in kiemNguong ? kiemNguong.nguong : null,
            );
          } catch (e) {
            setFailure(`Đã lưu khung giá nhưng chưa đổi được chế độ duyệt: ${moTaLoiCheDoDuyet(e)}`);
          }
        }
        setLanTaiCheDo((n) => n + 1);
        onSaved?.();
        break;
      }
      case 'rejected':
        setFailure(
          outcome.loi === 'KHU_VUC_KHONG_TON_TAI'
            ? 'Khu vực không còn tồn tại.'
            : `Cấu hình giá không hợp lệ${outcome.truong ? ` (${outcome.truong})` : ''}.`,
        );
        break;
      case 'error':
        setFailure(outcome.error.message);
        break;
      case 'forbidden':
        setFailure('Bạn không có quyền cấu hình giá cho sự kiện này.');
        break;
      case 'no_selection':
        setFailure('Chọn suất diễn và khu vực trước khi lưu.');
        break;
      default:
        break;
    }
  }

  const disabled = saving || locked || applyingAll;

  const bienDoSo = Number(String(values.bienDoToiDa).trim().replace(',', '.'));
  const khongGioiHan = Number.isFinite(bienDoSo) && bienDoSo >= 1;
  const tomTat = tomTatKhungGia({
    giaGoc: Number(String(values.giaGoc).trim().replace(',', '.')),
    giaSan: Number(String(values.giaSan).trim().replace(',', '.')),
    giaTran: Number(String(values.giaTran).trim().replace(',', '.')),
    bienDo: Number.isFinite(bienDoSo) ? bienDoSo : null,
    trongSo: {
      lapDay: Number(String(values.trongSoLapDay).trim().replace(',', '.')),
      tocDo: Number(String(values.trongSoTocDoBan).trim().replace(',', '.')),
    },
  });

  const NHAN_HIEN_THI: Partial<Record<PricingFieldKey, string>> = {
    giaSan: 'Giá thấp nhất bạn chấp nhận bán (sàn)',
    giaTran: 'Giá cao nhất (trần)',
  };

  function renderField(f: (typeof PRICING_FIELDS)[number]) {
          const id = `pricing-${f.key}`;
          const errId = `${id}-error`;
          const error = errors[f.key];
          return (
            <div className="org-pricing-field" key={f.key}>
              <label className="org-label" htmlFor={id}>
                {NHAN_HIEN_THI[f.key] ?? f.label}
              </label>
              <input
                id={id}
                ref={(el) => {
                  inputRefs.current[f.key] = el;
                }}
                className="org-input org-pricing-num"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={values[f.key]}
                onChange={(e) => handleFieldChange(f.key, e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errId : undefined}
                disabled={disabled}
              />
              {error && (
                <p id={errId} className="org-field-error" role="alert">
                  {error}
                </p>
              )}
            </div>
          );
  }


  if (rows.length === 0) return null;

  return (
    <form className="org-pricing-config" onSubmit={handleSubmit} noValidate aria-busy={saving}>
      <div className="org-pricing-config-selectors">
        <div className="org-pricing-field">
          <label className="org-label" htmlFor="pricing-suat">
            Suất diễn
          </label>
          <select
            id="pricing-suat"
            className="org-select"
            value={selection.suatDienId ?? ''}
            onChange={handleSuatChange}
            disabled={disabled}
          >
            {suatList.map((s) => (
              <option key={s.suatDienId} value={s.suatDienId}>
                {nhanSuat.get(s.suatDienId)?.nhan ?? 'Suất diễn'}
              </option>
            ))}
          </select>
        </div>
        <div className="org-pricing-field">
          <label className="org-label" htmlFor="pricing-khu">
            Khu vực
          </label>
          <select
            id="pricing-khu"
            className="org-select"
            value={selection.khuVucId ?? ''}
            onChange={handleKhuChange}
            disabled={disabled}
          >
            {khuList.map((k) => (
              <option key={k.khu_vuc_id} value={k.khu_vuc_id}>
                {k.ten_khu_vuc ?? k.ma_khu_vuc ?? `Khu #${k.khu_vuc_id}`}
                {k.co_quy_tac === true ? '' : ' (chưa có quy tắc)'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="org-pricing-hint">
        Giá hiện hành:{' '}
        <strong className="org-pricing-num">
          {(() => {
            const g = findRow(rows, selection.khuVucId)?.gia_hien_hanh;
            return typeof g === 'number' ? moneyFormatter.format(g) : '—';
          })()}
        </strong>
        . Lưu cấu hình không tự áp giá mới cho khán giả.
      </p>

      <div className="org-pricing-grid">
        {PRICING_FIELDS.filter((f) => ['giaGoc', 'giaSan', 'giaTran'].includes(f.key)).map(renderField)}
      </div>

      {tomTat && (
        <div className={`org-pricing-summary${tomTat.hepHon ? ' is-narrow' : ''}`} role="status" data-od-id="pricing-khung-tom-tat">
          <p>{tomTat.khung}</p>
          {tomTat.tocDo && <p>{tomTat.tocDo}</p>}
        </div>
      )}

      <details className="org-pricing-advanced org-preset-details">
        <summary>Thiết lập nhanh theo giá gốc (tùy chọn)</summary>
        <fieldset className="org-preset" disabled={disabled}>
        <legend className="org-preset-legend">Điền sẵn sàn, trần và tốc độ đổi giá</legend>
        <div className="org-preset-options">
          {MAU_THIET_LAP.map((m) => (
            <button key={m.ma} type="button" className="org-btn org-btn-secondary org-preset-btn" onClick={() => handleMau(m.ma)}>
              <strong>{m.nhan}</strong>
              <span className="org-preset-sub">{m.moTa}</span>
            </button>
          ))}
        </div>
        {mauNote && (
          <p className="org-pricing-hint" role="status">
            {mauNote}
          </p>
        )}
        {khuChuaCauHinh.length > 0 && (
          <div className="org-preset-all">
            <span className="org-pricing-hint">
              {khuChuaCauHinh.length} khu chưa bật định giá động. Áp mẫu cho tất cả các khu này (mỗi khu lấy giá hiện hành làm giá
              gốc):
            </span>
            <div className="org-preset-options">
              {MAU_THIET_LAP.map((m) => (
                <button key={m.ma} type="button" className="org-btn org-btn-secondary" onClick={() => handleApplyAll(m.ma)}>
                  {applyingAll ? 'Đang áp…' : `${m.nhan} cho mọi khu`}
                </button>
              ))}
            </div>
          </div>
        )}
        {applyAllNote && (
          <p className="org-pricing-hint" role="status">
            {applyAllNote}
          </p>
        )}
        </fieldset>
      </details>


      <details className="org-pricing-advanced" open={moNangCao} onToggle={(e) => setMoNangCao((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>Tùy chỉnh nâng cao (tốc độ đổi giá, bước giá, ngưỡng lấp đầy, trọng số)</summary>
        <div className="org-pricing-grid">
          <div className="org-pricing-field" key="bienDoToiDa">
            <label className="org-label" htmlFor="pricing-bienDoToiDa">
              Tốc độ đổi giá tối đa mỗi lần (%)
            </label>
            <input
              id="pricing-bienDoToiDa"
              name="bienDoToiDaPhanTram"
              ref={(el) => {
                inputRefs.current.bienDoToiDa = el;
              }}
              className="org-input org-pricing-num"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={bienDoText}
              onChange={(e) => handleBienDoChange(e.target.value)}
              aria-invalid={errors.bienDoToiDa ? true : undefined}
              aria-describedby={errors.bienDoToiDa ? 'pricing-bienDoToiDa-error' : 'pricing-bienDoToiDa-hint'}
              disabled={disabled}
            />
            <label className="org-mode-option" htmlFor="pricing-khong-gioi-han">
              <input
                id="pricing-khong-gioi-han"
                name="khongGioiHanTocDo"
                type="checkbox"
                checked={khongGioiHan}
                onChange={(e) => handleBienDoChange(e.target.checked ? '100' : '20')}
                disabled={disabled}
              />
              <span>Không giới hạn tốc độ (100%)</span>
            </label>
            <p id="pricing-bienDoToiDa-hint" className="org-pricing-hint">
              Mỗi chu kỳ giá không được đổi quá mức này so với giá đang bán. Mặc định 20%.
            </p>
            {errors.bienDoToiDa && (
              <p id="pricing-bienDoToiDa-error" className="org-field-error" role="alert">
                {errors.bienDoToiDa}
              </p>
            )}
          </div>
          {PRICING_FIELDS.filter((f) => !['giaGoc', 'giaSan', 'giaTran', 'bienDoToiDa'].includes(f.key)).map(renderField)}
        </div>
      </details>

      <fieldset className="org-mode" disabled={disabled}>
        <legend className="org-mode-legend">Giá của khu này</legend>
        <label className="org-mode-option" htmlFor="pricing-che-do-tat">
          <input id="pricing-che-do-tat" type="radio" name="pricing-che-do" checked={cheDo === 'TAT'} onChange={() => chonCheDo('TAT')} />
          <span>
            <strong>Giữ giá cố định</strong>
            <span className="org-mode-sub">Tắt định giá động: hệ thống không đề xuất gì cho khu này.</span>
          </span>
        </label>
        <label className="org-mode-option" htmlFor="pricing-che-do-thu-cong">
          <input id="pricing-che-do-thu-cong" type="radio" name="pricing-che-do" checked={cheDo === 'THU_CONG'} onChange={() => chonCheDo('THU_CONG')} />
          <span>
            <strong>Hệ thống đề xuất, tôi duyệt</strong>
            <span className="org-mode-sub">Mặc định. Giá chỉ đổi khi bạn bấm Duyệt.</span>
          </span>
        </label>
        <label className="org-mode-option" htmlFor="pricing-che-do-tu-dong">
          <input id="pricing-che-do-tu-dong" type="radio" name="pricing-che-do" checked={cheDo === 'TU_DONG'} onChange={() => chonCheDo('TU_DONG')} />
          <span>
            <strong>Tự duyệt khi mức đổi nhỏ</strong>
            <span className="org-mode-sub">
              Đề xuất đổi không quá ngưỡng được máy chủ tự áp ngay khi xuất hiện (kể cả khi không ai mở trang này); lớn hơn thì chờ bạn duyệt. Vẫn qua bước kiểm tra giá an toàn của hệ thống và
              ghi nhật ký có tên bạn.
            </span>
          </span>
        </label>
        {cheDo === 'TU_DONG' && (
          <div className="org-mode-threshold">
            <label htmlFor="pricing-nguong-tu-duyet">Tự duyệt nếu mức đổi không quá (%)</label>
            <input
              id="pricing-nguong-tu-duyet"
              className="org-input org-mode-input"
              inputMode="decimal"
              value={nguong}
              onChange={(e) => {
                setNguong(e.target.value);
                setChuaLuu(true);
              }}
            />
          </div>
        )}
      </fieldset>

      {banNhapNote && (
        <p className="org-pricing-hint" role="status" data-od-id="pricing-ban-nhap">
          {banNhapNote}
        </p>
      )}

      <div className="org-pricing-actions">
        {chuaLuu && !saving && (
          <p className="org-pricing-hint org-pricing-unsaved" role="status" data-od-id="pricing-chua-luu">
            Có thay đổi chưa lưu ở khu này.
          </p>
        )}
        <button type="submit" className="org-btn org-btn-primary" disabled={disabled}>
          {saving ? (
            <>
              <IconSpinner size={15} />
              <span>Đang lưu…</span>
            </>
          ) : (
            <>
              <IconSave size={15} />
              <span>Lưu cấu hình</span>
            </>
          )}
        </button>
      </div>

      <div className="org-pricing-feedback" aria-live="polite">
        {failure && (
          <div className="org-alert org-alert-danger" role="alert">
            <IconAlertTriangle size={16} className="org-alert-icon" />
            <div className="org-alert-body">{failure}</div>
          </div>
        )}
        {notice && (
          <>
            <div className="org-alert org-alert-success" role="status">
              <IconCheck size={16} className="org-alert-icon" />
              <div className="org-alert-body">
                Đã lưu cấu hình. Lưu cấu hình không tự áp giá mới cho khán giả; giá chỉ đổi khi một đề xuất được duyệt.
              </div>
            </div>
            {notice.canhBaoNgoaiKhung.map((c, i) => (
              <div className="org-alert org-alert-warning" role="alert" key={i}>
                <IconAlertTriangle size={16} className="org-alert-icon" />
                <div className="org-alert-body">
                  Giá hiện hành <span className="org-pricing-num">{moneyFormatter.format(c.giaHienHanh)}</span> nằm ngoài khung{' '}
                  <span className="org-pricing-num">{moneyFormatter.format(c.giaSan)}</span> –{' '}
                  <span className="org-pricing-num">{moneyFormatter.format(c.giaTran)}</span>.
                </div>
              </div>
            ))}
            {notice.deXuatHetHieuLuc.length > 0 && (
              <div className="org-alert org-alert-info" role="status">
                <IconInfoCircle size={16} className="org-alert-icon" />
                <div className="org-alert-body">
                  {notice.deXuatHetHieuLuc.length} đề xuất chờ duyệt đã bị vô hiệu sau khi thu hẹp khung giá (mã:{' '}
                  <span className="org-pricing-num">{notice.deXuatHetHieuLuc.join(', ')}</span>).
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </form>
  );
}
