import {useCallback, useEffect, useRef, useState} from 'react';
import * as antiBotService from '../../services/antiBotService';
import {CHE_DO_CHONG_BOT, chuanHoaBaoCao} from '../../domain/antiBotReport.js';
import type {BaoCaoChongBot, CheDoChongBot} from '../../domain/antiBotReport';
import {IconInfoCircle} from './OrganizerIcons';
import './organizer-approval-mode.css';
import './organizer-anti-bot.css';

const CHU_KY_MS = 5000;

export type AntiBotServices = {
  layBaoCao: (suKienId: number) => Promise<BaoCaoChongBot>;
  datCheDo: (suKienId: number, cheDo: CheDoChongBot) => Promise<void>;
};
const defaultServices: AntiBotServices = {
  layBaoCao: antiBotService.layBaoCaoChongBot,
  datCheDo: antiBotService.datCheDoChongBot,
};

export type OrganizerAntiBotProps = {
  suKienId: number;
  disabled?: boolean;
  chuKyMs?: number;
  services?: AntiBotServices;
};

const phanTram = (x: number) => `${(x * 100).toLocaleString('vi-VN', {maximumFractionDigits: 1})}%`;

/** Chống bot: chọn chế độ và xem báo cáo. AI chỉ phát hiện và báo cáo; việc chặn do giới hạn lượt giữ và OTP. */
export function OrganizerAntiBot({suKienId, disabled = false, chuKyMs = CHU_KY_MS, services = defaultServices}: OrganizerAntiBotProps) {
  const [baoCao, setBaoCao] = useState<BaoCaoChongBot | null>(null);
  const [trangThai, setTrangThai] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loi, setLoi] = useState<string | null>(null);
  const [dangLuu, setDangLuu] = useState(false);
  const [ghiChu, setGhiChu] = useState<{loai: 'ok' | 'loi'; text: string} | null>(null);
  const svcRef = useRef(services);
  svcRef.current = services;

  const doc = useCallback(async () => {
    try {
      const r = await svcRef.current.layBaoCao(suKienId);
      setBaoCao(chuanHoaBaoCao(r));
      setLoi(null);
      setTrangThai('ready');
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không tải được báo cáo chống bot.');
      setTrangThai('error');
    }
  }, [suKienId]);

  useEffect(() => {
    setTrangThai('loading');
    setBaoCao(null);
    void doc();
    const timer = chuKyMs > 0 ? window.setInterval(() => void doc(), chuKyMs) : null;
    return () => {
      if (timer !== null) window.clearInterval(timer);
    };
  }, [doc, chuKyMs]);

  async function doiCheDo(cheDo: CheDoChongBot) {
    if (dangLuu || baoCao?.cheDo === cheDo) return;
    setDangLuu(true);
    setGhiChu(null);
    try {
      await svcRef.current.datCheDo(suKienId, cheDo);
      setGhiChu({loai: 'ok', text: `Đã chuyển sang chế độ ${CHE_DO_CHONG_BOT.find((c) => c.ma === cheDo)?.ten}.`});
      await doc();
    } catch (e) {
      setGhiChu({loai: 'loi', text: e instanceof Error ? e.message : 'Không đổi được chế độ.'});
    } finally {
      setDangLuu(false);
    }
  }

  return (
    <section className="org-pricing-section org-antibot" aria-labelledby="antibot-title">
      <h3 id="antibot-title" className="org-pricing-section-title">
        Chống bot
      </h3>
      <p className="org-live-sub">
        AI chấm điểm rủi ro cho từng lượt giữ chỗ và báo cáo ở đây. AI không bao giờ tự chặn khách: việc chặn do giới hạn lượt
        giữ và OTP lúc thanh toán. Email trong báo cáo được che một phần.
      </p>

      <fieldset className="org-antibot-modes" disabled={disabled || dangLuu || trangThai !== 'ready'}>
        <legend className="org-antibot-legend">Chế độ cho sự kiện này</legend>
        {CHE_DO_CHONG_BOT.map((c) => (
          <label key={c.ma} className="org-mode-option" htmlFor={`antibot-mode-${c.ma}`}>
            <input
              id={`antibot-mode-${c.ma}`}
              name="antibotCheDo"
              type="radio"
              checked={baoCao?.cheDo === c.ma}
              onChange={() => void doiCheDo(c.ma as CheDoChongBot)}
            />
            <span>
              <strong>{c.ten}</strong>
              <span className="org-live-sub">{c.moTa}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {ghiChu && (
        <p className={ghiChu.loai === 'ok' ? 'org-am-ok' : 'org-am-error'} role={ghiChu.loai === 'ok' ? 'status' : 'alert'}>
          {ghiChu.text}
        </p>
      )}

      {trangThai === 'error' && (
        <p className="org-am-error" role="alert">
          {loi}
        </p>
      )}

      {baoCao && baoCao.cheDo === 'TAT' && (
        <p className="org-live-empty">
          <IconInfoCircle size={14} /> Đang tắt nên chưa có báo cáo. Chọn Giám sát để bắt đầu chấm điểm từ các lượt giữ chỗ tiếp theo.
        </p>
      )}

      {baoCao && baoCao.cheDo !== 'TAT' && (
        <div className="org-antibot-report" aria-live="polite">
          <dl className="org-antibot-stats">
            <div>
              <dt>Lượt giữ chỗ đã chấm</dt>
              <dd>{baoCao.soLuotDaCham}</dd>
            </div>
            <div>
              <dt>Bị gắn cờ</dt>
              <dd>
                {baoCao.soLuotBiGanCo}
                {baoCao.soLuotDaCham > 0 && <span className="org-live-sub"> ({phanTram(baoCao.tyLeGanCo)})</span>}
              </dd>
            </div>
            <div>
              <dt>Vé bị gắn cờ đang giữ</dt>
              <dd>{baoCao.soVeBiGanCoDangGiu}</dd>
            </div>
            <div>
              <dt>Tài khoản giữ quá nhanh</dt>
              <dd>{baoCao.taiKhoanChamNguongTocDo}</dd>
            </div>
          </dl>
          {baoCao.soKhuCauBatThuong > 0 && (
            <p className="org-am-error" role="status">
              {baoCao.soKhuCauBatThuong} khu có cầu bất thường: hệ thống tự giữ giá, không tăng giá theo lượt giữ đó.
            </p>
          )}

          {baoCao.soLuotBiGanCo === 0 ? (
            <p className="org-live-empty">
              <IconInfoCircle size={14} /> Chưa có lượt nào bị gắn cờ. AI chủ yếu bắt được bot tấn công dồn dập ngay lúc mở bán.
            </p>
          ) : (
            <>
              {baoCao.lyDoPhoBien.length > 0 && (
                <div>
                  <h4 className="org-antibot-sub">Lý do phổ biến</h4>
                  <ul className="org-antibot-list">
                    {baoCao.lyDoPhoBien.map((l) => (
                      <li key={l.ma}>
                        {l.nhan} <span className="org-live-sub">({l.soLuot} lượt)</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {baoCao.luotNghiNgo.length > 0 && (
                <div>
                  <h4 className="org-antibot-sub">Lượt đáng ngờ nhất</h4>
                  <div className="org-antibot-table-wrap">
                    <table className="org-antibot-table">
                      <thead>
                        <tr>
                          <th scope="col">Tài khoản</th>
                          <th scope="col">Điểm</th>
                          <th scope="col">Vì sao</th>
                        </tr>
                      </thead>
                      <tbody>
                        {baoCao.luotNghiNgo.map((x) => (
                          <tr key={x.giuChoId}>
                            <td>{x.taiKhoan}</td>
                            <td>{x.diem === null ? '—' : x.diem.toFixed(2)}</td>
                            <td>{x.lyDo.join('; ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {baoCao.cumTaiKhoanCungPhien.length > 0 && (
            <div>
              <h4 className="org-antibot-sub">Nhiều tài khoản dùng chung một trình duyệt</h4>
              <ul className="org-antibot-list">
                {baoCao.cumTaiKhoanCungPhien.map((c, i) => (
                  <li key={i}>
                    {c.soTaiKhoan} tài khoản, {c.soVe} vé đang giữ hoặc đã mua
                  </li>
                ))}
              </ul>
            </div>
          )}
          {baoCao.mohinh && <p className="org-live-sub">Mô hình: {baoCao.mohinh}</p>}
        </div>
      )}
    </section>
  );
}
