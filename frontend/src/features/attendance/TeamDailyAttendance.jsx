/* Chấm công ngày — Theo dõi trong ngày (Quản lý phòng ban) — chuẩn Stitch
   (ch_m_c_ng_ng_y_qu_n_l_h_c_b_hrm/code.html) */
import { useState, useEffect, useMemo } from 'react';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchAttendanceDay } from '../../api/attendance';
import { fmtTime, attStatus } from './util';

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

  const rows = data?.rows || [];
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

  const dateLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(date + 'T00:00:00'));
    } catch { return date; }
  }, [date]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải chấm công ngày…" />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top-right Date Picker + Refresh */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
          style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }} />
        <button type="button" className="st-btn st-btn-primary" onClick={load}>
          Cập nhật ngay
        </button>
      </div>

      {/* 4 Pastel KPI Cards */}
      <section className="st-kpi-grid">
        <div className="st-kpi success">
          <span className="st-kpi-label">Đúng giờ</span>
          <span className="st-kpi-val">{stats.ontime} nhân sự</span>
          <span className="st-kpi-sub">Check-in đúng khung giờ</span>
        </div>
        <div className="st-kpi warning">
          <span className="st-kpi-label">Đi muộn</span>
          <span className="st-kpi-val">{stats.late} nhân sự</span>
          <span className="st-kpi-sub">Cần theo dõi giải trình</span>
        </div>
        <div className="st-kpi primary">
          <span className="st-kpi-label">Nghỉ phép</span>
          <span className="st-kpi-val">{stats.leave} nhân sự</span>
          <span className="st-kpi-sub">Đã có đơn duyệt hợp lệ</span>
        </div>
        <div className="st-kpi accent">
          <span className="st-kpi-label">Chưa chấm công</span>
          <span className="st-kpi-val">{stats.missing} nhân sự</span>
          <span className="st-kpi-sub">Chưa ghi nhận lượt vào</span>
        </div>
      </section>

      {/* Filter Bar + Table */}
      <section className="st-card">
        <div className="st-card-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[
              ['all', `Tất cả (${classified.length})`],
              ['ontime', 'Đúng giờ'],
              ['late', 'Đi muộn'],
              ['leave', 'Nghỉ phép'],
              ['missing', 'Chưa chấm công'],
            ].map(([k, lbl]) => (
              <button key={k} type="button" onClick={() => setStFilter(k)}
                className={'st-subnav-btn' + (stFilter === k ? ' active' : '')}
                style={{ padding: '6px 12px', border: '1px solid var(--st-border)' }}>
                {lbl}
              </button>
            ))}
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>{dateLabel}</span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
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
              {filtered.map((r) => {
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
                    <td style={{ fontSize: 13, color: 'var(--st-ink-sub)' }}>{r.note || (r.checkIn ? 'Đã ghi nhận chấm công' : 'Chưa ghi nhận lượt vào')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <div style={{ padding: 24 }}><EmptyState>Không có bản ghi chấm công cho ngày này.</EmptyState></div>}
      </section>
    </div>
  );
}
