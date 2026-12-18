/* Form gửi đơn sửa chấm công (Gói 3). Chỉ mở từ một bản ghi chấm công có sẵn
   (AttendanceDrawer truyền attendanceId + requestDate). */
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
    if (!form.requestDate || !form.checkIn || !form.checkOut) { setErr('Nhập ngày, giờ vào và giờ ra thực tế.'); return; }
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
      <div className="drawer-head" style={{ background: '#F0F5F0', borderBottom: '1px solid #BDC9C2', padding: '18px 24px', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#181D1A' }}>
            {attendanceId ? 'Gửi đơn sửa chấm công' : 'Bổ sung ngày quên chấm công'}
          </h2>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: '#3E4944' }}>
            Điền ngày công, giờ vào/ra thực tế và lý do giải trình để quản lý phê duyệt
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng"><Icon name="x" size={18} /></button>
      </div>

      <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="rf-date" style={{ fontSize: 13, fontWeight: 600, color: '#181D1A' }}>Ngày công</label>
          <input id="rf-date" type="date" className="sel" style={{ width: '100%', height: 40 }} value={form.requestDate} disabled={!!attendanceId}
            onChange={(e) => setForm({ ...form, requestDate: e.target.value })} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label htmlFor="rf-in" style={{ fontSize: 13, fontWeight: 600, color: '#181D1A' }}>Giờ vào thực tế</label>
            <input id="rf-in" type="time" className="sel" style={{ width: '100%', height: 40 }} value={form.checkIn}
              onChange={(e) => setForm({ ...form, checkIn: e.target.value })} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label htmlFor="rf-out" style={{ fontSize: 13, fontWeight: 600, color: '#181D1A' }}>Giờ ra thực tế</label>
            <input id="rf-out" type="time" className="sel" style={{ width: '100%', height: 40 }} value={form.checkOut}
              onChange={(e) => setForm({ ...form, checkOut: e.target.value })} />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="rf-reason" style={{ fontSize: 13, fontWeight: 600, color: '#181D1A' }}>Lý do</label>
          <textarea id="rf-reason" className="sel" style={{ width: '100%', padding: '10px 12px', resize: 'vertical' }} rows={3}
            placeholder="Nhập lý do quên chấm công / cần điều chỉnh giờ..."
            value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </div>

        {err && <div style={{ padding: '8px 12px', borderRadius: 8, background: '#FFDAD6', color: '#93000A', fontSize: 13, fontWeight: 500 }}>{err}</div>}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', borderTop: '1px solid #BDC9C2', background: '#F6FAF6' }}>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
          {busy ? 'Đang gửi…' : 'Gửi đơn'}
        </button>
      </div>
    </Modal>
  );
}
