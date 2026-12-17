/* Màn Danh sách đen (Blacklist) — nằm trong tab ⑤ Kho & Tiện ích.
   Hiển thị toàn bộ hồ sơ bị gắn Blacklist (kể cả đã lưu trữ active=False).
   HR User: xem chỉ đọc để tra cứu. HR Manager / Admin: xem + bấm Gỡ Blacklist. */
import { useState, useEffect } from 'react';
import Badge from '../../components/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import Pagination, { usePaged } from '../../components/Pagination';
import { fetchBlacklist, toggleBlacklist } from '../../api/recruitment';
import { uiAlert, uiConfirm } from '../../utils/dialog';

function fmtDt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function BlacklistPanel({ search, onSummaryRefresh }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setErr(null); setData(null);
    fetchBlacklist().then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, []);

  const all = (data && data.rows) || [];
  const filtered = all.filter((r) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return [r.name, r.phone, r.email, r.blacklistReason, r.jobName, r.depName]
      .some((v) => (v || '').toLowerCase().includes(q));
  });
  const pg = usePaged(filtered, [search]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải Danh sách đen…" />;

  const canUnblacklist = !!(data.capabilities && data.capabilities.canBlacklist);

  const handleRemove = async (r) => {
    if (!await uiConfirm(`Gỡ "${r.name}" khỏi Danh sách đen (Blacklist)?`)) return;
    setBusyId(r.id);
    try {
      await toggleBlacklist(r.id, false, '');
      setData((p) => ({ ...p, rows: p.rows.filter((x) => x.id !== r.id) }));
      if (onSummaryRefresh) onSummaryRefresh();
    } catch (e) {
      uiAlert(e.message || 'Không gỡ được Blacklist.');
    } finally { setBusyId(null); }
  };

  return (
    <div>
      <div className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
        Hiển thị <b>toàn bộ</b> ứng viên bị gắn Danh sách đen (gồm cả hồ sơ cũ đã lưu trữ). Hệ thống tự động đối chiếu SĐT &amp; Email chuẩn hóa để cảnh báo nếu người này nộp CV lại.
      </div>
      <div className="card">
        <div className="tbl-wrap tbl-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Ứng viên</th>
                <th>SĐT / Email</th>
                <th>Vị trí · Phòng ban</th>
                <th>Lý do Blacklist</th>
                <th>Người gắn · Thời điểm</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="nm">{r.name || '—'}</span>
                      {!r.active && <Badge kind="gray">Đã lưu trữ</Badge>}
                    </div>
                  </td>
                  <td>
                    <div className="mono" style={{ fontSize: 12.5 }}>{r.phone || '—'}</div>
                    <div className="id">{r.email || '—'}</div>
                  </td>
                  <td>
                    <div style={{ fontSize: 13 }}>{r.jobName || '—'}</div>
                    <div className="id">{r.depName || '—'}</div>
                  </td>
                  <td style={{ maxWidth: 280, color: 'var(--red-700)', fontSize: 12.5, fontWeight: 500 }}>
                    {r.blacklistReason || '—'}
                  </td>
                  <td>
                    <div style={{ fontSize: 12.5 }}>{r.blacklistedBy || '—'}</div>
                    <div className="id mono">{fmtDt(r.blacklistedAt)}</div>
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {canUnblacklist ? (
                      <button
                        className="btn btn-ghost btn-sm"
                        disabled={busyId === r.id}
                        style={{ color: 'var(--green)', fontWeight: 700 }}
                        onClick={() => handleRemove(r)}
                      >
                        {busyId === r.id ? 'Đang gỡ…' : 'Gỡ Blacklist'}
                      </button>
                    ) : (
                      <span className="muted" style={{ fontSize: 12 }}>Chỉ xem</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <EmptyState>Hiện chưa có ứng viên nào trong Danh sách đen.</EmptyState>
        )}
        <Pagination {...pg} />
      </div>
    </div>
  );
}
