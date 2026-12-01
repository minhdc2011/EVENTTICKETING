"""Huấn luyện 2 mô hình logistic cho EventTicketing (dữ liệu TỔNG HỢP, synthetic).

- RUI_RO_CHUYEN_NHUONG: chấm điểm một lượt chuyển nhượng vé (idea 5) có dấu hiệu
  bán chui ngoài nền tảng hay không.
- CAU_GIA: chấm điểm một lượt giữ chỗ có phải cầu giả (bot giữ chỗ rồi bỏ) không (Module B1).

Phân phối dưới đây là GIẢ ĐỊNH để demo, chưa phải dữ liệu thật. Khi có log thật,
chạy lại với CSV thật:  python3 train_models.py --csv CAU_GIA=holds.csv --csv RUI_RO_CHUYEN_NHUONG=transfers.csv
(CSV có đúng tên cột đặc trưng như dưới đây + cột nhãn 'nhan' = 0/1).
Đầu ra: models.json (trọng số + chuẩn hoá + chỉ số) và seed_models.sql.
Ngưỡng được chọn sao cho tỉ lệ người dùng thật bị yêu cầu xác minh (FPR) <= 2%.
"""
import json, sys
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split

rng = np.random.default_rng(20261201)

def _mix(y, hard_pos=0.35, hard_neg=0.05):
    """Ca kho: phe ve tinh vi trong giong fan (dung tai khoan nguoi than, it ve),
    va fan cuong / nhom fan club trong giong bot. 'g' = nhom phan phoi dung de sinh dac trung."""
    g = y.copy()
    g[(y == 1) & (rng.random(len(y)) < hard_pos)] = 0
    g[(y == 0) & (rng.random(len(y)) < hard_neg)] = 1
    return g

def gen_transfer(n=20000, prevalence=0.10):
    y = (rng.random(n) < prevalence).astype(int)
    yy = y; y = _mix(yy)
    f = {}
    f['so_ve_so_huu_suat'] = np.where(y, rng.integers(3, 21, n), rng.choice([1, 2, 2, 3, 4, 4, 6], n))
    f['ty_le_da_chuyen'] = np.where(y, rng.beta(4, 2, n), rng.beta(1, 6, n))
    gio = np.where(y, rng.exponential(30, n), rng.exponential(300, n))
    f['log_gio_tu_khi_mua'] = np.log1p(gio)
    f['so_nguoi_nhan_30d'] = np.where(y, rng.poisson(4, n), rng.poisson(0.6, n))
    f['nguoi_nhan_tk_moi'] = np.where(y, rng.random(n) < 0.45, rng.random(n) < 0.12).astype(float)
    f['log_tuoi_tk_gui_ngay'] = np.log1p(np.where(y, rng.exponential(60, n), rng.exponential(400, n)))
    return f, yy

def gen_hold(n=30000, prevalence=0.15):
    y = (rng.random(n) < prevalence).astype(int)
    yy = y; y = _mix(yy, hard_pos=0.25, hard_neg=0.06)
    f = {}
    f['log_tuoi_tk_gio'] = np.log1p(np.where(y, rng.exponential(48, n), rng.exponential(2000, n)))
    f['so_giu_cho_24h'] = np.where(y, rng.integers(4, 60, n), rng.choice([1, 1, 1, 2, 2, 3, 5], n))
    # người thật cũng bỏ giỏ nhiều (30-60%), nên đặc trưng này chồng lấn khá lớn
    f['ty_le_het_han_7d'] = np.where(y, rng.beta(8, 1.5, n), rng.beta(2, 2.5, n))
    f['so_tk_cung_phien'] = np.where(y, rng.integers(1, 8, n), rng.choice([1, 1, 1, 1, 2], n))
    f['log_giay_tu_mo_ban'] = np.log1p(np.where(y, rng.exponential(20, n), rng.exponential(900, n)))
    f['so_ve_trong_giu'] = np.where(y, rng.choice([2, 3, 4, 4, 4], n), rng.choice([1, 2, 2, 2, 3, 4], n))
    return f, yy

def from_csv(path, names):
    import csv
    rows = list(csv.DictReader(open(path, encoding='utf-8')))
    feats = {k: np.array([float(r[k]) for r in rows]) for k in names}
    return feats, np.array([int(r['nhan']) for r in rows])

def train(name, gen, label, csv_path=None):
    feats, y = gen()
    if csv_path:
        feats, y = from_csv(csv_path, list(feats))
    names = list(feats)
    X = np.column_stack([feats[k].astype(float) for k in names])
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.3, random_state=7, stratify=y)
    mean, std = Xtr.mean(0), Xtr.std(0) + 1e-9
    clf = LogisticRegression(C=1.0, max_iter=1000).fit((Xtr - mean) / std, ytr)
    p = clf.predict_proba((Xte - mean) / std)[:, 1]
    auc = roc_auc_score(yte, p)
    neg = np.sort(p[yte == 0])
    thr = float(np.quantile(neg, 0.98))            # FPR ~ 2%
    thr = round(max(thr, 0.5), 3)
    fpr = float((p[yte == 0] >= thr).mean()); tpr = float((p[yte == 1] >= thr).mean())
    prec = float(((p >= thr) & (yte == 1)).sum() / max((p >= thr).sum(), 1))
    return {
        'MaMoHinh': name, 'PhienBan': 'v1-synthetic', 'NhanDuong': label,
        'HeSoChan': round(float(clf.intercept_[0]), 6),
        'TrongSo': {k: round(float(w), 6) for k, w in zip(names, clf.coef_[0])},
        'ChuanHoa': {k: {'mean': round(float(m), 6), 'std': round(float(s), 6)} for k, m, s in zip(names, mean, std)},
        'NguongCanhBao': thr,
        'ChiSoDanhGia': {'auc': round(auc, 4), 'fpr': round(fpr, 4), 'recall': round(tpr, 4),
                         'precision': round(prec, 4), 'n_test': int(len(yte))},
        'NguonHuanLuyen': 'Du lieu tong hop (synthetic) tu train_models.py, seed 20261201; can huan luyen lai bang log that',
    }

if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--csv', action='append', default=[], help='MA_MO_HINH=duong_dan.csv')
    csvs = dict(a.split('=', 1) for a in ap.parse_args().csv)
    models = [train('RUI_RO_CHUYEN_NHUONG', gen_transfer, 'chuyen nhuong de ban chui', csvs.get('RUI_RO_CHUYEN_NHUONG')),
              train('CAU_GIA', gen_hold, 'giu cho cua bot / cau gia', csvs.get('CAU_GIA'))]
    for m in models:
        if m['MaMoHinh'] in csvs:
            m['PhienBan'] = 'v2-csv'; m['NguonHuanLuyen'] = 'CSV: ' + csvs[m['MaMoHinh']]
    json.dump(models, open('models.json', 'w'), ensure_ascii=False, indent=2)
    with open('seed_models.sql', 'w') as fh:
        for m in models:
            fh.write(
                'INSERT INTO public."MO_HINH_AI" ("MaMoHinh","PhienBan","HeSoChan","TrongSo","ChuanHoa","NguongCanhBao","ChiSoDanhGia","NguonHuanLuyen","KichHoat")\n'
                f"VALUES ('{m['MaMoHinh']}','{m['PhienBan']}',{m['HeSoChan']},'{json.dumps(m['TrongSo'])}'::jsonb,"
                f"'{json.dumps(m['ChuanHoa'])}'::jsonb,{m['NguongCanhBao']},'{json.dumps(m['ChiSoDanhGia'])}'::jsonb,"
                f"'{m['NguonHuanLuyen']}',TRUE)\nON CONFLICT (\"MaMoHinh\",\"PhienBan\") DO NOTHING;\n")
    for m in models:
        print(m['MaMoHinh'], m['ChiSoDanhGia'], 'thr', m['NguongCanhBao'])
        print('  ', m['TrongSo'])
