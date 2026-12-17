/* Form đăng ký ca làm việc (Gói 4A). User chọn giờ vào/ra (datetime-local),
   loại ca (CTV/OT), lý do. Manager: chọn NV theo mã/tên để thêm ca hộ. */
import { useState } from 'react';
import Modal from '../../components/Modal';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { createShift, searchEmployees } from '../../api/attendance';

export default function ShiftForm({ canManage, me, onClose, onSaved }) {
  const isCtvUser = me && !me.canManage && !me.isOfficial && !me.isTeacher;
  const [form, setForm] = useState({
    start: '', end: '',
    shiftType: canManage ? 'ot' : (isCtvUser ? 'ctv' : 'ot'),
    otLevel: '100', reason: ''
  });
  const [isMulti, setIsMulti] = useState(false);
  const [multi, setMulti] = useState({ startTime: '08:00', endTime: '12:00', dates: [] });
  const [newDate, setNewDate] = useState('');
  const [emp, setEmp] = useState(null);          // {id, code, name}
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function doSearch(text) {
    setQ(text); setEmp(null);
    if (!text.trim()) { setOpts([]); return; }
    try { const d = await searchEmployees(text); setOpts(d.rows || []); }
    catch { setOpts([]); }
  }

  async function submit() {
    if (canManage && !emp) { setErr('Vui lòng chọn nhân viên.'); return; }

    const payloads = [];
    if (isMulti) {
      if (multi.dates.length === 0) { setErr('Vui lòng chọn ít nhất một ngày.'); return; }
      if (!multi.startTime || !multi.endTime) { setErr('Vui lòng chọn giờ vào/ra.'); return; }
      multi.dates.forEach(d => {
        payloads.push({
          empId: canManage && emp ? emp.id : undefined,
          start: `${d}T${multi.startTime}`,
          end: `${d}T${multi.endTime}`,
          shiftType: form.shiftType, otLevel: form.otLevel,
          reason: form.reason.trim(),
        });
      });
    } else {
      if (!form.start || !form.end) { setErr('Vui lòng chọn giờ bắt đầu và kết thúc.'); return; }
      payloads.push({
        empId: canManage && emp ? emp.id : undefined,
        start: form.start, end: form.end,
        shiftType: form.shiftType, otLevel: form.otLevel,
        reason: form.reason.trim(),
      });
    }

    setBusy(true); setErr(null);
    try {
      await Promise.all(payloads.map(p => createShift(p)));
      onSaved && onSaved();
      onClose();
    } catch (e) {
      setErr('Đăng ký ca thất bại (' + e.message + ').');
    } finally { setBusy(false); }
  }

  const addMultiDate = () => {
    if (!newDate) return;
    if (multi.dates.includes(newDate)) return;
    setMulti({ ...multi, dates: [...multi.dates, newDate].sort() });
    setNewDate('');
  };
  const removeMultiDate = (d) => {
    setMulti({ ...multi, dates: multi.dates.filter(x => x !== d) });
  };

  return (
    <Modal onClose={onClose}>
      <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
            {canManage ? 'Thêm ca cho nhân viên' : 'Đăng ký ca làm việc'}
          </h2>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
            Đăng ký lịch làm thêm (OT) hoặc ca cộng tác viên (CTV)
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose}
          style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer', flexShrink: 0 }}>
          <Icon name="x" size={18} />
        </button>
      </div>

      <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '75vh', overflowY: 'auto' }}>
        {canManage && (
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>
              Nhân viên (mã hoặc tên) <span style={{ color: '#DC2626' }}>*</span>
            </label>
            {emp ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 10, background: '#EEF2FF', border: '1px solid #C7D2FE' }}>
                <div>
                  <span style={{ fontWeight: 700, color: '#1E1B4B', fontSize: 13.5 }}>{emp.name}</span>
                  <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{emp.code}</span>
                </div>
                <button type="button" className="btn btn-sm" style={{ background: '#FFFFFF' }} onClick={() => { setEmp(null); setQ(''); }}>Đổi</button>
              </div>
            ) : (
              <>
                <input value={q} placeholder="VD: HB.01 hoặc Nguyễn Thị Thu Hà…"
                  onChange={(e) => doSearch(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
                {opts.length > 0 && (
                  <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, marginTop: 6, maxHeight: 160, overflowY: 'auto', background: '#FFFFFF' }}>
                    {opts.map((o) => (
                      <button key={o.id} type="button" onClick={() => { setEmp(o); setOpts([]); }}
                        style={{ display: 'flex', justifyContent: 'space-between', width: '100%', textAlign: 'left', padding: '8px 12px', background: 'none', border: 'none', borderBottom: '1px solid #F1F5F9', cursor: 'pointer' }}>
                        <span style={{ fontWeight: 600, fontSize: 13 }}>{o.name}</span>
                        <span className="muted" style={{ fontSize: 12 }}>{o.code}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: form.shiftType === 'ot' ? '1fr 1fr' : '1fr', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Loại ca</label>
            <select value={form.shiftType} disabled={!canManage}
              onChange={(e) => setForm({ ...form, shiftType: e.target.value, otLevel: e.target.value === 'ctv' ? '100' : form.otLevel })}
              style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, background: '#FFFFFF' }}>
              {canManage ? (
                <>
                  <option value="ot">Tăng ca (OT)</option>
                  <option value="ctv">Ca CTV</option>
                </>
              ) : me?.isOfficial ? (
                <option value="ot">Tăng ca (OT)</option>
              ) : (
                <option value="ctv">Ca CTV</option>
              )}
            </select>
          </div>
          {form.shiftType === 'ot' && (
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Mức hệ số</label>
              <select value={form.otLevel} onChange={(e) => setForm({ ...form, otLevel: e.target.value })}
                style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, background: '#FFFFFF' }}>
                <option value="150">150% (OT Ngày thường)</option>
                <option value="200">200% (OT Cuối tuần)</option>
                <option value="300">300% (OT Ngày lễ)</option>
                <option value="100">100% (Ca chuẩn)</option>
              </select>
            </div>
          )}
        </div>

        <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: '#334155' }}>
          <input type="checkbox" checked={isMulti} onChange={(e) => setIsMulti(e.target.checked)} />
          <span style={{ fontWeight: 600 }}>Đăng ký lặp lại cho nhiều ngày</span>
        </label>

        {!isMulti ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Bắt đầu</label>
              <input type="datetime-local" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13, boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Kết thúc</label>
              <input type="datetime-local" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13, boxSizing: 'border-box' }} />
            </div>
          </div>
        ) : (
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', padding: 14, borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>Giờ vào</label>
                <input type="time" value={multi.startTime} onChange={(e) => setMulti({ ...multi, startTime: e.target.value })}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>Giờ ra</label>
                <input type="time" value={multi.endTime} onChange={(e) => setMulti({ ...multi, endTime: e.target.value })}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 4 }}>Chọn các ngày</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)}
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 10, border: '1px solid #CBD5E1' }} />
                <button type="button" className="btn btn-sm" onClick={addMultiDate}>+ Thêm ngày</button>
              </div>
            </div>
            {multi.dates.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {multi.dates.map(d => (
                  <Badge key={d} kind="gray" style={{ padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 4 }}>
                    {d.split('-').reverse().join('/')}
                    <Icon name="x" size={12} style={{ cursor: 'pointer' }} onClick={() => removeMultiDate(d)} />
                  </Badge>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Lý do</label>
          <textarea rows={2} value={form.reason} placeholder="Nhập nội dung công việc / lý do làm thêm..."
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
        </div>
        {err && <div style={{ color: '#DC2626', fontSize: 12.5 }}>{err}</div>}
      </div>

      <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
          {canManage ? 'Thêm ca' : 'Đăng ký ca'}
        </button>
      </div>
    </Modal>
  );
}
