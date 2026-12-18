/* Chấm công của tôi — giao diện chuẩn Stitch (ch_m_c_ng_c_a_t_i_h_c_b_hrm/code.html)
   1/3 Today Check-in Card + 2/3 4-KPI Strip + Bảng lịch sử chấm công tháng hiện tại.
   Camera FaceID chỉ bật trong Modal khi nhân viên bấm Chấm vào / Chấm ra / Đăng ký khuôn mặt. */
import { useState, useEffect } from 'react';
import Icon from '../../components/Icon';
import { useFaceApi } from './useFaceApi';
import { enrollFace, checkIn, checkOut, fetchMyHistoryFull } from '../../api/attendance';
import { fmtDate } from '../../utils/format';
import { fmtTime, attStatus, currentMonth, fmtCredit } from './util';
import AttendanceDrawer from './AttendanceDrawer';

function CameraModal({ mode, enrolled, onClose, onSuccess }) {
  const { videoRef, ready, camError, capture } = useFaceApi();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [pendingCheck, setPendingCheck] = useState(null);
  const [note, setNote] = useState('');

  async function run(finalNote = null) {
    setBusy(true); setMsg(null);
    try {
      const cap = pendingCheck?.cap || await capture();
      if (!cap) { setMsg({ kind: 'err', text: 'Camera chưa sẵn sàng.' }); return; }
      if (cap.error === 'no_face') { setMsg({ kind: 'warn', text: 'Không phát hiện khuôn mặt. Vui lòng nhìn thẳng vào camera.' }); return; }

      if (!enrolled) {
        await enrollFace(cap.photo, cap.descriptor);
      }

      const res = await (mode === 'in' ? checkIn({ ...cap, note: finalNote }) : checkOut({ ...cap, note: finalNote }));
      const flags = [];
      if (res.faceSuspect) flags.push('khuôn mặt nghi ngờ');
      if (res.outOfZone) flags.push('ngoài vùng văn phòng');
      if (res.outOfWindow) flags.push('ngoài khung giờ');

      if (flags.length > 0 && !finalNote) {
        setPendingCheck({ cap, flags });
        setMsg({ kind: 'warn', text: 'Phát hiện: ' + flags.join(', ') + '. Vui lòng nhập lý do bên dưới.' });
        setBusy(false);
        return;
      }
      onSuccess((mode === 'in' ? 'Đã check-in' : 'Đã check-out') + (flags.length ? ' (' + flags.join(', ') + ')' : ' thành công'));
    } catch (e) {
      setMsg({ kind: 'err', text: e.message || 'Thao tác thất bại.' });
    } finally { setBusy(false); }
  }

  const title = mode === 'in' ? 'Chấm vào (Check-in)' : 'Chấm ra (Check-out)';
  return (
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(24,29,26,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="st-card" style={{ width: '100%', maxWidth: 640, padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--st-border)', paddingBottom: 10 }}>
          <h3 style={{ fontSize: 16, fontWeight: 600 }}>{title}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--st-ink-sub)' }}>
            <Icon name="x" size={18} />
          </button>
        </div>
        <div style={{ borderRadius: 10, overflow: 'hidden', background: '#101412' }}>
          <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', display: 'block', aspectRatio: '4 / 3', objectFit: 'cover' }} />
        </div>
        {camError && <div style={{ padding: 10, borderRadius: 8, background: 'var(--st-error-bg)', color: 'var(--st-on-error)', fontSize: 13 }}>{camError}</div>}
        {!ready && !camError && <div style={{ fontSize: 12.5, color: 'var(--st-muted)' }}>Đang khởi tạo camera &amp; nhận diện khuôn mặt…</div>}
        {pendingCheck && (
          <textarea className="sel" rows={2} placeholder="Nhập lý do giải thích..." value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
        )}
        {msg && <div style={{ fontSize: 13, fontWeight: 600, color: msg.kind === 'warn' ? 'var(--st-warning)' : 'var(--st-error)' }}>{msg.text}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10, borderTop: '1px solid var(--st-border)' }}>
          <button type="button" className="st-btn" onClick={onClose}>Hủy</button>
          <button type="button" className="st-btn st-btn-primary" disabled={busy || !ready || (pendingCheck && !note.trim())} onClick={() => run(pendingCheck ? note : null)}>
            {busy ? 'Đang xử lý…' : pendingCheck ? 'Gửi & Xác nhận' : title}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CheckInPanel({ me, onChanged, onGoTab }) {
  const [camMode, setCamMode] = useState(null); // 'enroll' | 'in' | 'out' | null
  const [toast, setToast] = useState('');
  const [hist, setHist] = useState(null);
  const [sel, setSel] = useState(null);
  const month = currentMonth();

  useEffect(() => {
    fetchMyHistoryFull(month, 'all').then(setHist).catch(() => {});
  }, [month, me?.today?.checkIn, me?.today?.checkOut]);

  const p = me.policy || {};
  const t = me.today;
  const [stLabel, stKind] = attStatus(t ? t.statusKey : 'none');
  const badgeCls = stKind === 'green' ? 'success' : stKind === 'amber' ? 'warning' : stKind === 'red' ? 'error' : 'neutral';
  const todayLabel = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

  const summary = hist?.summary || {};
  const rows = hist?.rows || [];
  const lateCount = rows.filter((r) => (r.lateMinutes || 0) > 0 || (r.earlyLeaveMinutes || 0) > 0).length;
  const lateMins = rows.reduce((s, r) => s + (r.lateMinutes || 0) + (r.earlyLeaveMinutes || 0), 0);

  const primaryAction = !(t && t.checkIn)
    ? { mode: 'in', label: 'Check-in', icon: 'checkCircle' }
    : !(t && t.checkOut)
      ? { mode: 'out', label: 'Check-out', icon: 'logout' }
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {toast && (
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--st-success-bg)', color: 'var(--st-on-success)', fontSize: 13.5, fontWeight: 600 }}>
          {toast}
        </div>
      )}

      {/* Row 1: Compact Today Check-in Card + 4 Compact KPI Cards */}
      <section style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1.05fr) minmax(0, 1.95fr)', gap: 14, alignItems: 'center' }}>
        <div className="st-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--st-primary)' }}>Hôm nay • {todayLabel}</span>
              <h2 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--st-ink)' }}>
                Ca Hành chính ({p.checkInStart || '08:30'} – {p.checkOutEnd || '17:30'})
              </h2>
              <span style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>{me.name}</span>
            </div>
            <span className={`st-badge ${badgeCls}`}>{stLabel}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--st-border)', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 11.5, color: 'var(--st-ink-sub)' }}>Giờ vào</span>
                <span className="st-mono" style={{ fontSize: 18, fontWeight: 700, color: t && t.checkIn ? 'var(--st-ink)' : 'var(--st-muted)' }}>{fmtTime(t && t.checkIn)}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: 11.5, color: 'var(--st-ink-sub)' }}>Giờ ra</span>
                <span className="st-mono" style={{ fontSize: 18, fontWeight: 700, color: t && t.checkOut ? 'var(--st-ink)' : 'var(--st-muted)' }}>{fmtTime(t && t.checkOut)}</span>
              </div>
            </div>
            {primaryAction ? (
              <button type="button" className="st-btn st-btn-primary" onClick={() => setCamMode(primaryAction.mode)}>
                <Icon name={primaryAction.icon} size={16} />
                <span>{primaryAction.label}</span>
              </button>
            ) : (
              <span className="st-badge success">Hoàn tất hôm nay</span>
            )}
          </div>
        </div>

        <div className="st-kpi-grid">
          <div className="st-kpi primary">
            <span className="st-kpi-label">Công thực tế</span>
            <span className="st-kpi-val">{summary.netCredit ?? summary.totalCredit ?? 0}</span>
            <span className="st-kpi-sub">{summary.daysPresent ?? 0} ngày có mặt</span>
          </div>
          <div className="st-kpi warning">
            <span className="st-kpi-label">Đi muộn / Về sớm</span>
            <span className="st-kpi-val">{lateCount} lần</span>
            <span className="st-kpi-sub">{lateMins > 0 ? `Tổng ${lateMins} phút` : 'Đúng giờ 100%'}</span>
          </div>
          <div className="st-kpi success">
            <span className="st-kpi-label">Giờ OT đã duyệt</span>
            <span className="st-kpi-val">{summary.otHours ?? 0} giờ</span>
            <span className="st-kpi-sub">Công OT: {summary.congOt ?? 0}</span>
          </div>
          <div className="st-kpi accent">
            <span className="st-kpi-label">Thiếu công</span>
            <span className="st-kpi-val">{summary.deficitCredit ?? 0} công</span>
            <span className="st-kpi-sub">Tháng {month.split('-').reverse().join('/')}</span>
          </div>
        </div>
      </section>

      {/* Row 2: Monthly Attendance History Table (exact Stitch) */}
      <section className="st-card">
        <div className="st-card-head">
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--st-ink)' }}>
            Lịch sử chấm công tháng {month.split('-')[1]} <span style={{ fontWeight: 400, color: 'var(--st-muted)', fontSize: 13 }}>(8 ngày gần nhất)</span>
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>Bấm vào từng ngày để xem chi tiết lượt chấm</span>
            {onGoTab && (
              <button type="button" className="st-btn" onClick={() => onGoTab('history')}>Xem đầy đủ →</button>
            )}
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Ca làm việc</th>
                <th>Giờ vào – Ra</th>
                <th>Công ghi nhận</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 8).map((r) => {
                const [lbl, kind] = attStatus(r.statusKey);
                const bCls = kind === 'green' ? 'success' : kind === 'amber' ? 'warning' : kind === 'red' ? 'error' : 'neutral';
                return (
                  <tr key={r.rowType + '-' + r.id} onClick={() => setSel(r)} style={{ cursor: 'pointer' }}>
                    <td className="st-mono" style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>{fmtDate(r.date)}</td>
                    <td>{r.shiftLabel || (r.rowType === 'ot' ? 'Làm thêm (OT)' : 'Hành chính')}</td>
                    <td className="st-mono" style={{ whiteSpace: 'nowrap' }}>{fmtTime(r.checkIn)} – {fmtTime(r.checkOut)}</td>
                    <td className="st-mono" style={{ fontWeight: 600 }}>{fmtCredit(r.workCredit)}</td>
                    <td><span className={`st-badge ${bCls}`}>{lbl}</span></td>
                    <td style={{ textAlign: 'right' }}><Icon name="chevR" size={18} /></td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--st-muted)' }}>Chưa có dữ liệu chấm công trong tháng này.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {camMode && (
        <CameraModal
          mode={camMode}
          enrolled={me.enrolled}
          onClose={() => setCamMode(null)}
          onSuccess={(m) => { setCamMode(null); setToast(m); onChanged && onChanged(); }}
        />
      )}
      {sel && <AttendanceDrawer rec={sel} onClose={() => setSel(null)} />}
    </div>
  );
}
