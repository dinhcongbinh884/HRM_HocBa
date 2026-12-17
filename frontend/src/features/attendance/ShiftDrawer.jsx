/* Chi tiết 1 ca (Gói 4A). Manager + ca pending: override giờ/loại/hệ số +
   Duyệt/Từ chối. Owner + ca pending: nút Hủy. Còn lại: xem trạng thái. */
import { useState } from 'react';
import Modal from '../../components/Modal';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { fmtDate } from '../../utils/format';
import { fmtTime } from './util';
import { approveShift, rejectShift, cancelShift } from '../../api/attendance';

const STATE_LABEL = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };
const STATE_KIND = { pending: 'amber', approved: 'green', rejected: 'red' };

export default function ShiftDrawer({ shift, canManage, onClose, onChanged }) {
  const isPending = shift.state === 'pending';
  const canAct = !shift.locked && isPending;   // chỉ duyệt/từ chối khi đang Chờ duyệt
  const [start, setStart] = useState(shift.start ? shift.start.slice(0, 16) : '');
  const [end, setEnd] = useState(shift.end ? shift.end.slice(0, 16) : '');
  const [stype, setStype] = useState(shift.shiftType);
  const [level, setLevel] = useState(shift.otLevel);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function decide(approve) {
    if (!approve && !note.trim()) {
      setErr('Vui lòng nhập lý do từ chối vào ô Ghi chú duyệt.');
      return;
    }
    setBusy(true); setErr(null);
    try {
      const body = approve
        ? { start: start || null, end: end || null, shiftType: stype, otLevel: level, reviewNote: note }
        : { reviewNote: note };
      await (approve ? approveShift(shift.id, body) : rejectShift(shift.id, body));
      onChanged && onChanged();
    } catch (e) { setErr('Thao tác thất bại (' + e.message + ').'); }
    finally { setBusy(false); }
  }

  async function cancel() {
    setBusy(true); setErr(null);
    try {
      await cancelShift(shift.id);
      onChanged && onChanged();
    } catch (e) { setErr('Hủy thất bại (' + e.message + ').'); }
    finally { setBusy(false); }
  }

  return (
    <Modal onClose={onClose}>
      <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>{shift.empName}</h2>
            <Badge kind={STATE_KIND[shift.state]} dot>{STATE_LABEL[shift.state]}</Badge>
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
            {shift.code} · {shift.depName}
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose}
          style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer', flexShrink: 0 }}>
          <Icon name="x" size={18} />
        </button>
      </div>

      <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '10px 12px' }}>
            <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Bắt đầu</div>
            <div className="mono" style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{fmtDate(shift.start.slice(0, 10))} {fmtTime(shift.start)}</div>
          </div>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '10px 12px' }}>
            <div className="muted" style={{ fontSize: 11, fontWeight: 600 }}>Kết thúc</div>
            <div className="mono" style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{fmtTime(shift.end)}</div>
          </div>
          <div style={{ background: '#EEF2FF', border: '1px solid #C7D2FE', borderRadius: 12, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#4338CA' }}>Loại ca</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#312E81', marginTop: 3 }}>{shift.shiftType === 'ctv' ? 'Ca CTV' : 'Tăng ca (OT)'}</div>
          </div>
          <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 12, padding: '10px 12px' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#166534' }}>Hệ số</div>
            <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: '#15803D', marginTop: 3 }}>×{shift.rate}</div>
          </div>
        </div>

        {shift.reason && (
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 12, padding: '10px 14px' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#92400E', textTransform: 'uppercase', marginBottom: 3 }}>Lý do đăng ký</div>
            <div style={{ fontSize: 13.5, color: '#78350F' }}>{shift.reason}</div>
          </div>
        )}

        {(shift.checkIn || shift.checkOut) && (
          <div style={{ padding: '12px 14px', background: '#F8FAFC', borderRadius: 12, border: '1px solid #E2E8F0' }}>
            <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 8, color: '#334155' }}>Dữ liệu chấm công thực tế</div>
            <div style={{ display: 'flex', gap: 24 }}>
              <div><span className="muted" style={{ fontSize: 12 }}>Giờ vào: </span><b className="mono">{fmtTime(shift.checkIn)}</b></div>
              <div><span className="muted" style={{ fontSize: 12 }}>Giờ ra: </span><b className="mono">{fmtTime(shift.checkOut)}</b></div>
            </div>
            {shift.notes && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #E2E8F0', fontSize: 13, color: '#475569' }}>
                {shift.notes}
              </div>
            )}
          </div>
        )}

        {!canManage && !isPending && shift.reviewNote && (
          <div className="muted" style={{ fontSize: 12.5 }}>Ghi chú duyệt: {shift.reviewNote}</div>
        )}

        {shift.locked && (
          <div className="muted" style={{ fontSize: 12.5 }}>
            Đã quá hạn thao tác (trước giờ bắt đầu 1 phút) — không thể sửa/duyệt/từ chối.
          </div>
        )}

        {canManage && canAct && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 12, borderTop: '1px solid #E2E8F0' }}>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
              Ghi chú duyệt / Lý do từ chối
            </label>
            <textarea rows={2} placeholder="Nhập ghi chú duyệt (hoặc bắt buộc nhập lý do nếu từ chối)..." value={note} onChange={(e) => setNote(e.target.value)}
              style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
            {err && <div style={{ color: '#DC2626', fontSize: 12.5 }}>{err}</div>}
          </div>
        )}
      </div>

      <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
        {canManage && canAct && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" disabled={busy}
              style={{ background: '#FEF2F2', color: '#DC2626', borderColor: '#FECACA', fontWeight: 600 }}
              onClick={() => decide(false)}>
              Từ chối
            </button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => decide(true)}>
              Duyệt ca
            </button>
          </div>
        )}
        {!canManage && isPending && !shift.locked && (
          <button type="button" className="btn" disabled={busy}
            style={{ background: '#FEF2F2', color: '#DC2626', borderColor: '#FECACA', fontWeight: 600 }}
            onClick={cancel}>
            Hủy ca
          </button>
        )}
      </div>
    </Modal>
  );
}
