import { useEffect, useState } from 'react';
import { uiConfirm, uiPrompt } from '../../utils/dialog';

const url = '/hocba-hrm/api/attendance/my-confirmations';
export default function MyAttendanceReplies() {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then(r => r.ok ? r.json() : null)
      .then(d => setRows(d?.rows || [])).catch(e => { if (e.name !== 'AbortError') setError('Không tải được yêu cầu xác nhận.'); });
    return () => controller.abort();
  }, []);
  async function reply(row, action) {
    const note = action === 'dispute' ? (await uiPrompt('Ngày và nội dung cần điều chỉnh'))?.trim() : '';
    if (action === 'dispute' ? !note : !(await uiConfirm('Xác nhận công ' + row.name + '?'))) return;
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, version: row.version, action, note }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message || 'Chưa lưu được phản hồi.');
      setError('');
      setRows(list => list.filter(r => r.id !== row.id));
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <>
      {error && <p role="alert" style={{ color: 'var(--st-error)', margin: 0 }}>{error}</p>}
      {rows.map(row => (
        <section key={row.id} className="st-banner">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <strong style={{ fontSize: 15, color: 'var(--st-ink)' }}>Xác nhận bảng công {row.name} · Hạn {row.deadline}</strong>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--st-ink-sub)' }}>{row.summary}</p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="st-btn st-btn-danger" disabled={busy} onClick={() => reply(row, 'dispute')}>Báo sai sót</button>
            <button type="button" className="st-btn st-btn-primary" disabled={busy} onClick={() => reply(row, 'confirm')}>Xác nhận bảng công đúng</button>
          </div>
        </section>
      ))}
    </>
  );
}
