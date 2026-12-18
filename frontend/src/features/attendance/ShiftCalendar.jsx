/* Lịch ca & OT theo tháng — thiết kế đồng bộ phong cách Bảng chấm công tổng. */
import { useState, useEffect, useMemo } from 'react';
import { LoadingState, ErrorState } from '../../components/states';
import { fmtDate } from '../../utils/format';
import { fmtTime } from './util';
import { fetchWeekShifts } from '../../api/attendance';
import ShiftForm from './ShiftForm';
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

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!days) return <LoadingState label={`Đang tải lịch ca ${monthLabel}…`} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 4 thẻ KPI pastel theo tháng đồng bộ Bảng chấm công tổng */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStateFilter('all')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Tổng ca trong tháng</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#0F172A', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.total}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>Kỳ {monthLabel}</div>
        </div>

        <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStateFilter(stateFilter === 'approved' ? 'all' : 'approved')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#166534' }}>Ca đã duyệt</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#15803D', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.approved}</div>
          <div style={{ fontSize: 12, color: '#15803D' }}>Đã được phê duyệt triển khai</div>
        </div>

        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStateFilter(stateFilter === 'pending' ? 'all' : 'pending')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#92400E' }}>Đang chờ duyệt</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#D97706', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.pending}</div>
          <div style={{ fontSize: 12, color: '#B45309' }}>Bấm để lọc các ca chờ duyệt →</div>
        </div>

        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 16, padding: '16px 20px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1E40AF' }}>Ca làm thêm (OT)</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#1D4ED8', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.ot}</div>
          <div style={{ fontSize: 12, color: '#1D4ED8' }}>Làm thêm ngày thường &amp; cuối tuần</div>
        </div>
      </div>

      {/* Thanh điều khiển 1 hàng gọn gàng */}
      <div className="card" style={{ padding: '12px 18px', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={() => moveMonth(-1)}>‹ Tháng trước</button>
          <div style={{ fontWeight: 700, fontSize: 14, color: '#0F172A', padding: '0 8px', minWidth: 118, textAlign: 'center' }}>
            {monthLabel}
          </div>
          <button type="button" className="btn btn-sm" onClick={() => moveMonth(1)}>Tháng sau ›</button>
          <button type="button" className="btn btn-sm" style={{ background: '#F8FAFC' }}
            onClick={() => { const t = new Date(); setYm({ year: t.getFullYear(), month: t.getMonth() }); }}>
            Tháng này
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 3, borderRadius: 10, gap: 2 }}>
            {[['month', 'Lịch tháng'], ['table', 'Dạng bảng']].map(([k, lbl]) => (
              <button key={k} type="button" onClick={() => setViewMode(k)} style={{
                border: 'none', padding: '5px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                background: viewMode === k ? '#FFFFFF' : 'transparent',
                color: viewMode === k ? '#4F46E5' : '#475569',
                boxShadow: viewMode === k ? '0 1px 2px rgba(15,23,42,.08)' : 'none',
              }}>{lbl}</button>
            ))}
          </div>
          {canManage && (
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, background: '#FFFFFF' }}>
              <option value="">Loại ca: Tất cả</option>
              <option value="ot">Làm thêm (OT)</option>
              <option value="ctv">Ca CTV</option>
            </select>
          )}
          <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}
            style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, background: '#FFFFFF' }}>
            <option value="all">Trạng thái: Tất cả</option>
            <option value="pending">Chờ duyệt</option>
            <option value="approved">Đã duyệt</option>
            <option value="rejected">Từ chối</option>
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowForm(true)}>{canManage ? '+ Đăng ký ca' : me.isOfficial ? 'Đăng ký làm thêm' : 'Đăng ký ca làm việc'}</button>
        </div>
      </div>

      {/* Chú thích quy tắc OT */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#64748B', padding: '0 4px', flexWrap: 'wrap', gap: 8 }}>
        <span>Quy tắc OT: <b>150%</b> Ngày thường · <b>200%</b> Ngày nghỉ hằng tuần · <b>300%</b> Ngày lễ (ghi nhận min giữa giờ thực tế &amp; giờ duyệt).</span>
        {(canManage || !me?.isOfficial) && <span>CTV check-in/out theo ca đã duyệt (cửa sổ ±15 phút).</span>}
      </div>

      {viewMode === 'table' ? (
        <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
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
                {monthDays.flatMap((day) =>
                  (day.shifts || [])
                    .filter((s) => stateFilter === 'all' || s.state === stateFilter)
                    .map((s) => {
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
                    })
                )}
              </tbody>
            </table>
          </div>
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
