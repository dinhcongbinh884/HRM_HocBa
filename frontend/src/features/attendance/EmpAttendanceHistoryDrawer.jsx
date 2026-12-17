/* Lịch sử chấm công đầy đủ 1 NV cho manager: thường + OT + CTV theo tháng.
   Manager sửa trực tiếp từng bản ghi (trừ tên). */
import { useState, useEffect } from 'react';
import Badge from '../../components/Badge';
import Icon from '../../components/Icon';
import Modal from '../../components/Modal';
import DateRangePicker from '../../components/DateRangePicker';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchEmpHistory } from '../../api/attendance';
import { fmtDate } from '../../utils/format';
import { fmtTime, attStatus, fmtCredit, firstDayOfMonth, lastDayOfMonth } from './util';
import AttendanceDrawer from './AttendanceDrawer';

function Sum({ val, lbl, sub, col, bg, border }) {
  return (
    <div style={{
      padding: '18px 20px', borderRadius: 16,
      background: bg || '#FFFFFF', border: `1px solid ${border || '#E2E8F0'}`,
    }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: col || '#475569' }}>{lbl}</div>
      <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.15, color: col || '#0F172A', margin: '6px 0 4px', fontVariantNumeric: 'tabular-nums' }}>{val}</div>
      {sub && <div style={{ fontSize: 12, color: col || '#64748B', opacity: 0.85 }}>{sub}</div>}
    </div>
  );
}

function formatMinutes(value) {
  const minutes = Number(value) || 0;
  if (minutes < 60) return `${minutes}p`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}g ${remainder}p` : `${hours}g`;
}

function buildMonthOptions() {
  const opts = [];
  const now = new Date();
  for (let i = -1; i <= 12; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    opts.push([val, `Tháng ${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`]);
  }
  return opts;
}
const MONTH_OPTIONS = buildMonthOptions();

const ROW_TYPE_LABEL = { regular: 'Thường', ot: 'OT', ctv: 'CTV' };
const ROW_TYPE_COLOR = { regular: 'gray', ot: 'amber', ctv: 'blue' };

const FILTERS = [
  ['all', 'Tất cả'],
  ['regular', 'Thường'],
  ['ot', 'OT'],
  ['ctv', 'CTV'],
];

export default function EmpAttendanceHistoryDrawer({ emp, month: initialMonth, from: initialFrom, to: initialTo, useRange: initialUseRange, onClose, onChanged }) {
  const [filter, setFilter] = useState('all');
  const [viewMode, setViewMode] = useState('table');
  const [month, setMonth] = useState(initialMonth);
  const [from, setFrom] = useState(initialFrom || firstDayOfMonth());
  const [to, setTo] = useState(initialTo || lastDayOfMonth());
  const [useRange, setUseRange] = useState(Boolean(initialUseRange));
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [sel, setSel] = useState(null);

  const load = () => {
    setErr(null); setData(null);
    fetchEmpHistory(emp.empId, month, filter, useRange ? from : null, useRange ? to : null)
      .then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, [emp.empId, month, filter, from, to, useRange]);

  return (
    <Modal onClose={onClose} lg>
      {/* Header */}
      <div className="drawer-head attendance-history-head" style={{ background: 'linear-gradient(120deg,#F8FAFF,#fff)', flexWrap: 'wrap', gap: '12px 20px', alignItems: 'center' }}>
        <div className="attendance-history-identity">
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{emp.empName}</h2>
          <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
            {emp.code} · {emp.depName}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select aria-label="Kỳ xem" value={useRange ? '__range__' : month}
            onChange={(e) => {
              if (e.target.value === '__range__') setUseRange(true);
              else { setUseRange(false); setMonth(e.target.value); }
            }}
            style={{
              padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0',
              background: '#F8FAFC', fontSize: 13, fontWeight: 700, color: '#0F172A', cursor: 'pointer',
            }}>
            {MONTH_OPTIONS.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
            <option value="__range__">Tùy chọn khoảng ngày…</option>
          </select>
          {useRange && (
            <DateRangePicker from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} />
          )}
        </div>

        <div className="attendance-history-close">
          <button className="icon-btn" onClick={onClose}><Icon name="x" size={20} /></button>
        </div>
      </div>

      <div className="attendance-history-body" style={{ padding: '18px 24px 24px' }}>
        {/* Filter segmented control + View Mode Switcher (Table / Calendar) */}
        <div className="between" style={{ marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 4, borderRadius: 12, gap: 2 }}>
            {FILTERS.map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => setFilter(id)}
                style={{
                  border: 'none', borderRadius: 9, padding: '6px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  background: filter === id ? '#FFFFFF' : 'transparent',
                  color: filter === id ? '#4F46E5' : '#64748B',
                  boxShadow: filter === id ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                }}>{lbl}</button>
            ))}
          </div>
        </div>

        {err && <ErrorState message={err} onRetry={load} />}
        {!data && !err && <LoadingState label="Đang tải lịch sử…" />}

        {data && (
          <>
            {/* Summary */}
            {filter === 'all' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 18 }}>
                <Sum val={data.summary.totalCredit} lbl="Tổng công thường" sub="Ngày công đi làm" col="#15803D" bg="#F0FDF4" border="#BBF7D0" />
                <Sum val={data.summary.congOt} lbl="Công OT" sub="Làm thêm giờ" col="#D97706" bg="#FFFBEB" border="#FDE68A" />
                <Sum val={data.summary.congCtv} lbl="Công CTV" sub="Ca cộng tác viên" col="#1D4ED8" bg="#EFF6FF" border="#BFDBFE" />
                <Sum val={data.summary.deficitCredit} lbl="Công thiếu" sub="Cần giải trình"
                  col={data.summary.deficitCredit > 0 ? '#DC2626' : '#475569'}
                  bg={data.summary.deficitCredit > 0 ? '#FEF2F2' : '#F8FAFC'}
                  border={data.summary.deficitCredit > 0 ? '#FECACA' : '#E2E8F0'} />
              </div>
            )}
            {filter === 'regular' && (
              <div className="stat-grid attendance-history-summary" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 14 }}>
                <Sum val={data.summary.totalCredit} lbl="Tổng công" />
                <Sum val={data.summary.deficitCredit} lbl="Công thiếu"
                  col={data.summary.deficitCredit > 0 ? 'var(--amber)' : undefined} />
                <Sum val={data.summary.netCredit} lbl="Công thực" col="var(--green)" />
              </div>
            )}
            {filter === 'ot' && (
              <div className="stat-grid attendance-history-summary" style={{ gridTemplateColumns: 'repeat(2,1fr)', marginBottom: 14 }}>
                <Sum val={data.summary.otHours} lbl="Giờ OT" />
                <Sum val={data.summary.congOt} lbl="Công OT" col="var(--amber)" />
              </div>
            )}
            {filter === 'ctv' && (
              <div className="stat-grid attendance-history-summary" style={{ gridTemplateColumns: 'repeat(2,1fr)', marginBottom: 14 }}>
                <Sum val={data.summary.ctvHours} lbl="Giờ CTV" />
                <Sum val={data.summary.congCtv} lbl="Công CTV" col="#1D4ED8" />
              </div>
            )}

            {/* Table */}
            <div className="tbl-wrap attendance-history-table">
              <table className="tbl hb-grid-tbl">
                <thead><tr>
                  <th>Ngày</th><th>Giờ vào</th><th>Giờ ra</th>
                  <th className="tbl-num">Giờ làm</th>
                  <th className="tbl-num">Đi trễ</th>
                  <th className="tbl-num">Thiếu</th>
                  <th className="tbl-num">Ngày công</th>
                  <th>Trạng thái</th>
                  <th></th>
                </tr></thead>
                <tbody>
                  {data.rows.map((r) => {
                    const [stLbl, stKind] = attStatus(r.statusKey);
                    const showTypeBadge = filter === 'all' && r.rowType !== 'regular';
                    return (
                      <tr key={r.rowType + '-' + r.id} style={{ cursor: 'pointer' }}
                        onClick={() => setSel(r)}>
                        <td className="mono">
                          <span title={r.shiftLabel || undefined}>{fmtDate(r.date)}</span>
                          {showTypeBadge && (
                            <Badge kind={ROW_TYPE_COLOR[r.rowType] || 'gray'}
                              style={{ marginLeft: 6, fontSize: 10 }}>
                              {ROW_TYPE_LABEL[r.rowType]}
                            </Badge>
                          )}
                        </td>
                        <td className="mono" style={{ fontWeight: 600 }}>{fmtTime(r.checkIn)}</td>
                        <td className="mono" style={{ fontWeight: 600 }}>{fmtTime(r.checkOut)}</td>
                        <td className="tbl-num mono">{r.workingHours || '—'}</td>
                        <td className="tbl-num mono">
                          {r.lateMinutes > 0
                            ? <span title={`${r.lateMinutes} phút`} style={{ color: 'var(--amber)', fontWeight: 600 }}>+{formatMinutes(r.lateMinutes)}</span>
                            : <span className="faint">—</span>}
                        </td>
                        <td className="tbl-num mono">
                          {r.missingMinutes > 0
                            ? <span title={`${r.missingMinutes} phút`} style={{ color: 'var(--red-600)', fontWeight: 600 }}>{formatMinutes(r.missingMinutes)}</span>
                            : <span className="faint">—</span>}
                        </td>
                        <td className="tbl-num mono" style={{ fontWeight: 600 }}>
                          {fmtCredit(r.workCredit)}
                        </td>
                        <td>
                          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                            <Badge kind={stKind} dot>{stLbl}</Badge>
                            {r.needsReview && <Badge kind="amber">!</Badge>}
                          </span>
                        </td>
                        <td>
                          <button className="icon-btn"
                            onClick={(e) => { e.stopPropagation(); setSel(r); }}>
                            <Icon name="chevR" size={18} className="faint" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 && <EmptyState>Chưa có bản ghi trong tháng này.</EmptyState>}
          </>
        )}
      </div>

      {/* Chi tiết / sửa 1 bản ghi — dùng lại AttendanceDrawer, canManage=true */}
      {sel && (
        <AttendanceDrawer
          rec={{ ...sel, name: emp.empName }}
          canManage
          onClose={() => setSel(null)}
          onChanged={() => { setSel(null); load(); if (onChanged) onChanged(); }}
        />
      )}
    </Modal>
  );
}
