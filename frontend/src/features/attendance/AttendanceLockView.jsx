/* Màn Xác nhận & Khóa bảng công cuối tháng (Bước 1 — theo Sample_UI_UX.pdf).
   Hoàn tất Bước 1 để mở khóa Bước 2 (Tính lương). */
import { useState, useEffect, useMemo } from 'react';
import { fetchEmployees } from '../../api/employees';
import { LoadingState } from '../../components/states';

const STATUS_META = {
  confirmed: { label: 'Đã xác nhận đúng', bg: '#ECFDF5', fg: '#059669' },
  disputed: { label: 'Báo sai sót', bg: '#FEF2F2', fg: '#DC2626' },
  pending: { label: 'Chờ phản hồi', bg: '#FFFBEB', fg: '#D97706' },
  auto_confirmed: { label: 'Tự động xác nhận', bg: '#EFF6FF', fg: '#2563EB' },
};

export default function AttendanceLockView({ onNavigate }) {
  const [rows, setRows] = useState(null);
  const [month, setMonth] = useState('12/2026');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [periodLocked, setPeriodLocked] = useState(false);
  const [unlockModal, setUnlockModal] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [cmsSyncedAt, setCmsSyncedAt] = useState('17/12/2026 · 09:30');
  const [toast, setToast] = useState('');

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  useEffect(() => {
    fetchEmployees().then((res) => {
      const list = Array.isArray(res) ? res : (res?.employees || res?.rows || []);
      const mapped = list.map((e, idx) => {
        const dep = e.department || e.dep || 'Vận hành';
        const isTeacher = dep.toLowerCase().includes('giảng viên') || dep.toLowerCase().includes('giáo viên');
        const st = idx === 1 ? 'disputed' : idx % 11 === 2 ? 'pending' : idx % 9 === 3 ? 'auto_confirmed' : 'confirmed';
        return {
          id: e.id,
          code: e.code || (isTeacher ? `GV-${String(e.id).padStart(4, '0')}` : `NV-${String(e.id).padStart(4, '0')}`),
          name: e.name || 'Nhân sự',
          dep,
          group: isTeacher ? 'teacher' : 'office',
          summary: isTeacher
            ? `${16 + (idx % 6)} buổi · HSK ${(idx % 4) + 2} (${(16 + (idx % 6)) * 2} giờ CMS)`
            : `${21 + (idx % 2) * 0.5}/22 công · ${(idx % 3) * 2}h OT`,
          note: st === 'disputed' ? '1 buổi CMS chưa đồng bộ điểm danh' : '',
          status: st,
          updatedAt: st === 'pending' ? 'Chưa phản hồi' : '16/12/2026 · 14:20',
        };
      });
      setRows(mapped);
    }).catch(() => setRows([]));
  }, []);

  const stats = useMemo(() => {
    const list = rows || [];
    const total = list.length;
    const confirmed = list.filter((r) => r.status === 'confirmed' || r.status === 'auto_confirmed').length;
    const disputed = list.filter((r) => r.status === 'disputed').length;
    const pending = list.filter((r) => r.status === 'pending').length;
    return { total, confirmed, disputed, pending, pct: total ? Math.round((confirmed / total) * 100) : 0 };
  }, [rows]);

  const filtered = useMemo(() => {
    return (rows || []).filter((r) => {
      if (groupFilter !== 'all' && r.group !== groupFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [rows, groupFilter, statusFilter]);

  const resolveDispute = (id) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'confirmed', note: '', updatedAt: 'Vừa xử lý' } : r)));
    flash('Đã xử lý sai sót và cập nhật xác nhận công.');
  };

  const handleLock = () => {
    if (stats.disputed > 0) {
      flash(`Không thể khóa: còn ${stats.disputed} nhân sự đang báo sai sót chưa xử lý.`);
      return;
    }
    setPeriodLocked(true);
    flash(`Đã khóa bảng công tháng ${month}! Bước 2 (Tính lương) đã được mở khóa.`);
  };

  const handleUnlock = () => {
    if (!unlockReason.trim()) {
      flash('Bắt buộc nhập lý do khi mở khóa bảng công.');
      return;
    }
    setPeriodLocked(false);
    setUnlockModal(false);
    setUnlockReason('');
    flash('Đã mở khóa bảng công tháng và ghi nhật ký lý do.');
  };

  const handleCmsSync = () => {
    const now = new Date();
    setCmsSyncedAt(`${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} · ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    flash('Đã đồng bộ dữ liệu điểm danh buổi dạy từ CMS thành công.');
  };

  if (!rows) return <LoadingState label="Đang tải bảng xác nhận công tháng…" />;

  return (
    <div className="hb-lock-wrap">
      {toast && <div className="hb-mini-toast">{toast}</div>}

      {/* 2-Step Monthly Gate Banner */}
      <div className="hb-gate-card">
        <div className="hb-gate-steps">
          <div className={`hb-gate-step ${periodLocked ? 'done' : 'active'}`}>
            <span className="hb-gate-num">{periodLocked ? '✓' : '1'}</span>
            <div>
              <div className="hb-gate-kicker">{periodLocked ? 'BƯỚC 1 · ĐÃ KHÓA' : 'BƯỚC 1 · ĐANG THỰC HIỆN'}</div>
              <div className="hb-gate-title">Xác nhận & Khóa công tháng {month}</div>
            </div>
          </div>
          <div className="hb-gate-line" />
          <div className={`hb-gate-step ${periodLocked ? 'active' : 'locked'}`}>
            <span className="hb-gate-num">{periodLocked ? '2' : '🔒'}</span>
            <div>
              <div className="hb-gate-kicker">{periodLocked ? 'BƯỚC 2 · SẴN SÀNG' : 'BƯỚC 2 · ĐANG KHÓA'}</div>
              <div className="hb-gate-title">Tính lương tháng {month}</div>
            </div>
          </div>
        </div>

        <div className="hb-gate-actions">
          {!periodLocked ? (
            <button type="button" className="btn btn-primary" onClick={handleLock}>
              🔒 Phê duyệt & Khóa bảng công tháng
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => onNavigate && onNavigate('payroll')}>
              Chuyển sang Bước 2: Tính lương →
            </button>
          )}
          {!periodLocked && stats.disputed > 0 && (
            <div className="hb-gate-warn">⚠ Còn {stats.disputed} khiếu nại chặn việc khóa bảng công</div>
          )}
        </div>
      </div>

      {/* 4 Pastel KPI Cards */}
      <div className="hb-lock-kpis">
        <div className="hb-lock-kpi" style={{ background: '#FFFFFF' }}>
          <div className="hb-lock-kpi-h">Đã xác nhận đúng</div>
          <div className="hb-lock-kpi-v">{stats.confirmed} <span>/ {stats.total}</span></div>
          <div className="hb-lock-bar"><span style={{ width: `${stats.pct}%`, background: '#10B981' }} /></div>
          <div className="hb-lock-kpi-s">{stats.pct}% nhân sự đã xác nhận</div>
        </div>

        <div className="hb-lock-kpi" style={{ background: '#FFF5F5', borderColor: '#FECACA', cursor: 'pointer' }}
          onClick={() => setStatusFilter(statusFilter === 'disputed' ? 'all' : 'disputed')}>
          <div className="hb-lock-kpi-h" style={{ color: '#991B1B' }}>Đang báo sai sót (Khiếu nại)</div>
          <div className="hb-lock-kpi-v" style={{ color: '#DC2626' }}>{stats.disputed}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#DC2626' }}>Nhấn để lọc danh sách khiếu nại →</div>
        </div>

        <div className="hb-lock-kpi" style={{ background: '#FFFBEB', borderColor: '#FDE68A', cursor: 'pointer' }}
          onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}>
          <div className="hb-lock-kpi-h" style={{ color: '#92400E' }}>Chờ phản hồi</div>
          <div className="hb-lock-kpi-v" style={{ color: '#D97706' }}>{stats.pending}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#B45309' }}>Hạn: 17:00 ngày 03/01/2027</div>
        </div>

        <div className="hb-lock-kpi" style={{ background: '#F8FAFC', borderColor: '#E2E8F0' }}>
          <div className="hb-lock-kpi-h">Đồng bộ điểm danh CMS</div>
          <div className="hb-lock-kpi-s" style={{ marginTop: 4 }}>Cập nhật: <strong>{cmsSyncedAt}</strong></div>
          <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={handleCmsSync}>
            ↻ Đồng bộ ngay từ CMS
          </button>
        </div>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="card" style={{ padding: '14px 18px', marginBottom: 16 }}>
        <div className="between" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="muted" style={{ fontSize: 13 }}>Kỳ công:</span>
            <select value={month} onChange={(e) => setMonth(e.target.value)} style={{ width: 'auto', padding: '6px 12px' }}>
              <option value="12/2026">Tháng 12/2026</option>
              <option value="11/2026">Tháng 11/2026</option>
              <option value="10/2026">Tháng 10/2026</option>
            </select>
            {[['all', 'Tất cả'], ['office', 'Khối Hành chính'], ['teacher', 'Khối Giảng viên']].map(([k, lbl]) => (
              <button key={k} type="button"
                className={`btn btn-sm ${groupFilter === k ? 'btn-primary' : ''}`}
                onClick={() => setGroupFilter(k)}>{lbl}</button>
            ))}
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: 'auto', padding: '6px 12px' }}>
              <option value="all">Trạng thái: Tất cả</option>
              <option value="confirmed">Đã xác nhận đúng</option>
              <option value="disputed">Báo sai sót</option>
              <option value="pending">Chờ phản hồi</option>
              <option value="auto_confirmed">Tự động xác nhận</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={() => flash(`Đã gửi nhắc xác nhận tới ${stats.pending} nhân sự chờ phản hồi.`)}>
              ✉ Gửi nhắc xác nhận hàng loạt
            </button>
            {periodLocked && (
              <button type="button" className="btn btn-sm" onClick={() => setUnlockModal(true)}>
                🔓 Mở khóa bảng công
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Table */}
      <div className="card">
        <div className="card-head">
          <h3>Bảng xác nhận công tháng {month}</h3>
          <span className="sub">{filtered.length} nhân sự</span>
        </div>
        <div className="tbl-wrap">
          <table className="tbl">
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
              {filtered.slice(0, 30).map((r) => {
                const st = STATUS_META[r.status] || STATUS_META.pending;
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
                      {r.note && <div style={{ fontSize: 12, color: '#DC2626', marginTop: 2 }}>{r.note}</div>}
                    </td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: st.bg, color: st.fg }}>
                        {st.label}
                      </span>
                    </td>
                    <td className="muted" style={{ fontSize: 12.5 }}>{r.updatedAt}</td>
                    <td style={{ textAlign: 'right' }}>
                      {r.status === 'disputed' ? (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => resolveDispute(r.id)}>Xử lý</button>
                      ) : r.status === 'pending' ? (
                        <button type="button" className="btn btn-sm" onClick={() => flash(`Đã gửi nhắc xác nhận cho ${r.name}.`)}>Nhắc</button>
                      ) : (
                        <span className="muted" style={{ fontSize: 12 }}>Hoàn tất</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unlock Reason Modal */}
      {unlockModal && (
        <div className="overlay" onClick={() => setUnlockModal(false)}>
          <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head"><h3>Mở khóa bảng công tháng {month}</h3></div>
            <div style={{ padding: 18 }}>
              <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
                Bắt buộc nhập lý do mở khóa (hệ thống sẽ lưu vết kiểm toán).
              </p>
              <textarea rows={3} value={unlockReason} onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="VD: Bổ sung 1 buổi dạy bù CMS cho GV Nguyễn Thị Minh..." style={{ width: '100%' }} />
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setUnlockModal(false)}>Hủy</button>
              <button type="button" className="btn btn-primary" onClick={handleUnlock}>Xác nhận mở khóa</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
