/* Bảng tổng hợp chấm công tháng cho manager — Minimalist SaaS Redesign.
   1 dòng/NV với KPI tổng quan, lọc nhanh vai trò/tên, không cắt tên, click hàng → EmpAttendanceHistoryDrawer. */
import { useState, useEffect, useMemo } from 'react';
import Avatar from '../../components/Avatar';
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

export default function ManagerAttendanceBoard({ search }) {
  const [month, setMonth] = useState(currentMonth());
  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(lastDayOfMonth());
  const [useRange, setUseRange] = useState(false);
  const [role, setRole] = useState('all');
  const [localQ, setLocalQ] = useState('');
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [selEmp, setSelEmp] = useState(null);

  const load = () => {
    setErr(null); setData(null);
    fetchManagerSummary(month, useRange ? from : null, useRange ? to : null, role)
      .then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, [month, from, to, useRange, role]);

  const rows = useMemo(() => {
    const list = data?.rows || [];
    const q = (localQ || search || '').trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) => (r.empName || '').toLowerCase().includes(q)
      || (r.code || '').toLowerCase().includes(q)
      || (r.depName || '').toLowerCase().includes(q));
  }, [data, localQ, search]);

  const kpi = useMemo(() => {
    const sumReg = rows.reduce((s, r) => s + (Number(r.totalRegular) || 0), 0);
    const sumOtCtv = rows.reduce((s, r) => s + (Number(r.totalOt) || 0) + (Number(r.totalCtv) || 0), 0);
    const missingCnt = rows.filter((r) => (Number(r.totalMissing) || 0) > 0).length;
    return {
      total: rows.length,
      sumReg: +sumReg.toFixed(1),
      sumOtCtv: +sumOtCtv.toFixed(1),
      missingCnt,
    };
  }, [rows]);

  return (
    <div>
      {/* 4 Executive Summary KPI Cards */}
      <div className="hb-lock-kpis">
        <div className="hb-lock-kpi" style={{ background: '#FFFFFF' }}>
          <div className="hb-lock-kpi-h">Nhân sự trong kỳ</div>
          <div className="hb-lock-kpi-v">{kpi.total}</div>
          <div className="hb-lock-kpi-s">Đang lọc theo vai trò & kỳ công</div>
        </div>
        <div className="hb-lock-kpi" style={{ background: '#F0FDF4', borderColor: '#BBF7D0' }}>
          <div className="hb-lock-kpi-h" style={{ color: '#166534' }}>Tổng công thường</div>
          <div className="hb-lock-kpi-v" style={{ color: '#15803D' }}>{kpi.sumReg}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#15803D' }}>Ngày công đi làm thực tế</div>
        </div>
        <div className="hb-lock-kpi" style={{ background: '#EFF6FF', borderColor: '#BFDBFE' }}>
          <div className="hb-lock-kpi-h" style={{ color: '#1E40AF' }}>Tổng công OT & CTV</div>
          <div className="hb-lock-kpi-v" style={{ color: '#1D4ED8' }}>{kpi.sumOtCtv}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#1D4ED8' }}>Làm thêm giờ & ca cộng tác viên</div>
        </div>
        <div className="hb-lock-kpi" style={{ background: '#FFFBEB', borderColor: '#FDE68A' }}>
          <div className="hb-lock-kpi-h" style={{ color: '#92400E' }}>Nhân sự thiếu công</div>
          <div className="hb-lock-kpi-v" style={{ color: '#D97706' }}>{kpi.missingCnt}</div>
          <div className="hb-lock-kpi-s" style={{ color: '#B45309' }}>Cần kiểm tra / gửi giải trình</div>
        </div>
      </div>

      {/* Unified Minimalist Toolbar Card */}
      <div className="card" style={{ padding: '14px 18px', marginBottom: 16 }}>
        <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {ROLES.map(([k, lbl]) => (
              <button key={k} type="button"
                className={`btn btn-sm ${role === k ? 'btn-primary' : ''}`}
                onClick={() => setRole(k)}>{lbl}</button>
            ))}
            <div style={{ borderLeft: '1px solid #E2E8F0', height: 22, margin: '0 6px' }} />
            {useRange ? (
              <>
                <input type="date" className="sel" value={from} onChange={(e) => setFrom(e.target.value)} />
                <span className="muted" style={{ fontSize: 12 }}>→</span>
                <input type="date" className="sel" value={to} onChange={(e) => setTo(e.target.value)} />
              </>
            ) : (
              <input type="month" className="sel" value={month} onChange={(e) => setMonth(e.target.value)} />
            )}
            <button type="button" className="btn btn-sm" onClick={() => setUseRange(!useRange)}>
              {useRange ? 'Theo tháng' : 'Khoảng ngày'}
            </button>
          </div>
          <input
            type="text"
            value={localQ}
            onChange={(e) => setLocalQ(e.target.value)}
            placeholder="Tìm nhanh tên, mã NV, phòng ban…"
            style={{ width: 240, padding: '7px 12px', borderRadius: 999, border: '1px solid #E2E8F0', fontSize: 13 }}
          />
        </div>
      </div>

      {err && <ErrorState message={err} onRetry={load} />}
      {!data && !err && <LoadingState label="Đang tải bảng chấm công…" />}

      {data && (
        <div className="card">
          <div className="card-head">
            <h3>Chi tiết công theo nhân sự</h3>
            <span className="sub">{rows.length} nhân sự · Bấm vào từng dòng để xem lịch sử ngày</span>
          </div>
          <div className="tbl-wrap">
            <table className="tbl">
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
                {rows.map((r) => (
                  <tr key={r.empId} style={{ cursor: 'pointer' }}
                    onClick={() => setSelEmp({ emp: r, month })}>
                    <td style={{ minWidth: 240 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar emp={{ id: r.empId, name: r.empName, hasImg: false }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>{r.empName}</div>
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
          {rows.length === 0 && <EmptyState>Không có dữ liệu chấm công phù hợp.</EmptyState>}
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
