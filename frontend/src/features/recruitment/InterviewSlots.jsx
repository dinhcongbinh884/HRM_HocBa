/* Tab "Danh sách PV" — lịch rảnh phỏng vấn theo tuần. Owner: Việt.
   HR/BP tạo slot rảnh; xem lịch PV theo ngày/giờ. Spec §5e. */
import { useState, useEffect } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fmtDate } from '../../utils/format';
import { fetchInterviewSlots, deleteInterviewSlot, bookInterviewSlot, unbookInterviewSlot, fetchCvList, updateApplicant, fetchMailTemplates } from '../../api/recruitment';
import { ATTENDANCE_KIND, INTERVIEW_RESULT_KIND } from './util';
import Modal from '../../components/Modal';
import SlotForm from './SlotForm';
import SlotImport from './SlotImport';
import MailSendModal from './MailSendModal';
import GuideNote from './GuideNote';
import { uiAlert, uiConfirm } from '../../utils/dialog';

/* Ba bước thuộc khâu phỏng vấn. Lọc theo MÃ bước (xmlid) chứ không theo tên:
   tên bước sửa được trên màn Cấu hình, so tên là danh sách rỗng ngay khi ai đó
   đổi chữ. Thứ tự trong mảng cũng là thứ tự sắp xếp của bảng. */
const PV_STAGE_REFS = ['hb_stage_schedule', 'hb_stage_invite', 'hb_stage_interview'];
const inPvStage = (r) => PV_STAGE_REFS.includes(r.stageRef);

const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/* Hướng dẫn thao tác của tab này — khung dùng chung ở GuideNote.jsx. */
const PV_STEPS = [
  ['Tạo lịch rảnh',
   <>Bấm <b>Thêm lịch rảnh PV</b> cho từng khung giờ, hoặc <b>Import lịch tuần</b>
     để nhập cả tuần một lượt. Slot chưa có ai là <b>Rảnh</b>, đã xếp người là
     <b> Đã đặt</b>.</>],
  ['Xếp ứng viên vào slot',
   <>Bấm <b>Đặt UV</b> trên slot rồi chọn ứng viên (một slot xếp được nhiều
     người). Ngày · giờ · người PV tự điền lên hồ sơ và ứng viên tự sang bước
     <b> Phỏng vấn</b>. Đổi lịch: gỡ khỏi slot (✕) rồi xếp lại.</>],
  ['Gửi thư mời phỏng vấn',
   <>Ở bảng dưới: <b>Gửi mail</b> → mẫu <b>“Thư mời phỏng vấn”</b> →
     <b> Xem trước</b> → <b>Mở Gmail</b> → gửi → quay lại bấm
     <b> “Đã gửi — lưu lịch sử”</b>.</>],
  ['Ghi nhận tham gia',
   <>Sau buổi PV, chọn <b>Đã đến</b> / <b>Không đến</b> ở cột <b>Tham gia PV</b>.
     Ô này chỉ ghi nhận, không đổi bước.</>],
  ['Chấm Kết quả PV',
   <>Chọn <b>Pass</b> / <b>Fail</b> / <b>Tiềm năng</b> — chấm xong ứng viên tự
     sang bước <b>Kết quả phỏng vấn</b>. Người <b>Pass</b> sẽ hiện ở tab
     <b> Offer &amp; Nhận việc</b>.</>],
];

const PV_GUIDE_NOTE = (
  <>Vắng mặt vẫn nên chấm kết quả, không thì hồ sơ kẹt lại ở bước Phỏng vấn. Gỡ
    ứng viên khỏi slot không kéo lùi bước đã đi.</>
);


const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = (d) => { const x = new Date(d); const w = (x.getDay() + 6) % 7; return addDays(x, -w); };
const ddmm = (s) => { const [, m, dd] = s.split('-'); return `${dd}/${m}`; };

export default function InterviewSlots() {
  const [anchor, setAnchor] = useState(() => new Date());
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [creating, setCreating] = useState(null); // null | defaultDate
  const [importing, setImporting] = useState(false);
  const [booking, setBooking] = useState(null); // null | slot đang đặt UV
  const [cv, setCv] = useState(null); // danh sách CV (để lọc ứng viên đang phỏng vấn)
  const [tmpls, setTmpls] = useState(null); // mail mẫu (cho nút Gửi mail)

  const weekStart = mondayOf(anchor);
  const weekDates = Array.from({ length: 7 }, (_, i) => ymd(addDays(weekStart, i)));
  const todayYmd = ymd(new Date());

  const load = () => {
    setErr(null); setData(null);
    fetchInterviewSlots(weekDates[0], weekDates[6]).then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, [weekDates[0]]);

  // Danh sách ứng viên đang ở bước Phỏng vấn — tải 1 lần, độc lập với tuần.
  useEffect(() => { fetchCvList().then(setCv).catch(() => setCv({ rows: [], attendanceLabels: {} })); }, []);
  useEffect(() => { fetchMailTemplates().then(setTmpls).catch(() => setTmpls({ rows: [] })); }, []);

  const removeSlot = async (id) => {
    if (!await uiConfirm('Xoá slot lịch rảnh này?')) return;
    try { await deleteInterviewSlot(id); load(); } catch (e) { uiAlert(e.message); }
  };

  /* Gỡ ứng viên khỏi slot; lịch PV đã ghi trên hồ sơ ứng viên vẫn giữ nguyên.
     Có applicant → gỡ đúng người đó, slot chỉ về Rảnh khi hết ứng viên. */
  const unbookSlot = async (id, applicant) => {
    const msg = applicant
      ? `Gỡ "${applicant.name || 'ứng viên'}" khỏi slot này?`
      : 'Gỡ hết ứng viên khỏi slot này (trả về Rảnh)?';
    if (!await uiConfirm(msg)) return;
    try { await unbookInterviewSlot(id, applicant && applicant.id); load(); fetchCvList().then(setCv).catch(() => {}); }
    catch (e) { uiAlert(e.message); }
  };

  /* Đóng modal đặt UV → refresh cả lịch (slot → Đã đặt) lẫn danh sách CV (ngày/giờ
     PV mới). Refresh chỉ chạy lúc đóng vì load() set data=null ⇒ cả tab (kèm modal)
     bị unmount; muốn xếp nhiều UV vào 1 slot thì modal phải sống qua từng lượt đặt. */
  const afterBook = () => { setBooking(null); load(); fetchCvList().then(setCv).catch(() => {}); };

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải lịch phỏng vấn…" />;

  const { rows, canManage, interviewers, meId, hourOptions } = data;
  const total = rows.length;
  const booked = rows.filter((r) => r.state === 'booked').length;

  return (
    <div>
      <div className="filterbar" style={{ alignItems: 'center' }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(addDays(weekStart, -7))}>
          <Icon name="chevR" size={15} className="faint" style={{ transform: 'rotate(180deg)' }} />Tuần trước</button>
        <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(new Date())}>Tuần này</button>
        <button className="btn btn-ghost btn-sm" onClick={() => setAnchor(addDays(weekStart, 7))}>
          Tuần sau<Icon name="chevR" size={15} className="faint" /></button>
        <span style={{ fontWeight: 700, fontSize: 13.5, marginLeft: 6 }}>
          {ddmm(weekDates[0])} – {ddmm(weekDates[6])}/{weekDates[6].split('-')[0]}</span>
        <span className="muted" style={{ fontSize: 12.5, marginLeft: 8 }}>{total} slot · {booked} đã đặt</span>
        {canManage && (
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 9 }}>
            <button className="btn btn-soft" onClick={() => setImporting(true)}>
              <Icon name="file" size={16} />Import lịch tuần</button>
            <button className="btn btn-primary" onClick={() => setCreating(todayYmd)}>
              <Icon name="plus" size={16} />Thêm lịch rảnh PV</button>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 8 }}>
        {weekDates.map((dstr, i) => {
          const daySlots = rows.filter((r) => r.date === dstr).sort((a, b) => a.startTime.localeCompare(b.startTime));
          const isToday = dstr === todayYmd;
          return (
            <div key={dstr} style={{ background: 'var(--surface-2)', border: '1px solid ' + (isToday ? 'var(--red-600)' : 'var(--border)'), borderRadius: 12, padding: 8, minHeight: 120 }}>
              <div className="between" style={{ marginBottom: 8, padding: '2px 2px' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 12.5 }}>{DOW[i]}</div>
                  <div className="muted" style={{ fontSize: 11 }}>{ddmm(dstr)}</div>
                </div>
                {canManage && (
                  <button className="icon-btn" title="Thêm slot ngày này" onClick={() => setCreating(dstr)}>
                    <Icon name="plus" size={15} className="faint" /></button>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {daySlots.length === 0 && <div className="muted" style={{ fontSize: 11, textAlign: 'center', padding: '8px 0' }}>—</div>}
                {daySlots.map((s) => {
                  const apps = s.applicants || [];
                  return (
                  <div key={s.id} className="card" style={{ padding: 8 }}>
                    <div className="between">
                      <span className="mono" style={{ fontWeight: 700, fontSize: 12 }}>{s.startTime}–{s.endTime}</span>
                      <Badge kind={apps.length ? 'blue' : 'green'}>
                        {apps.length ? `Đã đặt · ${apps.length}` : 'Rảnh'}</Badge>
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>{s.interviewer}</div>
                    {/* Nhiều UV cùng slot: mỗi người 1 dòng, gỡ riêng từng người. */}
                    {apps.map((a) => (
                      <div key={a.id} className="between" style={{ fontSize: 11.5, marginTop: 3, gap: 4, alignItems: 'flex-start' }}>
                        <span style={{ fontWeight: 600, minWidth: 0 }} title={a.jobName || ''}>UV: {a.name}</span>
                        {canManage && (
                          <button className="icon-btn" title="Gỡ ứng viên khỏi slot"
                            style={{ flexShrink: 0 }} onClick={() => unbookSlot(s.id, a)}>
                            <Icon name="x" size={12} className="faint" /></button>
                        )}
                      </div>
                    ))}
                    {canManage && (
                      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                        <button className="btn btn-soft btn-sm" style={{ padding: '2px 7px', fontSize: 11 }} onClick={() => setBooking(s)}>
                          <Icon name="user" size={12} />{apps.length ? 'Thêm UV' : 'Đặt UV'}</button>
                        {apps.length === 0 && (
                          <button className="icon-btn" title="Xoá" onClick={() => removeSlot(s.id)}>
                            <Icon name="trash" size={14} className="faint" /></button>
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

      <InterviewApplicants cv={cv} setCv={setCv} templates={(tmpls && tmpls.rows) || []}
        canSend={!!(tmpls && tmpls.canSend)} />

      <GuideNote title="Các bước cần làm ở màn này"
        steps={PV_STEPS} note={PV_GUIDE_NOTE} />

      {creating && (
        <SlotForm interviewers={interviewers} meId={meId} weekDates={weekDates} defaultDate={creating}
          hourOptions={hourOptions}
          onClose={() => setCreating(null)}
          onSaved={() => { setCreating(null); load(); }} />
      )}
      {importing && (
        <SlotImport interviewers={interviewers} meId={meId}
          onClose={() => setImporting(false)}
          onSaved={() => { setImporting(false); load(); }} />
      )}
      {booking && (
        <SlotBookModal slot={booking} candidates={(cv && cv.rows) || []}
          onClose={afterBook} />
      )}
    </div>
  );
}

/* Modal chọn ứng viên để đặt vào 1 slot. Đặt xong: slot -> Đã đặt và lịch PV
   (ngày/giờ/người PV) tự điền lên hồ sơ ứng viên.
   Một slot xếp được NHIỀU ứng viên nên modal không đóng sau mỗi lượt chọn — chọn
   liên tiếp rồi bấm Xong, lúc đó lịch mới refresh. */
function SlotBookModal({ slot, candidates, onClose }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [added, setAdded] = useState(() => slot.applicants || []);

  const addedIds = new Set(added.map((a) => a.id));
  const list = candidates.filter((c) => {
    if (addedIds.has(c.id)) return false; // đã ở trong slot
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
            {ddmm(slot.date)}/{slot.date.split('-')[0]} · {slot.startTime}–{slot.endTime} · {slot.interviewer}</div>
        </div>
        <button className="icon-btn" onClick={onClose}><Icon name="x" size={20} /></button>
      </div>
      <div style={{ padding: '16px 22px' }}>
        {added.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
              Đã xếp vào slot ({added.length}):</div>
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
                  {[c.jobName, c.phone, c.stage].filter(Boolean).join(' · ') || '—'}</div>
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

/* Danh sách ứng viên đang ở trạng thái "Phỏng vấn" (Sheet 7.1 bước 6).
   Recruiter chỉnh trực tiếp Ngày/Giờ/Người PV/Có mặt + gửi mail tại bảng. */
/* canSend đi kèm danh sách mẫu (không suy ra từ cv.isRecruiter): quyền gửi mail
   do endpoint mail mẫu quyết — HR hoặc trưởng phòng, người nhận đã lọc theo phòng. */
function InterviewApplicants({ cv, setCv, templates, canSend }) {
  const [savingId, setSavingId] = useState(null);
  const [mailFor, setMailFor] = useState(null);
  const isRecruiter = cv?.isRecruiter;

  // Lưu 1 trường rồi cập nhật dòng vào state (không refetch).
  const saveField = async (id, patch) => {
    setSavingId(id);
    try {
      const det = await updateApplicant(id, patch);
      setCv((p) => ({ ...p, rows: p.rows.map((r) => (r.id === id ? det : r)) }));
    } catch (e) {
      uiAlert(e.message || 'Không lưu được thay đổi.');
    } finally {
      setSavingId(null);
    }
  };

  const cell = {
    padding: '6px 9px', borderRadius: 8, border: '1px solid var(--border-strong)',
    background: '#fff', fontSize: 12.5, color: 'var(--ink)', outline: 'none', fontFamily: 'inherit',
  };

  return (
    <div style={{ marginTop: 22 }}>
      <div className="between" style={{ marginBottom: 10 }}>
        <h2 style={{ fontSize: 15.5, fontWeight: 800, margin: 0 }}>Ứng viên trong khâu phỏng vấn</h2>
        {cv && (
          <span className="muted" style={{ fontSize: 12.5 }}>
            {cv.rows.filter(inPvStage).length} ứng viên
          </span>
        )}
      </div>

      {!cv ? (
        <LoadingState label="Đang tải danh sách ứng viên…" />
      ) : (() => {
        const rows = cv.rows
          .filter(inPvStage)
          .sort((a, b) => (PV_STAGE_REFS.indexOf(a.stageRef) - PV_STAGE_REFS.indexOf(b.stageRef))
            || (b.interviewDate || '').localeCompare(a.interviewDate || ''));
        if (rows.length === 0)
          return <EmptyState>Chưa có ứng viên nào trong khâu phỏng vấn.</EmptyState>;
        const attLabels = cv.attendanceLabels || {};
        const resLabels = cv.interviewResultLabels || {};
        const jobs = cv.jobs || [];
        return (
          <div className="card">
            <div className="tbl-wrap tbl-scroll">
              <table className="tbl">
                <thead><tr>
                  <th>Họ tên ứng viên</th><th>Bước</th><th>Vị trí ứng tuyển</th><th>Ngày PV</th><th>Giờ</th>
                  <th>Người PV</th><th>Tham gia PV</th><th>Kết quả PV</th><th></th>
                </tr></thead>
                <tbody>
                  {rows.map((r) => {
                    const busy = savingId === r.id;
                    return (
                    <tr key={r.id}>
                      <td>
                        <div className="nm">{r.name || '—'}</div>
                        <div className="id">{[r.phone, r.email].filter(Boolean).join(' · ') || '—'}</div>
                      </td>
                      <td><Badge kind={r.stageRef === 'hb_stage_interview' ? 'blue' : 'gray'}>{r.stage || '—'}</Badge></td>
                      <td>
                        {isRecruiter ? (
                          <select value={r.jobId || ''} disabled={busy}
                            onChange={(e) => saveField(r.id, { jobId: e.target.value })}
                            style={{ ...cell, width: 170, opacity: busy ? 0.6 : 1 }}>
                            <option value="">— Chưa gán —</option>
                            {jobs.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
                          </select>
                        ) : (r.jobName || '—')}
                      </td>
                      <td>
                        {isRecruiter ? (
                          <input type="date" value={r.interviewDate ? r.interviewDate.slice(0, 10) : ''}
                            disabled={busy} onChange={(e) => saveField(r.id, { interviewDate: e.target.value || '' })}
                            style={{ ...cell, width: 150, opacity: busy ? 0.6 : 1 }} />
                        ) : (
                          <span className="muted mono">{r.interviewDate ? fmtDate(r.interviewDate) : '—'}</span>
                        )}
                      </td>
                      <td>
                        {isRecruiter ? (
                          <input type="text" defaultValue={r.interviewTime || ''} placeholder="VD: 10h30"
                            disabled={busy}
                            onBlur={(e) => { if ((e.target.value || '') !== (r.interviewTime || '')) saveField(r.id, { interviewTime: e.target.value }); }}
                            style={{ ...cell, width: 90, opacity: busy ? 0.6 : 1 }} />
                        ) : (
                          <span className="muted mono">{r.interviewTime || '—'}</span>
                        )}
                      </td>
                      <td>
                        {isRecruiter ? (
                          <input type="text" defaultValue={r.interviewer || ''} placeholder="VD: DungLt"
                            disabled={busy}
                            onBlur={(e) => { if ((e.target.value || '') !== (r.interviewer || '')) saveField(r.id, { interviewer: e.target.value }); }}
                            style={{ ...cell, width: 130, opacity: busy ? 0.6 : 1 }} />
                        ) : (
                          <span className="muted">{r.interviewer || '—'}</span>
                        )}
                      </td>
                      <td>
                        {isRecruiter ? (
                          <select value={r.attendanceStatus || ''} disabled={busy}
                            onChange={(e) => saveField(r.id, { attendanceStatus: e.target.value })}
                            style={{ ...cell, width: 120, opacity: busy ? 0.6 : 1 }}>
                            <option value="">— Chưa ghi nhận —</option>
                            {Object.entries(attLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </select>
                        ) : (r.attendanceStatus
                          ? <Badge kind={ATTENDANCE_KIND[r.attendanceStatus] || 'gray'}>{attLabels[r.attendanceStatus] || r.attendanceStatus}</Badge>
                          : <span className="muted">—</span>)}
                      </td>
                      <td>
                        {isRecruiter ? (
                          <select value={r.interviewResult || ''} disabled={busy}
                            onChange={(e) => saveField(r.id, { interviewResult: e.target.value })}
                            style={{ ...cell, width: 120, opacity: busy ? 0.6 : 1 }}>
                            <option value="">— Chưa có —</option>
                            {Object.entries(resLabels).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </select>
                        ) : (r.interviewResult
                          ? <Badge kind={INTERVIEW_RESULT_KIND[r.interviewResult] || 'gray'}>{resLabels[r.interviewResult] || r.interviewResult}</Badge>
                          : <span className="muted">—</span>)}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {canSend && (
                          <button className="btn btn-primary btn-sm" onClick={() => setMailFor(r)}>
                            <Icon name="mail" size={14} />Gửi mail</button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {mailFor && (
        <MailSendModal applicant={mailFor} templates={templates}
          onSent={() => fetchCvList().then(setCv).catch(() => {})}
          onClose={() => setMailFor(null)} />
      )}
    </div>
  );
}
