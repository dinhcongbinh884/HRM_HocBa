/* Lịch sử chấm công cá nhân — giao diện chuẩn Stitch (lichsuchamcong.html) */
import { useState, useEffect, useMemo } from 'react';
import Icon from '../../components/Icon';
import PaginationBar from '../../components/PaginationBar';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchMyHistoryFull } from '../../api/attendance';
import { fmtDate } from '../../utils/format';
import { fmtTime, attStatus, currentMonth, fmtCredit, firstDayOfMonth, lastDayOfMonth } from './util';
import AttendanceDrawer from './AttendanceDrawer';

const ROW_TYPE_LABEL = { regular: 'Hành chính', ot: 'Làm thêm (OT)', ctv: 'Ca CTV' };

export default function AttendanceHistory({ me }) {
  const isCtv = me && !me.isOfficial;
  const defaultFilter = isCtv ? 'ctv' : 'all';
  const [filter, setFilter] = useState(defaultFilter);
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  const [month, setMonth] = useState(currentMonth());
  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(lastDayOfMonth());
  const [useRange, setUseRange] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [sel, setSel] = useState(null);

  const load = () => {
    setErr(null); setData(null);
    fetchMyHistoryFull(month, filter, useRange ? from : null, useRange ? to : null)
      .then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, [month, filter, from, to, useRange]);

  const FILTERS = isCtv
    ? [['ctv', 'Công CTV']]
    : [['all', 'Tất cả'], ['regular', 'Thường'], ['ot', 'OT']];

  const rows = data?.rows || [];
  useEffect(() => { setPage(1); }, [statusFilter, filter, month, from, to, useRange]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'all') return rows;
    return rows.filter((r) => {
      if (statusFilter === 'ontime') return (r.statusKey === 'ok' || r.statusKey === 'present' || r.statusKey === 'on_time') && !(r.lateMinutes > 0) && !(r.earlyLeaveMinutes > 0);
      if (statusFilter === 'late') return (r.lateMinutes || 0) > 0;
      if (statusFilter === 'early') return (r.earlyLeaveMinutes || 0) > 0;
      if (statusFilter === 'missing') return (r.missingMinutes || 0) > 0 || r.statusKey === 'missing' || r.statusKey === 'forget' || !r.checkIn || !r.checkOut;
      return true;
    });
  }, [rows, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const stats = useMemo(() => {
    const ontimeCount = rows.filter((r) => (r.statusKey === 'ok' || r.statusKey === 'present') && !(r.lateMinutes > 0) && !(r.earlyLeaveMinutes > 0)).length;
    const lateCount = rows.filter((r) => (r.lateMinutes || 0) > 0 || (r.earlyLeaveMinutes || 0) > 0).length;
    const lateMins = rows.reduce((s, r) => s + (r.lateMinutes || 0) + (r.earlyLeaveMinutes || 0), 0);
    const missingCount = rows.filter((r) => (r.missingMinutes || 0) > 0 || (r.checkIn && !r.checkOut) || r.statusKey === 'missing').length;
    return { ontimeCount, lateCount, lateMins, missingCount };
  }, [rows]);

  const summary = data?.summary || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {err && <ErrorState message={err} onRetry={load} />}
      {!data && !err && <LoadingState label="Đang tải lịch sử…" />}

      {data && (
        <>
          {/* 4 Colorful Stitch KPI Cards (OUTSIDE table card) */}
          <section className="st-kpi-grid">
            <article className="st-kpi primary">
              <span className="st-kpi-label">Tổng công ghi nhận</span>
              <span className="st-kpi-val">{summary.netCredit ?? summary.totalCredit ?? 0} công</span>
              <span className="st-kpi-sub">{summary.daysPresent ?? 0} ngày có mặt{summary.otHours ? ` • +${summary.otHours}h OT` : ''}</span>
            </article>
            <article className="st-kpi success">
              <span className="st-kpi-label">Số ngày đúng giờ</span>
              <span className="st-kpi-val" style={{ color: 'var(--st-success)' }}>{stats.ontimeCount} ngày</span>
              <span className="st-kpi-sub">Tỷ lệ chuyên cần {rows.length ? Math.round((stats.ontimeCount / rows.length) * 100) : 0}%</span>
            </article>
            <article className="st-kpi warning">
              <span className="st-kpi-label">Đi muộn / Về sớm</span>
              <span className="st-kpi-val">{stats.lateCount} lần</span>
              <span className="st-kpi-sub">{stats.lateMins > 0 ? `Tổng ${stats.lateMins} phút` : 'Không phát sinh đi muộn'}</span>
            </article>
            <article className="st-kpi" style={{ background: 'rgba(255,218,214,0.28)', borderTopColor: 'var(--st-error)' }}>
              <span className="st-kpi-label" style={{ color: 'var(--st-on-error)' }}>Thiếu lượt chấm</span>
              <span className="st-kpi-val" style={{ color: 'var(--st-error)' }}>{stats.missingCount} ngày</span>
              <span className="st-kpi-sub">{summary.deficitCredit > 0 ? `Thiếu ${summary.deficitCredit} công` : 'Đầy đủ lượt vào/ra'}</span>
            </article>
          </section>

          {/* Filter Bar + Attendance History Table Card */}
          <section className="st-card">
            <div className="st-card-head">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--st-ink-sub)' }}>Chu kỳ:</span>
                <div style={{ display: 'inline-flex', background: '#FFFFFF', border: '1px solid var(--st-border)', borderRadius: 8, padding: 2 }}>
                  <button type="button" onClick={() => setUseRange(false)}
                    style={{ padding: '4px 10px', borderRadius: 6, border: 'none', fontSize: 12, fontWeight: 600, cursor: 'pointer', background: !useRange ? 'var(--st-primary)' : 'transparent', color: !useRange ? '#FFFFFF' : 'var(--st-ink-sub)' }}>
                    Theo Tháng
                  </button>
                  <button type="button" onClick={() => setUseRange(true)}
                    style={{ padding: '4px 10px', borderRadius: 6, border: 'none', fontSize: 12, fontWeight: 600, cursor: 'pointer', background: useRange ? 'var(--st-primary)' : 'transparent', color: useRange ? '#FFFFFF' : 'var(--st-ink-sub)' }}>
                    Khoảng ngày
                  </button>
                </div>

                {useRange ? (
                  <>
                    <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
                      style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }} />
                    <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
                      style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }} />
                  </>
                ) : (
                  <input type="month" value={month} onChange={(e) => setMonth(e.target.value)}
                    style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }} />
                )}

                {FILTERS.length > 1 && (
                  <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Loại công"
                    style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
                    {FILTERS.map(([id, lbl]) => <option key={id} value={id}>Loại: {lbl}</option>)}
                  </select>
                )}

                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Lọc trạng thái"
                  style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
                  <option value="all">Tất cả trạng thái</option>
                  <option value="ontime">Đúng giờ / Hợp lệ</option>
                  <option value="late">Đi muộn</option>
                  <option value="early">Về sớm</option>
                  <option value="missing">Thiếu lượt chấm</option>
                </select>
              </div>

              <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>
                Hiển thị {filteredRows.length} ngày công • Bấm vào dòng để xem chi tiết
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Ca làm việc</th>
                    <th>Giờ vào – Ra</th>
                    <th>Giờ công</th>
                    <th>Công ghi nhận</th>
                    <th>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((r) => {
                    const [lbl, kind] = attStatus(r.statusKey);
                    const badgeCls = kind === 'green' ? 'success' : kind === 'amber' ? 'warning' : kind === 'red' ? 'error' : 'neutral';
                    const isMissing = (r.missingMinutes || 0) > 0 || (r.checkIn && !r.checkOut);
                    return (
                      <tr key={r.rowType + '-' + r.id} onClick={() => setSel(r)} style={{ cursor: 'pointer', background: isMissing ? 'rgba(255,218,214,0.16)' : undefined }}>
                        <td className="st-mono" style={{ whiteSpace: 'nowrap', fontWeight: 500, color: isMissing ? 'var(--st-error)' : 'var(--st-ink)' }}>
                          {fmtDate(r.date)}
                        </td>
                        <td>{r.shiftLabel || ROW_TYPE_LABEL[r.rowType] || 'Hành chính'}</td>
                        <td className="st-mono" style={{ whiteSpace: 'nowrap', color: isMissing ? 'var(--st-error)' : 'var(--st-ink)' }}>
                          {fmtTime(r.checkIn)} – {fmtTime(r.checkOut)}
                        </td>
                        <td className="st-mono">{r.workingHours ? `${r.workingHours}h` : '—'}</td>
                        <td className="st-mono" style={{ fontWeight: 600 }}>{fmtCredit(r.workCredit)}</td>
                        <td>
                          <span className={`st-badge ${badgeCls}`}>{lbl}</span>
                          {r.lateMinutes > 0 && <span style={{ marginLeft: 6, fontSize: 12, color: 'var(--st-warning)', fontWeight: 600 }}>+{r.lateMinutes}p</span>}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Icon name="chevR" size={18} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredRows.length === 0 && <div style={{ padding: 28 }}><EmptyState>Chưa có bản ghi phù hợp trong kỳ này.</EmptyState></div>}
            <PaginationBar page={safePage} pageSize={PAGE_SIZE} total={filteredRows.length} onChange={setPage} unit="bản ghi" />
          </section>
        </>
      )}

      {sel && <AttendanceDrawer rec={sel} onClose={() => setSel(null)} />}
    </div>
  );
}
