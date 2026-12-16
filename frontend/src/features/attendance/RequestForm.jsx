/* Form gửi đơn sửa chấm công (Gói 3). Chỉ mở từ một bản ghi chấm công có sẵn
   (AttendanceDrawer truyền attendanceId + requestDate). Không hỗ trợ ngày trống. */
import { useState } from 'react';
import Modal from '../../components/Modal';
import Icon from '../../components/Icon';
import { createRequest } from '../../api/attendance';

/* Helper: trích HH:MM từ chuỗi ISO local ('YYYY-MM-DDTHH:MM[:SS]') và ghép lại
   với requestDate để người dùng không thể vô tình sửa lệch sang ngày khác. */
const extractTime = (iso) => (iso && iso.length >= 16 ? iso.slice(11, 16) : '');
const combineDateTime = (dateStr, timeStr) =>
  dateStr && timeStr ? `${dateStr}T${timeStr}` : null;

export default function RequestForm({ attendanceId, requestDate, checkIn, checkOut, onClose, onSaved }) {
  const [form, setForm] = useState({
    requestDate: requestDate || '',
    checkIn: extractTime(checkIn),
    checkOut: extractTime(checkOut),
    reason: '',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function submit() {
    if (!attendanceId) { setErr('Đơn phải gắn với một bản ghi chấm công.'); return; }
    if (!form.reason.trim()) { setErr('Vui lòng nhập lý do.'); return; }
    if (form.checkIn && form.checkOut && form.checkOut <= form.checkIn) {
      setErr('Giờ ra đề xuất phải sau giờ vào đề xuất.');
      return;
    }
    setBusy(true); setErr(null);
    try {
      await createRequest({
        attendanceId,
        requestDate: form.requestDate,
        checkIn: combineDateTime(form.requestDate, form.checkIn),
        checkOut: combineDateTime(form.requestDate, form.checkOut),
        reason: form.reason.trim(),
      });
      onSaved && onSaved();
      onClose();
    } catch (e) {
      setErr('Gửi đơn thất bại (' + e.message + ').');
    } finally { setBusy(false); }
  }

  return (
    <Modal onClose={onClose}>
      <div className="drawer-head" style={{ background: 'linear-gradient(120deg,var(--red-50),#fff)' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, flex: 1 }}>
          Gửi đơn sửa chấm công
        </h2>
        <button className="icon-btn" onClick={onClose}><Icon name="x" size={20} /></button>
      </div>
      <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ fontSize: 12.5 }}>Ngày công
          <input type="date" className="sel" value={form.requestDate} disabled
            onChange={(e) => setForm({ ...form, requestDate: e.target.value })} />
        </label>
        <label style={{ fontSize: 12.5 }}>Giờ vào đề xuất
          <input type="time" className="sel" value={form.checkIn}
            onChange={(e) => setForm({ ...form, checkIn: e.target.value })} />
        </label>
        <label style={{ fontSize: 12.5 }}>Giờ ra đề xuất
          <input type="time" className="sel" value={form.checkOut}
            onChange={(e) => setForm({ ...form, checkOut: e.target.value })} />
        </label>
        <label style={{ fontSize: 12.5 }}>Lý do
          <textarea className="sel" rows={3} value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </label>
        {err && <div style={{ color: 'var(--red-600)', fontSize: 12.5 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={submit}>Gửi đơn</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onClose}>Hủy</button>
        </div>
      </div>
    </Modal>
  );
}
