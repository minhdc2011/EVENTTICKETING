import type {SoLieuDinhGiaRow, TuDuyetTongKet} from '../../services/pricingService';
import {moTaMotLanTuDuyet} from '../../domain/approvalMode.js';
import './organizer-approval-mode.css';

function tenKhu(rows: SoLieuDinhGiaRow[], khuVucId: number): string {
  const r = rows.find((x) => x.khu_vuc_id === khuVucId);
  return r?.ten_khu_vuc ?? r?.ma_khu_vuc ?? `Khu #${khuVucId}`;
}

const pct = (v: number | null) => (v === null ? '—' : `${String(Math.round(v * 100) / 100).replace('.', ',')}%`);

/** Kết quả tự duyệt trong lần "Chạy ngay": cái gì đã được áp giá, cái gì còn chờ bạn. Không hiện gì khi không khu nào ở TU_DONG. */
export function AutoApproveResult({tuDuyet, rows}: {tuDuyet: TuDuyetTongKet | undefined; rows: SoLieuDinhGiaRow[]}) {
  if (!tuDuyet) return null;
  const {daDuyet, canBtc, loi, khongDocDuocCheDo} = tuDuyet;
  if (daDuyet.length === 0 && canBtc.length === 0 && loi.length === 0 && !khongDocDuocCheDo) return null;

  return (
    <div className="org-au" data-pricing-auto-approve>
      {daDuyet.length > 0 && (
        <>
          <h4 className="org-au-title">Đã tự duyệt và áp giá ({daDuyet.length})</h4>
          <ul className="org-au-list">
            {daDuyet.map((d) => (
              <li key={d.deXuatId}>
                {moTaMotLanTuDuyet({
                  tenKhu: tenKhu(rows, d.khuVucId),
                  giaCu: d.giaCu,
                  giaMoi: d.giaMoi,
                  tyLePhanTram: d.tyLePhanTram,
                  nguongPhanTram: d.nguongPhanTram,
                })}
              </li>
            ))}
          </ul>
          <p className="org-au-note">Khán giả đã thấy giá mới. Mỗi lần đổi được ghi vào nhật ký đổi giá kèm tên bạn.</p>
        </>
      )}
      {canBtc.length > 0 && (
        <>
          <h4 className="org-au-title">Cần bạn duyệt ({canBtc.length})</h4>
          <ul className="org-au-list">
            {canBtc.map((c) => (
              <li key={c.deXuatId}>
                {tenKhu(rows, c.khuVucId)}: đề xuất đổi {pct(c.tyLePhanTram)}, vượt ngưỡng tự duyệt {pct(c.nguongPhanTram)}.
                Đề xuất đang ở danh sách chờ duyệt bên dưới.
              </li>
            ))}
          </ul>
        </>
      )}
      {loi.length > 0 && (
        <>
          <h4 className="org-au-title">Tự duyệt không thành công ({loi.length})</h4>
          <ul className="org-au-list">
            {loi.map((l) => (
              <li key={l.deXuatId}>
                {tenKhu(rows, l.khuVucId)}: {l.loi}. Đề xuất vẫn chờ bạn duyệt.
              </li>
            ))}
          </ul>
        </>
      )}
      {khongDocDuocCheDo && (
        <p className="org-au-note">
          Không đọc được chế độ duyệt nên chưa tự duyệt khu nào ({khongDocDuocCheDo}). Các đề xuất đang chờ bạn duyệt.
        </p>
      )}
    </div>
  );
}
