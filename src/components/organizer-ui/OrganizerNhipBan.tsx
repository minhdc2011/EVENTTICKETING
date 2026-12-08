import {useEffect, useId, useState} from 'react';
import type React from 'react';
import * as pricingService from '../../services/pricingService';
import {NHIP_BAN, NHIP_MAC_DINH} from '../../domain/duongCongBan.js';

type Props = {
  key?: React.Key;
  suKienId: number;
  disabled?: boolean;
  /** Gọi sau khi lưu để panel đọc lại số liệu theo nhịp mới. */
  onSaved?: () => void;
};

/** Một lựa chọn cho cả sự kiện: khách thường mua lúc nào, để hệ thống biết thế nào là bán nhanh hay chậm. */
export function OrganizerNhipBan({suKienId, disabled = false, onSaved}: Props) {
  const id = useId();
  const [nhip, setNhip] = useState<string>(NHIP_MAC_DINH);
  const [soVeHoc, setSoVeHoc] = useState(0);
  const [dangLuu, setDangLuu] = useState(false);
  const [thongBao, setThongBao] = useState<{loi: boolean; chu: string} | null>(null);

  useEffect(() => {
    let huy = false;
    setThongBao(null);
    Promise.resolve()
      .then(() => pricingService.layNhipBan(suKienId))
      .then((kq) => {
        if (huy) return;
        setNhip(kq.nhip);
        setSoVeHoc(kq.soVeHoc);
      })
      .catch(() => {
        if (!huy) setThongBao({loi: true, chu: 'Chưa đọc được nhịp mua vé; đang hiện lựa chọn mặc định.'});
      });
    return () => {
      huy = true;
    };
  }, [suKienId]);

  const doi = async (moi: string) => {
    const cu = nhip;
    setNhip(moi);
    setDangLuu(true);
    setThongBao(null);
    try {
      await pricingService.luuNhipBan(suKienId, moi);
      setThongBao({loi: false, chu: 'Đã lưu. Các đề xuất giá sau dùng nhịp này.'});
      onSaved?.();
    } catch {
      setNhip(cu);
      setThongBao({loi: true, chu: 'Chưa lưu được. Thử lại sau.'});
    } finally {
      setDangLuu(false);
    }
  };

  return (
    <div className="org-pricing-nhip">
      <label htmlFor={id}>Khách của sự kiện này thường mua vé lúc nào?</label>
      <select id={id} name="nhipBanVe" className="org-select" value={nhip} disabled={disabled || dangLuu} onChange={(e) => void doi(e.target.value)}>
        {NHIP_BAN.map((n) => (
          <option key={n.ma} value={n.ma}>
            {n.nhan}
          </option>
        ))}
      </select>
      <p className="org-pe-note">
        Hệ thống so số vé bán được với nhịp này để biết đang nhanh hay chậm.
        {soVeHoc > 0 ? ` Đã học thêm từ ${soVeHoc} vé bán ở các suất đã đóng bán của đơn vị.` : ' Chưa có đủ lịch sử bán của đơn vị để tự học.'}
      </p>
      {thongBao && (
        <p className={thongBao.loi ? 'org-field-error' : 'org-pe-note'} role={thongBao.loi ? 'alert' : 'status'}>
          {thongBao.chu}
        </p>
      )}
    </div>
  );
}
