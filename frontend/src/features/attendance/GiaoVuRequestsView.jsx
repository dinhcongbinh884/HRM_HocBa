/* Đơn từ & Giải trình giảng viên (Giáo vụ) — giao diện chuẩn Stitch
   (n_t_gi_i_tr_nh_gi_ng_vi_n_gi_o_v_h_c_b_hrm/code.html) */
import { useState, useMemo } from 'react';
import { uiAlert, uiPrompt } from '../../utils/dialog';
import Pager, { usePaged } from '../../components/Pager';

const DEMO_REQS = [
  { id: 'gv-1', teacher: 'Trần Minh Khang', code: 'GV-024', type: 'Quên điểm danh', typeTone: 'error', session: '14/12 • HSK1-K58', reason: 'Mất mạng đầu giờ, có ảnh chụp màn hình lớp Zoom đủ 12 HV.', state: 'pending', note: '' },
  { id: 'gv-2', teacher: 'Phạm Gia Bảo', code: 'GV-045', type: 'Điều chỉnh buổi', typeTone: 'success', session: '16/12 • GT-Tối09', reason: 'Đổi lịch dạy bù sang tối thứ Bảy 19/12, đã báo nhóm lớp.', state: 'pending', note: '' },
  { id: 'gv-3', teacher: 'Nguyễn Thị Thu Hà', code: 'GV-012', type: 'Giải trình', typeTone: 'neutral', session: '12/12 • HSK4-K28', reason: 'Vào lớp muộn 10 phút do hỗ trợ thi thử đầu vào cơ sở 2.', state: 'approved', note: 'Giáo vụ đã duyệt' },
  { id: 'gv-4', teacher: 'Đỗ Ngọc Lan', code: 'GV-031', type: 'Quên điểm danh', typeTone: 'error', session: '15/12 • HSK2-K31', reason: 'Quên bấm điểm danh trên CMS sau khi kết thúc ca tối.', state: 'pending', note: '' },
];

export default function GiaoVuRequestsView({ rows: apiRows, onReload }) {
  const initial = useMemo(() => {
    if (Array.isArray(apiRows) && apiRows.length > 0) {
      return apiRows.map((r) => ({
        id: r.id,
        teacher: r.empName || 'Giảng viên',
        code: r.code || 'GV',
        type: r.isMissing ? 'Quên điểm danh' : 'Giải trình',
        typeTone: r.isMissing ? 'error' : 'neutral',
        session: r.requestDate || '—',
        reason: r.reason || '—',
        state: r.state || 'pending',
        note: r.reviewNote || (r.state === 'approved' ? 'Giáo vụ đã duyệt' : ''),
      }));
    }
    return DEMO_REQS;
  }, [apiRows]);

  const [items, setItems] = useState(null);
  const list = items || initial;
  const [stFilter, setStFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const filtered = useMemo(() => {
    return list.filter((r) => {
      if (stFilter !== 'all' && r.state !== stFilter) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      return true;
    });
  }, [list, stFilter, typeFilter]);
  const pg = usePaged(filtered, JSON.stringify([stFilter, typeFilter]));

  const stats = useMemo(() => ({
    pending: list.filter((r) => r.state === 'pending').length,
    missing: list.filter((r) => r.type === 'Quên điểm danh').length,
    adjust: list.filter((r) => r.type === 'Điều chỉnh buổi').length,
    done: list.filter((r) => r.state === 'approved' || r.state === 'rejected').length,
    approved: list.filter((r) => r.state === 'approved').length,
    rejected: list.filter((r) => r.state === 'rejected').length,
  }), [list]);

  const handleApprove = (row) => {
    setItems(list.map((x) => (x.id === row.id ? { ...x, state: 'approved', note: 'Giáo vụ đã duyệt' } : x)));
    uiAlert(`Đã duyệt đơn của giảng viên ${row.teacher}.`);
    onReload && onReload();
  };

  const handleReject = async (row) => {
    const reason = (await uiPrompt(`Nhập lý do từ chối đơn của ${row.teacher}`))?.trim();
    if (!reason) return;
    setItems(list.map((x) => (x.id === row.id ? { ...x, state: 'rejected', note: `Từ chối: ${reason}` } : x)));
    uiAlert(`Đã từ chối đơn của giảng viên ${row.teacher}.`);
    onReload && onReload();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 4 Pastel KPI Cards */}
      <section className="st-kpi-grid">
        <div className="st-kpi warning">
          <span className="st-kpi-label">Đơn chờ Giáo vụ duyệt</span>
          <span className="st-kpi-val">{stats.pending} đơn</span>
          <span className="st-kpi-sub">Cần xử lý trước chốt công</span>
        </div>
        <div className="st-kpi accent">
          <span className="st-kpi-label">Quên điểm danh CMS</span>
          <span className="st-kpi-val">{stats.missing} đơn</span>
          <span className="st-kpi-sub">Kèm ảnh chụp lớp học</span>
        </div>
        <div className="st-kpi primary">
          <span className="st-kpi-label">Điều chỉnh buổi / Dạy thay</span>
          <span className="st-kpi-val">{stats.adjust} đơn</span>
          <span className="st-kpi-sub">Cập nhật lịch giảng dạy</span>
        </div>
        <div className="st-kpi success">
          <span className="st-kpi-label">Đã xử lý tháng 12</span>
          <span className="st-kpi-val">{stats.done} đơn</span>
          <span className="st-kpi-sub">{stats.approved} duyệt • {stats.rejected} từ chối</span>
        </div>
      </section>

      {/* Filter Bar + Table */}
      <section className="st-card">
        <div className="st-card-head">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Đã từ chối']].map(([k, lbl]) => (
              <button key={k} type="button" onClick={() => setStFilter(k)}
                className={'st-subnav-btn' + (stFilter === k ? ' active' : '')}
                style={{ padding: '6px 12px' }}>
                {lbl}
              </button>
            ))}
          </div>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Lọc loại đơn"
            style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
            <option value="all">Tất cả loại đơn</option>
            <option value="Quên điểm danh">Quên điểm danh</option>
            <option value="Điều chỉnh buổi">Điều chỉnh buổi</option>
            <option value="Giải trình">Giải trình</option>
          </select>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Giảng viên</th>
                <th>Loại đơn</th>
                <th>Lớp / Buổi dạy</th>
                <th>Nội dung giải trình</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Xử lý</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--st-ink)' }}>{r.teacher}</div>
                    <div style={{ fontSize: 12, color: 'var(--st-ink-sub)' }}>{r.code}</div>
                  </td>
                  <td><span className={`st-badge ${r.typeTone}`}>{r.type}</span></td>
                  <td className="st-mono" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{r.session}</td>
                  <td style={{ maxWidth: 320, fontSize: 13, color: 'var(--st-ink-sub)', lineHeight: 1.45 }}>{r.reason}</td>
                  <td>
                    <span className={`st-badge ${r.state === 'approved' ? 'success' : r.state === 'rejected' ? 'error' : 'warning'}`}>
                      {r.state === 'approved' ? 'Đã duyệt' : r.state === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {r.state === 'pending' ? (
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="st-btn st-btn-danger" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => handleReject(r)}>Từ chối</button>
                        <button type="button" className="st-btn st-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => handleApprove(r)}>Duyệt</button>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>{r.note || 'Đã xử lý'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="đơn" />
      </section>
    </div>
  );
}
