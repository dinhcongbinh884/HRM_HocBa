/* Màn Cơ chế KPI & Hoa hồng — đầy đủ 7 vị trí theo file (PL 02 / PL 04 / PL 02.2) Học Bá Education.
   Hỗ trợ chỉnh sửa trực tiếp tất cả thông số, lưu cấu hình & tính thử COM tức thì. */
import { useState, useMemo, useEffect } from 'react';
import { uiConfirm } from '../../utils/dialog';
import Modal from '../../components/Modal';
import './Period.css';

const LS_KEY = 'hb_kpi_commission_cfg_v1';
const fmtVnd = (n) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;

const DEFAULT_CFG = {
  sale: [
    { lv: 'A1',  base: 6200000,  step: 20000000, kpi: 90000000,  pct: 1.5 },
    { lv: 'A2',  base: 7000000,  step: 20000000, kpi: 110000000, pct: 2.5 },
    { lv: 'A3',  base: 8000000,  step: 20000000, kpi: 130000000, pct: 3.0 },
    { lv: 'A4',  base: 8500000,  step: 20000000, kpi: 150000000, pct: 3.5 },
    { lv: 'A5',  base: 9200000,  step: 20000000, kpi: 170000000, pct: 4.0 },
    { lv: 'A6',  base: 10200000, step: 20000000, kpi: 190000000, pct: 4.4 },
    { lv: 'A7',  base: 11400000, step: 20000000, kpi: 210000000, pct: 4.7 },
    { lv: 'A8',  base: 12200000, step: 20000000, kpi: 230000000, pct: 5.0 },
    { lv: 'A9',  base: 13400000, step: 30000000, kpi: 260000000, pct: 5.1 },
    { lv: 'A10', base: 15000000, step: 30000000, kpi: 290000000, pct: 5.2 },
  ],
  leadSaleTenure: [
    { group: 'Nhóm E', name: 'Khởi động', time: 'TV tháng 1',     min: 60000000,  avg: 90000000,  exp: 120000000 },
    { group: 'Nhóm D', name: 'Tiềm năng', time: 'TV 2 - 3 tháng', min: 120000000, avg: 145000000, exp: 170000000 },
    { group: 'Nhóm C', name: 'Độc lập',   time: 'TV 4 - 6 tháng', min: 170000000, avg: 200000000, exp: 230000000 },
    { group: 'Nhóm B', name: 'Trụ cột',   time: 'TV 7 - 12 tháng',min: 230000000, avg: 275000000, exp: 320000000 },
    { group: 'Nhóm A', name: 'Key Sale',  time: 'TV > 1 năm',     min: 260000000, avg: 330000000, exp: 400000000 },
  ],
  leadSaleTeam: [
    { size: '≤ 7 nhân sự', min: 0.45, avg: 0.45, exp: 0.45 },
    { size: '10 nhân sự',  min: 0.65, avg: 0.65, exp: 0.65 },
    { size: '16 nhân sự',  min: 0.75, avg: 0.75, exp: 0.75 },
    { size: '25 nhân sự',  min: 0.80, avg: 0.80, exp: 0.80 },
  ],
  opsStaff: [
    { lv: 'Level 0', hv: 0,   kpi: 55000000,  pct: 2.0 },
    { lv: 'Level 1', hv: 170, kpi: 60000000,  pct: 3.0 },
    { lv: 'Level 2', hv: 240, kpi: 95000000,  pct: 4.0 },
    { lv: 'Level 3', hv: 320, kpi: 140000000, pct: 4.5 },
    { lv: 'Level 4', hv: 415, kpi: 195000000, pct: 4.8 },
    { lv: 'Level 5', hv: 530, kpi: 260000000, pct: 5.0 },
  ],
  opsManager: [
    { lv: 'Level 1', staff: 4, avgRev: 80000000, rate: 80,  pct: 0.2 },
    { lv: 'Level 2', staff: 4, avgRev: 80000000, rate: 100, pct: 0.5 },
    { lv: 'Level 3', staff: 5, avgRev: 80000000, rate: 120, pct: 0.5 },
    { lv: 'Level 4', staff: 5, avgRev: 80000000, rate: 140, pct: 0.5 },
    { lv: 'Level 5', staff: 5, avgRev: 80000000, rate: 175, pct: 0.5 },
    { lv: 'Level 6', staff: 6, avgRev: 80000000, rate: 200, pct: 0.5 },
  ],
  hcns: [
    { pct: 150, label: '≥ 150% KPI tuyển dụng',      com: 3000000 },
    { pct: 120, label: '120% – 149% KPI tuyển dụng', com: 2500000 },
    { pct: 100, label: '100% – 119% KPI tuyển dụng', com: 2000000 },
    { pct: 90,  label: '90% – 99% KPI tuyển dụng',   com: 1500000 },
    { pct: 80,  label: '80% – 89% KPI tuyển dụng',   com: 500000 },
  ],
  digital: {
    title: 'Nhân viên Digital MKT',
    note: 'Điều kiện: Chi phí Ads không vượt quá ME/RE 19% so với doanh thu.',
    levels: [
      { lv: 'A1',  pct: 0.40, rev: 200000000,  base: 8500000 },
      { lv: 'A2',  pct: 0.50, rev: 310000000,  base: 8500000 },
      { lv: 'A3',  pct: 0.60, rev: 420000000,  base: 10000000 },
      { lv: 'A4',  pct: 0.70, rev: 540000000,  base: 12000000 },
      { lv: 'A5',  pct: 0.80, rev: 680000000,  base: 12000000 },
      { lv: 'A6',  pct: 0.90, rev: 850000000,  base: 14000000 },
      { lv: 'A7',  pct: 1.00, rev: 1060000000, base: 14000000 },
      { lv: 'A8',  pct: 1.10, rev: 1320000000, base: 14000000 },
      { lv: 'A9',  pct: 1.15, rev: 1640000000, base: 14000000 },
      { lv: 'A10', pct: 1.20, rev: 2030000000, base: 14000000 },
    ],
    mere: [
      { lv: 'L1', mere: 21, mult: 50 },  { lv: 'L2', mere: 19, mult: 70 },
      { lv: 'L3', mere: 18, mult: 80 },  { lv: 'L4', mere: 17, mult: 100 },
      { lv: 'L5', mere: 16, mult: 120 }, { lv: 'L6', mere: 15, mult: 140 },
      { lv: 'L7', mere: 14, mult: 150 }, { lv: 'L8', mere: 13, mult: 160 },
      { lv: 'L9', mere: 12, mult: 170 }, { lv: 'L10', mere: 10, mult: 180 },
    ],
  },
  lead_mkt: {
    title: 'Lead Marketing (Doanh thu team)',
    note: 'Tính theo Doanh thu team (không bao gồm DT cá nhân Lead). Ngưỡng ME/RE tối đa 19%.',
    levels: [
      { lv: 'A1',  pct: 0.20, rev: 500000000,  base: 15000000 },
      { lv: 'A2',  pct: 0.25, rev: 650000000,  base: 15000000 },
      { lv: 'A3',  pct: 0.30, rev: 800000000,  base: 15000000 },
      { lv: 'A4',  pct: 0.40, rev: 950000000,  base: 15000000 },
      { lv: 'A5',  pct: 0.50, rev: 1100000000, base: 17000000 },
      { lv: 'A6',  pct: 0.60, rev: 1270000000, base: 17000000 },
      { lv: 'A7',  pct: 0.70, rev: 1480000000, base: 17000000 },
      { lv: 'A8',  pct: 0.80, rev: 1740000000, base: 18000000 },
      { lv: 'A9',  pct: 0.85, rev: 2060000000, base: 18000000 },
      { lv: 'A10', pct: 0.90, rev: 2450000000, base: 18000000 },
    ],
    mere: [
      { lv: 'L1', mere: 21, mult: 50 },  { lv: 'L2', mere: 19, mult: 70 },
      { lv: 'L3', mere: 18, mult: 80 },  { lv: 'L4', mere: 17, mult: 100 },
      { lv: 'L5', mere: 16, mult: 120 }, { lv: 'L6', mere: 15, mult: 140 },
      { lv: 'L7', mere: 14, mult: 150 }, { lv: 'L8', mere: 13, mult: 160 },
      { lv: 'L9', mere: 12, mult: 170 }, { lv: 'L10', mere: 10, mult: 180 },
    ],
  },
  content: {
    title: 'Nhân viên Content MKT',
    note: 'Áp dụng cho doanh thu cá nhân từ nội dung. Mốc chuẩn ME/RE 14% = 100% COM.',
    levels: [
      { lv: 'A1',  pct: 0.40, rev: 150000000, base: 0 },
      { lv: 'A2',  pct: 0.55, rev: 250000000, base: 0 },
      { lv: 'A3',  pct: 0.70, rev: 350000000, base: 0 },
      { lv: 'A4',  pct: 0.85, rev: 450000000, base: 0 },
      { lv: 'A5',  pct: 1.00, rev: 500000000, base: 0 },
      { lv: 'A6',  pct: 1.15, rev: 550000000, base: 0 },
      { lv: 'A7',  pct: 1.30, rev: 600000000, base: 0 },
      { lv: 'A8',  pct: 1.45, rev: 650000000, base: 0 },
      { lv: 'A9',  pct: 1.60, rev: 750000000, base: 0 },
      { lv: 'A10', pct: 1.75, rev: 850000000, base: 0 },
    ],
    mere: [
      { lv: 'L1', mere: 18, mult: 50 },  { lv: 'L2', mere: 17, mult: 60 },
      { lv: 'L3', mere: 16, mult: 70 },  { lv: 'L4', mere: 15, mult: 80 },
      { lv: 'L5', mere: 14, mult: 100 }, { lv: 'L6', mere: 13, mult: 120 },
      { lv: 'L7', mere: 12, mult: 140 }, { lv: 'L8', mere: 11, mult: 160 },
      { lv: 'L9', mere: 10, mult: 180 }, { lv: 'L10', mere: 9, mult: 200 },
    ],
  },
};

const ROLE_TABS = [
  ['sale', 'NV Sale (TVTS)'],
  ['lead_sale', 'Lead Sale'],
  ['ops', 'Vận hành'],
  ['hcns', 'HCNS'],
  ['digital', 'Digital MKT'],
  ['lead_mkt', 'Lead MKT'],
  ['content', 'Content MKT'],
];

const numInput = (w = 115) => ({
  width: w, padding: '5px 8px', borderRadius: 8, border: '1px solid #CBD5E1',
  fontSize: 13, fontWeight: 600, textAlign: 'right', fontFamily: 'monospace', background: '#FFFFFF',
});

function loadSaved() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? { ...DEFAULT_CFG, ...JSON.parse(raw) } : structuredClone(DEFAULT_CFG);
  } catch {
    return structuredClone(DEFAULT_CFG);
  }
}

export default function KpiCommissionConfig() {
  const [cfg, setCfg] = useState(loadSaved);
  const [meta, setMeta] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [role, setRole] = useState('sale');
  const [hires,setHires]=useState('');
  const [target,setTarget]=useState('');
  const [simRev, setSimRev] = useState(150000000);
  const [days, setDays] = useState(25);
  const [standard, setStandard] = useState(25);
  const [simMere, setSimMere] = useState(16);
  const [editSnap, setEditSnap] = useState(null);
  const openEdit = () => { setEditSnap({ cfg: structuredClone(cfg), dirty }); };
  const cancelEdit = () => { if (editSnap) { setCfg(editSnap.cfg); setDirty(editSnap.dirty); } setEditSnap(null); };

  useEffect(() => {
    fetch('/hocba/payroll/api/kpi-config', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((res) => {
        const d = res?.data || res;
        if (d?.config) setCfg({ ...DEFAULT_CFG, ...d.config });
        if (d?.meta) setMeta(d.meta);
      })
      .catch(() => {});
  }, []);

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 3000); };

  const updateList = (key, idx, field, val) => {
    setCfg((prev) => {
      const next = structuredClone(prev);
      next[key][idx][field] = Number(val);
      return next;
    });
    setDirty(true);
  };

  const updateMkt = (mktKey, subKey, idx, field, val) => {
    setCfg((prev) => {
      const next = structuredClone(prev);
      next[mktKey][subKey][idx][field] = Number(val);
      return next;
    });
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/hocba/payroll/api/kpi-config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: cfg }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.error || json.message || 'Chưa lưu được chính sách');
      const d = json.data || json;
      if (d?.meta) setMeta(d.meta);
      localStorage.setItem(LS_KEY, JSON.stringify(cfg));
      setDirty(false);
      flash('Đã lưu chính sách KPI và hoa hồng.');
    } catch (e) {
      flash(e.message || 'Lỗi lưu cấu hình KPI.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!(await uiConfirm('Khôi phục toàn bộ thông số KPI & Hoa hồng về chuẩn mặc định theo file Excel?'))) return;
    localStorage.removeItem(LS_KEY);
    setCfg(structuredClone(DEFAULT_CFG));
    setDirty(true);
    flash('Đã khôi phục thông số mặc định.');
  };

  const saleSim = useMemo(() => {
    const rev = simRev === '' ? NaN : Number(simRev);
    const hit = [...cfg.sale].reverse().find((r) => rev >= r.kpi) || cfg.sale[0];
    const ok = rev >= cfg.sale[0].kpi;
    const com = ok ? Math.round(rev * (hit.pct / 100)) : 0;
    return { lv: ok ? hit.lv : 'Dưới A1', pct: ok ? hit.pct : 0, base: hit.base, com, total: rev >= 0 && standard > 0 && days !== "" && days >= 0 ? Math.round(hit.base * days / standard) + com : null };
  }, [simRev, cfg.sale, days, standard]);

  const mktKey = (role === 'digital' || role === 'lead_mkt' || role === 'content') ? role : 'digital';
  const mktCfg = cfg[mktKey];
  const mktSim = useMemo(() => {
    const rev = simRev === '' ? NaN : Number(simRev);
    const mere = simMere === '' ? NaN : Number(simMere);
    const hitA = [...mktCfg.levels].reverse().find(r => rev >= r.rev);
    const hitL = mere >= 0 && mere <= 19 && [...mktCfg.mere].reverse().find(m => mere <= m.mere);
    const mult = hitL?.mult ?? 0;
    const effPct = (hitA?.pct ?? 0) * mult / 100;
    return { lvA: hitA?.lv || 'Chưa đạt A1', lvL: hitL?.lv || (mere > 19 ? 'Vượt giới hạn 19%' : 'Ngoài bảng hệ số'), mult, effPct: +effPct.toFixed(6), com: rev>=0 && mere>=0 ? Math.round(rev * effPct / 100) : null };
  }, [simRev, simMere, mktCfg]);

  const renderBody = () => (
    <>
      {role === 'sale' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.85fr) minmax(290px, 1fr)', gap: 14, alignItems: 'start' }}>
          <div className="pp-card">
            <div className="pp-card-head">
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0F172A' }}>1. NV Sale TVTS — Bậc A1 → A10</h3>
                <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                  Lương cứng tăng dần theo cấp bậc cộng hoa hồng lũy tiến theo doanh số thực thu trong kỳ.
                </div>
              </div>
              <span className="pp-st-badge" style={{ background: '#DCFCE7', color: '#005F49' }}>✓ Đang áp dụng</span>
            </div>
            <div className="tbl-wrap">
              <table className="pp-dtable">
                <thead>
                  <tr>
                    <th>Cấp bậc</th>
                    <th className="r">Ngưỡng Doanh số (Triệu đ)</th>
                    <th className="r">Lương cứng (Triệu đ)</th>
                    <th className="r">COM %</th>
                    <th className="r">Lương COM mẫu</th>
                    <th className="r">Tổng TN mẫu</th>
                  </tr>
                </thead>
                <tbody>
                  {cfg.sale.map((r, i) => {
                    const com = Math.round(r.kpi * (r.pct / 100));
                    return (
                      <tr key={r.lv}>
                        <td><span className="pp-st-badge" style={{ background: '#ECFDF5', color: '#005F49', fontWeight: 700 }}>{r.lv}</span></td>
                        <td className="r"><input type="number" step="5" value={+(r.kpi / 1000000).toFixed(2)} onChange={(e) => updateList('sale', i, 'kpi', Number(e.target.value) * 1000000)} style={numInput(82)} /> <span className="m">tr</span></td>
                        <td className="r"><input type="number" step="0.2" value={+(r.base / 1000000).toFixed(2)} onChange={(e) => updateList('sale', i, 'base', Number(e.target.value) * 1000000)} style={numInput(78)} /> <span className="m">tr</span></td>
                        <td className="r" style={{ color: '#005F49', fontWeight: 700 }}><input type="number" step="0.1" value={r.pct} onChange={(e) => updateList('sale', i, 'pct', e.target.value)} style={numInput(64)} /> %</td>
                        <td className="r" style={{ fontWeight: 600, color: '#005F49' }}>{fmtVnd(com)}</td>
                        <td className="r b">{fmtVnd(r.base + com)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: '#F8FAFC', fontSize: 12, color: '#64748B' }}>
              <span>Các giá trị chỉnh sửa sẽ được đồng bộ trực tiếp vào kỳ tính lương khi bấm Lưu.</span>
              <button type="button" className="pp-outline-btn" onClick={handleReset}>Đặt lại mặc định</button>
            </div>
          </div>

          {/* Right: Live Calculator Card */}
          <div className="pp-card pp-pay-card" style={{ position: 'sticky', top: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0F172A' }}>Tính thử KPI & Hoa hồng</h3>
              <span className="pp-st-badge" style={{ background: '#ECFDF5', color: '#005F49' }}>Live</span>
            </div>

            <div style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: 12.5, fontWeight: 600, color: '#475569' }}>
                Doanh số thực thu (Triệu VNĐ)
                <input
                  type="number" step="10" min="0"
                  value={simRev === '' ? '' : +(simRev / 1000000).toFixed(2)}
                  onChange={(e) => setSimRev(e.target.value === '' ? '' : Number(e.target.value) * 1000000)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: 14, fontWeight: 700, color: '#0F172A', boxSizing: 'border-box' }}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'grid', gap: 5, fontSize: 12.5, fontWeight: 600, color: '#475569' }}>
                  Ngày công thực tế
                  <input
                    type="number" min="0" step="0.5" value={days}
                    onChange={(e) => setDays(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: 14, fontWeight: 700, color: '#0F172A', boxSizing: 'border-box' }}
                  />
                </label>
                <label style={{ display: 'grid', gap: 5, fontSize: 12.5, fontWeight: 600, color: '#475569' }}>
                  Công chuẩn
                  <input
                    type="number" min="1" value={standard}
                    onChange={(e) => setStandard(e.target.value)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: 14, fontWeight: 700, color: '#0F172A', boxSizing: 'border-box' }}
                  />
                </label>
              </div>

              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '14px 16px', display: 'grid', gap: 9, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748B' }}>Bậc đạt được</span>
                  <b style={{ color: '#005F49' }}>{saleSim.lv} ({saleSim.pct}%)</b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748B' }}>Lương cứng theo công</span>
                  <b style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {standard > 0 && days !== '' && days >= 0 ? fmtVnd(Math.round(saleSim.base * days / standard)) : '—'}
                  </b>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748B' }}>Hoa hồng / Thưởng KPI</span>
                  <b style={{ color: '#005F49', fontVariantNumeric: 'tabular-nums' }}>+{fmtVnd(saleSim.com)}</b>
                </div>
                <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 10, marginTop: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 700, color: '#0F172A' }}>Tổng thu nhập ước tính</span>
                  <strong style={{ fontSize: 20, fontWeight: 800, color: '#005F49', fontVariantNumeric: 'tabular-nums' }}>
                    {saleSim.total === null ? 'Kiểm tra công' : fmtVnd(saleSim.total)}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. LEAD SALE */}
      {role === 'lead_sale' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
            <div className="card-head" style={{ padding: '14px 18px' }}>
              <h3 style={{ margin: 0 }}>(PL 01) Doanh thu năng lực theo thâm niên</h3>
              <span className="sub">Quy đổi theo số ngày làm thực tế (ngày / 25)</span>
            </div>
            <div className="tbl-wrap">
              <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th>Nhóm</th><th>Tên</th><th>Thâm niên</th>
                    <th className="tbl-num">Tối thiểu (Triệu đ)</th>
                    <th className="tbl-num">Trung bình (Triệu đ)</th>
                    <th className="tbl-num">Kỳ vọng (Triệu đ)</th>
                  </tr>
                </thead>
                <tbody>
                  {cfg.leadSaleTenure.map((r, i) => (
                    <tr key={r.group}>
                      <td><span style={{ padding: '3px 10px', borderRadius: 99, fontWeight: 700, fontSize: 12, background: '#EEF2FF', color: '#4F46E5' }}>{r.group}</span></td>
                      <td style={{ fontWeight: 600 }}>{r.name}</td>
                      <td className="muted">{r.time}</td>
                      <td className="tbl-num"><input type="number" step="10" value={+(Number(r.min) / 1000000).toFixed(2)} onChange={(e) => updateList('leadSaleTenure', i, 'min', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                      <td className="tbl-num"><input type="number" step="10" value={+(Number(r.avg) / 1000000).toFixed(2)} onChange={(e) => updateList('leadSaleTenure', i, 'avg', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                      <td className="tbl-num"><input type="number" step="10" value={+(Number(r.exp) / 1000000).toFixed(2)} onChange={(e) => updateList('leadSaleTenure', i, 'exp', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
            <div className="card-head" style={{ padding: '14px 18px' }}>
              <h3 style={{ margin: 0 }}>(PL 04) Tỷ lệ % COM Leader theo Quy mô team</h3>
            </div>
            <div className="tbl-wrap">
              <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th>Quy mô team</th>
                    <th className="tbl-num">% COM Tối thiểu</th>
                    <th className="tbl-num">% COM Trung bình</th>
                    <th className="tbl-num">% COM Kỳ vọng</th>
                  </tr>
                </thead>
                <tbody>
                  {cfg.leadSaleTeam.map((r, i) => (
                    <tr key={r.size}>
                      <td style={{ fontWeight: 600 }}>{r.size}</td>
                      <td className="tbl-num"><input type="number" step="0.05" value={r.min} onChange={(e) => updateList('leadSaleTeam', i, 'min', e.target.value)} style={numInput(80)} /> %</td>
                      <td className="tbl-num"><input type="number" step="0.05" value={r.avg} onChange={(e) => updateList('leadSaleTeam', i, 'avg', e.target.value)} style={numInput(80)} /> %</td>
                      <td className="tbl-num"><input type="number" step="0.05" value={r.exp} onChange={(e) => updateList('leadSaleTeam', i, 'exp', e.target.value)} style={numInput(80)} /> %</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. VẬN HÀNH */}
      {role === 'ops' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
            <div className="card-head" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0 }}>Cơ chế COM — Nhân viên Vận hành</h3></div>
            <div className="tbl-wrap">
              <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th>Level</th>
                    <th className="tbl-num">Quy mô HV</th>
                    <th className="tbl-num">KPI Doanh thu (Triệu đ)</th>
                    <th className="tbl-num">% COM</th>
                    <th className="tbl-num">COM mẫu</th>
                  </tr>
                </thead>
                <tbody>
                  {cfg.opsStaff.map((r, i) => (
                    <tr key={r.lv}>
                      <td><span style={{ padding: '3px 10px', borderRadius: 99, fontWeight: 700, fontSize: 12, background: '#EEF2FF', color: '#4F46E5' }}>{r.lv}</span></td>
                      <td className="tbl-num"><input type="number" value={r.hv} onChange={(e) => updateList('opsStaff', i, 'hv', e.target.value)} style={numInput(80)} /></td>
                      <td className="tbl-num"><input type="number" step="5" value={+(Number(r.kpi) / 1000000).toFixed(2)} onChange={(e) => updateList('opsStaff', i, 'kpi', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                      <td className="tbl-num"><input type="number" step="0.1" value={r.pct} onChange={(e) => updateList('opsStaff', i, 'pct', e.target.value)} style={numInput(75)} /> %</td>
                      <td className="tbl-num mono" style={{ fontWeight: 700, color: '#059669' }}>{fmtVnd(r.kpi * r.pct / 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
            <div className="card-head" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3 style={{ margin: 0 }}>Cơ chế COM — Quản lý Vận hành</h3></div>
            <div className="tbl-wrap">
              <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th>Level</th>
                    <th className="tbl-num">NS quản lý</th>
                    <th className="tbl-num">DT TB / NS</th>
                    <th className="tbl-num">Tỷ lệ KPI (%)</th>
                    <th className="tbl-num">KPI DT Team</th>
                    <th className="tbl-num">% COM</th>
                    <th className="tbl-num">COM mẫu</th>
                  </tr>
                </thead>
                <tbody>
                  {cfg.opsManager.map((r, i) => {
                    const teamKpi = Math.round(r.staff * r.avgRev * (r.rate / 100));
                    return (
                      <tr key={r.lv}>
                        <td><span style={{ padding: '3px 10px', borderRadius: 99, fontWeight: 700, fontSize: 12, background: '#F0FDF4', color: '#15803D' }}>{r.lv}</span></td>
                        <td className="tbl-num"><input type="number" value={r.staff} onChange={(e) => updateList('opsManager', i, 'staff', e.target.value)} style={numInput(65)} /></td>
                        <td className="tbl-num"><input type="number" step="5" value={+(Number(r.avgRev) / 1000000).toFixed(2)} onChange={(e) => updateList('opsManager', i, 'avgRev', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                        <td className="tbl-num"><input type="number" step="5" value={r.rate} onChange={(e) => updateList('opsManager', i, 'rate', e.target.value)} style={numInput(70)} /> %</td>
                        <td className="tbl-num mono" style={{ fontWeight: 600 }}>{fmtVnd(teamKpi)}</td>
                        <td className="tbl-num"><input type="number" step="0.05" value={r.pct} onChange={(e) => updateList('opsManager', i, 'pct', e.target.value)} style={numInput(70)} /> %</td>
                        <td className="tbl-num mono" style={{ fontWeight: 700, color: '#059669' }}>{fmtVnd(teamKpi * r.pct / 100)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. HCNS */}
      {role === 'hcns' && <section className="card" style={{padding:16,display:'flex',gap:18,flexWrap:'wrap',alignItems:'center'}}>
        <label>Chỉ tiêu tuyển <input type="number" min="1" value={target} onChange={e=>setTarget(e.target.value)} style={numInput(75)}/></label>
        <label>Đã tuyển <input type="number" min="0" value={hires} onChange={e=>setHires(e.target.value)} style={numInput(75)}/></label>
        <strong>{target>0 && hires!=='' && hires>=0 && Number.isInteger(+target) && Number.isInteger(+hires)
          ? (100*hires/target).toLocaleString('vi-VN',{maximumFractionDigits:2})+'% · Thưởng dự kiến '+fmtVnd([...cfg.hcns].sort((a,b)=>b.pct-a.pct).find(r=>100*hires>=r.pct*target)?.com ?? 0)
          : 'Nhập số người để tính thử'}</strong>
      </section>}
      {role === 'hcns' && (
        <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
          <div className="card-head" style={{ padding: '14px 18px' }}>
            <h3 style={{ margin: 0 }}>Cơ chế thưởng KPI — Khối HCNS (Tuyển dụng)</h3>
            <span className="sub">Tỷ lệ HTCV = Kết quả tuyển dụng / KPI tuyển dụng</span>
          </div>
          <div className="tbl-wrap">
            <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
              <thead>
                <tr>
                  <th>Mức hoàn thành (% HTCV)</th>
                  <th>Mô tả ngưỡng</th>
                  <th className="tbl-num">Thưởng COM cố định (Triệu đ)</th>
                </tr>
              </thead>
              <tbody>
                {cfg.hcns.map((r, i) => (
                  <tr key={i}>
                    <td><input type="number" step="5" value={r.pct} onChange={(e) => updateList('hcns', i, 'pct', e.target.value)} style={numInput(80)} /> %</td>
                    <td className="muted">{r.label}</td>
                    <td className="tbl-num"><input type="number" step="0.1" value={+(Number(r.com) / 1000000).toFixed(2)} onChange={(e) => updateList('hcns', i, 'com', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5, 6, 7. DIGITAL MKT / LEAD MKT / CONTENT MKT */}
      {(role === 'digital' || role === 'lead_mkt' || role === 'content') && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ padding: '12px 18px', borderRadius: 16, background: '#F5F7FF', borderColor: '#C7D2FE', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: 13, color: '#312E81' }}>Tính thử COM:</span>
              <label style={{ fontSize: 12.5 }}>Doanh thu:
                <input type="number" step="50000000" value={simRev} onChange={(e) => setSimRev(e.target.value)} style={{ ...numInput(145), marginLeft: 6 }} />
              </label>
              <label style={{ fontSize: 12.5 }}>ME/RE (%):
                <input type="number" step="1" value={simMere} onChange={(e) => setSimMere(e.target.value)} style={{ ...numInput(65), marginLeft: 6 }} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 16, fontSize: 13, flexWrap: 'wrap' }}>
              <span>Bậc: <b style={{ color: '#4F46E5' }}>{mktSim.lvA} × {mktSim.lvL}</b> ({mktSim.mult}%)</span>
              <span>% COM thực: <b>{mktSim.effPct}%</b></span>
              <span>Tiền COM: <b style={{ color: '#059669' }}>{mktSim.com === null ? 'Chưa đủ dữ liệu' : fmtVnd(mktSim.com)}</b></span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 16, alignItems: 'start' }}>
            <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
              <div className="card-head" style={{ padding: '14px 18px' }}>
                <h3 style={{ margin: 0 }}>(PL 02.2) Bậc Doanh thu — {mktCfg.title}</h3>
              </div>
              <div className="tbl-wrap">
                <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
                  <thead>
                    <tr>
                      <th>Level</th>
                      <th className="tbl-num">Doanh thu từ (Triệu đ)</th>
                      <th className="tbl-num">% COM</th>
                      {mktCfg.levels[0].base > 0 && <th className="tbl-num">Lương cứng</th>}
                      <th className="tbl-num">COM chuẩn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mktCfg.levels.map((r, i) => (
                      <tr key={r.lv}>
                        <td><span style={{ padding: '2px 9px', borderRadius: 99, fontWeight: 700, fontSize: 12, background: '#EEF2FF', color: '#4F46E5' }}>{r.lv}</span></td>
                        <td className="tbl-num"><input type="number" step="10" value={+(Number(r.rev) / 1000000).toFixed(2)} onChange={(e) => updateMkt(mktKey, 'levels', i, 'rev', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                        <td className="tbl-num"><input type="number" step="0.05" value={r.pct} onChange={(e) => updateMkt(mktKey, 'levels', i, 'pct', e.target.value)} style={numInput(70)} /> %</td>
                        {mktCfg.levels[0].base > 0 && (
                          <td className="tbl-num"><input type="number" step="0.5" value={+(Number(r.base) / 1000000).toFixed(2)} onChange={(e) => updateMkt(mktKey, 'levels', i, 'base', Number(e.target.value) * 1000000)} style={numInput(90)} /> <span className="m">tr</span></td>
                        )}
                        <td className="tbl-num mono" style={{ fontWeight: 600, color: '#059669' }}>{fmtVnd(r.rev * r.pct / 100)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
              <div className="card-head" style={{ padding: '14px 18px' }}>
                <h3 style={{ margin: 0 }}>Hệ số thưởng theo ME/RE</h3>
              </div>
              <div className="tbl-wrap">
                <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
                  <thead>
                    <tr>
                      <th>Level</th>
                      <th className="tbl-num">ME/RE (%)</th>
                      <th className="tbl-num">% Nhận COM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mktCfg.mere.map((m, i) => (
                      <tr key={m.lv} style={m.mult === 100 ? { background: '#F0FDF4' } : undefined}>
                        <td style={{ fontWeight: 700 }}>{m.lv}</td>
                        <td className="tbl-num"><input type="number" step="1" value={m.mere} onChange={(e) => updateMkt(mktKey, 'mere', i, 'mere', e.target.value)} style={numInput(65)} /> %</td>
                        <td className="tbl-num"><input type="number" step="10" value={m.mult} onChange={(e) => updateMkt(mktKey, 'mere', i, 'mult', e.target.value)} style={numInput(70)} /> %</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="muted" style={{ padding: '10px 14px', fontSize: 12, borderTop: '1px solid #E2E8F0' }}>
                {mktCfg.note}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 24, fontFamily: "'Inter', system-ui, sans-serif" }}>
      {toast && <div className="hb-mini-toast">{toast}</div>}

      {/* Header (Stitch style) */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em' }}>
            Cấu hình KPI & Hoa hồng (7 vị trí)
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748B' }}>
            Thiết lập bậc doanh số, lương cứng theo level và tỷ lệ hoa hồng (COM%) tự động áp dụng vào kỳ tính lương Học Bá HRM.
            {meta?.updatedBy && (
              <span style={{ marginLeft: 8, color: '#475569' }}>
                · Lưu bởi <b>{meta.updatedBy}</b> ({meta.updatedAt})
              </span>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="pp-main" disabled={saving} onClick={handleSave}>
            {saving ? 'Đang lưu...' : dirty ? 'Lưu cấu hình KPI ●' : 'Lưu cấu hình KPI'}
          </button>
        </div>
      </div>

      {/* Thanh chọn 7 vị trí (Stitch Emerald Pills) */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {ROLE_TABS.map(([id, lbl]) => {
          const active = role === id;
          return (
            <button key={id} type="button" onClick={() => setRole(id)} style={{
              border: active ? '1px solid #005F49' : '1px solid #E2E8F0',
              outline: 'none', padding: '8px 14px', borderRadius: 10, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
              background: active ? '#005F49' : '#FFFFFF',
              color: active ? '#FFFFFF' : '#475569',
              boxShadow: active ? '0 2px 6px rgba(0,95,73,0.18)' : '0 1px 2px rgba(15,23,42,0.03)',
              transition: 'all .15s',
            }}>{lbl}</button>
          );
        })}
        <button type="button" className="pp-outline-btn" style={{ marginLeft: 'auto' }} onClick={openEdit}>✎ Sửa cấu hình</button>
      </div>

      {/* 1. NV SALE — 2-Column Stitch Layout (Table Left + Live Calculator Right) */}
      <div className="kpi-ro" title="Bấm vào bảng để sửa" onClick={(e) => { if (e.target.closest('table')) openEdit(); }}>
        {renderBody()}
      </div>

      {editSnap && (
        <Modal lg maxWidth={1180} onClose={cancelEdit}>
          <div className="al-modal-head">
            <h3 style={{ margin: 0 }}>Sửa cấu hình — {ROLE_TABS.find(([id]) => id === role)?.[1]}</h3>
          </div>
          <div className="al-modal-body kpi-edit" style={{ maxHeight: '70vh', overflow: 'auto' }}>
            {renderBody()}
          </div>
          <div className="al-modal-foot">
            <button type="button" className="pp-outline-btn" onClick={cancelEdit}>Huỷ</button>
            <button type="button" className="pp-main" disabled={saving} onClick={async () => { setEditSnap(null); await handleSave(); }}>{saving ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
