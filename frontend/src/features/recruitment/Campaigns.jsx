/* Tab ① "Đợt tuyển dụng" — Hợp nhất Phiếu yêu cầu + Theo dõi tuyển dụng (Option B UX Redesign).
   Một nơi duy nhất cho vòng đời đợt tuyển:
   Tạo phiếu -> HR Manager duyệt -> Bật đăng tuyển & Copy link -> Theo dõi phễu tiến độ -> Nhảy sang Ứng viên.
   API: GET /recruitment/requests (đã kèm funnel stats, deadline, published, jobStatus). */
import { useState, useEffect, useRef } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import Pagination, { usePaged } from '../../components/Pagination';
import { fmtDate } from '../../utils/format';
import {
  fetchRequests, fetchRequestPendingCount, requestAction, updateJob,
} from '../../api/recruitment';
import { REQUEST_STATE_KIND } from './util';
import RequestDrawer from './RequestDrawer';
import RequestForm from './RequestForm';
import ApplicantsModal, { APPLICANT_GROUPS, GROUP_COLOR } from './ApplicantsModal';
import CopyLinkBtn from './CopyLinkBtn';
import { uiAlert, uiConfirm } from '../../utils/dialog';

const GROUP_HINT = {
  cv:      'Tổng CV nhận vào đợt tuyển này',
  cv_pass: 'CV được đánh Đạt ở khâu Duyệt CV',
  fail_cv: 'CV bị đánh Không đạt ở khâu lọc CV',
  pv:      'Đã vào vòng phỏng vấn (có lịch hẹn / tham gia / kết quả PV)',
  pv_pass: 'Kết quả phỏng vấn Đạt',
  fail_pv: 'Kết quả phỏng vấn Không đạt',
  onboard: 'Đã nhận việc (trừ người không nhận việc / rớt thử việc)',
  hired:   'Đã hoàn tất bàn giao nhân sự (tính vào chỉ tiêu tuyển)',
};

/* Hợp nhất trạng thái hiển thị của đợt tuyển:
   draft | submitted | recruiting | stopped (recruiting nhưng tạm tắt tin) | closed | refused */
function displayStatus(r) {
  if (r.state === 'recruiting' && r.jobStatus === 'stopped') return 'stopped';
  return r.state || 'draft';
}

const DISPLAY_ORDER = {
  submitted: 0,
  recruiting: 1,
  stopped: 2,
  draft: 3,
  closed: 4,
  refused: 5,
};

function deadlineInfo(r) {
  if (!r.deadline) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(`${r.deadline}T00:00:00`);
  const days = Math.round((d - today) / 86400000);
  const missing = Math.max(0, (r.qty || 0) - (r.hired || 0));
  if (r.state === 'closed' || r.state === 'refused') return { days, late: false, text: '' };
  if (days < 0) return { days, late: missing > 0, text: `trễ ${-days} ngày` };
  if (days === 0) return { days, late: missing > 0, text: 'hôm nay' };
  return { days, late: false, soon: days <= 7, text: `còn ${days} ngày` };
}

export default function Campaigns({
  search, focus, presetFilter, onPendingCount, onSummaryRefresh, onOpenCandidates,
}) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [st, setSt] = useState('all');
  const [dep, setDep] = useState('all');
  const [expanded, setExpanded] = useState({});
  const [sel, setSel] = useState(null);
  const [creating, setCreating] = useState(false);
  const [popup, setPopup] = useState(null); // { req, group }
  const [busyId, setBusyId] = useState(null);
  const handledFocus = useRef(null);

  const load = () => {
    setErr(null); setData(null);
    fetchRequests().then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, []);

  // Nhận preset filter từ thanh Action Queue (VD: bấm "Phiếu YC chờ tôi duyệt" hoặc "Đợt trễ hạn")
  useEffect(() => {
    if (!presetFilter) return;
    setSt(presetFilter.state || 'all');
  }, [presetFilter && presetFilter.nonce]);

  // Bấm thông báo ở chuông -> mở RequestDrawer đúng phiếu
  useEffect(() => {
    if (!focus || !focus.requestId || !data) return;
    if (handledFocus.current === focus.nonce) return;
    const row = (data.rows || []).find((r) => r.id === focus.requestId);
    if (!row) return;
    handledFocus.current = focus.nonce;
    setSt('all');
    setSel(row);
  }, [focus, data]);

  const keep = (r, o = {}) => {
    const s = 'st' in o ? o.st : st;
    const d = 'dep' in o ? o.dep : dep;
    const ds = displayStatus(r);
    if (s === 'late') {
      const dl = deadlineInfo(r);
      if (!(r.state === 'recruiting' && dl && dl.late)) return false;
    } else if (s !== 'all' && ds !== s) {
      return false;
    }
    if (d !== 'all' && String(r.depId) !== String(d)) return false;
    if (search) {
      const q = search.toLowerCase();
      const hay = `${r.name || ''} ${r.jobTitle || ''} ${r.depName || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const allRows = (data && data.rows) || [];
  const filtered = allRows
    .filter((r) => keep(r))
    .sort((a, b) => (DISPLAY_ORDER[displayStatus(a)] ?? 9) - (DISPLAY_ORDER[displayStatus(b)] ?? 9));
  const pg = usePaged(filtered, [st, dep, search]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải các đợt tuyển dụng…" />;

  const {
    stateLabels = {}, reasonLabels = {}, levelLabels = {},
    educationLabels = {}, workTypeLabels = {},
    departments = [], jobs = [], isRecruiter, canApprove, canClose, capabilities = {},
  } = data;
  const canCreate = 'canCreateRequest' in capabilities ? !!capabilities.canCreateRequest : !!isRecruiter;
  const canCloseReq = 'canCloseRequest' in capabilities ? !!capabilities.canCloseRequest : !!canClose;
  const canManageJd = 'canManageJd' in capabilities ? !!capabilities.canManageJd : !!canClose;
  const meta = { stateLabels, reasonLabels, levelLabels, educationLabels, workTypeLabels, departments, jobs };

  const syncBadges = () => {
    if (onPendingCount) {
      fetchRequestPendingCount().then((d) => onPendingCount(d.count || 0)).catch(() => {});
    }
    if (onSummaryRefresh) onSummaryRefresh();
  };

  const applyRow = (det) => {
    setData((p) => {
      if (!p) return p;
      const exists = p.rows.some((r) => r.id === det.id);
      return {
        ...p,
        rows: exists ? p.rows.map((r) => (r.id === det.id ? { ...r, ...det } : r)) : [det, ...p.rows],
      };
    });
    syncBadges();
  };

  const quickApprove = async (r) => {
    if (!await uiConfirm(`Phê duyệt mở đợt tuyển "${r.jobTitle}" (${r.name}) — số lượng ${r.qty}?`)) return;
    setBusyId(r.id);
    try {
      const det = await requestAction(r.id, 'approve', {});
      applyRow(det);
      load(); // tải lại để đồng bộ published/jobStatus mới nhất của vị trí
    } catch (e) { uiAlert(e.message || 'Không duyệt được phiếu.'); }
    finally { setBusyId(null); }
  };

  const togglePublish = async (r, next) => {
    if (!r.jobId) {
      uiAlert('Phiếu này chưa gắn vị trí (JD) trong kho nên chưa thể bật đăng tuyển.');
      return;
    }
    setBusyId(r.id);
    try {
      const det = await updateJob(r.jobId, { published: next });
      setData((p) => ({
        ...p,
        rows: p.rows.map((x) => (x.jobId === det.id
          ? {
            ...x,
            published: det.published,
            jobStatus: det.status,
            websiteUrl: det.websiteUrl || x.websiteUrl || '',
          } : x)),
      }));
      syncBadges();
    } catch (e) { uiAlert(e.message || 'Không đổi được trạng thái đăng tuyển.'); }
    finally { setBusyId(null); }
  };

  const chips = [
    ['all', 'Tất cả'],
    ['submitted', stateLabels.submitted || 'Chờ duyệt'],
    ['recruiting', 'Đang tuyển'],
    ['stopped', 'Tạm tắt tin'],
    ['late', 'Trễ hạn'],
    ['draft', stateLabels.draft || 'Nháp'],
    ['closed', stateLabels.closed || 'Đã đóng'],
    ['refused', stateLabels.refused || 'Từ chối'],
  ];

  const statusBadge = (r) => {
    const ds = displayStatus(r);
    if (ds === 'recruiting') {
      return <Badge kind="green" dot>{r.published ? 'Đang tuyển · Đã đăng web' : 'Đang tuyển'}</Badge>;
    }
    if (ds === 'stopped') {
      const enoughOnboard = (r.qty || 0) > 0 && (r.onboard || 0) >= r.qty && (r.hired || 0) < r.qty;
      return (
        <Badge kind={enoughOnboard ? 'blue' : 'gray'} dot>
          {enoughOnboard ? 'Tạm tắt tin · Đang thử việc' : 'Tạm tắt tin'}
        </Badge>
      );
    }
    return <Badge kind={REQUEST_STATE_KIND[r.state] || 'gray'} dot>{stateLabels[r.state] || r.state}</Badge>;
  };

  const toggleExpand = (id) => setExpanded((p) => ({ ...p, [id]: !p[id] }));

  return (
    <div>
      <div className="filterbar" style={{ alignItems: 'center' }}>
        {chips.map(([k, lbl]) => {
          const ct = allRows.filter((r) => keep(r, { st: k })).length;
          if (k !== 'all' && k !== 'submitted' && k !== 'recruiting' && ct === 0 && st !== k) return null;
          return (
            <button
              key={k}
              className={'chip' + (st === k ? ' active' : '')}
              onClick={() => setSt(k)}
            >
              {lbl} <span className="ct">{ct}</span>
            </button>
          );
        })}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          {departments.length > 1 && (
            <select className="sel" value={dep} onChange={(e) => setDep(e.target.value)}>
              <option value="all">Mọi phòng ban</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          )}
          {canCreate && (
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />Tạo phiếu tuyển dụng
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="tbl-wrap tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Đợt tuyển / Vị trí</th>
                <th>Phòng ban</th>
                <th>Tiến độ</th>
                <th>Deadline</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((r) => {
                const isOpen = !!expanded[r.id];
                const dl = deadlineInfo(r);
                const pct = r.qty > 0 ? Math.min(100, Math.round(((r.hired || 0) / r.qty) * 100)) : 0;
                const busy = busyId === r.id;
                const hasFunnel = r.state === 'recruiting' || r.state === 'closed' || (r.cvCount || 0) > 0;

                return [
                  <tr
                    key={r.id}
                    onClick={() => (hasFunnel ? toggleExpand(r.id) : setSel(r))}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                        <span
                          className="muted"
                          style={{ fontSize: 11, marginTop: 3, width: 12, flexShrink: 0 }}
                          title={hasFunnel ? 'Bấm để xem phễu tuyển dụng' : 'Bấm để xem phiếu'}
                        >
                          {hasFunnel ? (isOpen ? '▼' : '▸') : '·'}
                        </span>
                        <div>
                          <div className="nm">{r.jobTitle || '—'}</div>
                          <div className="id">
                            <span className="mono">{r.name}</span>
                            {r.level && levelLabels[r.level] ? ` · ${levelLabels[r.level]}` : ''}
                            {(r.salaryDisplay || r.salaryRange) ? ` · ${r.salaryDisplay || r.salaryRange}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="muted">{r.depName || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
                          {r.hired || 0}/{r.qty || 0}
                        </span>
                        <div style={{
                          width: 64, height: 6, borderRadius: 99,
                          background: 'var(--surface-2)', border: '1px solid var(--border)', overflow: 'hidden',
                        }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: 'var(--green)' }} />
                        </div>
                      </div>
                      <div className="id">
                        {r.cvCount || 0} CV nộp vào
                        {(r.onboard || 0) > (r.hired || 0) ? ` · ${(r.onboard || 0) - (r.hired || 0)} đang thử việc` : ''}
                      </div>
                    </td>
                    <td>
                      {r.deadline ? (
                        <div>
                          <div className="mono" style={{ fontSize: 12.5 }}>{fmtDate(r.deadline)}</div>
                          {dl && dl.text && (
                            <div style={{
                              fontSize: 11.5, fontWeight: dl.late ? 700 : 500,
                              color: dl.late ? 'var(--red-600)' : dl.soon ? 'var(--amber)' : 'var(--muted)',
                            }}>
                              {dl.text}
                            </div>
                          )}
                        </div>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td>{statusBadge(r)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        {r.state === 'submitted' && canApprove && (
                          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => quickApprove(r)}>
                            <Icon name="checkCircle" size={14} />Duyệt
                          </button>
                        )}
                        {r.state === 'recruiting' && canManageJd && r.jobId && (
                          <>
                            <button
                              className={r.published ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'}
                              style={!r.published ? { background: 'var(--green)', borderColor: 'var(--green)' } : undefined}
                              disabled={busy}
                              onClick={() => togglePublish(r, !r.published)}
                            >
                              {r.published ? 'Tạm tắt tin' : 'Bật đăng tuyển'}
                            </button>
                            {r.published && r.websiteUrl && <CopyLinkBtn url={r.websiteUrl} />}
                          </>
                        )}
                        {hasFunnel && onOpenCandidates && (
                          <button
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--red-700)' }}
                            onClick={() => onOpenCandidates(r.id)}
                            title="Mở danh sách ứng viên thuộc đợt tuyển này"
                          >
                            Ứng viên →
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setSel(r)}
                          title="Xem / chỉnh sửa phiếu yêu cầu"
                        >
                          Phiếu
                        </button>
                      </div>
                    </td>
                  </tr>,
                  isOpen && (
                    <tr key={`${r.id}-funnel`} style={{ background: 'var(--surface-2)' }}>
                      <td colSpan={6} style={{ padding: '14px 20px' }}>
                        <div className="between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>
                            Phễu tuyển dụng · {r.name} (bấm vào số để xem danh sách nhanh)
                          </div>
                          {onOpenCandidates && (
                            <button
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--red-700)', fontWeight: 700 }}
                              onClick={() => onOpenCandidates(r.id)}
                            >
                              Mở tab Ứng viên lọc theo đợt này →
                            </button>
                          )}
                        </div>
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))',
                          gap: 8,
                        }}>
                          {APPLICANT_GROUPS.map(([gKey, gLabel, statKey, tone]) => (
                            <button
                              key={gKey}
                              type="button"
                              title={GROUP_HINT[gKey]}
                              onClick={() => setPopup({ req: { ...r, stateLabel: stateLabels[r.state] }, group: gKey })}
                              className="card"
                              style={{
                                padding: '9px 10px', textAlign: 'center', cursor: 'pointer',
                                border: '1px solid var(--border)',
                              }}
                            >
                              <div className="mono" style={{ fontSize: 18, fontWeight: 800, color: GROUP_COLOR[tone] || 'var(--ink)' }}>
                                {r[statKey] || 0}
                              </div>
                              <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{gLabel}</div>
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <EmptyState>Chưa có đợt tuyển dụng nào khớp bộ lọc.</EmptyState>}
        <Pagination {...pg} />
      </div>

      {sel && (
        <RequestDrawer
          req={sel}
          meta={meta}
          isRecruiter={canCreate}
          canApprove={canApprove}
          canClose={canCloseReq}
          canPublish={canManageJd}
          onClose={() => setSel(null)}
          onChanged={(nd) => { applyRow(nd); load(); }}
        />
      )}
      {creating && (
        <RequestForm
          req={null}
          meta={meta}
          onClose={() => setCreating(false)}
          onSaved={(det) => { setCreating(false); applyRow(det); }}
        />
      )}
      {popup && (
        <ApplicantsModal
          req={popup.req}
          group={popup.group}
          onClose={() => setPopup(null)}
        />
      )}
    </div>
  );
}
