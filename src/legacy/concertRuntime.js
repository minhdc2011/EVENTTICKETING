// Transitional runtime retained during the component-by-component React migration.
import {loadTicketingCatalog} from '../services/ticketDataService';
import {runtimeConfig, getActiveEventContext} from '../config/runtime';
import {createSeatHold, releaseSeatHold} from '../services/bookingService';
import {subscribeBuyerAuth} from '../services/buyerAuthService';
import {taoBoTheoDoiPhienGiuCho} from '../domain/holdSessionGuard.js';
import {docCauHinhMuaVe} from '../services/purchaseConfigService';
import {subscribeToSeatUpdates} from '../services/seatRealtimeService';
import {subscribeToPriceUpdates} from '../services/priceRealtimeService';
import {buildHeldPriceSnapshot, describePriceConnectionStatus} from '../domain/pricePresentation.js';
import {isValidPrice, khopMaPhamViNghiemNgat} from '../domain/priceRealtime.js';
import {resolvePurchaseLimits, formatHoldLabel, DEFAULT_HOLD_MINUTES} from '../domain/purchaseLimits.js';
import {chuanHoaLoiGiuCho, laLoiVuotGioiHan} from '../domain/purchaseLimitError.js';
import {EVENT_DA_DANG_NHAP, EVENT_DA_XAC_MINH_OTP, laLoiCanDangNhap, laLoiCanOtp, phatYeuCauDangNhap, phatYeuCauOtp} from '../domain/loginRequired.js';
import {
  createPurchaseLimitNotice,
  describePurchaseLimits,
  formatLimitExplanation,
  formatSelectionCounter,
  remainingNoticeMs,
  shouldClearPurchaseLimitNotice,
} from '../domain/purchaseLimitPresentation.js';
import {
  dispatchToast,
  dispatchSeatTooltip,
  dispatchBookingModal,
} from '../domain/runtimeOverlays.js';

// ==========================================
      // 1. DATA DEFINITIONS & SEAT CATALOG
      // ==========================================
      const ZONES = {};
      const ZONE_KEY_BY_CODE = {
        VVIP_DIAMOND: 'VIP',
        VIP_PLATINUM_1: 'VIP',
        GA_STAND_1: 'STANDING',
        GA_STAND_2: 'STANDING',
        ZONE_A_T1: 'A',
        ZONE_B_T2: 'B',
        ZONE_CD_UP: 'C'
      };
      const ZONE_VISUAL_COLORS = {
        VVIP_DIAMOND: '#d8ff3e',
        VIP_PLATINUM_1: '#6ea8ff',
        GA_STAND_1: '#4ade80',
        GA_STAND_2: '#2dd4bf',
        ZONE_A_T1: '#ffb454',
        ZONE_B_T2: '#b98cff',
        ZONE_CD_UP: '#b9e986'
      };
      const DATABASE_STATUS_TO_UI = {
        TRONG: 'AVAILABLE',
        DA_BAN: 'SOLD',
        DANG_GIU: 'HELD',
        KHONG_MO_BAN: 'BLOCKED'
      };

      const FALLBACK_ZONES = [
        { KhuVucID: 1, MaKhuVuc: 'VVIP_DIAMOND', TenKhuVuc: 'VVIP Diamond Lounge', GiaVeNiemYet: 4500000, MauSacHex: '#D500F9' },
        { KhuVucID: 2, MaKhuVuc: 'VIP_PLATINUM_1', TenKhuVuc: 'VIP Platinum', GiaVeNiemYet: 3500000, MauSacHex: '#2979FF' },
        { KhuVucID: 4, MaKhuVuc: 'GA_STAND_1', TenKhuVuc: 'GA Fanzone Standing 1 (Khu A)', GiaVeNiemYet: 2200000, MauSacHex: '#00E676' },
        { KhuVucID: 5, MaKhuVuc: 'GA_STAND_2', TenKhuVuc: 'GA Fanzone Standing 2 (Khu B)', GiaVeNiemYet: 1800000, MauSacHex: '#76FF03' },
        { KhuVucID: 6, MaKhuVuc: 'ZONE_A_T1', TenKhuVuc: 'Khán đài A Tầng 1 (Tribune A)', GiaVeNiemYet: 1500000, MauSacHex: '#FF9100' },
        { KhuVucID: 7, MaKhuVuc: 'ZONE_B_T2', TenKhuVuc: 'Khán đài B Tầng 2 (Tribune B)', GiaVeNiemYet: 1200000, MauSacHex: '#FFC400' },
        { KhuVucID: 8, MaKhuVuc: 'ZONE_CD_UP', TenKhuVuc: 'Khán đài C-D Tầng cao (Upper Tier)', GiaVeNiemYet: 800000, MauSacHex: '#90A4AE' }
      ];

      // Compact fallback catalog mirrors the 48 records in data_seats.json.
      const FALLBACK_SEAT_STATUS = {
        1: ['DA_BAN', 'DA_BAN', 'TRONG', 'TRONG', 'DANG_GIU', 'TRONG', 'DA_BAN', 'DA_BAN', 'DA_BAN', 'TRONG', 'TRONG', 'TRONG'],
        2: ['DA_BAN', 'DA_BAN', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'DA_BAN', 'DA_BAN', 'TRONG', 'TRONG', 'DANG_GIU', 'TRONG'],
        6: ['DA_BAN', 'DA_BAN', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'DA_BAN', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'TRONG'],
        7: ['DA_BAN', 'DA_BAN', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'TRONG', 'TRONG']
      };
      const FALLBACK_SEAT_ROWS = { 1: ['A', 'B'], 2: ['C', 'D'], 6: ['E', 'F'], 7: ['G', 'H'] };
      const FALLBACK_SEAT_ID_OFFSETS = { 1: 0, 2: 12, 6: 24, 7: 36 };

      let seatsData = [];
      let selectedSeatIds = new Set();
      const standingQuantities = { GA_STAND_1: 0, GA_STAND_2: 0 };
      const STANDING_CAPACITY = { GA_STAND_1: 200, GA_STAND_2: 200 };
      const standingTickets = new Map();
      let currentZoneFilter = 'ALL';
      let currentSearchQuery = '';
      let holdTimerInterval = null;
      let holdTimeRemaining = 300; // 5 minutes (300 seconds)
      let pendingMapSeat = null;
      let pendingStandingZoneCode = null;
      let activeDetailZoneCode = null;
      let activeCameraZoneCode = null;
      let stadiumCameraFrame = null;
      let currentStadiumViewBox = [0, 0, 1000, 1000];
      let activeHoldId = null;
      let stopSeatRealtimeUpdates = null;
      let stopPriceRealtimeUpdates = null;
      let latestPriceSnapshot = null; // Map<KhuVucID, giá> mới nhất đã nhận
      let heldPriceSnapshot = null; // giá đóng băng cho vé đang giữ
      let hasPriceConnectedBefore = false;
      let priceScope = null;
      let activeInspectedSeat = null; // {seat, x, y} khi tooltip ghế đang mở
      let activeSvgTooltipTarget = null;
      let lastRealtimeConnectionStatus = null;
      let activeRuntimeRoot = null;
      let countdownInterval = null;
      let focusObserver = null;
      let saleStatusHandler = null;
      let retryButton = null;
      let retryHandler = null;
      let runtimeGeneration = 0;
      let isHoldRequestPending = false;
      let currentLimits = resolvePurchaseLimits(null);
      let activeLimitNotice = null;
      let limitNoticeTimer = null;
      const listenerCleanups = [];

      function getTotalSelectedCount() {
        let seatedCount = 0;
        selectedSeatIds.forEach(id => {
          if (!standingTickets.has(id)) seatedCount += 1;
        });
        return seatedCount + standingTickets.size;
      }

      function clearLimitNoticeTimer() {
        if (limitNoticeTimer) {
          window.clearTimeout(limitNoticeTimer);
          limitNoticeTimer = null;
        }
      }

      function renderPurchaseLimitNotice() {
        const alertEl = document.getElementById('concert-purchase-limit-alert');
        if (!alertEl) return;
        if (!activeLimitNotice) {
          alertEl.classList.add('hidden');
          alertEl.textContent = '';
          return;
        }
        alertEl.textContent = activeLimitNotice.message;
        alertEl.classList.remove('hidden');
      }

      function schedulePurchaseLimitNoticeDismiss(notice) {
        clearLimitNoticeTimer();
        const delay = Math.max(remainingNoticeMs(notice, Date.now()), 0) + 1;
        limitNoticeTimer = window.setTimeout(() => {
          if (activeLimitNotice !== notice) return;
          if (shouldClearPurchaseLimitNotice(notice, Date.now())) {
            activeLimitNotice = null;
            limitNoticeTimer = null;
            renderPurchaseLimitNotice();
          } else {
            schedulePurchaseLimitNoticeDismiss(notice);
          }
        }, delay);
      }

      function showPurchaseLimitNotice(notice) {
        if (!notice) return;
        activeLimitNotice = notice;
        renderPurchaseLimitNotice();
        schedulePurchaseLimitNoticeDismiss(notice);
      }

      function syncPurchaseLimitUI() {
        const limitCopy = describePurchaseLimits(currentLimits);
        const subcopy = document.getElementById('concert-seatmap-subcopy');
        if (subcopy) {
          subcopy.textContent = `Chọn phân khu, xem ghế trống và giữ tối đa ${currentLimits.maxPerOrder} vé trong một lượt đặt.${limitCopy.differ ? ` ${limitCopy.text}` : ''}`;
        }
        const limitNote = document.getElementById('concert-limit-note');
        if (limitNote) {
          const explanation = formatLimitExplanation(currentLimits);
          if (explanation) {
            limitNote.textContent = explanation;
            limitNote.classList.remove('hidden');
          } else {
            limitNote.textContent = '';
            limitNote.classList.add('hidden');
          }
        }
        const holdNote = document.getElementById('concert-hold-note');
        if (holdNote) {
          holdNote.textContent = `Bạn xem và chọn ghế tự do. Khi bấm Thanh toán, hệ thống yêu cầu đăng nhập và mã OTP gửi về email; ${formatHoldLabel(currentLimits.holdMinutes || DEFAULT_HOLD_MINUTES)} đếm ngược bắt đầu sau khi xác nhận. Trước đó người khác vẫn có thể chọn ghế bạn đang xem.`;
        }
        if (activeDetailZoneCode) {
          renderZoneDetailPanel();
        }
        updateSidebar();
      }

      async function loadCurrentPurchaseLimits() {
        try {
          const {eventDatabaseId} = getActiveEventContext();
          if (eventDatabaseId == null || eventDatabaseId === '') {
            return resolvePurchaseLimits(null);
          }
          const config = await docCauHinhMuaVe(eventDatabaseId);
          return resolvePurchaseLimits({
            maxTicketsPerOrder: config?.soVeToiDaMoiDon,
            holdMinutes: config?.thoiGianGiuChoPhut,
          });
        } catch {
          return resolvePurchaseLimits(null);
        }
      }

      function listen(target, type, handler) {
        if (!target) return;
        target.addEventListener(type, handler);
        listenerCleanups.push(() => target.removeEventListener(type, handler));
      }

      function getSaleStatus() {
        return document.body.dataset.saleStatus || 'UPCOMING';
      }

      function isTicketSelectionEnabled() {
        return getSaleStatus() === 'ON_SALE';
      }

      function getSaleRestrictionMessage() {
        const messages = {
          UPCOMING: 'Vé chưa mở bán. Bạn vẫn có thể zoom và xem chi tiết sơ đồ.',
          SOLD_OUT: 'Sự kiện hiện đã hết vé. Sơ đồ chỉ còn ở chế độ xem.',
          CLOSED: 'Thời gian bán vé đã kết thúc. Sơ đồ chỉ còn ở chế độ xem.'
        };
        return messages[getSaleStatus()] || 'Hiện chưa thể chọn vé.';
      }

      function syncSaleAvailabilityUI({announce = false} = {}) {
        const enabled = isTicketSelectionEnabled();
        const section = document.getElementById('seating-section');
        section?.classList.toggle('is-sale-readonly', !enabled);
        section?.setAttribute('data-sale-status', getSaleStatus());

        document.querySelectorAll('[data-camera-seat], .detail-seat, #detail-standing-minus, #detail-standing-plus, #detail-standing-add, #map-standing-minus, #map-standing-plus, #map-standing-action')
          .forEach(control => {
            if ('disabled' in control) control.disabled = !enabled;
            control.setAttribute('aria-disabled', String(!enabled));
          });

        const proceedButton = document.getElementById('btn-proceed-booking');
        if (proceedButton) proceedButton.disabled = !enabled || selectedSeatIds.size === 0 || isHoldRequestPending;

        if (!enabled && selectedSeatIds.size > 0) {
          selectedSeatIds.clear();
          standingTickets.clear();
          standingQuantities.GA_STAND_1 = 0;
          standingQuantities.GA_STAND_2 = 0;
          updateSidebar();
          renderSeats();
        }
        if (announce && !enabled) showToast(getSaleRestrictionMessage(), 'warning');
      }

      function setSeatingDataState(state, error) {
        const section = document.getElementById('seating-section');
        const container = document.getElementById('seating-data-state');
        const loading = document.getElementById('seating-data-loading');
        const errorPanel = document.getElementById('seating-data-error');
        container?.classList.toggle('hidden', state === 'ready');
        loading?.classList.toggle('hidden', state !== 'loading');
        errorPanel?.classList.toggle('hidden', state !== 'error');
        section?.classList.toggle('seating-data-unavailable', state === 'error');
        if (state === 'error') {
          console.error('Không thể tải dữ liệu sơ đồ:', error);
        }
      }

      function updateRealtimeConnectionStatus(status) {
        const badge = document.getElementById('realtime-connection-status');
        if (!badge) return;
        const content = {
          CONNECTING: ['is-connecting', 'Đang kết nối dữ liệu ghế'],
          CONNECTED: ['is-connected', 'Dữ liệu ghế trực tuyến'],
          DISCONNECTED: ['is-disconnected', 'Mất kết nối · đang thử lại'],
          ERROR: ['is-disconnected', 'Dữ liệu có thể chưa cập nhật']
        }[status] || ['is-connecting', 'Đang kết nối dữ liệu ghế'];
        badge.className = `realtime-connection-status ${content[0]}`;
        const text = badge.querySelector('strong');
        if (text) text.textContent = content[1];
        const shouldResync = status === 'CONNECTED' &&
          (lastRealtimeConnectionStatus === 'DISCONNECTED' || lastRealtimeConnectionStatus === 'ERROR');
        lastRealtimeConnectionStatus = status;
        if (shouldResync) void resyncSeatSnapshot();
      }

      async function resyncSeatSnapshot() {
        try {
          await loadDataFromDatabase();
          renderSeats();
          syncSaleAvailabilityUI();
          showToast('Đã đồng bộ lại trạng thái ghế mới nhất.', 'success');
        } catch (error) {
          console.warn('Không thể đồng bộ lại snapshot ghế:', error);
          updateRealtimeConnectionStatus('ERROR');
        }
      }

      function buildFallbackSeats() {
        return Object.entries(FALLBACK_SEAT_STATUS).flatMap(([zoneId, statuses]) => {
          const zone = FALLBACK_ZONES.find(item => item.KhuVucID === Number(zoneId));
          const rows = FALLBACK_SEAT_ROWS[zoneId];
          return statuses.map((status, index) => {
            const row = rows[Math.floor(index / 6)];
            const number = String((index % 6) + 1).padStart(2, '0');
            return {
              GheID: FALLBACK_SEAT_ID_OFFSETS[zoneId] + index + 1,
              KhuVucID: Number(zoneId),
              TenKhuVuc: zone.TenKhuVuc,
              SoHang: row,
              SoGhe: number,
              MaGheDayDu: `${zone.MaKhuVuc === 'VVIP_DIAMOND' ? 'VVIP' : zone.MaKhuVuc === 'VIP_PLATINUM_1' ? 'VIP1' : zone.MaKhuVuc === 'ZONE_A_T1' ? 'KDA' : 'KDB'}-${row}-${number}`,
              TrangThai: status,
              GiaVeNiemYet: zone.GiaVeNiemYet
            };
          });
        });
      }

      function normalizeZone(zone) {
        const zoneKey = ZONE_KEY_BY_CODE[zone.MaKhuVuc] || 'C';
        return {
          id: zone.KhuVucID,
          code: zone.MaKhuVuc,
          name: zone.TenKhuVuc,
          price: Number(zone.GiaVeNiemYet),
          color: zone.MauSacHex,
          zoneKey
        };
      }

      function normalizeSeat(seat, zoneById) {
        const zone = zoneById.get(Number(seat.KhuVucID));
        return {
          id: seat.MaGheDayDu,
          dbId: seat.GheID,
          zoneId: Number(seat.KhuVucID),
            zoneCode: zone ? zone.code : '',
          zoneKey: zone ? zone.zoneKey : 'C',
          zoneName: seat.TenKhuVuc,
          row: seat.SoHang,
          number: seat.SoGhe,
          price: Number(seat.GiaVeNiemYet),
          status: DATABASE_STATUS_TO_UI[seat.TrangThai] || 'HELD',
          sourceStatus: seat.TrangThai
        };
      }

      function applyRealtimeSeatUpdate(event) {
        const seat = seatsData.find(item =>
          item.id === event.seatCode ||
          (event.seatId != null && String(item.dbId) === String(event.seatId))
        );
        if (!seat || seat.visualOnly) return;

        seat.sourceStatus = event.status;
        seat.status = DATABASE_STATUS_TO_UI[event.status] || 'HELD';

        if (seat.status !== 'AVAILABLE' && selectedSeatIds.has(seat.id)) {
          selectedSeatIds.delete(seat.id);
          showToast(`Ghế ${seat.id} vừa thay đổi trạng thái và đã được bỏ khỏi tạm tính.`, 'warning');
          updateSidebar();
        }

        renderSeats();
        updateZonePresentation({includePricingCards: false});
      }

      function buildUpperTierVisualSeats() {
        const zone = ZONES.ZONE_CD_UP;
        if (!zone) return [];
        return Array.from({ length: 32 }, (_, index) => {
          const seatNumber = index + 1;
          const isBehindStage = seatNumber >= 13 && seatNumber <= 20;
          const isHeld = seatNumber % 13 === 0;
          const isSold = !isHeld && seatNumber % 7 === 0;
          return {
            id: `KDC-${String(301 + index)}`,
            dbId: `visual-upper-${seatNumber}`,
            zoneId: zone.id,
            zoneCode: zone.code,
            zoneKey: zone.zoneKey,
            zoneName: zone.name,
            row: 'U',
            number: String(seatNumber).padStart(2, '0'),
            price: zone.price,
            status: isBehindStage ? 'BLOCKED' : isHeld ? 'HELD' : isSold ? 'SOLD' : 'AVAILABLE',
            sourceStatus: isBehindStage ? 'KHONG_MO_BAN' : isHeld ? 'DANG_GIU' : isSold ? 'DA_BAN' : 'TRONG',
            visualOnly: true
          };
        });
      }

      async function loadDataFromDatabase() {
        let rawZones;
        let rawSeats;
        try {
          const catalog = await loadTicketingCatalog();
          rawZones = catalog.zones;
          rawSeats = catalog.seats;
        } catch (error) {
          if (!runtimeConfig.useMockData) throw error;
          rawZones = FALLBACK_ZONES;
          rawSeats = buildFallbackSeats();
          console.warn('Không tải được dữ liệu mock, sử dụng catalog dự phòng:', error.message);
        }

        Object.keys(ZONES).forEach(key => delete ZONES[key]);
        rawZones.map(normalizeZone).forEach(zone => {
          ZONES[zone.code] = zone;
          if (!ZONES[zone.zoneKey]) {
            ZONES[zone.zoneKey] = zone;
          }
        });
        seatsData = rawSeats.map(seat => normalizeSeat(seat, new Map(rawZones.map(zone => [Number(zone.KhuVucID), normalizeZone(zone)]))));
        if (!seatsData.some(seat => seat.zoneCode === 'ZONE_CD_UP')) {
          seatsData.push(...buildUpperTierVisualSeats());
        }
        // Giá realtime đã nhận không được bị catalog cũ ghi đè khi nạp lại.
        applyLatestPrices();
        updateZonePresentation({includePricingCards: false});
      }

      function updateZonePresentation({includePricingCards = true} = {}) {
        document.querySelectorAll('.stadium-svg-zone[data-zone-code]').forEach(shape => {
          const zone = ZONES[shape.dataset.zoneCode];
          if (zone) shape.dataset.price = zone.price;
        });
        document.querySelectorAll('#stadium-svg text.svg-zone-price[data-zone-code]').forEach(label => {
          const zone = ZONES[label.dataset.zoneCode];
          if (zone) label.textContent = laKhuHetVe(label.dataset.zoneCode) ? 'Hết vé' : formatVND(zone.price);
        });

        document.querySelectorAll('#seats-wrapper > .zone-block[data-zone-code]').forEach(block => {
          const zone = ZONES[block.dataset.zoneCode];
          if (!zone) return;
          const heading = block.querySelector('h3');
          const price = block.querySelector(':scope > div:first-of-type > span:last-child');
          if (heading) heading.textContent = `PHÂN KHU: ${zone.name.toUpperCase()}`;
          if (price) price.textContent = `${formatVND(zone.price)} / ${zone.code.startsWith('GA_STAND') ? 'vé' : 'ghế'}`;
        });

        document.querySelectorAll('.zone-tab').forEach(tab => {
          const zoneKey = tab.id.replace('tab-zone-', '');
          if (zoneKey === 'ALL') {
            const sellableSeatCount = seatsData.filter(seat => seat.status !== 'BLOCKED').length;
            tab.textContent = `Tất cả (${sellableSeatCount} ghế mở bán)`;
          } else if (ZONES[zoneKey]) {
            tab.textContent = ZONES[zoneKey].name;
          }
        });

        // Bảng giá chung (React) do GenericEventPage quản lý; luồng giá realtime không đụng vào.
        if (!includePricingCards) return;
        document.querySelectorAll('#pricing-section [data-zone-code]').forEach(card => {
          const zone = ZONES[card.dataset.zoneCode];
          if (!card || !zone) return;
          const title = card.querySelector('h3');
          const price = card.querySelector('h3 + div span:first-child');
          if (title) title.textContent = zone.name;
          if (price) price.textContent = new Intl.NumberFormat('vi-VN').format(zone.price);
        });
      }

      // ==========================================
      // 1b. REALTIME PRICE (KHU_VUC.GiaVeNiemYet)
      // ==========================================
      function applyLatestPrices() {
        if (!latestPriceSnapshot) return;
        const map = latestPriceSnapshot;
        new Set(Object.values(ZONES)).forEach(zone => {
          const price = map.get(Number(zone.id));
          if (price !== undefined) zone.price = price;
        });
        seatsData.forEach(seat => {
          const price = map.get(Number(seat.zoneId));
          if (price !== undefined) seat.price = price;
        });
        // Vé đã giữ giữ nguyên đơn giá chốt; chỉ vé chưa giữ theo giá mới.
        if (!activeHoldId) {
          standingTickets.forEach(ticket => {
            const zone = ZONES[ticket.zoneCode];
            if (zone) ticket.price = zone.price;
          });
        }
      }

      function refreshPriceUI({sidebar = true} = {}) {
        updateZonePresentation({includePricingCards: false});
        renderSeats();
        if (activeDetailZoneCode) renderZoneDetailPanel();
        if (pendingMapSeat || pendingStandingZoneCode) renderMapSelectionPanel();
        if (sidebar && selectedSeatIds.size > 0) updateSidebar();
        refreshOpenTooltips();
      }

      function handlePriceSnapshot(prices) {
        if (!prices || typeof prices.forEach !== 'function') return;
        const valid = new Map();
        prices.forEach((price, id) => {
          const key = Number(id);
          if (Number.isFinite(key) && isValidPrice(price)) valid.set(key, price);
        });
        if (valid.size === 0) return;
        latestPriceSnapshot = new Map([...(latestPriceSnapshot || []), ...valid]);
        applyLatestPrices();
        refreshPriceUI();
      }

      function handlePriceUpdate(event) {
        if (!event || event.type !== 'ZONE_PRICE_CHANGED') return;
        const id = Number(event.khuVucId);
        if (event.khuVucId === null || event.khuVucId === undefined || !Number.isFinite(id) || !isValidPrice(event.gia)) return;
        if (!khopMaPhamViNghiemNgat(event.suKienId, priceScope?.suKienId ?? null)) return;
        if (!khopMaPhamViNghiemNgat(event.suatDienId, priceScope?.suatDienId ?? null)) return;
        latestPriceSnapshot = new Map([...(latestPriceSnapshot || []), [id, event.gia]]);
        applyLatestPrices();
        refreshPriceUI();
      }

      function updatePriceConnectionStatus(status) {
        const description = describePriceConnectionStatus(status, {hasConnectedBefore: hasPriceConnectedBefore});
        if (status === 'CONNECTED' || status === 'LOCAL_ONLY') hasPriceConnectedBefore = true;
        const bar = document.getElementById('price-connection-status');
        if (!bar) return;
        bar.className = `et-price-status-bar et-price-status-bar--${description.tone}${description.visible ? '' : ' hidden'}`;
        bar.textContent = description.visible ? description.text : '';
      }

      function refreshOpenTooltips() {
        const tooltipEl = document.getElementById('svg-zone-tooltip');
        if (activeSvgTooltipTarget && tooltipEl?.classList.contains('is-visible')) {
          renderSvgZoneTooltipContent(activeSvgTooltipTarget, tooltipEl);
        }
        if (activeInspectedSeat) {
          const seat = seatsData.find(item => item.id === activeInspectedSeat.seat.id) || activeInspectedSeat.seat;
          activeInspectedSeat.seat = seat;
          dispatchSeatTooltipFor(seat, activeInspectedSeat.x, activeInspectedSeat.y);
        }
      }

      // Đơn giá một vé: ưu tiên giá đã đóng băng khi đang giữ chỗ.
      function getTicketUnitPrice(ticketId, ticket) {
        if (activeHoldId && heldPriceSnapshot) {
          const heldSeat = heldPriceSnapshot.seats.find(item => item.MaGheDayDu === ticketId);
          if (heldSeat) return heldSeat.unitPrice;
          const heldLine = heldPriceSnapshot.standingLines.find(line => line.zoneCode === ticket.zoneCode);
          if (heldLine && standingTickets.has(ticketId)) return heldLine.unitPrice;
        }
        return ticket.price;
      }

      function freezeHeldPrices(hold) {
        const standing = {};
        standingTickets.forEach(ticket => { standing[ticket.zoneCode] = (standing[ticket.zoneCode] || 0) + 1; });
        const items = Array.isArray(hold?.items)
          ? hold.items.map(item => standingTickets.has(item?.ticketCode)
            ? {...item, ticketCode: undefined, zoneCode: item.zoneCode ?? standingTickets.get(item.ticketCode).zoneCode}
            : item)
          : [];
        heldPriceSnapshot = buildHeldPriceSnapshot({
          selectedSeats: [...selectedSeatIds]
            .map(id => seatsData.find(seat => seat.id === id))
            .filter(Boolean)
            .map(seat => ({GheID: seat.dbId, MaGheDayDu: seat.id, KhuVucID: seat.zoneId, GiaVeNiemYet: seat.price})),
          standing,
          zones: [...new Set(Object.values(ZONES))].map(zone => ({KhuVucID: zone.id, MaKhuVuc: zone.code, GiaVeNiemYet: zone.price})),
          holdRecord: {...hold, items},
          latestPriceMap: latestPriceSnapshot
        });
      }

      function mountZonesOnStadiumMap() {
        const svg = document.getElementById('stadium-svg');
        if (!svg || svg.dataset.ready === 'true') return;
        const tooltipEl = document.getElementById('svg-zone-tooltip');
        if (tooltipEl && tooltipEl.parentElement !== document.body) {
          document.body.appendChild(tooltipEl);
        }
        buildOvalStadiumSectors();
        svg.dataset.ready = 'true';

        svg.querySelectorAll('#oval-stadium-root .stadium-svg-zone').forEach(zoneShape => {
          const zoneCode = zoneShape.dataset.zoneCode;
          const zone = ZONES[zoneCode];
          if (zone) {
            zoneShape.dataset.price = zone.price;
            zoneShape.dataset.name = zone.name;
          }

          listen(zoneShape, 'mouseenter', showSvgZoneTooltip);
          listen(zoneShape, 'mousemove', moveSvgZoneTooltip);
          listen(zoneShape, 'mouseleave', hideSvgZoneTooltip);
          listen(zoneShape, 'focus', showSvgZoneTooltip);
          listen(zoneShape, 'blur', hideSvgZoneTooltip);
          listen(zoneShape, 'click', () => selectTicketFromSvgZone(zoneCode));
          listen(zoneShape, 'keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              selectTicketFromSvgZone(zoneCode);
            }
          });
        });
        listen(document.getElementById('stadium-reset-view'), 'click', resetStadiumCamera);
      }

      function pointOnEllipse(cx, cy, rx, ry, angle) {
        const radians = angle * Math.PI / 180;
        return [cx + rx * Math.cos(radians), cy + ry * Math.sin(radians)];
      }

      function ellipticalSectorPath(cx, cy, outerRx, outerRy, innerRx, innerRy, startAngle, endAngle) {
        const outerStart = pointOnEllipse(cx, cy, outerRx, outerRy, startAngle);
        const outerEnd = pointOnEllipse(cx, cy, outerRx, outerRy, endAngle);
        const innerEnd = pointOnEllipse(cx, cy, innerRx, innerRy, endAngle);
        const innerStart = pointOnEllipse(cx, cy, innerRx, innerRy, startAngle);
        const largeArc = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
        return `M ${outerStart[0].toFixed(2)} ${outerStart[1].toFixed(2)} A ${outerRx} ${outerRy} 0 ${largeArc} 1 ${outerEnd[0].toFixed(2)} ${outerEnd[1].toFixed(2)} L ${innerEnd[0].toFixed(2)} ${innerEnd[1].toFixed(2)} A ${innerRx} ${innerRy} 0 ${largeArc} 0 ${innerStart[0].toFixed(2)} ${innerStart[1].toFixed(2)} Z`;
      }

      function buildOvalStadiumSectors() {
        const layer = document.getElementById('oval-sector-layer');
        if (!layer || layer.children.length) return;
        const ns = 'http://www.w3.org/2000/svg';
        const sectorConfigs = [];

        for (let index = 0; index < 10; index++) {
          sectorConfigs.push({
            start: 150 + index * 24,
            end: 150 + (index + 1) * 24,
            radii: [455, 405, 365, 325],
            zoneCode: 'ZONE_CD_UP',
            zoneFilter: 'C',
            color: '#a9cb73',
            tier: 'Khán đài C · Upper Tier'
          });
        }

        [[150,178],[178,206],[206,234]].forEach(([start,end]) => sectorConfigs.push({ start,end,radii:[350,315,280,247],zoneCode:'ZONE_A_T1',zoneFilter:'A',color:'#f0b44e',tier:'Khán đài A · Tầng 1' }));
        [[306,334],[334,362],[362,390]].forEach(([start,end]) => sectorConfigs.push({ start,end,radii:[350,315,280,247],zoneCode:'ZONE_B_T2',zoneFilter:'B',color:'#9b7af0',tier:'Khán đài B · Tầng 2' }));

        const vvipCodes = ['105','104','106'];
        [[234,258],[258,282],[282,306]].forEach(([start,end],index) => sectorConfigs.push({ start,end,radii:[272,240,224,196],zoneCode:'VVIP_DIAMOND',zoneFilter:'VIP',color:'#e5bc38',tier:`VVIP Lounge · Sector ${vvipCodes[index]}`,sectorCode:vvipCodes[index] }));
        [[234,258],[258,282],[282,306]].forEach(([start,end]) => sectorConfigs.push({ start,end,radii:[350,315,280,247],zoneCode:'VIP_PLATINUM_1',zoneFilter:'VIP_PLATINUM_1',color:'#6f95ed',tier:'VIP Platinum' }));

        sectorConfigs.forEach((config,index) => {
          const [outerRx,outerRy,innerRx,innerRy] = config.radii;
          const path = document.createElementNS(ns,'path');
          path.setAttribute('d', ellipticalSectorPath(500,470,outerRx,outerRy,innerRx,innerRy,config.start,config.end));
          path.setAttribute('class','stadium-svg-zone oval-sector');
          path.setAttribute('tabindex','0');
          path.setAttribute('role','button');
          path.dataset.zoneCode = config.zoneCode;
          path.dataset.zoneFilter = config.zoneFilter;
          path.dataset.tier = config.tier;
          path.dataset.name = config.tier;
          path.dataset.price = ZONES[config.zoneCode]?.price || 0;
          path.dataset.available = getZoneAvailability(config.zoneCode);
          if (config.sectorCode) path.dataset.sectorCode = config.sectorCode;
          path.style.setProperty('--zone-color',config.color);
          path.setAttribute('aria-label',config.tier);
          layer.appendChild(path);
        });

        [[30,70],[70,110],[110,150]].forEach(([start,end]) => {
          const path = document.createElementNS(ns,'path');
          path.setAttribute('d', ellipticalSectorPath(500,470,455,405,365,325,start,end));
          path.setAttribute('class','oval-sector blocked-sector');
          path.setAttribute('aria-hidden','true');
          layer.appendChild(path);
        });
      }

      function getZoneAvailability(zoneCode) {
        if (zoneCode in STANDING_CAPACITY) return Math.max(0, STANDING_CAPACITY[zoneCode] - [...standingTickets.values()].filter(ticket => ticket.zoneCode === zoneCode).length);
        return seatsData.filter(seat => seat.zoneCode === zoneCode && seat.status === 'AVAILABLE' && !selectedSeatIds.has(seat.id)).length;
      }

      // Hết vé thật (không tính ghế người xem đang chọn): ẩn giá của khu.
      function laKhuHetVe(zoneCode) {
        if (zoneCode in STANDING_CAPACITY) return STANDING_CAPACITY[zoneCode] <= 0;
        const seats = seatsData.filter(seat => seat.zoneCode === zoneCode && seat.status !== 'BLOCKED');
        return seats.length > 0 && !seats.some(seat => seat.status === 'AVAILABLE');
      }

      function showSvgZoneTooltip(event) {
        const target = event.currentTarget;
        const tooltipEl = document.getElementById('svg-zone-tooltip');
        if (!target || !tooltipEl) return;
        activeSvgTooltipTarget = target;
        renderSvgZoneTooltipContent(target, tooltipEl);
        tooltipEl.classList.add('is-visible');
        tooltipEl.setAttribute('aria-hidden', 'false');
        moveSvgZoneTooltip(event);
      }

      function renderSvgZoneTooltipContent(target, tooltipEl) {
        const zoneCode = target.dataset.zoneCode;
        const zone = ZONES[zoneCode];
        const color = ZONE_VISUAL_COLORS[zoneCode] || zone?.color || '#d8ff3e';
        const available = getZoneAvailability(zoneCode);
        const availabilityText = available === 0 ? 'Hết vé' : `${available} chỗ`;
        const priceRow = laKhuHetVe(zoneCode)
          ? ''
          : `<div class="svg-tooltip-meta"><span>Giá niêm yết</span><strong>${formatVND(zone?.price || Number(target.dataset.price))}</strong></div>`;
        tooltipEl.style.setProperty('--tooltip-color', color);
        tooltipEl.innerHTML = `
          <div class="svg-tooltip-kicker">${target.dataset.tier || 'Phân khu sân vận động'}</div>
          <div class="svg-tooltip-title">${zone?.name || target.dataset.name}</div>
          ${priceRow}
          <div class="svg-tooltip-meta"><span>Trạng thái</span><strong>${availabilityText}</strong></div>
        `;
      }

      function moveSvgZoneTooltip(event) {
        const tooltipEl = document.getElementById('svg-zone-tooltip');
        if (!tooltipEl || !tooltipEl.classList.contains('is-visible')) return;
        const fallbackRect = event.currentTarget?.getBoundingClientRect?.();
        const clientX = Number.isFinite(event.clientX) && event.clientX > 0 ? event.clientX : (fallbackRect?.left || 0) + (fallbackRect?.width || 0) / 2;
        const clientY = Number.isFinite(event.clientY) && event.clientY > 0 ? event.clientY : (fallbackRect?.top || 0) + (fallbackRect?.height || 0) / 2;
        const viewportPadding = 12;
        const pointerGap = 16;
        const tooltipWidth = tooltipEl.offsetWidth || 280;
        const tooltipHeight = tooltipEl.offsetHeight || 150;

        let left = clientX + pointerGap;
        if (left + tooltipWidth > window.innerWidth - viewportPadding) {
          left = clientX - tooltipWidth - pointerGap;
        }
        left = Math.max(viewportPadding, Math.min(left, window.innerWidth - tooltipWidth - viewportPadding));

        let top = clientY - tooltipHeight - pointerGap;
        if (top < viewportPadding) {
          top = clientY + pointerGap;
        }
        top = Math.max(viewportPadding, Math.min(top, window.innerHeight - tooltipHeight - viewportPadding));

        tooltipEl.style.left = `${Math.round(left)}px`;
        tooltipEl.style.top = `${Math.round(top)}px`;
      }

      function hideSvgZoneTooltip() {
        const tooltipEl = document.getElementById('svg-zone-tooltip');
        activeSvgTooltipTarget = null;
        if (!tooltipEl) return;
        tooltipEl.classList.remove('is-visible');
        tooltipEl.setAttribute('aria-hidden', 'true');
      }

      function selectTicketFromSvgZone(zoneCode) {
        const zone = ZONES[zoneCode];
        if (!zone) return;
        currentZoneFilter = ZONE_KEY_BY_CODE[zoneCode] || zoneCode;
        updateActiveZoneTab(currentZoneFilter);
        focusStadiumZone(zoneCode);
      }

      function getCameraViewBox(zoneCode) {
        const views = {
          VVIP_DIAMOND: [300, 165, 400, 260],
          VIP_PLATINUM_1: [265, 85, 470, 260],
          ZONE_A_T1: [40, 160, 400, 520],
          ZONE_B_T2: [560, 160, 400, 520],
          ZONE_CD_UP: [170, 35, 660, 300],
          GA_STAND_1: [280, 285, 440, 330],
          GA_STAND_2: [280, 285, 440, 330]
        };
        return views[zoneCode] || [0,0,1000,1000];
      }

      function animateStadiumViewBox(targetViewBox, duration = 360, onComplete = null) {
        const svg = document.getElementById('stadium-svg');
        if (!svg) return;
        if (stadiumCameraFrame) clearTimeout(stadiumCameraFrame);
        svg.querySelector(':scope > animate[data-camera-animation]')?.remove();
        svg.classList.add('is-camera-moving');
        const startViewBox = svg.getAttribute('viewBox') || currentStadiumViewBox.join(' ');
        const targetValue = targetViewBox.join(' ');
        const animation = document.createElementNS('http://www.w3.org/2000/svg','animate');
        animation.dataset.cameraAnimation = 'true';
        animation.setAttribute('attributeName','viewBox');
        animation.setAttribute('from',startViewBox);
        animation.setAttribute('to',targetValue);
        animation.setAttribute('dur',`${duration}ms`);
        animation.setAttribute('calcMode','spline');
        animation.setAttribute('keySplines','.22 1 .36 1');
        animation.setAttribute('fill','freeze');
        svg.appendChild(animation);
        animation.beginElement();
        stadiumCameraFrame = setTimeout(() => {
          svg.setAttribute('viewBox',targetViewBox.map(value => value.toFixed(2)).join(' '));
          currentStadiumViewBox = [...targetViewBox];
          animation.remove();
          svg.classList.remove('is-camera-moving');
          stadiumCameraFrame = null;
          if (typeof onComplete === 'function') onComplete();
        }, duration + 20);
      }

      function focusStadiumZone(zoneCode) {
        const svg = document.getElementById('stadium-svg');
        if (!svg) return;
        activeCameraZoneCode = zoneCode;
        activeDetailZoneCode = null;
        svg.classList.add('is-camera-zoomed');
        document.getElementById('stadium-reset-view')?.classList.add('is-visible');
        document.getElementById('stadium-seat-layer')?.replaceChildren();
        animateStadiumViewBox(getCameraViewBox(zoneCode), 360, () => {
          if (activeCameraZoneCode === zoneCode && !zoneCode.startsWith('GA_STAND')) {
            renderCameraSeats(zoneCode);
          }
        });
        if (zoneCode.startsWith('GA_STAND')) {
          showStandingSelectionPanel(zoneCode);
        } else {
          pendingStandingZoneCode = null;
          pendingMapSeat = null;
          renderMapSelectionPanel();
        }
        renderSeats();
      }

      function resetStadiumCamera() {
        const svg = document.getElementById('stadium-svg');
        activeCameraZoneCode = null;
        activeDetailZoneCode = null;
        pendingStandingZoneCode = null;
        pendingMapSeat = null;
        currentZoneFilter = 'ALL';
        updateActiveZoneTab('ALL');
        document.getElementById('stadium-reset-view')?.classList.remove('is-visible');
        document.getElementById('stadium-seat-layer')?.replaceChildren();
        renderMapSelectionPanel();
        svg?.classList.remove('is-camera-zoomed');
        renderSeats();
        animateStadiumViewBox([0,0,1000,1000], 320);
      }

      function renderCameraSeats(zoneCode) {
        const layer = document.getElementById('stadium-seat-layer');
        const zone = ZONES[zoneCode];
        if (!layer || !zone) return;
        layer.replaceChildren();
        const ns = 'http://www.w3.org/2000/svg';
        const zoneSeats = seatsData.filter(seat => seat.zoneCode === zoneCode && !seat.visualOnly);
        if (!zoneSeats.length) return;

        const heading = document.createElementNS(ns,'text');
        heading.setAttribute('class','camera-zone-heading');
        const subheading = document.createElementNS(ns,'text');
        subheading.setAttribute('class','camera-zone-subheading');
        heading.textContent = zone.name;
        subheading.textContent = `Giá vé: ${formatVND(zone.price)} | Còn trống: ${getZoneAvailability(zoneCode)} ghế`;

        const layoutByZone = {
          VVIP_DIAMOND: {
            header:[310,175,220,32], heading:[420,188], headingWidth:170, angles:[234,306],
            rows:{ A:{ outer:[248,218], inner:[224,196] }, B:{ outer:[272,240], inner:[248,218] } }
          },
          VIP_PLATINUM_1: {
            header:[282,96,226,34], heading:[395,109], headingWidth:160, angles:[234,306],
            rows:{ C:{ outer:[315,281], inner:[280,247] }, D:{ outer:[350,315], inner:[315,281] } }
          },
          ZONE_A_T1: {
            header:[55,171,236,34], heading:[173,184], headingWidth:180, angles:[150,234],
            rows:{ E:{ outer:[315,281], inner:[280,247] }, F:{ outer:[350,315], inner:[315,281] } }
          },
          ZONE_B_T2: {
            header:[575,171,236,34], heading:[693,184], headingWidth:180, angles:[306,390],
            rows:{ G:{ outer:[315,281], inner:[280,247] }, H:{ outer:[350,315], inner:[315,281] } }
          }
        };
        const layout = layoutByZone[zoneCode];
        if (!layout) return;
        heading.setAttribute('x',layout.heading[0]); heading.setAttribute('y',layout.heading[1]);
        heading.setAttribute('textLength',layout.headingWidth);
        heading.setAttribute('lengthAdjust','spacingAndGlyphs');
        subheading.setAttribute('x',layout.heading[0]); subheading.setAttribute('y',layout.heading[1]+11);
        const headerBackdrop = document.createElementNS(ns,'rect');
        headerBackdrop.setAttribute('class','camera-zone-header-bg');
        headerBackdrop.setAttribute('x',layout.header[0]);
        headerBackdrop.setAttribute('y',layout.header[1]);
        headerBackdrop.setAttribute('width',layout.header[2]);
        headerBackdrop.setAttribute('height',layout.header[3]);
        headerBackdrop.setAttribute('rx','5');

        [...new Set(zoneSeats.map(seat => String(seat.row).toUpperCase()))].forEach(row => {
          const rowLayout = layout.rows[row];
          if (!rowLayout) return;
          const rowSeats = zoneSeats.filter(seat => String(seat.row).toUpperCase() === row).sort((a,b) => Number(a.number)-Number(b.number));
          const angleStep = (layout.angles[1] - layout.angles[0]) / rowSeats.length;
          rowSeats.forEach((seat,index) => {
            const startAngle = layout.angles[0] + angleStep * index;
            const endAngle = startAngle + angleStep;
            const middleAngle = (startAngle + endAngle) / 2;
            const center = pointOnEllipse(
              500,470,
              (rowLayout.outer[0] + rowLayout.inner[0]) / 2,
              (rowLayout.outer[1] + rowLayout.inner[1]) / 2,
              middleAngle
            );
            const group = document.createElementNS(ns,'g');
            const selected = selectedSeatIds.has(seat.id);
            const stateClass = selected ? 'selected' : seat.status === 'SOLD' ? 'sold' : seat.status === 'HELD' ? 'held' : 'available';
            group.setAttribute('class',`camera-seat-cell ${stateClass}`);
            group.setAttribute('tabindex',seat.status === 'AVAILABLE' ? '0' : '-1');
            group.setAttribute('role','button');
            group.dataset.seatId = seat.id;
            group.setAttribute('aria-label',`Ghế ${seat.id}, ${seat.sourceStatus}, ${formatVND(seat.price)}`);
            const nativeTitle = document.createElementNS(ns,'title');
            nativeTitle.textContent = `${seat.id} · ${seat.sourceStatus} · ${formatVND(seat.price)}`;
            // Ghế là chấm tròn (kiểu Ticketmaster); bán kính theo bề dày vành và độ dài cung của ghế.
            const tile = document.createElementNS(ns,'circle');
            const thickness = ((rowLayout.outer[0] - rowLayout.inner[0]) + (rowLayout.outer[1] - rowLayout.inner[1])) / 2;
            const arcLength = ((rowLayout.outer[0] + rowLayout.inner[0] + rowLayout.outer[1] + rowLayout.inner[1]) / 4)
              * ((endAngle - startAngle) * Math.PI / 180);
            tile.setAttribute('cx',center[0].toFixed(1));
            tile.setAttribute('cy',center[1].toFixed(1));
            tile.setAttribute('r',Math.max(3, Math.min(thickness, arcLength) * 0.36).toFixed(1));
            const label = document.createElementNS(ns,'text');
            label.setAttribute('x',center[0].toFixed(1));
            label.setAttribute('y',center[1].toFixed(1));
            label.textContent = `${row}-${String(seat.number).padStart(2,'0')}`;
            group.append(nativeTitle,tile,label);
            if (seat.status === 'SOLD') {
              const slash = document.createElementNS(ns,'line');
              slash.setAttribute('class','seat-cell-slash');
              slash.setAttribute('x1',(center[0]-8).toFixed(1));
              slash.setAttribute('y1',(center[1]+5).toFixed(1));
              slash.setAttribute('x2',(center[0]+8).toFixed(1));
              slash.setAttribute('y2',(center[1]-5).toFixed(1));
              group.appendChild(slash);
            }
            // Đủ số vé tối đa: ghế còn trống chưa chọn hiện dấu cấm (tròn gạch đỏ), ghế đã chọn vẫn bấm được để bỏ chọn.
            if (seat.status === 'AVAILABLE' && !selected && getTotalSelectedCount() >= currentLimits.maxPerOrder) {
              group.classList.add('limit');
              const mark = document.createElementNS(ns,'g');
              mark.setAttribute('class','seat-limit-mark');
              const ring = document.createElementNS(ns,'circle');
              ring.setAttribute('cx',center[0].toFixed(1)); ring.setAttribute('cy',center[1].toFixed(1)); ring.setAttribute('r','11');
              const bar = document.createElementNS(ns,'line');
              bar.setAttribute('x1',(center[0]-7.8).toFixed(1)); bar.setAttribute('y1',(center[1]+7.8).toFixed(1));
              bar.setAttribute('x2',(center[0]+7.8).toFixed(1)); bar.setAttribute('y2',(center[1]-7.8).toFixed(1));
              mark.append(ring,bar);
              group.appendChild(mark);
              group.setAttribute('aria-label',`${group.getAttribute('aria-label')}, đã chọn đủ ${currentLimits.maxPerOrder} vé nên không chọn thêm được`);
            }
            if (seat.status === 'AVAILABLE' || selected) {
              group.addEventListener('click',event => { event.stopPropagation(); showSeatSelectionPanel(seat); });
              group.addEventListener('dblclick',event => { event.stopPropagation(); handleSeatClick(seat); showSeatSelectionPanel(seat); });
              group.addEventListener('keydown',event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); showSeatSelectionPanel(seat); } });
            } else {
              group.addEventListener('click',event => { event.stopPropagation(); showSeatSelectionPanel(seat); });
            }
            group.addEventListener('mouseenter', event => showSeatTooltip(event, seat));
            group.addEventListener('mousemove', moveSeatTooltip);
            group.addEventListener('mouseleave', hideSeatTooltip);
            group.addEventListener('focus', event => showSeatTooltip(event, seat));
            group.addEventListener('blur', hideSeatTooltip);
            layer.appendChild(group);
          });

        });
        layer.append(headerBackdrop,heading,subheading);
      }

      function updateActiveZoneTab(zoneKey) {
        document.querySelectorAll('.zone-tab').forEach(tab => {
          const isActive = tab.id === `tab-zone-${zoneKey}`;
          tab.classList.toggle('active-gold-tab', isActive);
          tab.classList.toggle('ghost-tab', !isActive);
        });
      }

      function renderZoneDetailPanel() {
        const panel = document.getElementById('zone-detail-panel');
        const zone = ZONES[activeDetailZoneCode];
        if (!panel || !zone) return;

        const color = ZONE_VISUAL_COLORS[zone.code] || zone.color || '#d8ff3e';
        const zoneSeats = seatsData.filter(seat => seat.zoneCode === zone.code && !seat.visualOnly);
        const availableCount = zone.code.startsWith('GA_STAND')
          ? getZoneAvailability(zone.code)
          : zoneSeats.filter(seat => seat.status === 'AVAILABLE' && !selectedSeatIds.has(seat.id)).length;
        panel.classList.add('is-active');
        panel.style.setProperty('--detail-color', color);

        const header = `
          <div class="zone-detail-header">
            <div>
              <div class="zone-detail-kicker">Chi tiết phân khu · Database drilldown</div>
              <h3 class="zone-detail-name">${zone.name}</h3>
            </div>
            <div class="zone-detail-stats">
              <div class="zone-detail-stat"><span>Giá niêm yết</span><strong class="accent">${formatVND(zone.price)}</strong></div>
              <div class="zone-detail-stat"><span>Còn trống</span><strong>${availableCount} ${zone.code.startsWith('GA_STAND') ? 'vé' : 'ghế'}</strong></div>
            </div>
          </div>
        `;

        if (zone.code.startsWith('GA_STAND')) {
          panel.innerHTML = `${header}
            <div class="detail-standing-card">
              <div class="detail-standing-copy">
                <strong>Vé đứng tự do · Không đánh số ghế</strong>
                <p>Chọn số lượng, sau đó thêm vào tạm tính. Tối đa ${currentLimits.maxPerOrder} vé mỗi lượt đặt.${currentLimits.cappedByServer ? ` ${describePurchaseLimits(currentLimits).text}` : ''}</p>
              </div>
              <div class="detail-standing-actions">
                <div class="detail-standing-qty" aria-label="Số lượng vé ${zone.name}">
                  <button type="button" id="detail-standing-minus" aria-label="Giảm số lượng">−</button>
                  <span id="detail-standing-count-${zone.code}">${standingQuantities[zone.code]}</span>
                  <button type="button" id="detail-standing-plus" aria-label="Tăng số lượng">+</button>
                </div>
                <button type="button" id="detail-standing-add" class="detail-standing-add">Thêm vào tạm tính</button>
              </div>
            </div>`;
          panel.querySelector('#detail-standing-minus')?.addEventListener('click', () => window.updateStandingQuantity(zone.code, -1));
          panel.querySelector('#detail-standing-plus')?.addEventListener('click', () => window.updateStandingQuantity(zone.code, 1));
          panel.querySelector('#detail-standing-add')?.addEventListener('click', () => window.addStandingTickets(zone.code));
          return;
        }

        if (zoneSeats.length === 0) {
          panel.innerHTML = `${header}<div class="zone-detail-empty"><span class="zone-detail-empty-icon">DB</span><div><strong>Chưa có bản ghi ghế mẫu trong bảng GHE</strong><p>Phân khu vẫn được hiển thị trên sơ đồ tổng quan nhưng chưa có dữ liệu hàng/cột để chọn chi tiết.</p></div></div>`;
          return;
        }

        const rows = [...new Set(zoneSeats.map(seat => String(seat.row).toUpperCase()))];
        const rowsMarkup = rows.map(row => {
          const seats = zoneSeats
            .filter(seat => String(seat.row).toUpperCase() === row)
            .sort((a, b) => Number.parseInt(a.number, 10) - Number.parseInt(b.number, 10));
          const seatsMarkup = seats.map(seat => {
            const selected = selectedSeatIds.has(seat.id);
            const stateClass = selected ? 'selected' : seat.status === 'SOLD' ? 'sold' : seat.status === 'HELD' ? 'held' : seat.status === 'BLOCKED' ? 'blocked' : 'available';
            const sourceLabel = selected ? 'Đang chọn' : seat.sourceStatus === 'DA_BAN' ? 'Đã bán' : seat.sourceStatus === 'DANG_GIU' ? 'Đang giữ' : 'Còn trống';
            const disabled = seat.status !== 'AVAILABLE' ? 'disabled' : '';
            return `<button type="button" class="detail-seat ${stateClass}" data-detail-seat-id="${seat.id}" ${disabled} aria-label="Ghế ${seat.id}, ${sourceLabel}, ${formatVND(seat.price)}">
              <span class="detail-seat-number">${seat.number}</span>
              <span class="detail-seat-code">${seat.id}</span>
            </button>`;
          }).join('');
          return `<div class="detail-seat-row"><div class="detail-row-label">Hàng ${row}</div><div class="detail-row-grid">${seatsMarkup}</div></div>`;
        }).join('');

        panel.innerHTML = `${header}
          <div class="detail-seat-legend">
            <span><i class="legend-available"></i>Trống · TRONG</span>
            <span><i class="legend-sold"></i>Đã bán · DA_BAN</span>
            <span><i class="legend-held"></i>Đang giữ · DANG_GIU</span>
          </div>
          <div class="detail-seat-rows">${rowsMarkup}</div>`;

        panel.querySelectorAll('[data-detail-seat-id]').forEach(button => {
          const seat = seatsData.find(item => item.id === button.dataset.detailSeatId);
          if (seat) {
            if (seat.status === 'AVAILABLE') {
              button.addEventListener('click', () => handleSeatClick(seat));
            }
            button.addEventListener('mouseenter', event => showSeatTooltip(event, seat));
            button.addEventListener('mousemove', moveSeatTooltip);
            button.addEventListener('mouseleave', hideSeatTooltip);
            button.addEventListener('focus', event => showSeatTooltip(event, seat));
            button.addEventListener('blur', hideSeatTooltip);
          }
        });
      }

      function positionSeatOnStadiumRing(seatEl, seat) {
        const seatNumber = Number.parseInt(seat.number, 10) || 1;
        let ring = 'inner';
        let angle = 0;
        let radiusX = 29;
        let radiusY = 27;

        if (seat.zoneCode === 'ZONE_CD_UP') {
          ring = 'outer';
          const step = 360 / 32;
          angle = -90 + step * (seatNumber - 0.5);
          radiusX = 43;
          radiusY = 40.5;
        } else {
          const row = String(seat.row).toUpperCase();
          const outerRowOrder = { E: 0, A: 1, C: 2, G: 3 };
          const innerRowOrder = { F: 0, B: 1, D: 2, H: 3 };
          const isMiddleRing = Object.prototype.hasOwnProperty.call(outerRowOrder, row);
          const groupIndex = isMiddleRing
            ? outerRowOrder[row]
            : (innerRowOrder[row] ?? 1);
          const groupArc = 75;
          const groupStart = 120 + groupIndex * groupArc;
          const step = groupArc / 6;

          // Hai vòng ghế đang bán chỉ chạy trên cung 300°, chừa trống hoàn toàn
          // phần phía sau Main Stage. Mỗi phân khu chiếm một phần cung bằng nhau.
          angle = groupStart + step * (Math.max(1, Math.min(6, seatNumber)) - 0.5);
          ring = isMiddleRing ? 'middle' : 'inner';
          radiusX = isMiddleRing ? 35.5 : 28.5;
          radiusY = isMiddleRing ? 33 : 26;
        }

        const radians = angle * Math.PI / 180;
        const x = 50 + radiusX * Math.cos(radians);
        const y = 50 + radiusY * Math.sin(radians);
        const tangentAngle = angle + 90;

        seatEl.classList.add('stadium-ring-seat');
        seatEl.style.left = `${x.toFixed(2)}%`;
        seatEl.style.top = `${y.toFixed(2)}%`;
        seatEl.style.setProperty('--seat-angle', `${tangentAngle.toFixed(2)}deg`);
        seatEl.style.setProperty('--seat-text-angle', `${(-tangentAngle).toFixed(2)}deg`);
        seatEl.dataset.ring = ring;
      }

      function renderMapSelectionPanel() {
        const panel = document.getElementById('map-selection-panel');
        if (!panel) return;

        if (pendingMapSeat) {
          const seat = seatsData.find(item => item.id === pendingMapSeat.id) || pendingMapSeat;
          const isSelected = selectedSeatIds.has(seat.id);
          const unavailable = seat.status === 'SOLD' || seat.status === 'HELD';
          const limitReached = !isSelected && getTotalSelectedCount() >= currentLimits.maxPerOrder;
          const statusLabel = seat.status === 'SOLD'
            ? 'Đã bán'
            : seat.status === 'HELD'
              ? 'Đang được giữ'
              : isSelected ? 'Đang chọn' : 'Còn trống';
          const actionLabel = isSelected
            ? 'Bỏ chọn ghế này'
            : unavailable ? statusLabel : limitReached ? 'Đã chọn đủ vé' : 'Thêm vào lựa chọn';
          const shortZone = {VVIP_DIAMOND: 'VVIP', VIP_PLATINUM_1: 'VIP', ZONE_A_T1: 'A', ZONE_B_T2: 'B', ZONE_CD_UP: 'C–D'}[seat.zoneCode] || seat.zoneName;
          const reason = unavailable
            ? (seat.status === 'SOLD' ? 'Ghế này đã có người mua.' : 'Ghế đang được người khác giữ tạm thời.')
            : limitReached ? `Bạn chỉ được chọn tối đa ${currentLimits.maxPerOrder} vé trong một lượt đặt.${describePurchaseLimits(currentLimits).differ ? ` ${describePurchaseLimits(currentLimits).text}` : ''} Bỏ chọn một ghế để chọn ghế khác.` : '';
          panel.classList.add('is-active');
          panel.innerHTML = `
            <div class="et-ticket-panel et-ticket-panel--legacy" data-status="${isSelected ? 'selected' : seat.status.toLowerCase()}">
              <div class="et-ticket-panel__head">
                <button id="map-seat-close" type="button" class="et-ticket-panel__back" aria-label="Đóng thông tin ghế">←</button>
                <h3 class="et-ticket-panel__title">Chọn vé</h3>
              </div>
              <dl class="et-ticket-panel__grid">
                <div><dt>Khu</dt><dd class="${String(shortZone).length > 6 ? 'is-long' : ''}">${shortZone}</dd></div>
                <div><dt>Hàng</dt><dd>${seat.row}</dd></div>
                <div><dt>Ghế</dt><dd>${seat.number}</dd></div>
              </dl>
              <p class="et-ticket-panel__zone"><span>${seat.zoneName}</span></p>
              <div class="et-ticket-panel__price"><span>${statusLabel}</span><strong class="et-num">${formatVND(seat.price)}</strong></div>
              <p class="et-ticket-panel__code">${seat.id}</p>
              ${reason ? `<p class="et-ticket-panel__reason" role="status">${reason}</p>` : ''}
              <button id="map-seat-action" type="button" class="et-ticket-panel__action${isSelected ? ' is-remove' : ''}" ${(unavailable || limitReached) && !isSelected ? 'disabled' : ''}>${actionLabel}</button>
            </div>
          `;
          document.getElementById('map-seat-close')?.addEventListener('click', () => { pendingMapSeat = null; renderMapSelectionPanel(); });
          const action = document.getElementById('map-seat-action');
          if (action && !((unavailable || limitReached) && !isSelected)) {
            action.addEventListener('click', () => { handleSeatClick(seat); renderMapSelectionPanel(); });
          }
          return;
        }

        if (pendingStandingZoneCode) {
          const zone = ZONES[pendingStandingZoneCode];
          if (!zone) return;
          panel.classList.add('is-active');
          panel.innerHTML = `
            <div>
              <div class="map-selection-eyebrow">Vé đứng tự do · Không đánh số ghế</div>
              <div class="map-selection-title">${zone.name}</div>
              <div class="map-selection-detail">Giá vé: <span class="map-selection-price">${formatVND(zone.price)}</span> / vé · Còn trống: ${getZoneAvailability(pendingStandingZoneCode)}/${STANDING_CAPACITY[pendingStandingZoneCode]}</div>
            </div>
            <div class="map-selection-actions">
              <div class="map-qty-control" aria-label="Chọn số lượng vé đứng">
                <button id="map-standing-minus" type="button" aria-label="Giảm số lượng">−</button>
                <span id="map-standing-count">${standingQuantities[pendingStandingZoneCode]}</span>
                <button id="map-standing-plus" type="button" aria-label="Tăng số lượng">+</button>
              </div>
              <button id="map-standing-action" type="button" class="map-selection-action">Thêm vào tạm tính</button>
            </div>
          `;
          document.getElementById('map-standing-minus')?.addEventListener('click', () => window.updateStandingQuantity(pendingStandingZoneCode, -1));
          document.getElementById('map-standing-plus')?.addEventListener('click', () => window.updateStandingQuantity(pendingStandingZoneCode, 1));
          document.getElementById('map-standing-action')?.addEventListener('click', () => window.addStandingTickets(pendingStandingZoneCode));
          return;
        }

        panel.classList.remove('is-active');
        panel.replaceChildren();
      }

      function showSeatSelectionPanel(seat) {
        pendingMapSeat = seat;
        pendingStandingZoneCode = null;
        renderMapSelectionPanel();
      }

      function showStandingSelectionPanel(zoneCode) {
        pendingMapSeat = null;
        pendingStandingZoneCode = zoneCode;
        renderMapSelectionPanel();
      }

      // ==========================================
      // 2. RENDER SEATS INTO GRIDS
      // ==========================================
      function renderSeats() {
        const normalizedSearch = currentSearchQuery.toLocaleLowerCase('vi');
        document.querySelectorAll('.stadium-svg-zone[data-zone-code]').forEach(zoneShape => {
          const zoneCode = zoneShape.dataset.zoneCode;
          const zone = ZONES[zoneCode];
          const zoneFilter = zoneShape.dataset.zoneFilter || ZONE_KEY_BY_CODE[zoneCode] || 'C';
          const matchesFilter = currentZoneFilter === 'ALL' || currentZoneFilter === zoneFilter || currentZoneFilter === zoneCode;
          const searchableText = `${zoneCode} ${zone?.name || zoneShape.dataset.name || ''}`.toLocaleLowerCase('vi');
          const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch);
          const hasSelectedTicket = [...selectedSeatIds].some(ticketId => {
            const standingTicket = standingTickets.get(ticketId);
            if (standingTicket) return standingTicket.zoneCode === zoneCode;
            return seatsData.find(seat => seat.id === ticketId)?.zoneCode === zoneCode;
          });
          const available = getZoneAvailability(zoneCode);

          zoneShape.dataset.available = available;
          zoneShape.style.setProperty('--zone-color', ZONE_VISUAL_COLORS[zoneCode] || zone?.color || '#d8ff3e');
          zoneShape.classList.toggle('is-dimmed', !matchesFilter);
          zoneShape.classList.toggle('is-search-miss', !matchesSearch);
          zoneShape.classList.toggle('is-selected', hasSelectedTicket);
          zoneShape.classList.toggle('is-filter-match', currentZoneFilter !== 'ALL' && matchesFilter);
          zoneShape.classList.toggle('is-active-zone', activeCameraZoneCode === zoneCode);
          zoneShape.classList.toggle('is-sold-out', available === 0);
          zoneShape.setAttribute('aria-label', available === 0
            ? `${zone?.name || zoneShape.dataset.name}, hết vé. Bấm để xem phân khu.`
            : `${zone?.name || zoneShape.dataset.name}, ${formatVND(zone?.price || Number(zoneShape.dataset.price))}, còn ${available} chỗ. Bấm để phóng to phân khu.`);
        });

        if (
          activeCameraZoneCode &&
          !activeCameraZoneCode.startsWith('GA_STAND') &&
          !document.getElementById('stadium-svg')?.classList.contains('is-camera-moving')
        ) renderCameraSeats(activeCameraZoneCode);
      }

      // ==========================================
      // 3. SEAT INTERACTION & LOGIC
      // ==========================================
      function handleSeatClick(seat) {
        if (!isTicketSelectionEnabled()) {
          showToast(getSaleRestrictionMessage(), 'warning');
          return;
        }
        if (seat.status === 'SOLD') {
          // SRS REQUIREMENT: Nếu click vào ghế màu xám: Hiển thị toast thông báo "Ghế này đã có người mua!"
          showToast(`Ghế ${seat.id} này đã có người mua! Vui lòng chọn ghế màu xanh lá.`, 'error');
          // Shake effect on the seat
          const el = document.getElementById(`seat-btn-${seat.id}`);
          if (el) {
            el.classList.add('animate-ping');
            setTimeout(() => el.classList.remove('animate-ping'), 400);
          }
          return;
        }

        if (seat.status === 'HELD') {
          showToast(`Ghế ${seat.id} đang được giữ tạm thời. Vui lòng chọn ghế màu xanh lá.`, 'warning');
          return;
        }

        if (selectedSeatIds.has(seat.id)) {
          // Unselect
          selectedSeatIds.delete(seat.id);
          showToast(`Đã bỏ chọn ghế ${seat.id}`, 'info');
        } else {
          // Check per-selection ceiling = min(4, configuredMax)
          if (getTotalSelectedCount() >= currentLimits.maxPerOrder) {
            const limitCopy = describePurchaseLimits(currentLimits);
            const capMsg = `Bạn chỉ được chọn tối đa ${currentLimits.maxPerOrder} vé trong một lượt đặt.${limitCopy.differ ? ` ${limitCopy.text}` : ''}`;
            showToast(capMsg, 'warning');
            return;
          }
          // Select
          selectedSeatIds.add(seat.id);
          showToast(`Đã chọn ghế ${seat.id} (${formatVND(seat.price)})`, 'success');
        }

        updateSidebar();
        renderSeats();
      }

      function updateStandingQuantityDisplay(zoneCode) {
        const countEl = document.getElementById(`standing-count-${zoneCode}`);
        if (countEl) countEl.innerText = standingQuantities[zoneCode];
        const detailCountEl = document.getElementById(`detail-standing-count-${zoneCode}`);
        if (detailCountEl) detailCountEl.innerText = standingQuantities[zoneCode];
        if (pendingStandingZoneCode === zoneCode) {
          const mapCountEl = document.getElementById('map-standing-count');
          if (mapCountEl) mapCountEl.innerText = standingQuantities[zoneCode];
        }
        if (activeDetailZoneCode === zoneCode) renderZoneDetailPanel();
      }

      function updateStandingQuantity(zoneCode, delta) {
        if (!isTicketSelectionEnabled()) {
          showToast(getSaleRestrictionMessage(), 'warning');
          return;
        }
        if (!(zoneCode in standingQuantities)) return;
        const selectedStandingCount = Object.values(standingQuantities).reduce((sum, count) => sum + count, 0);
        const nextQuantity = standingQuantities[zoneCode] + delta;
        if (nextQuantity < 0) return;
        if (delta > 0 && getTotalSelectedCount() + selectedStandingCount >= currentLimits.maxPerOrder) {
          const limitCopy = describePurchaseLimits(currentLimits);
          showToast(
            `Bạn chỉ được chọn tối đa ${currentLimits.maxPerOrder} vé trong một lượt đặt.${limitCopy.differ ? ` ${limitCopy.text}` : ''}`,
            'warning',
          );
          return;
        }
        standingQuantities[zoneCode] = nextQuantity;
        updateStandingQuantityDisplay(zoneCode);
      }
      window.updateStandingQuantity = updateStandingQuantity;

      function addStandingTickets(zoneCode) {
        if (!isTicketSelectionEnabled()) {
          showToast(getSaleRestrictionMessage(), 'warning');
          return;
        }
        const quantity = standingQuantities[zoneCode] || 0;
        const zone = ZONES[zoneCode];
        if (!zone || quantity === 0) {
          showToast('Hãy chọn số lượng vé đứng trước khi thêm vào tạm tính.', 'warning');
          return;
        }
        if (getTotalSelectedCount() + quantity > currentLimits.maxPerOrder) {
          const limitCopy = describePurchaseLimits(currentLimits);
          showToast(
            `Tối đa ${currentLimits.maxPerOrder} vé mỗi lượt đặt.${limitCopy.differ ? ` ${limitCopy.text}` : ''}`,
            'warning',
          );
          return;
        }

        const prefix = zoneCode === 'GA_STAND_1' ? 'GA1-STAND-' : 'GA2-STAND-';
        let added = 0;
        for (let index = 1; added < quantity && index <= currentLimits.maxPerOrder; index++) {
          const ticketId = `${prefix}${String(index).padStart(2, '0')}`;
          if (selectedSeatIds.has(ticketId)) continue;
          selectedSeatIds.add(ticketId);
          standingTickets.set(ticketId, {
            id: ticketId,
            zoneCode,
            zoneName: zone.name,
            price: zone.price
          });
          added++;
        }
        standingQuantities[zoneCode] = 0;
        updateStandingQuantityDisplay(zoneCode);
        if (pendingStandingZoneCode === zoneCode) renderMapSelectionPanel();
        showToast(`Đã thêm ${added} vé ${zone.name} vào tạm tính.`, 'success');
        updateSidebar();
        renderSeats();
      }
      window.addStandingTickets = addStandingTickets;

      // ==========================================
      // 4. SELECTED-SEAT SUMMARY UPDATE
      // ==========================================
      function updateSidebar() {
        const listContainer = document.getElementById('selected-seats-list');
        const emptyMsg = document.getElementById('empty-seats-msg');
        const summaryCount = document.getElementById('summary-count');
        const summaryTotal = document.getElementById('summary-total');
        const proceedBtn = document.getElementById('btn-proceed-booking');
        const proceedLabel = proceedBtn?.querySelector('[data-proceed-label]');
        const clearBtn = document.getElementById('btn-clear-all-seats');
        const holdTimerContainer = document.getElementById('hold-timer-container');

        if (!listContainer || !emptyMsg || !summaryCount || !summaryTotal || !proceedBtn) return;

        listContainer.querySelectorAll('[data-selected-ticket]').forEach(item => item.remove());
        const totalSelectedCount = getTotalSelectedCount();

        if (totalSelectedCount === 0) {
          listContainer.appendChild(emptyMsg);
          emptyMsg.classList.remove('hidden');
          summaryCount.innerText = formatSelectionCounter(0, currentLimits);
          summaryTotal.innerText = '0 VNĐ';
          proceedBtn.disabled = true;
          if (proceedLabel) proceedLabel.textContent = 'Chọn ghế để tiếp tục →';
          if (clearBtn) clearBtn.classList.add('hidden');
          if (holdTimerContainer) holdTimerContainer.classList.add('hidden');
          stopHoldCountdown();
          return;
        }

        emptyMsg.classList.add('hidden');
        if (clearBtn) clearBtn.classList.remove('hidden');
        // Đồng hồ 5 phút chỉ hiện và chạy khi đã giữ chỗ thật trên máy chủ (startHoldCountdown gọi sau khi giữ thành công).
        // Trước đó chỉ là lựa chọn cục bộ: không có đếm ngược để không đánh lừa người dùng.
        if (holdTimerContainer) holdTimerContainer.classList.toggle('hidden', !holdTimerInterval);

        // Render every selected ticket, including standing tickets.
        let totalAmount = 0;

        selectedSeatIds.forEach(ticketId => {
          const standingTicket = standingTickets.get(ticketId);
          const seat = standingTicket || seatsData.find(item => item.id === ticketId);
          if (!seat) return;
          const ticketName = standingTicket ? standingTicket.id : seat.id;
          const zoneName = standingTicket ? standingTicket.zoneName : seat.zoneName;
          const ticketPrice = getTicketUnitPrice(ticketId, seat);
          totalAmount += ticketPrice;

          const itemEl = document.createElement('div');
          itemEl.dataset.selectedTicket = 'true';
          itemEl.className = 'et-ticket-row';
          itemEl.innerHTML = `
            <div>
              <strong>${ticketName}</strong>
              <p>${zoneName}</p>
            </div>
            <div class="et-ticket-right">
              <span>${formatVND(ticketPrice)}</span>
              <button
                type="button"
                data-remove-ticket-id="${ticketName}"
                class="et-remove-btn"
                aria-label="Bỏ vé ${ticketName}"
              >
                ×
              </button>
            </div>
          `;
          const removeButton = itemEl.querySelector('[data-remove-ticket-id]');
          if (removeButton) {
            removeButton.addEventListener('click', event => {
              event.preventDefault();
              event.stopPropagation();
              window.removeSingleSeat(ticketName);
            });
          }
          listContainer.appendChild(itemEl);
        });

        summaryCount.innerText = formatSelectionCounter(totalSelectedCount, currentLimits);
        summaryTotal.innerText = formatVND(totalAmount);
        proceedBtn.disabled = !isTicketSelectionEnabled() || isHoldRequestPending;
        if (proceedLabel) proceedLabel.textContent = `Thanh toán ${totalSelectedCount} vé →`;
      }

      function removeSingleSeat(ticketId) {
        void releaseActiveHold();
        selectedSeatIds.delete(ticketId);
        standingTickets.delete(ticketId);
        showToast(`Đã bỏ chọn vé ${ticketId}`, 'info');
        updateSidebar();
        renderSeats();
      }
      window.removeSingleSeat = removeSingleSeat;

      function clearAllSeats() {
        void releaseActiveHold();
        selectedSeatIds.clear();
        standingTickets.clear();
        standingQuantities.GA_STAND_1 = 0;
        standingQuantities.GA_STAND_2 = 0;
        updateStandingQuantityDisplay('GA_STAND_1');
        updateStandingQuantityDisplay('GA_STAND_2');
        showToast('Đã xóa tất cả vé đã chọn', 'info');
        updateSidebar();
        renderSeats();
      }
      window.clearAllSeats = clearAllSeats;

      // ==========================================
      // 5. COUNTDOWN TIMER SIMULATION (FR-T3-01 5 PHÚT GIỮ CHỖ)
      // ==========================================
      async function releaseActiveHold() {
        if (!activeHoldId) return;
        const holdId = activeHoldId;
        activeHoldId = null;
        // Hết giữ chỗ: bỏ giá đóng băng và đồng bộ lại giá thị trường mới nhất.
        heldPriceSnapshot = null;
        applyLatestPrices();
        refreshPriceUI({sidebar: false});
        try {
          await releaseSeatHold(holdId);
        } catch (error) {
          console.warn('Không thể giải phóng lượt giữ chỗ:', error);
        }
      }

      // Đăng xuất hoặc đổi tài khoản khi đang giữ chỗ: trả chỗ lại, xóa lựa chọn và về trạng thái "chưa giữ".
      function traChoKhiDoiTaiKhoan(thongBao) {
        stopHoldCountdown();
        void releaseActiveHold();
        selectedSeatIds.clear();
        standingTickets.clear();
        standingQuantities.GA_STAND_1 = 0;
        standingQuantities.GA_STAND_2 = 0;
        updateStandingQuantityDisplay('GA_STAND_1');
        updateStandingQuantityDisplay('GA_STAND_2');
        updateSidebar();
        renderSeats();
        dispatchBookingModal({ open: false });
        showToast(thongBao, 'info');
      }

      function startHoldCountdown(durationSeconds = 300) {
        holdTimeRemaining = Math.max(0, Math.min(300, durationSeconds));
        document.getElementById('hold-timer-container')?.classList.remove('hidden');
        updateHoldTimerDisplay();
        clearInterval(holdTimerInterval);
        holdTimerInterval = setInterval(() => {
          holdTimeRemaining--;
          updateHoldTimerDisplay();
          if (holdTimeRemaining <= 0) {
            stopHoldCountdown();
            void releaseActiveHold();
            selectedSeatIds.clear();
            standingTickets.clear();
            standingQuantities.GA_STAND_1 = 0;
            standingQuantities.GA_STAND_2 = 0;
            updateStandingQuantityDisplay('GA_STAND_1');
            updateStandingQuantityDisplay('GA_STAND_2');
            updateSidebar();
            renderSeats();
            dispatchBookingModal({ open: false });
            showToast('Đã hết hạn giữ chỗ 5 phút! Ghế đã được tự động mở lại theo chuẩn FR-T3-01.', 'warning');
          }
        }, 1000);
      }

      function stopHoldCountdown() {
        clearInterval(holdTimerInterval);
        holdTimerInterval = null;
        document.getElementById('hold-timer-container')?.classList.add('hidden');
      }

      function updateHoldTimerDisplay() {
        const timerEl = document.getElementById('hold-countdown');
        if (!timerEl) return;
        const mins = Math.floor(holdTimeRemaining / 60).toString().padStart(2, '0');
        const secs = (holdTimeRemaining % 60).toString().padStart(2, '0');
        timerEl.innerText = `${mins}:${secs}`;
      }

      // ==========================================
      // 6. REALTIME CONCERT COUNTDOWN TIMER (3D MECHANICAL SPLIT-FLAP)
      // ==========================================
      function setFlipCard(unitId, nextVal) {
        const container = document.getElementById(unitId);
        if (!container) return;
        const currentVal = container.getAttribute('data-val');

        const topStatic = container.querySelector('.flip-top-static .flip-num');
        const bottomStatic = container.querySelector('.flip-bottom-static .flip-num');
        const leafTop = container.querySelector('.flip-leaf-top');
        const leafTopNum = leafTop ? leafTop.querySelector('.flip-num') : null;
        const leafBottom = container.querySelector('.flip-leaf-bottom');
        const leafBottomNum = leafBottom ? leafBottom.querySelector('.flip-num') : null;

        if (!topStatic || !bottomStatic || !leafTop || !leafBottom) return;

        // First initialization
        if (!currentVal) {
          container.setAttribute('data-val', nextVal);
          topStatic.innerText = nextVal;
          bottomStatic.innerText = nextVal;
          if (leafTopNum) leafTopNum.innerText = nextVal;
          if (leafBottomNum) leafBottomNum.innerText = nextVal;
          return;
        }

        if (currentVal === nextVal) return;

        container.setAttribute('data-val', nextVal);

        // Prepare values for flip:
        // 1. Static top immediately has NEXT value (revealed when leafTop folds away)
        topStatic.innerText = nextVal;
        // 2. Leaf top holds OLD value and folds down
        if (leafTopNum) leafTopNum.innerText = currentVal;
        // 3. Static bottom holds OLD value until leafBottom unfolds onto it
        bottomStatic.innerText = currentVal;
        // 4. Leaf bottom has NEXT value
        if (leafBottomNum) leafBottomNum.innerText = nextVal;

        // Trigger animation
        leafTop.classList.remove('flipping');
        leafBottom.classList.remove('flipping');
        void leafTop.offsetWidth; // force DOM reflow

        leafTop.classList.add('flipping');
        leafBottom.classList.add('flipping');

        setTimeout(() => {
          bottomStatic.innerText = nextVal;
          if (leafTopNum) leafTopNum.innerText = nextVal;
          leafTop.classList.remove('flipping');
          leafBottom.classList.remove('flipping');
        }, 580);
      }

      function initConcertCountdown() {
        if (countdownInterval) window.clearInterval(countdownInterval);
        const configuredSaleStart = document.body.dataset.saleStartsAt || '2026-10-01T10:00:00+07:00';
        const targetDate = new Date(configuredSaleStart).getTime();

        function update() {
          const now = new Date().getTime();
          const distance = targetDate - now;

          if (distance <= 0) {
            setFlipCard('flip-unit-days', '00');
            setFlipCard('flip-unit-hours', '00');
            setFlipCard('flip-unit-minutes', '00');
            setFlipCard('flip-unit-seconds', '00');
            return;
          }

          const days = Math.floor(distance / (1000 * 60 * 60 * 24));
          const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
          const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
          const seconds = Math.floor((distance % (1000 * 60)) / 1000);

          const daysStr = days.toString().padStart(2, '0');
          const hoursStr = hours.toString().padStart(2, '0');
          const minsStr = minutes.toString().padStart(2, '0');
          const secsStr = seconds.toString().padStart(2, '0');

          setFlipCard('flip-unit-days', daysStr);
          setFlipCard('flip-unit-hours', hoursStr);
          setFlipCard('flip-unit-minutes', minsStr);
          setFlipCard('flip-unit-seconds', secsStr);

          // Update accessibility fallbacks
          const daysEl = document.getElementById('countdown-days');
          const hoursEl = document.getElementById('countdown-hours');
          const minsEl = document.getElementById('countdown-minutes');
          const secsEl = document.getElementById('countdown-seconds');
          if (daysEl) daysEl.innerText = daysStr;
          if (hoursEl) hoursEl.innerText = hoursStr;
          if (minsEl) minsEl.innerText = minsStr;
          if (secsEl) secsEl.innerText = secsStr;
        }

        update();
        countdownInterval = window.setInterval(update, 1000);
      }

      // ==========================================
      // 7. TOOLTIP LOGIC (FR-T1-02 Should-Have)
      // ==========================================
      function showSeatTooltip(e, seat) {
        if (!seat) return;
        activeInspectedSeat = {seat, x: e.clientX, y: e.clientY};
        dispatchSeatTooltipFor(seat, e.clientX, e.clientY);
      }

      function dispatchSeatTooltipFor(seat, x, y) {
        const isSelected = selectedSeatIds.has(seat.id);
        const isSold = seat.status === 'SOLD';
        const isHeld = seat.status === 'HELD';
        let status = 'available';
        let statusText = 'Còn trống';
        if (isSelected) {
          status = 'selected';
          statusText = 'Đang chọn tạm tính';
        } else if (isSold) {
          status = 'sold';
          statusText = 'Đã bán';
        } else if (isHeld) {
          status = 'held';
          statusText = 'Đang được giữ';
        }

        dispatchSeatTooltip({
          visible: true,
          x,
          y,
          seatCode: seat.id,
          zoneName: seat.zoneName,
          row: String(seat.row),
          number: seat.number,
          price: seat.price,
          priceFormatted: formatVND(seat.price),
          status,
          statusText,
        });
      }

      function moveSeatTooltip(e) {
        if (activeInspectedSeat) {
          activeInspectedSeat.x = e.clientX;
          activeInspectedSeat.y = e.clientY;
        }
        dispatchSeatTooltip({
          visible: true,
          x: e.clientX,
          y: e.clientY,
        });
      }

      function hideSeatTooltip() {
        activeInspectedSeat = null;
        dispatchSeatTooltip({
          visible: false,
        });
      }

      // ==========================================
      // 8. TOAST NOTIFICATIONS (MÃ MÀU VÀ PHẢN HỒI)
      // ==========================================
      function showToast(message, type = 'info') {
        dispatchToast({ message, type });
      }

      // ==========================================
      // 9. FILTERS & SEARCH (MỞ RỘNG SHOULD-HAVE)
      // ==========================================
      function filterByZone(zoneKey, shouldScroll = true) {
        currentZoneFilter = zoneKey;
        const detailZoneByFilter = {
          VIP: 'VVIP_DIAMOND',
          VIP_PLATINUM_1: 'VIP_PLATINUM_1',
          STANDING: 'GA_STAND_1',
          A: 'ZONE_A_T1',
          B: 'ZONE_B_T2',
          C: 'ZONE_CD_UP'
        };
        const cameraZoneCode = detailZoneByFilter[zoneKey] || null;

        // Update active tab styles
        document.querySelectorAll('.zone-tab').forEach(tab => {
          tab.classList.remove('active-gold-tab');
          tab.classList.add('ghost-tab');
        });

        const activeTab = document.getElementById(`tab-zone-${zoneKey}`);
        if (activeTab) {
          activeTab.classList.remove('ghost-tab');
          activeTab.classList.add('active-gold-tab');
        }

        const inventoryLabel = document.getElementById('inventory-zone-label');
        if (inventoryLabel) {
          const labels = {
            ALL: 'Hiển thị tất cả',
            VIP: 'VVIP Lounge & VIP Platinum',
            VIP_PLATINUM_1: 'VIP Platinum',
            STANDING: 'Fanzone Standing 1 & 2',
            A: 'Khán đài A · Tầng 1',
            B: 'Khán đài B · Tầng 2',
            C: 'Khán đài C–D · Tầng cao'
          };
          inventoryLabel.textContent = labels[zoneKey] || zoneKey;
        }

        if (cameraZoneCode) focusStadiumZone(cameraZoneCode);
        else resetStadiumCamera();

        // Smooth scroll to seating section if triggered from pricing table
        const seatingSection = document.getElementById('seating-section');
        if (seatingSection && shouldScroll) {
          seatingSection.scrollIntoView({ behavior: 'auto' });
        }
      }

      function bindStaticControls() {
      // Search Seat Input Handler
      const searchInput = document.getElementById('search-seat-input');
      if (searchInput) {
        listen(searchInput, 'input', (e) => {
          currentSearchQuery = e.target.value.trim();
          renderSeats();
        });
      }

      // Zoom Controls Handler
      let currentZoom = 1;
      const zoomContainer = document.getElementById('map-zoom-container');
      const zoomText = document.getElementById('zoom-level-text');

      const btnZoomIn = document.getElementById('btn-zoom-in');
      if (btnZoomIn) {
        listen(btnZoomIn, 'click', () => {
          if (currentZoom < 1.4) {
            currentZoom += 0.1;
            applyZoom();
          }
        });
      }

      const btnZoomOut = document.getElementById('btn-zoom-out');
      if (btnZoomOut) {
        listen(btnZoomOut, 'click', () => {
          if (currentZoom > 0.7) {
            currentZoom -= 0.1;
            applyZoom();
          }
        });
      }

      const btnZoomReset = document.getElementById('btn-zoom-reset');
      if (btnZoomReset) {
        listen(btnZoomReset, 'click', () => {
          currentZoom = 1;
          applyZoom();
        });
      }

      function applyZoom() {
        if (!zoomContainer || !zoomText) return;
        zoomContainer.style.transform = `scale(${currentZoom})`;
        zoomText.innerText = `${Math.round(currentZoom * 100)}%`;
      }

      // Academic SRS Toggle Handler (safe guard)
      const toggleSrsBtn = document.getElementById('toggle-srs-badge-btn');
      if (toggleSrsBtn) {
        let srsBadgesVisible = true;
        const srsStatusText = document.getElementById('srs-status-text');
        listen(toggleSrsBtn, 'click', () => {
          srsBadgesVisible = !srsBadgesVisible;
          const badges = document.querySelectorAll('.srs-badge');
          badges.forEach(b => {
            b.style.display = srsBadgesVisible ? 'inline-flex' : 'none';
          });
          if (srsStatusText) srsStatusText.innerText = srsBadgesVisible ? 'BẬT' : 'TẮT';
        });
      }

      // Clear all seats button
      const clearBtn = document.getElementById('btn-clear-all-seats');
      if (clearBtn) {
        listen(clearBtn, 'click', clearAllSeats);
      }

      // Proceed Booking Action (Modal Preview via React Adapter)
      const btnProceedBooking = document.getElementById('btn-proceed-booking');
      if (btnProceedBooking) {
        // Chưa đăng nhập: hộp thoại toàn trang hiện lên; đăng nhập nhanh xong thì bấm lại nút giữ chỗ, lựa chọn vẫn còn.
        let dangChoDangNhap = false;
        let dangChoOtp = false;
        const theoDoiPhien = taoBoTheoDoiPhienGiuCho();
        listenerCleanups.push(subscribeBuyerAuth(session => {
          const hanhDong = theoDoiPhien(session, Boolean(activeHoldId));
          if (hanhDong) traChoKhiDoiTaiKhoan(hanhDong.thongBao);
        }));
        listen(window, EVENT_DA_DANG_NHAP, () => {
          if (!dangChoDangNhap) return;
          dangChoDangNhap = false;
          if (!btnProceedBooking.disabled) btnProceedBooking.click();
        });
        listen(window, EVENT_DA_XAC_MINH_OTP, () => {
          if (!dangChoOtp) return;
          dangChoOtp = false;
          if (!btnProceedBooking.disabled) btnProceedBooking.click();
        });
        listen(btnProceedBooking, 'click', async () => {
          if (isHoldRequestPending) return;
          if (!isTicketSelectionEnabled()) {
            showToast(getSaleRestrictionMessage(), 'warning');
            return;
          }
          if (selectedSeatIds.size === 0) return;

          isHoldRequestPending = true;
          btnProceedBooking.disabled = true;
          btnProceedBooking.setAttribute('aria-busy', 'true');
          const holdGeneration = runtimeGeneration;

          const holdItems = [];
          selectedSeatIds.forEach(id => {
            const ticket = standingTickets.get(id) || seatsData.find(x => x.id === id);
            if (ticket) {
              holdItems.push({
                ticketCode: ticket.id,
                zoneCode: ticket.zoneCode,
                quantity: standingTickets.has(id) ? 1 : undefined
              });
            }
          });

          try {
            const hold = await createSeatHold({
              eventId: runtimeConfig.eventId,
              items: holdItems
            });
            if (holdGeneration !== runtimeGeneration || !activeRuntimeRoot?.isConnected) {
              if (hold?.holdId) void releaseSeatHold(hold.holdId).catch(() => {});
              return;
            }
            activeHoldId = hold.holdId;
            // Giá có thể đã đổi trong lúc chờ RPC: chụp giá mới nhất / DonGiaChot tại thời điểm này.
            freezeHeldPrices(hold);
            let total = 0;
            const modalItems = [];
            selectedSeatIds.forEach(id => {
              const ticket = standingTickets.get(id) || seatsData.find(x => x.id === id);
              if (!ticket) return;
              const unitPrice = getTicketUnitPrice(id, ticket);
              total += unitPrice;
              modalItems.push({
                ticketCode: ticket.id,
                zoneCode: ticket.zoneCode,
                zoneName: ticket.zoneName,
                price: unitPrice,
                priceFormatted: formatVND(unitPrice),
                quantity: standingTickets.has(id) ? 1 : undefined
              });
            });
            updateSidebar();
            const remainingSeconds = Math.ceil((new Date(hold.expiresAt).getTime() - Date.now()) / 1000);
            startHoldCountdown(remainingSeconds);

            dispatchBookingModal({
              open: true,
              holdId: hold.holdId,
              expiresAt: hold.expiresAt,
              remainingSeconds,
              items: modalItems,
              totalQuantity: selectedSeatIds.size,
              totalAmount: total,
              totalAmountFormatted: formatVND(total)
            });
          } catch (error) {
            if (holdGeneration !== runtimeGeneration) return;
            if (laLoiCanDangNhap(error)) {
              dangChoDangNhap = true;
              phatYeuCauDangNhap();
              return;
            }
            if (laLoiCanOtp(error)) {
              dangChoOtp = true;
              phatYeuCauOtp();
              return;
            }
            const normalizedError = chuanHoaLoiGiuCho(error);
            if (laLoiVuotGioiHan(normalizedError)) {
              // Over-limit: show server-provided numbers in the dedicated region, keep selection untouched.
              const notice = createPurchaseLimitNotice(normalizedError, {nowMs: Date.now()});
              if (notice) {
                showPurchaseLimitNotice(notice);
              }
              return;
            }
            console.error('Không thể giữ chỗ:', error);
            showToast('Không thể giữ chỗ lúc này. Vui lòng tải lại trạng thái ghế và thử lại.', 'error');
          } finally {
            if (holdGeneration === runtimeGeneration) {
              isHoldRequestPending = false;
              btnProceedBooking.disabled = !isTicketSelectionEnabled() || getTotalSelectedCount() === 0;
              btnProceedBooking.removeAttribute('aria-busy');
            }
          }
        });
      }

      // Compatibility bridge for validated prototype controls that still use
      // inline handlers. These will be replaced by React callbacks in phase 2.
      window.filterByZone = filterByZone;
      window.updateStandingQuantity = updateStandingQuantity;
      window.addStandingTickets = addStandingTickets;
      window.removeSingleSeat = removeSingleSeat;
      window.clearAllSeats = clearAllSeats;
      }

      // Format Currency (VNĐ)
      function formatVND(amount) {
        return new Intl.NumberFormat('vi-VN').format(amount) + ' VNĐ';
      }

      // ==========================================
      // 10. DYNAMIC STARFIELD ENGINE (PIXEL CONTRACT)
      // ==========================================
      function initStarfield() {
        const stA = document.getElementById('stA');
        const stB = document.getElementById('stB');
        if (!stA || !stB) return;

        function generateStars(count, size, palette) {
          const stars = [];
          const maxW = Math.max(window.innerWidth, 1920);
          const maxH = Math.max(window.innerHeight, 2400);
          for (let i = 0; i < count; i++) {
            const x = Math.floor(Math.random() * maxW);
            const y = Math.floor(Math.random() * maxH);
            const color = palette[Math.floor(Math.random() * palette.length)];
            stars.push(`${x}px ${y}px 0 ${size}px ${color}`);
          }
          return stars.join(', ');
        }

        // Layer A: 120 fine ambient points
        stA.style.boxShadow = generateStars(120, 0, [
          'rgba(255, 255, 255, 0.18)',
          'rgba(254, 240, 138, 0.15)',
          'rgba(253, 230, 138, 0.12)',
          'rgba(240, 249, 255, 0.22)',
          'rgba(255, 255, 255, 0.08)'
        ]);

        // Layer B: sparse glittering highlights
        stB.style.boxShadow = generateStars(20, 0.5, [
          'rgba(255, 255, 255, 0.55)',
          'rgba(253, 224, 71, 0.48)',
          'rgba(250, 204, 21, 0.42)',
          'rgba(255, 255, 255, 0.60)'
        ]);
      }

      // ==========================================
      // 11. FOCUS ON SCROLL (Sequential Section Dimming)
      // ==========================================
      function initFocusOnScroll() {
        focusObserver?.disconnect();
        focusObserver = null;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const sectionIds = ['concert-hero', 'artist-lineup', 'pricing-section', 'seating-section'];
        const sections = sectionIds.map(id => document.getElementById(id)).filter(Boolean);
        if (sections.length === 0) return;

        let activeSectionId = 'concert-hero';
        const ratios = new Map(sections.map(section => [section.id, 0]));

        function applyFocus(targetId) {
          if (!targetId || activeSectionId === targetId) return;
          activeSectionId = targetId;
          sections.forEach(section => {
            const isActive = section.id === targetId;
            section.classList.toggle('section-focused', isActive);
            section.classList.toggle('section-dimmed', !isActive);
          });
        }

        focusObserver = new IntersectionObserver(entries => {
          entries.forEach(entry => ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0));
          let bestId = activeSectionId;
          let bestRatio = 0;
          ratios.forEach((ratio, id) => {
            if (ratio > bestRatio) {
              bestRatio = ratio;
              bestId = id;
            }
          });
          if (bestRatio > 0) applyFocus(bestId);
        }, {
          rootMargin: '-22% 0px -22% 0px',
          threshold: [0, 0.15, 0.35]
        });

        sections.forEach(section => focusObserver.observe(section));
      }

      function initStableModalDelegation() {
        if (document.body.dataset.modalDelegationReady === 'true') return;
        document.body.dataset.modalDelegationReady = 'true';
      }

      // ==========================================
      // INITIAL BOOTSTRAP
      // ==========================================
      export async function initConcertRuntime(retryCount = 0) {
        let root = document.getElementById('stadium-svg');
        if (!root && retryCount < 20) {
          await new Promise((resolve) => setTimeout(resolve, 50));
          return initConcertRuntime(retryCount + 1);
        }
        if (!document.getElementById('stadium-svg')) {
          return;
        }

        root = document.getElementById('stadium-svg');
        if (activeRuntimeRoot === root && root.dataset.runtimeReady === 'true') return;

        teardownConcertRuntime();
        activeRuntimeRoot = root;
        activeRuntimeRoot.dataset.runtimeReady = 'true';
        delete root.dataset.ready;
        const generation = ++runtimeGeneration;

        initStarfield();
        initConcertCountdown();
        initFocusOnScroll();
        initStableModalDelegation();
        bindStaticControls();
        saleStatusHandler = () => syncSaleAvailabilityUI({announce: true});
        document.body.addEventListener('eventticketing:sale-status', saleStatusHandler);
        retryButton = document.getElementById('btn-retry-seating-data');
        retryHandler = () => initializeTicketingData(root, generation);
        retryButton?.addEventListener('click', retryHandler);
        if (typeof SVGSVGElement === 'undefined' || !document.createElementNS) {
          setSeatingDataState('error', new Error('Trình duyệt không hỗ trợ SVG.'));
          const errorText = document.querySelector('#seating-data-error span');
          if (errorText) errorText.textContent = 'Trình duyệt hiện tại không hỗ trợ sơ đồ SVG. Vui lòng cập nhật trình duyệt để tiếp tục.';
          return;
        }
        await initializeTicketingData(root, generation);
      }

      async function initializeTicketingData(expectedRoot = activeRuntimeRoot, generation = runtimeGeneration) {
        setSeatingDataState('loading');
        updateRealtimeConnectionStatus('CONNECTING');
        currentLimits = resolvePurchaseLimits(null);
        syncPurchaseLimitUI();
        try {
          const [, loadedLimits] = await Promise.all([
            loadDataFromDatabase(),
            loadCurrentPurchaseLimits(),
          ]);
          if (generation !== runtimeGeneration || expectedRoot !== activeRuntimeRoot || !expectedRoot?.isConnected) return;
          currentLimits = loadedLimits;
          syncPurchaseLimitUI();
          mountZonesOnStadiumMap();
          renderSeats();
          syncSaleAvailabilityUI();
          if (stopSeatRealtimeUpdates) stopSeatRealtimeUpdates();
          stopSeatRealtimeUpdates = subscribeToSeatUpdates(
            applyRealtimeSeatUpdate,
            updateRealtimeConnectionStatus
          );
          if (stopPriceRealtimeUpdates) stopPriceRealtimeUpdates();
          stopPriceRealtimeUpdates = null;
          hasPriceConnectedBefore = false;
          const priceContext = getActiveEventContext();
          priceScope = {suKienId: priceContext.eventDatabaseId, suatDienId: priceContext.showId};
          stopPriceRealtimeUpdates = subscribeToPriceUpdates(handlePriceUpdate, updatePriceConnectionStatus, {
            scope: priceScope,
            onSnapshot: handlePriceSnapshot
          });
          setSeatingDataState('ready');
        } catch (error) {
          if (generation !== runtimeGeneration || expectedRoot !== activeRuntimeRoot) return;
          if (stopSeatRealtimeUpdates) stopSeatRealtimeUpdates();
          stopSeatRealtimeUpdates = null;
          if (stopPriceRealtimeUpdates) stopPriceRealtimeUpdates();
          stopPriceRealtimeUpdates = null;
          updateRealtimeConnectionStatus('ERROR');
          setSeatingDataState('error', error);
        }
      }

      export function teardownConcertRuntime() {
        runtimeGeneration += 1;
        isHoldRequestPending = false;
        document.getElementById('btn-proceed-booking')?.removeAttribute('aria-busy');
        if (stopSeatRealtimeUpdates) stopSeatRealtimeUpdates();
        stopSeatRealtimeUpdates = null;
        if (stopPriceRealtimeUpdates) stopPriceRealtimeUpdates();
        stopPriceRealtimeUpdates = null;
        latestPriceSnapshot = null;
        heldPriceSnapshot = null;
        activeHoldId = null; // lựa chọn bị xóa nên không còn giá đóng băng nào để giữ
        activeInspectedSeat = null;
        activeSvgTooltipTarget = null;
        hasPriceConnectedBefore = false;
        priceScope = null;
        const priceStatusBar = document.getElementById('price-connection-status');
        if (priceStatusBar) {
          priceStatusBar.className = 'et-price-status-bar hidden';
          priceStatusBar.textContent = '';
        }
        if (countdownInterval) window.clearInterval(countdownInterval);
        countdownInterval = null;
        if (holdTimerInterval) window.clearInterval(holdTimerInterval);
        holdTimerInterval = null;
        if (stadiumCameraFrame) window.clearTimeout(stadiumCameraFrame);
        stadiumCameraFrame = null;
        focusObserver?.disconnect();
        focusObserver = null;
        while (listenerCleanups.length > 0) {
          const cleanup = listenerCleanups.pop();
          cleanup();
        }
        if (saleStatusHandler) document.body.removeEventListener('eventticketing:sale-status', saleStatusHandler);
        saleStatusHandler = null;
        if (retryButton && retryHandler) retryButton.removeEventListener('click', retryHandler);
        retryButton = null;
        retryHandler = null;
        if (activeRuntimeRoot) {
          delete activeRuntimeRoot.dataset.runtimeReady;
          delete activeRuntimeRoot.dataset.ready;
        }
        activeRuntimeRoot = null;

        // Clean up any orphaned tooltips attached to document.body (or restore if container remains mounted on show switch)
        const vectorShell = document.querySelector('.stadium-vector-shell');
        document.querySelectorAll('body > #svg-zone-tooltip').forEach((el) => {
          if (vectorShell && vectorShell.isConnected) {
            el.classList.remove('is-visible');
            el.setAttribute('aria-hidden', 'true');
            vectorShell.appendChild(el);
          } else {
            el.remove();
          }
        });

        // Reset camera and viewbox
        currentStadiumViewBox = [0, 0, 1000, 1000];
        const svg = document.getElementById('stadium-svg');
        if (svg) {
          svg.setAttribute('viewBox', '0 0 1000 1000');
          delete svg.dataset.ready;
          delete svg.dataset.runtimeReady;
        }

        selectedSeatIds.clear();
        standingTickets.clear();
        standingQuantities.GA_STAND_1 = 0;
        standingQuantities.GA_STAND_2 = 0;
        clearLimitNoticeTimer();
        activeLimitNotice = null;
        renderPurchaseLimitNotice();
        currentLimits = resolvePurchaseLimits(null);
        syncPurchaseLimitUI();
        currentZoneFilter = 'ALL';
        currentSearchQuery = '';
        pendingMapSeat = null;
        pendingStandingZoneCode = null;
        activeDetailZoneCode = null;
        activeCameraZoneCode = null;
        dispatchSeatTooltip({visible: false});
      }
