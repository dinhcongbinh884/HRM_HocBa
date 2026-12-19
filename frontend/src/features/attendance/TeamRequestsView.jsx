/* Đơn từ & Giải trình (Quản lý phòng ban) — chuẩn Stitch
   (n_t_gi_i_tr_nh_qu_n_l_h_c_b_hrm/code.html) */
import { useState, useMemo } from 'react';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { approveRequest, rejectRequest } from '../../api/attendance';
import { fmtDate } from '../../utils/format';
import { fmtTime } from './util';
import '../payroll/Period.css';
import Pager, { usePaged } from '../../components/Pager';
import { uiAlert, uiPrompt } from '../../utils/dialog';

export default function TeamRequestsView({ rows, loading, error, onReload }) {
  const [stFilter, setStFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);

  const list = rows || [];
  const enriched = useMemo(() => list.map((r) => {
    const kind = r.isMissing ? 'missing' : (r.lateMinutes > 0 || (r.reason || '').toLowerCase().includes('muộn')) ? 'late' : 'other';
    const kindLabel = kind === 'missing' ? 'Quên chấm công' : kind === 'late' ? 'Giải trình đi muộn' : 'Sửa giờ công';
    return { ...r, kind, kindLabel };
  }), [list]);

  const stats = useMemo(() => ({
    pending: enriched.filter((r) => r.state === 'pending').length,
    missing: enriched.filter((r) => r.kind === 'missing').length,
    late: enriched.filter((r) => r.kind === 'late').length,
    done: enriched.filter((r) => r.state === 'approved' || r.state === 'rejected').length,
    approved: enriched.filter((r) => r.state === 'approved').length,
    rejected: enriched.filter((r) => r.state === 'rejected').length,
  }), [enriched]);

  const filtered = useMemo(() => enriched.filter((r) => {
    if (stFilter !== 'all' && r.state !== stFilter) return false;
    if (typeFilter !== 'all' && r.kind !== typeFilter) return false;
    return true;
  }), [enriched, stFilter, typeFilter]);
  const pg = usePaged(filtered, JSON.stringify([stFilter, typeFilter]));

  const doApprove = async (r) => {
    setBusyId(r.id);
    try {
      await approveRequest(r.id);
      onReload && onReload();
    } catch (e) { uiAlert(e.message); }
    finally { setBusyId(null); }
  };

  const doReject = async (r) => {
    const reason = (await uiPrompt(`Nhập lý do từ chối đơn của ${r.empName}`))?.trim();
    if (!reason) return;
    setBusyId(r.id);
    try {
      await rejectRequest(r.id, { note: reason });
      onReload && onReload();
    } catch (e) { uiAlert(e.message); }
    finally { setBusyId(null); }
  };

  if (error) return <ErrorState message={error} onRetry={onReload} />;
  if (loading && !rows) return <LoadingState label="Đang tải đơn từ phòng ban…" />;

  return (
    <div className="pp">
      <div className="pp-banner">
        <div className="pp-banner-left">
          <span className={'pp-banner-icon ' + (stats.pending ? 'is-warn' : 'is-ok')}>✉</span>
          <div>
            <div className="pp-banner-title">Đơn từ &amp; Giải trình · {stats.pending
              ? <span className="pp-warn-txt">{stats.pending} đơn chờ duyệt</span>
              : <span className="pp-em">Không có đơn chờ duyệt</span>}</div>
            <div className="pp-banner-sub">Duyệt đơn quên chấm công, đi muộn/về sớm và sửa giờ công trước khi chốt công tháng.</div>
          </div>
        </div>
        <div className="pp-banner-actions">
          <button type="button" className="pp-outline-btn" onClick={onReload}>↻ Tải lại</button>
        </div>
      </div>

      <div className="pp-kpi-grid">
        <button type="button" className={'pp-kpi-card pp-kpi-top-amber' + (stFilter === 'pending' ? ' is-active' : '')} onClick={() => setStFilter(stFilter === 'pending' ? 'all' : 'pending')}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Đơn chờ duyệt</span><span className="pp-kpi-ic is-amber">⏳</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.pending}</strong><span className="pp-kpi-chip is-amber">Lọc chờ duyệt →</span></div>
        </button>
        <button type="button" className={'pp-kpi-card pp-kpi-top-orange' + (typeFilter === 'missing' ? ' is-active' : '')} onClick={() => setTypeFilter(typeFilter === 'missing' ? 'all' : 'missing')}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Quên chấm công</span><span className="pp-kpi-ic is-orange">!</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.missing}</strong><span className="pp-kpi-chip is-orange">Thiếu vào/ra</span></div>
        </button>
        <button type="button" className={'pp-kpi-card pp-kpi-top-teal' + (typeFilter === 'late' ? ' is-active' : '')} onClick={() => setTypeFilter(typeFilter === 'late' ? 'all' : 'late')}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Đi muộn / Về sớm</span><span className="pp-kpi-ic is-teal">⏱</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.late}</strong><span className="pp-kpi-chip is-teal">Có lý do</span></div>
        </button>
        <div className="pp-kpi-card pp-kpi-top-emerald">
          <div className="pp-kpi-row"><span className="pp-kpi-label">Đã xử lý trong tháng</span><span className="pp-kpi-ic is-emerald">✓</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.done}</strong><span className="pp-kpi-chip is-emerald">{stats.approved} duyệt · {stats.rejected} từ chối</span></div>
        </div>
      </div>

      <div className="pp-filter-bar">
        <div className="pp-pills">
          {[['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối']].map(([k, lbl]) => (
            <button key={k} type="button" className={'pp-f-pill' + (stFilter === k ? ' active' : '')} onClick={() => setStFilter(k)}>{lbl}</button>
          ))}
        </div>
        <div className="pp-search-right">
          <div className="pp-pills">
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Lọc loại đơn">
              <option value="all">Loại đơn: Tất cả</option>
              <option value="missing">Quên chấm công</option>
              <option value="late">Đi muộn / Về sớm</option>
              <option value="other">Sửa giờ công</option>
            </select>
          </div>
        </div>
      </div>

      <div className="pp-card">
        <div className="pp-card-head">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <h3>Danh sách đơn từ</h3>
            <span>{filtered.length} đơn</span>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl hb-grid-tbl">
            <thead>
              <tr>
                <th>Nhân sự &amp; Loại đơn</th>
                <th>Ngày</th>
                <th>Giờ đã chấm</th>
                <th>Giờ thực tế NV báo</th>
                <th>Lý do giải trình</th>
                <th style={{ textAlign: 'right' }}>Xử lý</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--st-ink)' }}>{r.empName}</div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: r.kind === 'missing' ? 'var(--st-error)' : r.kind === 'late' ? 'var(--st-warning)' : 'var(--st-primary)' }}>
                      {r.kindLabel}
                    </div>
                  </td>
                  <td className="st-mono" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.requestDate)}</td>
                  <td className="st-mono" style={{ whiteSpace: 'nowrap', color: 'var(--st-error)', fontSize: 13 }}>
                    {r.origCheckIn || r.origCheckOut ? `${fmtTime(r.origCheckIn)} – ${fmtTime(r.origCheckOut)}` : 'Chưa chấm'}
                  </td>
                  <td className="st-mono" style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                    {fmtTime(r.checkIn)} – {fmtTime(r.checkOut)}
                  </td>
                  <td style={{ maxWidth: 300, fontSize: 13, color: 'var(--st-ink-sub)', lineHeight: 1.45 }}>
                    {r.reason || '—'}
                    {r.reviewNote && <div style={{ fontSize: 12, color: 'var(--st-muted)', marginTop: 2 }}>Ghi chú: {r.reviewNote}</div>}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {r.state === 'pending' ? (
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="pp-outline-btn" style={{ color: '#DC2626', borderColor: '#FECACA' }} disabled={busyId === r.id} onClick={() => doReject(r)}>Từ chối</button>
                        <button type="button" className="pp-main" disabled={busyId === r.id} onClick={() => doApprove(r)}>Duyệt</button>
                      </div>
                    ) : (
                      <span className={`st-badge ${r.state === 'approved' ? 'success' : 'error'}`}>
                        {r.state === 'approved' ? 'Đã duyệt' : 'Đã từ chối'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="đơn" />
        {filtered.length === 0 && <div style={{ padding: 24 }}><EmptyState>Không có đơn giải trình nào.</EmptyState></div>}
      </div>
    </div>
  );
}
