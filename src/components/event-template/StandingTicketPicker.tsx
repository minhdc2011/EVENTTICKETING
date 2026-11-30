import {useEffect, useState} from 'react';
import type {ZoneRecord} from '../../types/ticketing';
import {formatMoneyVND} from '../../domain/seatMap.js';
import type {BienDongCongKhai} from '../../domain/priceChangeBadge.js';
import {chiBaoBienDongGia} from '../../domain/priceChangeBadge.js';

export interface StandingTicketPickerProps {
  zones: ZoneRecord[];
  quantities: Record<string, number>;
  /** Tickets still allowed in this order (shared with selected seats). */
  roomLeft: number;
  disabled: boolean;
  onChange: (zoneCode: string, quantity: number) => void;
  /** Lần đổi giá gần nhất theo khu (KhuVucID): có thì hiện giá trước đó gạch ngang như bảng giá phía trên. */
  priceChanges?: ReadonlyMap<number, BienDongCongKhai>;
}

/** Quantity selector for standing (DUNG_STAND) zones: no seat rows, the hold carries {zoneCode, quantity}. */
export function StandingTicketPicker({zones, quantities, roomLeft, disabled, onChange, priceChanges}: StandingTicketPickerProps) {
  // Chỉ cần đếm lại thời gian khi có chỉ báo đổi giá để hiển thị.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!priceChanges || priceChanges.size === 0) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [priceChanges]);

  if (zones.length === 0) return null;
  return (
    <section className="et-standing" aria-label="Vé đứng" data-od-id="standing-picker">
      <h3 className="et-standing-title">Vé đứng (không chọn ghế)</h3>
      <ul className="et-standing-list">
        {zones.map((zone) => {
          const quantity = quantities[zone.MaKhuVuc] || 0;
          const label = zone.TenKhuVuc || zone.MaKhuVuc;
          const chiBao = chiBaoBienDongGia({bienDong: priceChanges?.get(zone.KhuVucID), giaHienHanh: zone.GiaVeNiemYet, now});
          return (
            <li
              key={zone.KhuVucID}
              className="et-standing-row"
              data-standing-zone={zone.MaKhuVuc}
            >
              <div className="et-standing-info">
                <span className="et-standing-name">{label}</span>
                <span className="et-standing-price et-num">
                  {formatMoneyVND(zone.GiaVeNiemYet)} / vé
                  {chiBao && (
                    <s className="et-tier-price-old et-num" aria-label={`Giá trước đó ${formatMoneyVND(chiBao.giaCu)}`}>
                      {formatMoneyVND(chiBao.giaCu)}
                    </s>
                  )}
                </span>
              </div>
              <div className="et-standing-stepper" role="group" aria-label={`Số lượng vé ${label}`}>
                <button
                  type="button"
                  className="et-standing-btn"
                  aria-label={`Giảm số lượng vé ${label}`}
                  disabled={disabled || quantity <= 0}
                  onClick={() => onChange(zone.MaKhuVuc, quantity - 1)}
                >
                  −
                </button>
                <output className="et-standing-qty" aria-live="polite">{quantity}</output>
                <button
                  type="button"
                  className="et-standing-btn"
                  aria-label={`Tăng số lượng vé ${label}`}
                  disabled={disabled || roomLeft <= 0}
                  onClick={() => onChange(zone.MaKhuVuc, quantity + 1)}
                >
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
