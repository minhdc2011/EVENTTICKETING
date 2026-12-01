/**
 * Huyền: màn hình Doanh thu trong trang Giá động.
 * - Module A: BTC nhập chi phí → điểm hòa vốn, 3 kịch bản, giá tham chiếu thị trường (kNN, có link nguồn), gợi ý giá sàn/trần.
 * - Module B: số liệu RevenueGuard mà vòng định giá đang dùng (đã lọc lượt nghi bot) + ô "thử một mức giá".
 */
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type React from 'react';
import * as doanhThuService from '../../services/doanhThuService';
import {laCheDoMock, THONG_BAO_CAN_SUPABASE} from '../../services/doanhThuService';
import type {DongChiSoDoanhThu, GoiYKhungGia, ThamChieuMoi} from '../../services/doanhThuService';
import {
  NHAN_DO_TIN_CAY,
  NHAN_NGUON_GOI_Y,
  TRUONG_KE_HOACH,
  THE_LOAI_SU_KIEN,
  TRUONG_THAM_CHIEU,
  dinhDangTien,
  dinhDangTienGon,
  dinhDangTyLe,
  kiemTraKeHoach,
  kiemTraThamChieu,
  thuRevenueGuard,
} from '../../domain/doanhThuView.js';
import type {KichBanDoanhThu, TruongKeHoach, TruongThamChieu} from '../../domain/doanhThuView';
import {IconAlertTriangle, IconExternalLink, IconInfoCircle} from './OrganizerIcons';
import './organizer-doanh-thu.css';

type ThamChieu = Awaited<ReturnType<typeof doanhThuService.tinhGiaThamChieu>>;

export type RevenueServices = {
  luuKeHoachDoanhThu: typeof doanhThuService.luuKeHoachDoanhThu;
  tinhKichBanDoanhThu: typeof doanhThuService.tinhKichBanDoanhThu;
  tinhGiaThamChieu: typeof doanhThuService.tinhGiaThamChieu;
  layGoiYKhungGia: typeof doanhThuService.layGoiYKhungGia;
  layChiSoDoanhThu: typeof doanhThuService.layChiSoDoanhThu;
  themGiaThamChieu: typeof doanhThuService.themGiaThamChieu;
};
const defaultServices: RevenueServices = {
  luuKeHoachDoanhThu: (...a) => doanhThuService.luuKeHoachDoanhThu(...a),
  tinhKichBanDoanhThu: (...a) => doanhThuService.tinhKichBanDoanhThu(...a),
  tinhGiaThamChieu: (...a) => doanhThuService.tinhGiaThamChieu(...a),
  layGoiYKhungGia: (...a) => doanhThuService.layGoiYKhungGia(...a),
  layChiSoDoanhThu: (...a) => doanhThuService.layChiSoDoanhThu(...a),
  themGiaThamChieu: (...a) => doanhThuService.themGiaThamChieu(...a),
};

export type KhuDongGia = {khu_vuc_id: number; suat_dien_id: number; ten_khu_vuc: string | null; thoi_gian_bat_dau?: string | null};

export type OrganizerRevenueProps = {
  rows: KhuDongGia[];
  toChucId: string | null;
  services?: RevenueServices;
  boQuaMock?: boolean;
};

const loiCua = (e: unknown, macDinh: string) => (e instanceof Error ? e.message : macDinh);

export function OrganizerRevenue({rows, toChucId, services = defaultServices, boQuaMock = false}: OrganizerRevenueProps) {
  const svcRef = useRef(services);
  svcRef.current = services;
  const mock = !boQuaMock && laCheDoMock();

  const suatDien = useMemo(() => {
    const m = new Map<number, string | null>();
    for (const r of rows) if (!m.has(r.suat_dien_id)) m.set(r.suat_dien_id, r.thoi_gian_bat_dau ?? null);
    return [...m.entries()].map(([id, bd]) => ({id, nhan: bd ? `Suất ${new Date(bd).toLocaleString('vi-VN')}` : `Suất #${id}`}));
  }, [rows]);
  const [suatId, setSuatId] = useState<number | null>(suatDien[0]?.id ?? null);
  useEffect(() => {
    if (suatId === null || !suatDien.some((s) => s.id === suatId)) setSuatId(suatDien[0]?.id ?? null);
  }, [suatDien, suatId]);
  const tenKhu = useMemo(() => Object.fromEntries(rows.map((r) => [r.khu_vuc_id, r.ten_khu_vuc ?? `Khu #${r.khu_vuc_id}`])), [rows]);

  const [kichBan, setKichBan] = useState<KichBanDoanhThu | {coKeHoach: false} | null>(null);
  const [goiY, setGoiY] = useState<GoiYKhungGia[]>([]);
  const [chiSo, setChiSo] = useState<DongChiSoDoanhThu[]>([]);
  const [loi, setLoi] = useState<string | null>(null);
  const [dangTai, setDangTai] = useState(false);

  const taiLai = useCallback(async () => {
    if (suatId === null || mock) return;
    setDangTai(true);
    try {
      const [kb, gy, cs] = await Promise.all([
        svcRef.current.tinhKichBanDoanhThu(suatId),
        svcRef.current.layGoiYKhungGia(suatId),
        svcRef.current.layChiSoDoanhThu(suatId),
      ]);
      setKichBan(kb);
      setGoiY(gy);
      setChiSo(cs);
      setLoi(null);
    } catch (e) {
      setLoi(loiCua(e, 'Không tải được số liệu doanh thu.'));
    } finally {
      setDangTai(false);
    }
  }, [suatId, mock]);
  useEffect(() => {
    void taiLai();
  }, [taiLai]);

  if (mock) {
    return (
      <section className="org-pricing-section">
        <h3 className="org-pricing-section-title">Doanh thu</h3>
        <p className="org-alert org-alert-warning" role="status">{THONG_BAO_CAN_SUPABASE}</p>
      </section>
    );
  }

  return (
    <div className="hy-stack">
      {suatDien.length > 1 && (
        <div className="hy-field">
          <label className="org-label" htmlFor="hy-suat">Suất diễn</label>
          <select id="hy-suat" className="org-input" value={suatId ?? ''} onChange={(e) => setSuatId(Number(e.target.value))}>
            {suatDien.map((s) => (
              <option key={s.id} value={s.id}>{s.nhan}</option>
            ))}
          </select>
        </div>
      )}
      {loi && <p className="org-alert org-alert-danger" role="alert">{loi}</p>}
      {suatId !== null && (
        <>
          <KeHoach suatId={suatId} kichBan={kichBan} svc={svcRef} onDaLuu={taiLai} />
          <KetQuaKichBan kichBan={kichBan} tenKhu={tenKhu} goiY={goiY} svc={svcRef} toChucId={toChucId} />
          <RevenueGuardPanel chiSo={chiSo} tenKhu={tenKhu} dangTai={dangTai} onTaiLai={taiLai} />
        </>
      )}
    </div>
  );
}

type SvcRef = React.MutableRefObject<RevenueServices>;

function KeHoach({suatId, kichBan, svc, onDaLuu}: {suatId: number; kichBan: KichBanDoanhThu | {coKeHoach: false} | null; svc: SvcRef; onDaLuu: () => Promise<void>}) {
  const [form, setForm] = useState<Partial<Record<TruongKeHoach, string>>>({phiNenTangPhanTram: '5', hangNgheSi: '3'});
  const [daBam, setDaBam] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);
  const [ghiChu, setGhiChu] = useState<{loai: 'ok' | 'loi'; text: string} | null>(null);
  const kt = kiemTraKeHoach(form);
  const coKeHoach = kichBan?.coKeHoach === true;
  const [mo, setMo] = useState(true);
  useEffect(() => {
    setMo(!coKeHoach);
  }, [coKeHoach, suatId]);

  const luu = async () => {
    setDaBam(true);
    if (!kt.ok) return;
    setDangLuu(true);
    setGhiChu(null);
    try {
      await svc.current.luuKeHoachDoanhThu(suatId, kt.payload);
      setGhiChu({loai: 'ok', text: 'Đã lưu kế hoạch. Kết quả bên dưới đã được tính lại.'});
      await onDaLuu();
      setMo(false);
    } catch (e) {
      setGhiChu({loai: 'loi', text: loiCua(e, 'Không lưu được kế hoạch.')});
    } finally {
      setDangLuu(false);
    }
  };

  return (
    <section className="org-pricing-section" aria-labelledby="hy-dt-kehoach">
      <div className="org-ph-head">
        <h3 id="hy-dt-kehoach" className="org-pricing-section-title">Kế hoạch doanh thu (Module A)</h3>
        {coKeHoach && (
          <button type="button" className="org-btn org-btn-secondary" onClick={() => setMo((x) => !x)}>
            {mo ? 'Thu gọn' : 'Sửa chi phí'}
          </button>
        )}
      </div>
      {mo && (
        <>
          <p className="org-live-sub">
            Nhập chi phí của suất diễn. Hệ thống tính điểm hòa vốn và giá hòa vốn từng khu; vòng định giá dùng giá này để cảnh báo khi đề xuất giá thấp hơn.
          </p>
          <div className="hy-luoi-form">
            {TRUONG_KE_HOACH.map((t) => (
              <div key={t.key} className="hy-field">
                <label className="org-label" htmlFor={`hy-kh-${t.key}`}>
                  {t.nhan}
                  {t.batBuoc && ' *'}
                </label>
                <input
                  id={`hy-kh-${t.key}`}
                  className="org-input"
                  inputMode="decimal"
                  placeholder={t.goiY}
                  value={form[t.key] ?? ''}
                  onChange={(e) => setForm((f) => ({...f, [t.key]: e.target.value}))}
                />
                {daBam && kt.loi[t.key] && <p className="org-field-error">{kt.loi[t.key]}</p>}
              </div>
            ))}
          </div>
          <button type="button" className="org-btn org-btn-primary" onClick={() => void luu()} disabled={dangLuu}>
            {dangLuu ? 'Đang tính…' : coKeHoach ? 'Lưu và tính lại' : 'Lưu và tính'}
          </button>
        </>
      )}
      {ghiChu && <p className={ghiChu.loai === 'ok' ? 'org-am-ok' : 'org-am-error'} role={ghiChu.loai === 'ok' ? 'status' : 'alert'}>{ghiChu.text}</p>}
    </section>
  );
}

function KetQuaKichBan({
  kichBan,
  tenKhu,
  goiY,
  svc,
  toChucId,
}: {
  kichBan: KichBanDoanhThu | {coKeHoach: false} | null;
  tenKhu: Record<number, string>;
  goiY: GoiYKhungGia[];
  svc: SvcRef;
  toChucId: string | null;
}) {
  const [khuMo, setKhuMo] = useState<number | null>(null);
  const [thamChieu, setThamChieu] = useState<ThamChieu | null>(null);
  const [loiTc, setLoiTc] = useState<string | null>(null);

  const moThamChieu = async (id: number) => {
    if (khuMo === id) {
      setKhuMo(null);
      return;
    }
    setKhuMo(id);
    setThamChieu(null);
    setLoiTc(null);
    try {
      setThamChieu(await svc.current.tinhGiaThamChieu(id));
    } catch (e) {
      setLoiTc(loiCua(e, 'Không tải được giá tham chiếu.'));
    }
  };

  if (!kichBan) return null;
  if (!kichBan.coKeHoach) {
    return (
      <section className="org-pricing-section">
        <p className="org-live-empty"><IconInfoCircle size={16} /> Chưa có kế hoạch cho suất này. Nhập chi phí ở trên để xem điểm hòa vốn và kịch bản.</p>
      </section>
    );
  }
  const goiYTheoKhu = new Map(goiY.map((g) => [g.khu_vuc_id, g]));

  return (
    <section className="org-pricing-section" aria-labelledby="hy-dt-kq">
      <h3 id="hy-dt-kq" className="org-pricing-section-title">Hòa vốn và kịch bản</h3>
      {kichBan.canhBao && (
        <div className="org-alert org-alert-danger" role="alert">
          <IconAlertTriangle size={16} className="org-alert-icon" />
          <div className="org-alert-body"><p>{kichBan.canhBao}</p></div>
        </div>
      )}
      <div className="hy-the-so">
        <div className="hy-the">
          <span className="hy-the-so-lon">{dinhDangTyLe(kichBan.tyLeHoaVon)}</span>
          <span className="hy-the-nhan">Phải bán bao nhiêu % vé để hòa vốn</span>
        </div>
        <div className="hy-the">
          <span className="hy-the-so-lon">{dinhDangTyLe(kichBan.tyLeDatMucTieu)}</span>
          <span className="hy-the-nhan">… để đạt lợi nhuận mục tiêu</span>
        </div>
        <div className="hy-the">
          <span className="hy-the-so-lon">{kichBan.doCoGian?.toLocaleString('vi-VN', {maximumFractionDigits: 2}) ?? '—'}</span>
          <span className="hy-the-nhan">Độ co giãn cầu theo giá (ε)</span>
        </div>
      </div>

      <div className="hy-kich-ban">
        {kichBan.kichBan.map((k) => (
          <div key={k.ma} className={`hy-the hy-kb-${k.ma.toLowerCase()}`}>
            <span className="hy-the-nhan"><strong>{k.nhan}</strong> (bán {dinhDangTyLe(k.heSo, 0)} so với dự báo)</span>
            <span className="hy-the-phu">{k.soVeBan?.toLocaleString('vi-VN') ?? '—'} vé · doanh thu {dinhDangTienGon(k.doanhThuGop)}</span>
            <span className={`hy-the-so-lon ${(k.loiNhuan ?? 0) < 0 ? 'hy-am' : 'hy-duong'}`}>{dinhDangTienGon(k.loiNhuan)}</span>
            <span className="hy-the-nhan">lợi nhuận</span>
          </div>
        ))}
      </div>

      <h4 className="hy-tieu-de-nho">Theo từng khu</h4>
      <div className="org-ph-table-wrap">
        <table className="org-ph-table">
          <thead>
            <tr>
              <th>Khu</th>
              <th>Giá hiện tại</th>
              <th>Giá hòa vốn</th>
              <th>Thị trường P25 / P50 / P75</th>
              <th>Lấp đầy dự báo</th>
              <th>Gợi ý sàn – trần</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {kichBan.khuVuc.map((z) => {
              const id = z.khuVucId ?? -1;
              const g = goiYTheoKhu.get(id);
              return (
                <tr key={id} className={z.duoiHoaVon ? 'hy-dong-canh-bao' : undefined}>
                  <td>{tenKhu[id] ?? `Khu #${id}`}</td>
                  <td>
                    {dinhDangTien(z.gia)}
                    {z.duoiHoaVon && <span className="org-chip hy-chip-do">dưới hòa vốn</span>}
                  </td>
                  <td>{dinhDangTien(z.giaHoaVon)}</td>
                  <td>
                    {z.p50 === null ? 'Chưa có dữ liệu' : `${dinhDangTienGon(z.p25)} / ${dinhDangTienGon(z.p50)} / ${dinhDangTienGon(z.p75)}`}
                    <span className="hy-the-phu"> · tin cậy {NHAN_DO_TIN_CAY[z.doTinCay] ?? z.doTinCay}</span>
                  </td>
                  <td>{dinhDangTyLe(z.tyLeLapDayDuBao, 0)}</td>
                  <td>
                    {g ? `${dinhDangTienGon(g.gia_san_goi_y)} – ${dinhDangTienGon(g.gia_tran_goi_y)}` : '—'}
                    {g?.nguon && <span className="hy-the-phu"> · {NHAN_NGUON_GOI_Y[g.nguon] ?? g.nguon}</span>}
                  </td>
                  <td>
                    <button type="button" className="org-btn org-btn-secondary hy-nut-nho" onClick={() => void moThamChieu(id)} aria-expanded={khuMo === id}>
                      {khuMo === id ? 'Ẩn nguồn' : 'Xem nguồn'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="org-live-sub">Gợi ý sàn – trần chỉ để tham khảo khi cấu hình khung giá ở mục Cấu hình; không tự áp dụng.</p>

      {khuMo !== null && (
        <div className="hy-hop-phu" aria-live="polite">
          <h4 className="hy-tieu-de-nho">Sự kiện tương tự dùng để tính giá thị trường: {tenKhu[khuMo] ?? `Khu #${khuMo}`}</h4>
          {loiTc && <p className="org-am-error" role="alert">{loiTc}</p>}
          {!thamChieu && !loiTc && <p className="org-live-sub">Đang tải…</p>}
          {thamChieu && thamChieu.langGieng.length === 0 && <p className="org-live-empty">Chưa có sự kiện tham chiếu nào. Thêm ở form bên dưới.</p>}
          {thamChieu && thamChieu.langGieng.length > 0 && (
            <ul className="hy-ly-do">
              {thamChieu.langGieng.map((l, i) => (
                <li key={i}>
                  <span>
                    {l.ten} · {l.hangVe}{' '}
                    {l.nguon && (
                      <a href={l.nguon} target="_blank" rel="noopener noreferrer" className="hy-link">
                        nguồn <IconExternalLink size={12} />
                      </a>
                    )}
                  </span>
                  <span className="org-chip">{dinhDangTien(l.gia)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ThemThamChieu toChucId={toChucId} svc={svc} onDaThem={() => khuMo !== null && void svc.current.tinhGiaThamChieu(khuMo).then(setThamChieu).catch(() => undefined)} />
    </section>
  );
}

function ThemThamChieu({toChucId, svc, onDaThem}: {toChucId: string | null; svc: SvcRef; onDaThem: () => void}) {
  const [mo, setMo] = useState(false);
  const [form, setForm] = useState<Partial<Record<TruongThamChieu, string>>>({theLoai: 'AM_NHAC'});
  const [daBam, setDaBam] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);
  const [ghiChu, setGhiChu] = useState<{loai: 'ok' | 'loi'; text: string} | null>(null);
  const kt = kiemTraThamChieu(form);
  if (!toChucId) return null;

  const luu = async () => {
    setDaBam(true);
    if (!kt.ok) return;
    setDangLuu(true);
    setGhiChu(null);
    try {
      await svc.current.themGiaThamChieu(toChucId, kt.payload as unknown as ThamChieuMoi);
      setGhiChu({loai: 'ok', text: 'Đã thêm. Bấm "Lưu và tính lại" ở kế hoạch để cập nhật giá thị trường.'});
      setForm({theLoai: form.theLoai});
      setDaBam(false);
      onDaThem();
    } catch (e) {
      setGhiChu({loai: 'loi', text: loiCua(e, 'Không thêm được.')});
    } finally {
      setDangLuu(false);
    }
  };

  return (
    <div className="hy-hop-phu">
      <button type="button" className="org-btn org-btn-secondary" onClick={() => setMo((x) => !x)} aria-expanded={mo}>
        {mo ? 'Đóng' : '+ Thêm giá vé một sự kiện tương tự (có link nguồn)'}
      </button>
      {mo && (
        <>
          <div className="hy-luoi-form">
            {TRUONG_THAM_CHIEU.map((t) => (
              <div key={t.key} className="hy-field">
                <label className="org-label" htmlFor={`hy-tc-${t.key}`}>{t.nhan}</label>
                {t.kieu === 'chon' ? (
                  <select
                    id={`hy-tc-${t.key}`}
                    className="org-input"
                    value={form[t.key] ?? ''}
                    onChange={(e) => setForm((f) => ({...f, [t.key]: e.target.value}))}
                  >
                    {THE_LOAI_SU_KIEN.map((x) => (
                      <option key={x.ma} value={x.ma}>{x.nhan}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`hy-tc-${t.key}`}
                    className="org-input"
                    type={t.kieu === 'ngay' ? 'date' : t.kieu === 'url' ? 'url' : 'text'}
                    inputMode={t.kieu === 'so' ? 'decimal' : undefined}
                    placeholder={t.goiY}
                    value={form[t.key] ?? ''}
                    onChange={(e) => setForm((f) => ({...f, [t.key]: e.target.value}))}
                  />
                )}
                {daBam && kt.loi[t.key] && <p className="org-field-error">{kt.loi[t.key]}</p>}
              </div>
            ))}
          </div>
          <button type="button" className="org-btn org-btn-primary" onClick={() => void luu()} disabled={dangLuu}>
            {dangLuu ? 'Đang lưu…' : 'Thêm tham chiếu'}
          </button>
        </>
      )}
      {ghiChu && <p className={ghiChu.loai === 'ok' ? 'org-am-ok' : 'org-am-error'} role={ghiChu.loai === 'ok' ? 'status' : 'alert'}>{ghiChu.text}</p>}
    </div>
  );
}

function RevenueGuardPanel({chiSo, tenKhu, dangTai, onTaiLai}: {chiSo: DongChiSoDoanhThu[]; tenKhu: Record<number, string>; dangTai: boolean; onTaiLai: () => Promise<void>}) {
  const [khuThu, setKhuThu] = useState<number | null>(null);
  const [giaThu, setGiaThu] = useState('');
  useEffect(() => {
    if (khuThu === null || !chiSo.some((c) => c.khu_vuc_id === khuThu)) setKhuThu(chiSo[0]?.khu_vuc_id ?? null);
  }, [chiSo, khuThu]);
  const ctx = chiSo.find((c) => c.khu_vuc_id === khuThu) ?? null;
  const kq = ctx && giaThu.trim() !== '' ? thuRevenueGuard(ctx, giaThu) : null;
  // Tách hai nhánh bằng toán tử `in`: không phụ thuộc strictNullChecks (tsconfig của dự án không bật strict).
  const loiThu = kq && 'loi' in kq ? kq.loi : null;
  const ketQuaThu = kq && 'choPhep' in kq ? kq : null;
  const daLoc = chiSo.some((c) => c.trang_thai === 'DA_LOC');

  return (
    <section className="org-pricing-section" aria-labelledby="hy-dt-rg">
      <div className="org-ph-head">
        <h3 id="hy-dt-rg" className="org-pricing-section-title">RevenueGuard: số liệu vòng định giá đang dùng (Module B)</h3>
        <button type="button" className="org-btn org-btn-secondary" onClick={() => void onTaiLai()} disabled={dangTai}>
          {dangTai ? 'Đang tải…' : 'Tải lại'}
        </button>
      </div>
      <p className="org-live-sub">
        {daLoc
          ? 'Chống bot đang bật: cột "sạch" đã bỏ vé của lượt bị AI gắn cờ, nên bot giữ vé ảo không đẩy được giá lên.'
          : 'Chống bot đang tắt cho sự kiện này: số liệu chưa lọc (sạch = thô).'}
      </p>
      {chiSo.length === 0 ? (
        <p className="org-live-empty">Chưa có số liệu.</p>
      ) : (
        <div className="org-ph-table-wrap">
          <table className="org-ph-table">
            <thead>
              <tr>
                <th>Khu</th>
                <th>Đang giữ (thô → sạch)</th>
                <th>Bán 6 giờ qua (thô → sạch)</th>
                <th>Còn trống</th>
                <th>Doanh thu đã chốt</th>
                <th>ε</th>
                <th>Cầu</th>
              </tr>
            </thead>
            <tbody>
              {chiSo.map((c) => (
                <tr key={c.khu_vuc_id} className={c.co_bat_thuong ? 'hy-dong-canh-bao' : undefined}>
                  <td>{tenKhu[c.khu_vuc_id] ?? `Khu #${c.khu_vuc_id}`}</td>
                  <td>{c.so_giu_tho ?? '—'} → <strong>{Number(c.so_giu_sach ?? 0).toLocaleString('vi-VN', {maximumFractionDigits: 1})}</strong></td>
                  <td>{c.so_ban_6h_tho ?? '—'} → <strong>{Number(c.so_ban_6h_sach ?? 0).toLocaleString('vi-VN', {maximumFractionDigits: 1})}</strong></td>
                  <td>{c.ve_con_trong?.toLocaleString('vi-VN') ?? '—'}</td>
                  <td>{dinhDangTienGon(c.doanh_thu_da_chot)}</td>
                  <td>{Number(c.do_co_gian).toLocaleString('vi-VN', {maximumFractionDigits: 2})}</td>
                  <td>{c.co_bat_thuong ? <span className="org-chip hy-chip-do">bất thường: giữ giá</span> : <span className="org-chip">bình thường</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {chiSo.length > 0 && (
        <div className="hy-hop-phu">
          <h4 className="hy-tieu-de-nho">Thử một mức giá</h4>
          <p className="org-live-sub">Xem RevenueGuard sẽ cho phép hay chặn nếu vòng định giá đề xuất mức này. Chỉ để xem, không đổi giá thật.</p>
          <div className="hy-hang-nut">
            <select className="org-input" aria-label="Khu" value={khuThu ?? ''} onChange={(e) => setKhuThu(Number(e.target.value))}>
              {chiSo.map((c) => (
                <option key={c.khu_vuc_id} value={c.khu_vuc_id}>
                  {tenKhu[c.khu_vuc_id] ?? `Khu #${c.khu_vuc_id}`} (đang {dinhDangTien(c.gia_hien_hanh)})
                </option>
              ))}
            </select>
            <input className="org-input" aria-label="Giá muốn thử" inputMode="numeric" placeholder="Giá muốn thử, ví dụ 1.800.000" value={giaThu} onChange={(e) => setGiaThu(e.target.value)} />
          </div>
          {loiThu && <p className="org-field-error">{loiThu}</p>}
          {ketQuaThu && (
            <div className={`org-alert ${ketQuaThu.choPhep ? 'hy-alert-ok' : 'org-alert-warning'}`} role="status">
              <div className="org-alert-body">
                <p><strong>{ketQuaThu.ketLuan}</strong></p>
                {ketQuaThu.truoc !== null && ketQuaThu.sau !== null && (
                  <p>
                    Doanh thu dự kiến còn lại: {dinhDangTienGon(ketQuaThu.truoc)} → {dinhDangTienGon(ketQuaThu.sau)}
                  </p>
                )}
                {ketQuaThu.canhBao.length > 0 && <p>Cảnh báo: {ketQuaThu.canhBao.join('; ')}.</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
