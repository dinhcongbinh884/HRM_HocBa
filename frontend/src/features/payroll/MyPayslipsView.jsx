import './stitchPayslip.generated.css';
/* Phiếu lương cá nhân (self-service authenticated view) — mọi nhân viên xem & xác nhận phiếu lương của CHÍNH MÌNH trong ứng dụng SPA Học Bá HRM. */
import { useState, useEffect } from 'react';
import { fetchMyPayslips, employeeConfirmPayslip } from '../../api/payroll';
import Icon from '../../components/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { hbVND } from '../../utils/format';

const CONFIRM_MAP = {
  pending:   { label: 'Chờ xác nhận', bg: '#fef3c7', color: '#92400e', icon: 'clock' },
  confirmed: { label: 'Đã xác nhận',  bg: '#dcfce7', color: '#166534', icon: 'checkCircle' },
  rejected:  { label: 'Phản hồi khiếu nại', bg: '#fee2e2', color: '#991b1b', icon: 'xCircle' },
};

const FEEDBACK_PRESETS = [
  'Sai số ngày công / giờ OT',
  'Thiếu tiền phụ cấp ăn trưa',
  'Tính sai khấu trừ BHXH/BHYT',
  'Chưa cộng thưởng kinh doanh',
];

export default function MyPayslipsView({ targetSlipId }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);

  // State bộ lọc 2 cấp
  const [selectedPeriod, setSelectedPeriod] = useState(null); // 'MM/YYYY'
  const [selectedSlipId, setSelectedSlipId] = useState(targetSlipId || null);

  // Tab phụ phía bên phải (Ngày công / Bảo hiểm & Thuế)
  const [activeRightTab, setActiveRightTab] = useState('work'); // 'work' | 'tax_ins'

  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState(null);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [fbCategory, setFbCategory] = useState('Ngày công thực tế / Lương cơ bản');
  const [feedback, setFeedback] = useState('');

  const load = () => {
    setErr(null);
    fetchMyPayslips()
      .then((d) => {
        setData(d);
      })
      .catch((e) => setErr(e.message));
  };

  useEffect(load, []);

  const slips = data?.payslips || [];
  const emp = data?.employee;

  // Lấy danh sách các Tháng/Năm duy nhất cho Lọc 1
  const periodOptions = (() => {
    const map = new Map();
    slips.forEach((s) => {
      const m = String(s.month || 1).padStart(2, '0');
      const y = s.year || 2026;
      const key = `${m}/${y}`;
      if (!map.has(key)) {
        map.set(key, { key, label: `Tháng ${m}/${y}`, month: s.month, year: s.year });
      }
    });
    return Array.from(map.values());
  })();

  // Tự động khởi tạo selectedPeriod và selectedSlipId khi có dữ liệu
  useEffect(() => {
    if (slips.length > 0) {
      let targetSlip = null;
      if (selectedSlipId) {
        targetSlip = slips.find((s) => s.id === Number(selectedSlipId));
      }
      if (!targetSlip && targetSlipId) {
        targetSlip = slips.find((s) => s.id === Number(targetSlipId));
      }
      if (!targetSlip) {
        targetSlip = slips[0];
      }

      const pKey = `${String(targetSlip.month || 1).padStart(2, '0')}/${targetSlip.year || 2026}`;
      if (!selectedPeriod || selectedPeriod !== pKey) {
        setSelectedPeriod(pKey);
      }
      if (selectedSlipId !== targetSlip.id) {
        setSelectedSlipId(targetSlip.id);
      }
    }
  }, [data]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải phiếu lương của bạn…" />;

  if (!emp || slips.length === 0) {
    return (
      <div className="content fade-in">
        <div className="card" style={{ padding: 40, textAlign: 'center' }}>
          <EmptyState>Bạn chưa có phiếu lương nào được phát hành.</EmptyState>
        </div>
      </div>
    );
  }

  // Danh sách các phiếu lương thuộc Tháng/Năm đã chọn (Lọc 2)
  const slipsForPeriod = slips.filter((s) => {
    const key = `${String(s.month || 1).padStart(2, '0')}/${s.year || 2026}`;
    return key === selectedPeriod;
  });

  // Xác định phiếu lương active
  let activeSlip = slipsForPeriod.find((s) => s.id === Number(selectedSlipId));
  if (!activeSlip && slipsForPeriod.length > 0) {
    activeSlip = slipsForPeriod[0];
  }
  if (!activeSlip) {
    activeSlip = slips[0];
  }

  const cs = CONFIRM_MAP[activeSlip.employee_confirm] || CONFIRM_MAP.pending;

  // Đổi Lọc 1 (Tháng/Năm) -> tự động chọn phiếu lương đầu tiên trong tháng đó
  const handlePeriodChange = (newPeriod) => {
    setSelectedPeriod(newPeriod);
    const matched = slips.filter(
      (s) => `${String(s.month || 1).padStart(2, '0')}/${s.year || 2026}` === newPeriod
    );
    if (matched.length > 0) {
      setSelectedSlipId(matched[0].id);
    }
    setShowRejectForm(false);
    setActionErr(null);
  };

  const handleAction = async (actionType) => {
    if (actionType === 'reject' && !feedback.trim()) {
      setActionErr('Vui lòng nhập lý do từ chối / khiếu nại.');
      return;
    }
    setBusy(true); setActionErr(null);
    try {
      await employeeConfirmPayslip(activeSlip.id, actionType, feedback);
      setShowRejectForm(false);
      setFeedback('');
      load();
    } catch (e) {
      setActionErr(e.message || 'Thao tác thất bại');
    } finally {
      setBusy(false);
    }
  };

  // Classify lines into standard categories
  const lines = activeSlip.lines || [];
  const worked = activeSlip.worked_days || [];

  const earnings = [];
  const deductions = [];
  const employerContribs = [];
  const taxMetrics = [];

  lines.forEach((l) => {
    const code = (l.code || '').toLowerCase();
    const catCode = (l.category_code || '').toLowerCase();
    const name = (l.name || '').toLowerCase();

    if (catCode === 'thuc_lanh' || code === 'thuc_lanh' || code === 'net' || code === 'tong_thu_nhap') {
      return; // Handled in hero financial summary
    }

    if (code.endsWith('_ct') || catCode.endsWith('_ct') || name.includes('(17.5%) ct') || name.includes('(3%) ct') || name.includes('(1%) ct')) {
      employerContribs.push(l);
    } else if (
      code.includes('tn_tinh_th') || code.includes('tn_truoc_th') || code.includes('tn_mien_th') ||
      code.includes('giam_tru') || code.includes('npt') || name.includes('tính thuế') || name.includes('giảm trừ') || name.includes('miễn thuế')
    ) {
      taxMetrics.push(l);
    } else if (
      code.endsWith('_nv') || code.startsWith('bhxh_') || code.startsWith('bhyt_') || code.startsWith('bhtn_') ||
      code.includes('thue_tncn') || code.includes('tam_ung') || name.includes('bhxh') || name.includes('bhyt') ||
      name.includes('bhtn') || name.includes('thuế') || name.includes('tạm ứng') || l.amount < 0
    ) {
      deductions.push(l);
    } else {
      earnings.push(l);
    }
  });

  const totalEarnings = earnings.reduce((sum, item) => sum + (item.amount || 0), 0);
  const totalDeductions = deductions.reduce((sum, item) => sum + Math.abs(item.amount || 0), 0);
  const totalEmployerContribs = employerContribs.reduce((sum, item) => sum + (item.amount || 0), 0);

  const money = (value) => `${hbVND(value)} ₫`;
  const gross = lines.find((line) => line.code === 'tong_thu_nhap')?.amount ?? totalEarnings;
  const deadline = activeSlip.confirm_deadline ? new Date(activeSlip.confirm_deadline).toLocaleDateString('vi-VN') : '';
  const editable = activeSlip.employee_confirm === 'pending' && activeSlip.email_sent && !activeSlip.is_expired;
  const workDays = worked.find((w) => w.code === 'WORK100')?.number_of_days ?? '—';
  const stdDays = worked.find((w) => w.code === 'STANDARD')?.number_of_days ?? '—';
  const otHours = worked.filter((w) => (w.code || '').toUpperCase().includes('OT')).reduce((s, w) => s + (Number(w.number_of_hours) || 0), 0);
  const initials = (emp?.name || 'NV').trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();

  const statusPillStyle = activeSlip.employee_confirm === 'confirmed'
    ? { background: '#DCFCE7', color: '#14532D' }
    : activeSlip.employee_confirm === 'rejected'
      ? { background: '#FFDAD6', color: '#93000A' }
      : { background: '#FEF3C7', color: '#78350F' };

  const submitReject = () => {
    const combined = `[${fbCategory}] ${feedback.trim()}`;
    setFeedback(combined);
    handleAction('reject');
  };

  return (
    <div className="stitch-slip" style={{ background: '#F6FAF6', minHeight: 'calc(100vh - 64px)', fontFamily: "'Inter', sans-serif", color: '#181D1A' }}>
      {actionErr && (
        <div role="alert" style={{ maxWidth: 1440, margin: '12px auto 0', padding: '10px 16px', background: '#FFDAD6', color: '#93000A', borderRadius: 8, fontSize: 13.5, fontWeight: 500 }}>
          {actionErr}
        </div>
      )}

      <main style={{ maxWidth: 1440, margin: '0 auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Page Header */}
        <section style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 48, height: 48, borderRadius: '9999px', background: '#C6EBDA', color: '#4A6B5E', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16, flexShrink: 0 }}>
              {initials}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <h1 style={{ margin: 0, fontSize: 22, lineHeight: '30px', fontWeight: 700, color: '#181D1A', letterSpacing: '-0.02em' }}>
                  Chi tiết phiếu lương — Tháng {activeSlip.month}/{activeSlip.year}
                </h1>
                <span style={{ ...statusPillStyle, padding: '3px 10px', borderRadius: 9999, fontSize: 12, fontWeight: 600 }}>
                  {cs.label}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13.5, color: '#3E4944' }}>
                Mã phiếu #{activeSlip.number || `PL-${activeSlip.year}${String(activeSlip.month).padStart(2, '0')}-${activeSlip.id}`} • {emp?.name}{emp?.code ? ` (${emp.code})` : ''}{deadline ? ` • Cửa sổ xác nhận đến ${deadline}` : ''}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {/* Soft Custom Period Popover Selector */}
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={periodMenuOpen}
                onClick={() => setPeriodMenuOpen((o) => !o)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8, height: 40, padding: '0 14px',
                  borderRadius: 9999, border: '1px solid #D1DDD6', background: '#FFFFFF',
                  color: '#181D1A', fontSize: 13.5, fontWeight: 600, cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(15,23,42,0.05)', transition: 'all 0.15s ease',
                }}
              >
                <span style={{ color: '#005F49', display: 'inline-flex' }}><Icon name="calendar" size={16} /></span>
                <span>Tháng {activeSlip.month}/{activeSlip.year}</span>
                <span style={{ ...statusPillStyle, padding: '2px 8px', borderRadius: 9999, fontSize: 11.5, fontWeight: 600 }}>
                  {cs.label}
                </span>
                <span style={{ color: '#64748B', display: 'inline-flex', transform: periodMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }}>
                  <Icon name="chevD" size={15} />
                </span>
              </button>

              {periodMenuOpen && (
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 30 }} onClick={() => setPeriodMenuOpen(false)} />
                  <div
                    role="listbox"
                    style={{
                      position: 'absolute', right: 0, top: 'calc(100% + 6px)', zIndex: 40,
                      minWidth: 270, background: '#FFFFFF', border: '1px solid #D1DDD6',
                      borderRadius: 14, padding: 6, boxShadow: '0 10px 28px rgba(15,23,42,0.12)',
                      display: 'flex', flexDirection: 'column', gap: 2,
                    }}
                  >
                    <div style={{ padding: '6px 10px 4px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px', color: '#64748B' }}>
                      Chọn kỳ lương
                    </div>
                    {slips.map((slip) => {
                      const isSel = slip.id === activeSlip.id;
                      const st = CONFIRM_MAP[slip.employee_confirm] || CONFIRM_MAP.pending;
                      const pill = slip.employee_confirm === 'confirmed'
                        ? { background: '#DCFCE7', color: '#14532D' }
                        : slip.employee_confirm === 'rejected'
                          ? { background: '#FFDAD6', color: '#93000A' }
                          : { background: '#FEF3C7', color: '#78350F' };
                      return (
                        <button
                          key={slip.id}
                          type="button"
                          role="option"
                          aria-selected={isSel}
                          onClick={() => {
                            handlePeriodChange(`${String(slip.month).padStart(2, '0')}/${slip.year}`);
                            setSelectedSlipId(slip.id);
                            setFeedback('');
                            setPeriodMenuOpen(false);
                          }}
                          style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                            width: '100%', padding: '9px 12px', borderRadius: 10, border: 'none', cursor: 'pointer',
                            background: isSel ? '#EEF7F2' : 'transparent', textAlign: 'left',
                            color: isSel ? '#005F49' : '#181D1A', fontSize: 13.5, fontWeight: isSel ? 700 : 500,
                          }}
                        >
                          <span style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            <span>Tháng {slip.month}/{slip.year}</span>
                            <span style={{ fontSize: 12, fontWeight: 500, color: '#64748B', fontVariantNumeric: 'tabular-nums' }}>{money(slip.net_amount)}</span>
                          </span>
                          <span style={{ ...pill, padding: '2px 8px', borderRadius: 9999, fontSize: 11.5, fontWeight: 600 }}>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {editable && (
              <>
                <button
                  type="button"
                  onClick={() => setShowRejectForm(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px', borderRadius: 8, border: '1px solid #BA1A1A', background: '#FFFFFF', color: '#BA1A1A', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                >
                  <Icon name="messageSquare" size={16} />
                  <span>Gửi phản hồi</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleAction('confirm')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px', borderRadius: 8, border: 'none', background: '#005F49', color: '#FFFFFF', fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}
                >
                  <Icon name="checkCircle" size={16} />
                  <span>Xác nhận đồng ý</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* 4-Column Pastel KPI Strip (Image 2 style) */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          <article style={{ background: '#FFFFFF', border: '1px solid #DBEAFE', borderRadius: 16, padding: '18px 20px', boxShadow: '0 1px 3px rgba(15,23,42,0.04)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.4px', textTransform: 'uppercase', color: '#1E40AF' }}>Tổng thu nhập (Gross)</span>
              <span style={{ color: '#1E40AF' }}><Icon name="wallet" size={18} /></span>
            </div>
            <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 24, fontWeight: 800, color: '#1E3A8A', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{money(gross)}</span>
            <span style={{ fontSize: 12.5, color: '#3B82F6' }}>Tổng các khoản thu nhập kỳ {activeSlip.month}/{activeSlip.year}</span>
          </article>

          <article style={{ background: '#FFF5F5', border: '1px solid #FECACA', borderRadius: 16, padding: '18px 20px', boxShadow: '0 1px 3px rgba(15,23,42,0.04)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.4px', textTransform: 'uppercase', color: '#DC2626' }}>Tổng khấu trừ</span>
              <span style={{ color: '#DC2626' }}><Icon name="alert" size={18} /></span>
            </div>
            <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 24, fontWeight: 800, color: '#DC2626', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{money(-totalDeductions)}</span>
            <span style={{ fontSize: 12.5, color: '#EF4444' }}>BHXH, BHYT, BHTN &amp; Thuế TNCN</span>
          </article>

          <article style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 16, padding: '18px 20px', boxShadow: '0 1px 3px rgba(15,23,42,0.04)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.4px', textTransform: 'uppercase', color: '#15803D' }}>Thực lĩnh (Net)</span>
              <span style={{ color: '#15803D' }}><Icon name="checkCircle" size={18} /></span>
            </div>
            <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 24, fontWeight: 800, color: '#15803D', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{money(activeSlip.net_amount)}</span>
            <span style={{ fontSize: 12.5, color: '#16A34A' }}>Số tiền thực nhận chuyển khoản</span>
          </article>

          <article style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 16, padding: '18px 20px', boxShadow: '0 1px 3px rgba(15,23,42,0.04)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.4px', textTransform: 'uppercase', color: '#B45309' }}>Công &amp; OT tính lương</span>
              <span style={{ color: '#B45309' }}><Icon name="clock" size={18} /></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 24, fontWeight: 800, color: '#92400E', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{workDays} / {stdDays}</span>
              <span style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D', padding: '2px 8px', borderRadius: 9999, fontSize: 12, fontWeight: 600 }}>+{otHours}h OT</span>
            </div>
            <span style={{ fontSize: 12.5, color: '#D97706' }}>Ngày công thực tế / công chuẩn</span>
          </article>
        </section>

        {/* Main 2-Column Breakdown Grid */}
        <section style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(290px, 1fr)', gap: 24, alignItems: 'start' }}>
          {/* Left 2 Columns */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* 1. Earnings Card */}
            <div style={{ background: '#FFFFFF', border: '1px solid #BDC9C2', borderRadius: 12, overflow: 'hidden' }}>
              <header style={{ padding: '14px 18px', background: '#F0F5F0', borderBottom: '1px solid #BDC9C2', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h2 style={{ margin: 0, fontFamily: "'Inter', sans-serif", fontSize: 16, fontWeight: 600, color: '#181D1A' }}>1. Các khoản thu nhập</h2>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Đơn vị: VNĐ</span>
              </header>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead style={{ borderBottom: '1px solid #BDC9C2' }}>
                    <tr>
                      <th style={{ padding: '10px 18px', fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Khoản mục</th>
                      <th style={{ padding: '10px 18px', fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Diễn giải / Công thức</th>
                      <th style={{ padding: '10px 18px', fontSize: 12, fontWeight: 600, color: '#3E4944', textAlign: 'right' }}>Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {earnings.length === 0 ? (
                      <tr><td colSpan={3} style={{ padding: '16px 18px', color: '#6E7A74', fontSize: 13.5 }}>Chưa có khoản thu nhập chi tiết.</td></tr>
                    ) : earnings.map((line) => (
                      <tr key={line.id} style={{ borderBottom: '1px solid rgba(189,201,194,0.6)' }}>
                        <td style={{ padding: '12px 18px', fontSize: 14, color: '#181D1A', fontWeight: 500 }}>{line.name}</td>
                        <td style={{ padding: '12px 18px', fontSize: 12.5, color: '#3E4944' }}>{line.description || '—'}</td>
                        <td style={{ padding: '12px 18px', textAlign: 'right', fontFamily: "'Inter', sans-serif", fontSize: 13.5, fontWeight: 600, color: '#005F49', fontVariantNumeric: 'tabular-nums' }}>
                          {money(line.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot style={{ background: '#F0F5F0', borderTop: '1px solid #BDC9C2' }}>
                    <tr>
                      <td colSpan={2} style={{ padding: '12px 18px', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: 600, color: '#181D1A' }}>Tổng thu nhập (Gross)</td>
                      <td style={{ padding: '12px 18px', textAlign: 'right', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: 700, color: '#181D1A', fontVariantNumeric: 'tabular-nums' }}>{money(gross)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* 2. Deductions Card */}
            <div style={{ background: '#FFFFFF', border: '1px solid #BDC9C2', borderRadius: 12, overflow: 'hidden' }}>
              <header style={{ padding: '14px 18px', background: '#F0F5F0', borderBottom: '1px solid #BDC9C2', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h2 style={{ margin: 0, fontFamily: "'Inter', sans-serif", fontSize: 16, fontWeight: 600, color: '#181D1A' }}>2. Các khoản khấu trừ</h2>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Theo quy định hiện hành</span>
              </header>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead style={{ borderBottom: '1px solid #BDC9C2' }}>
                    <tr>
                      <th style={{ padding: '10px 18px', fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Khoản mục</th>
                      <th style={{ padding: '10px 18px', fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Mức trích / Diễn giải</th>
                      <th style={{ padding: '10px 18px', fontSize: 12, fontWeight: 600, color: '#3E4944', textAlign: 'right' }}>Số tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deductions.length === 0 ? (
                      <tr><td colSpan={3} style={{ padding: '16px 18px', color: '#6E7A74', fontSize: 13.5 }}>Không có khoản khấu trừ trong kỳ này.</td></tr>
                    ) : deductions.map((line) => (
                      <tr key={line.id} style={{ borderBottom: '1px solid rgba(189,201,194,0.6)' }}>
                        <td style={{ padding: '12px 18px', fontSize: 14, color: '#181D1A', fontWeight: 500 }}>{line.name}</td>
                        <td style={{ padding: '12px 18px', fontSize: 12.5, color: '#3E4944' }}>{line.description || '—'}</td>
                        <td style={{ padding: '12px 18px', textAlign: 'right', fontFamily: "'Inter', sans-serif", fontSize: 13.5, fontWeight: 600, color: '#BA1A1A', fontVariantNumeric: 'tabular-nums' }}>
                          {money(-Math.abs(line.amount))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot style={{ background: '#F0F5F0', borderTop: '1px solid #BDC9C2' }}>
                    <tr>
                      <td colSpan={2} style={{ padding: '12px 18px', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: 600, color: '#181D1A' }}>Tổng khấu trừ</td>
                      <td style={{ padding: '12px 18px', textAlign: 'right', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: 700, color: '#BA1A1A', fontVariantNumeric: 'tabular-nums' }}>{money(-totalDeductions)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* 3. Transparent Worked Days & Tax/Insurance Breakdown */}
            <div style={{ background: '#FFFFFF', border: '1px solid #BDC9C2', borderRadius: 12, overflow: 'hidden' }}>
              <header style={{ padding: '14px 18px', background: '#F0F5F0', borderBottom: '1px solid #BDC9C2', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h2 style={{ margin: 0, fontFamily: "'Inter', sans-serif", fontSize: 16, fontWeight: 600, color: '#181D1A' }}>3. Đối soát ngày công &amp; bảo hiểm / thuế</h2>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Kỳ {activeSlip.month}/{activeSlip.year}</span>
              </header>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
                <div style={{ padding: 18, borderRight: '1px solid #BDC9C2', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#181D1A' }}>Ngày công &amp; OT ghi nhận</span>
                    <span style={{ background: '#DCFCE7', color: '#14532D', padding: '2px 8px', borderRadius: 9999, fontSize: 11.5, fontWeight: 600 }}>{worked.length} khoản</span>
                  </div>
                  {worked.length === 0 ? (
                    <span style={{ fontSize: 12.5, color: '#6E7A74' }}>Không có chi tiết ngày công.</span>
                  ) : worked.map((w, idx) => (
                    <div key={w.id || idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '6px 0', borderBottom: '1px solid rgba(189,201,194,0.5)' }}>
                      <span style={{ color: '#3E4944' }}>{w.name || w.code}</span>
                      <span style={{ fontFamily: "'Inter', sans-serif", color: '#181D1A', fontWeight: 500 }}>
                        {w.number_of_days ? `${w.number_of_days} ngày` : ''}{w.number_of_hours ? ` (${w.number_of_hours}h)` : ''}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#181D1A' }}>Thuế &amp; Công ty đóng BH</span>
                    <span style={{ background: '#C6EBDA', color: '#4A6B5E', padding: '2px 8px', borderRadius: 9999, fontSize: 11.5, fontWeight: 600 }}>Tham chiếu</span>
                  </div>
                  {[...taxMetrics, ...employerContribs].length === 0 ? (
                    <span style={{ fontSize: 12.5, color: '#6E7A74' }}>Không có thông số bổ sung.</span>
                  ) : [...taxMetrics, ...employerContribs].map((m) => (
                    <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '6px 0', borderBottom: '1px solid rgba(189,201,194,0.5)' }}>
                      <span style={{ color: '#3E4944' }}>{m.name}</span>
                      <span style={{ fontFamily: "'Inter', sans-serif", color: '#181D1A', fontWeight: 500 }}>{money(m.amount)}</span>
                    </div>
                  ))}
                  {totalEmployerContribs > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, paddingTop: 6, fontWeight: 600 }}>
                      <span style={{ color: '#3E4944' }}>Tổng công ty đóng BH</span>
                      <span style={{ fontFamily: "'Inter', sans-serif", color: '#005F49' }}>{money(totalEmployerContribs)}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Payment Info, Confirmation Notice & Audit Trail */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <article style={{ background: '#FFFFFF', border: '1px solid #BDC9C2', borderRadius: 12, padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 style={{ margin: 0, fontFamily: "'Inter', sans-serif", fontSize: 16, fontWeight: 600, color: '#181D1A' }}>Thông tin chi trả</h2>
              <div style={{ background: '#F0F5F0', border: '1px solid #BDC9C2', borderRadius: 8, padding: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#3E4944' }}>Số tiền thực lĩnh chuyển khoản</span>
                <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 22, fontWeight: 700, color: '#005F49', fontVariantNumeric: 'tabular-nums' }}>{money(activeSlip.net_amount)}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', fontSize: 13 }}>
                <div style={{ padding: '8px 0', borderBottom: '1px solid rgba(189,201,194,0.6)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ color: '#3E4944' }}>Nhân sự</span>
                  <span style={{ fontWeight: 600, color: '#181D1A' }}>{emp?.name}</span>
                </div>
                <div style={{ padding: '8px 0', borderBottom: '1px solid rgba(189,201,194,0.6)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ color: '#3E4944' }}>Phòng ban</span>
                  <span style={{ fontWeight: 500, color: '#181D1A' }}>{emp?.department || '—'}</span>
                </div>
                <div style={{ padding: '8px 0', borderBottom: '1px solid rgba(189,201,194,0.6)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ color: '#3E4944' }}>Ngân hàng nhận</span>
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: 12.5, color: '#181D1A' }}>{emp?.bank_name || emp?.bank_account || 'Theo hồ sơ NV'}</span>
                </div>
                <div style={{ padding: '8px 0', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ color: '#3E4944' }}>Trạng thái phiếu</span>
                  <span style={{ ...statusPillStyle, padding: '2px 8px', borderRadius: 9999, fontSize: 11.5, fontWeight: 600 }}>{cs.label}</span>
                </div>
              </div>
            </article>

            {editable && (
              <article style={{ background: 'rgba(254,243,199,0.35)', border: '1px solid #B45309', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#78350F', fontFamily: "'Inter', sans-serif", fontSize: 14, fontWeight: 600 }}>
                  <Icon name="clock" size={16} />
                  <span>Lưu ý xác nhận phiếu lương</span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: '#78350F' }}>
                  Vui lòng kiểm tra kỹ bảng kê và xác nhận trước 23:59 ngày {deadline || 'hạn quy định'}. Nếu không có phản hồi sau thời hạn này, hệ thống sẽ tự động ghi nhận đồng ý để chuyển chi trả.
                </p>
              </article>
            )}

            <article style={{ background: '#FFFFFF', border: '1px solid #BDC9C2', borderRadius: 12, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: 0, fontFamily: "'Inter', sans-serif", fontSize: 16, fontWeight: 600, color: '#181D1A' }}>Lịch sử phiếu lương</h2>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
                <li style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span style={{ color: '#005F49', marginTop: 2 }}><Icon name="checkCircle" size={16} /></span>
                  <div>
                    <div style={{ fontWeight: 600, color: '#181D1A' }}>Chốt công &amp; tính lương tháng {activeSlip.month}/{activeSlip.year}</div>
                    <div style={{ fontSize: 12, color: '#3E4944' }}>Hệ thống Chấm công &amp; C&amp;B</div>
                  </div>
                </li>
                <li style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span style={{ color: activeSlip.employee_confirm === 'confirmed' ? '#15803D' : activeSlip.employee_confirm === 'rejected' ? '#BA1A1A' : '#B45309', marginTop: 2 }}>
                    <Icon name={cs.icon} size={16} />
                  </span>
                  <div>
                    <div style={{ fontWeight: 600, color: '#181D1A' }}>{cs.label}</div>
                    <div style={{ fontSize: 12, color: '#3E4944' }}>
                      {activeSlip.employee_feedback ? `Phản hồi: ${activeSlip.employee_feedback}` : `${emp?.name} • Kỳ ${activeSlip.month}/${activeSlip.year}`}
                    </div>
                  </div>
                </li>
              </ul>
            </article>
          </aside>
        </section>
      </main>

      {showRejectForm && (
        <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(24,29,26,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: '#FFFFFF', border: '1px solid #BDC9C2', borderRadius: 12, width: '100%', maxWidth: 480, padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #BDC9C2', paddingBottom: 12 }}>
              <h3 style={{ margin: 0, fontFamily: "'Inter', sans-serif", fontSize: 16, fontWeight: 600, color: '#181D1A' }}>Gửi phản hồi phiếu lương</h3>
              <button type="button" onClick={() => setShowRejectForm(false)} aria-label="Đóng" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#3E4944' }}>
                <Icon name="x" size={18} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label htmlFor="fbCategory" style={{ fontSize: 12.5, fontWeight: 600, color: '#181D1A' }}>Khoản mục cần đối soát</label>
                <select id="fbCategory" value={fbCategory} onChange={(e) => setFbCategory(e.target.value)} style={{ height: 38, padding: '0 10px', borderRadius: 8, border: '1px solid #BDC9C2', background: '#F0F5F0', fontSize: 13.5, color: '#181D1A' }}>
                  {FEEDBACK_PRESETS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label htmlFor="fbText" style={{ fontSize: 12.5, fontWeight: 600, color: '#181D1A' }}>Nội dung cần Kế toán / HR kiểm tra lại</label>
                <textarea id="fbText" rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Nhập chi tiết chênh lệch cần kiểm tra..." style={{ padding: 10, borderRadius: 8, border: '1px solid #BDC9C2', background: '#F0F5F0', fontSize: 13.5, color: '#181D1A', resize: 'vertical' }} />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 12, borderTop: '1px solid #BDC9C2' }}>
              <button type="button" onClick={() => setShowRejectForm(false)} style={{ height: 36, padding: '0 14px', borderRadius: 8, border: '1px solid #BDC9C2', background: '#FFFFFF', color: '#181D1A', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Hủy</button>
              <button type="button" disabled={busy || !feedback.trim()} onClick={submitReject} style={{ height: 36, padding: '0 16px', borderRadius: 8, border: 'none', background: '#BA1A1A', color: '#FFFFFF', fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: (busy || !feedback.trim()) ? 0.5 : 1 }}>Gửi phản hồi</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
