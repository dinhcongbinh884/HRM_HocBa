import { useState, useEffect } from 'react';
import Badge from '../../components/Badge';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchOtTable } from '../../api/attendance';
import { fmtDate } from '../../utils/format';
import { fmtTime, firstDayOfMonth, lastDayOfMonth } from './util';

import { shiftRate } from './shiftRate';
import Pager, { usePaged } from '../../components/Pager';

const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
export default function OtTable({ month, setMonth }) {
  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(lastDayOfMonth());
  const [useRange, setUseRange] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);


  const load = () => {
    setErr(null); setData(null);
    fetchOtTable(month, useRange ? from : null, useRange ? to : null)
      .then(setData).catch((e) => setErr(e.message));
  };
  useEffect(load, [month, from, to, useRange]);

  const [typeFilter,setTypeFilter] = useState('');
  const rows = (data?.rows || []).filter(r=>!typeFilter || r.shiftType===typeFilter);
  const sum = key => rows.reduce((n,r)=>n+(r.counted ? Number(r[key]) : 0),0);
  const pg = usePaged(rows, JSON.stringify([month, from, to, useRange, typeFilter]));
  return (
    <div className="card"  style={{ padding: 18 }}>
      <div className="between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 12 }}>
        <select aria-label="Loại ca" className="sel" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}>
          <option value="">Tất cả ca đã duyệt</option><option value="ot">Tăng ca</option><option value="ctv">Cộng tác viên</option></select>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {useRange ? (
            <>
              <input type="date" className="sel" value={from} onChange={(e) => setFrom(e.target.value)} />
              <span className="muted">→</span>
              <input type="date" className="sel" value={to} onChange={(e) => setTo(e.target.value)} />
            </>
          ) : (
            <input type="month" className="sel" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => setUseRange(!useRange)}>
            {useRange ? 'Xem theo tháng' : 'Xem theo khoảng ngày'}
          </button>
        </div>
      </div>

      {err && <ErrorState message={err} onRetry={load} />}
      {!data && !err && <LoadingState label="Đang tải dữ liệu OT…" />}

      {data && (
        <>
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 16 }}>
            <div className="stat" style={{ padding: '14px 16px' }}>
              <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1 }}>{number.format(sum('hours'))}</div>
              <div className="stat-lbl" style={{ marginTop: 4 }}>Giờ đã chấm</div>
            </div>
            <div className="stat" style={{ padding: '14px 16px' }}>
              <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1, color: 'var(--green)' }}>{number.format(sum('congCa'))}</div>
              <div className="stat-lbl" style={{ marginTop: 4 }}>Công quy đổi</div>
            </div>
            <div className="stat" style={{ padding: '14px 16px' }}>
              <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1 }}>{rows.filter(r=>r.counted).length}/{rows.length}</div>
              <div className="stat-lbl" style={{ marginTop: 4 }}>Ca đã chấm / tổng số ca</div>
            </div>
          </div>

          <div style={{padding:'10px 14px',background:'#f1f6ff',color:'#324978',borderRadius:10,marginBottom:12,fontSize:13}}>
            <strong>Công quy đổi</strong> = Giờ đã chấm ÷ 8 × Hệ số. Ví dụ, 4 giờ ở mức 150% được tính 0,75 công.
          </div>
          <div className="tbl-wrap">
            <table className="tbl" style={{minWidth:960}}>
              <thead><tr>
                <th>Nhân viên</th><th>Phòng</th><th>Ngày</th><th>Giờ ca</th>
                <th className="tbl-num">Giờ đã chấm</th><th>Loại ca</th><th>Hệ số tính công</th>
                <th className="tbl-num">Quy đổi</th><th>Trạng thái</th>
              </tr></thead>
              <tbody>
                {pg.pageItems.map((r) => {
                  const { type, day, percent, mismatch } = shiftRate(r);
                  return (
                  <tr key={r.id}>
                    <td>{r.empName}<div className="muted" style={{ fontSize: 11 }}>{r.code}</div></td>
                    <td>{r.depName}</td>
                    <td className="mono">{fmtDate(r.date)}</td>
                    <td className="mono">{fmtTime(r.start)}–{fmtTime(r.end)}</td>
                    <td className="tbl-num mono">{r.counted ? number.format(r.hours) : '—'}</td>
                    <td>
                      <Badge kind={r.shiftType === 'ot' ? 'blue' : 'gray'}>{type}</Badge>
                    </td>
                    <td style={{whiteSpace:'normal',minWidth:145}}>
                      <strong>{percent === null ? 'Chưa rõ' : number.format(percent) + '%'}</strong>
                      {day && <div className="muted" style={{fontSize:12}}>{day}</div>}
                      {mismatch && <div style={{color:'#92400e',fontSize:12}}>Ca ghi {Number(r.otLevel)}%, cần đối chiếu</div>}
                    </td>
                    <td className="tbl-num mono" style={{ fontWeight: 600, color: r.counted ? 'var(--green)' : undefined }}>{r.counted ? number.format(r.congCa) : '—'}</td>
                    <td>{r.counted ? <Badge kind="green" dot>Đã chấm</Badge> : <Badge kind="gray">{{working:'Đang làm',missing:'Thiếu giờ ra'}[r.attendanceStatus] || 'Chưa chấm'}</Badge>}</td>
                  </tr>
                );})}
              </tbody>
            </table>
          </div>
          <Pager {...pg} unit="ca" />
          {rows.length === 0 && <EmptyState>Không có ca đã duyệt trong thời gian đã chọn.</EmptyState>}
        </>
      )}
    </div>
  );
}
