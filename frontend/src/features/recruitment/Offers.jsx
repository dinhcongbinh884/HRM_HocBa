/* Tab ④ "Offer & Nhận việc" — UX Redesign Option B.
   Rút từ 10 cột tràn ngang xuống 6 cột gọn + 3 sub-tab theo chặng:
   ① Đề xuất Offer · ② Gửi Offer & Nhận việc · ③ Thử việc & Bàn giao.
   Nội dung chi tiết Offer chính thức được chỉnh gọn trong Hồ sơ 360° (ApplicantDrawer). */
import { useState, useEffect } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import Pagination, { usePaged } from '../../components/Pagination';
import { fmtDate } from '../../utils/format';
import {
  fetchCvList, fetchMailTemplates, updateApplicant, approveOfferOrder,
  createEmployeeFromApplicant, moveToProbation, completeHandover,
} from '../../api/recruitment';
import MailSendModal from './MailSendModal';
import ApplicantDrawer from './ApplicantDrawer';
import { uiAlert, uiConfirm } from '../../utils/dialog';

const OFFER_STAGE_REFS = ['hb_stage_offer', 'hb_stage_onboarding', 'hb_stage_probation', 'hb_stage_hired'];
const inOfferScope = (r) => r.interviewResult === 'pass' || OFFER_STAGE_REFS.includes(r.stageRef);

const OO_KIND = { none: 'gray', submitted: 'amber', approved: 'green', returned: 'red' };

/* Phân loại chặng cho 3 sub-tab */
function offerBucket(r) {
  if (r.employeeId || r.stageRef === 'hb_stage_probation' || r.stageRef === 'hb_stage_hired') {
    return 'probation';
  }
  if (r.offerOrderState === 'approved' || ['hb_stage_offer', 'hb_stage_onboarding'].includes(r.stageRef)) {
    return 'send';
  }
  return 'proposal';
}

export default function Offers({ search, presetFilter, onSummaryRefresh }) {
  const [cv, setCv] = useState(null);
  const [tmpls, setTmpls] = useState(null);
  const [err, setErr] = useState(null);
  const [subTab, setSubTab] = useState('all'); // 'all' | 'proposal' | 'send' | 'probation'
  const [fJob, setFJob] = useState('all');
  const [mailFor, setMailFor] = useState(null);
  const [drawerFor, setDrawerFor] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setErr(null); setCv(null);
    fetchCvList().then(setCv).catch((e) => setErr(e.message));
  };
  useEffect(load, []);
  useEffect(() => { fetchMailTemplates().then(setTmpls).catch(() => setTmpls({ rows: [] })); }, []);

  useEffect(() => {
    if (!presetFilter) return;
    if (presetFilter.subTab) setSubTab(presetFilter.subTab);
  }, [presetFilter && presetFilter.nonce]);

  const applyRow = (det) => {
    setCv((p) => p && ({ ...p, rows: p.rows.map((x) => (x.id === det.id ? det : x)) }));
    if (onSummaryRefresh) onSummaryRefresh();
  };

  const saveField = async (id, patch) => {
    setBusyId(id);
    try { applyRow(await updateApplicant(id, patch)); }
    catch (e) { uiAlert(e.message || 'Không lưu được thay đổi.'); }
    finally { setBusyId(null); }
  };

  const quickApproveOO = async (r) => {
    if (!await uiConfirm(`Phê duyệt Đề xuất Offer cho "${r.name}"?`)) return;
    setBusyId(r.id);
    try {
      applyRow(await approveOfferOrder(r.id));
      uiAlert('Đã phê duyệt Đề xuất Offer.');
    } catch (e) { uiAlert(e.message || 'Không duyệt được Đề xuất Offer.'); }
    finally { setBusyId(null); }
  };

  const createEmployee = async (r) => {
    if (!await uiConfirm(`Tạo hồ sơ nhân viên cho "${r.name}"?\nBạn sẽ điền nốt CCCD / MST / BHXH ở module Nhân sự.`)) return;
    setBusyId(r.id);
    try {
      const res = await createEmployeeFromApplicant(r.id);
      if (res.created) { load(); if (onSummaryRefresh) onSummaryRefresh(); }
      uiAlert(res.created
        ? `Đã tạo hồ sơ nhân viên ${res.employeeCode ? `(${res.employeeCode}) ` : ''}cho ${res.employeeName}.`
        : (res.message || 'Ứng viên này đã có hồ sơ nhân viên.'));
    } catch (e) { uiAlert(e.message || 'Không tạo được hồ sơ nhân viên.'); }
    finally { setBusyId(null); }
  };

  const toProbation = async (r) => {
    setBusyId(r.id);
    try { applyRow(await moveToProbation(r.id)); }
    catch (e) { uiAlert(e.message || 'Không chuyển được bước Đang thử việc.'); }
    finally { setBusyId(null); }
  };

  const doHandover = async (r) => {
    if (!await uiConfirm(`Xác nhận hoàn tất bàn giao (Hired) cho "${r.name}" (nhóm CTV / Thỉnh giảng / Part-time / TTS)?`)) return;
    setBusyId(r.id);
    try {
      applyRow(await completeHandover(r.id));
      uiAlert('Đã hoàn tất bàn giao nhân sự và cập nhật chỉ tiêu tuyển.');
    } catch (e) { uiAlert(e.message || 'Không thể hoàn tất bàn giao.'); }
    finally { setBusyId(null); }
  };

  const pool = (cv ? cv.rows : [])
    .filter(inOfferScope)
    .filter((r) => {
      if (!search) return true;
      const q = search.toLowerCase();
      return [r.name, r.phone, r.email, r.jobName, r.requestCode].some((v) => (v || '').toLowerCase().includes(q));
    })
    .filter((r) => fJob === 'all' || r.jobName === fJob)
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  const filtered = pool.filter((r) => subTab === 'all' || offerBucket(r) === subTab);
  const pg = usePaged(filtered, [subTab, fJob, search]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!cv) return <LoadingState label="Đang tải danh sách Offer & Nhận việc…" />;

  const caps = cv.capabilities || {};
  const canManageOffer = 'canManageOffer' in caps ? !!caps.canManageOffer : !!cv.isRecruiter;
  const canCreateEmp = 'canCreateEmployee' in caps ? !!caps.canCreateEmployee : canManageOffer;
  const canApproveOO = !!caps.canApproveOfferOrder;
  const canSubmitOO = !!caps.canSubmitOfferOrder;

  const ooStateLabels = cv.offerOrderStateLabels || {};
  const ooEmpLabels = cv.offerOrderEmploymentTypeLabels || {};
  const offerStatusLabels = cv.offerStatusLabels || {};
  const onboardLabels = cv.onboardResultLabels || { arrived: 'Đã đến nhận việc', no_show: 'Không nhận việc' };

  const allPoolForJobs = (cv.rows || []).filter(inOfferScope);
  const jobOptions = [...new Set(allPoolForJobs.map((r) => r.jobName).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));

  const subTabs = [
    ['all',       'Tất cả',                  pool.length],
    ['proposal',  '① Đề xuất Offer',         pool.filter((r) => offerBucket(r) === 'proposal').length],
    ['send',      '② Gửi Offer & Nhận việc', pool.filter((r) => offerBucket(r) === 'send').length],
    ['probation', '③ Thử việc & Bàn giao',   pool.filter((r) => offerBucket(r) === 'probation').length],
  ];

  const renderStatus = (r) => {
    if (r.probationResult === 'failed') return <Badge kind="red" dot>Rớt thử việc</Badge>;
    if (r.stageRef === 'hb_stage_hired') return <Badge kind="green" dot>Đã bàn giao (Hired)</Badge>;
    if (r.employeeId) return <Badge kind="teal" dot>{r.employeeCode || 'Đã tạo NV'} · {r.stage || 'Thử việc'}</Badge>;
    if (r.onboardResult === 'no_show') return <Badge kind="red" dot>Không nhận việc</Badge>;
    if (r.onboardResult === 'arrived') return <Badge kind="green" dot>Đã đến nhận việc</Badge>;
    if (r.offerStatus) return <Badge kind="blue" dot>{offerStatusLabels[r.offerStatus] || r.offerStatus}</Badge>;
    return (
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
        <Badge kind={OO_KIND[r.offerOrderState] || 'gray'} dot>
          {ooStateLabels[r.offerOrderState] || 'Chưa tạo Đề xuất'}
        </Badge>
        {r.offerOrderFlags?.overBudget && <Badge kind="red">Vượt khung</Badge>}
      </div>
    );
  };

  return (
    <div>
      <div className="filterbar" style={{ alignItems: 'center' }}>
        {subTabs.map(([k, lbl, ct]) => (
          <button key={k} className={'chip' + (subTab === k ? ' active' : '')} onClick={() => setSubTab(k)}>
            {lbl} <span className="ct">{ct}</span>
          </button>
        ))}

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          {jobOptions.length > 1 && (
            <select className="sel" value={fJob} onChange={(e) => setFJob(e.target.value)}>
              <option value="all">Mọi vị trí</option>
              {jobOptions.map((j) => <option key={j}>{j}</option>)}
            </select>
          )}
        </div>
      </div>

      <div className="card">
        <div className="tbl-wrap tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Ứng viên</th>
                <th>Vị trí · Loại hình</th>
                <th>Mức lương đề xuất</th>
                <th>Trạng thái Offer</th>
                <th>Ngày &amp; Kết quả nhận việc</th>
                <th style={{ textAlign: 'right' }}>Hành động chính</th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((r) => {
                const busy = busyId === r.id;
                const isNonProb = ['teacher_parttime', 'office_ctv', 'intern'].includes(r.offerOrderEmploymentType)
                  || ['ctv', 'parttime', 'intern', 'advisor'].includes(r.employeeStatus);
                return (
                  <tr key={r.id} onClick={() => setDrawerFor(r)} style={{ cursor: 'pointer' }}>
                    <td>
                      <div className="nm">{r.name || '—'}</div>
                      <div className="id">{[r.phone, r.email].filter(Boolean).join(' · ') || '—'}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{r.jobName || '—'}</div>
                      <div className="id">{ooEmpLabels[r.offerOrderEmploymentType] || 'Toàn thời gian'}</div>
                    </td>
                    <td>
                      {r.offerOrderSalary > 0 ? (
                        <div className="mono" style={{ fontWeight: 700, fontSize: 13 }}>
                          {Number(r.offerOrderSalary).toLocaleString('vi-VN')}đ
                        </div>
                      ) : <span className="muted">—</span>}
                      {r.offerContent && (
                        <div className="id" style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.offerContent}>
                          {r.offerContent}
                        </div>
                      )}
                    </td>
                    <td>{renderStatus(r)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="mono" style={{ fontSize: 12.5 }}>
                          {r.startDate ? fmtDate(r.startDate) : (r.offerOrderStartDate ? `DK: ${fmtDate(r.offerOrderStartDate)}` : 'Chưa chốt ngày')}
                        </span>
                        {canManageOffer && !r.employeeId && r.offerOrderState === 'approved' && (
                          <select
                            className="sel"
                            value={r.onboardResult || ''}
                            disabled={busy}
                            onChange={(e) => saveField(r.id, { onboardResult: e.target.value })}
                            style={{ fontSize: 12, padding: '3px 7px', maxWidth: 152 }}
                          >
                            <option value="">— Kết quả nhận việc —</option>
                            {Object.entries(onboardLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </select>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        {r.offerOrderState === 'submitted' && canApproveOO && (
                          <button className="btn btn-primary btn-sm" disabled={busy}
                            style={{ background: 'var(--green)', borderColor: 'var(--green)' }}
                            onClick={() => quickApproveOO(r)}>
                            <Icon name="checkCircle" size={14} />Duyệt Offer
                          </button>
                        )}
                        {(r.offerOrderState === 'none' || r.offerOrderState === 'returned') && canSubmitOO && (
                          <button className="btn btn-primary btn-sm" onClick={() => setDrawerFor(r)}>
                            {r.offerOrderState === 'returned' ? 'Sửa & Gửi lại ĐX' : '+ Tạo Đề xuất'}
                          </button>
                        )}
                        {r.offerOrderState === 'approved' && !r.employeeId && tmpls && tmpls.canSend && (
                          <button className="btn btn-primary btn-sm" onClick={() => setMailFor(r)}>
                            <Icon name="mail" size={14} />Gửi mail
                          </button>
                        )}
                        {!r.employeeId && r.onboardResult === 'arrived' && canCreateEmp && (
                          <button className="btn btn-soft btn-sm" disabled={busy} onClick={() => createEmployee(r)}>
                            <Icon name="user" size={14} />{busy ? '…' : 'Tạo hồ sơ NV'}
                          </button>
                        )}
                        {r.employeeId && canCreateEmp && r.stageRef === 'hb_stage_onboarding' && !isNonProb && (
                          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => toProbation(r)}>
                            Sang thử việc
                          </button>
                        )}
                        {r.employeeId && canCreateEmp && isNonProb && r.stageRef !== 'hb_stage_hired' && (
                          <button className="btn btn-soft btn-sm" disabled={busy} onClick={() => doHandover(r)}>
                            Hoàn tất bàn giao
                          </button>
                        )}
                        <button className="btn btn-ghost btn-sm" onClick={() => setDrawerFor(r)}>
                          Chi tiết
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <EmptyState>Không có ứng viên nào ở chặng này.</EmptyState>
        )}
        <Pagination {...pg} />
      </div>

      {mailFor && (
        <MailSendModal applicant={mailFor} templates={(tmpls && tmpls.rows) || []}
          onSent={() => { load(); if (onSummaryRefresh) onSummaryRefresh(); }}
          onClose={() => setMailFor(null)} />
      )}
      {drawerFor && (
        <ApplicantDrawer
          app={drawerFor}
          meta={cv}
          isRecruiter={canManageOffer}
          initialTab="process"
          onClose={() => setDrawerFor(null)}
          onChanged={applyRow}
        />
      )}
    </div>
  );
}
