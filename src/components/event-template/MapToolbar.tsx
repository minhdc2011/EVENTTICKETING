import {MAX_ZOOM, MIN_ZOOM} from '../../domain/panZoom.js';
import {memo, useEffect, useRef, type KeyboardEvent} from 'react';
import type {ZoneRecord} from '../../types/ticketing';
import type {RealtimeConnectionStatus} from '../../services/seatRealtimeService';

export interface MapToolbarProps {
  zones: ZoneRecord[];
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  connectionStatus: RealtimeConnectionStatus;
  isMock: boolean;
  saleOpen: boolean;
  /** Ẩn cụm nút thu phóng (bản đồ kiểu Ticketmaster đã có nút ngay trên bản đồ). */
  hideZoom?: boolean;
}

/**
 * Ô tìm mã ghế tách riêng và memo hóa: trang chi tiết re-render mỗi giây vì đồng hồ đếm ngược giữ chỗ, và React 19 ghi lại
 * thuộc tính name của mọi <input> được re-render. Chỉ re-render khi nội dung ô hoặc hàm xử lý thật sự đổi.
 */
const SeatSearchInput = memo(function SeatSearchInput({value, onChange}: {value: string; onChange: (query: string) => void}) {
  return (
    <input
      id="search"
      name="seatSearch"
      data-od-id="seat-search"
      placeholder="Tìm mã ghế…"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete="off"
    />
  );
});

export function MapToolbar({
  zones,
  activeFilter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  connectionStatus,
  isMock,
  saleOpen,
  hideZoom = false,
}: MapToolbarProps) {
  const filterGroupRef = useRef<HTMLDivElement>(null);

  const filterOptions = [
    {value: 'all', label: 'Tất cả'},
    ...zones.map((zone) => ({
      value: String(zone.KhuVucID),
      label: zone.TenKhuVuc || zone.MaKhuVuc,
    })),
  ];

  // Keep the active zone chip visible inside the horizontal scroll bar without scrolling the page.
  useEffect(() => {
    const container = filterGroupRef.current;
    if (!container || container.scrollWidth <= container.clientWidth + 1) return;
    const activeButton = container.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    if (!activeButton) return;

    const containerRect = container.getBoundingClientRect();
    const buttonRect = activeButton.getBoundingClientRect();
    const pad = 8;
    const delta =
      buttonRect.left < containerRect.left + pad
        ? buttonRect.left - containerRect.left - pad
        : buttonRect.right > containerRect.right - pad
          ? buttonRect.right - containerRect.right + pad
          : 0;
    if (delta === 0) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth';
    if (typeof container.scrollBy === 'function') {
      container.scrollBy({left: delta, behavior});
    } else {
      container.scrollLeft += delta;
    }
  }, [activeFilter, zones.length]);

  // Translate vertical mouse-wheel scrolling into horizontal scrolling when the zone bar overflows.
  useEffect(() => {
    const container = filterGroupRef.current;
    if (!container) return;

    const handleWheel = (event: WheelEvent) => {
      if (container.scrollWidth <= container.clientWidth + 1) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

      const maxScrollLeft = container.scrollWidth - container.clientWidth;
      const atStart = container.scrollLeft <= 0 && event.deltaY < 0;
      const atEnd = container.scrollLeft >= maxScrollLeft - 1 && event.deltaY > 0;
      if (atStart || atEnd) return;

      event.preventDefault();
      container.scrollLeft += event.deltaY;
    };

    container.addEventListener('wheel', handleWheel, {passive: false});
    return () => container.removeEventListener('wheel', handleWheel);
  }, []);

  const handleFilterKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex = currentIndex;
    const total = filterOptions.length;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % total;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + total) % total;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = total - 1;
    } else {
      return;
    }

    e.preventDefault();
    const nextOption = filterOptions[nextIndex];
    onFilterChange(nextOption.value);

    // Focus the new button without jumping vertical page scroll
    const buttons = filterGroupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[nextIndex]?.focus({preventScroll: true});
  };

  const getLiveStatusText = () => {
    if (!saleOpen) return 'Chỉ xem';
    switch (connectionStatus) {
      case 'CONNECTING':
        return 'Đang kết nối dữ liệu';
      case 'CONNECTED':
        return isMock ? 'Dữ liệu mô phỏng' : 'Trực tiếp';
      case 'DISCONNECTED':
        return 'Mất kết nối';
      case 'ERROR':
        return 'Lỗi kết nối';
      default:
        return 'Chỉ xem';
    }
  };

  const dotClass = !saleOpen
    ? 'et-live-dot'
    : connectionStatus === 'CONNECTED'
    ? 'et-live-dot connected'
    : connectionStatus === 'CONNECTING'
    ? 'et-live-dot connecting'
    : 'et-live-dot disconnected';

  return (
    <div className="et-seatmap-toolbar" role="toolbar" aria-label="Công cụ sơ đồ" data-od-id="map-toolbar">
      {/* 1. Zone Segmented Filter (One-of-many radiogroup) */}
      <div
        ref={filterGroupRef}
        className="et-segmented"
        role="radiogroup"
        aria-label="Lọc khu vực"
        data-od-id="zone-filter"
      >
        {filterOptions.map((opt, i) => {
          const isChecked = activeFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isChecked}
              tabIndex={isChecked ? 0 : -1}
              data-filter={opt.value}
              onClick={() => onFilterChange(opt.value)}
              onKeyDown={(e) => handleFilterKeyDown(e, i)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* 2. Seat-Code Search */}
      <label className="et-seatmap-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="10" cy="10" r="6" />
          <path d="m15 15 5 5" strokeLinecap="round" />
        </svg>
        <span className="sr-only">Tìm mã ghế, ví dụ A-D03 hoặc VVIP-A-01</span>
        <SeatSearchInput value={searchQuery} onChange={onSearchChange} />
      </label>

      {/* 3. Zoom Controls */}
      {!hideZoom && (
      <div className="et-zoom" role="group" aria-label="Thu phóng sơ đồ">
        <button
          type="button"
          id="zoom-out"
          aria-label="Thu nhỏ sơ đồ"
          data-od-id="zoom-out"
          disabled={zoom <= MIN_ZOOM + 0.001}
          onClick={onZoomOut}
        >
          −
        </button>
        <button
          type="button"
          id="zoom-in"
          aria-label="Phóng to sơ đồ"
          data-od-id="zoom-in"
          disabled={zoom >= MAX_ZOOM - 0.001}
          onClick={onZoomIn}
        >
          +
        </button>
        <button
          type="button"
          id="zoom-reset"
          aria-label="Đặt lại thu phóng 100%"
          data-od-id="zoom-reset"
          onClick={onZoomReset}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      )}

      {/* 4. Realtime Connection Status Badge */}
      <span className="et-live-badge" id="live-status" data-od-id="live-status" role="status" aria-live="polite">
        <i className={dotClass} aria-hidden="true" />
        <span>{getLiveStatusText()}</span>
      </span>
    </div>
  );
}
