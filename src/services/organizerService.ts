import {runtimeConfig} from '../config/runtime';
import {deduplicateSlug} from '../domain/publicRoute';
import {toVietnamIso} from '../domain/localDateTime.js';
import {embedTimelineInDescription, stripTimelineFromDescription} from '../domain/eventTimeline.js';
import {
  ACCOUNT_PORTALS,
  authorizePortalSignIn,
  createAuthChangeHandler,
  loadPortalSession,
  MOCK_ACCOUNT_PROFILES_KEY,
  readMockAccountKind,
  registerMockAccount,
} from '../domain/accountAccess';
import {ghepSuKienWorkspaceDemo} from '../domain/pricingMockDemo.js';
import {khoiTaoDemoDinhGia, type DichVuMeta} from './pricingService';
import {luuCauHinhMuaVe} from './purchaseConfigService';
import type {PublicEventRecord, PublicShowRecord} from './eventService';
import type {Json} from '../types/database.types';

export type OrganizerSession = {userId: string; email: string; accountKind?: string};
export type OrganizerMembership = {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: string;
};
export type OrganizerEvent = {
  id: number;
  organizationId: string;
  name: string;
  slug: string;
  status: string;
  category: string;
  startsAt: string;
  /** Thời điểm kết thúc sự kiện (để biết sự kiện đã kết thúc hay chưa khi xóa). */
  endsAt?: string;
  showCount: number;
  bannerUrl?: string;
  posterUrl?: string;
};
export type CreateDraftInput = {
  organizationId: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  venueName: string;
  address: string;
  startsAt: string;
  endsAt: string;
  saleStartsAt: string;
  saleEndsAt: string;
  price: number;
  capacity: number;
};

export {
  ACCOUNT_KINDS,
  isOrganizerAccount,
  isOrganizerEditorRole,
  canManageOrganizationEvents,
  filterEventsByOrganization,
  getActiveOrgStorageKey,
  resolveActiveOrganizationId,
  loadSavedActiveOrganizationId,
  saveActiveOrganizationId,
  validateOrganizationInput,
  validateEventDraftInput,
  validateFullEventAggregate,
  evaluatePublishReadiness,
  VALID_CATEGORIES,
  VALID_LOCATION_MODES,
  CONFIG_LIMITS,
  validateEventConfiguration,
  isValidUrl,
  isValidHttpsUrl,
  isValidEmail,
  isValidPhone,
  mapAuthError,
  mapDatabaseError,
} from '../domain/organizerValidation';

export type {
  FullEventAggregateInput,
  FullEventShowInput,
  FullEventTierInput,
  FullEventScheduleInput,
  FullEventArtistInput,
  PublishReadinessResult,
} from '../domain/organizerValidation';

import {
  isOrganizerAccount,
  validateEventDraftInput,
  validateFullEventAggregate,
  validateOrganizationInput,
  mapAuthError,
  mapDatabaseError,
  type FullEventAggregateInput,
  type FullEventShowInput,
  type FullEventScheduleInput,
  type FullEventArtistInput,
} from '../domain/organizerValidation';

const MOCK_SESSION = 'eventticketing:mock-organizer-session';
const MOCK_EVENTS = 'eventticketing:mock-organizer-events';
const MOCK_ORGS = 'eventticketing:mock-organizer-orgs';

/** localStorage changes made in this tab do not raise `storage` events: tell the auth subscribers explicitly. */
function notifyMockAuthChange() {
  window.dispatchEvent(new StorageEvent('storage', {key: MOCK_SESSION}));
}
const mockDefaultOrg: OrganizerMembership = {
  organizationId: 'mock-org-1',
  organizationName: 'FTU Events Lab',
  organizationSlug: 'ftu-events-lab',
  role: 'CHU_SO_HUU',
};

type BaseSession = {userId: string; email: string};

function readMockSessionBase(): BaseSession | null {
  const email = localStorage.getItem(MOCK_SESSION);
  return email ? {userId: 'mock-user', email} : null;
}

/** Only returns a session whose HO_SO_NGUOI_DUNG role is verified and allowed in the organizer portal. */
export async function getOrganizerSession(): Promise<OrganizerSession | null> {
  if (runtimeConfig.useMockData) {
    return loadPortalSession({
      portal: ACCOUNT_PORTALS.ORGANIZER,
      loadSession: readMockSessionBase,
      loadProfile: (base) => readMockAccountKind(localStorage, base.email),
    });
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  const client = requireSupabaseClient();
  return loadPortalSession({
    portal: ACCOUNT_PORTALS.ORGANIZER,
    loadSession: async () => {
      const {data} = await client.auth.getSession();
      const user = data.session?.user;
      return user ? {userId: user.id, email: user.email || ''} : null;
    },
    loadProfile: (base) =>
      (client as any)
        .from('HO_SO_NGUOI_DUNG')
        .select('LoaiTaiKhoan')
        .eq('NguoiDungID', base.userId)
        .maybeSingle(),
  });
}

const activeOrganizerRefreshers = new Set<() => Promise<void>>();

/** Re-reads the organizer session for every live subscriber through the versioned handler (stale results are dropped). */
export async function refreshOrganizerSession(): Promise<void> {
  await Promise.all([...activeOrganizerRefreshers].map((refresh) => refresh()));
}

export function subscribeOrganizerAuth(callback: (session: OrganizerSession | null) => void): () => void {
  let unsubscribed = false;
  const handle = createAuthChangeHandler<OrganizerSession>({
    resolveSession: getOrganizerSession,
    emit: callback,
    isActive: () => !unsubscribed,
  });
  activeOrganizerRefreshers.add(handle.refresh);
  const teardown = () => {
    unsubscribed = true;
    handle.invalidate();
    activeOrganizerRefreshers.delete(handle.refresh);
  };
  if (runtimeConfig.useMockData) {
    const handler = (e: StorageEvent) => {
      if (e.key === MOCK_SESSION || e.key === MOCK_ACCOUNT_PROFILES_KEY) {
        void handle({});
      }
    };
    window.addEventListener('storage', handler);
    void handle({});
    return () => {
      teardown();
      window.removeEventListener('storage', handler);
    };
  }
  let cleanup: (() => void) | undefined;
  void import('./supabaseClient').then(({requireSupabaseClient}) => {
    if (unsubscribed) return;
    try {
      // Supabase emits INITIAL_SESSION right after attaching, so the first state also goes through `handle`.
      const {data} = requireSupabaseClient().auth.onAuthStateChange((_event, session) => {
        void handle(session?.user ? session : null);
      });
      cleanup = () => data.subscription.unsubscribe();
    } catch {
      // Supabase unconfigured or error
      if (!unsubscribed) callback(null);
    }
  });
  return () => {
    teardown();
    if (cleanup) cleanup();
  };
}

export async function signInOrganizer(email: string, password: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail.includes('@') || password.length < 6) {
    throw new Error('Email hoặc mật khẩu chưa hợp lệ.');
  }
  if (runtimeConfig.useMockData) {
    await authorizePortalSignIn({
      portal: ACCOUNT_PORTALS.ORGANIZER,
      loadProfile: () => readMockAccountKind(localStorage, cleanEmail),
      revokeSession: () => localStorage.removeItem(MOCK_SESSION),
    });
    localStorage.setItem(MOCK_SESSION, cleanEmail);
    notifyMockAuthChange();
    return;
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  const client = requireSupabaseClient();
  const {data, error} = await client.auth.signInWithPassword({email: cleanEmail, password});
  if (error) throw mapAuthError(error);

  await authorizePortalSignIn({
    portal: ACCOUNT_PORTALS.ORGANIZER,
    loadProfile: () =>
      (client as any)
        .from('HO_SO_NGUOI_DUNG')
        .select('LoaiTaiKhoan')
        .eq('NguoiDungID', data.user.id)
        .maybeSingle(),
    revokeSession: async () => {
      const {error: signOutError} = await client.auth.signOut();
      if (!signOutError) return;
      try {
        await client.auth.signOut({scope: 'local'});
      } catch {
        // getOrganizerSession still returns null for a wrong-portal account.
      }
    },
  });
}

export async function signUpOrganizer(
  email: string,
  password: string,
): Promise<{userId?: string; email?: string; hasSession: boolean}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail.includes('@') || password.length < 6) {
    throw new Error('Email hoặc mật khẩu chưa hợp lệ.');
  }
  if (runtimeConfig.useMockData) {
    registerMockAccount(localStorage, cleanEmail, 'ORGANIZER');
    if (!localStorage.getItem(MOCK_ORGS)) {
      localStorage.setItem(MOCK_ORGS, JSON.stringify([]));
    }
    notifyMockAuthChange();
    return {userId: 'mock-user', email: cleanEmail, hasSession: false};
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  // Cổng Ban tổ chức đánh dấu loại tài khoản; trigger tao_ho_so_nguoi_dung_moi chỉ nhận ORGANIZER (không bao giờ ADMIN).
  const {data, error} = await requireSupabaseClient().auth.signUp({
    email: cleanEmail,
    password,
    options: {data: {loai_tai_khoan: 'ORGANIZER'}},
  });
  if (error) throw mapAuthError(error);
  return {
    userId: data.user?.id,
    email: data.user?.email || cleanEmail,
    hasSession: Boolean(data.session?.user),
  };
}

export async function signOutOrganizer(): Promise<void> {
  if (runtimeConfig.useMockData) {
    localStorage.removeItem(MOCK_SESSION);
    localStorage.removeItem('eventticketing:mock-buyer-session');
    notifyMockAuthChange();
    return;
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  const {error} = await requireSupabaseClient().auth.signOut();
  if (error) throw mapAuthError(error);
}

export async function khoiTaoDuLieuDemoDinhGia(): Promise<DichVuMeta> {
  if (!runtimeConfig.useMockData) {
    throw new Error('Khởi tạo dữ liệu demo định giá chỉ hỗ trợ ở chế độ mô phỏng.');
  }
  const now = Date.now();
  const meta = await khoiTaoDemoDinhGia({now});

  let existingEvents: unknown[] = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]');
    if (Array.isArray(parsed)) existingEvents = parsed;
  } catch {
    existingEvents = [];
  }
  localStorage.setItem(MOCK_EVENTS, JSON.stringify(ghepSuKienWorkspaceDemo(existingEvents, now)));

  let orgs: OrganizerMembership[] = [];
  const storedOrgs = localStorage.getItem(MOCK_ORGS);
  if (storedOrgs !== null) {
    try {
      const parsed = JSON.parse(storedOrgs);
      if (Array.isArray(parsed)) orgs = parsed;
    } catch {
      orgs = [];
    }
  }
  if (!orgs.some((o) => o?.organizationId === mockDefaultOrg.organizationId)) {
    orgs = [mockDefaultOrg, ...orgs];
  }
  localStorage.setItem(MOCK_ORGS, JSON.stringify(orgs));

  return meta;
}

export async function loadOrganizerWorkspace(): Promise<{
  memberships: OrganizerMembership[];
  events: OrganizerEvent[];
}> {
  if (runtimeConfig.useMockData) {
    let orgs: OrganizerMembership[] = [];
    const storedOrgs = localStorage.getItem(MOCK_ORGS);
    if (storedOrgs !== null) {
      try {
        orgs = JSON.parse(storedOrgs);
      } catch {
        orgs = [mockDefaultOrg];
      }
    } else {
      orgs = [mockDefaultOrg];
    }
    const stored = (JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]') as OrganizerEvent[]).filter((e) => e.status !== 'DA_AN');
    return {memberships: orgs, events: stored};
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  const supabase = requireSupabaseClient();
  // RLS cho thành viên đọc cả dòng của đồng nghiệp cùng tổ chức: chỉ lấy dòng của chính người đăng nhập,
  // nếu không mỗi tổ chức hiện lặp theo số thành viên và vai trò hiển thị có thể là của người khác.
  const {data: authData} = await supabase.auth.getUser();
  const currentUserId = authData.user?.id;
  if (!currentUserId) return {memberships: [], events: []};
  const {data: memberRows, error: memberError} = await supabase
    .from('THANH_VIEN_TO_CHUC')
    .select('ToChucID, VaiTro, TO_CHUC(TenToChuc, Slug)')
    .eq('NguoiDungID', currentUserId);
  if (memberError) throw mapDatabaseError(memberError);

  const seenOrgs = new Set<string>();
  const memberships: OrganizerMembership[] = (memberRows || []).filter((row: any) => {
    const key = String(row.ToChucID);
    if (seenOrgs.has(key)) return false;
    seenOrgs.add(key);
    return true;
  }).map((row: any) => {
    const toChuc = Array.isArray(row.TO_CHUC) ? row.TO_CHUC[0] : row.TO_CHUC;
    return {
      organizationId: String(row.ToChucID),
      organizationName: String(toChuc?.TenToChuc || 'Tổ chức'),
      organizationSlug: String(toChuc?.Slug || ''),
      role: String(row.VaiTro),
    };
  });
  if (!memberships.length) return {memberships: [], events: []};

  const {data: eventRows, error: eventError} = await supabase
    .from('SU_KIEN')
    .select(
      'SuKienID, ToChucID, TenSuKien, Slug, TrangThaiCongBo, TheLoai, ThoiGianBatDau, ThoiGianKetThuc, BannerURL, PosterURL, SUAT_DIEN(SuatDienID)',
    )
    .in('ToChucID', memberships.map((item: OrganizerMembership) => item.organizationId))
    // Sự kiện đã xóa (DA_AN) không hiện trong danh sách của BTC.
    .neq('TrangThaiCongBo', 'DA_AN')
    .order('NgayCapNhat', {ascending: false});
  if (eventError) throw mapDatabaseError(eventError);

  return {
    memberships,
    events: (eventRows || []).map((row: any) => ({
      id: Number(row.SuKienID),
      organizationId: String(row.ToChucID),
      name: String(row.TenSuKien),
      slug: deduplicateSlug(String(row.Slug)),
      status: String(row.TrangThaiCongBo),
      category: String(row.TheLoai || 'KHAC'),
      startsAt: String(row.ThoiGianBatDau),
      endsAt: row.ThoiGianKetThuc ? String(row.ThoiGianKetThuc) : undefined,
      showCount: Array.isArray(row.SUAT_DIEN) ? row.SUAT_DIEN.length : row.SUAT_DIEN ? 1 : 0,
      bannerUrl: row.BannerURL ? String(row.BannerURL) : undefined,
      posterUrl: row.PosterURL ? String(row.PosterURL) : undefined,
    })),
  };
}

export async function createOrganization(
  name: string,
  slug: string,
): Promise<{organizationId: string; name: string; slug: string; role: string}> {
  const {trimmedName, trimmedSlug} = validateOrganizationInput(name, slug);
  if (runtimeConfig.useMockData) {
    const session = await getOrganizerSession();
    if (!session) {
      throw new Error('Cần đăng nhập để tạo tổ chức.');
    }
    if (!isOrganizerAccount(session.accountKind)) {
      throw new Error('Chỉ tài khoản Ban tổ chức mới có thể tạo tổ chức.');
    }
    let orgs: OrganizerMembership[] = [];
    try {
      const stored = localStorage.getItem(MOCK_ORGS);
      if (stored !== null) orgs = JSON.parse(stored);
      else orgs = [mockDefaultOrg];
    } catch {
      orgs = [mockDefaultOrg];
    }
    const newOrg: OrganizerMembership = {
      organizationId: `mock-org-${Date.now()}`,
      organizationName: trimmedName,
      organizationSlug: trimmedSlug,
      role: 'CHU_SO_HUU',
    };
    orgs.unshift(newOrg);
    localStorage.setItem(MOCK_ORGS, JSON.stringify(orgs));
    return {
      organizationId: newOrg.organizationId,
      name: newOrg.organizationName,
      slug: newOrg.organizationSlug,
      role: newOrg.role,
    };
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  const {data, error} = await (requireSupabaseClient() as any).rpc('tao_to_chuc_cua_toi', {
    p_ten_to_chuc: trimmedName,
    p_slug: trimmedSlug,
  });
  if (error) throw mapDatabaseError(error);
  return data;
}

export async function createEventDraft(input: CreateDraftInput): Promise<void> {
  validateEventDraftInput(input);
  if (runtimeConfig.useMockData) {
    const session = await getOrganizerSession();
    if (!session) {
      throw new Error('Cần đăng nhập để tạo sự kiện.');
    }
    if (!isOrganizerAccount(session.accountKind)) {
      throw new Error('Chỉ tài khoản Ban tổ chức mới có thể tạo sự kiện.');
    }
    const rows = JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]') as any[];
    const cleanSlug = deduplicateSlug(input.slug).trim().toLowerCase();
    const mockEventId = Date.now();
    rows.unshift({
      id: mockEventId,
      organizationId: input.organizationId,
      name: input.name.trim(),
      slug: cleanSlug,
      status: 'BAN_NHAP',
      category: input.category.toUpperCase(),
      description: input.description.trim(),
      venueName: input.venueName.trim(),
      address: input.address.trim(),
      startsAt: new Date(input.startsAt).toISOString(),
      endsAt: new Date(input.endsAt).toISOString(),
      saleStartsAt: new Date(input.saleStartsAt).toISOString(),
      saleEndsAt: new Date(input.saleEndsAt).toISOString(),
      price: input.price,
      capacity: input.capacity,
      showCount: 1,
    });
    localStorage.setItem(MOCK_EVENTS, JSON.stringify(rows));
    await batOtpMacDinhChoSuKienMoi(mockEventId);
    return;
  }

  const {requireSupabaseClient} = await import('./supabaseClient');
  const cleanSlug = deduplicateSlug(input.slug).trim().toLowerCase();
  const {data: created, error} = await (requireSupabaseClient() as any).rpc('tao_ban_nhap_su_kien', {
    p_to_chuc_id: input.organizationId,
    p_ten_su_kien: input.name.trim(),
    p_slug: cleanSlug,
    p_mo_ta: input.description.trim(),
    p_the_loai: input.category.toUpperCase(),
    p_ten_dia_diem: input.venueName.trim(),
    p_dia_chi: input.address.trim(),
    p_bat_dau: new Date(toVietnamIso(input.startsAt)).toISOString(),
    p_ket_thuc: new Date(toVietnamIso(input.endsAt)).toISOString(),
    p_mo_ban: new Date(toVietnamIso(input.saleStartsAt)).toISOString(),
    p_dong_ban: new Date(toVietnamIso(input.saleEndsAt)).toISOString(),
    p_gia_ve: input.price,
    p_suc_chua: input.capacity,
  });
  if (error) throw mapDatabaseError(error);
  await batOtpMacDinhChoSuKienMoi((created as {eventId?: number} | null)?.eventId);
}

/**
 * Sự kiện mới mặc định bật xác minh OTP khi thanh toán. Dùng RPC lưu cấu hình hiện có (có kiểm quyền và nhật ký):
 * chỉ chủ sở hữu hoặc quản trị tổ chức ghi được. Biên tập viên không đủ quyền thì bỏ qua êm, sự kiện giữ mặc định cũ
 * (tắt OTP) cho tới khi chủ sở hữu bật ở màn Cấu hình mua vé. Không làm hỏng việc tạo bản nháp.
 */
async function batOtpMacDinhChoSuKienMoi(eventId: unknown): Promise<void> {
  const id = Number(eventId);
  if (!Number.isInteger(id) || id <= 0) return;
  try {
    await luuCauHinhMuaVe(id, {soVeToiDaMoiDon: 4, yeuCauXacMinhOtp: true});
  } catch (error) {
    console.warn('Không bật được OTP mặc định cho sự kiện mới (cần quyền chủ sở hữu hoặc quản trị):', error);
  }
}

/** ID suất diễn và hạng vé máy chủ vừa tạo, để form gửi kèm ở lần lưu sau (cập nhật thay vì tạo trùng). */
export type SavedEventIds = {
  shows: {showId: number; slug: string; tiers: {tierId: number; code: string}[]}[];
};

export type SaveDraftResult = {eventId: number; slug: string; status: string; warning?: string; ids?: SavedEventIds};

/** Đọc lại ID suất/hạng vé sau khi lưu. Lỗi đọc không làm hỏng việc lưu (bản nháp đã nằm trên máy chủ). */
async function layIdSauKhiLuu(eventId: number): Promise<SavedEventIds | undefined> {
  try {
    const {requireSupabaseClient} = await import('./supabaseClient');
    const {data, error} = await requireSupabaseClient()
      .from('SUAT_DIEN')
      .select('SuatDienID, Slug, KHU_VUC(KhuVucID, MaKhuVuc)')
      .eq('SuKienID', eventId);
    if (error || !Array.isArray(data)) return undefined;
    return {
      shows: data.map((s: any) => ({
        showId: Number(s.SuatDienID),
        slug: String(s.Slug),
        tiers: (Array.isArray(s.KHU_VUC) ? s.KHU_VUC : []).map((t: any) => ({
          tierId: Number(t.KhuVucID),
          code: String(t.MaKhuVuc),
        })),
      })),
    };
  } catch {
    return undefined;
  }
}

export async function saveFullEventDraft(
  input: FullEventAggregateInput,
): Promise<SaveDraftResult> {
  validateFullEventAggregate(input, {isPublishing: false});
  const cleanSlug = deduplicateSlug(input.slug).trim().toLowerCase();
  const normalizedInput: FullEventAggregateInput = {...input, slug: cleanSlug};

  if (runtimeConfig.useMockData) {
    const session = await getOrganizerSession();
    if (!session) {
      throw new Error('Cần đăng nhập để tạo hoặc sửa sự kiện.');
    }
    if (!isOrganizerAccount(session.accountKind)) {
      throw new Error('Chỉ tài khoản Ban tổ chức mới có thể tạo hoặc sửa sự kiện.');
    }
    const rows = JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]') as any[];
    const now = new Date().toISOString();
    let eventId = normalizedInput.eventId;
    let status = 'BAN_NHAP';

    const shows = normalizedInput.shows || [];
    const firstShow = shows[0];
    const startsAt = firstShow ? firstShow.startsAt : new Date().toISOString();
    const endsAt = firstShow ? firstShow.endsAt : new Date().toISOString();
    const saleStartsAt = firstShow ? firstShow.saleStartsAt : new Date().toISOString();
    const saleEndsAt = firstShow?.saleEndsAt;
    const totalCapacity = shows.reduce(
      (sum, s) => sum + (s.ticketTiers || []).reduce((tSum, t) => tSum + (Number(t.capacity) || 0), 0),
      0,
    );
    const minPrice = shows.reduce((min, s) => {
      const tierPrices = (s.ticketTiers || []).map((t) => Number(t.price) || 0);
      return tierPrices.length ? Math.min(min, ...tierPrices) : min;
    }, 0);

    if (eventId) {
      const existingIdx = rows.findIndex((r) => r.id === eventId);
      if (existingIdx >= 0) {
        status = rows[existingIdx].status || 'BAN_NHAP';
        rows[existingIdx] = {
          ...rows[existingIdx],
          ...normalizedInput,
          id: eventId,
          slug: cleanSlug,
          status,
          startsAt,
          endsAt,
          saleStartsAt,
          saleEndsAt,
          capacity: totalCapacity || 100,
          price: minPrice,
          showCount: shows.length || 1,
          updatedAt: now,
        };
      } else {
        rows.unshift({
          ...normalizedInput,
          id: eventId,
          slug: cleanSlug,
          status: 'BAN_NHAP',
          startsAt,
          endsAt,
          saleStartsAt,
          saleEndsAt,
          capacity: totalCapacity || 100,
          price: minPrice,
          showCount: shows.length || 1,
          createdAt: now,
          updatedAt: now,
        });
      }
    } else {
      eventId = Date.now();
      rows.unshift({
        ...normalizedInput,
        id: eventId,
        slug: cleanSlug,
        status: 'BAN_NHAP',
        startsAt,
        endsAt,
        saleStartsAt,
        saleEndsAt,
        capacity: totalCapacity || 100,
        price: minPrice,
        showCount: shows.length || 1,
        createdAt: now,
        updatedAt: now,
      });
    }

    localStorage.setItem(MOCK_EVENTS, JSON.stringify(rows));
    return {eventId, slug: cleanSlug, status};
  }

  const {requireSupabaseClient} = await import('./supabaseClient');
  const supabase = requireSupabaseClient();
  // LICH_TRINH no longer exists: the schedule travels inside the description (MoTaChiTiet).
  const payload = {
    ...normalizedInput,
    description: embedTimelineInDescription(normalizedInput.description, normalizedInput.schedule),
    // Giờ nhập ở form là giờ Việt Nam; gắn +07:00 để máy chủ (phiên UTC) không hiểu nhầm là giờ UTC.
    shows: (normalizedInput.shows || []).map((show) => ({
      ...show,
      startsAt: toVietnamIso(show.startsAt),
      endsAt: toVietnamIso(show.endsAt),
      doorsOpenAt: toVietnamIso(show.doorsOpenAt),
      saleStartsAt: toVietnamIso(show.saleStartsAt),
      saleEndsAt: toVietnamIso(show.saleEndsAt),
    })),
  };
  const {data: rpcData, error} = await supabase.rpc('luu_su_kien_toan_dien', {
    p_payload: payload as unknown as Json,
  });
  if (error) throw mapDatabaseError(error);
  const data = rpcData as {eventId: number | string; slug: string; status?: string};
  const savedEventId = Number(data.eventId);
  return {
    eventId: savedEventId,
    slug: String(data.slug),
    status: String(data.status || 'BAN_NHAP'),
    ids: await layIdSauKhiLuu(savedEventId),
  };
}

export async function loadEventForEditing(eventId: number): Promise<FullEventAggregateInput> {
  if (runtimeConfig.useMockData) {
    const rows = JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]') as any[];
    const found = rows.find((r) => r.id === eventId);
    if (!found) throw new Error('Không tìm thấy sự kiện để chỉnh sửa.');

    const shows: FullEventShowInput[] =
      Array.isArray(found.shows) && found.shows.length > 0
        ? found.shows
        : [
            {
              showId: found.id + 100,
              slug: 'suat-1',
              name: 'Suất diễn 1',
              startsAt: found.startsAt || new Date().toISOString(),
              endsAt: found.endsAt || new Date().toISOString(),
              saleStartsAt: found.saleStartsAt || new Date().toISOString(),
              saleEndsAt: found.saleEndsAt,
              ticketTiers: [
                {
                  tierId: found.id + 200,
                  code: 'GENERAL_ADMISSION',
                  name: 'Vé tiêu chuẩn',
                  type: 'DUNG_STAND',
                  price: Number(found.price || 0),
                  capacity: Number(found.capacity || 100),
                  color: '#84CC16',
                  benefits: 'Quyền vào cửa tiêu chuẩn.',
                  minPerOrder: 1,
                  maxPerOrder: 4,
                },
              ],
            },
          ];

    const schedule: FullEventScheduleInput[] = Array.isArray(found.schedule)
      ? found.schedule.map((s: any, idx: number) => ({
          scheduleId: s.scheduleId ?? s.id,
          id: s.id ?? s.scheduleId,
          startTime: s.startTime || s.GioBatDau || '',
          endTime: s.endTime || s.GioKetThuc || '',
          title: s.title || s.TenHoatDong || '',
          description: s.description || s.MoTaHoatDong || undefined,
          location: s.location || s.DiaDiemHoatDong || undefined,
          order: Number(s.order ?? s.ThuTu ?? idx + 1),
        }))
      : [];

    const artists: FullEventArtistInput[] = Array.isArray(found.artists)
      ? found.artists.map((a: any, idx: number) => ({
          artistId: a.artistId ?? a.id ?? a.NgheSiID,
          id: a.id ?? a.artistId ?? a.NgheSiID,
          name: a.name || a.stageName || a.NgheDanh || '',
          realName: a.realName || a.HoTen || undefined,
          role: a.role || a.eventRole || a.VaiTroTrongSuKien || a.VaiTroChinh || 'Nghệ sĩ biểu diễn',
          bio: a.bio || a.TieuSu || undefined,
          imageUrl: a.imageUrl || a.HinhAnhURL || undefined,
          order: Number(a.order ?? a.ThuTuHienThi ?? idx + 1),
        }))
      : [];

    return {
      eventId: found.id,
      organizationId: found.organizationId,
      name: found.name,
      slug: found.slug,
      category: found.category || 'KHAC',
      slogan: found.slogan || '',
      description: found.description || '',
      locationMode: found.locationMode || 'OFFLINE',
      venueName: found.venueName || '',
      address: found.address || '',
      onlineLink: found.onlineLink || '',
      onlineInstructions: found.onlineInstructions || '',
      bannerUrl: found.bannerUrl || '',
      posterUrl: found.posterUrl || '',
      trailerUrl: found.trailerUrl || '',
      seatingMapUrl: found.seatingMapUrl || '',
      ageRestriction: found.ageRestriction || '14+',
      refundPolicy: found.refundPolicy || '',
      termsAndConditions: found.termsAndConditions || '',
      contactEmail: found.contactEmail || '',
      contactHotline: found.contactHotline || '',
      fanpageUrl: found.fanpageUrl || '',
      permitNumber: found.permitNumber || '',
      shows,
      schedule,
      artists,
      configuration: found.configuration || undefined,
    };
  }

  const {requireSupabaseClient} = await import('./supabaseClient');
  const supabase = requireSupabaseClient();

  const [eventRes, scheduleRes, artistsRes] = await Promise.all([
    supabase
      .from('SU_KIEN')
      .select('*, SUAT_DIEN(*, KHU_VUC(*))')
      .eq('SuKienID', eventId)
      .single(),
    // LICH_TRINH đã bị xóa (migration 20261028100000): không truy vấn nữa, lịch trình nằm trong mô tả sự kiện.
    Promise.resolve({data: [] as unknown[], error: null as {code?: string; message?: string; details?: string} | null}),
    supabase
      .from('SU_KIEN_NGHE_SI')
      .select(`
        ID,
        SuKienID,
        NgheSiID,
        VaiTroTrongSuKien,
        ThuTuHienThi,
        NGHE_SI (
          NgheSiID,
          HoTen,
          NgheDanh,
          VaiTroChinh,
          TieuSu,
          HinhAnhURL
        )
      `)
      .eq('SuKienID', eventId)
      .order('ThuTuHienThi', {ascending: true}),
  ]);

  if (eventRes.error) throw mapDatabaseError(eventRes.error);
  if (!eventRes.data) throw new Error('Không tìm thấy sự kiện.');
  // LICH_TRINH was dropped by migration 20261028100000: a missing table is not an error (the schedule is in the description).
  const scheduleTableMissing = ['42P01', 'PGRST205'].includes(String(scheduleRes.error?.code));
  if (scheduleRes.error && !scheduleTableMissing) {
    throw mapDatabaseError({
      ...scheduleRes.error,
      message: `Không thể tải lịch trình sự kiện: ${scheduleRes.error.message || scheduleRes.error.details || 'Lỗi truy vấn lịch trình'}`,
    });
  }
  if (artistsRes.error) {
    throw mapDatabaseError({
      ...artistsRes.error,
      message: `Không thể tải danh sách nghệ sĩ: ${artistsRes.error.message || artistsRes.error.details || 'Lỗi truy vấn nghệ sĩ'}`,
    });
  }
  const eventRow = eventRes.data;

  const showRows = Array.isArray(eventRow.SUAT_DIEN) ? eventRow.SUAT_DIEN : [];
  const shows: FullEventShowInput[] = showRows.map((s: any) => {
    const tierRows = Array.isArray(s.KHU_VUC) ? s.KHU_VUC : [];
    return {
      showId: Number(s.SuatDienID),
      slug: String(s.Slug),
      name: String(s.TenSuatDien),
      startsAt: String(s.ThoiGianBatDau),
      endsAt: String(s.ThoiGianKetThuc),
      doorsOpenAt: s.ThoiGianMoCua ? String(s.ThoiGianMoCua) : undefined,
      saleStartsAt: String(s.ThoiGianMoBanVe),
      saleEndsAt: s.ThoiGianDongBanVe ? String(s.ThoiGianDongBanVe) : undefined,
      ticketTiers: tierRows.map((t: any) => ({
        tierId: Number(t.KhuVucID),
        code: String(t.MaKhuVuc),
        name: String(t.TenKhuVuc),
        type: t.LoaiKhuVuc === 'GHE_NGOI' ? 'GHE_NGOI' : 'DUNG_STAND',
        price: Number(t.GiaVeNiemYet || 0),
        capacity: Number(t.TongSoGhe || 1),
        color: String(t.MauSacHex || '#84CC16'),
        benefits: t.MoTaQuyenLoi ? String(t.MoTaQuyenLoi) : undefined,
        minPerOrder: Number(t.SoVeToiThieuMoiDon || 1),
        maxPerOrder: Number(t.SoVeToiDaMoiDon || 4),
      })),
    };
  });

  const scheduleRows = !scheduleRes.error && Array.isArray(scheduleRes.data) ? scheduleRes.data : [];
  let schedule: FullEventScheduleInput[] = scheduleRows.map((s: any, idx: number) => ({
    scheduleId: Number(s.LichTrinhID),
    id: Number(s.LichTrinhID),
    startTime: String(s.GioBatDau ? String(s.GioBatDau).slice(0, 5) : ''),
    endTime: String(s.GioKetThuc ? String(s.GioKetThuc).slice(0, 5) : ''),
    title: String(s.TenHoatDong || ''),
    description: s.MoTaHoatDong ? String(s.MoTaHoatDong) : undefined,
    location: s.DiaDiemHoatDong ? String(s.DiaDiemHoatDong) : undefined,
    order: Number(s.ThuTu ?? idx + 1),
  }));

  if (schedule.length === 0 && eventRow.MoTaChiTiet) {
    const {parseTimelineFromDescription} = await import('../domain/publicSchedule.js');
    const parsed = parseTimelineFromDescription(eventRow.MoTaChiTiet, eventId);
    if (parsed.length > 0) {
      schedule = parsed.map((item) => ({
        scheduleId: item.id,
        id: item.id,
        startTime: item.startTime,
        endTime: item.endTime || '',
        title: item.title,
        description: item.description,
        location: item.location,
        order: item.order,
      }));
    }
  }

  let configuration: FullEventAggregateInput['configuration'];
  try {
    const {data: cfg} = await supabase
      .from('CAU_HINH_SU_KIEN')
      .select('ThoiGianGiuChoPhut, SoVeToiDaMoiDon, ChoPhepChonCho, YeuCauCCCD, ChoPhepChuyenNhuong')
      .eq('SuKienID', eventId)
      .maybeSingle();
    if (cfg) {
      configuration = {
        holdMinutes: Number(cfg.ThoiGianGiuChoPhut),
        maxTicketsPerOrder: Number(cfg.SoVeToiDaMoiDon),
        allowSeatSelection: Boolean(cfg.ChoPhepChonCho),
        requireIdCard: Boolean(cfg.YeuCauCCCD),
        allowTicketTransfer: Boolean(cfg.ChoPhepChuyenNhuong),
      };
    }
  } catch (err) {
    console.warn('Không đọc được cấu hình bán vé của sự kiện:', err);
  }

  const artistRows = Array.isArray(artistsRes.data) ? artistsRes.data : [];
  const artists: FullEventArtistInput[] = artistRows.map((link: any, idx: number) => {
    const artistMaster = Array.isArray(link.NGHE_SI) ? link.NGHE_SI[0] : link.NGHE_SI;
    return {
      artistId: Number(link.NgheSiID),
      id: Number(link.NgheSiID),
      name: String(artistMaster?.NgheDanh || artistMaster?.HoTen || 'Nghệ sĩ'),
      realName: artistMaster?.HoTen ? String(artistMaster.HoTen) : undefined,
      role: String(link.VaiTroTrongSuKien || artistMaster?.VaiTroChinh || 'Nghệ sĩ biểu diễn'),
      bio: artistMaster?.TieuSu ? String(artistMaster.TieuSu) : undefined,
      imageUrl: artistMaster?.HinhAnhURL ? String(artistMaster.HinhAnhURL) : undefined,
      order: Number(link.ThuTuHienThi ?? idx + 1),
    };
  });

  return {
    eventId: Number(eventRow.SuKienID),
    organizationId: String(eventRow.ToChucID),
    name: String(eventRow.TenSuKien),
    slug: deduplicateSlug(String(eventRow.Slug)),
    category: String(eventRow.TheLoai || 'KHAC'),
    slogan: eventRow.Slogan ? String(eventRow.Slogan) : '',
    description: stripTimelineFromDescription(eventRow.MoTaChiTiet ? String(eventRow.MoTaChiTiet) : ''),
    locationMode: (eventRow.LoaiHinhSuKien || 'OFFLINE') as any,
    venueName: eventRow.TenSanVanDong ? String(eventRow.TenSanVanDong) : '',
    address: eventRow.DiaDiem ? String(eventRow.DiaDiem) : '',
    onlineLink: eventRow.DuongDanTrucTuyen ? String(eventRow.DuongDanTrucTuyen) : '',
    onlineInstructions: eventRow.HuongDanThamGiaTrucTuyen ? String(eventRow.HuongDanThamGiaTrucTuyen) : '',
    bannerUrl: eventRow.BannerURL ? String(eventRow.BannerURL) : '',
    posterUrl: eventRow.PosterURL ? String(eventRow.PosterURL) : '',
    trailerUrl: eventRow.TrailerURL ? String(eventRow.TrailerURL) : '',
    seatingMapUrl: eventRow.SoDoTongQuanURL ? String(eventRow.SoDoTongQuanURL) : '',
    ageRestriction: eventRow.QuyDinhDoTuoi ? String(eventRow.QuyDinhDoTuoi) : '14+',
    refundPolicy: eventRow.ChinhSachHoanHuy ? String(eventRow.ChinhSachHoanHuy) : '',
    termsAndConditions: eventRow.QuyDinhThamGia ? String(eventRow.QuyDinhThamGia) : '',
    contactEmail: eventRow.EmailLienHe ? String(eventRow.EmailLienHe) : '',
    contactHotline: eventRow.HotlineLienHe ? String(eventRow.HotlineLienHe) : '',
    fanpageUrl: eventRow.FanpageURL ? String(eventRow.FanpageURL) : '',
    permitNumber: eventRow.SoGiayPhepBieuDien ? String(eventRow.SoGiayPhepBieuDien) : '',
    shows,
    schedule,
    artists,
    configuration,
  };
}

export async function loadEventForPreview(
  slug: string,
  requestedShowSlug?: string,
): Promise<PublicEventRecord> {
  const normalizedSlug = deduplicateSlug(slug);

  if (runtimeConfig.useMockData) {
    const rows = JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]') as any[];
    const found = rows.find(
      (r) => r.slug === normalizedSlug || deduplicateSlug(r.slug) === normalizedSlug,
    );
    if (!found) throw new Error('Không tìm thấy bản nháp sự kiện để xem trước.');

    const aggregate = await loadEventForEditing(found.id);
    const shows: PublicShowRecord[] = aggregate.shows.map((s, idx) => ({
      id: s.showId || found.id + 100 + idx,
      slug: s.slug,
      name: s.name,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      saleStartsAt: s.saleStartsAt,
      saleEndsAt: s.saleEndsAt,
      timezone: 'Asia/Ho_Chi_Minh',
      databaseSaleStatus: 'SAP_MO_BAN',
    }));
    const selectedShow = shows.find((s) => s.slug === requestedShowSlug) || shows[0];

    return {
      id: found.id,
      code: found.slug.toUpperCase().replaceAll('-', '_'),
      slug: normalizedSlug,
      name: aggregate.name,
      slogan: aggregate.slogan || undefined,
      description: aggregate.description || undefined,
      templateKey: 'DEFAULT',
      category: aggregate.category,
      bannerUrl: aggregate.bannerUrl || undefined,
      posterUrl: aggregate.posterUrl || undefined,
      trailerUrl: aggregate.trailerUrl || undefined,
      seatingMapUrl: aggregate.seatingMapUrl || undefined,
      ageRestriction: aggregate.ageRestriction || '14+',
      refundPolicy: aggregate.refundPolicy || undefined,
      termsAndConditions: aggregate.termsAndConditions || undefined,
      contactEmail: aggregate.contactEmail || undefined,
      contactHotline: aggregate.contactHotline || undefined,
      fanpageUrl: aggregate.fanpageUrl || undefined,
      permitNumber: aggregate.permitNumber || undefined,
      locationMode: aggregate.locationMode,
      onlineLink: aggregate.onlineLink || undefined,
      onlineInstructions: aggregate.onlineInstructions || undefined,
      startsAt: selectedShow.startsAt,
      endsAt: selectedShow.endsAt,
      saleStartsAt: selectedShow.saleStartsAt,
      saleEndsAt: selectedShow.saleEndsAt,
      venueName: aggregate.venueName || 'Địa điểm tổ chức',
      address: aggregate.address || '',
      capacity: aggregate.shows.reduce(
        (sum, s) => sum + s.ticketTiers.reduce((tSum, t) => tSum + (Number(t.capacity) || 0), 0),
        0,
      ) || 100,
      databaseSaleStatus: 'SAP_MO_BAN',
      publicationStatus: (found.status || 'BAN_NHAP') as any,
      selectedShow,
      shows,
    };
  }

  const {requireSupabaseClient} = await import('./supabaseClient');
  const supabase = requireSupabaseClient();
  const {data: eventRow, error: eventErr} = await supabase
    .from('SU_KIEN')
    .select('*, SUAT_DIEN(*)')
    .eq('Slug', normalizedSlug)
    .single();

  if (eventErr) throw mapDatabaseError(eventErr);
  if (!eventRow) throw new Error('Không tìm thấy sự kiện để xem trước.');

  const showRows = Array.isArray(eventRow.SUAT_DIEN) ? eventRow.SUAT_DIEN : [];
  const shows: PublicShowRecord[] = showRows.map((s: any) => ({
    id: Number(s.SuatDienID),
    slug: String(s.Slug),
    name: String(s.TenSuatDien),
    startsAt: String(s.ThoiGianBatDau),
    endsAt: String(s.ThoiGianKetThuc),
    saleStartsAt: String(s.ThoiGianMoBanVe),
    saleEndsAt: s.ThoiGianDongBanVe ? String(s.ThoiGianDongBanVe) : undefined,
    timezone: String(s.MuiGio || 'Asia/Ho_Chi_Minh'),
    databaseSaleStatus: String(s.TrangThai || 'SAP_MO_BAN'),
  }));
  const selectedShow = shows.find((s) => s.slug === requestedShowSlug) || shows[0];

  return {
    id: Number(eventRow.SuKienID),
    code: String(eventRow.Slug),
    slug: normalizedSlug,
    name: String(eventRow.TenSuKien),
    slogan: eventRow.Slogan ? String(eventRow.Slogan) : undefined,
    description: eventRow.MoTaChiTiet ? String(eventRow.MoTaChiTiet) : undefined,
    templateKey: eventRow.TemplateKey === 'SUPER_CONCERT_2026' ? 'SUPER_CONCERT_2026' : 'DEFAULT',
    category: String(eventRow.TheLoai || 'KHAC'),
    bannerUrl: eventRow.BannerURL ? String(eventRow.BannerURL) : undefined,
    posterUrl: eventRow.PosterURL ? String(eventRow.PosterURL) : undefined,
    trailerUrl: eventRow.TrailerURL ? String(eventRow.TrailerURL) : undefined,
    seatingMapUrl: eventRow.SoDoTongQuanURL ? String(eventRow.SoDoTongQuanURL) : undefined,
    ageRestriction: eventRow.QuyDinhDoTuoi ? String(eventRow.QuyDinhDoTuoi) : undefined,
    refundPolicy: eventRow.ChinhSachHoanHuy ? String(eventRow.ChinhSachHoanHuy) : undefined,
    termsAndConditions: eventRow.QuyDinhThamGia ? String(eventRow.QuyDinhThamGia) : undefined,
    contactEmail: eventRow.EmailLienHe ? String(eventRow.EmailLienHe) : undefined,
    contactHotline: eventRow.HotlineLienHe ? String(eventRow.HotlineLienHe) : undefined,
    fanpageUrl: eventRow.FanpageURL ? String(eventRow.FanpageURL) : undefined,
    permitNumber: eventRow.SoGiayPhepBieuDien ? String(eventRow.SoGiayPhepBieuDien) : undefined,
    locationMode: eventRow.LoaiHinhSuKien ? String(eventRow.LoaiHinhSuKien) : undefined,
    onlineLink: eventRow.DuongDanTrucTuyen ? String(eventRow.DuongDanTrucTuyen) : undefined,
    onlineInstructions: eventRow.HuongDanThamGiaTrucTuyen ? String(eventRow.HuongDanThamGiaTrucTuyen) : undefined,
    startsAt: selectedShow?.startsAt || String(eventRow.ThoiGianBatDau),
    endsAt: selectedShow?.endsAt || String(eventRow.ThoiGianKetThuc),
    saleStartsAt: selectedShow?.saleStartsAt || String(eventRow.ThoiGianMoBanVe),
    saleEndsAt: selectedShow?.saleEndsAt || (eventRow.ThoiGianDongBanVe ? String(eventRow.ThoiGianDongBanVe) : undefined),
    venueName: String(eventRow.TenSanVanDong || 'Địa điểm tổ chức'),
    address: String(eventRow.DiaDiem || ''),
    capacity: Number(eventRow.SucChua || 100),
    databaseSaleStatus: selectedShow?.databaseSaleStatus || 'SAP_MO_BAN',
    publicationStatus: eventRow.TrangThaiCongBo as any,
    selectedShow,
    shows,
  };
}

const THONG_BAO_XOA_SU_KIEN: Record<string, string> = {
  SU_KIEN_CHUA_KET_THUC: 'Chỉ xóa được bản nháp hoặc sự kiện đã kết thúc. Sự kiện đang bán chưa thể xóa.',
  SU_KIEN_DANG_CO_GIU_CHO: 'Sự kiện còn chỗ đang được giữ. Vui lòng thử lại sau vài phút.',
};

/**
 * BTC xóa sự kiện (xóa mềm: ẩn khỏi danh sách BTC và trang công khai, dữ liệu giữ lại để đối chiếu).
 * Chỉ chủ sở hữu hoặc quản trị; chỉ bản nháp hoặc sự kiện đã kết thúc. Máy chủ (xoa_su_kien) là nơi cưỡng chế.
 */
export async function deleteEvent(eventId: number): Promise<void> {
  if (runtimeConfig.useMockData) {
    const rows = JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]') as OrganizerEvent[];
    const target = rows.find((r) => r.id === eventId);
    if (!target) throw new Error('Không tìm thấy sự kiện để xóa.');
    const ketThuc = Date.parse(target.endsAt ?? target.startsAt);
    const daKetThuc = Number.isFinite(ketThuc) && ketThuc < Date.now();
    if (target.status !== 'BAN_NHAP' && !daKetThuc) throw new Error(THONG_BAO_XOA_SU_KIEN.SU_KIEN_CHUA_KET_THUC);
    localStorage.setItem(MOCK_EVENTS, JSON.stringify(rows.filter((row) => row.id !== eventId)));
    return;
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  const {error} = await (requireSupabaseClient() as any).rpc('xoa_su_kien', {p_su_kien_id: eventId});
  if (error) {
    const message = String(error.message || '');
    const known = Object.keys(THONG_BAO_XOA_SU_KIEN).find((key) => message.includes(key));
    if (known) throw new Error(THONG_BAO_XOA_SU_KIEN[known]);
    if (String(error.code) === '42501') throw new Error('Chỉ chủ sở hữu hoặc quản trị viên của tổ chức mới được xóa sự kiện.');
    throw mapDatabaseError(error);
  }
}

export async function publishEvent(eventId: number): Promise<void> {
  if (runtimeConfig.useMockData) {
    const rows = JSON.parse(localStorage.getItem(MOCK_EVENTS) || '[]') as any[];
    const target = rows.find((r) => r.id === eventId);
    if (!target) throw new Error('Không tìm thấy sự kiện để công bố.');
    if (target.capacity < 1) throw new Error('Sự kiện chưa có phân khu bán vé hợp lệ.');
    localStorage.setItem(
      MOCK_EVENTS,
      JSON.stringify(rows.map((row) => (row.id === eventId ? {...row, status: 'CONG_KHAI'} : row))),
    );
    return;
  }
  const {requireSupabaseClient} = await import('./supabaseClient');
  const {error} = await (requireSupabaseClient() as any).rpc('cong_bo_su_kien', {p_su_kien_id: eventId});
  if (error) throw mapDatabaseError(error);
}
