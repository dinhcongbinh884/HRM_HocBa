import React, { useState, useEffect, useRef } from 'react';
import { fetchRoleAllowanceConfigs, createRoleAllowanceConfig, deleteRoleAllowanceConfig } from '../../api/payroll';
import { fetchFormMeta } from '../../api/employees';
import Icon from '../../components/Icon';
import PaginationBar from '../../components/PaginationBar';
import { uiAlert, uiConfirm } from '../../utils/dialog';

const TYPE_CONFIG = {
  position_allowance: { label: 'Phụ cấp Chức vụ', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe', icon: 'shield' },
  responsibility: { label: 'Phụ cấp Trách nhiệm', bg: '#fff7ed', color: '#c2410c', border: '#fed7aa', icon: 'award' },
  holiday_bonus: { label: 'Thưởng Lễ / Tết', bg: '#ecfdf5', color: '#047857', border: '#a7f3d0', icon: 'gift' },
  other: { label: 'Khoản trợ cấp khác', bg: '#f3e8ff', color: '#6b21a8', border: '#e9d5ff', icon: 'tag' },
};

function MultiSelectPicker({ label, items, selectedIds, onChange, placeholder, iconPrefix = '💼' }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredItems = items.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase().trim())
  );

  const isAll = selectedIds.length === 0;

  const toggleItem = (id) => {
    if (isAll) {
      // If currently "All" selected, clicking an item selects ONLY that item
      onChange([id]);
    } else if (selectedIds.includes(id)) {
      // If item is already selected, remove it
      const next = selectedIds.filter((x) => x !== id);
      onChange(next); // if next is [], isAll becomes true automatically
    } else {
      // Add item to selection
      onChange([...selectedIds, id]);
    }
  };

  const selectAll = () => onChange([]);

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5, color: '#334155' }}>
        {label} <b style={{ color: isAll ? '#64748b' : '#2563eb' }}>({isAll ? 'Tất cả' : `${selectedIds.length} được chọn`})</b>
      </label>

      {/* Trigger Area */}
      <div
        onClick={() => setOpen(!open)}
        style={{
          width: '100%',
          minHeight: 38,
          padding: '6px 10px',
          borderRadius: 8,
          border: open ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
          background: '#fff',
          boxSizing: 'border-box',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          boxShadow: open ? '0 0 0 3px rgba(37,99,235,0.12)' : 'none',
          transition: 'all 0.15s ease-in-out',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, flex: 1, overflow: 'hidden', minWidth: 0 }}>
          {isAll ? (
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              🌐 Tất cả {placeholder}
            </span>
          ) : (
            selectedIds.map((id) => {
              const itemObj = items.find((x) => x.id === id);
              return (
                <span
                  key={id}
                  style={{
                    fontSize: 11.5,
                    padding: '2px 7px',
                    borderRadius: 4,
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    whiteSpace: 'nowrap',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleItem(id);
                  }}
                >
                  {iconPrefix} {itemObj ? itemObj.name : id} ✕
                </span>
              );
            })
          )}
        </div>
        <span style={{ fontSize: 10, color: '#94a3b8', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s', flexShrink: 0 }}>▼</span>
      </div>

      {/* Popover Dropdown Panel */}
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            minWidth: 240,
            background: '#fff',
            borderRadius: 10,
            border: '1px solid #cbd5e1',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
            zIndex: 1050,
            padding: 8,
            maxHeight: 220,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* Search bar */}
          <div style={{ marginBottom: 8 }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="🔍 Tìm nhanh..."
              style={{
                width: '100%',
                padding: '6px 10px',
                fontSize: 12,
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                outline: 'none',
                boxSizing: 'border-box',
              }}
              onClick={(e) => e.stopPropagation()}
            />
          </div>

          {/* List items with checkboxes */}
          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <div
              onClick={selectAll}
              style={{
                padding: '6px 8px',
                borderRadius: 6,
                fontSize: 12,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: isAll ? '#eff6ff' : 'transparent',
                fontWeight: isAll ? 700 : 400,
                color: isAll ? '#1d4ed8' : '#334155',
              }}
            >
              <input type="checkbox" checked={isAll} readOnly style={{ cursor: 'pointer' }} />
              🌐 Tất cả {placeholder}
            </div>

            {filteredItems.map((item) => {
              const checked = !isAll && selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => toggleItem(item.id)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 6,
                    fontSize: 12,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    background: checked ? '#f0fdf4' : 'transparent',
                    fontWeight: checked ? 600 : 400,
                    color: checked ? '#15803d' : '#334155',
                  }}
                >
                  <input type="checkbox" checked={checked} readOnly style={{ cursor: 'pointer' }} />
                  {iconPrefix} {item.name}
                </div>
              );
            })}

            {filteredItems.length === 0 && (
              <div style={{ padding: 12, fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>
                Không tìm thấy kết quả phù hợp
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RoleAllowanceConfig() {
  const [loadError,setLoadError]=useState('');
  const [configs, setConfigs] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 12;
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const [form, setForm] = useState({
    id: null,
    name: '',
    jobIds: [],
    departmentIds: [],
    allowanceType: 'position_allowance',
    amount: 1000000,
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [cfgRes, metaRes] = await Promise.all([
        fetchRoleAllowanceConfigs(),
        fetchFormMeta().catch(() => ({ jobs: [], departments: [] })),
      ]);
      if(!Array.isArray(cfgRes))throw new Error('Không đọc được danh sách phụ cấp.');
      setLoadError('');
      setConfigs(cfgRes);
      setJobs(metaRes?.jobs || []);
      setDepartments(metaRes?.departments || []);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm({
      id: null,
      name: '',
      jobIds: [],
      departmentIds: [],
      allowanceType: 'position_allowance',
      amount: 1000000,
      notes: '',
    });
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      id: item.id,
      name: item.name,
      jobIds: item.jobIds || (item.jobId ? [item.jobId] : []),
      departmentIds: item.departmentIds || (item.departmentId ? [item.departmentId] : []),
      allowanceType: item.allowanceType || 'position_allowance',
      amount: item.amount || 0,
      notes: item.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      uiAlert('Vui lòng nhập Tên khoản Thưởng / Phụ cấp!');
      return;
    }
    if (form.amount <= 0) {
      uiAlert('Số tiền phụ cấp phải lớn hơn 0!');
      return;
    }
    setSaving(true);
    try {
      await createRoleAllowanceConfig({
        id: form.id || undefined,
        name: form.name.trim(),
        jobIds: form.jobIds,
        job_ids: form.jobIds,
        departmentIds: form.departmentIds,
        department_ids: form.departmentIds,
        allowanceType: form.allowanceType,
        amount: parseFloat(form.amount) || 0,
        notes: form.notes.trim(),
      });
      setShowModal(false);
      loadData();
    } catch (err) {
      uiAlert('Lỗi lưu cấu hình: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!await uiConfirm(`Bạn có chắc chắn muốn xóa cấu hình phụ cấp "${item.name}" không?`)) return;
    try {
      await deleteRoleAllowanceConfig(item.id);
      loadData();
    } catch (err) {
      uiAlert('Lỗi xóa cấu hình: ' + err.message);
    }
  };

  if(loadError)return <p role="alert">{loadError}</p>;
  return (
    <div style={{ padding: '16px 0' }}>
      {/* Header Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
          background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
          padding: '16px 20px',
          borderRadius: 12,
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
              Cấu hình Thưởng & Phụ cấp cố định theo Chức vụ / Phòng ban
            </h4>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Cấu hình 1 lần áp dụng tự động cho toàn bộ Nhân viên thuộc Chức vụ hoặc Phòng ban đó khi tính lương hàng tháng.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '9px 16px',
            borderRadius: 8,
            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
            color: '#fff',
            border: 'none',
            fontWeight: 600,
            fontSize: 13,
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(37,99,235,0.2)',
            transition: 'all 0.2s',
          }}
        >
          + Thêm Cấu hình Phụ cấp
        </button>
      </div>

      {/* Main Table */}
      {loading ? (
        <div style={{ padding: 40, textAlign: 'center', color: '#64748b', fontSize: 14 }}>
          🔄 Đang tải danh sách cấu hình phụ cấp...
        </div>
      ) : configs.length === 0 ? (
        <div
          style={{
            padding: 48,
            textAlign: 'center',
            background: '#fff',
            borderRadius: 12,
            border: '1px border-dashed #cbd5e1',
            color: '#64748b',
          }}
        >
          <div style={{ fontSize: 32, marginBottom: 8 }}>🏛️</div>
          <div style={{ fontWeight: 600, fontSize: 15, color: '#1e293b' }}>Chưa có cấu hình Phụ cấp theo Role nào</div>
          <p style={{ fontSize: 13, color: '#64748b', margin: '4px 0 16px' }}>
            Bấm "Thêm Cấu hình Phụ cấp" để tự động gán phụ cấp chức vụ/phòng ban cho nhân viên.
          </p>
          <button
            onClick={openCreateModal}
            style={{
              padding: '8px 16px',
              borderRadius: 8,
              background: '#2563eb',
              color: '#fff',
              border: 'none',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            + Tạo cấu hình đầu tiên
          </button>
        </div>
      ) : (
        <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                <th style={{ padding: '12px 16px' }}>Tên khoản Phụ cấp / Thưởng</th>
                <th style={{ padding: '12px 16px' }}>Chức vụ áp dụng</th>
                <th style={{ padding: '12px 16px' }}>Phòng ban áp dụng</th>
                <th style={{ padding: '12px 16px' }}>Loại khoản</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Số tiền (VND)</th>
                <th style={{ padding: '12px 16px', textAlign: 'right', width: 100 }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {configs.slice((Math.min(page, Math.max(1, Math.ceil(configs.length / PAGE_SIZE))) - 1) * PAGE_SIZE, Math.min(page, Math.max(1, Math.ceil(configs.length / PAGE_SIZE))) * PAGE_SIZE).map((item) => {
                const typeInfo = TYPE_CONFIG[item.allowanceType] || TYPE_CONFIG.other;
                return (
                  <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.15s' }}>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 13.5 }}>{item.name}</div>
                      {item.notes && (
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{item.notes}</div>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      {item.jobId ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 6, background: '#f1f5f9', color: '#334155', fontWeight: 600, fontSize: 12, border: '1px solid #e2e8f0' }}>
                          💼 {item.jobName}
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 6, background: '#f8fafc', color: '#64748b', fontWeight: 500, fontSize: 12 }}>
                          🌐 Tất cả chức vụ
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      {item.departmentId ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 6, background: '#f1f5f9', color: '#334155', fontWeight: 600, fontSize: 12, border: '1px solid #e2e8f0' }}>
                          🏢 {item.departmentName}
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px', borderRadius: 6, background: '#f8fafc', color: '#64748b', fontWeight: 500, fontSize: 12 }}>
                          🌐 Tất cả phòng ban
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '4px 10px',
                          borderRadius: 20,
                          background: typeInfo.bg,
                          color: typeInfo.color,
                          border: `1px solid ${typeInfo.border}`,
                          fontWeight: 600,
                          fontSize: 12,
                        }}
                      >
                        {typeInfo.label}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 700, color: '#059669', fontSize: 14, fontFamily: 'monospace' }}>
                      +{Number(item.amount || 0).toLocaleString('vi-VN')} ₫
                    </td>
                    <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 4 }}>
                        <button
                          onClick={() => openEditModal(item)}
                          style={{
                            border: '1px solid #cbd5e1',
                            background: '#fff',
                            color: '#475569',
                            borderRadius: 6,
                            padding: '5px 8px',
                            cursor: 'pointer',
                          }}
                          title="Chỉnh sửa"
                        >
                          <Icon name="edit" size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(item)}
                          style={{
                            border: '1px solid #fca5a5',
                            background: '#fef2f2',
                            color: '#dc2626',
                            borderRadius: 6,
                            padding: '5px 8px',
                            cursor: 'pointer',
                          }}
                          title="Xóa"
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <PaginationBar page={page} pageSize={PAGE_SIZE} total={configs.length} onChange={setPage} unit="khoản phụ cấp" />
        </div>
      )}

      {/* Modal CRUD */}
      {showModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
        >
          <div
            style={{
              background: '#fff',
              width: 500,
              maxWidth: '92vw',
              borderRadius: 16,
              padding: 24,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                {editingItem ? 'Chỉnh sửa Cấu hình Phụ cấp' : 'Thêm mới Thưởng / Phụ cấp theo Role'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', fontSize: 18 }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Tên khoản */}
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5, color: '#334155' }}>
                  Tên khoản Thưởng / Phụ cấp <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 13.5,
                    boxSizing: 'border-box',
                  }}
                  placeholder="VD: Phụ cấp Trách nhiệm Trưởng phòng, Thưởng Tết Kỹ thuật..."
                  autoFocus
                />
              </div>

              {/* Job Position & Department Multi-Selects — full-width dọc để không tràn viền */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <MultiSelectPicker
                  label="Chức vụ áp dụng"
                  items={jobs}
                  selectedIds={form.jobIds}
                  onChange={(newIds) => setForm({ ...form, jobIds: newIds })}
                  placeholder="chức vụ"
                  iconPrefix="💼"
                />
                <MultiSelectPicker
                  label="Phòng ban áp dụng"
                  items={departments}
                  selectedIds={form.departmentIds}
                  onChange={(newIds) => setForm({ ...form, departmentIds: newIds })}
                  placeholder="phòng ban"
                  iconPrefix="🏢"
                />
              </div>

              {/* Grid: Allowance Type & Amount */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5, color: '#334155' }}>
                    Loại khoản
                  </label>
                  <select
                    value={form.allowanceType}
                    onChange={(e) => setForm({ ...form, allowanceType: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                      background: '#fff',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="position_allowance">Phụ cấp Chức vụ</option>
                    <option value="responsibility">Phụ cấp Trách nhiệm</option>
                    <option value="holiday_bonus">Thưởng Lễ / Tết</option>
                    <option value="other">Khoản trợ cấp khác</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5, color: '#334155' }}>
                    Số tiền (VND) <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="number"
                    step="100000"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: parseFloat(e.target.value) || 0 })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: 8,
                      border: '1px solid #cbd5e1',
                      fontSize: 13.5,
                      fontFamily: 'monospace',
                      fontWeight: 600,
                      boxSizing: 'border-box',
                    }}
                  />
                  <div style={{ fontSize: 11.5, color: '#059669', fontWeight: 600, marginTop: 4 }}>
                    💡 Số tiền: {Number(form.amount || 0).toLocaleString('vi-VN')} ₫
                  </div>
                </div>
              </div>

              {/* Ghi chú */}
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5, color: '#334155' }}>
                  Ghi chú / Mô tả áp dụng
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                  placeholder="VD: Áp dụng cho các sếp từ Trưởng phòng trở lên..."
                />
              </div>
            </div>

            {/* Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
              <button
                onClick={() => setShowModal(false)}
                style={{
                  padding: '9px 16px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  color: '#475569',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Hủy
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                style={{
                  padding: '9px 20px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 2px 4px rgba(37,99,235,0.25)',
                }}
              >
                {saving ? '⏳ Đang lưu...' : editingItem ? 'Lưu thay đổi' : 'Lưu cấu hình'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
