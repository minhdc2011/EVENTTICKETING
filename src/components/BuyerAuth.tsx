import {useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent} from 'react';
import {canAccessPortal, createAuthAttemptGuard} from '../domain/accountAccess';
import {buildPublicPath, navigatePublicRoute} from '../domain/publicRoute';
import {
  refreshBuyerSession,
  signInBuyer,
  signOutBuyer,
  signUpBuyer,
  subscribeBuyerAuth,
  type BuyerSession,
} from '../services/buyerAuthService';
import {IconBuilding, IconEye, IconEyeOff, IconUser} from './common/Icons';
import {BUYER_RETURN_TO_KEY} from './event-template/PurchaseAccessGate';
import {GlobalHeader} from './site/GlobalHeader';
import {DemoQuickLogin} from './site/DemoQuickLogin';
import {MyTickets} from './site/MyTickets';
import {DEMO_BUYER, DEMO_ORGANIZER} from '../config/demoAccounts';
import {signInOrganizer} from '../services/organizerService';
import './site/auth.css';
import './site/my-tickets.css';

const SAFE_EVENT_RETURN_RE = /^events\/[a-z0-9._-]+(?:\/shows\/[a-z0-9._-]+)?(?:#seating-section)?$/i;

function readBuyerReturnTarget(): string | null {
  try {
    const raw = window.sessionStorage.getItem(BUYER_RETURN_TO_KEY);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (trimmed.includes('..')) return null;
    return SAFE_EVENT_RETURN_RE.test(trimmed) ? trimmed : null;
  } catch {
    return null;
  }
}

function consumeBuyerReturnTarget(): string {
  const target = readBuyerReturnTarget();
  try {
    window.sessionStorage.removeItem(BUYER_RETURN_TO_KEY);
  } catch {
    // sessionStorage bị chặn: bỏ qua khi dọn khóa quay lại.
  }
  return target ?? 'events';
}

const onSpaNav = (target: string) => (e: MouseEvent) => {
  if (!e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    navigatePublicRoute(target);
  }
};

const ACCOUNT_KIND_LABELS: Record<string, string> = {
  ADMIN: 'Quản trị viên hệ thống',
};

export function BuyerAuth({page}: {page?: string}) {
  const [session, setSession] = useState<BuyerSession | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>(page === 'register' ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{type: 'error' | 'success'; text: string} | null>(null);

  const attemptGuard = useRef(createAuthAttemptGuard());
  const submittingRef = useRef(false);
  const loginTabRef = useRef<HTMLButtonElement>(null);
  const registerTabRef = useRef<HTMLButtonElement>(null);
  const isBuyerSession = Boolean(session && canAccessPortal(session.accountKind, 'BUYER'));
  const activeSession = isBuyerSession ? session : null;
  const pendingReturnTarget = activeSession ? readBuyerReturnTarget() : null;

  useEffect(() => {
    document.title = activeSession
      ? 'Tài khoản của tôi | EventTicketing'
      : mode === 'register'
      ? 'Đăng ký tài khoản người mua vé | EventTicketing'
      : 'Đăng nhập tài khoản người mua vé | EventTicketing';
  }, [mode, activeSession]);

  useEffect(() => {
    if (submittingRef.current) return;
    if (page === 'register') setMode('register');
    if (page === 'login') setMode('login');
  }, [page]);

  useEffect(() => {
    const guard = attemptGuard.current;
    const unsub = subscribeBuyerAuth(setSession);
    return () => {
      guard.invalidate();
      unsub();
    };
  }, []);

  function switchMode(next: 'login' | 'register') {
    if (busy || submittingRef.current) return;
    attemptGuard.current.invalidate();
    setMode(next);
    setMessage(null);
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const order: Array<'login' | 'register'> = ['login', 'register'];
    const index = order.indexOf(mode);
    let next: 'login' | 'register' | null = null;
    if (e.key === 'ArrowRight') next = order[(index + 1) % order.length];
    else if (e.key === 'ArrowLeft') next = order[(index - 1 + order.length) % order.length];
    else if (e.key === 'Home') next = order[0];
    else if (e.key === 'End') next = order[order.length - 1];
    if (!next) return;
    e.preventDefault();
    if (busy || submittingRef.current) return;
    switchMode(next);
    (next === 'login' ? loginTabRef : registerTabRef).current?.focus();
  }

  async function dangNhapNhanh(loai: 'buyer' | 'organizer') {
    if (busy || submittingRef.current) return;
    setMessage(null);
    const isCurrent = attemptGuard.current.begin();
    submittingRef.current = true;
    setBusy(true);
    try {
      if (loai === 'buyer') {
        await signInBuyer(DEMO_BUYER.email, DEMO_BUYER.password);
        if (!isCurrent()) return;
        await refreshBuyerSession();
        if (!isCurrent()) return;
        setMessage({type: 'success', text: 'Đăng nhập nhanh (người dùng demo) thành công! Đang chuyển hướng…'});
        setTimeout(() => {
          if (isCurrent()) navigatePublicRoute(consumeBuyerReturnTarget());
        }, 600);
      } else {
        await signInOrganizer(DEMO_ORGANIZER.email, DEMO_ORGANIZER.password);
        if (!isCurrent()) return;
        setMessage({type: 'success', text: 'Đăng nhập nhanh (Ban tổ chức demo) thành công! Đang mở cổng Ban tổ chức…'});
        setTimeout(() => {
          if (isCurrent()) navigatePublicRoute('organizer/dashboard');
        }, 600);
      }
    } catch (error) {
      if (!isCurrent()) return;
      setMessage({type: 'error', text: error instanceof Error ? error.message : 'Không thể đăng nhập nhanh bằng tài khoản demo.'});
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || submittingRef.current) return;
    setMessage(null);

    if (mode === 'register' && password !== confirmPassword) {
      setMessage({type: 'error', text: 'Mật khẩu xác nhận không khớp.'});
      return;
    }

    if (password.length < 6) {
      setMessage({type: 'error', text: 'Mật khẩu phải có tối thiểu 6 ký tự.'});
      return;
    }

    const isCurrent = attemptGuard.current.begin();
    submittingRef.current = true;
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInBuyer(email, password);
        if (!isCurrent()) return;
        await refreshBuyerSession();
        if (!isCurrent()) return;
        const hasReturnTarget = Boolean(readBuyerReturnTarget());
        setMessage({
          type: 'success',
          text: hasReturnTarget
            ? 'Đăng nhập thành công! Đang quay lại sự kiện đang chọn vé…'
            : 'Đăng nhập thành công! Đang chuyển về trang sự kiện…',
        });
        setTimeout(() => {
          if (isCurrent()) navigatePublicRoute(consumeBuyerReturnTarget());
        }, 600);
      } else {
        const result = await signUpBuyer(email, password, fullName);
        if (!isCurrent()) return;
        if (result.session) {
          await refreshBuyerSession();
          if (!isCurrent()) return;
          const hasReturnTarget = Boolean(readBuyerReturnTarget());
          setMessage({
            type: 'success',
            text: hasReturnTarget
              ? 'Đăng ký tài khoản thành công! Đang quay lại sự kiện…'
              : 'Đăng ký tài khoản thành công! Đang chuyển hướng…',
          });
          setTimeout(() => {
            if (isCurrent()) navigatePublicRoute(consumeBuyerReturnTarget());
          }, 800);
        } else if (result.requiresEmailConfirmation) {
          setMessage({
            type: 'success',
            text: 'Tài khoản đã được tạo! Vui lòng kiểm tra hộp thư email để kích hoạt tài khoản trước khi đăng nhập.',
          });
          setMode('login');
        } else {
          setMessage({type: 'success', text: 'Đăng ký tài khoản thành công! Vui lòng đăng nhập.'});
          setMode('login');
        }
      }
    } catch (err) {
      if (isCurrent()) {
        setMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Không thể xác thực. Vui lòng thử lại.',
        });
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (busy || submittingRef.current) return;
    attemptGuard.current.invalidate();
    submittingRef.current = true;
    setBusy(true);
    try {
      await signOutBuyer();
      setSession(null);
      void refreshBuyerSession();
      setMessage({type: 'success', text: 'Đã đăng xuất thành công.'});
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể đăng xuất.',
      });
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  const messageBox = message && (
    <div
      className={`et-auth__message et-auth__message--${message.type}`}
      role={message.type === 'error' ? 'alert' : 'status'}
      aria-live={message.type === 'error' ? 'assertive' : 'polite'}
    >
      {message.text}
    </div>
  );

  return (
    <div className="et-site et-auth-page">
      <GlobalHeader session={activeSession} onSignOut={handleSignOut} />

      <main className={activeSession ? 'et-auth__main et-auth__main--account' : 'et-auth__main'}>
        {activeSession && session ? (
          <>
          <section className="et-auth__card" aria-labelledby="account-title">
            <div className="et-auth__profile-head">
              <div className="et-auth__avatar" aria-hidden="true">
                <IconUser size={28} />
              </div>
              <div>
                <p className="et-auth__kicker">Tài khoản của tôi</p>
                <h1 id="account-title" className="et-auth__title">
                  {session.fullName || session.email.split('@')[0]}
                </h1>
              </div>
            </div>

            <dl className="et-auth__profile-list">
              <div>
                <dt>Email</dt>
                <dd>{session.email}</dd>
              </div>
              {session.fullName && (
                <div>
                  <dt>Họ và tên</dt>
                  <dd>{session.fullName}</dd>
                </div>
              )}
              <div>
                <dt>Loại tài khoản</dt>
                <dd>
                  <span className="et-auth__tag">
                    {ACCOUNT_KIND_LABELS[session.accountKind ?? ''] ?? 'Khán giả / Người mua vé'}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>
                  <span className="et-auth__tag et-auth__tag--ok">Đang hoạt động</span>
                </dd>
              </div>
            </dl>

            {messageBox}

            <div className="et-auth__actions">
              {pendingReturnTarget ? (
                <button
                  type="button"
                  className="et-auth__btn et-auth__btn--primary"
                  onClick={() => navigatePublicRoute(consumeBuyerReturnTarget())}
                >
                  Quay lại chọn vé
                </button>
              ) : null}
              <button
                type="button"
                className={pendingReturnTarget ? 'et-auth__btn et-auth__btn--secondary' : 'et-auth__btn et-auth__btn--primary'}
                onClick={() => navigatePublicRoute('events')}
              >
                Khám phá sự kiện
              </button>
              <button
                type="button"
                className="et-auth__btn et-auth__btn--secondary"
                onClick={handleSignOut}
                disabled={busy}
              >
                {busy ? 'Đang xử lý…' : 'Đăng xuất'}
              </button>
            </div>

            <div className="et-auth__aside-link">
              <span>
                <IconBuilding size={16} /> Bạn là đơn vị tổ chức sự kiện?
              </span>
              <a href={buildPublicPath(window.location.pathname, 'organizer/login')} onClick={onSpaNav('organizer/login')}>
                Đăng nhập cổng Ban tổ chức →
              </a>
            </div>
          </section>
            <MyTickets userId={session.userId} />
        </>
        ) : (
          <section className="et-auth__card" aria-labelledby="auth-title">
            <div className="et-auth__tabs" role="tablist" aria-label="Chọn chế độ đăng nhập hoặc đăng ký" onKeyDown={handleTabKeyDown}>
              <button
                type="button"
                role="tab"
                id="auth-tab-login"
                ref={loginTabRef}
                aria-selected={mode === 'login'}
                aria-controls="auth-panel"
                tabIndex={mode === 'login' ? 0 : -1}
                disabled={busy}
                className={mode === 'login' ? 'is-active' : ''}
                onClick={() => switchMode('login')}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                role="tab"
                id="auth-tab-register"
                ref={registerTabRef}
                aria-selected={mode === 'register'}
                aria-controls="auth-panel"
                tabIndex={mode === 'register' ? 0 : -1}
                disabled={busy}
                className={mode === 'register' ? 'is-active' : ''}
                onClick={() => switchMode('register')}
              >
                Đăng ký
              </button>
            </div>

            <div id="auth-panel" role="tabpanel" aria-labelledby={`auth-tab-${mode}`}>
              <h1 id="auth-title" className="et-auth__title">
                {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </h1>
              <p className="et-auth__sub">
                {mode === 'login'
                  ? 'Đăng nhập để quản lý phiên và khám phá các sự kiện công khai.'
                  : 'Tạo tài khoản khán giả để theo dõi thông tin sự kiện.'}
              </p>

              <form onSubmit={handleSubmit} className="et-auth__form" noValidate={false}>
                {mode === 'register' && (
                  <label className="et-auth__field">
                    <span>Họ và tên (không bắt buộc)</span>
                    <input
                      name="fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      autoComplete="name"
                    />
                  </label>
                )}

                <label className="et-auth__field">
                  <span>Email</span>
                  <input
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ban@vidu.com"
                    required
                    autoComplete="email"
                  />
                </label>

                <label className="et-auth__field">
                  <span>Mật khẩu</span>
                  <div className="et-auth__password">
                    <input
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      required
                      minLength={6}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    />
                    <button
                      type="button"
                      className="et-auth__toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                    </button>
                  </div>
                </label>

                {mode === 'register' && (
                  <label className="et-auth__field">
                    <span>Xác nhận mật khẩu</span>
                    <div className="et-auth__password">
                      <input
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu"
                        required
                        minLength={6}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="et-auth__toggle"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        title={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                        aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                        aria-pressed={showConfirmPassword}
                      >
                        {showConfirmPassword ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                      </button>
                    </div>
                  </label>
                )}

                {messageBox}

                <button type="submit" className="et-auth__btn et-auth__btn--primary et-auth__btn--block" disabled={busy}>
                  {busy ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
                </button>
              </form>
              {mode === 'login' && (
                <DemoQuickLogin busy={busy} onBuyer={() => void dangNhapNhanh('buyer')} onOrganizer={() => void dangNhapNhanh('organizer')} />
              )}

              <p className="et-auth__switch">
                {mode === 'login' ? 'Chưa có tài khoản?' : 'Đã có tài khoản?'}{' '}
                <button type="button" disabled={busy} onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
                  {mode === 'login' ? 'Đăng ký ngay' : 'Đăng nhập'}
                </button>
              </p>
            </div>

            <div className="et-auth__aside-link">
              <span>Bạn là Ban tổ chức sự kiện?</span>
              <a href={buildPublicPath(window.location.pathname, 'organizer/login')} onClick={onSpaNav('organizer/login')}>
                Đăng nhập Studio BTC →
              </a>
            </div>
          </section>
        )}
      </main>

      <div className="et-auth__footer" role="contentinfo">
        <b>EVENTTICKETING</b>
        <span>Nền tảng khám phá và quản lý sự kiện tiêu chuẩn Việt Nam.</span>
        <a href={buildPublicPath(window.location.pathname, 'organizer')} onClick={onSpaNav('organizer')}>
          Dành cho Ban tổ chức →
        </a>
      </div>
    </div>
  );
}
