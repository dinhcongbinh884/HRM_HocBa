/* Màn Cấu hình lương linh hoạt theo từng cá nhân & Khung đơn giá 9 khóa học Học Bá.
   Thiết kế đồng bộ phong cách Bảng chấm công tổng. */
import { useState, useEffect, useMemo } from 'react';
import { fetchEmployees } from '../../api/employees';
import { LoadingState } from '../../components/states';
import PaginationBar from '../../components/PaginationBar';

async function payApi(url, opts) {
  const res = await fetch(url, { credentials: 'same-origin', ...opts });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.message || json.error || `HTTP ${res.status}`);
  return json.data || json;
}

export default function FlexibleSalaryConfig() {
  const [sub, setSub] = useState('rates');
  const [rates, setRates] = useState(null);
  const [overrides, setOverrides] = useState(null);
  const [emps, setEmps] = useState([]);
  const [payModeFilter, setPayModeFilter] = useState('all');
  const [q, setQ] = useState('');
  const [ratePage, setRatePage] = useState(1);
  const [ovPage, setOvPage] = useState(1);
  const PAGE_SIZE = 12;
  const [editingRate, setEditingRate] = useState({});
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddRateModal, setShowAddRateModal] = useState(false);
  const [newRateForm, setNewRateForm] = useState({ courseLevel: 'hsk_0_2', teacherRole: 'main', payMode: 'class', rateAmount: 250000 });
  const [rateEdit, setRateEdit] = useState(null);
  const [detailOverride, setDetailOverride] = useState(null);
  const [form, setForm] = useState({
    employeeId: '', effectiveDate: new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}), structureMode: 'teacher_class',
    baseSalary: 0, payRatio: 100, enableInsurance: false, pitMode: 'flat_10', customAllowance: 0, note: '',
  });
  const [toast, setToast] = useState('');

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 3500); };

  const loadAll = () => {
    payApi('/hocba/payroll/api/teacher-rates').then((d) => setRates(d.rows || [])).catch(() => setRates([]));
    payApi('/hocba/payroll/api/employee-overrides').then((d) => setOverrides(d.rows || [])).catch(() => setOverrides([]));
    fetchEmployees().then((res) => {
      const list = Array.isArray(res) ? res : (res?.employees || res?.rows || []);
      setEmps(list);
    }).catch(() => {});
  };

  useEffect(loadAll, []);

  const saveRate = async (row) => {
    const val = editingRate[row.id] !== undefined ? Number(editingRate[row.id]) : row.rateAmount;
    try {
      await payApi('/hocba/payroll/api/teacher-rates/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, rateAmount: val }),
      });
      setEditingRate({}); setRateEdit(null);
      flash(`Đã lưu đơn giá ${row.courseLabel}: ${val.toLocaleString('vi-VN')}đ`);
      loadAll();
    } catch (e) {
      flash(e.message);
    }
  };

  const saveOverride = async (e) => {
    e.preventDefault();
    if (!form.employeeId) { flash('Vui lòng chọn nhân sự.'); return; }
    try {
      await payApi('/hocba/payroll/api/employee-overrides/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      flash('Đã lưu mức lương mới và ngày hiệu lực.');
      setForm({ ...form, employeeId: '', note: '' });
      setShowAddModal(false);
      loadAll();
    } catch (err) {
      flash(err.message);
    }
  };

  const stats = useMemo(() => {
    const list = rates || [];
    const courses = new Set(list.map((r) => r.courseLabel)).size;
    return {
      courses: courses || 9,
      classRates: list.filter((r) => r.payMode === 'class').length,
      hourRates: list.filter((r) => r.payMode === 'hour').length,
      overrides: (overrides || []).length,
    };
  }, [rates, overrides]);

  if (!rates || !overrides) return <LoadingState label="Đang tải cấu hình lương linh hoạt…" />;

  const kw = q.trim().toLowerCase();
  const visibleRates = rates.filter((r) => {
    if (payModeFilter !== 'all' && r.payMode !== payModeFilter) return false;
    if (kw && !(`${r.courseLabel} ${r.roleLabel}`.toLowerCase().includes(kw))) return false;
    return true;
  });
  const visibleOverrides = overrides.filter((o) => {
    if (kw && !(`${o.employeeName} ${o.department} ${o.structureLabel}`.toLowerCase().includes(kw))) return false;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 24 }}>
      {toast && <div className="hb-mini-toast">{toast}</div>}

      {/* 4 thẻ KPI pastel đồng bộ Bảng chấm công tổng */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
        <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setSub('rates')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Khóa học áp dụng</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#0F172A', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.courses}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>Hệ thống chương trình Học Bá</div>
        </div>

        <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => { setSub('rates'); setPayModeFilter('class'); }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#166534' }}>Đơn giá theo buổi</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#15803D', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.classRates}</div>
          <div style={{ fontSize: 12, color: '#15803D' }}>Định mức theo lớp / buổi dạy</div>
        </div>

        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => { setSub('rates'); setPayModeFilter('hour'); }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#1E40AF' }}>Đơn giá theo giờ</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#1D4ED8', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.hourRates}</div>
          <div style={{ fontSize: 12, color: '#1D4ED8' }}>Định mức tính theo giờ giảng</div>
        </div>

        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 16, padding: '16px 20px', cursor: 'pointer' }}
          onClick={() => setSub('overrides')}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#92400E' }}>Cấu hình lương riêng</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#D97706', margin: '6px 0 4px', lineHeight: 1.1 }}>{stats.overrides}</div>
          <div style={{ fontSize: 12, color: '#B45309' }}>Nhân sự áp dụng cơ cấu linh hoạt →</div>
        </div>
      </div>

      {/* Thanh điều khiển & lọc 1 hàng gọn gàng */}
      <div className="card" style={{ padding: '12px 18px', borderRadius: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 4, borderRadius: 12, gap: 4 }}>
          <button type="button" onClick={() => { setSub('rates'); setQ(''); }} style={{
            border: 'none', padding: '7px 14px', borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: 'pointer',
            background: sub === 'rates' ? '#FFFFFF' : 'transparent',
            color: sub === 'rates' ? '#4F46E5' : '#475569',
            boxShadow: sub === 'rates' ? '0 1px 3px rgba(15,23,42,.08)' : 'none',
          }}>Khung đơn giá 9 khóa học</button>
          <button type="button" onClick={() => { setSub('overrides'); setQ(''); }} style={{
            border: 'none', padding: '7px 14px', borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: 'pointer',
            background: sub === 'overrides' ? '#FFFFFF' : 'transparent',
            color: sub === 'overrides' ? '#4F46E5' : '#475569',
            boxShadow: sub === 'overrides' ? '0 1px 3px rgba(15,23,42,.08)' : 'none',
          }}>Lương linh hoạt cá nhân ({overrides.length})</button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={sub === 'rates' ? 'Tìm khóa học, vai trò...' : 'Tìm nhân sự, phòng ban...'}
            style={{ width: 220, padding: '7px 12px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13 }} />
          {sub === 'rates' ? (
            <select value={payModeFilter} onChange={(e) => setPayModeFilter(e.target.value)}
              style={{ width: 'auto', padding: '7px 14px', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 13, fontWeight: 600, background: '#FFFFFF' }}>
              <option value="all">Cơ cấu: Tất cả</option>
              <option value="class">Theo lớp / buổi dạy</option>
              <option value="hour">Theo giờ dạy</option>
            </select>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
              + Thêm cấu hình cá nhân
            </button>
          )}
        </div>
      </div>

      {sub === 'rates' && (
        <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
          <div className="card-head" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Bảng đơn giá chuẩn Giảng viên (9 khóa học Học Bá)</h3>
              <span className="sub">{visibleRates.length} định mức</span>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddRateModal(true)}>
              + Thêm đơn giá
            </button>
          </div>
          <div className="tbl-wrap">
            <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
              <thead>
                <tr>
                  <th style={{ minWidth: 240 }}>Khóa học / Cấp bậc</th>
                  <th style={{ minWidth: 150 }}>Vai trò</th>
                  <th style={{ minWidth: 150 }}>Cơ cấu tính</th>
                  <th style={{ minWidth: 200 }}>Đơn giá chuẩn (VNĐ)</th>
                  <th style={{ textAlign: 'right', minWidth: 90 }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visibleRates.slice((Math.min(ratePage, Math.max(1, Math.ceil(visibleRates.length / PAGE_SIZE))) - 1) * PAGE_SIZE, Math.min(ratePage, Math.max(1, Math.ceil(visibleRates.length / PAGE_SIZE))) * PAGE_SIZE).map((r) => {
                  const isDirty = editingRate[r.id] !== undefined && Number(editingRate[r.id]) !== Number(r.rateAmount);
                  return (
                    <tr key={r.id}>
                      <td style={{ fontWeight: 600, color: '#0F172A' }}>{r.courseLabel}</td>
                      <td>
                        <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: '#EEF2FF', color: '#4F46E5' }}>
                          {r.roleLabel}
                        </span>
                      </td>
                      <td className="muted" style={{ fontSize: 13 }}>{r.payModeLabel}</td>
                      <td>
                        <span style={{ fontWeight: 700, color: '#005F49' }}>{Number(r.rateAmount).toLocaleString('vi-VN')}đ</span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button type="button" className="btn btn-sm" onClick={() => { setRateEdit(r); setEditingRate({ [r.id]: r.rateAmount }); }}>✎ Sửa</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar page={ratePage} pageSize={PAGE_SIZE} total={visibleRates.length} onChange={setRatePage} unit="định mức" />
        </div>
      )}

      {sub === 'overrides' && (
        <div className="card" style={{ borderRadius: 16, overflow: 'hidden' }}>
          <div className="card-head" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h3 style={{ margin: 0 }}>Danh sách cấu hình lương riêng theo cá nhân</h3>
              <span className="sub">{visibleOverrides.length} bản ghi</span>
            </div>
          </div>
          <div className="tbl-wrap">
            <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
              <thead>
                <tr>
                  <th style={{ minWidth: 210 }}>Nhân sự</th>
                  <th style={{ minWidth: 120 }}>Ngày hiệu lực</th>
                  <th style={{ minWidth: 190 }}>Cơ cấu lương</th>
                  <th style={{ minWidth: 170 }}>Lương cơ bản / Tỷ lệ</th>
                  <th>BHXH &amp; Thuế TNCN</th>
                </tr>
              </thead>
              <tbody>
                {visibleOverrides.length === 0 ? (
                  <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 28 }}>Chưa có cấu hình ghi đè cá nhân nào. Bấm "+ Thêm cấu hình cá nhân" để thiết lập.</td></tr>
                ) : visibleOverrides.slice((Math.min(ovPage, Math.max(1, Math.ceil(visibleOverrides.length / PAGE_SIZE))) - 1) * PAGE_SIZE, Math.min(ovPage, Math.max(1, Math.ceil(visibleOverrides.length / PAGE_SIZE))) * PAGE_SIZE).map((o) => (
                  <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => setDetailOverride(o)}>
                    <td>
                      <div style={{ fontWeight: 600, color: '#0F172A' }}>{o.employeeName}</div>
                      <div className="muted" style={{ fontSize: 12 }}>{o.department}</div>
                    </td>
                    <td className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{o.effectiveDate}</td>
                    <td>
                      <span style={{ padding: '3px 9px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: '#EEF2FF', color: '#4F46E5', whiteSpace: 'nowrap' }}>
                        {o.structureLabel}
                      </span>
                    </td>
                    <td className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {Number(o.baseSalary).toLocaleString('vi-VN')}đ <span className="muted">({o.payRatio}%)</span>
                    </td>
                    <td style={{ fontSize: 12.5, whiteSpace: 'normal', minWidth: 230 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11.5, fontWeight: 600,
                          background: o.enableInsurance ? '#ECFDF5' : '#F1F5F9', color: o.enableInsurance ? '#059669' : '#64748B' }}>
                          {o.enableInsurance ? 'Có BHXH' : 'Không BHXH'}
                        </span>
                        <span style={{ color: '#475569' }}>{o.pitLabel}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={ovPage} pageSize={PAGE_SIZE} total={visibleOverrides.length} onChange={setOvPage} unit="nhân sự" />
        </div>
      )}

      {rateEdit && (
        <div className="overlay" onClick={() => setRateEdit(null)}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head" style={{ padding: '16px 20px', borderBottom: '1px solid #F1F5F9' }}>
              <h3 style={{ margin: 0 }}>Sửa đơn giá</h3>
            </div>
            <div className="modal-body" style={{ padding: 20, display: 'grid', gap: 10 }}>
              <div><b>{rateEdit.courseLabel}</b> · {rateEdit.roleLabel} · {rateEdit.payModeLabel}</div>
              <label style={{ fontSize: 13, fontWeight: 600 }}>Đơn giá chuẩn (VNĐ)</label>
              <input className="sel" type="number" min="0" step="10000" autoFocus
                value={editingRate[rateEdit.id] ?? ''}
                onChange={(e) => setEditingRate({ [rateEdit.id]: e.target.value })} />
            </div>
            <div className="modal-foot" style={{ padding: '14px 20px', display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: '1px solid #F1F5F9' }}>
              <button type="button" className="btn" onClick={() => { setRateEdit(null); setEditingRate({}); }}>Hủy</button>
              <button type="button" className="btn btn-primary" onClick={() => saveRate(rateEdit)}>Lưu thay đổi</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thêm đơn giá khóa học */}
      {showAddRateModal && (
        <div className="overlay" onClick={() => setShowAddRateModal(false)}>
          <div className="modal" style={{ maxWidth: 480, borderRadius: 18, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Thêm định mức đơn giá khóa học</h3>
              <button type="button" className="icon-btn" onClick={() => setShowAddRateModal(false)}
                style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ padding: '18px 22px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Khóa học (đồng bộ CMS)</label>
                <select value={newRateForm.courseLevel} onChange={(e) => setNewRateForm({ ...newRateForm, courseLevel: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff' }}>
                  <option value="hsk_0_2">HSK 0–2</option><option value="hsk_3">HSK 3</option><option value="hsk_4">HSK 4</option>
                  <option value="hsk_5">HSK 5</option><option value="hsk_6">HSK 6</option>
                  <option value="gt_basic">Tiếng Trung Giao Tiếp Cơ Bản</option>
                  <option value="office_chinese">Tiếng Trung Văn Phòng &amp; Công Sở</option>
                  <option value="business_chinese">Tiếng Trung Thương Mại</option>
                  <option value="logistics_chinese">Tiếng Trung Logistics</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Vai trò</label>
                <select value={newRateForm.teacherRole} onChange={(e) => setNewRateForm({ ...newRateForm, teacherRole: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff' }}>
                  <option value="main">Giảng viên chính</option>
                  <option value="ta">Trợ giảng (TA)</option>
                  <option value="native">Giảng viên bản xứ</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Cơ cấu tính</label>
                <select value={newRateForm.payMode} onChange={(e) => setNewRateForm({ ...newRateForm, payMode: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', background: '#fff' }}>
                  <option value="class">Theo lớp / buổi dạy</option>
                  <option value="hour">Theo giờ dạy</option>
                </select>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Đơn giá chuẩn (VNĐ)</label>
                <input type="number" step="10000" value={newRateForm.rateAmount} onChange={(e) => setNewRateForm({ ...newRateForm, rateAmount: Number(e.target.value) })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', boxSizing: 'border-box' }} />
              </div>
            </div>
            <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between' }}>
              <button type="button" className="btn" onClick={() => setShowAddRateModal(false)}>Hủy</button>
              <button type="button" className="btn btn-primary" onClick={async () => {
                try {
                  await payApi('/hocba/payroll/api/teacher-rates/save', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newRateForm),
                  });
                  setShowAddRateModal(false); flash('Đã thêm định mức đơn giá mới!'); loadAll();
                } catch (e) { flash(e.message); }
              }}>Lưu định mức</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chi tiết cấu hình lương cá nhân */}
      {detailOverride && (
        <div className="overlay" onClick={() => setDetailOverride(null)}>
          <div className="modal" style={{ maxWidth: 500, borderRadius: 18, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{detailOverride.employeeName}</h3>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{detailOverride.department} · Hiệu lực từ {detailOverride.effectiveDate}</div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setDetailOverride(null)}
                style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ padding: '18px 22px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 12, border: '1px solid #E2E8F0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Cơ cấu lương</div>
                <div style={{ fontWeight: 700, color: '#4F46E5', marginTop: 3 }}>{detailOverride.structureLabel}</div>
              </div>
              <div style={{ background: '#F0FDF4', borderRadius: 12, padding: 12, border: '1px solid #BBF7D0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Lương cơ bản / Tỷ lệ</div>
                <div className="mono" style={{ fontWeight: 700, color: '#15803D', marginTop: 3 }}>{Number(detailOverride.baseSalary).toLocaleString('vi-VN')}đ ({detailOverride.payRatio}%)</div>
              </div>
              <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 12, border: '1px solid #E2E8F0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Chế độ BHXH</div>
                <div style={{ fontWeight: 600, marginTop: 3 }}>{detailOverride.enableInsurance ? 'Có đóng BHXH bắt buộc' : 'Không đóng BHXH'}</div>
              </div>
              <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 12, border: '1px solid #E2E8F0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Chế độ Thuế TNCN</div>
                <div style={{ fontWeight: 600, marginTop: 3 }}>{detailOverride.pitLabel}</div>
              </div>
            </div>
            <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={() => setDetailOverride(null)}>Đóng</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thêm / Ghi đè cấu hình lương cá nhân */}
      {showAddModal && (
        <div className="overlay" onClick={() => setShowAddModal(false)}>
          <form className="modal" style={{ maxWidth: 620, borderRadius: 18, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()} onSubmit={saveOverride}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>Thêm / Ghi đè cấu hình lương cá nhân</h3>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>Thiết lập cơ cấu lương, tỷ lệ thử việc, BHXH và chế độ thuế TNCN riêng</div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowAddModal(false)}
                style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '18px 22px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Nhân sự / Giảng viên <span style={{ color: '#DC2626' }}>*</span></label>
                <select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, background: '#FFFFFF' }}>
                  <option value="">-- Chọn nhân sự --</option>
                  {emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Ngày hiệu lực</label>
                <input type="date" required value={form.effectiveDate} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Cơ cấu lương</label>
                <select value={form.structureMode} onChange={(e) => setForm({ ...form, structureMode: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, background: '#FFFFFF' }}>
                  <option value="office">Lương Nhân viên hành chính</option>
                  <option value="teacher_class">Lương Giảng viên theo lớp/buổi</option>
                  <option value="teacher_hour">Lương Giảng viên theo giờ</option>
                  <option value="hybrid">Lương Hỗn hợp (Kiêm nhiệm)</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Chế độ Thuế TNCN</label>
                <select value={form.pitMode} onChange={(e) => setForm({ ...form, pitMode: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, background: '#FFFFFF' }}>
                  <option value="progressive">Biểu lũy tiến (HĐLĐ ≥ 3 tháng)</option>
                  <option value="flat_10">Khấu trừ 10% (Thỉnh giảng / CTV)</option>
                  <option value="exempt_08">Miễn khấu trừ (Cam kết 08/CK-TNCN)</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Lương cơ bản thỏa thuận (VNĐ)</label>
                <input type="number" required min="0" step="1" value={form.baseSalary} onChange={(e) => setForm({ ...form, baseSalary: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Tỷ lệ hưởng (%) — VD: 85% thử việc</label>
                <input type="number" required min="0" max="100" step="0.01" value={form.payRatio} onChange={(e) => setForm({ ...form, payRatio: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, boxSizing: 'border-box' }} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.enableInsurance} onChange={(e) => setForm({ ...form, enableInsurance: e.target.checked })} />
                  Đóng BHXH / BHYT / BHTN bắt buộc
                </label>
              </div>
              <label>Phụ cấp riêng (đ)
                <input className="sel" type="number" min="0" value={form.customAllowance} onChange={e=>setForm({...form,customAllowance:e.target.value})}/>
              </label>
              <div><label>Lý do thay đổi
                <input className="sel" required value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/>
              </label>
              </div>
            </div>

            <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button type="button" className="btn" onClick={() => setShowAddModal(false)}>Hủy</button>
              <button type="submit" className="btn btn-primary">Lưu cấu hình cá nhân</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
