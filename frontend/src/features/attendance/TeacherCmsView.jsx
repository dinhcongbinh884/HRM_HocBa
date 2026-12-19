/* Công giảng dạy đồng bộ CMS (Giảng viên) — KHÔNG có camera / check-in trên HRM.
   Giảng viên xem lịch dạy, trạng thái điểm danh đồng bộ từ CMS và gửi giải trình lên Giáo vụ nếu lệch. */
import { useState, useMemo } from 'react';
import { uiAlert } from '../../utils/dialog';
import Pager, { usePaged } from '../../components/Pager';

const DEMO_MY_CLASSES = [
  { id: 'tc1', date: '18/12/2026', time: '08:30–10:00', className: 'HSK3-K42 (Phòng 204)', level: 'HSK 3–4', lesson: 'Buổi 14/24', hours: 1.5, rate: 1.15, cmsStatus: 'attended', cmsLabel: 'Đã đồng bộ CMS (08:27)' },
  { id: 'tc2', date: '18/12/2026', time: '18:30–20:00', className: 'HSK5-K12 (Zoom 01)', level: 'HSK 5', lesson: 'Buổi 18/24', hours: 1.5, rate: 1.3, cmsStatus: 'upcoming', cmsLabel: 'Chưa tới giờ dạy' },
  { id: 'tc3', date: '17/12/2026', time: '14:00–15:30', className: 'HSK3-K42 (Phòng 204)', level: 'HSK 3–4', lesson: 'Buổi 13/24', hours: 1.5, rate: 1.15, cmsStatus: 'attended', cmsLabel: 'Đã đồng bộ CMS (13:55)' },
  { id: 'tc4', date: '16/12/2026', time: '19:00–20:30', className: 'GT-Tối09 (Phòng 301)', level: 'Giao tiếp', lesson: 'Buổi 09/20', hours: 1.5, rate: 1.0, cmsStatus: 'missing', cmsLabel: 'Thiếu điểm danh CMS' },
  { id: 'tc5', date: '15/12/2026', time: '08:30–10:00', className: 'HSK3-K42 (Phòng 204)', level: 'HSK 3–4', lesson: 'Buổi 12/24', hours: 1.5, rate: 1.15, cmsStatus: 'attended', cmsLabel: 'Đã đồng bộ CMS (08:25)' },
];

export default function TeacherCmsView({ me, onGoRequests }) {
  const [filter, setFilter] = useState('all');
  const [lastSync, setLastSync] = useState('18/12/2026 09:00');

  const filtered = useMemo(() => {
    if (filter === 'all') return DEMO_MY_CLASSES;
    return DEMO_MY_CLASSES.filter((c) => c.cmsStatus === filter);
  }, [filter]);
  const pg = usePaged(filtered, filter);

  const stats = useMemo(() => {
    const attended = DEMO_MY_CLASSES.filter((c) => c.cmsStatus === 'attended');
    const missing = DEMO_MY_CLASSES.filter((c) => c.cmsStatus === 'missing').length;
    const totalHours = attended.reduce((s, c) => s + c.hours, 0);
    const converted = attended.reduce((s, c) => s + c.hours * c.rate, 0);
    return { total: DEMO_MY_CLASSES.length, attended: attended.length, missing, totalHours: totalHours.toFixed(1), converted: converted.toFixed(2) };
  }, []);

  const syncNow = () => {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    setLastSync(`${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`);
    uiAlert('Đã cập nhật dữ liệu điểm danh giảng dạy mới nhất từ CMS.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* CMS Sync Notice Banner */}
      <div className="st-banner">
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--st-ink)' }}>Dữ liệu công giảng dạy đồng bộ tự động từ CMS</div>
          <div style={{ fontSize: 13, color: 'var(--st-ink-sub)', marginTop: 2 }}>
            Giảng viên không cần chấm công khuôn mặt trên HRM. Mọi buổi dạy được kéo từ CMS — nếu phát hiện thiếu/lệch buổi, hãy gửi giải trình cho Giáo vụ.
          </div>
        </div>
        <button type="button" className="st-btn st-btn-primary" onClick={syncNow}>
          Cập nhật từ CMS
        </button>
      </div>

      {/* 4 Pastel KPI Cards */}
      <section className="st-kpi-grid">
        <div className="st-kpi primary">
          <span className="st-kpi-label">Buổi dạy đã đồng bộ T12</span>
          <span className="st-kpi-val">{stats.attended} buổi</span>
          <span className="st-kpi-sub">Tổng {stats.totalHours} giờ đứng lớp</span>
        </div>
        <div className="st-kpi success">
          <span className="st-kpi-label">Giờ công quy đổi</span>
          <span className="st-kpi-val">{stats.converted}h</span>
          <span className="st-kpi-sub">Theo hệ số cấp độ lớp</span>
        </div>
        <div className="st-kpi accent">
          <span className="st-kpi-label">Thiếu điểm danh CMS</span>
          <span className="st-kpi-val">{stats.missing} buổi</span>
          <span className="st-kpi-sub">Cần gửi giải trình Giáo vụ</span>
        </div>
        <div className="st-kpi warning">
          <span className="st-kpi-label">Lần đồng bộ gần nhất</span>
          <span className="st-kpi-val" style={{ fontSize: 18 }}>{lastSync.split(' ')[1]}</span>
          <span className="st-kpi-sub">{lastSync.split(' ')[0]}</span>
        </div>
      </section>

      {/* Teaching Sessions Table */}
      <section className="st-card">
        <div className="st-card-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[['all', 'Tất cả buổi dạy'], ['attended', 'Đã đồng bộ CMS'], ['missing', 'Thiếu điểm danh']].map(([k, lbl]) => (
              <button key={k} type="button" onClick={() => setFilter(k)}
                className={'st-subnav-btn' + (filter === k ? ' active' : '')}
                style={{ padding: '6px 12px', border: '1px solid var(--st-border)' }}>
                {lbl}
              </button>
            ))}
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>Giảng viên: <b>{me?.name || 'Giảng viên'}</b></span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Ngày &amp; Khung giờ</th>
                <th>Lớp học / Buổi</th>
                <th>Cấp độ</th>
                <th>Giờ / Hệ số</th>
                <th>Trạng thái CMS</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((c) => {
                const isMiss = c.cmsStatus === 'missing';
                const bCls = c.cmsStatus === 'attended' ? 'success' : isMiss ? 'error' : 'neutral';
                return (
                  <tr key={c.id} style={{ background: isMiss ? 'rgba(255,218,214,0.14)' : undefined }}>
                    <td className="st-mono" style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{c.date} • {c.time}</td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--st-ink)' }}>{c.className}</div>
                      <div style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>{c.lesson}</div>
                    </td>
                    <td><span className="st-badge neutral">{c.level}</span></td>
                    <td className="st-mono">{c.hours}h × {c.rate}x</td>
                    <td><span className={`st-badge ${bCls}`}>{c.cmsLabel}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      {isMiss ? (
                        <button type="button" className="st-btn st-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => onGoRequests && onGoRequests()}>
                          Gửi giải trình
                        </button>
                      ) : (
                        <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>Hợp lệ</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="buổi dạy" />
      </section>
    </div>
  );
}
