/* Đơn từ & Giải trình (Quản lý phòng ban) — chuẩn Stitch
   (n_t_gi_i_tr_nh_qu_n_l_h_c_b_hrm/code.html) */
import { useState, useMemo } from 'react';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { approveRequest, rejectRequest } from '../../api/attendance';
import { fmtDate } from '../../utils/format';
import { fmtTime } from './util';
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 4 Pastel KPI Cards */}
      <section className="st-kpi-grid">
        <div className="st-kpi warning">
          <span className="st-kpi-label">Đơn chờ duyệt</span>
          <span className="st-kpi-val">{stats.pending} đơn</span>
          <span className="st-kpi-sub">Cần xử lý trước chốt công</span>
        </div>
        <div className="st-kpi accent">
          <span className="st-kpi-label">Quên chấm công</span>
          <span className="st-kpi-val">{stats.missing} đơn</span>
          <span className="st-kpi-sub">Thiếu lượt vào hoặc ra</span>
        </div>
        <div className="st-kpi primary">
          <span className="st-kpi-label">Đi muộn / Về sớm</span>
          <span className="st-kpi-val">{stats.late} đơn</span>
          <span className="st-kpi-sub">Kèm lý do và minh chứng</span>
        </div>
        <div className="st-kpi success">
          <span className="st-kpi-label">Đã xử lý trong tháng</span>
          <span className="st-kpi-val">{stats.done} đơn</span>
          <span className="st-kpi-sub">{stats.approved} duyệt • {stats.rejected} từ chối</span>
        </div>
      </section>

      {/* Filter Bar + Table */}
      <section className="st-card">
        <div className="st-card-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối']].map(([k, lbl]) => (
              <button key={k} type="button" onClick={() => setStFilter(k)}
                className={'st-subnav-btn' + (stFilter === k ? ' active' : '')}
                style={{ padding: '6px 12px', border: '1px solid var(--st-border)' }}>
                {lbl}
              </button>
            ))}
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Lọc loại đơn"
            style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
            <option value="all">Tất cả loại đơn</option>
            <option value="missing">Quên chấm công</option>
            <option value="late">Đi muộn / Về sớm</option>
            <option value="other">Sửa giờ công</option>
          </select>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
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
              {filtered.map((r) => (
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
                        <button type="button" className="st-btn st-btn-danger" style={{ padding: '5px 10px', fontSize: 12 }} disabled={busyId === r.id} onClick={() => doReject(r)}>Từ chối</button>
                        <button type="button" className="st-btn st-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} disabled={busyId === r.id} onClick={() => doApprove(r)}>Duyệt</button>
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
        {filtered.length === 0 && <div style={{ padding: 24 }}><EmptyState>Không có đơn giải trình nào.</EmptyState></div>}
      </section>
    </div>
  );
}
