/* Chi tiết 1 bản ghi chấm công (read-only): ảnh, bản đồ, cờ review. */
import { useState } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import Modal from '../../components/Modal';
import { fmtDate } from '../../utils/format';
import { fmtTime, attStatus, fmtCredit } from './util';
import { editAttendance, deleteAttendance } from '../../api/attendance';
import RequestForm from './RequestForm';
import { uiConfirm } from '../../utils/dialog';

function fmtMin(m) {
  const n = Number(m) || 0;
  if (!n) return '—';
  if (n < 60) return `${n} phút`;
  const h = Math.floor(n / 60);
  const r = n % 60;
  return r ? `${h}g ${r}p` : `${h} giờ`;
}

export default function AttendanceDrawer({ rec, onClose, canManage, canEditTime=false, canDeleteTime=false, onChanged }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [reqForm, setReqForm] = useState(false);
  const dtLocal = (iso) => (iso ? iso.slice(0, 16) : '');
  const [form, setForm] = useState({
    checkIn: dtLocal(rec.checkIn), checkOut: dtLocal(rec.checkOut),
    notes: rec.notes || '',
  });

  async function save() {
    setBusy(true); setErr(null);
    try {
      await editAttendance(rec.id, {
        checkIn: form.checkIn || null,
        checkOut: form.checkOut || null,
        notes: form.notes,
      });
      onChanged && onChanged();
    } catch (e) { setErr('Lưu thất bại (' + e.message + ').'); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!await uiConfirm('Xóa bản ghi chấm công ngày ' + fmtDate(rec.date) + ' của ' + rec.name + '?')) return;
    setBusy(true); setErr(null);
    try {
      await deleteAttendance(rec.id);
      onChanged && onChanged();
    } catch (e) { setErr('Xóa thất bại (' + e.message + ').'); }
    finally { setBusy(false); }
  }

  const [stLabel, stKind] = attStatus(rec.statusKey);
  const img = (field) => {
    const isShift = rec.rowType === 'ot' || rec.rowType === 'ctv';
    const model = isShift ? 'hocba.shift.attendance' : 'hocba.attendance';
    const id = isShift ? rec.attId : rec.id;
    const photoField = isShift ? (field === 'check_in_photo' ? 'check_in_photo' : 'check_out_photo') : field;
    return `/web/image/${model}/${id}/${photoField}`;
  };
  return (
    <Modal onClose={onClose}>
      <div className="drawer-head" style={{ background: '#FFFFFF', borderBottom: '1px solid #F1F5F9', padding: '18px 24px' }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#0F172A' }}>{rec.name}</h2>
            <Badge kind={stKind} dot>{stLabel}</Badge>
            {rec.needsReview && <Badge kind="amber" dot>Cần xem lại</Badge>}
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
            {rec.code} · {rec.depName} · <strong>{fmtDate(rec.date)}</strong>
          </div>
        </div>
        <button className="icon-btn" onClick={onClose}><Icon name="x" size={20} /></button>
      </div>

      <div style={{ padding: '20px 24px', maxHeight: '65vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Visual Check-in -> Check-out Timeline Strip */}
        <div style={{
          display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 16,
          padding: '16px 20px', borderRadius: 16, background: '#F8FAFC', border: '1px solid #E2E8F0',
        }}>
          <div>
            <div className="muted" style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase' }}>Check-in thực tế</div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>
              {fmtTime(rec.checkIn)}
            </div>
            {rec.lateMinutes > 0 && (
              <div style={{ fontSize: 12, fontWeight: 600, color: '#D97706', marginTop: 2 }}>Đi muộn +{fmtMin(rec.lateMinutes)}</div>
            )}
          </div>

          <div style={{ textAlign: 'center', padding: '6px 14px', borderRadius: 999, background: '#EEF2FF', color: '#4F46E5', fontSize: 12.5, fontWeight: 700 }}>
            {rec.workingHours || 0} giờ
          </div>

          <div style={{ textAlign: 'right' }}>
            <div className="muted" style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase' }}>Check-out thực tế</div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>
              {fmtTime(rec.checkOut)}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              Dự kiến ra: {fmtTime(rec.expectedCheckOut)}
            </div>
          </div>
        </div>

        {/* 4 Pastel Metric Tiles */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
          <div style={{ padding: '12px 14px', borderRadius: 14, background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#166534' }}>Ngày công</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: '#15803D', marginTop: 4 }}>{fmtCredit(rec.workCredit) || '—'}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 14, background: '#FFFBEB', border: '1px solid #FDE68A' }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#92400E' }}>Về sớm</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: '#D97706', marginTop: 4 }}>{fmtMin(rec.earlyLeaveMinutes)}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 14, background: '#FEF2F2', border: '1px solid #FECACA' }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#991B1B' }}>Thiếu công</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: '#DC2626', marginTop: 4 }}>{fmtMin(rec.missingMinutes)}</div>
          </div>
          <div style={{ padding: '12px 14px', borderRadius: 14, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#475569' }}>Cờ kiểm tra</div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
              {rec.faceSuspect && <Badge kind="red">Mặt nghi ngờ</Badge>}
              {rec.outOfZone && <Badge kind="red">Ngoài vùng VP</Badge>}
              {rec.outOfWindow && <Badge kind="amber">Ngoài giờ</Badge>}
              {!rec.faceSuspect && !rec.outOfZone && !rec.outOfWindow && <span className="muted" style={{ fontSize: 12 }}>Hợp lệ</span>}
            </div>
          </div>
        </div>

        {rec.notes && (
          <div style={{ padding: '14px 16px', background: '#FFFBEB', borderRadius: 14, border: '1px solid #FDE68A' }}>
            <div style={{ color: '#B45309', fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>Lý do / Ghi chú giải trình</div>
            <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5, color: '#0F172A', lineHeight: 1.5 }}>{rec.notes}</div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 16, marginTop: 20, flexWrap: 'wrap' }}>
          {rec.hasImg && (
            <figure style={{ margin: 0 }}>
              <img src={img('check_in_photo')} alt="check-in" style={{ width: 200, borderRadius: 10, display: 'block' }} />
              <figcaption className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Ảnh check-in {rec.checkInMapUrl && <a href={rec.checkInMapUrl} target="_blank" rel="noreferrer"><Icon name="pin" size={13} /> bản đồ</a>}
              </figcaption>
            </figure>
          )}
          {rec.hasCheckOutImg && (
            <figure style={{ margin: 0 }}>
              <img src={img('check_out_photo')} alt="check-out" style={{ width: 200, borderRadius: 10, display: 'block' }} />
              <figcaption className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Ảnh check-out {rec.checkOutMapUrl && <a href={rec.checkOutMapUrl} target="_blank" rel="noreferrer"><Icon name="pin" size={13} /> bản đồ</a>}
              </figcaption>
            </figure>
          )}
        </div>
      </div>

        {canManage && canEditTime && !editing && (
          <div className="between" style={{ padding: '14px 24px', borderTop: '1px solid #F1F5F9', background: '#FAFBFD' }}>
            {canDeleteTime && <button className="btn btn-sm" style={{ color: '#DC2626', borderColor: '#FECACA', background: '#FEF2F2' }} disabled={busy} onClick={remove}>Xóa bản ghi</button>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-sm" onClick={onClose}>Đóng</button>
              <button className="btn btn-primary btn-sm" onClick={() => setEditing(true)}>Chỉnh sửa công</button>
            </div>
          </div>
        )}
        {canManage && canEditTime && editing && (
          <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ fontSize: 12.5 }}>Check-in
              <input type="datetime-local" className="sel" value={form.checkIn}
                onChange={(e) => setForm({ ...form, checkIn: e.target.value })} />
            </label>
            <label style={{ fontSize: 12.5 }}>Check-out
              <input type="datetime-local" className="sel" value={form.checkOut}
                onChange={(e) => setForm({ ...form, checkOut: e.target.value })} />
            </label>
            <label style={{ fontSize: 12.5 }}>Ghi chú
              <textarea className="sel" rows={2} value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            {err && <div style={{ color: 'var(--red-600)', fontSize: 12.5 }}>{err}</div>}
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={save}>Lưu</button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setEditing(false)}>Hủy</button>
            </div>
          </div>
        )}
        {!canManage && (
          <div style={{ display: 'flex', gap: 10, padding: '14px 24px', borderTop: '1px solid var(--border)' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setReqForm(true)}>Gửi đơn sửa</button>
          </div>
        )}
        {reqForm && (
          <RequestForm attendanceId={rec.id} requestDate={rec.date}
            checkIn={rec.checkIn} checkOut={rec.checkOut}
            onClose={() => setReqForm(false)}
            onSaved={() => { setReqForm(false); onChanged && onChanged(); }} />
        )}
    </Modal>
  );
}
