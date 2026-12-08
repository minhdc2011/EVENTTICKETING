import {useEffect, useState, type CSSProperties} from 'react';
import type {BienDongCongKhai} from '../../domain/priceChangeBadge.js';
import {chiBaoBienDongGia} from '../../domain/priceChangeBadge.js';
import {LUU_Y_GOI_Y, goiYThoiDiemMua} from '../../domain/buyTimingHint.js';
import type {PublicTicketTier} from '../../services/eventService';
import type {PriceConnectionStatus} from '../../services/priceRealtimeService';
import {describePriceConnectionStatus} from '../../domain/pricePresentation.js';
import {formatMoney, parseTierBenefits} from './eventTemplateLogic.js';

type TicketTiersSectionProps = {
  tiers: PublicTicketTier[];
  tierState: 'loading' | 'ready' | 'error';
  onRetry?: () => void;
  priceConnectionStatus?: PriceConnectionStatus;
  hasPriceConnectedBefore?: boolean;
  /** Lần đổi giá gần nhất của từng khu (khuVucId → biến động); thiếu thì không hiện chỉ báo. */
  priceChanges?: ReadonlyMap<number, BienDongCongKhai>;
  /** Thời điểm đóng bán (ISO) để gợi ý thời điểm mua; thiếu thì không có gợi ý. */
  saleCloseAt?: string;
};

export function TicketTiersSection({
  tiers,
  tierState,
  onRetry,
  priceConnectionStatus,
  hasPriceConnectedBefore = false,
  priceChanges,
  saleCloseAt,
}: TicketTiersSectionProps) {
  // Cập nhật mỗi phút để "25 phút trước" không đứng yên.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!priceChanges || priceChanges.size === 0) return undefined; // chỉ cần đếm lại khi có chỉ báo
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [priceChanges]);

  const priceNotice = priceConnectionStatus
    ? describePriceConnectionStatus(priceConnectionStatus, {hasConnectedBefore: hasPriceConnectedBefore})
    : null;

  return (
    <section id="tickets" className="et-content-section" aria-labelledby="tickets-heading">
      <div className="et-section-header">
        <span className="et-section-kicker">HẠNG VÉ & GIÁ VÉ</span>
        <h2 id="tickets-heading" className="et-section-title">
          BẢNG GIÁ VÉ & QUYỀN LỢI
        </h2>
        <p className="et-section-desc">
          Lựa chọn phân khu phù hợp với trải nghiệm của bạn. Giá niêm yết đã bao gồm quyền vào cửa theo suất diễn đã chọn.
        </p>
        {priceNotice?.visible && (
          <p
            className={`et-price-sync-status et-price-sync-status--${priceNotice.tone}`}
            role="status"
            aria-live="polite"
            data-od-id="price-connection-status"
          >
            {priceNotice.text}
          </p>
        )}
        <p className="et-price-policy">
          Giá có thể thay đổi theo nhu cầu. Khi bạn giữ chỗ, giá lúc đó được chốt cho đến khi hết thời gian giữ chỗ.
          {saleCloseAt ? ` ${LUU_Y_GOI_Y}` : ''}
        </p>
      </div>

      {tierState === 'loading' && (
        <div className="et-box" role="status" style={{textAlign: 'center', padding: '40px 20px'}}>
          <p style={{color: '#475569', fontSize: '14px', margin: 0}}>
            Đang đồng bộ danh sách hạng vé và tồn kho thời gian thực…
          </p>
        </div>
      )}

      {tierState === 'error' && (
        <div className="et-box" role="alert" style={{textAlign: 'center', padding: '40px 20px'}}>
          <p style={{color: '#b91c1c', fontSize: '14px', marginBottom: '16px'}}>
            Không thể tải thông tin hạng vé lúc này.
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="et-tier-retry-btn"
            >
              Thử tải lại
            </button>
          )}
        </div>
      )}

      {tierState === 'ready' && tiers.length === 0 && (
        <div className="et-box" style={{textAlign: 'center', padding: '40px 20px'}}>
          <p style={{color: '#475569', fontSize: '14px', margin: 0}}>
            Hiện chưa có hạng vé nào được công bố cho suất diễn này. Vui lòng quay lại sau.
          </p>
        </div>
      )}

      {tierState === 'ready' && tiers.length > 0 && (
        <div className="et-tiers-grid" role="list" aria-label="Danh sách các hạng vé">
          {tiers.map((tier) => {
            const isSoldOut = tier.available <= 0;
            const benefits = parseTierBenefits(tier.description);
            const accentColor = tier.color || '#f59e0b';
            const chiBao = isSoldOut
              ? null
              : chiBaoBienDongGia({bienDong: priceChanges?.get(tier.id), giaHienHanh: tier.price, now});
            const dongBan = saleCloseAt ? Date.parse(saleCloseAt) : NaN;
            const goiY = Number.isFinite(dongBan)
              ? goiYThoiDiemMua({
                  tong: tier.capacity,
                  conLai: tier.available,
                  gioConLai: Math.max(0, (dongBan - now) / 3_600_000),
                  bienDong: priceChanges?.get(tier.id) ?? null,
                  now,
                })
              : null;

            return (
              <div
                key={tier.id}
                role="listitem"
                className="et-tier-card"
                style={{'--tier-accent': accentColor} as CSSProperties}
              >
                <div className="et-tier-accent-bar" aria-hidden="true" />

                <div>
                  <div className="et-tier-header">
                    <h3 className="et-tier-name">{tier.name}</h3>
                    <span
                      className={`et-tier-avail-badge ${
                        isSoldOut ? 'et-tier-avail-badge--soldout' : 'et-tier-avail-badge--ok'
                      }`}
                    >
                      {isSoldOut ? 'Hết vé' : `Còn ${tier.available}/${tier.capacity}`}
                    </span>
                  </div>

                  <div className="et-tier-price-row">
                    {isSoldOut ? (
                      <span className="et-tier-price et-tier-price--soldout">Đã hết vé</span>
                    ) : (
                      <>
                        <span className="et-tier-price et-num">{formatMoney(tier.price)}</span>
                        <span className="et-tier-price-sub">/ vé</span>
                      </>
                    )}
                    {chiBao && (
                      <s className="et-tier-price-old et-num" aria-label={`Giá trước đó ${formatMoney(chiBao.giaCu)}`}>
                        {formatMoney(chiBao.giaCu)}
                      </s>
                    )}
                  </div>
                  {chiBao && (
                    <p
                      title={chiBao.mota}
                      className={`et-tier-change et-tier-change--${chiBao.huong === 'TANG' ? 'up' : 'down'}`}
                      data-od-id="price-change-indicator"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {chiBao.huong === 'TANG' ? <path d="M12 19V5M5 12l7-7 7 7" /> : <path d="M12 5v14M19 12l-7 7-7-7" />}
                      </svg>
                      <span>
                        {chiBao.nhanNgan} · {chiBao.thoiGianText}
                      </span>
                    </p>
                  )}
                  {goiY && (
                    <p className={`et-tier-hint et-tier-hint--${goiY.muc === 'NEN_MUA_SOM' ? 'soon' : goiY.muc === 'CO_THE_CHO' ? 'wait' : 'steady'}`} data-od-id="buy-timing-hint">
                      <strong>Gợi ý: {goiY.tieuDe}.</strong> {goiY.lyDo.join(' ')}
                    </p>
                  )}

                  {benefits.length > 0 && (
                    <ul className="et-tier-benefits" aria-label={`Quyền lợi của hạng vé ${tier.name}`}>
                      {benefits.map((benefit, index) => (
                        <li key={index} className="et-tier-benefit-item">
                          <span className="et-tier-benefit-icon" aria-hidden="true">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          </span>
                          <span>{benefit}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
