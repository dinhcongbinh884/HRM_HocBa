/* Lịch ca & OT theo tháng — thiết kế đồng bộ phong cách Bảng chấm công tổng. */
import { useState, useEffect, useMemo } from 'react';
import { LoadingState, ErrorState } from '../../components/states';
import { fmtDate } from '../../utils/format';
import { fmtTime } from './util';
import { fetchWeekShifts } from '../../api/attendance';
import ShiftForm from './ShiftForm';
import '../payroll/Period.css';
import Pager, { usePaged } from '../../components/Pager';
import ShiftDrawer from './ShiftDrawer';

const STATE_STYLE = {
  pending:  { bg: '#FFFBEB', border: '#FDE68A', fg: '#B45309', label: 'Chờ duyệt' },
  approved: { bg: '#ECFDF5', border: '#A7F3D0', fg: '#047857', label: 'Đã duyệt' },
  rejected: { bg: '#FEF2F2', border: '#FECACA', fg: '#B91C1C', label: 'Từ chối' },
};

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function ymd(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function getMonthGridWeeks(year, monthIdx) {
  const first = new Date(year, monthIdx, 1);
  const last = new Date(year, monthIdx + 1, 0);
  const startMon = new Date(first);
  startMon.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const mondays = [];
  const cur = new Date(startMon);
  while (cur <= last) {
    mondays.push(ymd(cur));
    cur.setDate(cur.getDate() + 7);
  }
  return mondays;
}

export default function ShiftCalendar({ canManage, me, onChanged }) {
  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [typeFilter, setTypeFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'table'
  const [days, setDays] = useState(null);
  const [err, setErr] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [sel, setSel] = useState(null);

  const load = () => {
    setErr(null);
    setDays(null);
    const mondays = getMonthGridWeeks(ym.year, ym.month);
    Promise.all(mondays.map((m) => fetchWeekShifts(m, typeFilter || undefined)))
      .then((results) => {
        const merged = [];
        const seen = new Set();
        results.forEach((r) => {
          (r?.days || []).forEach((d) => {
            if (!seen.has(d.date)) {
              seen.add(d.date);
              merged.push(d);
            }
          });
        });
        setDays(merged);
      })
      .catch((e) => setErr(e.message));
    if (canManage) onChanged && onChanged();
  };

  useEffect(load, [ym.year, ym.month, typeFilter]);

  const moveMonth = (delta) => {
    const d = new Date(ym.year, ym.month + delta, 1);
    setYm({ year: d.getFullYear(), month: d.getMonth() });
  };

  const todayStr = ymd(new Date());
  const monthPrefix = `${ym.year}-${String(ym.month + 1).padStart(2, '0')}`;
  const monthLabel = `Tháng ${String(ym.month + 1).padStart(2, '0')}/${ym.year}`;

  const monthDays = useMemo(
    () => (days || []).filter((d) => d.date.startsWith(monthPrefix)).map(day => canManage ? day : {
      ...day, shifts: (day.shifts || []).filter(shift => shift.empId === me.employeeId)
    }),
    [days, monthPrefix, canManage, me.employeeId]
  );

  const stats = useMemo(() => {
    const all = monthDays.flatMap((d) => d.shifts || []);
    return {
      total: all.length,
      approved: all.filter((s) => s.state === 'approved').length,
      pending: all.filter((s) => s.state === 'pending').length,
      ot: all.filter((s) => s.shiftType === 'ot' || (s.shiftTypeLabel || '').toUpperCase().includes('OT')).length,
    };
  }, [monthDays]);

  const tableRows = useMemo(() => monthDays.flatMap((day) =>
    (day.shifts || [])
      .filter((s) => stateFilter === 'all' || s.state === stateFilter)
      .map((s) => ({ day, s }))
  ), [monthDays, stateFilter]);
  const pg = usePaged(tableRows, JSON.stringify([ym, typeFilter, stateFilter, viewMode]));

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!days) return <LoadingState label={`Đang tải lịch ca ${monthLabel}…`} />;

  return (
    <div className="pp" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="pp-banner">
        <div className="pp-banner-left">
          <div className={'pp-banner-icon ' + (stats.pending ? 'is-warn' : 'is-ok')}>🗓</div>
          <div>
            <div className="pp-banner-title">Lịch ca &amp; OT · <span className="pp-em">{monthLabel}</span></div>
            <div className="pp-banner-sub">{stats.pending ? <span className="pp-warn-txt">{stats.pending} ca đang chờ duyệt</span> : 'Không có ca chờ duyệt'}</div>
          </div>
        </div>
        <div className="pp-banner-actions">
          <button type="button" className="pp-outline-btn" onClick={() => moveMonth(-1)}>‹</button>
          <button type="button" className="pp-outline-btn" onClick={() => { const t = new Date(); setYm({ year: t.getFullYear(), month: t.getMonth() }); }}>Tháng này</button>
          <button type="button" className="pp-outline-btn" onClick={() => moveMonth(1)}>›</button>
          <button type="button" className="pp-main" onClick={() => setShowForm(true)}>{canManage ? '+ Đăng ký ca' : me.isOfficial ? 'Đăng ký làm thêm' : 'Đăng ký ca làm việc'}</button>
        </div>
      </div>

      <div className="pp-kpi-grid">
        {[
          ['all', 'Tổng ca trong tháng', stats.total, 'teal', 'Kỳ ' + monthLabel],
          ['approved', 'Ca đã duyệt', stats.approved, 'emerald', 'Đã phê duyệt'],
          ['pending', 'Đang chờ duyệt', stats.pending, 'amber', 'Bấm để lọc'],
          [null, 'Ca làm thêm (OT)', stats.ot, 'orange', 'Ngày thường & cuối tuần'],
        ].map(([k, lbl, val, c, sub]) => (
          <div key={lbl} className={'pp-kpi-card pp-kpi-top-' + c + (k && k !== 'all' && stateFilter === k ? ' is-active' : '')}
            style={{ cursor: k ? 'pointer' : 'default' }}
            onClick={() => k && setStateFilter(k === 'all' || stateFilter === k ? 'all' : k)}>
            <div className="pp-kpi-row"><span className="pp-kpi-label">{lbl}</span></div>
            <div className="pp-kpi-val-row"><b style={{ fontSize: 28 }}>{val}</b><span className={'pp-kpi-chip is-' + c}>{sub}</span></div>
          </div>
        ))}
      </div>

      <div className="pp-filter-bar">
        <div className="pp-pills">
          {[['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối']].map(([k, lbl]) => (
            <button key={k} type="button" className={'pp-f-pill' + (stateFilter === k ? ' active' : '')} onClick={() => setStateFilter(k)}>{lbl}</button>
          ))}
        </div>
        <div className="pp-search-right" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {canManage && (
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ width: 'auto' }}>
              <option value="">Loại ca: Tất cả</option>
              <option value="ot">Làm thêm (OT)</option>
              <option value="ctv">Ca CTV</option>
            </select>
          )}
          <div className="pp-seg">
            {[['month', 'Lịch tháng'], ['table', 'Dạng bảng']].map(([k, lbl]) => (
              <button key={k} type="button" className={viewMode === k ? 'active' : ''} onClick={() => setViewMode(k)}>{lbl}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Chú thích quy tắc OT */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#64748B', padding: '0 4px', flexWrap: 'wrap', gap: 8 }}>
        <span>Quy tắc OT: <b>150%</b> Ngày thường · <b>200%</b> Ngày nghỉ hằng tuần · <b>300%</b> Ngày lễ (ghi nhận min giữa giờ thực tế &amp; giờ duyệt).</span>
        {(canManage || !me?.isOfficial) && <span>CTV check-in/out theo ca đã duyệt (cửa sổ ±15 phút).</span>}
      </div>

      {viewMode === 'table' ? (
        <div className="pp-card" style={{ overflow: 'hidden' }}>
          <div className="tbl-wrap">
            <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
              <thead>
                <tr>
                  <th style={{ minWidth: 140 }}>Ngày</th>
                  <th style={{ minWidth: 190 }}>Nhân sự</th>
                  <th style={{ minWidth: 120 }}>Loại ca &amp; Hệ số</th>
                  <th style={{ minWidth: 120 }}>Khung giờ</th>
                  <th>Lý do</th>
                  <th style={{ minWidth: 110 }}>Trạng thái</th>
                  <th style={{ textAlign: 'right', minWidth: 105 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map(({ day, s }) => {
                      const st = STATE_STYLE[s.state] || STATE_STYLE.pending;
                      return (
                        <tr key={s.id}>
                          <td className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{day.weekday} · {fmtDate(day.date)}</td>
                          <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{s.empName}</td>
                          <td>
                            <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, background: '#EEF2FF', color: '#4F46E5' }}>
                              {s.shiftTypeLabel} ×{s.rate}
                            </span>
                          </td>
                          <td className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtTime(s.start)} – {fmtTime(s.end)}</td>
                          <td className="muted" style={{ fontSize: 12.5, maxWidth: 280 }}>{s.reason || '—'}</td>
                          <td>
                            <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 600, background: st.bg, color: st.fg }}>
                              {st.label}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button type="button" className={`btn btn-sm ${s.state === 'pending' && canManage ? 'btn-primary' : ''}`}
                              onClick={() => setSel(s)}>
                              {s.state === 'pending' && canManage ? 'Duyệt / Xem' : 'Chi tiết'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
          <Pager {...pg} unit="ca" />
        </div>
      ) : (
        /* Lưới lịch tháng 7 cột T2 -> CN */
        <div className="card" style={{ borderRadius: 16, overflow: 'hidden', padding: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8, marginBottom: 8 }}>
            {WEEKDAYS.map((wd, i) => (
              <div key={wd} style={{ textAlign: 'center', fontSize: 12, fontWeight: 700, color: i >= 5 ? '#64748B' : '#334155', padding: '4px 0' }}>
                {wd}
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8 }}>
            {days.map((day, idx) => {
              const inMonth = day.date.startsWith(monthPrefix);
              const isToday = day.date === todayStr;
              const isWeekend = (idx % 7) >= 5;
              const shifts = (day.shifts || []).filter((s) => stateFilter === 'all' || s.state === stateFilter);
              return (
                <div key={day.date} style={{
                  minHeight: 118, borderRadius: 12, padding: 8,
                  border: `1px solid ${isToday ? '#818CF8' : '#E2E8F0'}`,
                  background: !inMonth ? '#F8FAFC' : isToday ? '#F5F7FF' : isWeekend ? '#FAFAFC' : '#FFFFFF',
                  opacity: inMonth ? 1 : 0.45,
                  display: 'flex', flexDirection: 'column', gap: 5,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{
                      fontSize: 12, fontWeight: 700, padding: '2px 7px', borderRadius: 99,
                      background: isToday ? '#4F46E5' : 'transparent',
                      color: isToday ? '#FFFFFF' : '#334155',
                    }}>
                      {day.date.slice(8, 10)}/{day.date.slice(5, 7)}
                    </span>
                    {shifts.length > 0 && (
                      <span style={{ fontSize: 10.5, fontWeight: 600, color: '#64748B' }}>{shifts.length} ca</span>
                    )}
                  </div>

                  {shifts.length === 0 ? (
                    <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: '#E2E8F0', fontSize: 13 }}>—</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {shifts.map((s) => {
                        const st = STATE_STYLE[s.state] || STATE_STYLE.pending;
                        return (
                          <button key={s.id} type="button" onClick={() => setSel(s)} style={{
                            display: 'block', width: '100%', textAlign: 'left',
                            border: `1px solid ${st.border}`, borderRadius: 8, padding: '5px 7px',
                            background: st.bg, cursor: 'pointer', opacity: s.locked ? 0.65 : 1,
                          }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {s.empName}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, gap: 4 }}>
                              <span className="mono" style={{ fontSize: 10.5, fontWeight: 600, color: '#334155' }}>
                                {fmtTime(s.start)}–{fmtTime(s.end)}
                              </span>
                              <span style={{ fontSize: 10, fontWeight: 700, color: st.fg }}>{s.shiftTypeLabel}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showForm && <ShiftForm canManage={canManage} me={me} onClose={() => setShowForm(false)} onSaved={load} />}
      {sel && <ShiftDrawer shift={sel} canManage={canManage}
        onClose={() => setSel(null)} onChanged={() => { setSel(null); load(); if (onChanged) onChanged(); }} />}
    </div>
  );
}
