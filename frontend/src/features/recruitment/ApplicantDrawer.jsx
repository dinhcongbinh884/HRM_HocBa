/* Hồ sơ ứng viên 360° (Unified Candidate Drawer — UX Redesign Option B).
   Gồm: Stepper 6 chặng, thẻ Bước tiếp theo (Next Best Action) theo vai trò,
   và 3 sub-tab gọn: Tổng quan & CV · Quy trình & Offer · Nhật ký (Audit). */
import { useState, useEffect } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import Modal from '../../components/Modal';
import { EmptyState } from '../../components/states';
import { fmtDate } from '../../utils/format';
import {
  fetchApplicant, updateApplicant, toggleBlacklist,
  submitOfferOrder, approveOfferOrder, returnOfferOrder,
} from '../../api/recruitment';
import { CV_RESULT_KIND, CALL_STATUS_KIND, ATTENDANCE_KIND, INTERVIEW_RESULT_KIND } from './util';
import ApplicantForm from './ApplicantForm';
import { uiAlert, uiConfirm, uiPrompt } from '../../utils/dialog';

const OO_STATE_KIND = {
  none: 'gray',
  submitted: 'amber',
  approved: 'green',
  returned: 'red',
};

const STEPS = [
  'Tiếp nhận',
  'Sơ lọc & Duyệt',
  'Phỏng vấn',
  'ĐX Offer',
  'Gửi Offer',
  'Thử việc',
];

function computeStepIndex(d) {
  if (!d) return 0;
  if (d.stageRef === 'hb_stage_hired') return 6;
  if (d.stageRef === 'hb_stage_probation' || d.employeeId || d.onboardResult === 'arrived') return 5;
  if (d.stageRef === 'hb_stage_offer' || d.stageRef === 'hb_stage_onboarding' || d.offerOrderState === 'approved') return 4;
  if (d.interviewResult === 'pass' || (d.offerOrderState && d.offerOrderState !== 'none')) return 3;
  if (d.cvResult === 'pass' || d.interviewDate || ['hb_stage_schedule', 'hb_stage_invite', 'hb_stage_interview', 'hb_stage_result'].includes(d.stageRef)) return 2;
  if (d.hrScreenResult && d.hrScreenResult !== 'pending') return 1;
  return 1;
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

const inpStyle = {
  width: '100%', padding: '7px 10px', borderRadius: 8,
  border: '1px solid var(--border-strong)', background: '#fff',
  fontSize: 13, color: 'var(--ink)', outline: 'none', fontFamily: 'inherit',
};

export default function ApplicantDrawer({
  app, meta, isRecruiter, initialTab = 'overview', onClose, onChanged, onJumpToInterview,
}) {
  const [det, setDet] = useState(null);
  const [derr, setDerr] = useState(null);
  const [subTab, setSubTab] = useState(initialTab);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ooForm, setOoForm] = useState(null);
  const [offerForm, setOfferForm] = useState(null);

  const syncForms = (res) => {
    setOoForm({
      offerOrderJobTitle: res.offerOrderJobTitle || res.jobName || '',
      offerOrderLevel: res.offerOrderLevel || '',
      offerOrderEmploymentType: res.offerOrderEmploymentType || 'fulltime',
      offerOrderSalary: res.offerOrderSalary || '',
      offerOrderSalaryDetail: res.offerOrderSalaryDetail || '',
      offerOrderProbationMonths: res.offerOrderProbationMonths ?? 2,
      offerOrderStartDate: res.offerOrderStartDate ? res.offerOrderStartDate.slice(0, 10) : '',
      offerOrderNote: res.offerOrderNote || '',
    });
    setOfferForm({
      offerContent: res.offerContent || '',
      offerStatus: res.offerStatus || '',
      startDate: res.startDate ? res.startDate.slice(0, 10) : '',
      onboardResult: res.onboardResult || '',
      offerNote: res.offerNote || '',
    });
  };

  useEffect(() => {
    fetchApplicant(app.id).then((res) => {
      setDet(res);
      syncForms(res);
    }).catch((e) => setDerr(e.message));
  }, [app.id]);

  const d = det || app;
  const caps = (meta && meta.capabilities) || {};
  const canUploadCv = 'canUploadCv' in caps ? !!caps.canUploadCv : !!isRecruiter;
  const canScreenCv = 'canScreenCv' in caps ? !!caps.canScreenCv : !!isRecruiter;
  const canReviewCv = 'canReviewCv' in caps ? !!caps.canReviewCv : !!isRecruiter;
  const canEval = 'canEvaluateInterview' in caps ? !!caps.canEvaluateInterview : !!isRecruiter;
  const canBlacklist = !!caps.canBlacklist;
  const canSubmitOO = !!caps.canSubmitOfferOrder;
  const canApproveOO = !!caps.canApproveOfferOrder;
  const canReturnOO = !!caps.canReturnOfferOrder;
  const canManageOffer = 'canManageOffer' in caps ? !!caps.canManageOffer : !!isRecruiter;

  const hrScreenLbl = (meta?.hrScreenLabels || {})[d.hrScreenResult] || '';
  const cvLbl = d.cvResult ? (meta?.cvResultLabels || {})[d.cvResult] : '';
  const callLbl = d.callStatus ? (meta?.callStatusLabels || {})[d.callStatus] : '';
  const attLbl = d.attendanceStatus ? (meta?.attendanceLabels?.[d.attendanceStatus] || '') : '';
  const resLbl = d.interviewResult ? (meta?.interviewResultLabels?.[d.interviewResult] || '') : '';
  const ooStateLbl = (meta?.offerOrderStateLabels || {})[d.offerOrderState] || 'Chưa tạo';
  const ooEmpLabels = meta?.offerOrderEmploymentTypeLabels || {};
  const ooLvlLabels = meta?.offerOrderLevelLabels || {};
  const offerStatusLabels = meta?.offerStatusLabels || {};
  const onboardLabels = meta?.onboardResultLabels || { arrived: 'Đã đến nhận việc', no_show: 'Không nhận việc' };

  const showOfferOrder = d.interviewResult === 'pass' || (d.offerOrderState && d.offerOrderState !== 'none');
  const ooLocked = d.offerOrderState === 'submitted' || d.offerOrderState === 'approved';
  const ooFlags = d.offerOrderFlags || {};
  const stepIndex = computeStepIndex(d);

  const applyUpdated = (nd) => {
    setDet(nd);
    syncForms(nd);
    onChanged && onChanged(nd);
  };

  const quickUpdate = async (patch, successMsg) => {
    setBusy(true);
    try {
      const nd = await updateApplicant(d.id, patch);
      applyUpdated(nd);
      if (successMsg) uiAlert(successMsg);
    } catch (e) {
      uiAlert(e.message || 'Không cập nhật được.');
    } finally { setBusy(false); }
  };

  const handleBlacklist = async () => {
    if (d.isBlacklisted) {
      if (!await uiConfirm(`Gỡ "${d.name}" khỏi Danh sách đen (Blacklist)?`)) return;
      setBusy(true);
      try { applyUpdated(await toggleBlacklist(d.id, false, '')); }
      catch (e) { uiAlert(e.message || 'Không gỡ được Blacklist.'); }
      finally { setBusy(false); }
    } else {
      const reason = await uiPrompt('Nhập lý do đưa ứng viên vào Danh sách đen (bắt buộc):');
      if (reason === null) return;
      if (!reason.trim()) { uiAlert('Cần nhập lý do Blacklist.'); return; }
      setBusy(true);
      try { applyUpdated(await toggleBlacklist(d.id, true, reason.trim())); }
      catch (e) { uiAlert(e.message || 'Không gắn được Blacklist.'); }
      finally { setBusy(false); }
    }
  };

  const handleSubmitOO = async () => {
    if (!ooForm) return;
    setBusy(true);
    try {
      const nd = await submitOfferOrder(d.id, {
        ...ooForm,
        offerOrderSalary: Number(ooForm.offerOrderSalary) || 0,
        offerOrderProbationMonths: Number(ooForm.offerOrderProbationMonths) || 0,
      });
      applyUpdated(nd);
      uiAlert(nd.offerOrderState === 'approved'
        ? 'Đề xuất Offer đúng khung lương đã duyệt — đã chuyển thẳng sang HR User triển khai.'
        : 'Đã gửi Đề xuất Offer — đang chờ HR Manager phê duyệt.');
    } catch (e) {
      uiAlert(e.message || 'Không gửi được Đề xuất Offer.');
    } finally { setBusy(false); }
  };

  const handleApproveOO = async () => {
    if (!await uiConfirm(`Phê duyệt Đề xuất Offer cho "${d.name}" và chuyển sang HR User gửi Thư mời nhận việc?`)) return;
    setBusy(true);
    try {
      applyUpdated(await approveOfferOrder(d.id));
      uiAlert('Đã phê duyệt Đề xuất Offer.');
    } catch (e) { uiAlert(e.message || 'Không duyệt được Đề xuất Offer.'); }
    finally { setBusy(false); }
  };

  const handleReturnOO = async () => {
    const reason = await uiPrompt('Nhập lý do trả lại Đề xuất Offer để Trưởng phòng điều chỉnh:');
    if (reason === null) return;
    if (!reason.trim()) { uiAlert('Vui lòng nhập lý do trả lại.'); return; }
    setBusy(true);
    try {
      applyUpdated(await returnOfferOrder(d.id, reason.trim()));
      uiAlert('Đã trả lại Đề xuất Offer.');
    } catch (e) { uiAlert(e.message || 'Không trả lại được Đề xuất Offer.'); }
    finally { setBusy(false); }
  };

  const saveOfficialOffer = async () => {
    if (!offerForm) return;
    await quickUpdate(offerForm, 'Đã lưu thông tin Offer chính thức & Nhận việc.');
  };

  // Thẻ Bước tiếp theo (Next Best Action) theo trạng thái hiện tại + quyền user
  const renderNextAction = () => {
    if (d.isBlacklisted) {
      return (
        <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--red-50)', border: '1px solid #fecaca', borderRadius: 11, fontSize: 12.5, color: 'var(--red-700)' }}>
          <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <b>🚫 Ứng viên đang thuộc Danh sách đen (Blacklist)</b>
              <div style={{ marginTop: 3 }}>
                Lý do: <b>{d.blacklistReason || '—'}</b>
                {d.blacklistedBy ? ` · ${d.blacklistedBy}` : ''}
                {d.blacklistedAt ? ` · ${fmtDateTime(d.blacklistedAt)}` : ''}
              </div>
            </div>
            {canBlacklist && (
              <button className="btn btn-ghost btn-sm" disabled={busy} style={{ color: 'var(--green)' }} onClick={handleBlacklist}>
                Gỡ Blacklist
              </button>
            )}
          </div>
        </div>
      );
    }

    if ((d.hrScreenResult || 'pending') === 'pending' && canScreenCv) {
      return (
        <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--red-50)', border: '1px solid var(--red-100)', borderRadius: 11 }}>
          <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Bước tiếp theo: Sơ lọc CV cấp độ 1 (HR)</div>
              <div className="muted" style={{ fontSize: 12 }}>Kiểm tra hồ sơ hợp lệ rồi chuyển sang Trưởng phòng duyệt.</div>
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => quickUpdate({ hrScreenResult: 'pass' })}>
                <Icon name="check" size={14} />Đạt sơ lọc → Chuyển TP
              </button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => quickUpdate({ hrScreenResult: 'fail' })}>
                Loại
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (d.hrScreenResult === 'pass' && !d.cvResult && canReviewCv) {
      return (
        <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--red-50)', border: '1px solid var(--red-100)', borderRadius: 11 }}>
          <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Bước tiếp theo: Duyệt CV</div>
              <div className="muted" style={{ fontSize: 12 }}>Đánh giá chuyên môn CV để chuyển sang xếp lịch phỏng vấn.</div>
            </div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => quickUpdate({ cvResult: 'pass' })}>
                <Icon name="check" size={14} />Duyệt đạt (Vào PV)
              </button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => quickUpdate({ cvResult: 'potential' })}>
                Tiềm năng
              </button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => quickUpdate({ cvResult: 'fail' })}>
                Không đạt
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (d.cvResult === 'pass' && !d.interviewDate && !d.interviewResult && onJumpToInterview) {
      return (
        <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--blue-bg)', border: '1px solid #bfdbfe', borderRadius: 11 }}>
          <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Bước tiếp theo: Xếp lịch phỏng vấn</div>
              <div className="muted" style={{ fontSize: 12 }}>Ứng viên đã Duyệt CV Đạt — sẵn sàng xếp vào khung giờ trống.</div>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => { onClose && onClose(); onJumpToInterview(); }}>
              <Icon name="calendar" size={14} />Sang tab Phỏng vấn xếp lịch
            </button>
          </div>
        </div>
      );
    }

    if ((d.interviewDate || d.attendanceStatus) && !d.interviewResult && canEval) {
      return (
        <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--amber-bg)', border: '1px solid #fde68a', borderRadius: 11 }}>
          <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Bước tiếp theo: Chấm kết quả phỏng vấn</div>
              <div className="muted" style={{ fontSize: 12 }}>
                Lịch PV: {d.interviewDate ? fmtDate(d.interviewDate) : '—'} {d.interviewTime || ''} · {d.interviewer || '—'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => quickUpdate({ interviewResult: 'pass' })}>
                <Icon name="check" size={14} />Đạt PV
              </button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => quickUpdate({ interviewResult: 'potential' })}>
                Tiềm năng
              </button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => quickUpdate({ interviewResult: 'fail' })}>
                Không đạt
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (d.offerOrderState === 'submitted' && canApproveOO) {
      return (
        <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--amber-bg)', border: '1px solid #fde68a', borderRadius: 11 }}>
          <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Bước tiếp theo: Phê duyệt Đề xuất Offer</div>
              <div className="muted" style={{ fontSize: 12 }}>
                Mức đề xuất: <b>{d.offerOrderSalary ? `${Number(d.offerOrderSalary).toLocaleString('vi-VN')}đ` : '—'}</b>
                {ooFlags.overBudget ? ' · ⚠ Vượt trần khung lương' : ''}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 7 }}>
              <button className="btn btn-primary btn-sm" disabled={busy} style={{ background: 'var(--green)', borderColor: 'var(--green)' }} onClick={handleApproveOO}>
                <Icon name="checkCircle" size={14} />Duyệt Offer
              </button>
              <button className="btn btn-ghost btn-sm" disabled={busy} style={{ color: 'var(--red-700)' }} onClick={handleReturnOO}>
                Trả lại
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (d.interviewResult === 'pass' && (d.offerOrderState === 'none' || d.offerOrderState === 'returned') && canSubmitOO && subTab !== 'process') {
      return (
        <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--blue-bg)', border: '1px solid #bfdbfe', borderRadius: 11 }}>
          <div className="between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>Bước tiếp theo: Gửi Đề xuất Offer</div>
              <div className="muted" style={{ fontSize: 12 }}>Ứng viên đã Đạt PV — điền mức lương và chế độ để chuyển sang HR triển khai.</div>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => setSubTab('process')}>
              Điền Đề xuất Offer →
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  const rows = [
    ['Họ tên ứng viên', d.name],
    ['Số điện thoại', d.phone || '—'],
    ['Email', d.email || '—'],
    ['Vị trí ứng tuyển', d.jobName || '—'],
    ['Đợt tuyển', d.requestCode || '—'],
    ['CTV tuyển dụng', d.ctv || '—'],
    ['Ngày nhận CV', fmtDate(d.dateReceived)],
    ['Gọi điện', callLbl ? <Badge kind={CALL_STATUS_KIND[d.callStatus] || 'gray'}>{callLbl}</Badge> : '—'],
  ];

  const auditLogs = (det && det.auditLogs) || [];

  return (
    <Modal onClose={onClose} lg>
      <div className="drawer-head" style={{ background: 'linear-gradient(120deg,var(--red-50),#fff)', flexDirection: 'column', alignItems: 'stretch', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--red-600)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0, fontSize: 20, fontWeight: 800 }}>
            {(d.name || '?').trim().charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-.4px' }}>{d.name}</h2>
              {d.stage && <Badge kind="violet" dot>{d.stage}</Badge>}
              {(d.isBlacklisted || d.matchedBlacklist) && <Badge kind="red" dot>BLACKLIST</Badge>}
              {d.probationResult === 'failed' && <Badge kind="red">Rớt thử việc</Badge>}
            </div>
            <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
              {d.jobName || 'Chưa gán vị trí'}{d.requestCode ? ` · ${d.requestCode}` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 7, flexShrink: 0 }}>
            {canBlacklist && det && (
              <button className="btn btn-ghost btn-sm" disabled={busy}
                style={{ color: d.isBlacklisted ? 'var(--green)' : 'var(--red-700)' }}
                onClick={handleBlacklist}>
                {d.isBlacklisted ? 'Gỡ Blacklist' : 'Gắn Blacklist'}
              </button>
            )}
            {canUploadCv && det && (
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
                <Icon name="edit" size={14} />Chỉnh sửa
              </button>
            )}
            <button className="icon-btn" onClick={onClose}><Icon name="x" size={20} /></button>
          </div>
        </div>

        {/* Stepper 6 chặng */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
          {STEPS.map((lbl, idx) => {
            const done = idx < stepIndex;
            const cur = idx === stepIndex;
            return (
              <div key={lbl} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 4 }}>
                <div style={{
                  width: 24, height: 24, borderRadius: 99, fontSize: 11.5, fontWeight: 800,
                  display: 'grid', placeItems: 'center',
                  background: done ? 'var(--green)' : cur ? 'var(--red-600)' : '#fff',
                  color: (done || cur) ? '#fff' : 'var(--muted)',
                  border: (done || cur) ? 'none' : '1px solid var(--border-strong)',
                  boxShadow: cur ? '0 0 0 3px rgba(185,28,28,.18)' : 'none',
                }}>
                  {done ? '✓' : idx + 1}
                </div>
                <span style={{
                  fontSize: 11, lineHeight: 1.2,
                  fontWeight: cur ? 700 : 500,
                  color: cur ? 'var(--red-700)' : 'var(--muted)',
                }}>
                  {lbl}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-tabs trong Drawer */}
      <div style={{ padding: '0 24px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 4 }}>
        {[
          ['overview', 'Tổng quan & CV'],
          ['process', 'Quy trình & Offer'],
          ['audit', `Nhật ký (${auditLogs.length})`],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSubTab(k)}
            style={{
              border: 'none', background: 'none', cursor: 'pointer',
              padding: '10px 12px', fontSize: 13,
              fontWeight: subTab === k ? 700 : 500,
              color: subTab === k ? 'var(--red-700)' : 'var(--muted)',
              borderBottom: subTab === k ? '2.5px solid var(--red-600)' : '2.5px solid transparent',
            }}
          >
            {l}
          </button>
        ))}
      </div>

      <div style={{ padding: '18px 24px', maxHeight: '58vh', overflowY: 'auto' }}>
        {derr && <EmptyState>Không tải được hồ sơ ({derr}).</EmptyState>}
        {!det && !derr && <EmptyState>Đang tải hồ sơ…</EmptyState>}
        {det && (
          <>
            {renderNextAction()}

            {!d.isBlacklisted && d.matchedBlacklist && (
              <div style={{ marginBottom: 14, padding: '11px 14px', background: 'var(--red-50)', border: '1px solid #fecaca', borderRadius: 10, fontSize: 12.5, color: 'var(--red-700)' }}>
                <b>🚫 CẢNH BÁO TRÙNG DANH SÁCH ĐEN:</b>{' '}
                {d.matchedBlacklistReason || 'SĐT/Email khớp với một hồ sơ trước đó đã bị đưa vào Danh sách đen.'}
              </div>
            )}

            {(d.duplicateCount || 0) > 0 && (
              <div style={{ marginBottom: 14, padding: '11px 14px', background: 'var(--amber-bg)', border: '1px solid var(--amber)', borderRadius: 10, fontSize: 12.5 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>
                  ⚠ Ứng viên từng nộp {d.duplicateCount} hồ sơ trước đó (trùng SĐT hoặc Email):
                </div>
                {(d.previousApplications || []).map((p) => (
                  <div key={p.id} style={{ padding: '4px 0', borderTop: '1px dashed rgba(0,0,0,.08)' }}>
                    <b>{p.jobName || 'Chưa rõ vị trí'}</b> · nộp {fmtDate(p.dateReceived)} · Bước: {p.stage}
                    {p.cvResult ? ` · Duyệt CV: ${p.cvResult}` : ''}
                    {p.interviewResult ? ` · PV: ${p.interviewResult}` : ''}
                    {p.isBlacklisted ? ' · 🚫 BLACKLIST' : ''}
                  </div>
                ))}
              </div>
            )}

            {subTab === 'overview' && (
              <>
                <div className="grid-2" style={{ rowGap: 16 }}>
                  {rows.map(([k, v], i) => (
                    <div className="kv" key={i}><div className="k">{k}</div><div className="v">{v || '—'}</div></div>
                  ))}
                  <div className="kv">
                    <div className="k">Sơ lọc HR</div>
                    <div className="v">
                      {hrScreenLbl ? <Badge kind={d.hrScreenResult === 'pass' ? 'green' : d.hrScreenResult === 'fail' ? 'red' : 'gray'}>{hrScreenLbl}</Badge> : '—'}
                    </div>
                  </div>
                  <div className="kv">
                    <div className="k">Duyệt CV</div>
                    <div className="v">
                      {cvLbl ? <Badge kind={CV_RESULT_KIND[d.cvResult] || 'gray'}>{cvLbl}</Badge> : '—'}
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 18, padding: '12px 14px', background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border)' }}>
                  <div className="k" style={{ marginBottom: 6 }}>File CV / Link hồ sơ</div>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                    {d.cvFileUrl ? (
                      <a href={d.cvFileUrl} target="_blank" rel="noreferrer" className="btn btn-soft btn-sm">
                        <Icon name="file" size={14} />Mở PDF ({d.cvFileName || 'CV.pdf'})
                      </a>
                    ) : null}
                    {d.cvLink ? (
                      /^https?:\/\//i.test(d.cvLink)
                        ? <a href={d.cvLink} target="_blank" rel="noreferrer" style={{ color: 'var(--red-700)', fontSize: 12.5, wordBreak: 'break-all' }}>{d.cvLink}</a>
                        : <span className="muted" style={{ fontSize: 12.5 }}>{d.cvLink}</span>
                    ) : null}
                    {!d.cvFileUrl && !d.cvLink && <span className="muted" style={{ fontSize: 12.5 }}>Chưa đính kèm file hoặc link CV.</span>}
                  </div>
                </div>

                {d.cvNote && (
                  <div style={{ marginTop: 14 }}>
                    <div className="k" style={{ marginBottom: 4 }}>Ghi chú CV</div>
                    <div className="muted" style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{d.cvNote}</div>
                  </div>
                )}
              </>
            )}

            {subTab === 'process' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ padding: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 10 }}>Phỏng vấn</div>
                  <div className="grid-2" style={{ rowGap: 12 }}>
                    <div className="kv"><div className="k">Ngày &amp; Giờ PV</div><div className="v">{d.interviewDate ? `${fmtDate(d.interviewDate)}${d.interviewTime ? ' · ' + d.interviewTime : ''}` : 'Chưa xếp lịch'}</div></div>
                    <div className="kv"><div className="k">Người phỏng vấn</div><div className="v">{d.interviewer || '—'}</div></div>
                    <div className="kv"><div className="k">Tham gia PV</div><div className="v">{attLbl ? <Badge kind={ATTENDANCE_KIND[d.attendanceStatus] || 'gray'} dot>{attLbl}</Badge> : '—'}</div></div>
                    <div className="kv"><div className="k">Kết quả PV</div><div className="v">{resLbl ? <Badge kind={INTERVIEW_RESULT_KIND[d.interviewResult] || 'gray'}>{resLbl}</Badge> : '—'}</div></div>
                  </div>
                </div>

                {showOfferOrder && ooForm && (
                  <div style={{ padding: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <div className="between" style={{ marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: 800, fontSize: 13.5 }}>Đề xuất Offer</div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Badge kind={OO_STATE_KIND[d.offerOrderState] || 'gray'} dot>{ooStateLbl}</Badge>
                        {ooFlags.overBudget && <Badge kind="red">Vượt khung lương</Badge>}
                        {ooFlags.missingCap && <Badge kind="amber">Thiếu trần lương phiếu</Badge>}
                        {ooFlags.scopeMismatch && <Badge kind="amber">Lệch cấp bậc</Badge>}
                      </div>
                    </div>

                    {d.offerOrderState === 'returned' && d.offerOrderReturnReason && (
                      <div style={{ marginBottom: 10, padding: '8px 10px', background: 'var(--red-50)', borderRadius: 8, fontSize: 12.5, color: 'var(--red-700)' }}>
                        <b>Lý do trả lại:</b> {d.offerOrderReturnReason}
                      </div>
                    )}

                    <div className="grid-2" style={{ rowGap: 10, columnGap: 12 }}>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Vị trí đề xuất</span>
                        <input style={inpStyle} disabled={ooLocked || !canSubmitOO}
                          value={ooForm.offerOrderJobTitle}
                          onChange={(e) => setOoForm((p) => ({ ...p, offerOrderJobTitle: e.target.value }))} />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Loại hình nhân sự / HĐ</span>
                        <select style={inpStyle} disabled={ooLocked || !canSubmitOO}
                          value={ooForm.offerOrderEmploymentType}
                          onChange={(e) => setOoForm((p) => ({ ...p, offerOrderEmploymentType: e.target.value }))}>
                          {Object.entries(ooEmpLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Cấp bậc đề xuất</span>
                        <select style={inpStyle} disabled={ooLocked || !canSubmitOO}
                          value={ooForm.offerOrderLevel}
                          onChange={(e) => setOoForm((p) => ({ ...p, offerOrderLevel: e.target.value }))}>
                          <option value="">— Theo phiếu Order —</option>
                          {Object.entries(ooLvlLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>
                          Mức lương / Đơn giá đề xuất (VNĐ)
                          {ooFlags.salaryCap > 0 ? ` · Trần phiếu: ${Number(ooFlags.salaryCap).toLocaleString('vi-VN')}đ` : ''}
                        </span>
                        <input type="number" min="0" style={inpStyle} disabled={ooLocked || !canSubmitOO}
                          value={ooForm.offerOrderSalary}
                          onChange={(e) => setOoForm((p) => ({ ...p, offerOrderSalary: e.target.value }))} />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Số tháng thử việc</span>
                        <input type="number" min="0" max="6" style={inpStyle} disabled={ooLocked || !canSubmitOO}
                          value={ooForm.offerOrderProbationMonths}
                          onChange={(e) => setOoForm((p) => ({ ...p, offerOrderProbationMonths: e.target.value }))} />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Ngày mong muốn nhận việc</span>
                        <input type="date" style={inpStyle} disabled={ooLocked || !canSubmitOO}
                          value={ooForm.offerOrderStartDate}
                          onChange={(e) => setOoForm((p) => ({ ...p, offerOrderStartDate: e.target.value }))} />
                      </label>
                    </div>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 10 }}>
                      <span className="faint" style={{ fontSize: 11.5 }}>Chi tiết chế độ (Phụ cấp / COM / Đơn giá ca)</span>
                      <textarea style={{ ...inpStyle, minHeight: 54 }} disabled={ooLocked || !canSubmitOO}
                        value={ooForm.offerOrderSalaryDetail}
                        onChange={(e) => setOoForm((p) => ({ ...p, offerOrderSalaryDetail: e.target.value }))} />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                      <span className="faint" style={{ fontSize: 11.5 }}>Ghi chú bàn giao / Thiết bị / Cơ sở</span>
                      <input style={inpStyle} disabled={ooLocked || !canSubmitOO}
                        value={ooForm.offerOrderNote}
                        onChange={(e) => setOoForm((p) => ({ ...p, offerOrderNote: e.target.value }))} />
                    </label>

                    <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                      {canSubmitOO && !ooLocked && (
                        <button className="btn btn-primary btn-sm" disabled={busy} onClick={handleSubmitOO}>
                          <Icon name="check" size={14} />{d.offerOrderState === 'returned' ? 'Gửi lại Đề xuất Offer' : 'Gửi Đề xuất Offer'}
                        </button>
                      )}
                      {canApproveOO && d.offerOrderState === 'submitted' && (
                        <button className="btn btn-primary btn-sm" disabled={busy}
                          style={{ background: 'var(--green)', borderColor: 'var(--green)' }}
                          onClick={handleApproveOO}>
                          <Icon name="checkCircle" size={14} />Duyệt Đề xuất Offer
                        </button>
                      )}
                      {canReturnOO && (d.offerOrderState === 'submitted' || d.offerOrderState === 'approved') && (
                        <button className="btn btn-ghost btn-sm" disabled={busy}
                          style={{ color: 'var(--red-700)' }}
                          onClick={handleReturnOO}>
                          <Icon name="x" size={14} />Trả lại Đề xuất Offer
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showOfferOrder && offerForm && (
                  <div style={{ padding: 14, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 12 }}>
                    <div style={{ fontWeight: 800, fontSize: 13.5, marginBottom: 10 }}>Offer chính thức &amp; Nhận việc</div>
                    <div className="grid-2" style={{ rowGap: 10, columnGap: 12 }}>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Phản hồi Offer</span>
                        <select style={inpStyle} disabled={!canManageOffer || busy}
                          value={offerForm.offerStatus}
                          onChange={(e) => setOfferForm((p) => ({ ...p, offerStatus: e.target.value }))}>
                          <option value="">— Chưa chọn —</option>
                          {Object.entries(offerStatusLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Ngày nhận việc</span>
                        <input type="date" style={inpStyle} disabled={!canManageOffer || busy}
                          value={offerForm.startDate}
                          onChange={(e) => setOfferForm((p) => ({ ...p, startDate: e.target.value }))} />
                      </label>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span className="faint" style={{ fontSize: 11.5 }}>Kết quả nhận việc</span>
                        <select style={inpStyle} disabled={!canManageOffer || busy}
                          value={offerForm.onboardResult}
                          onChange={(e) => setOfferForm((p) => ({ ...p, onboardResult: e.target.value }))}>
                          <option value="">— Chưa xác định —</option>
                          {Object.entries(onboardLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      </label>
                      <div className="kv" style={{ justifyContent: 'center' }}>
                        <div className="k">Hồ sơ nhân viên</div>
                        <div className="v">{d.employeeId ? <Badge kind="green">{d.employeeCode || d.employeeName || 'Đã tạo NV'}</Badge> : 'Chưa tạo'}</div>
                      </div>
                    </div>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 10 }}>
                      <span className="faint" style={{ fontSize: 11.5 }}>Nội dung Offer gửi ứng viên</span>
                      <textarea style={{ ...inpStyle, minHeight: 62 }} disabled={!canManageOffer || busy}
                        placeholder="VD: Lương cứng 15tr, thử việc 2 tháng 85%, làm việc tại CS Cầu Giấy…"
                        value={offerForm.offerContent}
                        onChange={(e) => setOfferForm((p) => ({ ...p, offerContent: e.target.value }))} />
                    </label>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                      <span className="faint" style={{ fontSize: 11.5 }}>Ghi chú Offer</span>
                      <input style={inpStyle} disabled={!canManageOffer || busy}
                        value={offerForm.offerNote}
                        onChange={(e) => setOfferForm((p) => ({ ...p, offerNote: e.target.value }))} />
                    </label>
                    {canManageOffer && (
                      <div style={{ marginTop: 10 }}>
                        <button className="btn btn-primary btn-sm" disabled={busy} onClick={saveOfficialOffer}>
                          <Icon name="check" size={14} />Lưu Offer chính thức
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {subTab === 'audit' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {auditLogs.length === 0 ? (
                  <EmptyState>Chưa có nhật ký xử lý cho hồ sơ này.</EmptyState>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)', fontSize: 12.5 }}>
                      <div className="between" style={{ marginBottom: 4, gap: 8 }}>
                        <span style={{ fontWeight: 700 }}>{log.author}</span>
                        <span className="muted mono" style={{ fontSize: 11.5 }}>{fmtDateTime(log.date)}</span>
                      </div>
                      <div className="muted" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{log.text}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>

      {editing && det && (
        <ApplicantForm app={det} meta={meta}
          onClose={() => setEditing(false)}
          onSaved={(newDet) => { applyUpdated(newDet); setEditing(false); }} />
      )}
    </Modal>
  );
}
