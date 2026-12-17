/* Tab ③ "Phỏng vấn" — UX Redesign Option B.
   Gồm 2 sub-tab rõ việc:
   1. Lịch phỏng vấn tuần: Split-view cột trái (Ứng viên đã Duyệt CV chờ xếp lịch)
      + cột phải (Lịch tuần thoáng: chọn T2-T6 hoặc Cả tuần T2-CN, bấm 1 chạm xếp vào slot rảnh).
   2. Chấm kết quả PV: Bảng tập trung ghi nhận tham gia, chấm kết quả PV, gửi thư mời & mở Hồ sơ 360°. */
import { useState, useEffect } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fmtDate } from '../../utils/format';
import {
  fetchInterviewSlots, deleteInterviewSlot, bookInterviewSlot, unbookInterviewSlot,
  fetchCvList, updateApplicant, fetchMailTemplates,
} from '../../api/recruitment';
import { ATTENDANCE_KIND, INTERVIEW_RESULT_KIND } from './util';
import Modal from '../../components/Modal';
import SlotForm from './SlotForm';
import SlotImport from './SlotImport';
import MailSendModal from './MailSendModal';
import ApplicantDrawer from './ApplicantDrawer';
import { uiAlert, uiConfirm } from '../../utils/dialog';

const PV_STAGE_REFS = ['hb_stage_schedule', 'hb_stage_invite', 'hb_stage_interview'];
const inPvScope = (r) => PV_STAGE_REFS.includes(r.stageRef)
  || (r.interviewDate && !r.employeeId && r.stageRef !== 'hb_stage_hired' && r.stageRef !== 'hb_stage_probation');

const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = (d) => { const x = new Date(d); const w = (x.getDay() + 6) % 7; return addDays(x, -w); };
const ddmm = (s) => { const [, m, dd] = s.split('-'); return `${dd}/${m}`; };

export default function InterviewSlots({ presetFilter, onSummaryRefresh }) {
  const [subTab, setSubTab] = useState('schedule'); // 'schedule' | 'evaluate'
  const [daysCount, setDaysCount] = useState(5);    // 5 (T2-T6 thoáng) | 7 (T2-CN)
  const [anchor, setAnchor] = useState(() => new Date());
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [creating, setCreating] = useState(null);
  const [importing, setImporting] = useState(false);
  const [booking, setBooking] = useState(null);
  const [quickBookBusy, setQuickBookBusy] = useState(null);
  const [selectedWaitId, setSelectedWaitId] = useState(null);
  const [cv, setCv] = useState(null);
  const [tmpls, setTmpls] = useState(null);

  const weekStart = mondayOf(anchor);
  const weekDates = Array.from({ length: 7 }, (_, i) => ymd(addDays(weekStart, i)));
  const visibleDates = weekDates.slice(0, daysCount);
  const todayYmd = ymd(new Date());

  const loadSlots = () => {
    setErr(null); setData(null);
    fetchInterviewSlots(weekDates[0], weekDates[6]).then(setData).catch((e) => setErr(e.message));
  };
  const refreshCv = () => {
    fetchCvList().then(setCv).catch(() => setCv({ rows: [], attendanceLabels: {} }));
    if (onSummaryRefresh) onSummaryRefresh();
  };

  useEffect(loadSlots, [weekDates[0]]);
  useEffect(() => { fetchCvList().then(setCv).catch(() => setCv({ rows: [], attendanceLabels: {} })); }, []);
  useEffect(() => { fetchMailTemplates().then(setTmpls).catch(() => setTmpls({ rows: [] })); }, []);

  useEffect(() => {
    if (!presetFilter) return;
    if (presetFilter.subTab) setSubTab(presetFilter.subTab);
  }, [presetFilter && presetFilter.nonce]);

  const removeSlot = async (id) => {
    if (!await uiConfirm('Xoá slot lịch rảnh này?')) return;
    try { await deleteInterviewSlot(id); loadSlots(); } catch (e) { uiAlert(e.message); }
  };

  const unbookSlot = async (id, applicant) => {
    const msg = applicant
      ? `Gỡ "${applicant.name || 'ứng viên'}" khỏi slot này?`
      : 'Gỡ hết ứng viên khỏi slot này (trả về Rảnh)?';
    if (!await uiConfirm(msg)) return;
    try {
      await unbookInterviewSlot(id, applicant && applicant.id);
      loadSlots();
      refreshCv();
    } catch (e) { uiAlert(e.message); }
  };

  const quickBook = async (slot, cand) => {
    if (!cand) return;
    setQuickBookBusy(slot.id);
    try {
      await bookInterviewSlot(slot.id, cand.id);
      loadSlots();
      refreshCv();
    } catch (e) { uiAlert(e.message || 'Không đặt được lịch.'); }
    finally { setQuickBookBusy(null); }
  };

  const afterBook = () => { setBooking(null); loadSlots(); refreshCv(); };

  if (err) return <ErrorState message={err} onRetry={loadSlots} />;
  if (!data) return <LoadingState label="Đang tải lịch phỏng vấn…" />;

  const { rows, canManage, canBook, capabilities = {}, interviewers, meId, hourOptions } = data;
  const allowBook = 'canBookSlot' in capabilities ? !!capabilities.canBookSlot : !!canBook;

  const allCvs = (cv && cv.rows) || [];
  const waitingList = allCvs.filter(
    (c) => c.cvResult === 'pass' && !c.interviewDate && !c.interviewResult && !c.isBlacklisted,
  );
  const pvRows = allCvs
    .filter(inPvScope)
    .sort((a, b) => (PV_STAGE_REFS.indexOf(a.stageRef) - PV_STAGE_REFS.indexOf(b.stageRef))
      || (b.interviewDate || '').localeCompare(a.interviewDate || ''));
  const pendingEvalCount = pvRows.filter((r) => !r.interviewResult).length;

  const activeWait = waitingList.find((w) => w.id === selectedWaitId) || waitingList[0] || null;

  return (
    <div>
      {/* Thanh chuyển 2 sub-tab */}
      <div className="filterbar" style={{ alignItems: 'center' }}>
        <div className="seg">
          <button className={subTab === 'schedule' ? 'active' : ''} onClick={() => setSubTab('schedule')}>
            Lịch phỏng vấn tuần ({waitingList.length} chờ xếp)
          </button>
          <button className={subTab === 'evaluate' ? 'active' : ''} onClick={() => setSubTab('evaluate')}>
            Chấm kết quả PV ({pendingEvalCount} chờ chấm)
          </button>
        </div>

        {subTab === 'schedule' && (
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="seg">
              <button className={daysCount === 5 ? 'active' : ''} onClick={() => setDaysCount(5)}>T2–T6</button>
              <button className={daysCount === 7 ? 'active' : ''} onClick={() => setDaysCount(7)}>Cả tuần</button>
            </div>
            {canManage && (
              <>
                <button className="btn btn-soft btn-sm" onClick={() => setImporting(true)}>
                  <Icon name="file" size={14} />Import lịch tuần
                </button>
                <button className="btn btn-primary btn-sm" onClick={() => setCreating(todayYmd)}>
                  <Icon name="plus" size={14} />Khai lịch rảnh
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {subTab === 'schedule' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 280px) 1fr', gap: 14, alignItems: 'start' }}>
          {/* Cột trái: Hàng chờ xếp lịch */}
          <div className="card" style={{ padding: 14 }}>
            <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 4 }}>
              Ứng viên chờ xếp lịch ({waitingList.length})
            </div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 12, lineHeight: 1.5 }}>
              {allowBook
                ? 'Chọn 1 ứng viên bên dưới rồi bấm "+ Xếp" trên ô lịch Rảnh bên phải.'
                : 'Ứng viên đã Duyệt CV Đạt, đang chờ HR User hẹn lịch phỏng vấn.'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60vh', overflowY: 'auto' }}>
              {waitingList.length === 0 && (
                <div className="muted" style={{ fontSize: 12.5, textAlign: 'center', padding: '16px 6px' }}>
                  Tất cả ứng viên đạt CV đã có lịch PV.
                </div>
              )}
              {waitingList.map((w) => {
                const selected = activeWait && activeWait.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWaitId(w.id)}
                    style={{
                      textAlign: 'left', padding: '10px 11px', borderRadius: 10, cursor: 'pointer',
                      background: selected ? 'var(--red-50)' : 'var(--surface-2)',
                      border: '1px solid ' + (selected ? 'var(--red-600)' : 'var(--border)'),
                    }}
                  >
                    <div className="between" style={{ gap: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{w.name}</span>
                      {selected && allowBook && <Badge kind="red">Đang chọn</Badge>}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{w.jobName || '—'}</div>
                    {w.phone && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{w.phone}</div>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cột phải: Điều hướng tuần + Lưới lịch */}
          <div className="card" style={{ padding: 14 }}>
            <div className="between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(addDays(weekStart, -7))}>
                  <Icon name="chevR" size={14} className="faint" style={{ transform: 'rotate(180deg)' }} />Tuần trước
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(new Date())}>Tuần này</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(addDays(weekStart, 7))}>
                  Tuần sau<Icon name="chevR" size={14} className="faint" />
                </button>
                <span style={{ fontWeight: 700, fontSize: 13.5, marginLeft: 4 }}>
                  {ddmm(weekDates[0])} – {ddmm(weekDates[daysCount - 1])}/{weekDates[daysCount - 1].split('-')[0]}
                </span>
              </div>
              <span className="muted" style={{ fontSize: 12 }}>
                {rows.length} slot · {rows.filter((r) => r.state === 'booked').length} đã đặt
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${daysCount}, minmax(136px, 1fr))`, gap: 8 }}>
                {visibleDates.map((dstr, i) => {
                  const daySlots = rows.filter((r) => r.date === dstr).sort((a, b) => a.startTime.localeCompare(b.startTime));
                  const isToday = dstr === todayYmd;
                  return (
                    <div key={dstr} style={{
                      background: 'var(--surface-2)',
                      border: '1px solid ' + (isToday ? 'var(--red-600)' : 'var(--border)'),
                      borderRadius: 12, padding: 8, minHeight: 150,
                    }}>
                      <div className="between" style={{ marginBottom: 8, padding: '2px 2px' }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 12.5 }}>{DOW[i]}</div>
                          <div className="muted" style={{ fontSize: 11 }}>{ddmm(dstr)}</div>
                        </div>
                        {canManage && (
                          <button className="icon-btn" title="Thêm slot ngày này" onClick={() => setCreating(dstr)}>
                            <Icon name="plus" size={15} className="faint" />
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {daySlots.length === 0 && (
                          <div className="muted" style={{ fontSize: 11.5, textAlign: 'center', padding: '14px 0' }}>—</div>
                        )}
                        {daySlots.map((s) => {
                          const apps = s.applicants || [];
                          const busySlot = quickBookBusy === s.id;
                          return (
                            <div key={s.id} className="card" style={{ padding: 8 }}>
                              <div className="between" style={{ gap: 4 }}>
                                <span className="mono" style={{ fontWeight: 700, fontSize: 12 }}>{s.startTime}–{s.endTime}</span>
                                <Badge kind={apps.length ? 'blue' : 'green'}>
                                  {apps.length ? `${apps.length} UV` : 'Rảnh'}
                                </Badge>
                              </div>
                              <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>{s.interviewer}</div>
                              {apps.map((a) => (
                                <div key={a.id} className="between" style={{ fontSize: 11.5, marginTop: 4, gap: 4, alignItems: 'flex-start', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
                                  <span style={{ fontWeight: 600, minWidth: 0 }} title={a.jobName || ''}>{a.name}</span>
                                  {allowBook && (
                                    <button className="icon-btn" title="Gỡ ứng viên khỏi slot"
                                      style={{ flexShrink: 0 }} onClick={() => unbookSlot(s.id, a)}>
                                      <Icon name="x" size={12} className="faint" />
                                    </button>
                                  )}
                                </div>
                              ))}
                              {(allowBook || (canManage && apps.length === 0)) && (
                                <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                                  {allowBook && activeWait && apps.length === 0 && (
                                    <button
                                      className="btn btn-primary btn-sm"
                                      disabled={busySlot}
                                      style={{ padding: '3px 7px', fontSize: 11, flex: 1 }}
                                      title={`Xếp nhanh ${activeWait.name} vào slot này`}
                                      onClick={() => quickBook(s, activeWait)}
                                    >
                                      {busySlot ? '…' : `+ Xếp ${activeWait.name.split(' ').slice(-1)[0]}`}
                                    </button>
                                  )}
                                  {allowBook && (
                                    <button className="btn btn-soft btn-sm" style={{ padding: '3px 7px', fontSize: 11 }} onClick={() => setBooking(s)}>
                                      {apps.length ? '+ UV' : 'Chọn UV'}
                                    </button>
                                  )}
                                  {canManage && apps.length === 0 && (
                                    <button className="icon-btn" title="Xoá slot" onClick={() => removeSlot(s.id)}>
                                      <Icon name="trash" size={13} className="faint" />
                                    </button>
                                  )}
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
            </div>
          </div>
        </div>
      ) : (
        <InterviewApplicants
          cv={cv}
          rows={pvRows}
          setCv={setCv}
          templates={(tmpls && tmpls.rows) || []}
          canSend={!!(tmpls && tmpls.canSend)}
          caps={capabilities}
          onSummaryRefresh={onSummaryRefresh}
        />
      )}

      {creating && (
        <SlotForm interviewers={interviewers} meId={meId} weekDates={weekDates} defaultDate={creating}
          hourOptions={hourOptions}
          onClose={() => setCreating(null)}
          onSaved={() => { setCreating(null); loadSlots(); }} />
      )}
      {importing && (
        <SlotImport interviewers={interviewers} meId={meId}
          onClose={() => setImporting(false)}
          onSaved={() => { setImporting(false); loadSlots(); }} />
      )}
      {booking && (
        <SlotBookModal slot={booking} candidates={allCvs} onClose={afterBook} />
      )}
    </div>
  );
}

function SlotBookModal({ slot, candidates, onClose }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [added, setAdded] = useState(() => slot.applicants || []);

  const addedIds = new Set(added.map((a) => a.id));
  const list = candidates.filter((c) => {
    if (addedIds.has(c.id)) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [c.name, c.phone, c.email, c.jobName].some((v) => (v || '').toLowerCase().includes(s));
  });

  const book = async (aid) => {
    setBusy(true); setErr(null);
    try {
      const row = await bookInterviewSlot(slot.id, aid);
      setAdded(row.applicants || []);
    } catch (e) { setErr(e.message || 'Không đặt được lịch.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal onClose={onClose}>
      <div className="drawer-head" style={{ background: 'linear-gradient(120deg,var(--red-50),#fff)' }}>
        <div style={{ width: 48, height: 48, borderRadius: 12, background: 'var(--red-600)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <Icon name="calendar" size={22} />
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Đặt lịch phỏng vấn</h2>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
            {ddmm(slot.date)}/{slot.date.split('-')[0]} · {slot.startTime}–{slot.endTime} · {slot.interviewer}
          </div>
        </div>
        <button className="icon-btn" onClick={onClose}><Icon name="x" size={20} /></button>
      </div>
      <div style={{ padding: '16px 22px' }}>
        {added.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>Đã xếp vào slot ({added.length}):</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {added.map((a) => <Badge key={a.id} kind="blue">{a.name}</Badge>)}
            </div>
          </div>
        )}
        <input type="text" autoFocus placeholder="Tìm ứng viên theo tên / SĐT / email / vị trí…"
          value={q} onChange={(e) => setQ(e.target.value)}
          style={{ width: '100%', padding: '8px 11px', borderRadius: 9, border: '1px solid var(--border-strong)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }} />
        {err && <div style={{ color: 'var(--red-600)', fontSize: 12.5, marginTop: 8 }}>{err}</div>}
        <div style={{ marginTop: 12, maxHeight: '46vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {list.length === 0 && <EmptyState>Không có ứng viên phù hợp.</EmptyState>}
          {list.map((c) => (
            <div key={c.id} className="card between" style={{ padding: '9px 12px', alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <div className="nm" style={{ fontWeight: 600 }}>{c.name || '—'}</div>
                <div className="id muted" style={{ fontSize: 12 }}>
                  {[c.jobName, c.phone, c.stage].filter(Boolean).join(' · ') || '—'}
                </div>
              </div>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => book(c.id)}>Chọn</button>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn btn-soft" onClick={onClose}>Xong</button>
        </div>
      </div>
    </Modal>
  );
}

function InterviewApplicants({ cv, rows, setCv, templates, canSend, caps = {}, onSummaryRefresh }) {
  const [savingId, setSavingId] = useState(null);
  const [mailFor, setMailFor] = useState(null);
  const [drawerFor, setDrawerFor] = useState(null);
  const isRecruiter = cv?.isRecruiter;
  const effectiveCaps = (cv && cv.capabilities) || caps;
  const canBook = 'canBookSlot' in effectiveCaps ? !!effectiveCaps.canBookSlot : !!isRecruiter;
  const canEval = 'canEvaluateInterview' in effectiveCaps ? !!effectiveCaps.canEvaluateInterview : !!isRecruiter;

  const saveField = async (id, patch) => {
    setSavingId(id);
    try {
      const det = await updateApplicant(id, patch);
      setCv((p) => ({ ...p, rows: p.rows.map((r) => (r.id === id ? det : r)) }));
      if (onSummaryRefresh) onSummaryRefresh();
    } catch (e) {
      uiAlert(e.message || 'Không lưu được thay đổi.');
    } finally { setSavingId(null); }
  };

  const cell = {
    padding: '6px 9px', borderRadius: 8, border: '1px solid var(--border-strong)',
    background: '#fff', fontSize: 12.5, color: 'var(--ink)', outline: 'none', fontFamily: 'inherit',
  };

  if (!cv) return <LoadingState label="Đang tải danh sách phỏng vấn…" />;
  if (rows.length === 0) return <EmptyState>Chưa có ứng viên nào trong khâu phỏng vấn.</EmptyState>;

  const attLabels = cv.attendanceLabels || {};
  const resLabels = cv.interviewResultLabels || {};

  return (
    <div>
      <div className="card">
        <div className="tbl-wrap tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Ứng viên</th>
                <th>Lịch &amp; Người PV</th>
                <th>Tham gia PV</th>
                <th>Kết quả PV</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const busy = savingId === r.id;
                return (
                  <tr key={r.id} onClick={() => setDrawerFor(r)} style={{ cursor: 'pointer' }}>
                    <td>
                      <div className="nm">{r.name || '—'}</div>
                      <div className="id">{[r.jobName, r.phone].filter(Boolean).join(' · ') || '—'}</div>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {canBook ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <input type="date" value={r.interviewDate ? r.interviewDate.slice(0, 10) : ''}
                            disabled={busy} onChange={(e) => saveField(r.id, { interviewDate: e.target.value || '' })}
                            style={{ ...cell, width: 142, opacity: busy ? 0.6 : 1 }} />
                          <input type="text" defaultValue={r.interviewTime || ''} placeholder="Giờ"
                            disabled={busy}
                            onBlur={(e) => { if ((e.target.value || '') !== (r.interviewTime || '')) saveField(r.id, { interviewTime: e.target.value }); }}
                            style={{ ...cell, width: 78, opacity: busy ? 0.6 : 1 }} />
                          <input type="text" defaultValue={r.interviewer || ''} placeholder="Người PV"
                            disabled={busy}
                            onBlur={(e) => { if ((e.target.value || '') !== (r.interviewer || '')) saveField(r.id, { interviewer: e.target.value }); }}
                            style={{ ...cell, width: 118, opacity: busy ? 0.6 : 1 }} />
                        </div>
                      ) : (
                        <div>
                          <div className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                            {r.interviewDate ? `${fmtDate(r.interviewDate)}${r.interviewTime ? ' · ' + r.interviewTime : ''}` : 'Chưa xếp lịch'}
                          </div>
                          <div className="id">{r.interviewer || '—'}</div>
                        </div>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {canEval ? (
                        <select value={r.attendanceStatus || ''} disabled={busy}
                          onChange={(e) => saveField(r.id, { attendanceStatus: e.target.value })}
                          style={{ ...cell, width: 126, opacity: busy ? 0.6 : 1 }}>
                          <option value="">— Chưa ghi —</option>
                          {Object.entries(attLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      ) : (r.attendanceStatus
                        ? <Badge kind={ATTENDANCE_KIND[r.attendanceStatus] || 'gray'}>{attLabels[r.attendanceStatus] || r.attendanceStatus}</Badge>
                        : <span className="muted">—</span>)}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {canEval ? (
                        <select value={r.interviewResult || ''} disabled={busy}
                          onChange={(e) => saveField(r.id, { interviewResult: e.target.value })}
                          style={{ ...cell, width: 126, opacity: busy ? 0.6 : 1 }}>
                          <option value="">— Chưa chấm —</option>
                          {Object.entries(resLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                      ) : (r.interviewResult
                        ? <Badge kind={INTERVIEW_RESULT_KIND[r.interviewResult] || 'gray'}>{resLabels[r.interviewResult] || r.interviewResult}</Badge>
                        : <span className="muted">—</span>)}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        {r.interviewResult === 'pass' && (
                          <button className="btn btn-soft btn-sm" onClick={() => setDrawerFor(r)}>
                            Đề xuất Offer
                          </button>
                        )}
                        {canSend && (
                          <button className="btn btn-primary btn-sm" onClick={() => setMailFor(r)}>
                            <Icon name="mail" size={14} />Gửi mail
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {mailFor && (
        <MailSendModal applicant={mailFor} templates={templates}
          onSent={() => fetchCvList().then(setCv).catch(() => {})}
          onClose={() => setMailFor(null)} />
      )}
      {drawerFor && cv && (
        <ApplicantDrawer
          app={drawerFor}
          meta={cv}
          isRecruiter={isRecruiter}
          initialTab={drawerFor.interviewResult === 'pass' ? 'process' : 'overview'}
          onClose={() => setDrawerFor(null)}
          onChanged={(det) => {
            setCv((p) => p && ({ ...p, rows: p.rows.map((x) => (x.id === det.id ? det : x)) }));
            if (onSummaryRefresh) onSummaryRefresh();
          }}
        />
      )}
    </div>
  );
}
