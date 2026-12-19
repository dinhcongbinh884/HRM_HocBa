/* Bảng công giảng viên — Tổng hợp tháng (Giáo vụ) — giao diện chuẩn Stitch
   (b_ng_c_ng_gi_ng_vi_n_gi_o_v_h_c_b_hrm/code.html) */
import { useState, useMemo } from 'react';
import Icon from '../../components/Icon';
import { uiAlert, uiConfirm } from '../../utils/dialog';
import Pager, { usePaged } from '../../components/Pager';

const DEMO_TEACHERS = [
  { id: 't1', name: 'Nguyễn Thị Thu Hà', code: 'GV-012', type: 'Giảng viên Full-time', levels: 'HSK 3–4, HSK 5', hsk02: 4, hsk34: 18, hsk5: 8, hours: 45.0, cmsStatus: 'matched', cmsLabel: 'Khớp CMS (30/30)' },
  { id: 't2', name: 'Trần Minh Khang', code: 'GV-024', type: 'Giảng viên Full-time', levels: 'HSK 0–2, Giao tiếp', hsk02: 16, hsk34: 4, hsk5: 6, hours: 39.0, cmsStatus: 'mismatch', cmsLabel: 'Lệch 1 buổi CMS' },
  { id: 't3', name: 'Lê Phương Thảo', code: 'GV-031', type: 'Thỉnh giảng Cấp cao', levels: 'HSK 5', hsk02: 0, hsk34: 6, hsk5: 14, hours: 30.0, cmsStatus: 'matched', cmsLabel: 'Khớp CMS (20/20)' },
  { id: 't4', name: 'Phạm Gia Bảo', code: 'GV-045', type: 'Giảng viên Giao tiếp', levels: 'Giao tiếp, HSK 0–2', hsk02: 8, hsk34: 0, hsk5: 12, hours: 30.0, cmsStatus: 'missing', cmsLabel: 'Thiếu 1 buổi dạy bù' },
  { id: 't5', name: 'Đỗ Ngọc Lan', code: 'GV-052', type: 'Thỉnh giảng', levels: 'HSK 0–2, HSK 3–4', hsk02: 12, hsk34: 10, hsk5: 0, hours: 33.0, cmsStatus: 'matched', cmsLabel: 'Khớp CMS (22/22)' },
];

export default function GiaoVuTeacherBoard({ workMonth }) {
  const [rows, setRows] = useState(DEMO_TEACHERS);
  const [q, setQ] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [cmsFilter, setCmsFilter] = useState('all');
  const [lastSync, setLastSync] = useState('18/12/2026 09:00');
  const [handedOff, setHandedOff] = useState(false);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (kw && !`${r.name} ${r.code} ${r.levels}`.toLowerCase().includes(kw)) return false;
      if (levelFilter !== 'all' && !r.levels.includes(levelFilter)) return false;
      if (cmsFilter !== 'all' && r.cmsStatus !== cmsFilter) return false;
      return true;
    });
  }, [rows, q, levelFilter, cmsFilter]);
  const pg = usePaged(filtered, JSON.stringify([q, levelFilter, cmsFilter]));

  const stats = useMemo(() => {
    const totalGv = rows.length;
    const fullTime = rows.filter((r) => r.type.includes('Full-time')).length;
    const sessions = rows.reduce((s, r) => s + r.hsk02 + r.hsk34 + r.hsk5, 0);
    const hours = rows.reduce((s, r) => s + r.hours, 0);
    const mismatchCount = rows.filter((r) => r.cmsStatus !== 'matched').length;
    const matchPct = totalGv ? (((totalGv - mismatchCount) / totalGv) * 100).toFixed(1) : '100.0';
    return { totalGv, fullTime, partTime: totalGv - fullTime, sessions, hours: hours.toFixed(1), mismatchCount, matchPct };
  }, [rows]);

  const syncCms = () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    setLastSync(`${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`);
    uiAlert('Đã đồng bộ dữ liệu điểm danh giảng dạy mới nhất từ CMS.');
  };

  const handleHandoff = async () => {
    if (stats.mismatchCount > 0) {
      const ok = await uiConfirm(`Còn ${stats.mismatchCount} giảng viên có buổi lệch CMS. Bạn vẫn muốn bàn giao công khối Giảng viên cho HCNS?`);
      if (!ok) return;
    }
    setHandedOff(true);
    uiAlert('Đã bàn giao bảng công khối Giảng viên sang HCNS/TPNS.');
  };

  const resolveMismatch = (r) => {
    const total = r.hsk02 + r.hsk34 + r.hsk5;
    setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, cmsStatus: 'matched', cmsLabel: `Khớp CMS (${total}/${total})` } : x)));
    uiAlert(`Đã đối soát & xác nhận khớp dữ liệu CMS cho giảng viên ${r.name}.`);
  };

  const mLabel = workMonth ? workMonth.split('-').reverse().join('/') : '12/2026';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Action Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" className="st-btn" onClick={syncCms}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
            <path d="M16 16h5v5" />
          </svg>
          <span>Đồng bộ điểm danh CMS</span>
        </button>
        <button type="button" className="st-btn st-btn-primary" disabled={handedOff} onClick={handleHandoff}>
          <Icon name="checkCircle" size={15} />
          <span>{handedOff ? 'Đã bàn giao cho HCNS' : 'Bàn giao công cho HCNS'}</span>
        </button>
      </div>

      {/* 4 Pastel KPI Cards */}
      <section className="st-kpi-grid">
        <div className="st-kpi primary">
          <span className="st-kpi-label">Tổng giảng viên T{mLabel.split('/')[0]}</span>
          <span className="st-kpi-val">{stats.totalGv} GV</span>
          <span className="st-kpi-sub">{stats.fullTime} Full-time • {stats.partTime} Thỉnh giảng</span>
        </div>
        <div className="st-kpi success">
          <span className="st-kpi-label">Tổng buổi / giờ dạy</span>
          <span className="st-kpi-val">{stats.sessions} buổi</span>
          <span className="st-kpi-sub">{stats.hours} giờ đứng lớp chuẩn</span>
        </div>
        <div className="st-kpi warning">
          <span className="st-kpi-label">Đối chiếu dữ liệu CMS</span>
          <span className="st-kpi-val">{stats.matchPct}%</span>
          <span className="st-kpi-sub">{stats.mismatchCount > 0 ? `${stats.mismatchCount} giảng viên có buổi lệch CMS` : 'Khớp 100% dữ liệu CMS'}</span>
        </div>
        <div className="st-kpi accent">
          <span className="st-kpi-label">Trạng thái bàn giao HCNS</span>
          <span className="st-kpi-val" style={{ fontSize: 20 }}>{handedOff ? 'Đã bàn giao' : 'Đang rà soát'}</span>
          <span className="st-kpi-sub">Kỳ công {mLabel}</span>
        </div>
      </section>

      {/* Filter Bar + Table */}
      <section className="st-card">
        <div className="st-card-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên hoặc mã giảng viên..."
              style={{ height: 36, minWidth: 230, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }} />
            <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} aria-label="Lọc cấp độ lớp"
              style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
              <option value="all">Tất cả cấp độ lớp</option>
              <option value="HSK 0–2">HSK 0–2</option>
              <option value="HSK 3–4">HSK 3–4</option>
              <option value="HSK 5">HSK 5</option>
              <option value="Giao tiếp">Giao tiếp</option>
            </select>
            <select value={cmsFilter} onChange={(e) => setCmsFilter(e.target.value)} aria-label="Lọc đối chiếu CMS"
              style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
              <option value="all">Tất cả đối chiếu CMS</option>
              <option value="matched">Khớp CMS</option>
              <option value="mismatch">Lệch buổi CMS</option>
              <option value="missing">Thiếu buổi dạy bù</option>
            </select>
          </div>
          <span style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>Cập nhật CMS lần cuối: {lastSync}</span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Giảng viên</th>
                <th>Cấp độ phụ trách</th>
                <th>HSK 0–2</th>
                <th>HSK 3–4</th>
                <th>HSK 5 / GT</th>
                <th>Tổng giờ dạy</th>
                <th>Đối chiếu CMS</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((r) => {
                const isOk = r.cmsStatus === 'matched';
                const badgeCls = isOk ? 'success' : r.cmsStatus === 'mismatch' ? 'warning' : 'error';
                return (
                  <tr key={r.id}>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--st-ink)' }}>{r.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>{r.code} • {r.type}</div>
                    </td>
                    <td style={{ fontSize: 13 }}>{r.levels}</td>
                    <td className="st-mono">{r.hsk02} buổi</td>
                    <td className="st-mono">{r.hsk34} buổi</td>
                    <td className="st-mono">{r.hsk5} buổi</td>
                    <td className="st-mono" style={{ fontWeight: 700 }}>{r.hours.toFixed(1)}h</td>
                    <td><span className={`st-badge ${badgeCls}`}>{r.cmsLabel}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      {isOk ? (
                        <button type="button" className="st-btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => uiAlert(`Dữ liệu CMS của ${r.name} đã khớp 100%.`)}>
                          Đối chiếu CMS
                        </button>
                      ) : (
                        <button type="button" className="st-btn st-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => resolveMismatch(r)}>
                          Kiểm tra lệch
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="giáo viên" />
      </section>
    </div>
  );
}
