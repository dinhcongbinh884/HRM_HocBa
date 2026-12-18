/* Màn Xác nhận & Khóa bảng công cuối tháng (Bước 1 — nối 100% API thật Odoo).
   Hoàn tất Bước 1 để mở khóa Bước 2 (Tính lương). */
import { useState, useEffect, useMemo } from 'react';
import { LoadingState } from '../../components/states';
import PaginationBar from '../../components/PaginationBar';
import { uiConfirm, uiPrompt } from '../../utils/dialog';

const STATUS_META = {
  not_sent: { label: 'Chưa gửi', bg: '#F1F5F9', fg: '#64748B' },
  confirmed: { label: 'Đã xác nhận đúng', bg: '#ECFDF5', fg: '#059669' },
  disputed: { label: 'Báo sai sót', bg: '#FEF2F2', fg: '#DC2626' },
  pending: { label: 'Chờ phản hồi', bg: '#FFFBEB', fg: '#D97706' },
  auto_confirmed: { label: 'Tự động xác nhận', bg: '#EFF6FF', fg: '#2563EB' },
};

async function apiJson(url, opts) {
  const res = await fetch(url, { credentials: 'same-origin', ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || data.error || `HTTP ${res.status}`);
  return data;
}

export default function AttendanceLockView({ onNavigate, workMonth, setWorkMonth, canLock = true }) {
  const month = workMonth.split('-').reverse().join('/');
  const [period, setPeriod] = useState(null);
  const [rows, setRows] = useState(null);
  const [depFilter, setDepFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [unlockModal, setUnlockModal] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolveNote, setResolveNote] = useState('');
  const [logTarget, setLogTarget] = useState(null);
  const [cmsSyncedAt, setCmsSyncedAt] = useState('Chưa đồng bộ trong phiên này');
  const [toast, setToast] = useState('');

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const [mNum, yNum] = month.split('/').map(Number);

  const loadPeriod = () => {
    setRows(null);
    apiJson(`/hocba-hrm/api/attendance/period?month=${mNum}&year=${yNum}`)
      .then((d) => { setPeriod(d.period); setRows(d.rows || []); })
      .catch((e) => { setRows([]); flash(`Lỗi tải kỳ công: ${e.message}`); });
  };

  useEffect(loadPeriod, [month]);

  const periodDraft = !period || period?.state === 'draft';
  const periodConfirming = period?.state === 'confirming';
  const periodLocked = period?.state === 'locked';

  const stats = useMemo(() => {
    const list = rows || [];
    const total = list.length;
    const confirmed = list.filter((r) => r.status === 'confirmed' || r.status === 'auto_confirmed').length;
    const disputed = list.filter((r) => r.status === 'disputed').length;
    const pending = list.filter((r) => r.status === 'pending').length;
    return { total, confirmed, disputed, pending, pct: total ? Math.round((confirmed / total) * 100) : 0 };
  }, [rows]);

  const handleSendToEmployees = async () => {
    if (!(await uiConfirm('Gửi email bảng công tháng ' + month + ' cho những người chưa nhận?'))) return;
    try {
      const d = await apiJson('/hocba-hrm/api/attendance/period/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: mNum, year: yNum }),
      });
      flash(d.message || `Đã gửi bảng công tháng ${month} cho nhân sự đối soát.`);
      loadPeriod();
    } catch (e) {
      flash(e.message);
    }
  };

  const handleRemindPending = async () => {
    try {
      const d = await apiJson('/hocba-hrm/api/attendance/period/remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: mNum, year: yNum }),
      });
      flash(d.message || 'Đã gửi nhắc nhân sự chưa xác nhận.');
    } catch (e) {
      flash(e.message);
    }
  };

  const depOptions = useMemo(() => {
    return [...new Set((rows || []).map((r) => r.dep).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  }, [rows]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return (rows || []).filter((r) => {
      if (depFilter !== 'all' && r.dep !== depFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (kw && !(`${r.name} ${r.code} ${r.dep}`.toLowerCase().includes(kw))) return false;
      return true;
    });
  }, [rows, depFilter, statusFilter, q]);

  const resolveDispute = async (id, note = '') => {
    try {
      await apiJson('/hocba-hrm/api/attendance/period/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, state: 'confirmed', note }),
      });
      setResolveTarget(null);
      setResolveNote('');
      flash(resolveTarget ? 'Đã lưu phản hồi. Kiểm tra công và gửi lại để nhân viên xác nhận.' : 'Đã ghi nhận xác nhận hộ.');
      loadPeriod();
    } catch (e) {
      flash(e.message);
    }
  };

  const handleLock = async () => {
    if (!(await uiConfirm('Khóa công tháng ' + month + '? Hệ thống chỉ tự xác nhận các phiếu đã gửi thành công, hết hạn và không có khiếu nại.'))) return;
    try {
      await apiJson('/hocba-hrm/api/attendance/period/lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: mNum, year: yNum }),
      });
      flash(`Đã khóa bảng công tháng ${month} thành công! Bước 2 (Tính lương) đã sẵn sàng.`);
      loadPeriod();
    } catch (e) {
      flash(e.message);
    }
  };

  const handleUnlock = async () => {
    if (!unlockReason.trim()) {
      flash('Bắt buộc nhập lý do khi mở khóa bảng công.');
      return;
    }
    try {
      await apiJson('/hocba-hrm/api/attendance/period/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: mNum, year: yNum, reason: unlockReason.trim() }),
      });
      setUnlockModal(false);
      setUnlockReason('');
      flash('Đã mở khóa bảng công tháng và lưu vết lý do vào database.');
      loadPeriod();
    } catch (e) {
      flash(e.message);
    }
  };

  const handleCmsSync = async () => {
    try {
      const d = await apiJson('/hocba-hrm/api/attendance/cms/sync', { method: 'POST' });
      setCmsSyncedAt(d.syncedAt || 'Vừa xong');
      flash(d.message || 'Đã đồng bộ dữ liệu CMS.');
      loadPeriod();
    } catch (e) {
      flash(e.message);
    }
  };

  if (!rows) return <LoadingState label="Đang tải bảng xác nhận công tháng từ Odoo…" />;

  return (
    <div className="hb-lock-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {toast && <div className="hb-mini-toast">{toast}</div>}

      {/* Thanh tiến trình 3 bước + Nút hành động chính cùng 1 hàng */}
      <div className="card" style={{ padding: '16px 22px', borderRadius: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{
              width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0,
              background: periodDraft ? '#EEF2FF' : '#ECFDF5', color: periodDraft ? '#4F46E5' : '#059669',
            }}>{periodDraft ? '1' : '✓'}</span>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em', color: periodDraft ? '#4F46E5' : '#059669' }}>
                {periodDraft ? 'BƯỚC 1 · CHƯA GỬI' : 'BƯỚC 1 · ĐÃ GỬI'}
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>Gửi bảng công</div>
            </div>
          </div>

          <div style={{ flex: 1, height: 1.5, background: periodDraft ? '#E2E8F0' : '#A7F3D0', minWidth: 20 }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{
              width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0,
              background: periodLocked ? '#ECFDF5' : periodConfirming ? '#EEF2FF' : '#F1F5F9',
              color: periodLocked ? '#059669' : periodConfirming ? '#4F46E5' : '#94A3B8',
            }}>{periodLocked ? '✓' : '2'}</span>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em', color: periodLocked ? '#059669' : periodConfirming ? '#005F49' : '#94A3B8' }}>
                {periodLocked ? 'BƯỚC 2 · TPNS ĐÃ KHÓA' : periodConfirming ? 'BƯỚC 2 · HCNS ĐỐI SOÁT → TPNS KHÓA' : 'BƯỚC 2 · CHỜ GỬI'}
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: periodDraft ? '#64748B' : '#0F172A', whiteSpace: 'nowrap' }}>Đối soát &amp; Khóa công</div>
            </div>
          </div>

          <div style={{ flex: 1, height: 1.5, background: periodLocked ? '#A7F3D0' : '#E2E8F0', minWidth: 20 }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{
              width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0,
              background: periodLocked ? '#EEF2FF' : '#F1F5F9', color: periodLocked ? '#4F46E5' : '#94A3B8',
            }}>{periodLocked ? '3' : '🔒'}</span>
            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em', color: periodLocked ? '#005F49' : '#94A3B8' }}>
                {periodLocked ? 'BƯỚC 3 · TPNS TÍNH LƯƠNG' : 'BƯỚC 3 · CHỜ KHÓA CÔNG'}
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: periodLocked ? '#0F172A' : '#64748B', whiteSpace: 'nowrap' }}>Đối soát và chốt lương {month}</div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
          {(periodDraft || (periodConfirming && rows.some(r=>r.status==='pending' && !r.sent))) && (
            <button type="button" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }} onClick={handleSendToEmployees} disabled={!period?.deliveryEnabled}>
              {!period?.deliveryEnabled ? 'Chưa bật gửi email' : periodDraft ? 'Gửi bảng công' : 'Gửi các phiếu chưa gửi'}
            </button>
          )}
          {periodConfirming && canLock && (
            <button type="button" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }} onClick={handleLock} disabled={!period?.deliveryEnabled || stats.disputed > 0 || rows.some(r=>r.status==='pending' && !r.sent)}>
              🔒 Khóa bảng công tháng
            </button>
          )}
          {periodConfirming && !canLock && (
            <span className="st-badge warning" style={{ whiteSpace: 'nowrap' }}>Chờ TPNS khóa bảng công</span>
          )}
          {periodLocked && onNavigate && (
            <button type="button" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }} onClick={() => onNavigate && onNavigate('payroll')}>
              Tính lương tháng {month} →
            </button>
          )}
          {periodConfirming && stats.disputed > 0 && (
            <div style={{ fontSize: 11.5, fontWeight: 600, color: '#DC2626' }}>
              ⚠ Còn {stats.disputed} khiếu nại cần xử lý trước khi khóa
            </div>
          )}
          {periodLocked && period?.lockedAt && (
            <div className="muted" style={{ fontSize: 11.5 }}>Khóa bởi {period.lockedBy} · {period.lockedAt}</div>
          )}
        </div>
      </div>

      {/* 4 thẻ KPI pastel đồng bộ 100% với Bảng chấm công tổng */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
        <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 16, padding: '16px 20px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#166534' }}>Đã xác nhận đúng</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#15803D', margin: '6px 0 4px', lineHeight: 1.1 }}>
            {stats.confirmed} <span style={{ fontSize: 15, fontWeight: 600, color: '#64748B' }}>/ {stats.total}</span>
          </div>
          <div style={{ height: 5, background: '#DCFCE7', borderRadius: 99, overflow: 'hidden', margin: '6px 0' }}>
            <div style={{ width: `${stats.pct}%`, height: '100%', background: '#16A34A', borderRadius: 99 }} />
          </div>
          <div style={{ fontSize: 12, color: '#15803D' }}>{stats.pct}% nhân sự đã xác nhận</div>
        </div>

        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStatusFilter(statusFilter === 'disputed' ? 'all' : 'disputed')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#991B1B' }}>Đang báo sai sót</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#DC2626', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.disputed}</div>
          <div style={{ fontSize: 12, color: '#B91C1C' }}>Bấm để lọc danh sách khiếu nại →</div>
        </div>

        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#92400E' }}>Chờ phản hồi</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#D97706', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.pending}</div>
          <div style={{ fontSize: 12, color: '#B45309' }}>Chưa bấm xác nhận bảng công</div>
        </div>

        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 16, padding: '16px 20px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1E40AF' }}>Đồng bộ điểm danh CMS</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1D4ED8', margin: '10px 0 8px' }}>{cmsSyncedAt}</div>
          <button type="button" className="btn btn-sm" style={{ background: '#FFFFFF', borderColor: '#BFDBFE', color: '#1D4ED8' }} onClick={handleCmsSync}>
            ↻ Đồng bộ ngay từ CMS
          </button>
        </div>
      </div>

      {/* Thanh lọc 1 hàng gọn gàng: Search + Dropdown Khối + Trạng thái + Kỳ công */}
      <div className="card" style={{ padding: '14px 18px', borderRadius: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tên nhân sự, mã NV/GV, phòng ban..."
            style={{ flex: 1, minWidth: 240, maxWidth: 400, padding: '8px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13.5 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select value={depFilter} onChange={(e) => { setDepFilter(e.target.value); setPage(1); }}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, background: '#FFFFFF' }}>
              <option value="all">Phòng ban: Tất cả</option>
              {depOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, background: '#FFFFFF' }}>
              <option value="all">Trạng thái: Tất cả</option>
              <option value="disputed">Báo sai sót ({stats.disputed})</option>
              <option value="pending">Chờ phản hồi ({stats.pending})</option>
              <option value="confirmed">Đã xác nhận đúng</option>
              <option value="auto_confirmed">Tự động xác nhận</option>
            </select>
            <select value={month} onChange={(e) => { setWorkMonth(e.target.value.split('/').reverse().join('-')); setPage(1); }}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontWeight: 600, fontSize: 13, background: '#FFFFFF' }}>
              {Array.from({ length: 72 }, (_, i) => {
                const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
                const val = `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                return <option key={val} value={val}>Tháng {val}</option>;
              })}
            </select>
          </div>
        </div>
      </div>

      {/* Bảng xác nhận công + Nút Gửi nhắc / Mở khóa gọn góc phải header bảng */}
      <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
        <div className="card-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 style={{ margin: 0 }}>Bảng xác nhận công tháng {month}</h3>
            <span className="sub">{filtered.length} nhân sự</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {periodConfirming && stats.pending > 0 && (
              <button type="button" className="btn btn-sm" disabled={!period?.deliveryEnabled} onClick={handleRemindPending}>
                Gửi nhắc chưa xác nhận ({stats.pending})
              </button>
            )}
            {periodLocked && canLock && (
              <button type="button" className="btn btn-sm" onClick={() => setUnlockModal(true)}>
                🔓 Mở khóa bảng công
              </button>
            )}
            {periodLocked && !canLock && (
              <button type="button" className="btn btn-sm" onClick={async () => {
                const reason = (await uiPrompt(`Nhập lý do đề nghị TPNS mở khóa bảng công tháng ${month}`))?.trim();
                if (reason) flash(`Đã gửi yêu cầu mở khóa bảng công tháng ${month} tới TPNS (Lý do: ${reason}).`);
              }}>
                📩 Yêu cầu TPNS mở khóa
              </button>
            )}
          </div>
        </div>
        <div className="tbl-wrap">
          <table className="tbl hb-grid-tbl">
            <thead>
              <tr>
                <th>Mã NV/GV</th>
                <th>Họ tên & Khối</th>
                <th>Tóm tắt công tháng</th>
                <th>Trạng thái xác nhận</th>
                <th>Cập nhật lần cuối</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice((Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))) - 1) * PAGE_SIZE, Math.min(page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))) * PAGE_SIZE).map((r) => {
                const effStatus = (!r.sent && r.status === 'pending') ? 'not_sent' : r.status;
                const st = STATUS_META[effStatus] || STATUS_META.pending;
                return (
                  <tr key={r.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>{r.code}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.name}</div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {r.group === 'teacher' ? 'Khối Giảng viên' : 'Khối Hành chính'} · {r.dep}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{r.summary}</div>
                      {r.error && <div style={{color:'#b45309'}}>{r.error}</div>}
                      {r.replyBy && r.status==='pending' && <small>Hạn {r.replyBy}</small>}
                      {r.status === 'disputed' && r.note && (
                        <div style={{ fontSize: 12, color: '#DC2626', marginTop: 2 }}>{r.note}</div>
                      )}
                    </td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: st.bg, color: st.fg }}>
                        {st.label}
                      </span>
                    </td>
                    <td className="muted" style={{ fontSize: 12.5 }}>{periodDraft ? '—' : r.updatedAt}</td>
                    <td style={{ textAlign: 'right' }}>
                      {r.status === 'disputed' ? (
                        <button type="button" className="btn btn-primary btn-sm"
                          onClick={() => { setResolveTarget(r); setResolveNote(''); }}>
                          Xử lý
                        </button>
                      ) : periodConfirming && r.status === 'pending' ? (
                        <button type="button" className="btn btn-sm" disabled={!r.sent} onClick={async () => { const reason = await uiPrompt('Lý do xác nhận hộ'); if (reason?.trim()) resolveDispute(r.id, reason.trim()); }}>
                          Xác nhận hộ
                        </button>
                      ) : (r.status === 'confirmed' || r.status === 'auto_confirmed') ? (
                        <button type="button" className="btn btn-sm"
                          style={{ background: r.note ? '#EEF2FF' : '#F8FAFC', color: r.note ? '#4F46E5' : '#475569', borderColor: r.note ? '#C7D2FE' : '#E2E8F0' }}
                          onClick={() => setLogTarget(r)}>
                          Xem lịch sử
                        </button>
                      ) : (
                        <span className="muted" style={{ fontSize: 12 }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <PaginationBar page={page} pageSize={PAGE_SIZE} total={filtered.length} onChange={setPage} unit="nhân sự" />
      </div>

      {resolveTarget && (
        <div className="overlay" onClick={() => setResolveTarget(null)}>
          <div className="modal" style={{ maxWidth: 540, borderRadius: 18, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>Xử lý khiếu nại công</h3>
                <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                  {resolveTarget.name} · {resolveTarget.code} · {resolveTarget.dep}
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setResolveTarget(null)}
                style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer', flexShrink: 0 }}>✕</button>
            </div>
            <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 12, padding: '12px 14px' }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#991B1B', textTransform: 'uppercase', marginBottom: 4 }}>
                  Nội dung nhân sự báo sai sót ({resolveTarget.updatedAt})
                </div>
                <div style={{ fontSize: 13.5, color: '#7F1D1D', lineHeight: 1.5 }}>
                  {resolveTarget.note || 'Không có ghi chú chi tiết.'}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                  Ghi chú xử lý của HR <span style={{ color: '#DC2626' }}>*</span>
                </label>
                <textarea rows={3} value={resolveNote} onChange={(e) => setResolveNote(e.target.value)}
                  placeholder="VD: Đã đối chiếu CMS và bổ sung 1 buổi dạy bù lớp HSK 4 ngày 10/12 (hoặc lý do từ chối)..."
                  style={{ width: '100%', borderRadius: 10, padding: '10px 12px', border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
              </div>
            </div>
            <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <button type="button" className="btn" onClick={() => setResolveTarget(null)}>Hủy</button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn"
                  style={{ background: '#FEF2F2', color: '#DC2626', borderColor: '#FECACA', fontWeight: 600 }}
                  onClick={() => {
                    if (!resolveNote.trim()) { flash('Vui lòng nhập lý do từ chối khiếu nại.'); return; }
                    resolveDispute(resolveTarget.id, `[Từ chối khiếu nại] ${resolveNote.trim()}`);
                  }}>
                  Từ chối khiếu nại
                </button>
                <button type="button" className="btn btn-primary"
                  onClick={() => {
                    if (!resolveNote.trim()) { flash('Vui lòng nhập ghi chú xử lý trước khi chốt.'); return; }
                    resolveDispute(resolveTarget.id, `[Đối soát lại] ${resolveNote.trim()}`);
                  }}>
                  Yêu cầu đối soát lại
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {logTarget && (
        <div className="overlay" onClick={() => setLogTarget(null)}>
          <div className="modal" style={{ maxWidth: 540, borderRadius: 18, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>Lịch sử đối soát &amp; chốt công</h3>
                <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                  {logTarget.name} · {logTarget.code} · Tháng {month}
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setLogTarget(null)}
                style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer', flexShrink: 0 }}>✕</button>
            </div>
            <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC', borderRadius: 12, padding: '10px 14px', border: '1px solid #E2E8F0' }}>
                <div>
                  <div className="muted" style={{ fontSize: 11.5 }}>Tóm tắt công tháng</div>
                  <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>{logTarget.summary}</div>
                </div>
                <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: '#ECFDF5', color: '#059669' }}>
                  {(STATUS_META[logTarget.status] || STATUS_META.confirmed).label}
                </span>
              </div>

              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginTop: 4 }}>
                Nhật ký xử lý
              </div>
              {logTarget.note ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {logTarget.note.split('\n').filter(Boolean).map((line, i) => {
                    const isHr = line.startsWith('[HR');
                    const isReject = line.includes('[Từ chối khiếu nại]');
                    return (
                      <div key={i} style={{
                        padding: '10px 12px', borderRadius: 10, fontSize: 13, lineHeight: 1.5,
                        background: isReject ? '#FFF7ED' : isHr ? '#EEF2FF' : '#FEF2F2',
                        border: `1px solid ${isReject ? '#FED7AA' : isHr ? '#C7D2FE' : '#FECACA'}`,
                        color: isReject ? '#9A3412' : isHr ? '#312E81' : '#7F1D1D',
                      }}>
                        {line}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: '12px 14px', borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 13, color: '#475569' }}>
                  Nhân sự đã tự xác nhận bảng công đúng lúc <strong>{logTarget.updatedAt}</strong> (không có khiếu nại phát sinh).
                </div>
              )}
            </div>
            <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={() => setLogTarget(null)}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {unlockModal && (
        <div className="overlay" onClick={() => setUnlockModal(false)}>
          <div className="modal" style={{ maxWidth: 480, borderRadius: 18, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>Mở khóa bảng công tháng {month}</h3>
                <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                  Kỳ công sẽ quay lại Bước 2 để chỉnh sửa và khóa lại
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setUnlockModal(false)}
                style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer', flexShrink: 0 }}>✕</button>
            </div>
            <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155' }}>
                Lý do mở khóa <span style={{ color: '#DC2626' }}>*</span>
              </label>
              <textarea rows={3} value={unlockReason} onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="VD: Bổ sung 1 buổi dạy bù cho Giảng viên hoặc cập nhật đơn nghỉ phép..."
                style={{ width: '100%', borderRadius: 10, padding: '10px 12px', border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
              <div className="muted" style={{ fontSize: 12 }}>
                Hệ thống sẽ lưu lại người mở khóa, thời gian và lý do để kiểm toán.
              </div>
            </div>
            <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button type="button" className="btn" onClick={() => setUnlockModal(false)}>Hủy</button>
              <button type="button" className="btn btn-primary" onClick={handleUnlock}>Xác nhận mở khóa</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
