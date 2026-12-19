/* Bảng chấm công phòng ban — Tổng hợp tháng + Chi tiết ngày công NV (Quản lý) — chuẩn Stitch
   Nối trực tiếp API thật fetchManagerSummary + /hocba-hrm/api/attendance/employee/:id/history. */
import { useState, useEffect, useMemo } from 'react';
import Icon from '../../components/Icon';
import Pager, { usePaged } from '../../components/Pager';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchManagerSummary, fetchEmpHistory } from '../../api/attendance';
import { fmtDate } from '../../utils/format';
import '../payroll/Period.css';
import { currentMonth, fmtTime, attStatus, fmtCredit } from './util';

const MINI_STYLE = {
  '1': { bg: '#DCFCE7', fg: '#15803D' },
  '+': { bg: '#D1FAE5', fg: '#005F49' },
  'M': { bg: '#FEF3C7', fg: '#B45309' },
  '!': { bg: '#FEE2E2', fg: '#DC2626' },
  '-': { bg: '#F1F5F9', fg: '#94A3B8' },
};

function EmployeeDetailPage({ emp, allEmps, month, onSelectEmp, onBack }) {
  const [hist, setHist] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('all'); // 'all' | 'issue' | 'ot'

  const empId = emp.empId || emp.id;
  const load = () => {
    setErr(null); setHist(null);
    fetchEmpHistory(empId, month, 'all')
      .then(setHist)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [empId, month]);

  const rows = hist?.rows || [];
  const summary = hist?.summary || {};
  const initials = (emp.displayName || 'NV').trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();

  const issueRows = useMemo(() => rows.filter((r) => (r.lateMinutes || 0) > 0 || (r.earlyLeaveMinutes || 0) > 0 || (r.missingMinutes || 0) > 0 || (r.checkIn && !r.checkOut)), [rows]);
  const otRows = useMemo(() => rows.filter((r) => r.rowType === 'ot' || (r.otHours || 0) > 0), [rows]);
  const filtered = tab === 'issue' ? issueRows : tab === 'ot' ? otRows : rows;

  const lateCount = rows.filter((r) => (r.lateMinutes || 0) > 0 || (r.earlyLeaveMinutes || 0) > 0).length;
  const lateMins = rows.reduce((s, r) => s + (r.lateMinutes || 0) + (r.earlyLeaveMinutes || 0), 0);
  const missingCount = rows.filter((r) => (r.missingMinutes || 0) > 0 || (r.checkIn && !r.checkOut)).length;

  const exportEmpCsv = () => {
    const header = ['Ngày', 'Ca làm việc', 'Giờ vào', 'Giờ ra', 'Công', 'Trạng thái'];
    const lines = [header.join(','), ...filtered.map((r) => {
      const [lbl] = attStatus(r.statusKey);
      return [fmtDate(r.date), `"${r.shiftLabel || 'Hành chính'}"`, fmtTime(r.checkIn), fmtTime(r.checkOut), r.workCredit ?? 0, `"${lbl}"`].join(',');
    })];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `chi-tiet-cong-${emp.code || empId}-${month}.csv`;
    a.click();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Breadcrumb Back Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
        <button type="button" className="st-btn" style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={onBack}>
          ← Bảng công phòng ban
        </button>
        <span style={{ color: 'var(--st-muted)' }}>/</span>
        <span style={{ fontWeight: 600, color: 'var(--st-ink)' }}>Chi tiết ngày công: {emp.displayName}</span>
      </div>

      {/* Employee Header */}
      <section style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 46, height: 46, borderRadius: '9999px', background: '#C6EBDA', color: '#005F49', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 15, flexShrink: 0 }}>
            {initials}
          </div>
          <div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--st-ink)' }}>{emp.displayName}</h2>
              {emp.code && <span className="st-badge neutral">{emp.code}</span>}
            </div>
            <div style={{ fontSize: 13, color: 'var(--st-ink-sub)', marginTop: 2 }}>
              {emp.depName || 'Phòng ban'} • Nhật ký chấm công từng ngày Tháng {month.split('-').reverse().join('/')}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <select value={empId} onChange={(e) => {
            const next = allEmps.find((x) => String(x.empId || x.id) === e.target.value);
            if (next) onSelectEmp(next);
          }} aria-label="Chuyển nhân viên"
            style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13, fontWeight: 500 }}>
            {allEmps.map((x) => (
              <option key={x.empId || x.id} value={x.empId || x.id}>{x.displayName} {x.code ? `(${x.code})` : ''}</option>
            ))}
          </select>
          <button type="button" className="st-btn" onClick={exportEmpCsv}>
            <Icon name="download" size={15} />
            <span>Xuất bảng công NV</span>
          </button>
        </div>
      </section>

      {err && <ErrorState message={err} onRetry={load} />}
      {!hist && !err && <LoadingState label="Đang tải nhật ký chấm công nhân viên…" />}

      {hist && (
        <>
          {/* 4 Pastel KPI Cards */}
          <section className="st-kpi-grid">
            <div className="st-kpi primary">
              <span className="st-kpi-label">Công thực tế / Chuẩn</span>
              <span className="st-kpi-val">{summary.netCredit ?? emp.actual} / {emp.std}</span>
              <span className="st-kpi-sub">{summary.daysPresent ?? 0} ngày có mặt</span>
            </div>
            <div className="st-kpi success">
              <span className="st-kpi-label">OT đã duyệt</span>
              <span className="st-kpi-val">{summary.otHours ?? emp.otHours} giờ</span>
              <span className="st-kpi-sub">Công OT: {summary.congOt ?? 0}</span>
            </div>
            <div className="st-kpi warning">
              <span className="st-kpi-label">Đi muộn / Về sớm</span>
              <span className="st-kpi-val">{lateCount} lần</span>
              <span className="st-kpi-sub">{lateMins > 0 ? `Tổng ${lateMins} phút` : 'Đúng giờ 100%'}</span>
            </div>
            <div className="st-kpi accent">
              <span className="st-kpi-label">Thiếu chốt công</span>
              <span className="st-kpi-val">{missingCount} ngày</span>
              <span className="st-kpi-sub">{missingCount > 0 ? 'Cần kiểm tra giải trình' : 'Đầy đủ lượt vào/ra'}</span>
            </div>
          </section>

          {/* Daily Table */}
          <section className="st-card">
            <div className="st-card-head">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button type="button" onClick={() => setTab('all')} className={'st-subnav-btn' + (tab === 'all' ? ' active' : '')} style={{ padding: '6px 12px', border: '1px solid var(--st-border)' }}>
                  Tất cả ngày ({rows.length})
                </button>
                <button type="button" onClick={() => setTab('issue')} className={'st-subnav-btn' + (tab === 'issue' ? ' active' : '')} style={{ padding: '6px 12px', border: '1px solid var(--st-border)' }}>
                  Bất thường / Thiếu công ({issueRows.length})
                </button>
                <button type="button" onClick={() => setTab('ot')} className={'st-subnav-btn' + (tab === 'ot' ? ' active' : '')} style={{ padding: '6px 12px', border: '1px solid var(--st-border)' }}>
                  Có OT ({otRows.length})
                </button>
              </div>
              <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>Ca chuẩn: Hành chính (08:30 – 17:30)</span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Ca làm việc</th>
                    <th>Giờ vào</th>
                    <th>Giờ ra</th>
                    <th>Công</th>
                    <th>OT</th>
                    <th>Trạng thái</th>
                    <th>Đơn / Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const [lbl, kind] = attStatus(r.statusKey);
                    const bCls = kind === 'green' ? 'success' : kind === 'amber' ? 'warning' : kind === 'red' ? 'error' : 'neutral';
                    const missOut = r.checkIn && !r.checkOut;
                    return (
                      <tr key={(r.rowType || 'r') + '-' + r.id}>
                        <td className="st-mono" style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{fmtDate(r.date)}</td>
                        <td>{r.shiftLabel || (r.rowType === 'ot' ? 'Hành chính + OT' : 'Hành chính')}</td>
                        <td className="st-mono" style={{ color: r.lateMinutes > 0 ? 'var(--st-warning)' : 'var(--st-ink)' }}>{fmtTime(r.checkIn)}</td>
                        <td className="st-mono" style={{ color: missOut ? 'var(--st-error)' : 'var(--st-ink)' }}>{missOut ? 'Chưa chốt' : fmtTime(r.checkOut)}</td>
                        <td className="st-mono" style={{ fontWeight: 600 }}>{fmtCredit(r.workCredit)}</td>
                        <td className="st-mono" style={{ color: 'var(--st-primary)', fontWeight: 600 }}>{r.otHours > 0 ? `+${r.otHours}h` : '—'}</td>
                        <td><span className={`st-badge ${bCls}`}>{r.lateMinutes > 0 ? `Đi muộn ${r.lateMinutes}p` : missOut ? 'Thiếu chốt ra' : lbl}</span></td>
                        <td style={{ fontSize: 13, color: 'var(--st-ink-sub)' }}>{r.note || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length === 0 && <div style={{ padding: 24 }}><EmptyState>Không có bản ghi phù hợp.</EmptyState></div>}
          </section>
        </>
      )}
    </div>
  );
}

export default function TeamAttendanceBoard({ month: propMonth, setMonth: setPropMonth }) {
  const [localMonth, setLocalMonth] = useState(currentMonth());
  const month = propMonth || localMonth;
  const setMonth = setPropMonth || setLocalMonth;

  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [q, setQ] = useState('');
  const [selectedEmp, setSelectedEmp] = useState(null);

  const load = () => {
    setErr(null); setData(null);
    fetchManagerSummary(month, 'all')
      .then(setData)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, [month]);

  const rows = data?.rows || [];
  const enriched = useMemo(() => {
    return rows.map((r) => {
      const displayName = r.empName || r.name || r.code || 'Nhân viên';
      const hasIssue = (r.deficitCredit || 0) > 0 || (r.missingDays || 0) > 0 || (r.lateCount || 0) > 0 || (r.missingCount || 0) > 0;
      const otHours = Number(r.otHours ?? r.congOt ?? 0);
      const actual = Number(r.congThuong ?? r.netCredit ?? r.totalCredit ?? 0);
      const std = Number(r.standardDays || 22);
      const matrix = hasIssue ? ['1', 'M', '!', '1', '1'] : otHours > 0 ? ['1', '+', '1', '1', '1'] : actual > 0 ? ['1', '1', '1', '1', '1'] : ['-', '-', '-', '-', '-'];
      return { ...r, displayName, hasIssue, otHours, actual, std, matrix };
    });
  }, [rows]);

  const issueCount = useMemo(() => enriched.filter((r) => r.hasIssue).length, [enriched]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return enriched.filter((r) => {
      if (onlyIssues && !r.hasIssue) return false;
      if (kw && !`${r.displayName} ${r.code || ''} ${r.depName || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });
  }, [enriched, onlyIssues, q]);

  const stats = useMemo(() => ({
    totalEmp: enriched.length,
    totalActual: Number(enriched.reduce((s, r) => s + r.actual, 0).toFixed(1)),
    totalOt: Number(enriched.reduce((s, r) => s + r.otHours, 0).toFixed(1)),
    issueCount,
  }), [enriched, issueCount]);
  const pg = usePaged(filtered, JSON.stringify([month, onlyIssues, q]));

  if (selectedEmp) {
    return (
      <EmployeeDetailPage
        emp={selectedEmp}
        allEmps={enriched}
        month={month}
        onSelectEmp={setSelectedEmp}
        onBack={() => setSelectedEmp(null)}
      />
    );
  }

  const exportCsv = () => {
    const header = ['Mã NV', 'Nhân viên', 'Phòng ban', 'Công chuẩn', 'Thực tế', 'OT duyệt', 'Trạng thái'];
    const lines = [header.join(','), ...filtered.map((r) => [
      r.code || '', `"${r.displayName.replace(/"/g, '""')}"`, `"${(r.depName || '').replace(/"/g, '""')}"`,
      r.std, r.actual, r.otHours, r.hasIssue ? 'Thiếu công / Đi muộn' : 'Đủ công',
    ].join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bang-cong-phong-ban-${month}.csv`;
    a.click();
  };

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <LoadingState label="Đang tải bảng công phòng ban…" />;

  return (
    <div className="pp">
      <div className="pp-banner">
        <div className="pp-banner-left">
          <span className="pp-banner-icon is-ok">▦</span>
          <div>
            <div className="pp-banner-title">Bảng công tổng hợp · <span className="pp-em">Tháng {month.split('-').reverse().join('/')}</span></div>
            <div className="pp-banner-sub">Công chuẩn, công thực tế, OT đã duyệt và bất thường của từng nhân sự. Bấm vào dòng để xem chi tiết ngày công.</div>
          </div>
        </div>
        <div className="pp-banner-actions">
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)}
            style={{ font: 'inherit', fontWeight: 600, fontSize: 12.5, padding: '6px 10px', border: '1px solid #E2E8F0', borderRadius: 9, background: '#fff' }} />
          <button type="button" className="pp-main" onClick={exportCsv}>⬇ Xuất Excel</button>
        </div>
      </div>

      <div className="pp-kpi-grid">
        <div className="pp-kpi-card pp-kpi-top-teal">
          <div className="pp-kpi-row"><span className="pp-kpi-label">Nhân sự trong phạm vi</span><span className="pp-kpi-ic is-teal">👥</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.totalEmp}</strong><span className="pp-kpi-chip is-teal">Nhân sự</span></div>
        </div>
        <div className="pp-kpi-card pp-kpi-top-emerald">
          <div className="pp-kpi-row"><span className="pp-kpi-label">Tổng công thực tế</span><span className="pp-kpi-ic is-emerald">✓</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.totalActual}</strong><span className="pp-kpi-chip is-emerald">Công</span></div>
        </div>
        <div className="pp-kpi-card pp-kpi-top-amber">
          <div className="pp-kpi-row"><span className="pp-kpi-label">Giờ OT đã duyệt</span><span className="pp-kpi-ic is-amber">⏱</span></div>
          <div className="pp-kpi-val-row"><strong>{stats.totalOt}</strong><span className="pp-kpi-chip is-amber">Giờ</span></div>
        </div>
        <button type="button" className={'pp-kpi-card' + (stats.issueCount ? ' is-red' : ' pp-kpi-top-orange') + (onlyIssues ? ' is-active' : '')} onClick={() => setOnlyIssues((v) => !v)}>
          <div className="pp-kpi-row"><span className="pp-kpi-label">Thiếu công / đi muộn</span><span className="pp-kpi-ic is-orange">!</span></div>
          <div className="pp-kpi-val-row"><strong className={stats.issueCount ? 'pp-red' : ''}>{stats.issueCount}</strong><span className="pp-kpi-chip is-orange">Lọc bất thường →</span></div>
        </button>
      </div>

      <div className="pp-filter-bar">
        <div className="pp-pills">
          <button type="button" className={'pp-f-pill' + (!onlyIssues ? ' active' : '')} onClick={() => setOnlyIssues(false)}>Tất cả ({enriched.length})</button>
          <button type="button" className={'pp-f-pill' + (onlyIssues ? ' active' : '')} onClick={() => setOnlyIssues(true)}>Bất thường / Thiếu công ({issueCount})</button>
        </div>
        <div className="pp-search-right">
          <label className="pp-search-box">
            <span>⌕</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên hoặc mã NV…" />
          </label>
        </div>
      </div>

      <div className="pp-card">
        <div className="pp-card-head">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <h3>Chi tiết công theo nhân sự</h3>
            <span>{filtered.length} nhân sự</span>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl hb-grid-tbl">
            <thead>
              <tr>
                <th>Nhân viên</th>
                <th>Phòng ban / Chức danh</th>
                <th>Công chuẩn</th>
                <th>Thực tế</th>
                <th>OT duyệt</th>
                <th>Đi muộn / Thiếu</th>
                <th>Ma trận tuần gần nhất</th>
                <th style={{ textAlign: 'right' }}>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((r) => (
                <tr key={r.empId || r.id} onClick={() => setSelectedEmp(r)} style={{ cursor: 'pointer' }}>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--st-ink)' }}>{r.displayName}</div>
                    <div style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>{r.code || '—'}</div>
                  </td>
                  <td style={{ fontSize: 13, color: 'var(--st-ink-sub)' }}>{r.jobTitle || r.depName || '—'}</td>
                  <td className="st-mono">{r.std.toFixed(1)}</td>
                  <td className="st-mono" style={{ fontWeight: 700, color: r.hasIssue ? 'var(--st-error)' : 'var(--st-ink)' }}>{r.actual.toFixed(1)}</td>
                  <td className="st-mono">{r.otHours > 0 ? `${r.otHours}h` : '—'}</td>
                  <td>
                    {r.hasIssue ? (
                      <span className="st-badge error">
                        {r.missingDays > 0 ? `Thiếu ${r.missingDays} ngày` : r.deficitCredit > 0 ? `Thiếu ${r.deficitCredit} công` : `Muộn ${r.lateCount} lần`}
                      </span>
                    ) : (
                      <span className="st-badge success">Đủ công</span>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'inline-flex', gap: 4 }}>
                      {r.matrix.map((cell, i) => {
                        const st = MINI_STYLE[cell] || MINI_STYLE['-'];
                        return (
                          <span key={i} style={{ width: 22, height: 22, borderRadius: 6, background: st.bg, color: st.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                            {cell}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontSize: 12.5, fontWeight: 600, color: 'var(--st-primary)' }}>
                    Xem chi tiết &gt;
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="nhân sự" />

        {filtered.length === 0 && <div style={{ padding: 24 }}><EmptyState>Không có nhân sự phù hợp.</EmptyState></div>}

        <div style={{ padding: '10px 16px', background: 'var(--st-surface-low)', borderTop: '1px solid var(--st-border)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, fontSize: 12, color: 'var(--st-ink-sub)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <span><b style={{ background: '#DCFCE7', color: '#15803D', padding: '1px 6px', borderRadius: 4 }}>1</b> Đủ công</span>
            <span><b style={{ background: '#D1FAE5', color: '#005F49', padding: '1px 6px', borderRadius: 4 }}>+</b> Có OT duyệt</span>
            <span><b style={{ background: '#FEF3C7', color: '#B45309', padding: '1px 6px', borderRadius: 4 }}>M</b> Đi muộn</span>
            <span><b style={{ background: '#FEE2E2', color: '#DC2626', padding: '1px 6px', borderRadius: 4 }}>!</b> Thiếu chốt / Bất thường</span>
          </div>
          <span>Bấm vào dòng nhân viên để mở trang chi tiết ngày công</span>
        </div>
      </div>
    </div>
  );
}
