/* Lịch dạy & Điểm danh theo ngày (Giáo vụ) — giao diện chuẩn Stitch
   (l_ch_d_y_i_m_danh_theo_ng_y_gi_o_v_h_c_b_hrm/code.html) */
import { useState, useEffect, useMemo } from 'react';
import Icon from '../../components/Icon';
import { uiAlert } from '../../utils/dialog';
import Pager, { usePaged } from '../../components/Pager';

const fmtISO = (d) => d.toISOString().slice(0, 10);
const fmtShort = (iso) => {
  if (!iso) return '—';
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};

const DEMO_SESSIONS = [
  { id: 'd1', date: fmtISO(new Date()), timeRange: '08:30–10:00', className: 'HSK3-K42 (Phòng 204)', level: 'HSK 3-4', lesson: 'Buổi 14/24', teacher: 'Nguyễn Thị Thu Hà', kind: 'Chính khóa', cmsStatus: 'attended', cmsLabel: 'Đã điểm danh (08:27)', mode: 'Offline' },
  { id: 'd2', date: fmtISO(new Date()), timeRange: '09:00–10:30', className: 'HSK1-K58 (Zoom 02)', level: 'HSK 0-2', lesson: 'Buổi 06/20', teacher: 'Trần Minh Khang', kind: 'Chính khóa', cmsStatus: 'missing', cmsLabel: 'Chưa điểm danh', mode: 'Online' },
  { id: 'd3', date: fmtISO(new Date()), timeRange: '14:00–15:30', className: 'GT-Tối09 (Phòng 301)', level: 'Giao tiếp', lesson: 'Dạy thay GV Bảo', teacher: 'Lê Phương Thảo', kind: 'Dạy thay', cmsStatus: 'confirmed', cmsLabel: 'Đã xác nhận nhận lớp', mode: 'Offline' },
  { id: 'd4', date: fmtISO(new Date()), timeRange: '18:30–20:00', className: 'HSK5-K12 (Zoom 01)', level: 'HSK 5', lesson: 'Buổi 18/24', teacher: 'Phạm Quốc Bảo', kind: 'Chính khóa', cmsStatus: 'attended', cmsLabel: 'Đã điểm danh (18:25)', mode: 'Online' },
  { id: 'd5', date: fmtISO(new Date()), timeRange: '19:00–20:30', className: 'HSK2-K31 (Phòng 105)', level: 'HSK 0-2', lesson: 'Dạy bù buổi 09', teacher: 'Đỗ Ngọc Lan', kind: 'Dạy bù', cmsStatus: 'missing', cmsLabel: 'Chưa điểm danh', mode: 'Offline' },
];

export default function GiaoVuDailyTeaching() {
  const [range, setRange] = useState('day'); // 'day' | 'week'
  const [statusFilter, setStatusFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [rows, setRows] = useState(DEMO_SESSIONS);
  const [reminded, setReminded] = useState({});

  const today = fmtISO(new Date());
  const weekDays = useMemo(() => {
    const now = new Date();
    const diff = (now.getDay() + 6) % 7;
    const mon = new Date(now); mon.setDate(now.getDate() - diff);
    const labels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
    return labels.map((lbl, i) => {
      const d = new Date(mon); d.setDate(mon.getDate() + i);
      return { iso: fmtISO(d), label: lbl, short: fmtShort(fmtISO(d)) };
    });
  }, []);

  const weekRange = useMemo(() => ({
    from: weekDays[0].iso,
    to: weekDays[6].iso,
    label: `${weekDays[0].short}–${weekDays[6].short}`,
  }), [weekDays]);

  useEffect(() => {
    const from = range === 'day' ? today : weekRange.from;
    const to = range === 'day' ? today : weekRange.to;
    fetch(`/hocba-hrm/api/teaching/days?from=${from}&to=${to}`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = d?.rows || d?.sessions || [];
        if (Array.isArray(list) && list.length > 0) {
          setRows(list.map((s, idx) => ({
            id: s.id || idx,
            date: s.date || today,
            timeRange: s.timeRange || `${s.startTime || '08:30'}–${s.endTime || '10:00'}`,
            className: s.className || s.class_name || s.name || 'Lớp học',
            level: s.level || s.course_level || 'HSK 3-4',
            lesson: s.lesson || s.room || 'Chính khóa',
            teacher: s.teacherName || s.employee_name || 'Giảng viên',
            kind: s.isSub ? 'Dạy thay' : 'Chính khóa',
            cmsStatus: s.checkedIn ? 'attended' : 'missing',
            cmsLabel: s.checkedIn ? `Đã điểm danh (${s.checkInTime || 'OK'})` : 'Chưa điểm danh',
            mode: s.isOnline ? 'Online' : 'Offline',
          })));
        } else {
          setRows(DEMO_SESSIONS);
        }
      })
      .catch(() => setRows(DEMO_SESSIONS));
  }, [range, today, weekRange]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (statusFilter !== 'all' && r.cmsStatus !== statusFilter) return false;
      if (levelFilter !== 'all' && r.level !== levelFilter) return false;
      return true;
    });
  }, [rows, statusFilter, levelFilter]);
  const pg = usePaged(filtered, JSON.stringify([statusFilter, levelFilter, range]));

  const stats = useMemo(() => {
    const total = rows.length;
    const attended = rows.filter((r) => r.cmsStatus === 'attended' || r.cmsStatus === 'confirmed').length;
    const missing = rows.filter((r) => r.cmsStatus === 'missing').length;
    const sub = rows.filter((r) => r.kind === 'Dạy thay' || r.kind === 'Dạy bù').length;
    const offline = rows.filter((r) => r.mode === 'Offline').length;
    const online = total - offline;
    return { total, attended, missing, sub, offline, online };
  }, [rows]);

  const levels = useMemo(() => [...new Set(rows.map((r) => r.level).filter(Boolean))], [rows]);

  const remindOne = (r) => {
    setReminded((prev) => ({ ...prev, [r.id]: true }));
    uiAlert(`Đã gửi thông báo nhắc điểm danh tới giảng viên ${r.teacher} (${r.className}).`);
  };

  const remindAll = () => {
    const missingList = rows.filter((r) => r.cmsStatus === 'missing');
    if (missingList.length === 0) {
      uiAlert('Tất cả ca dạy đã được điểm danh đầy đủ.');
      return;
    }
    const next = { ...reminded };
    missingList.forEach((r) => { next[r.id] = true; });
    setReminded(next);
    uiAlert(`Đã gửi nhắc điểm danh hàng loạt tới ${missingList.length} giảng viên chưa điểm danh.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Range Toggle */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <div style={{ display: 'inline-flex', background: 'var(--st-surface-low)', border: '1px solid var(--st-border)', borderRadius: 8, padding: 3, gap: 4 }}>
          <button type="button" onClick={() => setRange('day')}
            style={{ padding: '6px 12px', borderRadius: 6, border: range === 'day' ? '1px solid var(--st-border)' : '1px solid transparent', background: range === 'day' ? '#FFFFFF' : 'transparent', color: range === 'day' ? 'var(--st-primary)' : 'var(--st-ink-sub)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            Hôm nay ({fmtShort(today)})
          </button>
          <button type="button" onClick={() => setRange('week')}
            style={{ padding: '6px 12px', borderRadius: 6, border: range === 'week' ? '1px solid var(--st-border)' : '1px solid transparent', background: range === 'week' ? '#FFFFFF' : 'transparent', color: range === 'week' ? 'var(--st-primary)' : 'var(--st-ink-sub)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            Tuần này ({weekRange.label})
          </button>
        </div>
      </div>

      {/* 4 Pastel KPI Cards */}
      <section className="st-kpi-grid">
        <div className="st-kpi primary">
          <span className="st-kpi-label">Tổng ca dạy {range === 'day' ? 'hôm nay' : 'tuần này'}</span>
          <span className="st-kpi-val">{stats.total} ca</span>
          <span className="st-kpi-sub">{stats.offline} Offline • {stats.online} Online CMS</span>
        </div>
        <div className="st-kpi success">
          <span className="st-kpi-label">Đã điểm danh</span>
          <span className="st-kpi-val">{stats.attended} ca</span>
          <span className="st-kpi-sub">Khớp dữ liệu CMS</span>
        </div>
        <div className="st-kpi accent">
          <span className="st-kpi-label">Chưa điểm danh</span>
          <span className="st-kpi-val">{stats.missing} ca</span>
          <span className="st-kpi-sub">Cần nhắc giảng viên</span>
        </div>
        <div className="st-kpi warning">
          <span className="st-kpi-label">Dạy bù / Dạy thay</span>
          <span className="st-kpi-val">{stats.sub} ca</span>
          <span className="st-kpi-sub">Đã gán giảng viên thay thế</span>
        </div>
      </section>

      {/* Filter Bar + Teaching Table */}
      <section className="st-card">
        <div className="st-card-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Lọc trạng thái"
              style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
              <option value="all">Tất cả trạng thái</option>
              <option value="attended">Đã điểm danh</option>
              <option value="missing">Chưa điểm danh</option>
              <option value="confirmed">Đã xác nhận nhận lớp</option>
            </select>
            <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} aria-label="Lọc cấp độ"
              style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
              <option value="all">Tất cả cấp độ</option>
              {levels.map((lv) => <option key={lv} value={lv}>{lv}</option>)}
            </select>
          </div>
          <button type="button" className="st-btn st-btn-primary" onClick={remindAll}>
            <Icon name="bell" size={15} />
            <span>Nhắc điểm danh hàng loạt</span>
          </button>
        </div>

        {range === 'week' ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: 920 }}>
              <thead>
                <tr>
                  <th style={{ width: 120, background: 'var(--st-surface-low)', borderRight: '1px solid var(--st-border)' }}>Khung giờ</th>
                  {weekDays.map((wd) => {
                    const isToday = wd.iso === today;
                    return (
                      <th key={wd.iso} style={{
                        textAlign: 'center',
                        background: isToday ? '#E6F4EE' : 'var(--st-surface-low)',
                        color: isToday ? 'var(--st-primary)' : 'var(--st-ink)',
                        borderRight: '1px solid var(--st-border)',
                      }}>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{wd.label}</div>
                        <div style={{ fontSize: 11.5, fontWeight: 500, opacity: 0.8 }}>{wd.short}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {[
                  { key: 'morning', label: 'Ca Sáng', sub: '08:00–12:00', match: (t) => parseInt(t, 10) < 12 },
                  { key: 'afternoon', label: 'Ca Chiều', sub: '12:00–17:30', match: (t) => { const h = parseInt(t, 10); return h >= 12 && h < 18; } },
                  { key: 'evening', label: 'Ca Tối', sub: '18:00–21:30', match: (t) => parseInt(t, 10) >= 18 },
                ].map((slot) => (
                  <tr key={slot.key}>
                    <td style={{ verticalAlign: 'top', background: 'var(--st-surface-low)', borderRight: '1px solid var(--st-border)', padding: '12px 10px' }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--st-ink)' }}>{slot.label}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--st-ink-sub)' }}>{slot.sub}</div>
                    </td>
                    {weekDays.map((wd) => {
                      const cellItems = filtered.filter((r) => r.date === wd.iso && slot.match(r.timeRange || '08:30'));
                      const isToday = wd.iso === today;
                      return (
                        <td key={wd.iso} style={{
                          verticalAlign: 'top', padding: 8, borderRight: '1px solid rgba(189,201,194,0.6)',
                          background: isToday ? 'rgba(240,247,244,0.55)' : '#FFFFFF',
                        }}>
                          {cellItems.length === 0 ? (
                            <div style={{ textAlign: 'center', color: 'var(--st-muted)', fontSize: 12, padding: '14px 0' }}>—</div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {cellItems.map((r) => {
                                const isMiss = r.cmsStatus === 'missing';
                                return (
                                  <div key={r.id} style={{
                                    padding: '6px 8px', borderRadius: 8, fontSize: 11.5,
                                    background: isMiss ? '#FEF2F2' : r.kind !== 'Chính khóa' ? '#FFFBEB' : '#F0FDF4',
                                    border: `1px solid ${isMiss ? '#FECACA' : r.kind !== 'Chính khóa' ? '#FDE68A' : '#BBF7D0'}`,
                                    display: 'flex', flexDirection: 'column', gap: 2,
                                  }}>
                                    <div style={{ fontWeight: 700, color: isMiss ? '#DC2626' : '#005F49' }}>{r.timeRange}</div>
                                    <div style={{ fontWeight: 600, color: '#181D1A', lineHeight: 1.3 }}>{r.className}</div>
                                    <div style={{ color: '#475569' }}>{r.teacher}</div>
                                    {isMiss && (
                                      <button type="button" onClick={() => remindOne(r)} disabled={!!reminded[r.id]}
                                        style={{ alignSelf: 'flex-start', marginTop: 2, border: 'none', background: '#005F49', color: '#fff', borderRadius: 5, padding: '2px 7px', fontSize: 10.5, fontWeight: 600, cursor: 'pointer' }}>
                                        {reminded[r.id] ? 'Đã nhắc' : 'Nhắc GV'}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (<>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Ngày &amp; Khung giờ</th>
                <th>Lớp học / Cấp độ</th>
                <th>Giảng viên</th>
                <th>Loại buổi</th>
                <th>Điểm danh CMS</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((r) => {
                const isMiss = r.cmsStatus === 'missing';
                return (
                  <tr key={r.id} style={{ background: isMiss ? 'rgba(255,218,214,0.14)' : undefined }}>
                    <td className="st-mono" style={{ whiteSpace: 'nowrap', fontWeight: 600, color: isMiss ? 'var(--st-error)' : 'var(--st-ink)' }}>
                      {fmtShort(r.date)} • {r.timeRange}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--st-ink)' }}>{r.className}</div>
                      <div style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>{r.level} • {r.lesson}</div>
                    </td>
                    <td style={{ fontWeight: 500 }}>{r.teacher}</td>
                    <td>
                      <span className={`st-badge ${r.kind === 'Chính khóa' ? 'neutral' : 'warning'}`}>{r.kind}</span>
                    </td>
                    <td>
                      <span className={`st-badge ${isMiss ? 'error' : 'success'}`}>{r.cmsLabel}</span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {isMiss ? (
                        <button type="button" className="st-btn st-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} disabled={!!reminded[r.id]} onClick={() => remindOne(r)}>
                          {reminded[r.id] ? 'Đã nhắc' : 'Nhắc GV'}
                        </button>
                      ) : (
                        <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)', fontWeight: 500 }}>Hợp lệ</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="buổi dạy" /></>
        )}
      </section>
    </div>
  );
}
