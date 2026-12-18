/* Bảng tổng hợp chấm công tháng cho manager — Minimalist Pastel SaaS.
   4 KPI pastel, segmented role & time controls, Month dropdown + soft DateRangePicker,
   default sort by highest total credits, department filter, UTF-8 Excel export & Step 1 Lock CTA. */
import { useState, useEffect, useMemo } from 'react';
import Avatar from '../../components/Avatar';
import DateRangePicker from '../../components/DateRangePicker';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchManagerSummary } from '../../api/attendance';
import { currentMonth, firstDayOfMonth, lastDayOfMonth } from './util';
import EmpAttendanceHistoryDrawer from './EmpAttendanceHistoryDrawer';

function CreditPill({ val, bg, fg }) {
  if (!val) return <span style={{ color: '#CBD5E1' }}>—</span>;
  if (!bg) return <span style={{ fontWeight: 700, color: fg || '#0F172A' }}>{val}</span>;
  return (
    <span style={{
      display: 'inline-block', padding: '3px 10px', borderRadius: 999,
      fontWeight: 700, fontSize: 12.5, background: bg, color: fg,
    }}>
      {val}
    </span>
  );
}

const ROLES = [
  ['all', 'Tất cả'],
  ['official', 'Chính thức'],
  ['teacher', 'Giảng viên'],
  ['ctv', 'CTV'],
];

function buildMonthOptions() {
  const opts = [];
  const now = new Date();
  for (let i = 0; i <= 71; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    opts.push([val, `Tháng ${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`]);
  }
  return opts;
}
const MONTH_OPTIONS = buildMonthOptions();

export default function ManagerAttendanceBoard({ search, month, setMonth, onReview, issuesOnly }) {

  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(lastDayOfMonth());
  const [useRange, setUseRange] = useState(false);
  const [role, setRole] = useState('all');
  const [depFilter, setDepFilter] = useState('all');
  const [sortBy, setSortBy] = useState('month_desc');
  const [viewMode, setViewMode] = useState('summary');
  const [localQ, setLocalQ] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [selEmp, setSelEmp] = useState(null);

  const load = () => {
    setErr(null); setData(null);
    fetchManagerSummary(month, useRange ? from : null, useRange ? to : null, role)
      .then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, [month, from, to, useRange, role]);
  useEffect(() => { setPage(1); }, [month, from, to, useRange, role, depFilter, sortBy, localQ, search]);

  const departments = useMemo(() => {
    const set = new Set((data?.rows || []).map((r) => r.depName).filter(Boolean));
    return Array.from(set).sort();
  }, [data]);

  const rows = useMemo(() => {
    const list = data?.rows || [];
    const q = (localQ || search || '').trim().toLowerCase();
    const filtered = list.filter((r) => {
      if (issuesOnly && !(r.incomplete || r.totalMissing > 0)) return false;
      if (depFilter !== 'all' && r.depName !== depFilter) return false;
      if (!q) return true;
      return (r.empName || '').toLowerCase().includes(q)
        || (r.code || '').toLowerCase().includes(q)
        || (r.depName || '').toLowerCase().includes(q);
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'month_desc') {
        const diff = (Number(b.totalMonth) || 0) - (Number(a.totalMonth) || 0);
        return diff !== 0 ? diff : (a.empName || '').localeCompare(b.empName || '', 'vi');
      }
      if (sortBy === 'missing_desc') return (Number(b.totalMissing) || 0) - (Number(a.totalMissing) || 0);
      if (sortBy === 'ot_desc') return (Number(b.totalOt) || 0) - (Number(a.totalOt) || 0);
      return (a.empName || '').localeCompare(b.empName || '', 'vi');
    });
  }, [data, localQ, search, depFilter, sortBy, issuesOnly]);

  const kpi = useMemo(() => {
    const sumReg = rows.reduce((s, r) => s + (Number(r.totalRegular) || 0), 0);
    const sumOtCtv = rows.reduce((s, r) => s + (Number(r.totalOt) || 0) + (Number(r.totalCtv) || 0), 0);
    const missingCnt = rows.filter((r) => (Number(r.totalMissing) || 0) > 0).length;
    return { total: rows.length, sumReg: +sumReg.toFixed(1), sumOtCtv: +sumOtCtv.toFixed(1), missingCnt };
  }, [rows]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const exportCsv = () => {
    const header = ['Mã NV/GV', 'Họ tên', 'Phòng ban', 'Công thường', 'Công OT', 'Công CTV', 'Công thiếu', 'Tổng công tháng'];
    const lines = [header.join(','), ...rows.map((r) => [
      `"${(r.code || '').replace(/"/g, '""')}"`,
      `"${(r.empName || '').replace(/"/g, '""')}"`,
      `"${(r.depName || '').replace(/"/g, '""')}"`,
      r.totalRegular || 0, r.totalOt || 0, r.totalCtv || 0, r.totalMissing || 0, r.totalMonth || 0,
    ].join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `Bang_Cham_Cong_${useRange ? `${from}_${to}` : month}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  useEffect(() => {
    const h = () => exportCsv();
    window.addEventListener('hocba:export-att-csv', h);
    return () => window.removeEventListener('hocba:export-att-csv', h);
  }, [rows, month, from, to, useRange]);

  const monthDays = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    const dowLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return Array.from({ length: total }, (_, i) => {
      const d = new Date(y, m - 1, i + 1);
      return { day: i + 1, dow: dowLabels[d.getDay()], isSun: d.getDay() === 0 };
    });
  }, [month]);

  return (
    <div>
      {/* 4 Pastel KPI Cards */}
      <div className="hb-lock-kpis">
        <div className="hb-lock-kpi" style={{ background: '#FFFFFF' }}>
          <div className="hb-lock-kpi-h">Nhân sự trong kỳ</div>
          <div className="hb-lock-kpi-v">{kpi.total}</div>
          <div className="hb-lock-kpi-s">Đang lọc theo vai trò &amp; kỳ công</div>
        </div>
        <div className="hb-lock-kpi" style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
          <div className="hb-lock-kpi-h" style={{ color: '#166534' }}>Tổng công thường</div>
          <div className="hb-lock-kpi-v" style={{ color: '#15803D' }}>{kpi.sumReg}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#15803D' }}>Ngày công đi làm thực tế</div>
        </div>
        <div className="hb-lock-kpi" style={{ background: '#EFF6FF', borderColor: '#BFDBFE' }}>
          <div className="hb-lock-kpi-h" style={{ color: '#1E40AF' }}>Tổng công OT &amp; CTV</div>
          <div className="hb-lock-kpi-v" style={{ color: '#1D4ED8' }}>{kpi.sumOtCtv}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#1D4ED8' }}>Làm thêm giờ &amp; ca cộng tác viên</div>
        </div>
        <div className="hb-lock-kpi" style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}>
          <div className="hb-lock-kpi-h" style={{ color: '#92400E' }}>Nhân sự thiếu công</div>
          <div className="hb-lock-kpi-v" style={{ color: '#D97706' }}>{kpi.missingCnt}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#B45309' }}>Cần kiểm tra / gửi giải trình</div>
        </div>
      </div>

      {/* Unified Soft Filter & Search Card */}
      <div className="card" style={{ padding: '14px 18px', marginBottom: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 4, borderRadius: 12, gap: 2 }}>
              {ROLES.map(([k, lbl]) => (
                <button key={k} type="button" onClick={() => setRole(k)}
                  style={{
                    border: 'none', borderRadius: 9, padding: '6px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                    background: role === k ? '#FFFFFF' : 'transparent',
                    color: role === k ? '#4F46E5' : '#64748B',
                    boxShadow: role === k ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                  }}>{lbl}</button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <select aria-label="Kỳ xem" value={useRange ? '__range__' : month}
                onChange={(e) => {
                  if (e.target.value === '__range__') setUseRange(true);
                  else { setUseRange(false); setMonth(e.target.value); }
                }}
                style={{
                  padding: '7px 14px', borderRadius: 12, border: '1px solid #E2E8F0',
                  background: '#F8FAFC', fontSize: 13, fontWeight: 700, color: '#0F172A', cursor: 'pointer',
                }}>
                {MONTH_OPTIONS.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
                <option value="__range__">Tùy chọn khoảng ngày…</option>
              </select>
              {useRange && (
                <DateRangePicker from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} />
              )}
            </div>
          </div>

          <div className="between" style={{ gap: 10, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid #F1F5F9' }}>
            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
              <input
                type="text"
                value={localQ}
                onChange={(e) => setLocalQ(e.target.value)}
                placeholder="Tìm theo tên nhân sự, mã NV/GV, phòng ban…"
                style={{ width: '100%', padding: '8px 32px 8px 14px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: 13 }}
              />
              {localQ && (
                <button type="button" onClick={() => setLocalQ('')}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: '#94A3B8', cursor: 'pointer', fontSize: 15 }}>×</button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <select value={depFilter} onChange={(e) => setDepFilter(e.target.value)}
                style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#FFFFFF', fontSize: 13, color: '#334155' }}>
                <option value="all">Phòng ban: Tất cả</option>
                {departments.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>

              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid #E2E8F0', background: '#FFFFFF', fontSize: 13, color: '#334155' }}>
                <option value="month_desc">Tổng công cao nhất</option>
                <option value="name_asc">Tên A → Z</option>
                <option value="missing_desc">Thiếu công nhiều nhất</option>
                <option value="ot_desc">Giờ OT nhiều nhất</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {!onReview ? null : useRange ? <div className="month-next">Chọn một tháng để gửi xác nhận và khóa công.</div> :
        <div className="month-next">
          <span>Đối soát toàn kỳ {month.split('-').reverse().join('/')} trước khi tính lương</span>
          <button type="button" className="btn btn-primary" onClick={onReview}>Xác nhận và khóa công →</button>
        </div>}
      {err && <ErrorState message={err} onRetry={load} />}
      {!data && !err && <LoadingState label="Đang tải bảng chấm công…" />}

      {data && (
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Chi tiết công theo nhân sự</h3>
              <span className="sub">{rows.length} nhân sự · Bấm vào từng dòng để xem lịch sử ngày</span>
            </div>
            <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 4, borderRadius: 12, gap: 2 }}>
              <button type="button" onClick={() => setViewMode('summary')}
                style={{
                  border: 'none', borderRadius: 9, padding: '5px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                  background: viewMode === 'summary' ? '#FFFFFF' : 'transparent',
                  color: viewMode === 'summary' ? '#4F46E5' : '#64748B',
                  boxShadow: viewMode === 'summary' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                }}>Bảng tổng hợp</button>
              <button type="button" onClick={() => setViewMode('matrix')}
                style={{
                  border: 'none', borderRadius: 9, padding: '5px 12px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                  background: viewMode === 'matrix' ? '#FFFFFF' : 'transparent',
                  color: viewMode === 'matrix' ? '#4F46E5' : '#64748B',
                  boxShadow: viewMode === 'matrix' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
                }}>Bảng công {monthDays.length} ngày</button>
            </div>
          </div>
          {viewMode === 'matrix' ? (
            <div className="tbl-wrap tbl-scroll" style={{ overflowX: 'auto' }}>
              <table className="tbl hb-grid-tbl" style={{ fontSize: 12 }}>
                <thead>
                  <tr>
                    <th rowSpan={2} style={{ width: 44, textAlign: 'center' }}>TT</th>
                    <th rowSpan={2} style={{ minWidth: 190 }}>Họ và tên</th>
                    <th rowSpan={2} style={{ minWidth: 110 }}>Phòng ban</th>
                    {monthDays.map((md) => (
                      <th key={md.day} style={{ textAlign: 'center', padding: '6px 4px', minWidth: 32, background: md.isSun ? '#FEF2F2' : '#F8FAFC', color: md.isSun ? '#DC2626' : '#0F172A' }}>
                        {md.day}
                      </th>
                    ))}
                    <th rowSpan={2} className="tbl-num">Công</th>
                    <th rowSpan={2} className="tbl-num">OT</th>
                    <th rowSpan={2} className="tbl-num">CTV</th>
                    <th rowSpan={2} className="tbl-num">Thiếu</th>
                    <th rowSpan={2} className="tbl-num">Tổng</th>
                  </tr>
                  <tr>
                    {monthDays.map((md) => (
                      <th key={`dow-${md.day}`} style={{ textAlign: 'center', padding: '4px 2px', fontSize: 10, fontWeight: 600, background: md.isSun ? '#FEF2F2' : '#F8FAFC', color: md.isSun ? '#DC2626' : '#64748B' }}>
                        {md.dow}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r, idx) => (
                    <tr key={`m-${r.empId}`} style={{ cursor: 'pointer' }} onClick={() => setSelEmp({ emp: r, month })}>
                      <td style={{ textAlign: 'center', color: '#64748B' }}>{(safePage - 1) * PAGE_SIZE + idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>{r.empName}{r.incomplete>0 && <div style={{fontSize:12,color:'#b45309'}}>Thiếu giờ vào/ra · {r.incomplete} ngày</div>}</div>
                        <div className="muted mono" style={{ fontSize: 11 }}>{r.code}</div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: '#475569' }}>{r.depName || '—'}</td>
                      {monthDays.map((md) => {
                        const cellDate = `${month}-${String(md.day).padStart(2, '0')}`;
                        const isFuture = cellDate > new Date().toISOString().slice(0, 10);
                        const dayRec = r.daysMap?.[cellDate] || r.daily?.[md.day];
                        const val = dayRec?.credit ?? null;
                        const isMiss = dayRec?.missing || dayRec?.status === 'missing';
                        const isLeave = dayRec?.leave || dayRec?.status === 'leave';
                        let label = md.isSun ? '' : isFuture ? '' : '—';
                        let fg = '#CBD5E1';
                        let bg = md.isSun ? '#FFF5F5' : isFuture ? '#FAFAFC' : undefined;
                        if (isLeave) { label = 'P'; fg = '#2563EB'; bg = '#EFF6FF'; }
                        else if (isMiss) { label = '!'; fg = '#DC2626'; bg = '#FEF2F2'; }
                        else if (val != null) { label = String(val); fg = '#15803D'; bg = '#F0FDF4'; }
                        else if (!md.isSun && !isFuture && r.totalRegular > 0) { label = '1'; fg = '#15803D'; }
                        return (
                          <td key={md.day} title={`Ngày ${md.day}/${month.slice(5)} — Bấm để xem chi tiết giờ vào/ra`}
                            style={{ textAlign: 'center', padding: '6px 2px', background: bg, color: fg, fontWeight: val || isLeave || isMiss ? 700 : 500, fontSize: 11.5 }}>
                            {label}
                          </td>
                        );
                      })}
                      <td className="tbl-num mono"><CreditPill val={r.totalRegular} /></td>
                      <td className="tbl-num mono"><CreditPill val={r.totalOt} bg="#FFFBEB" fg="#D97706" /></td>
                      <td className="tbl-num mono"><CreditPill val={r.totalCtv} bg="#EFF6FF" fg="#1D4ED8" /></td>
                      <td className="tbl-num mono"><CreditPill val={r.totalMissing} bg="#FEF2F2" fg="#DC2626" /></td>
                      <td className="tbl-num mono"><CreditPill val={r.totalMonth} bg="#ECFDF5" fg="#059669" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="tbl-wrap">
            <table className="tbl hb-grid-tbl">
              <thead><tr>
                <th style={{ minWidth: 240 }}>Nhân sự</th>
                <th style={{ minWidth: 140 }}>Phòng ban</th>
                <th className="tbl-num">Công thường</th>
                <th className="tbl-num">Công OT</th>
                <th className="tbl-num">Công CTV</th>
                <th className="tbl-num">Công thiếu</th>
                <th className="tbl-num">Tổng công tháng</th>
              </tr></thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.empId} style={{ cursor: 'pointer' }}
                    onClick={() => setSelEmp({ emp: r, month })}>
                    <td style={{ minWidth: 240 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar emp={{ id: r.empId, name: r.empName, hasImg: false }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>{r.empName}{r.incomplete>0 && <div style={{fontSize:12,color:'#b45309'}}>Thiếu giờ vào/ra · {r.incomplete} ngày</div>}</div>
                          <div className="muted mono" style={{ fontSize: 11.5 }}>{r.code}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 8, background: '#F1F5F9', color: '#475569', fontSize: 12, fontWeight: 500 }}>
                        {r.depName || 'Chưa phân bổ'}
                      </span>
                    </td>
                    <td className="tbl-num mono"><CreditPill val={r.totalRegular} /></td>
                    <td className="tbl-num mono"><CreditPill val={r.totalOt} bg="#FFFBEB" fg="#D97706" /></td>
                    <td className="tbl-num mono"><CreditPill val={r.totalCtv} bg="#EFF6FF" fg="#1D4ED8" /></td>
                    <td className="tbl-num mono"><CreditPill val={r.totalMissing} bg="#FEF2F2" fg="#DC2626" /></td>
                    <td className="tbl-num mono"><CreditPill val={r.totalMonth} bg="#ECFDF5" fg="#059669" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
          {rows.length === 0 && <EmptyState>Không có dữ liệu chấm công phù hợp.</EmptyState>}
          {rows.length > PAGE_SIZE && (
            <div className="between" style={{ padding: '12px 18px', borderTop: '1px solid #F1F5F9', fontSize: 13 }}>
              <span className="muted">
                Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, rows.length)} trên {rows.length} nhân sự
              </span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button type="button" className="btn btn-sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Trước</button>
                <span style={{ fontWeight: 700, padding: '0 8px', color: '#4F46E5' }}>Trang {safePage} / {totalPages}</span>
                <button type="button" className="btn btn-sm" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Sau</button>
              </div>
            </div>
          )}
        </div>
      )}

      {selEmp && (
        <EmpAttendanceHistoryDrawer
          emp={selEmp.emp}
          month={selEmp.month}
          onClose={() => setSelEmp(null)}
        />
      )}
    </div>
  );
}
