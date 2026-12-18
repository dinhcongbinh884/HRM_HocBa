/* Danh sách đơn từ & giải trình chấm công — thiết kế đồng bộ phong cách Bảng chấm công tổng. */
import { useState, useEffect, useMemo } from 'react';
import Avatar from '../../components/Avatar';
import { LoadingState, ErrorState } from '../../components/states';
import PaginationBar from '../../components/PaginationBar';
import { fmtDate } from '../../utils/format';
import { fmtTime } from './util';
import { approveRequest, rejectRequest, previewRequest } from '../../api/attendance';

const STATE_META = {
  pending:  { label: 'Chờ duyệt', bg: '#FFFBEB', fg: '#D97706' },
  approved: { label: 'Đã duyệt',  bg: '#ECFDF5', fg: '#059669' },
  rejected: { label: 'Từ chối',   bg: '#FEF2F2', fg: '#DC2626' },
};

const extractTime = (iso) => (iso && iso.length >= 16 ? iso.slice(11, 16) : '');
const combineDateTime = (dateStr, timeStr) => (dateStr && timeStr ? `${dateStr}T${timeStr}` : null);

export default function RequestList({ rows, loading, error, onReload, canReview }) {
  const [q, setQ] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date_desc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  const [activeReq, setActiveReq] = useState(null);

  const getReqType = (r) => {
    const txt = (r.reason || '').toLowerCase();
    if (txt.includes('gps') || txt.includes('ngoài vùng') || txt.includes('đối tác') || txt.includes('công tác')) return 'gps';
    return r.attendanceId ? 'edit' : 'missing';
  };
  const TYPE_LABEL = {
    edit: { label: 'Sửa bản ghi công', bg: '#EFF6FF', fg: '#1D4ED8' },
    missing: { label: 'Bổ sung ngày thiếu', bg: '#F5F3FF', fg: '#6D28D9' },
    gps: { label: 'Giải trình ngoài vùng / GPS', bg: '#FFF7ED', fg: '#C2410C' },
  };

  const stats = useMemo(() => {
    const list = rows || [];
    return {
      total: list.length,
      pending: list.filter((r) => r.state === 'pending').length,
      approved: list.filter((r) => r.state === 'approved').length,
      rejected: list.filter((r) => r.state === 'rejected').length,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const list = (rows || []).filter((r) => {
      if (stateFilter !== 'all' && r.state !== stateFilter) return false;
      if (typeFilter !== 'all' && getReqType(r) !== typeFilter) return false;
      if (kw && !(`${r.empName || ''} ${r.code || ''} ${r.depName || ''} ${r.reason || ''}`.toLowerCase().includes(kw))) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return (a.requestDate || '').localeCompare(b.requestDate || '');
      if (sortBy === 'name_asc') return (a.empName || '').localeCompare(b.empName || '', 'vi');
      return (b.requestDate || '').localeCompare(a.requestDate || '');
    });
  }, [rows, q, stateFilter, typeFilter, sortBy]);

  if (loading) return <LoadingState label="Đang tải danh sách đơn giải trình…" />;
  if (error) return <ErrorState message={error} onRetry={onReload} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 4 thẻ KPI pastel đồng bộ Bảng chấm công tổng */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStateFilter('all')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Tổng đơn giải trình</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#0F172A', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.total}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>Tất cả đơn sửa / quên chấm công</div>
        </div>

        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStateFilter(stateFilter === 'pending' ? 'all' : 'pending')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#92400E' }}>Đang chờ duyệt</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#D97706', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.pending}</div>
          <div style={{ fontSize: 12, color: '#B45309' }}>Bấm để lọc đơn cần xử lý →</div>
        </div>

        <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStateFilter(stateFilter === 'approved' ? 'all' : 'approved')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#166534' }}>Đã duyệt</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#15803D', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.approved}</div>
          <div style={{ fontSize: 12, color: '#15803D' }}>Đã cập nhật vào bảng công</div>
        </div>

        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStateFilter(stateFilter === 'rejected' ? 'all' : 'rejected')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#991B1B' }}>Từ chối</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#DC2626', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.rejected}</div>
          <div style={{ fontSize: 12, color: '#B91C1C' }}>Không đạt điều kiện giải trình</div>
        </div>
      </div>

      {/* Thanh lọc 1 hàng gọn gàng: Tìm kiếm + Loại đơn + Trạng thái + Sắp xếp */}
      <div className="card" style={{ padding: '14px 18px', borderRadius: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={canReview ? 'Tìm theo tên nhân sự, mã NV, phòng ban, lý do...' : 'Tìm theo ngày, loại đơn hoặc lý do...'}
            style={{ flex: 1, minWidth: 220, maxWidth: 360, padding: '8px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13.5 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, background: '#FFFFFF' }}>
              <option value="all">Loại đơn: Tất cả</option>
              <option value="missing">Bổ sung ngày thiếu</option>
              <option value="gps">Giải trình ngoài vùng / GPS</option>
              <option value="edit">Sửa bản ghi công</option>
            </select>
            <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, background: '#FFFFFF' }}>
              <option value="all">Trạng thái: Tất cả ({stats.total})</option>
              <option value="pending">Chờ duyệt ({stats.pending})</option>
              <option value="approved">Đã duyệt ({stats.approved})</option>
              <option value="rejected">Từ chối ({stats.rejected})</option>
            </select>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, background: '#FFFFFF' }}>
              <option value="date_desc">Ngày mới nhất</option>
              <option value="date_asc">Ngày cũ nhất</option>
              <option value="name_asc">Tên A → Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bảng đơn từ kẻ ô .hb-grid-tbl */}
      <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
        <div className="card-head" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 style={{ margin: 0 }}>{canReview ? 'Danh sách đơn từ & giải trình' : 'Đơn của tôi'}</h3>
            <span className="sub">{filtered.length} đơn</span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="muted" style={{ padding: 32, textAlign: 'center', fontSize: 13.5 }}>Chưa có đơn giải trình nào phù hợp.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
              <thead>
                <tr>
                  {canReview && <th style={{ minWidth: 210 }}>Nhân sự</th>}
                  <th style={{ minWidth: 165 }}>Ngày &amp; Loại đơn</th>
                  <th style={{ minWidth: 115 }}>{canReview ? 'Giờ đề xuất' : 'Giờ thực tế'}</th>
                  <th>Lý do giải trình</th>
                  <th style={{ minWidth: 110 }}>Trạng thái</th>
                  <th style={{ textAlign: 'right', minWidth: 90 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice((Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))) - 1) * PAGE_SIZE, Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))) * PAGE_SIZE).map((r) => {
                  const st = STATE_META[r.state] || STATE_META.pending;
                  const tp = TYPE_LABEL[getReqType(r)];
                  return (
                    <tr key={r.id}>
                      {canReview && (
                        <td style={{ whiteSpace: 'normal' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Avatar emp={{ id: r.empId, name: r.empName, hasImg: false }} size={34} />
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 13.5, color: '#0F172A' }}>{r.empName}</div>
                              <div className="muted" style={{ fontSize: 12 }}>{r.code} · {r.depName}</div>
                            </div>
                          </div>
                        </td>
                      )}
                      <td>
                        <div className="mono" style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{fmtDate(r.requestDate)}</div>
                        <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: tp.bg, color: tp.fg }}>
                          {tp.label}
                        </span>
                      </td>
                      <td className="mono" style={{ fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap' }}>
                        {fmtTime(r.checkIn)} – {fmtTime(r.checkOut)}
                      </td>
                      <td style={{ whiteSpace: 'normal', minWidth: 240 }}>
                        <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.45 }}>{r.reason || '—'}</div>
                        {r.reviewNote && (
                          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>Ghi chú duyệt: {r.reviewNote}</div>
                        )}
                      </td>
                      <td>
                        <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: st.bg, color: st.fg }}>
                          {st.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {canReview && r.state === 'pending' ? (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => setActiveReq(r)}>
                            Xử lý
                          </button>
                        ) : (
                          <button type="button" className="btn btn-sm" style={{ background: '#F8FAFC' }} onClick={() => setActiveReq(r)}>
                            Chi tiết
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar page={page} pageSize={PAGE_SIZE} total={filtered.length} onChange={setPage} unit="đơn" />
      </div>

      {activeReq && (
        <RequestReviewModal
          r={activeReq}
          canReview={canReview}
          onClose={() => setActiveReq(null)}
          onDone={() => { setActiveReq(null); onReload && onReload(); }}
        />
      )}
    </div>
  );
}

function RequestReviewModal({ r, canReview, onClose, onDone }) {
  const [ci, setCi] = useState(extractTime(r.checkIn) || '');
  const [co, setCo] = useState(extractTime(r.checkOut) || '');
  const [note, setNote] = useState(r.reviewNote || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [preview, setPreview] = useState(null);
  const editable = canReview && r.state === 'pending';

  useEffect(() => {
    if (!editable) return;
    let alive = true;
    previewRequest(r.id, {
      checkIn: combineDateTime(r.requestDate, ci),
      checkOut: combineDateTime(r.requestDate, co),
    })
      .then((p) => { if (alive) setPreview(p); })
      .catch(() => { if (alive) setPreview(null); });
    return () => { alive = false; };
  }, [ci, co, editable, r.id, r.requestDate]);

  async function act(approve) {
    if (!approve && !note.trim()) {
      setErr('Vui lòng nhập lý do từ chối vào ô Ghi chú duyệt.');
      return;
    }
    if (approve && ci && co && co <= ci) {
      setErr('Giờ ra phải sau giờ vào.');
      return;
    }
    setBusy(true); setErr(null);
    try {
      const body = approve
        ? { checkIn: combineDateTime(r.requestDate, ci), checkOut: combineDateTime(r.requestDate, co), reviewNote: note }
        : { reviewNote: note };
      await (approve ? approveRequest(r.id, body) : rejectRequest(r.id, body));
      onDone();
    } catch (e) {
      setErr('Thao tác thất bại (' + e.message + ').');
    } finally { setBusy(false); }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 540, borderRadius: 18, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
              {editable ? 'Xử lý đơn giải trình chấm công' : 'Chi tiết đơn giải trình'}
            </h3>
            <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
              {r.empName} · {r.code} · {r.depName} · Ngày {fmtDate(r.requestDate)}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}
            style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer', flexShrink: 0 }}>✕</button>
        </div>

        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '10px 12px' }}>
              <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Ngày giải trình</div>
              <div className="mono" style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>{fmtDate(r.requestDate)}</div>
            </div>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '10px 12px' }}>
              <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Loại đơn</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#4F46E5', marginTop: 2 }}>{r.attendanceId ? 'Sửa bản ghi công' : 'Bổ sung ngày thiếu'}</div>
            </div>
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '10px 12px' }}>
              <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Trạng thái</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: (STATE_META[r.state] || STATE_META.pending).fg, marginTop: 2 }}>
                {(STATE_META[r.state] || STATE_META.pending).label}
              </div>
            </div>
          </div>

          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#92400E', textTransform: 'uppercase', marginBottom: 4 }}>
              Nội dung giải trình
            </div>
            <p>Giờ gốc · {extractTime(r.originalIn)||'—'} – {extractTime(r.originalOut)||'—'}</p>
            {r.state==='approved' && <p>Giờ đã ghi nhận · {extractTime(r.actualIn)||'—'} – {extractTime(r.actualOut)||'—'}</p>}
            <div style={{ fontSize: 13.5, color: '#78350F', lineHeight: 1.5 }}>{r.reason || '—'}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 4 }}>Giờ vào thực tế (HR xác nhận)</label>
              <input type="time" value={ci} disabled={!editable} onChange={(e) => setCi(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 4 }}>Giờ ra thực tế (HR xác nhận)</label>
              <input type="time" value={co} disabled={!editable} onChange={(e) => setCo(e.target.value)}
                style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
            </div>
          </div>

          {preview && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: 12, fontSize: 12.5 }}>
              <div><span className="muted">Giờ công:</span> <b>{preview.workingHours}g</b></div>
              <div><span className="muted">Ngày công:</span> <b>{preview.workCredit}</b></div>
              <div><span className="muted">Phút thiếu:</span> <b>{preview.missingMinutes > 0 ? `${preview.missingMinutes}'` : '0'}</b></div>
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 4 }}>Ghi chú duyệt</label>
            <textarea rows={2} value={note} disabled={!editable} onChange={(e) => setNote(e.target.value)}
              placeholder="Nhập ghi chú duyệt hoặc lý do từ chối..."
              style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
          </div>
          {err && <div style={{ color: '#DC2626', fontSize: 13 }}>{err}</div>}
        </div>

        <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" className="btn" onClick={onClose}>Đóng</button>
          {editable && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn" disabled={busy}
                style={{ background: '#FEF2F2', color: '#DC2626', borderColor: '#FECACA', fontWeight: 600 }}
                onClick={() => act(false)}>
                Từ chối
              </button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act(true)}>
                Duyệt đơn
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
