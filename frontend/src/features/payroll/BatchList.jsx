import KpiQuote from './KpiQuote';
import { enrich, blockers, fmt, deadline, labels, stages, defaultCodes } from './period';
import './Period.css';
import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchEmployeePayroll, sendPayslipMail, markPayslipsSent, closeBatchByPeriod, computeAllPayslips, reviewPeriod, computePayslip, fetchEmailjsConfig, resetPayslipConfirm, bulkResetPayslipConfirm, fetchComputeStatus } from '../../api/payroll';
import emailjs from '@emailjs/browser';
import Icon from '../../components/Icon';
import Pager, { PAGE_SIZE } from '../../components/Pager';
import Modal from '../../components/Modal';
import BulkBonusPenaltyModal from './BulkBonusPenaltyModal';
import { LoadingState, ErrorState } from '../../components/states';
import { hbVND } from '../../utils/format';
import { currentMonth, currentYear, monthOptions, yearOptions } from './util';
import { uiAlert, uiConfirm, uiPrompt } from '../../utils/dialog';

/* ── localStorage v2 ── */
const LS_KEY = 'hb_payroll_col_v3';
const LS_WIDTHS = 'hb_payroll_widths';
const loadCfg = () => {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || null; } catch { return null; }
};
const saveCfg = (c) => localStorage.setItem(LS_KEY, JSON.stringify(c));
const loadWidths = () => {
  try { return JSON.parse(localStorage.getItem(LS_WIDTHS)) || {}; } catch { return {}; }
};
const saveWidths = (w) => localStorage.setItem(LS_WIDTHS, JSON.stringify(w));

/* 5 cot co ban */
const BASE = [
  { key: 'stt',        label: 'STT',        w: 60  },
  { key: 'code',       label: 'Mã NV',      w: 84  },
  { key: 'name',       label: 'Họ và tên',  w: 165 },
  { key: 'job_title',  label: 'Chức vụ',    w: 120 },
  { key: 'department', label: 'Phòng ban',  w: 125 },
];

/* ── Column-config Modal ── */
function CfgModal({ dataCols, cfg, onApply, onClose }) {
  const [frozen, setFrozen] = useState(() => {
    const s = cfg.frozen || {};
    return Object.fromEntries(BASE.map((b) => [b.key, s[b.key] !== false]));
  });
  const [vis, setVis] = useState(() => {
    const s = cfg.visible || {};
    return Object.fromEntries(dataCols.map((c) => [c.code, s[c.code] !== false]));
  });
  const [ord, setOrd] = useState(() => {
    const saved = cfg.order || [];
    const all = dataCols.map((c) => c.code);
    const merged = saved.filter((c) => all.includes(c));
    all.forEach((c) => { if (!merged.includes(c)) merged.push(c); });
    return merged;
  });

  const allOn = dataCols.length > 0 && dataCols.every((c) => vis[c.code]);
  const flipAll = () => {
    const on = !allOn;
    setVis(Object.fromEntries(dataCols.map((c) => [c.code, on])));
  };

  const [dragCode, setDragCode] = useState(null);
  const nameOf = {};
  dataCols.forEach((c) => { nameOf[c.code] = c.name; });

  /* Reorder LIVE theo mã cột (không theo index tĩnh → không lệch sau re-render).
     Chèn trước/sau hàng hover theo điểm giữa (midpoint) + bù dịch khi bỏ phần tử
     → mượt, không dao động. VD: cột #5 kéo lên #2 thì #2,3,4 → #3,4,5. */
  const reorderOver = (e, overCode) => {
    e.preventDefault();
    if (dragCode == null || dragCode === overCode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const after = (e.clientY - rect.top) > rect.height / 2;
    setOrd((prev) => {
      const from = prev.indexOf(dragCode);
      let to = prev.indexOf(overCode);
      if (from < 0 || to < 0) return prev;
      if (after) to += 1;
      if (from < to) to -= 1;
      if (to === from) return prev;
      const next = [...prev];
      next.splice(from, 1);
      next.splice(to, 0, dragCode);
      return next;
    });
  };

  return (
    <Modal onClose={onClose}>
      <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--border,#e5e7eb)' }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Tùy chỉnh cột hiển thị</h2>
        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted,#888)' }}>
          Chọn và kéo để sắp xếp các cột. Thực lĩnh và trạng thái luôn hiển thị.
        </p>
      </div>
      <div style={{ maxHeight: '58vh', overflowY: 'auto' }}>
        <label style={MS.allRow}>
          <input type="checkbox" checked={allOn} onChange={flipAll} style={MS.chk} />
          <span style={{ fontWeight: 600 }}>Tất cả cột dữ liệu</span>
          <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--muted)' }}>
            {dataCols.filter((c) => vis[c.code]).length}/{dataCols.length}
          </span>
        </label>
        <div style={MS.section}>Cố định bên trái</div>
        {BASE.map((b) => (
          <label key={b.key} style={MS.row}>
            <input type="checkbox" checked={frozen[b.key]} style={MS.chk}
              onChange={() => setFrozen((f) => ({ ...f, [b.key]: !f[b.key] }))} />
            <Icon name="lock" size={13} />
            <span>{b.label}</span>
          </label>
        ))}
        <div style={MS.section}>Cột dữ liệu</div>
        {ord.map((code) => (
          <div key={code}
            style={{
              ...MS.row, cursor: 'default',
              opacity: dragCode === code ? 0.45 : 1,
              background: dragCode === code ? 'var(--gray-50,#f9fafb)' : undefined,
              transition: 'background .12s',
            }}
            onDragOver={(e) => reorderOver(e, code)}
            onDrop={(e) => e.preventDefault()}>
            <input type="checkbox" checked={vis[code] !== false} style={MS.chk}
              onChange={() => setVis((v) => ({ ...v, [code]: !v[code] }))} />
            <span style={{ flex: 1, fontSize: 13 }}>{nameOf[code] || code}</span>
            <span
              draggable
              onDragStart={(e) => { setDragCode(code); e.dataTransfer.effectAllowed = 'move'; }}
              onDragEnd={() => setDragCode(null)}
              title="Kéo để đổi thứ tự"
              style={{ cursor: 'grab', color: '#9ca3af', fontSize: 16, userSelect: 'none', width: 18, textAlign: 'center', touchAction: 'none' }}>&#9776;</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 24px', borderTop: '1px solid var(--border,#e5e7eb)' }}>
        <button className="btn btn-ghost" onClick={onClose}>Hủy</button>
        <button className="btn btn-primary" onClick={() => { onApply({ frozen, visible: vis, order: ord }); onClose(); }}>
          Áp dụng
        </button>
      </div>
    </Modal>
  );
}
const MS = {
  chk: { width: 15, height: 15, accentColor: '#2563eb', cursor: 'pointer', flexShrink: 0 },
  allRow: {
    display: 'flex', alignItems: 'center', gap: 10, padding: '10px 24px',
    borderBottom: '1px solid var(--border,#e5e7eb)', cursor: 'pointer',
    background: 'var(--gray-50,#f9fafb)', fontSize: 13.5,
  },
  row: {
    display: 'flex', alignItems: 'center', gap: 10, padding: '7px 24px',
    borderBottom: '1px solid #f3f4f6', fontSize: 13, cursor: 'pointer',
  },
  section: {
    padding: '10px 24px 4px', fontSize: 11, fontWeight: 700,
    color: '#9ca3af', textTransform: 'uppercase', letterSpacing: .6,
  },
};

/* ── Full-Page Salary Detail (Stitch design) ── */
function SalaryDetailPage({ emp, allRows, columns, period, standardDays, locked, onSelectEmp, onClose, onChanged, onOpenAttendance, onSendSingle }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const localStatus = emp.employee_confirm || 'pending';

  const statusKey = localStatus === 'confirmed' ? (emp.auto_confirm ? 'auto_confirmed' : 'confirmed')
    : localStatus === 'rejected' ? 'rejected'
    : emp.email_sent ? 'pending_sent' : 'pending_unsent';
  const cs = CONFIRM_MAP[statusKey] || CONFIRM_MAP.pending_unsent;
  const canReset = emp.editable && emp.payslip_id && emp.email_sent;

  const grossVal = emp.amounts?.tong_thu_nhap ?? null;
  const netVal = emp.amounts?.thuc_lanh ?? emp.net ?? null;
  const dedVal = emp.amounts?.deductions ?? (grossVal != null && netVal != null ? Math.max(0, grossVal - netVal) : 0);
  const workDays = emp.amounts?.cong_tinh_luong ?? emp.amounts?.cong_thuc_te ?? '—';

  const DED_CODES = new Set(['bhxh', 'bhyt', 'bhtn', 'thue_tncn', 'khau_tru', 'phat', 'tam_ung', 'deductions', 'tru_di_muon', 'tru_ve_som']);
  const SKIP_CODES = new Set(['thuc_lanh', 'tong_thu_nhap', 'deductions', 'cong_tinh_luong', 'cong_thuc_te']);

  const incomeRows = [];
  const deductionRows = [];
  columns.forEach((col) => {
    if (SKIP_CODES.has(col.code)) return;
    const val = emp.amounts?.[col.code];
    if (val == null || val === 0) return;
    const isDed = val < 0 || DED_CODES.has(col.code) || /bảo hiểm|thuế|khấu trừ|phạt|tạm ứng|trừ/i.test(col.name || '');
    if (isDed) deductionRows.push({ ...col, val: -Math.abs(val) });
    else incomeRows.push({ ...col, val });
  });

  const initials = (emp.name || 'NV').split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase();

  const handleReset = async () => {
    const reason = (await uiPrompt('Lý do yêu cầu xác nhận lại (giữ nguyên số tiền)'))?.trim();
    if (!reason) return;
    setBusy(true); setErr(null);
    try {
      await resetPayslipConfirm(emp.payslip_id, reason);
      if (onChanged) onChanged();
    } catch (e) {
      setErr(e.message || 'Yêu cầu xác nhận lại thất bại');
    } finally { setBusy(false); }
  };

  const handleRecompute = async () => {
    if (!await uiConfirm('Tính lại phiếu của ' + emp.name + '? Phiếu đã gửi sẽ cần gửi lại.')) return;
    setBusy(true); setErr(null);
    try {
      await computePayslip(emp.payslip_id);
      if (onChanged) onChanged();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <section className="pp-detail">
      <button type="button" className="pp-back-link" onClick={onClose}>
        ← Quay lại Kỳ tính lương Tháng {period}
      </button>

      {/* Header */}
      <div className="pp-detail-head">
        <div className="pp-detail-person">
          <div className="pp-avatar">{initials}</div>
          <div>
            <div className="pp-detail-title-row">
              <h2>Phiếu lương: {emp.name}</h2>
              <span className="pp-st-badge" style={{ background: cs.bg || '#F1F5F9', color: cs.color || '#475569' }}>
                {cs.label}
              </span>
            </div>
            <div className="pp-detail-sub">
              {[emp.code, emp.salary_mode || emp.pay_type, emp.department, emp.job_title].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>

        <div className="pp-detail-actions">
          <select
            className="pp-emp-switch"
            aria-label="Chuyển nhân sự"
            value={emp.id}
            onChange={(ev) => {
              const target = allRows.find(r => String(r.id) === ev.target.value);
              if (target) onSelectEmp({ ...target, editable: emp.editable });
            }}
          >
            {allRows.map(r => (
              <option key={r.id} value={r.id}>{r.name} ({r.code || '—'})</option>
            ))}
          </select>

          {emp.editable && emp.payslip_id && (
            <button type="button" className="pp-outline-btn" disabled={busy} onClick={handleRecompute}>
              Tính lại phiếu
            </button>
          )}
          {canReset && (
            <button type="button" className="pp-outline-btn" disabled={busy} onClick={handleReset}>
              Yêu cầu xác nhận lại
            </button>
          )}
          {emp.editable && emp.payslip_id && !emp.email_sent && onSendSingle && (
            <button type="button" className="pp-main" disabled={busy} onClick={() => onSendSingle(emp)}>
              Gửi Email phiếu lương
            </button>
          )}
        </div>
      </div>

      {err && <div className="pp-alert-red">{err}</div>}

      {/* 4 KPI Cards */}
      <div className="pp-dkpi-grid">
        <div className="pp-dkpi">
          <div className="pp-dkpi-top"><span>Tổng thu nhập (Gross)</span><Icon name="trend" size={15} /></div>
          <strong>{fmt(grossVal)} đ</strong>
        </div>
        <div className="pp-dkpi">
          <div className="pp-dkpi-top"><span>Tổng khấu trừ</span><Icon name="alertCircle" size={15} /></div>
          <strong className="is-red">{dedVal ? `-${fmt(Math.abs(dedVal))}` : '0'} đ</strong>
        </div>
        <div className="pp-dkpi is-net">
          <div className="pp-dkpi-top"><span>Thực lĩnh (Net)</span><Icon name="wallet" size={15} /></div>
          <strong>{fmt(netVal)} đ</strong>
        </div>
        <div className="pp-dkpi">
          <div className="pp-dkpi-top"><span>Công hưởng lương</span><Icon name="calendar" size={15} /></div>
          <div className="pp-dkpi-val-flex">
            <strong>{workDays} / {standardDays ?? '—'}</strong>
            <span className="pp-kpi-chip is-emerald">{locked ? 'Đã khóa công' : 'Tạm tính'}</span>
          </div>
        </div>
      </div>

      {/* 2-Column Body */}
      <div className="pp-detail-grid">
        <div className="pp-detail-left">
          {/* 1. Các khoản thu nhập */}
          <div className="pp-card">
            <div className="pp-card-head">
              <h3>1. Các khoản thu nhập</h3>
              <span>Đơn vị: VNĐ</span>
            </div>
            <table className="pp-dtable">
              <thead>
                <tr><th>Khoản mục</th><th>Diễn giải / Công thức</th><th className="r">Thành tiền</th></tr>
              </thead>
              <tbody>
                {incomeRows.length ? incomeRows.map(r => (
                  <tr key={r.code}>
                    <td className="b">{r.name}</td>
                    <td className="m">Theo cấu hình bảng lương tháng {period}</td>
                    <td className="r b">{hbVND(r.val)}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={3} className="m">Chưa có khoản thu nhập chi tiết.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>Tổng thu nhập (Gross)</td>
                  <td className="r">{fmt(grossVal)} đ</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* 2. Các khoản khấu trừ */}
          <div className="pp-card">
            <div className="pp-card-head">
              <h3>2. Các khoản khấu trừ</h3>
              <span>Theo quy định hiện hành</span>
            </div>
            <table className="pp-dtable">
              <thead>
                <tr><th>Khoản mục</th><th>Mức trích / Diễn giải</th><th className="r">Số tiền</th></tr>
              </thead>
              <tbody>
                {deductionRows.length ? deductionRows.map(r => (
                  <tr key={r.code}>
                    <td className="b">{r.name}</td>
                    <td className="m">Khấu trừ kỳ lương {period}</td>
                    <td className="r is-red">{hbVND(r.val)}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={3} className="m">Không có khoản khấu trừ trong kỳ này.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>Tổng khấu trừ</td>
                  <td className="r is-red">{dedVal ? `-${fmt(Math.abs(dedVal))}` : '0'} đ</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {emp.editable && emp.can_quote && emp.payslip_id && !emp.email_sent && (
            <div className="pp-card" style={{ padding: 16 }}>
              <KpiQuote emp={emp} onDone={() => { onChanged(); }} />
            </div>
          )}
        </div>

        <div className="pp-detail-right">
          {/* Thông tin chi trả */}
          <div className="pp-card pp-pay-card">
            <h3>Thông tin chi trả</h3>
            <div className="pp-net-box">
              <span>Số tiền thực lĩnh chuyển khoản</span>
              <strong>{fmt(netVal)} đ</strong>
            </div>
            <div className="pp-kv-list">
              <div><span>Email nhận phiếu</span><b>{emp.work_email || 'Chưa cập nhật'}</b></div>
              <div><span>Trạng thái xác nhận</span><b>{cs.label}</b></div>
              {emp.confirm_deadline && (
                <div><span>Hạn xác nhận</span><b>{deadline(emp.confirm_deadline)}</b></div>
              )}
              <div>
                <span>Kỳ công đối chiếu</span>
                {onOpenAttendance
                  ? <button type="button" className="pp-text-link" style={{ padding: 0 }} onClick={onOpenAttendance}>Xem bảng công {period}</button>
                  : <b>Tháng {period}</b>}
              </div>
            </div>
          </div>

          {/* Lịch sử đối soát */}
          <div className="pp-card pp-pay-card">
            <h3>Lịch sử đối soát</h3>
            <div className="pp-timeline">
              <div className="pp-tl-item">
                <span className={'pp-tl-dot ' + (locked ? 'ok' : 'warn')} />
                <div>
                  <b>{locked ? `Đã khóa dữ liệu công tháng ${period}` : `Chưa khóa bảng công tháng ${period}`}</b>
                  <small>{locked ? 'Dữ liệu công đã đồng bộ vào kỳ lương' : 'Cần khóa công trước khi chốt bảng lương'}</small>
                </div>
              </div>
              <div className="pp-tl-item">
                <span className={'pp-tl-dot ' + (emp.email_sent ? 'ok' : 'muted')} />
                <div>
                  <b>{emp.email_sent ? 'Đã gửi Email phiếu lương' : 'Chưa phát hành Email phiếu lương'}</b>
                  <small>{emp.email_sent ? 'Nhân sự có thể xem và xác nhận trên hệ thống' : 'Bấm “Gửi Email phiếu lương” khi hoàn tất kiểm tra'}</small>
                </div>
              </div>
              {localStatus === 'confirmed' && (
                <div className="pp-tl-item">
                  <span className="pp-tl-dot ok" />
                  <div>
                    <b>{emp.auto_confirm ? 'Hệ thống tự xác nhận khi hết hạn' : 'Nhân sự đã xác nhận phiếu lương'}</b>
                    <small>Sẵn sàng trình duyệt chi trả</small>
                  </div>
                </div>
              )}
              {localStatus === 'rejected' && (
                <div className="pp-tl-item">
                  <span className="pp-tl-dot err" />
                  <div>
                    <b>Nhân sự khiếu nại phiếu lương</b>
                    <small>{emp.employee_feedback || 'Không có ghi chú chi tiết'}</small>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* checkbox col width */
const CHK_W = 40;

/* NV xac nhan badge styles */
const CONFIRM_MAP = {
  missing: { label: 'Chưa có phiếu', color: '#974119' },
  incomplete: { label: 'Chưa tính xong', color: '#974119' },
  pending_sent:   { label: 'Chờ phản hồi', bg: '#fef3c7', color: '#92400e', icon: 'mail' },
  pending_unsent: { label: 'Chưa gửi mail',   bg: '#f3f4f6', color: '#4b5563', icon: 'clock' },
  confirmed:      { label: 'Đã xác nhận', bg: '#dcfce7', color: '#15803d', icon: 'checkCircle' },
  auto_confirmed: { label: 'Tự xác nhận', bg: '#e0f2fe', color: '#0369a1', icon: 'checkCircle' },
  rejected:       { label: 'Khiếu nại', bg: '#fee2e2', color: '#991b1b', icon: 'alertCircle' },
};

/* ── Main ── */
export default function BatchList({ mode:payrollMode, search, workMonth, setWorkMonth, reviewOnly, onBank, onOpenAttendance }) {
  const [year, rawMonth] = workMonth.split('-');
  const month = String(Number(rawMonth));
  const setMonth = value => setWorkMonth(year + '-' + String(value).padStart(2,'0'));
  const setYear = value => {
    const last = +value === new Date().getFullYear() ? new Date().getMonth()+1 : 12;
    setWorkMonth(value + '-' + String(Math.min(+month,last)).padStart(2,'0'));
  };
  const [data, setData]   = useState(null);
  const [err, setErr]     = useState(null);
  const [detailEmp, setDetailEmp] = useState(null);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfg, setCfg] = useState(() => loadCfg() || {});
  const [colWidths, setColWidths] = useState(() => loadWidths());
  const [checked, setChecked] = useState({});
  const [computing, setComputing] = useState(false);
  const [computeProgress, setComputeProgress] = useState(null);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [confirmFilter, setConfirmFilter] = useState('');
  const [dept, setDept] = useState('');
  const [kind, setKind] = useState('');
  const [mode, setMode] = useState('');
  const [issuesOnly, setIssuesOnly] = useState(false);
  const timer = useRef(null);
  const revision = useRef(0);
  const startPolling = useCallback((m, y) => {
    setComputing(true);
    // Backend trả 'idle' khi batch của kỳ không ở trạng thái tính toán nào.
    // Trước đây nhánh này không được xử lý → gặp 'idle' là poll vô hạn, thanh
    // tiến độ đứng 0% và nút "Tính lương" kẹt mãi. Chờ tối đa 5 nhịp (~6s) rồi
    // dừng và tải lại bảng — batch đã tính xong hoặc chưa từng chạy.
    clearInterval(timer.current);
    let idleTicks = 0;
    const pollTimer = setInterval(async () => {
      try {
        const st = await fetchComputeStatus(Number(m), Number(y));
        if (timer.current !== pollTimer) return;
        if (st.status === 'idle') {
          idleTicks += 1;
          if (idleTicks >= 5) {
            clearInterval(pollTimer);
            setComputeProgress(null);
            setComputing(false);
            load();
          }
          return;
        }
        idleTicks = 0;
        if (st.status === 'processing') {
          const pct = st.total > 0 ? Math.round((st.computed / st.total) * 100) : 0;
          setComputeProgress({ computed: st.computed, total: st.total, percent: pct });
        } else if (st.status === 'completed') {
          clearInterval(pollTimer);
          setComputeProgress(null);
          setComputing(false);
          uiAlert(`🎉 Đã tính toán lương hoàn tất cho ${st.computed || 0} nhân viên!`);
          load();
        } else if (st.status === 'failed') {
          clearInterval(pollTimer);
          setComputeProgress(null);
          setComputing(false);
          uiAlert('Lỗi tính lương: ' + (st.error || 'Lỗi không xác định'));
          load();
        }
      } catch {
        if (timer.current === pollTimer && ++idleTicks >= 5) {
          clearInterval(pollTimer);
          setComputing(false);
          setErr('Không đọc được tiến độ. Hãy tải lại trước khi tính tiếp.');
        }
      }
    }, 1200);
    timer.current = pollTimer;
  }, [month, year]);

  const load = () => {
    const id = ++revision.current;
    setErr(null); setData(null); setChecked({});
    fetchEmployeePayroll({ month, year }).then(async (d) => {
      if (id !== revision.current) return;
      if (!d.stage) {
        d.stage = 'legacy';
        d.employees.forEach(e => { e.computed = Number.isFinite(e.amounts?.thuc_lanh); });
      }
      d.employees = d.employees.map(enrich);
      setData(d);

      // Check if background calculation is currently running
      try {
        const st = await fetchComputeStatus(Number(month), Number(year));
        if (id === revision.current && st.status === 'processing') {
          startPolling(month, year);
        }
      } catch { /* ignore status check failure */ }
    }).catch((e) => { if (id === revision.current) setErr(e.message); });
  };
  useEffect(() => {
    setDept(''); setKind(''); setMode(''); setIssuesOnly(false); setConfirmFilter('');
    load();
    return () => { revision.current++; clearInterval(timer.current); timer.current = null; };
  }, [month, year]);
  useEffect(() => { setChecked({}); }, [search]);
  const applyCfg = useCallback((c) => { setCfg(c); saveCfg(c); }, []);

  /* ── column resize (mượt) ──
     Trong lúc kéo CHỈ ghi thẳng width vào <th> qua DOM (rAF-throttle) → không
     setState → KHÔNG re-render cả bảng → không giật. table-layout:fixed nên chỉ
     cần set <th> là cả cột giãn theo. Commit vào React state 1 LẦN khi thả. */
  const startResize = useCallback((colKey, initW, e) => {
    e.preventDefault();
    const handle = e.currentTarget;
    const th = handle.closest('th');
    handle.classList.add('rh-active');
    const startX = e.clientX;
    let latestW = initW;
    let rafId = 0;
    const apply = () => {
      rafId = 0;
      if (th) { const w = latestW + 'px'; th.style.width = w; th.style.minWidth = w; th.style.maxWidth = w; }
    };
    const onMove = (ev) => {
      latestW = Math.max(40, initW + (ev.clientX - startX));
      if (!rafId) rafId = requestAnimationFrame(apply);
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      if (rafId) cancelAnimationFrame(rafId);
      handle.classList.remove('rh-active');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setColWidths((prev) => { const next = { ...prev, [colKey]: latestW }; saveWidths(next); return next; });
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, []);

  const getW = useCallback((key, def) => colWidths[key] || def, [colWidths]);

  /* ── checkbox helpers (uses filtered emps list via ref) ── */
  const checkedIds = (data?.employees || []).filter(e => e.payslip_id && checked[e.payslip_id]).map(e=>e.payslip_id);
  const checkedCount = checkedIds.length;
  const toggleOne = (pid) => setChecked((p) => ({ ...p, [pid]: !p[pid] }));

  /* ── compute all with async background polling ── */
  const handleComputeAll = async () => {
    if (computing || !await uiConfirm('Tính lại toàn kỳ ' + month + '/' + year + '? Các phiếu đã gửi sẽ cần gửi lại.')) return;
    setComputing(true);
    setComputeProgress({ computed: 0, total: 0, percent: 0 });

    try {
      const res = await computeAllPayslips(Number(month), Number(year));
      
      if (res.status === 'processing') {
        const initialTotal = res.total || 0;
        const initialComputed = res.computed || 0;
        const initialPct = initialTotal > 0 ? Math.round((initialComputed / initialTotal) * 100) : 0;
        setComputeProgress({ computed: initialComputed, total: initialTotal, percent: initialPct });
        startPolling(month, year);
      } else {
        setComputeProgress(null);
        setComputing(false);
        const msg = `Đã tính lương cho ${res.computed || 0} nhân viên`
          + (res.created ? `, tạo mới ${res.created} phiếu` : '');
        uiAlert(msg);
        load();
      }
    } catch (e) {
      setComputeProgress(null);
      setComputing(false);
      uiAlert('Lỗi tính lương: ' + e.message);
    }
  };

  /* ── send mail via EmailJS / Backend ── */
  const handleSendMail = async () => {
    if (checkedCount === 0 || sending) return;

    const allEmps = data ? data.employees : [];
    const checkedSet = new Set(checkedIds);
    const targets = allEmps.filter((e) => e.payslip_id && checkedSet.has(e.payslip_id));
    const noEmailEmps = targets.filter((e) => !e.work_email);
    const validEmps = targets.filter((e) => !!e.work_email);

    if (noEmailEmps.length > 0) {
      const sampleNames = noEmailEmps.slice(0, 10).map((e) => `• ${e.name}`).join('\n');
      const moreCount = noEmailEmps.length > 10 ? `\n... và ${noEmailEmps.length - 10} nhân viên khác.` : '';
      const confirmMsg = `Phát hiện ${noEmailEmps.length} nhân viên CHƯA CÓ EMAIL:\n${sampleNames}${moreCount}\n\nBạn có XÁC NHẬN GỬI MAIL cho ${validEmps.length} nhân viên CÓ EMAIL không?\n(Những nhân viên chưa có email sẽ tự động được bỏ qua).`;
      if (!await uiConfirm(confirmMsg)) {
        return;
      }
    }

    if (validEmps.length === 0) {
      uiAlert('Không có nhân viên nào trong danh sách được chọn có địa chỉ email!');
      return;
    }

    if (!await uiConfirm('Gửi phiếu tháng ' + month + '/' + year + ' cho ' + validEmps.length + ' người đã chọn?')) return;
    const validPayslipIds = validEmps.map((e) => e.payslip_id);

    setSending(true);
    try {
      let cfg = null;
      try {
        cfg = await fetchEmailjsConfig();
      } catch { /* ignore fetch error */ }

      // 1. Try EmailJS if configured
      if (cfg && cfg.service_id && cfg.template_id && cfg.public_key && validEmps.every(e=>e.access_token)) {
        const baseUrl = window.location.origin;
        const sentIds = [];
        const errors = [];

        for (const emp of validEmps) {
          const gross = emp.gross_amount ? emp.gross_amount.toLocaleString('vi-VN') : '0';
          const net = emp.net_amount ? emp.net_amount.toLocaleString('vi-VN') : '0';
          const viewUrl = emp.access_token
            ? `${baseUrl}/payslip/view/${emp.access_token}`
            : baseUrl;
          try {
            await emailjs.send(
              cfg.service_id,
              cfg.template_id,
              {
                to_email: emp.work_email,
                employee_name: emp.name,
                month: String(month).padStart(2, '0'),
                year: String(year),
                gross,
                net,
                view_url: viewUrl,
              },
              { publicKey: cfg.public_key },
            );
            sentIds.push(emp.payslip_id);
          } catch (e) {
            errors.push(`${emp.name}: ${e?.text || e?.message || JSON.stringify(e)}`);
          }
        }

        if (sentIds.length > 0) {
          await markPayslipsSent(sentIds);
        }

        if (errors.length === 0 && sentIds.length > 0) {
          uiAlert(`🎉 Đã gửi thành công ${sentIds.length} email phiếu lương!`);
          setChecked({});
          load();
          return;
        }

        uiAlert('Đã gửi ' + sentIds.length + ' phiếu. Chưa gửi được: ' + errors.join(', '));
        load();
      } else {
        // Direct backend send if EmailJS is not configured
        const res = await sendPayslipMail(validPayslipIds);
        uiAlert(res?.message || `Đã phát hành email phiếu lương thành công cho ${validPayslipIds.length} nhân viên!`);
        setChecked({});
        load();
      }
    } catch (e) {
      uiAlert(e.message || 'Lỗi gửi mail');
    } finally {
      setSending(false);
    }
  };

  const [gridPage, setGridPage] = useState(1);
  const gridKey = JSON.stringify([issuesOnly, mode, dept, kind, confirmFilter, localSearch, search, workMonth]);
  useEffect(() => { setGridPage(1); }, [gridKey]);

  if (err) return <ErrorState message={err} onRetry={load} />;


  if (!data) return <LoadingState />;
  const { employees: rows, stage, locked } = data;
  const draft = stage === 'draft';
  const busy = saving || sending || computing || resetting;
  const editable = payrollMode==='prepare' && draft && locked && !busy && !data.duplicate;
  const period = month + '/' + year;
  const stop = blockers(rows, data);
  const issues = rows.filter(e => e.issues.length);
  const q = (localSearch || search || '').trim().toLowerCase();
  const visible = rows.filter(e => (!issuesOnly || e.issues.length)
    && (!mode || e.salary_mode === mode) && (!dept || e.department === dept) && (!kind || e.pay_type === kind)
    && (!confirmFilter || e.status === confirmFilter)
    && [e.name,e.code,e.department,e.job_title].some(v => v?.toLowerCase().includes(q)));
  const selected = rows.filter(e => e.payslip_id && checked[e.payslip_id]);
  const selectable = visible.filter(e => e.payslip_id);
  const gridTotalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const gridSafePage = Math.min(gridPage, gridTotalPages);
  const pg = { page: gridSafePage, setPage: setGridPage, totalPages: gridTotalPages, total: visible.length, size: PAGE_SIZE,
    offset: (gridSafePage - 1) * PAGE_SIZE, pageItems: visible.slice((gridSafePage - 1) * PAGE_SIZE, gridSafePage * PAGE_SIZE) };
  const pageSelectable = pg.pageItems.filter(e => e.payslip_id);
  const all = pageSelectable.length > 0 && pageSelectable.every(e => checked[e.payslip_id]);
  const today = Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',day:'numeric'}).format(new Date()));
  const outside = today < data.mail_start || today > data.mail_end;
  const sendReason = !editable ? 'Cần kỳ nháp, công đã khóa và không trùng phiếu.'
    : data.compute_error ? 'Tính lại các phiếu lỗi trước khi gửi.'
    : outside ? 'Gửi phiếu từ ngày ' + data.mail_start + ' đến ' + data.mail_end + ' hằng tháng.'
    : !checkedCount ? 'Chọn phiếu để gửi hoặc yêu cầu xác nhận lại.'
    : selected.some(e => !e.ready || e.net < 0 || e.status !== 'pending_unsent' || !e.work_email)
      ? 'Chỉ gửi phiếu chưa gửi, có email, đã tính đủ và thực lĩnh không âm.' : '';
  const review = async step => {
    const question = { submit:'Trình duyệt', approve:'Phê duyệt', return:'Trả về nháp', close:'Khóa và lưu lịch sử' };
    if (!await uiConfirm(question[step] + ' cho toàn kỳ ' + period + ' (' + rows.length + ' người)?')) return;
    setSaving(true);
    try {
      if (step === 'close') await closeBatchByPeriod(+month,+year);
      else await reviewPeriod(+month,+year,step);
      load();
    } catch (e) { uiAlert(e.message); } finally { setSaving(false); }
  };
  const reset = async () => {
    const reason = (await uiPrompt('Lý do yêu cầu ' + checkedCount + ' người xác nhận lại. Số tiền được giữ nguyên.'))?.trim();
    if (!reason) return;
    setResetting(true);
    try { await bulkResetPayslipConfirm({ payslip_ids: checkedIds, reason }); load(); }
    catch (e) { uiAlert(e.message); } finally { setResetting(false); }
  };
  const sum = (list, code) => {
    const values = list.map(e => e.amounts[code]).filter(Number.isFinite);
    return values.length ? values.reduce((a,v) => a+v,0) : null;
  };
  const net = sum(rows,'thuc_lanh');
  const cols = data.columns.map(c => ({...c, name: labels[c.code] || c.name}));
  const options = [...cols.filter(c => !['thuc_lanh','deductions'].includes(c.code)),
    {code:'deductions', name:'Khấu trừ (thu nhập trừ thực lĩnh)'}];
  const settings = { ...cfg, visible: cfg.visible || Object.fromEntries(options.map(c => [c.code,defaultCodes.includes(c.code)])),
    frozen: cfg.frozen || Object.fromEntries(BASE.map(c => [c.key,c.key === 'name'])) };
  const order = cfg.order || defaultCodes;
  const rank = c => order.includes(c.code) ? order.indexOf(c.code) : 999;
  const shown = reviewOnly ? [
    {code:'delivery',name:'Gửi phiếu'}, {code:'response',name:'Phản hồi của nhân viên'},
  ] : options.filter(c => settings.visible[c.code]).sort((a,b) => rank(a)-rank(b));
  const frozen = BASE.filter(c => settings.frozen[c.key]);
  const base = [...frozen,...BASE.filter(c => !settings.frozen[c.key])];
  const width = c => Math.max(c.w || 142,getW(c.key || c.code,c.w || 142));
  const style = c => {
    const index = frozen.indexOf(c);
    const w = width(c);
    return {width:w,minWidth:w,maxWidth:w,...(index < 0 ? {} : {position:'sticky',left:CHK_W+frozen.slice(0,index).reduce((a,v)=>a+width(v),0),zIndex:2})};
  };
  const filter = setter => ev => { setChecked({}); setter(ev.target.value); };
  const groups = (key, label, val, setter) => <select value={val} aria-label={label} onChange={filter(setter)}>
    <option value="">{label}</option>{[...new Set(rows.map(e => e[key]).filter(Boolean))].sort().map(v => <option key={v}>{v}</option>)}
  </select>;
  const displayValue = (e,c) => c.code === 'delivery' ? (e.email_sent ? 'Đã gửi' : 'Chưa gửi')
    : c.code === 'response' ? (e.employee_feedback || '—') : e.amounts[c.code];
  const download = async () => {
    const XLSX = await import('xlsx');
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([['Mã NV','Họ tên','Nhóm','Phòng ban',...shown.map(c=>c.name),'Thực lĩnh','Phản hồi','Hạn xác nhận','Cần kiểm tra'],
      ...visible.map(e=>[e.code,e.name,e.pay_type,e.department,...shown.map(c=>displayValue(e,c)),e.net,CONFIRM_MAP[e.status].label,deadline(e.confirm_deadline),e.issues.join(', ')])]);
    XLSX.utils.book_append_sheet(book,sheet,'Lương');
    XLSX.writeFile(book,'Luong-'+month+'-'+year+'.xlsx');
  };
  const header = c => <th key={c.code || c.key} style={style(c)}>{c.name || c.label}
    <span className="pp-resize" onMouseDown={ev=>startResize(c.code || c.key,width(c),ev)}/></th>;
  const steps = ['draft', 'reconcile', 'verify', 'approved', 'close', 'paid'];
  const phase = draft && rows.some(e => e.email_sent) ? 'reconcile' : stage;
  const currentStep = steps.indexOf(phase);
  const hint = stage === 'legacy' ? 'Chỉ xem. Hệ thống chưa cung cấp trạng thái duyệt của kỳ này.'
    : stage === 'close' || stage === 'paid' ? 'Đã lưu lịch sử. Không thể sửa trực tiếp.'
    : stage === 'mixed' ? 'Cần đối chiếu các kỳ trùng tháng.'
    : stop || (stage === 'verify' && !data.can_approve ? 'Đang chờ người được chỉ định duyệt. Người trình không thể tự duyệt.' : '');
  const totalGross = sum(rows, 'tong_thu_nhap');
  const totalDed = sum(rows, 'deductions');
  const readyCount = rows.filter(e => e.ready).length;
  const confirmedCount = rows.filter(e => e.employee_confirm === 'confirmed').length;
  const pendingSentCount = rows.filter(e => e.status === 'pending_sent').length;
  const unsentCount = rows.filter(e => e.payslip_id && !e.email_sent).length;
  const rejectedCount = rows.filter(e => e.status === 'rejected').length;

  if (detailEmp) {
    const freshEmp = rows.find(r => r.id === detailEmp.id) || detailEmp;
    return (
      <SalaryDetailPage
        emp={{ ...freshEmp, editable }}
        allRows={rows}
        columns={cols}
        period={period}
        standardDays={data.standard_days}
        locked={locked}
        onSelectEmp={setDetailEmp}
        onClose={() => setDetailEmp(null)}
        onChanged={load}
        onOpenAttendance={onOpenAttendance}
        onSendSingle={async (target) => {
          if (!await uiConfirm(`Gửi phiếu lương cho ${target.name} để xác nhận?`)) return;
          setChecked({ [target.payslip_id]: true });
          await sendPayslipMail([target.payslip_id]);
          uiAlert(`Đã gửi phiếu lương cho ${target.name}.`);
          load();
        }}
      />
    );
  }

  return <section className="pp">
    {/* ── 1. Top Reconciliation / Action Banner (Stitch style) ── */}
    <div className="pp-banner">
      <div className="pp-banner-left">
        <div className={'pp-banner-icon ' + (locked ? 'is-ok' : 'is-warn')}>
          <Icon name={locked ? 'checkCircle' : 'clock'} size={18} />
        </div>
        <div>
          <div className="pp-banner-title">
            {reviewOnly ? 'Theo dõi xác nhận phiếu lương: ' : 'Xác nhận công trước khi chốt lương: '}
            <span className={locked ? 'pp-em' : 'pp-warn-txt'}>
              {locked ? `Đã khóa công tháng ${period}` : `Chưa khóa công tháng ${period}`}
            </span>
            <span className="pp-banner-meta">
              {' '}· {confirmedCount}/{rows.length} đã xác nhận · Công chuẩn {data.standard_days ?? '—'}
            </span>
          </div>
          <div className="pp-banner-sub">
            {hint || (locked
              ? `Kỳ lương tháng ${period} đã sẵn sàng. Thực hiện tính lương, gửi phiếu đối soát và trình duyệt.`
              : `Cần khóa bảng công tháng ${period} trước khi tính lương và trình duyệt.`)}
          </div>
        </div>
      </div>
      <div className="pp-banner-actions">
        <select disabled={busy} aria-label="Tháng" value={month} onChange={filter(setMonth)}>{monthOptions(year).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <select disabled={busy} aria-label="Năm" value={year} onChange={filter(setYear)}>{yearOptions().map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>
        {payrollMode==='prepare' && draft && !reviewOnly && (
          <button className="pp-main" disabled={!editable || !rows.length} onClick={handleComputeAll}>
            {computing ? 'Đang tính ' + (computeProgress?.percent || 0) + '%' : 'Tính lương'}
          </button>
        )}
        {payrollMode==='prepare' && draft && !reviewOnly && (
          <button className="pp-outline-btn" disabled={!editable || !rows.some(e=>e.ready)} onClick={()=>setShowBulkModal(true)}>Thưởng & phạt</button>
        )}
        {payrollMode==='prepare' && draft && (
          <button className="pp-outline-btn" disabled={busy || !!stop} onClick={()=>review('submit')}>Trình duyệt</button>
        )}
        {payrollMode==='approve' && stage==='verify' && (
          <button className="pp-main" disabled={busy || !!stop || !data.can_approve} onClick={()=>review('approve')}>Phê duyệt</button>
        )}
        {['verify','approved'].includes(stage) && (
          <button className="pp-outline-btn" disabled={busy} onClick={()=>review('return')}>Trả về nháp</button>
        )}
        {payrollMode==='prepare' && stage==='approved' && (
          <button className="pp-main" disabled={busy || !!stop} onClick={()=>review('close')}>Khóa kỳ lương</button>
        )}
        {payrollMode==='approve' && stage==='close' && (
          <button className="pp-outline-btn" onClick={onBank}>Đối chiếu chi trả →</button>
        )}
        {onOpenAttendance && (
          <button type="button" className="pp-text-link" onClick={onOpenAttendance}>Mở bảng công →</button>
        )}
      </div>
    </div>

    {/* ── 2. 4 KPI Cards with 3px Top Accent Bar (Stitch style) ── */}
    <div className="pp-kpi-grid">
      <div className={'pp-kpi-card pp-kpi-top-emerald' + (net < 0 ? ' is-red' : '')}>
        <div className="pp-kpi-row">
          <span className="pp-kpi-label">Tổng quỹ lương thực chi</span>
          <span className="pp-kpi-ic is-emerald"><Icon name="wallet" size={15} /></span>
        </div>
        <div className="pp-kpi-val-row">
          <strong>{fmt(net)} đ</strong>
          <span className="pp-kpi-chip is-emerald">{rows.some(e=>!e.ready) ? 'Chưa đủ phiếu' : 'Tổng cả kỳ'}</span>
        </div>
      </div>

      <div className="pp-kpi-card pp-kpi-top-teal">
        <div className="pp-kpi-row">
          <span className="pp-kpi-label">Tổng thu nhập (trước khấu trừ)</span>
          <span className="pp-kpi-ic is-teal"><Icon name="file" size={15} /></span>
        </div>
        <div className="pp-kpi-val-row">
          <strong>{fmt(totalGross)} đ</strong>
          <span className="pp-kpi-chip is-teal">{rows.length} hồ sơ</span>
        </div>
      </div>

      <div className="pp-kpi-card pp-kpi-top-amber">
        <div className="pp-kpi-row">
          <span className="pp-kpi-label">Tổng khấu trừ</span>
          <span className="pp-kpi-ic is-amber"><Icon name="trend" size={15} /></span>
        </div>
        <div className="pp-kpi-val-row">
          <strong>{fmt(totalDed)} đ</strong>
          <span className="pp-kpi-chip is-amber">Thu nhập − Thực lĩnh</span>
        </div>
      </div>

      <button type="button" className={'pp-kpi-card pp-kpi-top-orange' + (issuesOnly ? ' is-active' : '')}
        onClick={()=>{setIssuesOnly(!issuesOnly);setChecked({});setDept('');setKind('');setMode('');setLocalSearch('');setConfirmFilter('');}}>
        <div className="pp-kpi-row">
          <span className="pp-kpi-label">Trạng thái kỳ lương</span>
          <span className="pp-kpi-ic is-orange"><Icon name="checkCircle" size={15} /></span>
        </div>
        <div className="pp-kpi-val-row">
          <strong>{readyCount} / {rows.length}</strong>
          <span className="pp-kpi-chip is-orange">{issues.length} cần kiểm tra</span>
        </div>
      </button>
    </div>

    {rows.some(e=>e.net<0) && <div className="pp-alert-red" role="alert">Có {rows.filter(e=>e.net<0).length} phiếu âm. Bấm thẻ “Trạng thái kỳ lương” để kiểm tra công và các khoản khấu trừ.</div>}
    {data.compute_error && <div className="pp-alert-red">{data.compute_error}</div>}

    {/* ── 3. Filter Pills + Search Row (Stitch style) ── */}
    <div className="pp-filter-bar">
      <div className="pp-pills">
        <button type="button" className={'pp-f-pill' + (!confirmFilter && !issuesOnly ? ' active' : '')}
          onClick={()=>{setConfirmFilter('');setIssuesOnly(false);setChecked({});}}>
          {!confirmFilter && !issuesOnly ? '✓ ' : ''}Tất cả ({rows.length})
        </button>
        <button type="button" className={'pp-f-pill' + (confirmFilter==='confirmed' ? ' active' : '')}
          onClick={()=>{setConfirmFilter(confirmFilter==='confirmed'?'':'confirmed');setIssuesOnly(false);setChecked({});}}>
          Đã xác nhận ({confirmedCount})
        </button>
        <button type="button" className={'pp-f-pill' + (confirmFilter==='pending_sent' ? ' active' : '')}
          onClick={()=>{setConfirmFilter(confirmFilter==='pending_sent'?'':'pending_sent');setIssuesOnly(false);setChecked({});}}>
          Chờ phản hồi ({pendingSentCount})
        </button>
        <button type="button" className={'pp-f-pill' + (confirmFilter==='pending_unsent' ? ' active' : '')}
          onClick={()=>{setConfirmFilter(confirmFilter==='pending_unsent'?'':'pending_unsent');setIssuesOnly(false);setChecked({});}}>
          Chưa gửi ({unsentCount})
        </button>
        {rejectedCount > 0 && (
          <button type="button" className={'pp-f-pill' + (confirmFilter==='rejected' ? ' active' : '')}
            onClick={()=>{setConfirmFilter(confirmFilter==='rejected'?'':'rejected');setIssuesOnly(false);setChecked({});}}>
            Khiếu nại ({rejectedCount})
          </button>
        )}
        {groups('department','Phòng ban',dept,setDept)}
      </div>
      <div className="pp-search-right">
        <div className="pp-search-box">
          <Icon name="search" size={14} />
          <input type="search" placeholder="Tìm tên, mã NV, phòng ban..." aria-label="Tìm nhân viên" value={localSearch} onChange={filter(setLocalSearch)}/>
        </div>
        <button type="button" className="pp-outline-btn" disabled={!visible.length} onClick={download}>Xuất Excel</button>
        {!reviewOnly && <button type="button" className="pp-outline-btn" onClick={()=>setCfgOpen(true)}>Cột</button>}
      </div>
    </div>

    {/* ── 4. Clean Table Card ── */}
    <div className="pp-grid"><table>
      <thead><tr><th className="pp-check"><input type="checkbox" aria-label="Chọn tất cả trên trang này" disabled={!editable || !pageSelectable.length} checked={all}
        onChange={()=>setChecked(prev=>{ const n={...prev}; pageSelectable.forEach(e=>{ if(all) delete n[e.payslip_id]; else n[e.payslip_id]=true; }); return n; })}/></th>
        {base.map(header)}{shown.map(header)}<th className="pp-net">Thực lĩnh (đ)</th><th className="pp-state">Trạng thái</th><th className="pp-doc-col">Phiếu</th></tr></thead>
      <tbody>{pg.pageItems.map((e,i)=>{
        const st = CONFIRM_MAP[e.status] || CONFIRM_MAP.pending_unsent;
        return <tr key={e.id}>
          <td className="pp-check"><input type="checkbox" aria-label={'Chọn '+e.name} disabled={!editable || !e.payslip_id} checked={!!checked[e.payslip_id]} onChange={()=>toggleOne(e.payslip_id)}/></td>
          {base.map(c=><td key={c.key} style={style(c)}>{c.key==='name'?<>
            <button className="pp-link" onClick={()=>setDetailEmp({...e,editable})}>{e.name}</button>
            <small>{[e.code, e.department || e.pay_type].filter(Boolean).join(' · ')}</small>
            {e.issues.map((v,j)=><small key={j} className="pp-red">{v}</small>)}</>:c.key==='stt'?pg.offset+i+1:e[c.key]||'—'}</td>)}
          {shown.map(c=>{
            const rawVal = e.amounts[c.code];
            const isDed = c.code === 'deductions' || rawVal < 0;
            return <td key={c.code} className={reviewOnly?'':'pp-num' + (isDed && rawVal ? ' pp-ded-val' : '')} style={style(c)}>
              {reviewOnly ? displayValue(e,c) : fmt(rawVal)}
            </td>;
          })}
          <td className={'pp-net '+(e.net<0?'pp-red':'')}>{fmt(e.net)} đ</td>
          <td className="pp-state">
            <span className="pp-st-badge" style={{ background: st.bg || '#FFF7ED', color: st.color || '#9A3412' }}>
              {st.label}
            </span>
            {e.status==='pending_sent' && <small>{deadline(e.confirm_deadline)||'Chưa có hạn'}</small>}
          </td>
          <td className="pp-doc-col">
            <button type="button" className="pp-doc-btn" title="Xem chi tiết phiếu lương" onClick={()=>setDetailEmp({...e,editable})}>
              <Icon name="file" size={15} />
            </button>
          </td>
        </tr>;
      })}</tbody>
      <tfoot><tr><td colSpan={1+base.length}>Tổng {visible.length} nhân sự đang hiển thị</td>
        {shown.map(c=><td key={c.code} className="pp-num">{reviewOnly?'':fmt(sum(visible,c.code))}</td>)}
        <td className={'pp-net '+(sum(visible,'thuc_lanh')<0?'pp-red':'')}>{fmt(sum(visible,'thuc_lanh'))} đ</td><td className="pp-state"/><td className="pp-doc-col"/></tr></tfoot>
    </table></div>
    <Pager {...pg} unit="nhân sự" />

    {/* ── 5. Floating Bottom Dark Action Bar when rows selected (Stitch style) ── */}
    {checkedCount > 0 && (
      <div className="pp-float-bar">
        <span className="pp-float-count">✓ Đã chọn {checkedCount} bảng lương</span>
        <button type="button" className="pp-float-clear" onClick={()=>setChecked({})}>Bỏ chọn</button>
        {payrollMode==='prepare' && draft && (
          <>
            <button type="button" className="pp-float-cta" title={sendReason} disabled={!!sendReason} onClick={handleSendMail}>
              Gửi phiếu ({checkedCount})
            </button>
            <button type="button" className="pp-float-sec" disabled={!editable || selected.some(e=>!e.email_sent)} onClick={reset}>
              Yêu cầu xác nhận lại
            </button>
          </>
        )}
      </div>
    )}

    {!visible.length && <p className="pp-empty">Không có nhân viên phù hợp với kỳ và bộ lọc đang chọn.</p>}
    {cfgOpen && <CfgModal dataCols={options} cfg={settings} onApply={applyCfg} onClose={()=>setCfgOpen(false)}/>}
    {showBulkModal && <BulkBonusPenaltyModal month={month} year={year} employees={rows.filter(e=>e.ready)} onClose={()=>setShowBulkModal(false)} onSuccess={()=>{setShowBulkModal(false);load();}}/>}
  </section>;
}
