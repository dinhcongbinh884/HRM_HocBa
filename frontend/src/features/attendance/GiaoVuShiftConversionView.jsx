/* Lịch ca & Công quy đổi (Giảng viên / Trợ giảng) — giao diện chuẩn Stitch
   (l_ch_ca_c_ng_quy_i_gi_o_v_h_c_b_hrm/code.html) */
import { useState, useMemo } from 'react';
import Icon from '../../components/Icon';
import { uiAlert, uiConfirm } from '../../utils/dialog';
import Pager, { usePaged } from '../../components/Pager';

const DEMO_CONVERSIONS = [
  { id: 'c1', name: 'Lê Phương Thảo', role: 'Giảng viên', shift: 'Ôn thi HSK 5 cấp tốc (15/12)', hours: 2.0, rate: 1.3, state: 'pending' },
  { id: 'c2', name: 'Ngô Bảo Ngọc', role: 'Trợ giảng (TA)', shift: 'Trợ giảng HSK 3-K42 (17/12)', hours: 1.5, rate: 0.75, state: 'pending' },
  { id: 'c3', name: 'Phạm Gia Bảo', role: 'Giảng viên', shift: 'Kèm 1-1 Giao tiếp doanh nghiệp', hours: 3.0, rate: 1.0, state: 'checked' },
  { id: 'c4', name: 'Nguyễn Thị Thu Hà', role: 'Giảng viên', shift: 'Phụ đạo HSK 3-K42 (14/12)', hours: 2.0, rate: 1.15, state: 'checked' },
];

export default function GiaoVuShiftConversionView() {
  const [rows, setRows] = useState(DEMO_CONVERSIONS);
  const [roleFilter, setRoleFilter] = useState('all');
  const [handedOff, setHandedOff] = useState(false);

  const filtered = useMemo(() => {
    if (roleFilter === 'all') return rows;
    return rows.filter((r) => r.role === roleFilter);
  }, [rows, roleFilter]);
  const pg = usePaged(filtered, roleFilter);

  const stats = useMemo(() => {
    const totalConverted = rows.reduce((s, r) => s + r.hours * r.rate, 0);
    const gvCount = rows.filter((r) => r.role === 'Giảng viên').length;
    const taCount = rows.filter((r) => r.role === 'Trợ giảng (TA)').length;
    const checked = rows.filter((r) => r.state === 'checked').length;
    const pending = rows.length - checked;
    const pct = rows.length ? Math.round((checked / rows.length) * 100) : 100;
    return { totalConverted: totalConverted.toFixed(2), gvCount, taCount, pending, pct };
  }, [rows]);

  const confirmRow = (id) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, state: 'checked' } : r)));
  };

  const handleHandoff = async () => {
    if (stats.pending > 0) {
      const ok = await uiConfirm(`Vẫn còn ${stats.pending} ca chưa xác nhận kiểm tra. Bạn vẫn muốn bàn giao công giảng dạy cho HCNS/TPNS?`);
      if (!ok) return;
    }
    setHandedOff(true);
    uiAlert('Đã bàn giao bảng công quy đổi khối Giảng viên & Trợ giảng sang HCNS/TPNS để khóa công tháng.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* 4 Pastel KPI Cards */}
      <section className="st-kpi-grid">
        <div className="st-kpi primary">
          <span className="st-kpi-label">Tổng giờ quy đổi T12</span>
          <span className="st-kpi-val">{stats.totalConverted}h</span>
          <span className="st-kpi-sub">Gồm chính khóa + bổ sung</span>
        </div>
        <div className="st-kpi warning">
          <span className="st-kpi-label">Buổi dạy bổ sung / Kèm</span>
          <span className="st-kpi-val">{stats.gvCount} buổi</span>
          <span className="st-kpi-sub">Giảng viên đứng lớp</span>
        </div>
        <div className="st-kpi success">
          <span className="st-kpi-label">Ca Trợ giảng (TA)</span>
          <span className="st-kpi-val">{stats.taCount} ca</span>
          <span className="st-kpi-sub">Hệ số quy đổi 0,75x / ca</span>
        </div>
        <div className="st-kpi accent">
          <span className="st-kpi-label">Kiểm tra trước bàn giao</span>
          <span className="st-kpi-val">{stats.pct}%</span>
          <span className="st-kpi-sub">{stats.pending > 0 ? `Còn ${stats.pending} ca chờ xác nhận` : 'Sẵn sàng bàn giao'}</span>
        </div>
      </section>

      {/* Conversion Rules Strip */}
      <div style={{ padding: '10px 16px', borderRadius: 10, background: 'var(--st-surface-low)', border: '1px solid var(--st-border)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, fontSize: 12.5, color: 'var(--st-ink-sub)' }}>
        <span><b>Quy tắc quy đổi công giảng dạy:</b> HSK 0–2 (1,0x) • HSK 3–4 (1,15x) • HSK 5 (1,3x) • Kèm 1-1 / Bổ sung (1,0x) • Trợ giảng TA (0,75x)</span>
        <span>Áp dụng kỳ 12/2026</span>
      </div>

      {/* Table Card */}
      <section className="st-card">
        <div className="st-card-head">
          <h2 style={{ fontSize: 15.5, fontWeight: 600 }}>Danh sách ca bổ sung &amp; trợ giảng cần kiểm tra quy đổi</h2>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Lọc vai trò"
            style={{ height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--st-border)', background: '#FFFFFF', fontSize: 13 }}>
            <option value="all">Tất cả (Giảng viên &amp; Trợ giảng)</option>
            <option value="Giảng viên">Giảng viên</option>
            <option value="Trợ giảng (TA)">Trợ giảng (TA)</option>
          </select>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Nhân sự</th>
                <th>Vai trò</th>
                <th>Ca / Lớp bổ sung</th>
                <th>Giờ thực tế</th>
                <th>Hệ số</th>
                <th>Công quy đổi</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Kiểm tra</th>
              </tr>
            </thead>
            <tbody>
              {pg.pageItems.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.name}</td>
                  <td><span className={`st-badge ${r.role === 'Giảng viên' ? 'success' : 'neutral'}`}>{r.role}</span></td>
                  <td>{r.shift}</td>
                  <td className="st-mono">{r.hours.toFixed(1)}h</td>
                  <td className="st-mono">{r.rate.toFixed(2)}x</td>
                  <td className="st-mono" style={{ fontWeight: 700, color: 'var(--st-primary)' }}>{(r.hours * r.rate).toFixed(2)}h</td>
                  <td>
                    <span className={`st-badge ${r.state === 'checked' ? 'success' : 'warning'}`}>
                      {r.state === 'checked' ? 'Đã kiểm tra' : 'Chờ kiểm tra'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {r.state === 'pending' ? (
                      <button type="button" className="st-btn st-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => confirmRow(r.id)}>
                        Xác nhận
                      </button>
                    ) : (
                      <span style={{ fontSize: 12.5, color: 'var(--st-ink-sub)' }}>Sẵn sàng</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager {...pg} unit="ca" />
      </section>

      {/* Bottom Handoff Banner */}
      <section className="st-banner">
        <div>
          <h3 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--st-ink)' }}>Bàn giao công giảng dạy cho HCNS / TPNS</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--st-ink-sub)' }}>
            Sau khi kiểm tra đủ giờ quy đổi giảng viên và trợ giảng, bàn giao dữ liệu để HCNS khóa bảng công cuối tháng.
          </p>
        </div>
        <button type="button" className="st-btn st-btn-primary" disabled={handedOff} onClick={handleHandoff}>
          <Icon name="checkCircle" size={16} />
          <span>{handedOff ? 'Đã bàn giao cho HCNS/TPNS' : 'Bàn giao cho HCNS/TPNS'}</span>
        </button>
      </section>
    </div>
  );
}
