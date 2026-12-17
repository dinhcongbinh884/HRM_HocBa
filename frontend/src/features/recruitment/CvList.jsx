/* Tab ② "Ứng viên & Lọc CV" — UX Redesign Option B.
   - Tách riêng chip Trùng CV vs Blacklist + chip Quá hạn SLA.
   - Thêm bộ lọc theo Đợt tuyển (hỗ trợ nhảy thẳng từ tab Đợt tuyển dụng).
   - Bảng gọn 6 cột (Sơ lọc HR · Duyệt CV · Bước hiện tại + SLA · CV); chấm PV tập trung ở tab ③ Phỏng vấn.
   - Bấm dòng mở Hồ sơ ứng viên 360° (ApplicantDrawer). */
import { useState, useEffect, useRef } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import Pagination, { usePaged } from '../../components/Pagination';
import { fetchCvList, changeStage, updateApplicant } from '../../api/recruitment';
import { CV_RESULT_KIND } from './util';
import ApplicantDrawer from './ApplicantDrawer';
import ApplicantForm from './ApplicantForm';
import { uiAlert } from '../../utils/dialog';

const buildFilters = (cvLabels = {}, caps = {}) => [
  ['all', 'Tất cả', null],
  ...(caps.canScreenCv ? [['wait_screen', 'Chờ sơ lọc HR', (r) => (r.hrScreenResult || 'pending') === 'pending' && !r.isBlacklisted]] : []),
  ['wait_review', 'Chờ duyệt CV', (r) => r.hrScreenResult === 'pass' && !r.cvResult && !r.isBlacklisted],
  ['dup', 'Trùng CV', (r) => (r.duplicateCount || 0) > 0],
  ['blacklist', 'Blacklist', (r) => r.isBlacklisted || r.matchedBlacklist],
  ['sla', 'Quá hạn SLA', (r) => r.slaOverdue && r.interviewResult !== 'fail'],
  ...Object.entries(cvLabels).map(
    ([k, l]) => [`cv_${k}`, `${l} CV`, (r) => r.cvResult === k]),
];

const CARD_TONE = {
  pass:      { bd: 'var(--green)',   bg: 'var(--green-bg)' },
  fail:      { bd: 'var(--red-600)', bg: 'var(--red-50)' },
  potential: { bd: 'var(--red-600)', bg: 'var(--red-50)' },
};
const TONE_PENDING = { bd: 'var(--amber)', bg: 'var(--amber-bg)' };
const cardTone = (r) => CARD_TONE[r.interviewResult]
  || (r.cvResult === 'fail' ? CARD_TONE.fail : TONE_PENDING);

export default function CvList({ search, focus, presetFilter, onSummaryRefresh, onJumpToInterview }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [cvFilter, setCvFilter] = useState('all');
  const [reqFilter, setReqFilter] = useState('all');
  const [vmode, setVmode] = useState(() => localStorage.getItem('hocba_cv_vmode') || 'table');
  const [sel, setSel] = useState(null);
  const [creating, setCreating] = useState(false);
  const handledFocus = useRef(null);

  const load = () => {
    setErr(null); setData(null);
    fetchCvList().then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, []);

  // Nhận preset filter từ Action Queue hoặc nút "Ứng viên ->" bên tab Đợt tuyển dụng
  useEffect(() => {
    if (!presetFilter) return;
    if ('filter' in presetFilter) setCvFilter(presetFilter.filter || 'all');
    if ('requestId' in presetFilter) setReqFilter(presetFilter.requestId || 'all');
  }, [presetFilter && presetFilter.nonce]);

  // Bấm thông báo ở chuông -> mở Hồ sơ 360° đúng ứng viên
  useEffect(() => {
    if (!focus || !focus.requestId || !data) return;
    if (handledFocus.current === focus.nonce) return;
    const row = data.rows.find((r) => r.id === focus.requestId);
    if (!row) return;
    handledFocus.current = focus.nonce;
    setCvFilter('all');
    setReqFilter('all');
    setSel(row);
  }, [focus, data]);

  const setView = (m) => { setVmode(m); localStorage.setItem('hocba_cv_vmode', m); };

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải danh sách ứng viên…" />;

  const {
    rows, hrScreenLabels = {}, cvResultLabels, callStatusLabels, attendanceLabels,
    interviewResultLabels, offerOrderStateLabels = {}, offerOrderEmploymentTypeLabels = {},
    offerOrderLevelLabels = {}, offerStatusLabels = {}, onboardResultLabels = {},
    probationResultLabels = {}, stages, jobs, requests = [], isRecruiter, capabilities = {},
  } = data;

  const meta = {
    stages, jobs, requests, hrScreenLabels, cvResultLabels, callStatusLabels,
    attendanceLabels, interviewResultLabels, offerOrderStateLabels,
    offerOrderEmploymentTypeLabels, offerOrderLevelLabels, offerStatusLabels,
    onboardResultLabels, probationResultLabels, capabilities,
  };
  const canUploadCv = 'canUploadCv' in capabilities ? !!capabilities.canUploadCv : !!isRecruiter;
  const canChangeStage = 'canChangeStage' in capabilities ? !!capabilities.canChangeStage : !!isRecruiter;

  const applyRow = (det) => {
    setData((p) => {
      if (!p) return p;
      const exists = p.rows.some((r) => r.id === det.id);
      return { ...p, rows: exists ? p.rows.map((r) => (r.id === det.id ? det : r)) : [det, ...p.rows] };
    });
    if (onSummaryRefresh) onSummaryRefresh();
  };

  // Danh sách đợt tuyển cho dropdown lọc (gom cả phiếu đang mở + mã phiếu có trong rows)
  const reqOptionMap = new Map();
  for (const q of requests) {
    reqOptionMap.set(String(q.id), `${q.code} · ${q.jobTitle}`);
  }
  for (const r of rows) {
    if (r.requestId && !reqOptionMap.has(String(r.requestId))) {
      reqOptionMap.set(String(r.requestId), `${r.requestCode || `#${r.requestId}`} · ${r.jobName || ''}`);
    }
  }
  const reqOptions = [...reqOptionMap.entries()];

  const matchSearch = (r) => {
    if (reqFilter !== 'all' && String(r.requestId || '') !== String(reqFilter)) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return [r.name, r.phone, r.email, r.jobName, r.ctv, r.requestCode]
      .some((v) => (v || '').toLowerCase().includes(q));
  };
  const filters = buildFilters(cvResultLabels, capabilities);
  const matchCv = (r) => {
    const f = filters.find(([k]) => k === cvFilter);
    return !f || !f[2] || f[2](r);
  };
  const searched = rows.filter(matchSearch);
  const filtered = searched.filter(matchCv);

  return (
    <div>
      <div className="filterbar" style={{ alignItems: 'center' }}>
        {filters.map(([k, l, pred]) => {
          const ct = pred ? searched.filter(pred).length : searched.length;
          if (k !== 'all' && k !== 'wait_screen' && k !== 'wait_review' && ct === 0 && cvFilter !== k) return null;
          return (
            <button key={k} className={'chip' + (cvFilter === k ? ' active' : '')} onClick={() => setCvFilter(k)}>
              {l} <span className="ct">{ct}</span>
            </button>
          );
        })}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap' }}>
          {reqOptions.length > 0 && (
            <select className="sel" value={reqFilter} onChange={(e) => setReqFilter(e.target.value)} style={{ maxWidth: 230 }}>
              <option value="all">Mọi đợt tuyển</option>
              {reqOptions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          )}
          {canUploadCv && (
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />Thêm CV
            </button>
          )}
          <div className="seg">
            <button className={vmode === 'table' ? 'active' : ''} onClick={() => setView('table')}>Danh sách</button>
            <button className={vmode === 'kanban' ? 'active' : ''} onClick={() => setView('kanban')}>Kanban</button>
          </div>
        </div>
      </div>

      {vmode === 'table' ? (
        <TableView
          rows={filtered}
          resetKey={`${search}|${cvFilter}|${reqFilter}`}
          meta={meta}
          isRecruiter={isRecruiter}
          caps={capabilities}
          onOpen={setSel}
          onSaved={applyRow}
        />
      ) : (
        <KanbanView
          rows={filtered}
          stages={stages}
          isRecruiter={canChangeStage}
          onOpen={setSel}
          onMoved={applyRow}
          onError={load}
        />
      )}

      {sel && (
        <ApplicantDrawer
          app={sel}
          meta={meta}
          isRecruiter={isRecruiter}
          onClose={() => setSel(null)}
          onChanged={applyRow}
          onJumpToInterview={onJumpToInterview}
        />
      )}
      {creating && (
        <ApplicantForm
          app={null}
          meta={meta}
          onClose={() => setCreating(false)}
          onSaved={(det) => { setCreating(false); applyRow(det); }}
        />
      )}
    </div>
  );
}

function ResultBadge({ k, label }) {
  return k ? <Badge kind={CV_RESULT_KIND[k] || 'gray'}>{label}</Badge> : <span className="muted">—</span>;
}

function CvFileCell({ row }) {
  if (row.cvFileUrl) {
    return (
      <a href={row.cvFileUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
        style={{ color: 'var(--red-700)', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
        title={row.cvFileName}>
        <Icon name="file" size={14} />Xem PDF
      </a>
    );
  }
  if (row.cvLink && /^https?:\/\//i.test(row.cvLink)) {
    return (
      <a href={row.cvLink} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
        style={{ color: 'var(--red-700)', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <Icon name="file" size={14} />Xem CV
      </a>
    );
  }
  if (row.cvLink) {
    return <span className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }} title={row.cvLink}>
      <Icon name="file" size={14} className="faint" />{row.cvLink}
    </span>;
  }
  return <span className="muted">—</span>;
}

const cellStyle = {
  padding: '6px 9px', borderRadius: 8, border: '1px solid var(--border-strong)',
  background: '#fff', fontSize: 12.5, color: 'var(--ink)', outline: 'none', fontFamily: 'inherit',
};

function TableView({ rows, resetKey, meta, isRecruiter, caps = {}, onOpen, onSaved }) {
  const [savingId, setSavingId] = useState(null);
  const { hrScreenLabels = {}, cvResultLabels = {} } = meta || {};
  const canScreenCv = 'canScreenCv' in caps ? !!caps.canScreenCv : !!isRecruiter;
  const canReviewCv = 'canReviewCv' in caps ? !!caps.canReviewCv : !!isRecruiter;
  const pg = usePaged(rows, [resetKey]);

  const saveField = async (id, patch) => {
    setSavingId(id);
    try {
      onSaved(await updateApplicant(id, patch));
    } catch (e) {
      uiAlert(e.message || 'Không lưu được thay đổi.');
    } finally { setSavingId(null); }
  };

  return (
    <div className="card">
      <div className="tbl-wrap tbl-scroll">
        <table className="tbl">
          <thead>
            <tr>
              <th>Ứng viên</th>
              <th>Đợt tuyển / Vị trí</th>
              <th>Sơ lọc HR</th>
              <th>Duyệt CV</th>
              <th>Bước hiện tại</th>
              <th>CV</th>
              <th style={{ textAlign: 'right' }}>Hồ sơ</th>
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((r) => {
              const busy = savingId === r.id;
              const op = busy ? 0.6 : 1;
              const isBl = r.isBlacklisted || r.matchedBlacklist;
              const showSla = r.slaOverdue && r.interviewResult !== 'fail';
              return (
                <tr key={r.id} onClick={() => onOpen(r)} style={{ cursor: 'pointer' }}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="nm">{r.name || '—'}</span>
                      {isBl && <Badge kind="red" dot>Blacklist</Badge>}
                      {(r.duplicateCount || 0) > 0 && <Badge kind="amber">Trùng {r.duplicateCount}</Badge>}
                    </div>
                    <div className="id">{[r.phone, r.email].filter(Boolean).join(' · ') || '—'}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{r.jobName || '—'}</div>
                    {r.requestCode && <div className="id mono">{r.requestCode}</div>}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {canScreenCv ? (
                      <select value={r.hrScreenResult || 'pending'} disabled={busy}
                        onChange={(e) => saveField(r.id, { hrScreenResult: e.target.value })}
                        style={{ ...cellStyle, width: 122, opacity: op }}>
                        {Object.entries(hrScreenLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    ) : (
                      <Badge kind={r.hrScreenResult === 'pass' ? 'green' : r.hrScreenResult === 'fail' ? 'red' : 'gray'}>
                        {hrScreenLabels[r.hrScreenResult] || 'Chờ sơ lọc'}
                      </Badge>
                    )}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {canReviewCv ? (
                      <select value={r.cvResult || ''} disabled={busy}
                        onChange={(e) => saveField(r.id, { cvResult: e.target.value })}
                        style={{ ...cellStyle, width: 128, opacity: op }}>
                        <option value="">— Chưa duyệt —</option>
                        {Object.entries(cvResultLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    ) : (
                      <ResultBadge k={r.cvResult} label={cvResultLabels[r.cvResult]} />
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                      {r.stage ? <Badge kind="violet">{r.stage}</Badge> : <span className="muted">—</span>}
                      {showSla && <Badge kind="red" dot>Quá hạn {r.daysInStage - r.slaDays}d</Badge>}
                    </div>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}><CvFileCell row={r} /></td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" style={{ color: 'var(--red-700)', fontWeight: 700 }}
                      onClick={(e) => { e.stopPropagation(); onOpen(r); }}>
                      Mở 360° →
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <EmptyState>Không tìm thấy ứng viên phù hợp.</EmptyState>}
      <Pagination {...pg} />
    </div>
  );
}

function KanbanView({ rows, stages, isRecruiter, onOpen, onMoved, onError }) {
  const [dragId, setDragId] = useState(null);
  const [overStage, setOverStage] = useState(null);

  const drop = async (stageId) => {
    setOverStage(null);
    const id = dragId; setDragId(null);
    if (!id) return;
    const row = rows.find((r) => r.id === id);
    if (!row || row.stageId === stageId) return;
    const stage = stages.find((s) => s.id === stageId);
    onMoved({ ...row, stageId, stage: stage ? stage.name : row.stage });
    try {
      const det = await changeStage(id, stageId);
      onMoved(det);
    } catch (e) {
      uiAlert(e.message || 'Không chuyển được bước cho ứng viên này.');
      onError();
    }
  };

  return (
    <>
      <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 8 }}>
        {stages.map((s) => {
          const col = rows.filter((r) => r.stageId === s.id);
          const isOver = overStage === s.id;
          return (
            <div key={s.id}
              onDragOver={isRecruiter ? (e) => { e.preventDefault(); setOverStage(s.id); } : undefined}
              onDragLeave={() => setOverStage((p) => (p === s.id ? null : p))}
              onDrop={isRecruiter ? () => drop(s.id) : undefined}
              style={{
                minWidth: 248, width: 248, flexShrink: 0, background: 'var(--surface-2)',
                border: '1px solid ' + (isOver ? 'var(--red-600)' : 'var(--border)'),
                borderRadius: 12, padding: 10, transition: 'border-color .12s',
              }}>
              <div className="between" style={{ marginBottom: 8, padding: '2px 4px' }}>
                <span style={{ fontWeight: 700, fontSize: 12.5 }}>{s.name}</span>
                <span className="badge badge-gray">{col.length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 40 }}>
                {col.map((r) => {
                  const tone = cardTone(r);
                  const showSla = r.slaOverdue && r.interviewResult !== 'fail';
                  return (
                    <div key={r.id}
                      draggable={isRecruiter}
                      onDragStart={() => setDragId(r.id)}
                      onDragEnd={() => setDragId(null)}
                      onClick={() => onOpen(r)}
                      className="card"
                      style={{
                        padding: 11, cursor: isRecruiter ? 'grab' : 'pointer',
                        opacity: dragId === r.id ? 0.5 : 1,
                        background: tone.bg, borderLeft: '3px solid ' + tone.bd,
                      }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{r.name || '—'}</div>
                      <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{r.jobName || ''}</div>
                      {showSla && (
                        <div style={{ marginTop: 6 }}>
                          <Badge kind="red" dot>Quá hạn {r.daysInStage - r.slaDays} ngày</Badge>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <ColorLegend />
    </>
  );
}

const LEGEND = [
  [CARD_TONE.pass, 'Đã Pass PV', 'gồm cả Offer, Nhận việc, Đã tuyển'],
  [TONE_PENDING,   'Đang chạy', 'chưa có kết quả lọc CV / PV'],
  [CARD_TONE.fail, 'Fail / Tiềm năng', 'không đi tiếp lần này'],
];

function ColorLegend() {
  return (
    <div className="card" style={{ padding: '10px 12px', marginTop: 10 }}>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: 12 }}>Chú thích màu</span>
        {LEGEND.map(([tone, label, hint]) => (
          <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <span style={{
              width: 22, height: 14, borderRadius: 4, flexShrink: 0,
              background: tone.bg, borderLeft: '3px solid ' + tone.bd,
            }} />
            <span style={{ fontSize: 12 }}>{label}</span>
            <span className="muted" style={{ fontSize: 11.5 }}>· {hint}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
