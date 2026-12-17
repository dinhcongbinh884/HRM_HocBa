/* Màn Cấu hình lương linh hoạt theo từng cá nhân & Khung đơn giá 9 khóa học Học Bá.
   Nối trực tiếp API Odoo: /hocba/payroll/api/teacher-rates & /employee-overrides */
import { useState, useEffect } from 'react';
import { fetchEmployees } from '../../api/employees';
import { LoadingState } from '../../components/states';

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
  const [payModeFilter, setPayModeFilter] = useState('class');
  const [editingRate, setEditingRate] = useState({});
  const [form, setForm] = useState({
    employeeId: '', effectiveDate: '2026-12-01', structureMode: 'teacher_class',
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
      flash('Đã lưu cấu hình lương linh hoạt vào database!');
      setForm({ ...form, employeeId: '', note: '' });
      loadAll();
    } catch (err) {
      flash(err.message);
    }
  };

  if (!rates || !overrides) return <LoadingState label="Đang tải cấu hình lương linh hoạt…" />;

  const visibleRates = rates.filter((r) => r.payMode === payModeFilter);

  return (
    <div style={{ paddingBottom: 24 }}>
      {toast && <div className="hb-mini-toast">{toast}</div>}

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button type="button" className={`btn btn-sm ${sub === 'rates' ? 'btn-primary' : ''}`} onClick={() => setSub('rates')}>
          Khung đơn giá 9 khóa học (Giảng viên)
        </button>
        <button type="button" className={`btn btn-sm ${sub === 'overrides' ? 'btn-primary' : ''}`} onClick={() => setSub('overrides')}>
          Cấu hình lương linh hoạt từng cá nhân ({overrides.length})
        </button>
      </div>

      {sub === 'rates' && (
        <div className="card">
          <div className="card-head">
            <h3>Bảng đơn giá chuẩn Giảng viên theo 9 khóa học Học Bá</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className={`btn btn-sm ${payModeFilter === 'class' ? 'btn-primary' : ''}`}
                onClick={() => setPayModeFilter('class')}>Theo lớp / buổi dạy</button>
              <button type="button" className={`btn btn-sm ${payModeFilter === 'hour' ? 'btn-primary' : ''}`}
                onClick={() => setPayModeFilter('hour')}>Theo giờ dạy</button>
            </div>
          </div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Khóa học / Cấp bậc</th>
                  <th>Vai trò</th>
                  <th>Cơ cấu tính</th>
                  <th>Đơn giá chuẩn (VNĐ)</th>
                  <th style={{ textAlign: 'right' }}>Lưu</th>
                </tr>
              </thead>
              <tbody>
                {visibleRates.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.courseLabel}</td>
                    <td>{r.roleLabel}</td>
                    <td>{r.payModeLabel}</td>
                    <td>
                      <input type="number" step="10000"
                        value={editingRate[r.id] !== undefined ? editingRate[r.id] : r.rateAmount}
                        onChange={(e) => setEditingRate({ ...editingRate, [r.id]: e.target.value })}
                        style={{ width: 160, padding: '6px 10px' }} />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => saveRate(r)}>Lưu</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'overrides' && (
        <>
          <form className="card" style={{ padding: 18, marginBottom: 16 }} onSubmit={saveOverride}>
            <h3 style={{ marginBottom: 14, fontSize: 15 }}>Thêm / Ghi đè cấu hình lương cá nhân</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
              <div>
                <label className="muted" style={{ fontSize: 12 }}>Nhân sự / Giảng viên *</label>
                <select value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} style={{ width: '100%' }}>
                  <option value="">-- Chọn nhân sự --</option>
                  {emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
              <div>
                <label className="muted" style={{ fontSize: 12 }}>Cơ cấu lương</label>
                <select value={form.structureMode} onChange={(e) => setForm({ ...form, structureMode: e.target.value })} style={{ width: '100%' }}>
                  <option value="office">Lương Nhân viên hành chính</option>
                  <option value="teacher_class">Lương Giảng viên theo lớp/buổi</option>
                  <option value="teacher_hour">Lương Giảng viên theo giờ</option>
                  <option value="hybrid">Lương Hỗn hợp (Kiêm nhiệm)</option>
                </select>
              </div>
              <div>
                <label className="muted" style={{ fontSize: 12 }}>Ngày hiệu lực</label>
                <input type="date" value={form.effectiveDate} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })} style={{ width: '100%' }} />
              </div>
              <div>
                <label className="muted" style={{ fontSize: 12 }}>Lương cơ bản thỏa thuận (VNĐ)</label>
                <input type="number" step="500000" value={form.baseSalary} onChange={(e) => setForm({ ...form, baseSalary: e.target.value })} style={{ width: '100%' }} />
              </div>
              <div>
                <label className="muted" style={{ fontSize: 12 }}>Tỷ lệ hưởng (%) — VD: 85% thử việc</label>
                <input type="number" value={form.payRatio} onChange={(e) => setForm({ ...form, payRatio: e.target.value })} style={{ width: '100%' }} />
              </div>
              <div>
                <label className="muted" style={{ fontSize: 12 }}>Chế độ Thuế TNCN</label>
                <select value={form.pitMode} onChange={(e) => setForm({ ...form, pitMode: e.target.value })} style={{ width: '100%' }}>
                  <option value="progressive">Biểu lũy tiến (HĐLĐ ≥ 3 tháng)</option>
                  <option value="flat_10">Khấu trừ 10% (Thỉnh giảng / CTV)</option>
                  <option value="exempt_08">Miễn khấu trừ (Cam kết 08/CK-TNCN)</option>
                </select>
              </div>
            </div>
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={form.enableInsurance} onChange={(e) => setForm({ ...form, enableInsurance: e.target.checked })} />
                Đóng BHXH / BHYT / BHTN bắt buộc
              </label>
              <button type="submit" className="btn btn-primary">Lưu cấu hình cá nhân</button>
            </div>
          </form>

          <div className="card">
            <div className="card-head">
              <h3>Danh sách cấu hình lương riêng theo cá nhân</h3>
              <span className="sub">{overrides.length} bản ghi</span>
            </div>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Nhân sự</th>
                    <th>Ngày hiệu lực</th>
                    <th>Cơ cấu lương</th>
                    <th>Lương cơ bản / Tỷ lệ</th>
                    <th>BHXH & Thuế TNCN</th>
                  </tr>
                </thead>
                <tbody>
                  {overrides.length === 0 ? (
                    <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 24 }}>Chưa có cấu hình ghi đè cá nhân nào.</td></tr>
                  ) : overrides.map((o) => (
                    <tr key={o.id}>
                      <td><div style={{ fontWeight: 600 }}>{o.employeeName}</div><div className="muted" style={{ fontSize: 12 }}>{o.department}</div></td>
                      <td className="mono">{o.effectiveDate}</td>
                      <td>{o.structureLabel}</td>
                      <td>{Number(o.baseSalary).toLocaleString('vi-VN')}đ ({o.payRatio}%)</td>
                      <td>{o.enableInsurance ? 'Có BHXH' : 'Không BHXH'} · {o.pitLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
