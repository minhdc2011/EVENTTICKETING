import {useEffect, useRef, useState} from 'react';
import * as pricingService from '../../services/pricingService';
import {dinhDangNhatKy} from '../../domain/activityLog.js';
import type {DongHoatDong} from '../../domain/activityLog';
import {IconArrowDown, IconArrowUp, IconInfoCircle} from './OrganizerIcons';
import './organizer-approval-mode.css';

const CHU_KY_MS = 5000;

export type ActivityLogServices = {
  layHoatDongSuKien: (suKienId: number, gioiHan?: number) => Promise<{dong: unknown[]}>;
};
const defaultServices: ActivityLogServices = {
  layHoatDongSuKien: (id, n) => pricingService.layHoatDongSuKien(id, n),
};

export type OrganizerActivityLogProps = {
  suKienId: number;
  /** Số mục gần nhất cần hiện. */
  gioiHan?: number;
  /** Chu kỳ tự đọc lại (ms); 0 tắt tự động. */
  chuKyMs?: number;
  services?: ActivityLogServices;
};

/** Ai đang làm gì trên sự kiện: giữ chỗ, thanh toán, đổi giá, đề xuất. Chỉ đọc, tự cập nhật khi trang đang mở. */
export function OrganizerActivityLog({suKienId, gioiHan = 40, chuKyMs = CHU_KY_MS, services = defaultServices}: OrganizerActivityLogProps) {
  const [dong, setDong] = useState<DongHoatDong[]>([]);
  const [trangThai, setTrangThai] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loi, setLoi] = useState<string | null>(null);
  const [luc, setLuc] = useState<Date | null>(null);
  const svcRef = useRef(services);
  svcRef.current = services;

  useEffect(() => {
    let huy = false;
    const doc = () =>
      Promise.resolve()
        .then(() => svcRef.current.layHoatDongSuKien(suKienId, gioiHan))
        .then((kq) => {
          if (huy) return;
          setDong(dinhDangNhatKy(kq.dong));
          setLoi(null);
          setTrangThai('ready');
          setLuc(new Date());
        })
        .catch((e: unknown) => {
          if (huy) return;
          setLoi(e instanceof Error ? e.message : 'Không tải được nhật ký hoạt động.');
          setTrangThai('error');
        });
    setTrangThai('loading');
    void doc();
    const timer = chuKyMs > 0 ? window.setInterval(() => void doc(), chuKyMs) : null;
    return () => {
      huy = true;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [suKienId, gioiHan, chuKyMs]);

  return (
    <section className="org-pricing-section org-live" aria-labelledby="pricing-activity-title">
      <div className="org-ph-head">
        <h3 id="pricing-activity-title" className="org-pricing-section-title">
          Nhật ký hoạt động
        </h3>
        {luc && <span className="org-live-sub">Cập nhật lúc {luc.toLocaleTimeString('vi-VN')}</span>}
      </div>
      <p className="org-live-sub">
        Ai đang giữ chỗ, thanh toán và khi nào giá đổi. Tự cập nhật mỗi vài giây khi trang này đang mở; tên khách được che một
        phần.
      </p>
      {trangThai === 'error' && (
        <p className="org-am-error" role="alert">
          {loi}
        </p>
      )}
      {trangThai === 'ready' && dong.length === 0 && (
        <p className="org-live-empty">
          <IconInfoCircle size={14} /> Chưa có hoạt động nào. Khi có người giữ chỗ, mua vé hoặc giá đổi, nó hiện ở đây.
        </p>
      )}
      {dong.length > 0 && (
        <ul className="org-live-feed" aria-live="polite">
          {dong.map((d, i) => (
            <li key={`${d.luc ?? i}-${d.loai}-${i}`} className={`org-live-item${d.huong === 'TANG' ? ' is-up' : d.huong === 'GIAM' ? ' is-down' : ''}`}>
              <time className="org-live-time" dateTime={d.luc !== null ? new Date(d.luc).toISOString() : undefined}>
                {d.luc !== null ? new Date(d.luc).toLocaleTimeString('vi-VN') : '—'}
              </time>
              <span>
                {d.huong === 'TANG' && d.nhom === 'GIA' && <IconArrowUp size={12} />}
                {d.huong === 'GIAM' && d.nhom === 'GIA' && <IconArrowDown size={12} />} {d.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
