import {useEffect, useRef, useState, type FormEvent} from 'react';
import {canAccessPortal, createAuthAttemptGuard} from '../../domain/accountAccess';
import {navigatePublicRoute} from '../../domain/publicRoute';
import {DEMO_BUYER, DEMO_ORGANIZER} from '../../config/demoAccounts';
import {signInBuyer} from '../../services/buyerAuthService';
import {DemoQuickLogin} from '../site/DemoQuickLogin';
import {
  signInOrganizer,
  signUpOrganizer,
  type OrganizerSession,
} from '../../services/organizerService';
import {
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconShield,
  IconSpinner,
} from './OrganizerIcons';

type OrganizerAuthViewProps = {
  session: OrganizerSession | null;
  onChanged: () => Promise<void>;
  onLoginSuccess: () => void;
};

export function OrganizerAuthView({
  session,
  onChanged,
  onLoginSuccess,
}: OrganizerAuthViewProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [message, setMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const attemptGuard = useRef(createAuthAttemptGuard());
  const submittingRef = useRef(false);

  useEffect(() => {
    const guard = attemptGuard.current;
    return () => {
      guard.invalidate();
    };
  }, []);

  function switchMode(next: 'login' | 'signup') {
    if (busy || submittingRef.current) return;
    attemptGuard.current.invalidate();
    setMode(next);
    setMessage('');
    setIsSuccess(false);
  }

  async function dangNhapNhanh(loai: 'buyer' | 'organizer') {
    if (busy || submittingRef.current) return;
    const isCurrent = attemptGuard.current.begin();
    submittingRef.current = true;
    setBusy(true);
    setMessage('');
    setIsSuccess(false);
    try {
      if (loai === 'organizer') {
        await signInOrganizer(DEMO_ORGANIZER.email, DEMO_ORGANIZER.password);
        if (!isCurrent()) return;
        await onChanged();
        if (!isCurrent()) return;
        onLoginSuccess();
      } else {
        await signInBuyer(DEMO_BUYER.email, DEMO_BUYER.password);
        if (!isCurrent()) return;
        navigatePublicRoute('events');
      }
    } catch (error) {
      if (!isCurrent()) return;
      setMessage(error instanceof Error ? error.message : 'Không thể đăng nhập nhanh bằng tài khoản demo.');
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || submittingRef.current) return;
    const isCurrent = attemptGuard.current.begin();
    submittingRef.current = true;
    setBusy(true);
    setMessage('');
    setIsSuccess(false);
    const form = new FormData(event.currentTarget);
    const currentMode = mode;
    try {
      const email = String(form.get('email'));
      const password = String(form.get('password'));
      if (currentMode === 'login') {
        await signInOrganizer(email, password);
        if (!isCurrent()) return;
        await onChanged();
        if (!isCurrent()) return;
        onLoginSuccess();
      } else {
        const result = await signUpOrganizer(email, password);
        if (!isCurrent()) return;
        if (!result.hasSession) {
          setIsSuccess(true);
          setMessage(
            'Tài khoản đã được tạo. Vui lòng kiểm tra email để xác thực tài khoản. Sau đó cần Quản trị viên kích hoạt quyền Ban tổ chức thì mới đăng nhập được Studio; khi chưa kích hoạt, tài khoản chỉ dùng được ở trang người mua vé.',
          );
          setMode('login');
        } else {
          setIsSuccess(true);
          setMessage(
            'Tài khoản đã được tạo với vai trò Khán giả (USER). Quyền Ban tổ chức cần được Quản trị viên kích hoạt trước khi đăng nhập Studio.',
          );
          setMode('login');
        }
      }
    } catch (error) {
      if (!isCurrent()) return;
      setIsSuccess(false);
      setMessage(error instanceof Error ? error.message : 'Không thể xác thực thông tin.');
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  if (session && canAccessPortal(session.accountKind, 'ORGANIZER')) {
    return (
      <main className="org-auth-container org-auth-session-container">
        <div className="org-auth-card organizer-auth-card org-auth-session-card">
          <div className="org-auth-session-badge">
            PHIÊN LÀM VIỆC HỢP LỆ
          </div>
          <h1 className="org-auth-session-title">
            Bạn đã đăng nhập vào hệ thống
          </h1>
          <p className="org-auth-session-account">
            Tài khoản: <strong className="org-auth-session-email">{session.email}</strong>
          </p>
          <button
            type="button"
            className="org-btn org-btn-primary org-auth-session-btn"
            onClick={onLoginSuccess}
          >
            <span>Mở Studio làm việc</span>
            <IconArrowRight size={16} />
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="org-auth-container organizer-auth">
      <div className="org-auth-hero">
        <h1 className="org-auth-hero-title">
          Biến ý tưởng
          <br />
          thành sân khấu.
        </h1>

        <p className="org-auth-hero-desc">
          Công cụ thiết lập lịch diễn đa suất, sơ đồ phân khu hạng vé và xuất bản sự kiện trực tiếp lên sàn bán vé trong cùng một luồng làm việc.
        </p>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            borderLeft: '2px solid var(--org-lime)',
            paddingLeft: '16px',
            marginTop: '8px',
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#475569', fontWeight: 600}}>
            <IconCheck size={14} style={{color: 'var(--org-lime)'}} />
            <span>Quản lý đa suất diễn & phân khu đa tầng</span>
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#475569', fontWeight: 600}}>
            <IconShield size={14} style={{color: 'var(--org-lime)'}} />
            <span>An toàn thương mại: bảo vệ giá và giữ chỗ tự động</span>
          </div>
        </div>
      </div>

      <div className="org-auth-card">
        <div className="org-auth-tabs organizer-auth-tabs" role="group" aria-label="Chọn chế độ đăng nhập hoặc đăng ký Studio">
          <button
            type="button"
            aria-pressed={mode === 'login'}
            disabled={busy}
            className={`org-auth-tab-btn ${mode === 'login' ? 'is-active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Đăng nhập Studio
          </button>
          <button
            type="button"
            aria-pressed={mode === 'signup'}
            disabled={busy}
            className={`org-auth-tab-btn ${mode === 'signup' ? 'is-active' : ''}`}
            onClick={() => switchMode('signup')}
          >
            Đăng ký tài khoản
          </button>
        </div>

        <form className="org-auth-form" onSubmit={submit}>
          <label className="org-label">
            <span>
              Email đăng nhập <span className="org-label-required">*</span>
            </span>
            <input
              className="org-input"
              name="email"
              type="email"
              required
              placeholder="banto-chuc@example.com"
              autoComplete="email"
            />
          </label>

          <label className="org-label">
            <span>
              Mật khẩu <span className="org-label-required">*</span>
            </span>
            <input
              className="org-input"
              name="password"
              type="password"
              required
              minLength={6}
              placeholder="Tối thiểu 6 ký tự"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            <span className="org-label-hint">Tối thiểu 6 ký tự để bảo mật tài khoản.</span>
          </label>

          {mode === 'signup' && (
            <div className="org-alert org-alert-warning" role="note">
              <IconAlertTriangle className="org-alert-icon" size={18} />
              <div className="org-alert-body">
                <strong>Lưu ý cấp quyền:</strong> Nhằm bảo đảm an toàn cho các sự kiện thương mại, tài khoản tạo mới mặc định có vai trò Khán giả. Quyền Ban tổ chức cần được Quản trị viên kích hoạt; khi chưa kích hoạt, bạn không đăng nhập được Studio.
              </div>
            </div>
          )}

          {message && (
            <div
              className={`org-alert ${isSuccess ? 'org-alert-success' : 'org-alert-danger'} organizer-message`}
              role={isSuccess ? 'status' : 'alert'}
              aria-live={isSuccess ? 'polite' : 'assertive'}
            >
              {isSuccess ? (
                <IconCheck className="org-alert-icon" size={18} />
              ) : (
                <IconAlertTriangle className="org-alert-icon" size={18} />
              )}
              <div className="org-alert-body">{message}</div>
            </div>
          )}

          <button
            type="submit"
            className="org-btn org-btn-primary organizer-primary"
            disabled={busy}
            style={{width: '100%', marginTop: '6px'}}
          >
            {busy ? (
              <>
                <IconSpinner size={16} />
                <span>Đang xử lý…</span>
              </>
            ) : mode === 'login' ? (
              <span>Đăng nhập vào Studio</span>
            ) : (
              <span>Tạo tài khoản Ban tổ chức</span>
            )}
          </button>

          <div className="org-auth-footer-note">
            Quyền xem và cập nhật sự kiện được phân tách an toàn theo từng tổ chức bằng Postgres Row Level Security.
          </div>
        </form>
        {mode === 'login' && (
          <DemoQuickLogin busy={busy} onBuyer={() => void dangNhapNhanh('buyer')} onOrganizer={() => void dangNhapNhanh('organizer')} />
        )}
      </div>
    </main>
  );
}
