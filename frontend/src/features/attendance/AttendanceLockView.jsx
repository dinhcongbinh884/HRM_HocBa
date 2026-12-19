/* Màn Xác nhận & Khóa bảng công cuối tháng (Bước 1 — nối 100% API thật Odoo).
   Hoàn tất Bước 1 để mở khóa Bước 2 (Tính lương). */
import { useState, useEffect, useMemo } from 'react';
import { LoadingState } from '../../components/states';
import Pager, { usePaged } from '../../components/Pager';
import { uiConfirm, uiPrompt } from '../../utils/dialog';
import Modal from '../../components/Modal';
import '../payroll/Period.css';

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


  const requestUnlock = async () => {
    const reason = (await uiPrompt(`Nhập lý do đề nghị TPNS mở khóa bảng công tháng ${month}`))?.trim();
    if (!reason) return;
    try {
      await apiJson('/hocba-hrm/api/attendance/period/request-unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: mNum, year: yNum, reason }),
      });
      flash(`Đã gửi yêu cầu mở khóa bảng công tháng ${month} tới TPNS.`);
      loadPeriod();
    } catch (e) { flash(e.message); }
  };

  const pg = usePaged(filtered, JSON.stringify([month, depFilter, statusFilter, q]));

  if (!rows) return <LoadingState label="Đang tải bảng xác nhận công tháng từ Odoo…" />;

  const notSent = rows.filter((r) => r.status === 'pending' && !r.sent).length;
  const sentCount = stats.total - notSent;
  const pendingSent = stats.pending - notSent;
  const pageRows = pg.pageItems;
  const setFilter = (v) => { setStatusFilter(v); };
  const pills = [
    ['all', 'Tất cả', stats.total],
    ['disputed', 'Báo sai sót', stats.disputed],
    ['pending', 'Chờ phản hồi', stats.pending],
    ['confirmed', 'Đã xác nhận', rows.filter((r) => r.status === 'confirmed').length],
    ['auto_confirmed', 'Tự động xác nhận', rows.filter((r) => r.status === 'auto_confirmed').length],
  ];
  const stepCls = (done, cur) => 'al-step' + (done ? ' is-done' : cur ? ' is-cur' : '');

  return (
    <div className="pp">
      {toast && <div className="hb-mini-toast">{toast}</div>}

      {/* 1. Banner tiến trình 3 bước + hành động chính */}
      <div className="pp-banner">
        <div className="al-steps">
          <div className={stepCls(!periodDraft, periodDraft)}>
            <span className="al-step-dot">{periodDraft ? '1' : '✓'}</span>
            <div>
              <div className="al-step-k">Bước 1 · {periodDraft ? 'Chưa gửi' : `Đã gửi ${sentCount}/${stats.total}`}</div>
              <div className="al-step-t">Gửi bảng công</div>
            </div>
          </div>
          <span className={'al-step-line' + (!periodDraft ? ' is-done' : '')} />
          <div className={stepCls(periodLocked, periodConfirming)}>
            <span className="al-step-dot">{periodLocked ? '✓' : '2'}</span>
            <div>
              <div className="al-step-k">Bước 2 · {periodLocked ? 'TPNS đã khóa' : periodConfirming ? 'HCNS đối soát → TPNS khóa' : 'Chờ gửi'}</div>
              <div className="al-step-t">Đối soát &amp; Khóa công</div>
            </div>
          </div>
          <span className={'al-step-line' + (periodLocked ? ' is-done' : '')} />
          <div className={stepCls(false, periodLocked)}>
            <span className="al-step-dot">{periodLocked ? '3' : '🔒'}</span>
            <div>
              <div className="al-step-k">Bước 3 · {periodLocked ? 'Tính lương' : 'Chờ khóa công'}</div>
              <div className="al-step-t">Tính và chốt lương {month}</div>
            </div>
          </div>
        </div>

        <div className="pp-banner-actions" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {(periodDraft || (periodConfirming && notSent > 0)) && (
              <button type="button" className={periodConfirming ? 'pp-outline-btn' : 'pp-main'} onClick={handleSendToEmployees} disabled={!period?.deliveryEnabled}>
                {!period?.deliveryEnabled ? 'Chưa bật gửi email' : periodDraft ? 'Gửi bảng công' : `Gửi ${notSent} phiếu chưa gửi`}
              </button>
            )}
            {periodConfirming && canLock && (
              <button type="button" className="pp-main" onClick={handleLock} disabled={!period?.deliveryEnabled || stats.disputed > 0 || notSent > 0}>
                🔒 Khóa bảng công tháng
              </button>
            )}
            {periodConfirming && !canLock && (
              <span className="pp-st-badge" style={{ background: '#FEF3C7', color: '#92400E' }}>Chờ TPNS khóa bảng công</span>
            )}
            {periodLocked && onNavigate && (
              <button type="button" className="pp-main" onClick={() => onNavigate('payroll')}>
                Tính lương tháng {month} →
              </button>
            )}
          </div>
          {periodLocked && period?.lockedAt && (
            <div className="al-meta">Khóa bởi {period.lockedBy} · {period.lockedAt}</div>
          )}
        </div>
      </div>

      {periodConfirming && (stats.disputed > 0 || notSent > 0) && (
        <div className="pp-alert-red">
          ⚠ Chưa khóa được bảng công:
          {stats.disputed > 0 && <> còn <b>{stats.disputed}</b> khiếu nại cần xử lý</>}
          {stats.disputed > 0 && notSent > 0 && ';'}
          {notSent > 0 && <> còn <b>{notSent}</b> phiếu chưa gửi cho nhân sự</>}.
        </div>
      )}
      {periodLocked && period?.unlockRequested && (
        <div className="al-note-amber">📩 HCNS đang yêu cầu mở khóa:{'\n'}{period.unlockRequestLog}</div>
      )}

      {/* 2. 4 thẻ KPI */}
      <div className="pp-kpi-grid">
        <button type="button" className={'pp-kpi-card pp-kpi-top-emerald' + (statusFilter === 'confirmed' ? ' is-active' : '')}
          onClick={() => setFilter(statusFilter === 'confirmed' ? 'all' : 'confirmed')}>
          <div className="pp-kpi-row">
            <span className="pp-kpi-label">Đã xác nhận đúng</span>
            <span className="pp-kpi-ic is-emerald">✓</span>
          </div>
          <div className="pp-kpi-val-row">
            <strong>{stats.confirmed}<span style={{ fontSize: 14, color: '#64748B', fontWeight: 600 }}> / {stats.total}</span></strong>
            <span className="pp-kpi-chip is-emerald">{stats.pct}%</span>
          </div>
          <div className="al-progress"><i style={{ width: `${stats.pct}%` }} /></div>
        </button>

        <button type="button" className={'pp-kpi-card' + (stats.disputed > 0 ? ' is-red' : ' pp-kpi-top-orange') + (statusFilter === 'disputed' ? ' is-active' : '')}
          onClick={() => setFilter(statusFilter === 'disputed' ? 'all' : 'disputed')}>
          <div className="pp-kpi-row">
            <span className="pp-kpi-label">Đang báo sai sót</span>
            <span className="pp-kpi-ic is-orange">!</span>
          </div>
          <div className="pp-kpi-val-row">
            <strong className={stats.disputed ? 'pp-red' : ''}>{stats.disputed}</strong>
            <span className="pp-kpi-chip is-orange">Lọc khiếu nại →</span>
          </div>
        </button>

        <button type="button" className={'pp-kpi-card pp-kpi-top-amber' + (statusFilter === 'pending' ? ' is-active' : '')}
          onClick={() => setFilter(statusFilter === 'pending' ? 'all' : 'pending')}>
          <div className="pp-kpi-row">
            <span className="pp-kpi-label">Chờ phản hồi</span>
            <span className="pp-kpi-ic is-amber">⏳</span>
          </div>
          <div className="pp-kpi-val-row">
            <strong>{stats.pending}</strong>
            {notSent > 0 && <span className="pp-kpi-chip is-amber">{notSent} chưa gửi</span>}
          </div>
          <div className="al-kpi-sub">{pendingSent} đã gửi, chưa bấm xác nhận</div>
        </button>

        <div className="pp-kpi-card pp-kpi-top-teal">
          <div className="pp-kpi-row">
            <span className="pp-kpi-label">Đồng bộ điểm danh CMS</span>
            <span className="pp-kpi-ic is-teal">↻</span>
          </div>
          <div className="al-kpi-sub">{cmsSyncedAt}</div>
          <button type="button" className="pp-outline-btn" style={{ alignSelf: 'flex-start' }} onClick={handleCmsSync}>
            Đồng bộ ngay từ CMS
          </button>
        </div>
      </div>

      {/* 3. Bộ lọc */}
      <div className="pp-filter-bar">
        <div className="pp-pills">
          {pills.map(([k, label, n]) => (
            <button key={k} type="button" className={'pp-f-pill' + (statusFilter === k ? ' active' : '')} onClick={() => setFilter(k)}>
              {label} ({n})
            </button>
          ))}
        </div>
        <div className="pp-search-right">
          <label className="pp-search-box">
            <span>⌕</span>
            <input type="search" value={q} onChange={(e) => { setQ(e.target.value);}} placeholder="Tìm tên, mã NV/GV, phòng ban…" />
          </label>
          <div className="pp-pills">
            <select value={depFilter} onChange={(e) => { setDepFilter(e.target.value);}}>
              <option value="all">Phòng ban: Tất cả</option>
              {depOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={month} onChange={(e) => { setWorkMonth(e.target.value.split('/').reverse().join('-'));}}>
              {Array.from({ length: 72 }, (_, i) => {
                const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
                const val = `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                return <option key={val} value={val}>Tháng {val}</option>;
              })}
            </select>
          </div>
        </div>
      </div>

      {/* 4. Bảng */}
      <div className="pp-card">
        <div className="pp-card-head">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <h3>Bảng xác nhận công tháng {month}</h3>
            <span>{filtered.length} nhân sự</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {periodConfirming && pendingSent > 0 && (
              <button type="button" className="pp-outline-btn" disabled={!period?.deliveryEnabled} onClick={handleRemindPending}>
                Gửi nhắc chưa xác nhận ({pendingSent})
              </button>
            )}
            {periodLocked && canLock && (
              <button type="button" className="pp-outline-btn" onClick={() => setUnlockModal(true)}>🔓 Mở khóa bảng công</button>
            )}
            {periodLocked && !canLock && (
              <button type="button" className="pp-outline-btn" onClick={requestUnlock}>
                {period?.unlockRequested ? '📩 Gửi lại yêu cầu mở khóa' : '📩 Yêu cầu TPNS mở khóa'}
              </button>
            )}
          </div>
        </div>
        <div className="pp-grid" style={{ border: 'none', borderRadius: 0, boxShadow: 'none' }}>
          <table className="al-tbl">
            <colgroup>
              <col style={{ width: 96 }} /><col style={{ width: '22%' }} /><col />
              <col style={{ width: 150 }} /><col style={{ width: 130 }} /><col style={{ width: 130 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Mã NV/GV</th>
                <th>Họ tên &amp; Khối</th>
                <th>Tóm tắt công tháng</th>
                <th>Trạng thái</th>
                <th>Cập nhật</th>
                <th className="al-act">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 && (
                <tr><td colSpan={6}><p className="pp-empty">Không có nhân sự phù hợp bộ lọc.</p></td></tr>
              )}
              {pageRows.map((r) => {
                const effStatus = (!r.sent && r.status === 'pending') ? 'not_sent' : r.status;
                const st = STATUS_META[effStatus] || STATUS_META.pending;
                const sub = `${r.group === 'teacher' ? 'Khối Giảng viên' : 'Khối Hành chính'} · ${r.dep}`;
                return (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600, fontFamily: 'ui-monospace,monospace', fontSize: 12.5 }}>{r.code}</td>
                    <td>
                      <span className="al-clip al-name" title={r.name}>{r.name}</span>
                      <small className="al-clip" title={sub}>{sub}</small>
                    </td>
                    <td>
                      <span className="al-clip" title={r.summary}>{r.summary}</span>
                      {r.error && <small style={{ color: '#B45309' }}>{r.error}</small>}
                      {r.replyBy && r.status === 'pending' && r.sent && <small>Hạn phản hồi {r.replyBy}</small>}
                      {r.status === 'disputed' && r.note && <small className="al-clip pp-red" title={r.note}>{r.note}</small>}
                    </td>
                    <td><span className="pp-st-badge" style={{ background: st.bg, color: st.fg }}>{st.label}</span></td>
                    <td style={{ color: '#64748B', fontSize: 12.5 }}>{periodDraft ? '—' : r.updatedAt}</td>
                    <td className="al-act">
                      {r.status === 'disputed' ? (
                        <button type="button" className="al-btn-sm is-main" onClick={() => { setResolveTarget(r); setResolveNote(''); }}>Xử lý</button>
                      ) : periodConfirming && r.status === 'pending' ? (
                        <button type="button" className="al-btn-sm" disabled={!r.sent}
                          title={!r.sent ? 'Phải gửi bảng công trước khi xác nhận hộ' : undefined}
                          onClick={async () => { const reason = await uiPrompt('Lý do xác nhận hộ'); if (reason?.trim()) resolveDispute(r.id, reason.trim()); }}>
                          Xác nhận hộ
                        </button>
                      ) : (r.status === 'confirmed' || r.status === 'auto_confirmed') ? (
                        <button type="button" className="al-btn-sm" onClick={() => setLogTarget(r)}>Xem lịch sử</button>
                      ) : (
                        <span style={{ color: '#94A3B8' }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="nhân sự" />
      </div>

      {resolveTarget && (
        <Modal onClose={() => setResolveTarget(null)} maxWidth={540}>
          <div className="al-modal-head">
            <div>
              <h3>Xử lý khiếu nại công</h3>
              <div className="al-meta">{resolveTarget.name} · {resolveTarget.code} · {resolveTarget.dep}</div>
            </div>
            <button type="button" className="al-x" onClick={() => setResolveTarget(null)} aria-label="Đóng">✕</button>
          </div>
          <div className="al-modal-body">
            <div className="al-box is-red">
              <div className="al-box-k">Nội dung nhân sự báo sai sót ({resolveTarget.updatedAt})</div>
              {resolveTarget.note || 'Không có ghi chú chi tiết.'}
            </div>
            <div>
              <label className="al-label">Ghi chú xử lý của HR <em>*</em></label>
              <textarea className="al-textarea" rows={3} value={resolveNote} onChange={(e) => setResolveNote(e.target.value)}
                placeholder="VD: Đã đối chiếu CMS và bổ sung 1 buổi dạy bù lớp HSK 4 ngày 10/12 (hoặc lý do từ chối)…" />
            </div>
          </div>
          <div className="al-modal-foot">
            <button type="button" className="pp-outline-btn" onClick={() => setResolveTarget(null)}>Hủy</button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="al-btn-danger" onClick={() => {
                if (!resolveNote.trim()) { flash('Vui lòng nhập lý do từ chối khiếu nại.'); return; }
                resolveDispute(resolveTarget.id, `[Từ chối khiếu nại] ${resolveNote.trim()}`);
              }}>Từ chối khiếu nại</button>
              <button type="button" className="pp-main" onClick={() => {
                if (!resolveNote.trim()) { flash('Vui lòng nhập ghi chú xử lý trước khi chốt.'); return; }
                resolveDispute(resolveTarget.id, `[Đối soát lại] ${resolveNote.trim()}`);
              }}>Yêu cầu đối soát lại</button>
            </div>
          </div>
        </Modal>
      )}

      {logTarget && (
        <Modal onClose={() => setLogTarget(null)} maxWidth={540}>
          <div className="al-modal-head">
            <div>
              <h3>Lịch sử đối soát &amp; chốt công</h3>
              <div className="al-meta">{logTarget.name} · {logTarget.code} · Tháng {month}</div>
            </div>
            <button type="button" className="al-x" onClick={() => setLogTarget(null)} aria-label="Đóng">✕</button>
          </div>
          <div className="al-modal-body">
            <div className="al-box is-emerald" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <div className="al-box-k">Tóm tắt công tháng</div>
                <b>{logTarget.summary}</b>
              </div>
              <span className="pp-st-badge" style={{ background: '#DCFCE7', color: '#005F49' }}>
                {(STATUS_META[logTarget.status] || STATUS_META.confirmed).label}
              </span>
            </div>
            <div className="al-box-k" style={{ color: '#64748B' }}>Nhật ký xử lý</div>
            {logTarget.note ? logTarget.note.split('\n').filter(Boolean).map((line, i) => {
              const cls = line.includes('[Từ chối khiếu nại]') ? 'is-orange' : line.startsWith('[HR') ? 'is-emerald' : 'is-red';
              return <div key={i} className={'al-box ' + cls}>{line}</div>;
            }) : (
              <div className="al-box">Nhân sự đã tự xác nhận bảng công đúng lúc <b>{logTarget.updatedAt}</b> (không có khiếu nại phát sinh).</div>
            )}
          </div>
          <div className="al-modal-foot" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="pp-main" onClick={() => setLogTarget(null)}>Đóng</button>
          </div>
        </Modal>
      )}

      {unlockModal && (
        <Modal onClose={() => setUnlockModal(false)} maxWidth={480}>
          <div className="al-modal-head">
            <div>
              <h3>Mở khóa bảng công tháng {month}</h3>
              <div className="al-meta">Kỳ công sẽ quay lại Bước 2 để chỉnh sửa và khóa lại</div>
            </div>
            <button type="button" className="al-x" onClick={() => setUnlockModal(false)} aria-label="Đóng">✕</button>
          </div>
          <div className="al-modal-body">
            {period?.unlockRequested && (
              <div className="al-note-amber">📩 Yêu cầu từ HCNS:{'\n'}{period.unlockRequestLog}</div>
            )}
            <div>
              <label className="al-label">Lý do mở khóa <em>*</em></label>
              <textarea className="al-textarea" rows={3} value={unlockReason} onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="VD: Bổ sung 1 buổi dạy bù cho Giảng viên hoặc cập nhật đơn nghỉ phép…" />
            </div>
            <div className="al-meta">Hệ thống lưu lại người mở khóa, thời gian và lý do để kiểm toán.</div>
          </div>
          <div className="al-modal-foot">
            <button type="button" className="pp-outline-btn" onClick={() => setUnlockModal(false)}>Hủy</button>
            <button type="button" className="pp-main" onClick={handleUnlock} disabled={!unlockReason.trim()}>Xác nhận mở khóa</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
