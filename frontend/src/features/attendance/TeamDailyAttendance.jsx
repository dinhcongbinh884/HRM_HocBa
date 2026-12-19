/* Chấm công ngày — Theo dõi trong ngày (Quản lý phòng ban) — chuẩn Stitch
   (ch_m_c_ng_ng_y_qu_n_l_h_c_b_hrm/code.html) */
import { useState, useEffect, useMemo } from 'react';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchAttendanceDay } from '../../api/attendance';
import { fmtTime, attStatus } from './util';
import '../payroll/Period.css';
import Pager, { usePaged } from '../../components/Pager';

const todayISO = () => new Date().toISOString().slice(0, 10);

export default function TeamDailyAttendance() {
  const [date, setDate] = useState(todayISO());
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [stFilter, setStFilter] = useState('all');

  const load = () => {
    setErr(null); setData(null);
    fetchAttendanceDay(date)
      .then(setData)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [date]);

  const rows = useMemo(() => [...(data?.rows || []), ...(data?.absentRows || [])], [data]);
  const classified = useMemo(() => rows.map((r) => {
    const hasIn = !!r.checkIn;
    const isLeave = r.statusKey === 'leave' || r.onLeave;
    const isLate = (r.lateMinutes || 0) > 0;
    const bucket = isLeave ? 'leave' : !hasIn ? 'missing' : isLate ? 'late' : 'ontime';
    return { ...r, bucket };
  }), [rows]);

  const stats = useMemo(() => ({
    ontime: classified.filter((r) => r.bucket === 'ontime').length,
    late: classified.filter((r) => r.bucket === 'late').length,
    leave: classified.filter((r) => r.bucket === 'leave').length,
    missing: classified.filter((r) => r.bucket === 'missing').length,
  }), [classified]);

  const filtered = useMemo(() => {
    if (stFilter === 'all') return classified;
    return classified.filter((r) => r.bucket === stFilter);
  }, [classified, stFilter]);
  const pg = usePaged(filtered, JSON.stringify([date, stFilter]));

  const dateLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(date + 'T00:00:00'));
    } catch { return date; }
  }, [date]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải chấm công ngày…" />;

  return (
    <div className="pp">
      <div className="pp-banner">
        <div className="pp-banner-left">
          <span className="pp-banner-icon is-ok">◷</span>
          <div>
            <div className="pp-banner-title">Chấm công ngày · <span className="pp-em">{dateLabel}</span></div>
            <div className="pp-banner-sub">{data && data.isWorkday === false ? <span className="pp-warn-txt">Ngày nghỉ — không tính thiếu công.</span> : 'Theo dõi giờ vào/ra trong ngày: đúng giờ, đi muộn, nghỉ phép và chưa chấm công.'}</div>
          </div>
        </div>
        <div className="pp-banner-actions">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
            style={{ font: 'inherit', fontWeight: 600, fontSize: 12.5, padding: '6px 10px', border: '1px solid #E2E8F0', borderRadius: 9, background: '#fff' }} />
          <button type="button" className="pp-main" onClick={load}>↻ Cập nhật</button>
        </div>
      </div>

      <div className="pp-kpi-grid">
        <button type="button" className={'pp-kpi-card pp-kpi-top-emerald' + (stFilter === 'ontime' ? ' is-active' : '')} onClick={() => setStFilter(stFilter === 'ontime' ? 'all' : 'ontime')}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Đúng giờ</span><span className="pp-kpi-ic is-emerald">✓</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.ontime}</strong><span className="pp-kpi-chip is-emerald">Check-in đúng giờ</span></div>
        </button>
        <button type="button" className={'pp-kpi-card pp-kpi-top-amber' + (stFilter === 'late' ? ' is-active' : '')} onClick={() => setStFilter(stFilter === 'late' ? 'all' : 'late')}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Đi muộn</span><span className="pp-kpi-ic is-amber">⏱</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.late}</strong><span className="pp-kpi-chip is-amber">Cần giải trình</span></div>
        </button>
        <button type="button" className={'pp-kpi-card pp-kpi-top-teal' + (stFilter === 'leave' ? ' is-active' : '')} onClick={() => setStFilter(stFilter === 'leave' ? 'all' : 'leave')}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Nghỉ phép</span><span className="pp-kpi-ic is-teal">☂</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.leave}</strong><span className="pp-kpi-chip is-teal">Đơn đã duyệt</span></div>
        </button>
        <button type="button" className={'pp-kpi-card pp-kpi-top-orange' + (stFilter === 'missing' ? ' is-active' : '')} onClick={() => setStFilter(stFilter === 'missing' ? 'all' : 'missing')}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Chưa chấm công</span><span className="pp-kpi-ic is-orange">!</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.missing}</strong><span className="pp-kpi-chip is-orange">Chưa có lượt vào</span></div>
        </button>
      </div>

      <div className="pp-filter-bar">
        <div className="pp-pills">
          {[
            ['all', `Tất cả (${classified.length})`],
            ['ontime', 'Đúng giờ'],
            ['late', 'Đi muộn'],
            ['leave', 'Nghỉ phép'],
            ['missing', 'Chưa chấm công'],
          ].map(([k, lbl]) => (
            <button key={k} type="button" className={'pp-f-pill' + (stFilter === k ? ' active' : '')} onClick={() => setStFilter(k)}>{lbl}</button>
          ))}
        </div>
      </div>

      <div className="pp-card">
        <div className="pp-card-head">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <h3>Danh sách chấm công trong ngày</h3>
            <span>{filtered.length} nhân sự</span>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl hb-grid-tbl">
            <thead>
              <tr>
                <th>Nhân sự</th>
                <th>Giờ vào</th>
                <th>Giờ ra</th>
                <th>Trạng thái</th>
                <th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((r) => {
                const [lbl, kind] = attStatus(r.statusKey);
                const badgeCls = r.bucket === 'ontime' ? 'success' : r.bucket === 'late' ? 'warning' : r.bucket === 'leave' ? 'neutral' : kind === 'green' ? 'success' : 'error';
                return (
                  <tr key={r.id || r.empId}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--st-ink)' }}>{r.empName || r.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>{r.code || '—'}{r.depName ? ` • ${r.depName}` : ''}</div>
                    </td>
                    <td className="st-mono" style={{ color: r.checkIn ? 'var(--st-ink)' : 'var(--st-error)', fontWeight: 500 }}>
                      {r.checkIn ? fmtTime(r.checkIn) : 'Chưa có'}
                    </td>
                    <td className="st-mono" style={{ color: 'var(--st-ink-sub)' }}>{fmtTime(r.checkOut)}</td>
                    <td>
                      <span className={`st-badge ${badgeCls}`}>
                        {r.bucket === 'late' ? `Đi muộn ${r.lateMinutes}p` : lbl}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--st-ink-sub)' }}>{r.note || r.notes || (r.checkIn ? 'Đã ghi nhận chấm công' : 'Chưa ghi nhận lượt vào')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="bản ghi" />
        {filtered.length === 0 && <div style={{ padding: 24 }}><EmptyState>Không có bản ghi chấm công cho ngày này.</EmptyState></div>}
      </div>
    </div>
  );
}
