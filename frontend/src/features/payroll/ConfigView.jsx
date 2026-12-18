/* Cấu hình lương — CRUD quy tắc lương + kéo thứ tự + danh sách ngân hàng + mẫu email. Owner: Hùng. */
import { useState, useEffect, useRef } from 'react';
import {
  fetchPayrollConfigAll, fetchSalaryRules, deleteSalaryRule, reorderSalaryRules,
  fetchBankFormats, createBankFormat, updateBankFormat, deleteBankFormat,
  fetchEmailjsConfig, saveEmailjsConfig,
  fetchConfirmConfig, saveConfirmConfig,
} from '../../api/payroll';
import Icon from '../../components/Icon';
import Modal from '../../components/Modal';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import SalaryRuleForm from './SalaryRuleForm';
import TblWrap from '../../components/TblWrap';
import PaginationBar from '../../components/PaginationBar';
import SaleLevelConfig from './SaleLevelConfig';
import KpiCommissionConfig from './KpiCommissionConfig';
import RoleAllowanceConfig from './RoleAllowanceConfig';
import FlexibleSalaryConfig from './FlexibleSalaryConfig';
import { uiAlert, uiConfirm } from '../../utils/dialog';

const TYPE_LABEL = { fixed: 'Số tiền cố định', formula: 'Công thức tính toán', lookup: 'Tra bảng biểu / Định mức' };
export default function ConfigView({ initialTab = 'flexible' }) {
  const [tab, setTab] = useState(initialTab);
  useEffect(() => { setTab(initialTab); }, [initialTab]);

  const [rules, setRules] = useState(null);
  const [rulePage, setRulePage] = useState(1);
  const RULE_PAGE_SIZE = 15;
  const [ruleForm, setRuleForm] = useState(null);
  const [ruleBusy, setRuleBusy] = useState(null);
  const [err, setErr] = useState(null);

  /* unified bank list state */
  const [banks, setBanks] = useState(null);
  const [bankSearch, setBankSearch] = useState('');
  const [bankPage, setBankPage] = useState(1);
  const [bankEditing, setBankEditing] = useState(null);   // id or 'new'
  const [bankEditForm, setBankEditForm] = useState({ code: '', name: '', transfer_type: 'normal' });
  const [bankBusy, setBankBusy] = useState(null);

  /* emailjs config state */
  const [ejsServiceId, setEjsServiceId] = useState('');
  const [ejsTemplateId, setEjsTemplateId] = useState('');
  const [ejsPublicKey, setEjsPublicKey] = useState('');
  const [ejsSaving, setEjsSaving] = useState(false);
  const [ejsMsg, setEjsMsg] = useState('');

  /* confirm config state */
  const [cfmStartDay, setCfmStartDay] = useState(5);
  const [cfmEndDay, setCfmEndDay] = useState(10);
  const [cfmDays, setCfmDays] = useState(2);
  const [cfmAutoMail, setCfmAutoMail] = useState(false);
  const [cfmSaving, setCfmSaving] = useState(false);
  const [cfmMsg, setCfmMsg] = useState('');
  const [showCfmModal, setShowCfmModal] = useState(false);

  /* drag state */
  const dragIdx = useRef(null);
  const [dragOver, setDragOver] = useState(null);

  const loadAllConfig = () => {
    fetchPayrollConfigAll().then((d) => {
      setRules(Array.isArray(d.rules)?d.rules:[]);
      if (d.banks) setBanks(d.banks);
      if (d.emailjs_config) {
        setEjsServiceId(d.emailjs_config.service_id || '');
        setEjsTemplateId(d.emailjs_config.template_id || '');
        setEjsPublicKey(d.emailjs_config.public_key || '');
      }
      if (d.confirm_config) {
        setCfmStartDay(d.confirm_config.confirm_start_day || 5);
        setCfmEndDay(d.confirm_config.confirm_end_day || 10);
        setCfmDays(d.confirm_config.confirm_period_days || 2);
        setCfmAutoMail(!!d.confirm_config.auto_send_mail);
      }
    }).catch((e) => setErr(e.message));
  };

  const loadRules = () => {
    fetchSalaryRules({}).then(setRules).catch((e) => setErr(e.message));
  };
  const loadBanks = () => {
    fetchBankFormats().then(setBanks).catch((e) => setErr(e.message));
  };
  const loadEjsCfg = () => {
    fetchEmailjsConfig().then((d) => {
      setEjsServiceId(d.service_id || '');
      setEjsTemplateId(d.template_id || '');
      setEjsPublicKey(d.public_key || '');
    }).catch(() => {});
  };
  const loadCfmCfg = () => {
    fetchConfirmConfig().then((d) => {
      setCfmStartDay(d.confirm_start_day || 5);
      setCfmEndDay(d.confirm_end_day || 10);
      setCfmDays(d.confirm_period_days || 2);
      setCfmAutoMail(!!d.auto_send_mail);
    }).catch(() => {});
  };
  useEffect(() => { loadAllConfig(); }, []);
  useEffect(() => {
    const handleConfigNav = (event) => {
      if (event.detail?.tab) setTab(event.detail.tab);
    };
    window.addEventListener('hocba:payroll-config', handleConfigNav);
    return () => window.removeEventListener('hocba:payroll-config', handleConfigNav);
  }, []);

  const delRule = async (r) => {
    if (!await uiConfirm(`Xoá rule "${r.name}" (${r.code})?`)) return;
    setRuleBusy(r.id);
    try { await deleteSalaryRule(r.id); loadRules(); }
    catch (e) { uiAlert('Xoá thất bại: ' + e.message); }
    finally { setRuleBusy(null); }
  };

  /* ── Bank handlers (unified) ── */
  const startBankEdit = (entry) => {
    setBankEditing(entry.id);
    setBankEditForm({ code: entry.code || '', name: entry.name, transfer_type: entry.transfer_type || 'normal' });
  };
  const startBankAdd = () => {
    setBankEditing('new');
    setBankEditForm({ code: '', name: '', transfer_type: 'normal' });
  };
  const cancelBankEdit = () => { setBankEditing(null); };
  const saveBankEntry = async () => {
    if (!bankEditForm.name.trim()) return;
    setBankBusy(bankEditing);
    try {
      if (bankEditing === 'new') {
        await createBankFormat(bankEditForm);
      } else {
        await updateBankFormat(bankEditing, bankEditForm);
      }
      setBankEditing(null);
      loadBanks();
    } catch (e) { uiAlert('Lưu thất bại: ' + e.message); }
    finally { setBankBusy(null); }
  };
  const delBank = async (entry) => {
    if (!await uiConfirm(`Xoá "${entry.name}"?`)) return;
    setBankBusy(entry.id);
    try { await deleteBankFormat(entry.id); loadBanks(); }
    catch (e) { uiAlert('Xoá thất bại: ' + e.message); }
    finally { setBankBusy(null); }
  };

  /* ── Move up / down ── */
  const move = async (idx, dir) => {
    const next = [...rules];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setRules(next);
    try {
      await reorderSalaryRules(next.map((r) => r.id));
    } catch (e) {
      loadRules(); // rollback
    }
  };

  /* ── Drag & drop ── */
  const onDragStart = (idx) => { dragIdx.current = idx; };
  const onDragOver = (e, idx) => { e.preventDefault(); setDragOver(idx); };
  const onDragEnd = () => { setDragOver(null); dragIdx.current = null; };
  const onDrop = async (idx) => {
    const from = dragIdx.current;
    setDragOver(null);
    dragIdx.current = null;
    if (from === null || from === idx) return;
    const next = [...rules];
    const [moved] = next.splice(from, 1);
    next.splice(idx, 0, moved);
    setRules(next);
    try {
      await reorderSalaryRules(next.map((r) => r.id));
    } catch (e) {
      loadRules();
    }
  };

  const needsBaseCfg = ['rules', 'banks', 'confirm', 'mail'].includes(tab);
  if (err && needsBaseCfg) return <ErrorState message={err} onRetry={() => { setErr(null); loadRules(); loadBanks(); }} />;

  /* filtered bank list */
  const filteredBanks = (banks || []).filter((b) =>
    !bankSearch
    || (b.name || '').toLowerCase().includes(bankSearch.toLowerCase())
    || (b.code || '').toLowerCase().includes(bankSearch.toLowerCase())
  );
  const BANK_PAGE_SIZE = 15;
  const bankTotalPages = Math.max(1, Math.ceil(filteredBanks.length / BANK_PAGE_SIZE));
  const safeBankPage = Math.min(bankPage, bankTotalPages);
  const pagedBanks = filteredBanks.slice((safeBankPage - 1) * BANK_PAGE_SIZE, safeBankPage * BANK_PAGE_SIZE);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, width: '100%' }}>
      {tab === 'flexible' && <FlexibleSalaryConfig />}
      {needsBaseCfg && (!rules || !banks) && <LoadingState label="Đang tải cấu hình..." />}

      {/* ════════════════════════════════════════════════════════
          TAB: QUY TẮC LƯƠNG (Stitch Policy + Tables Layout)
          ════════════════════════════════════════════════════════ */}
      {tab === 'rules' && rules && (() => {
        const netRule = rules.find((r) => r.code === 'thuc_lanh');
        const netFormula = netRule?.amount_formula || 'Thực lĩnh = (Lương cơ bản × công / công chuẩn) + Phụ cấp + KPI/Hoa hồng + Thưởng − BHXH − Thuế TNCN';
        const isDedRule = (r) => /bhxh|bhyt|bhtn|thue|khau_tru|phat|tam_ung|tru_/i.test(r.code || '') || /bảo hiểm|thuế|khấu trừ|phạt|tạm ứng|trừ/i.test(r.name || '');
        const incomeRules = rules.filter((r) => !isDedRule(r) && !['thuc_lanh', 'tong_thu_nhap'].includes(r.code));
        const dedRules = rules.filter((r) => isDedRule(r));
        const fmtRuleVal = (r) => r.amount_type === 'fixed'
          ? (r.amount_fixed != null && r.amount_fixed !== '' ? `${Number(r.amount_fixed).toLocaleString('vi-VN')} đ` : '—')
          : r.amount_type === 'formula' ? (r.amount_formula || '—')
          : `${r.lookup_source || '?'}.${r.lookup_field || '?'}`;

        return (
          <div style={{ display: 'grid', gap: 14, paddingBottom: 24, fontFamily: "'Inter', system-ui, sans-serif" }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em' }}>
                  Chính sách lương & Công thức tính lương
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748B' }}>
                  Cấu hình Thành phần lương (DSL), Danh mục phụ cấp, Bảo hiểm & Thuế TNCN, Hạn xác nhận (N{cfmStartDay}–N{cfmEndDay}).
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="pp-outline-btn" onClick={() => setTab('sale_levels')}>
                  Cấu hình KPI & Hoa hồng
                </button>
                <button type="button" className="pp-outline-btn" onClick={() => setShowCfmModal(true)}>
                  Hạn chốt (N{cfmStartDay}–N{cfmEndDay})
                </button>
                <button type="button" className="pp-main" onClick={() => setRuleForm('new')}>
                  + Thêm thành phần
                </button>
              </div>
            </div>

            {/* 2 Summary Cards: DSL Formula + Confirm/EmailJS */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(260px, 1fr)', gap: 12 }}>
              <div style={{ background: '#F2FBF7', border: '1px solid #D1FAE5', borderRadius: 14, padding: '14px 18px' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#005F49', marginBottom: 6 }}>
                  Công thức Động (Salary Rules Engine DSL)
                </div>
                <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12.5, color: '#0F172A', lineHeight: 1.55, wordBreak: 'break-word' }}>
                  {netFormula}
                </div>
              </div>
              <div style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: '14px 18px' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#64748B', marginBottom: 4 }}>
                  Hạn xác nhận phiếu lương & EmailJS
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0F172A' }}>
                  Gửi mail: Ngày {String(cfmStartDay).padStart(2, '0')} · Auto-confirm: Ngày {String(cfmEndDay).padStart(2, '0')}
                </div>
                <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 4, fontFamily: "'IBM Plex Mono', monospace" }}>
                  Biến: {'{{employee_name}}, {{month}}, {{gross}}, {{net}}, {{view_url}}'}
                </div>
              </div>
            </div>

            {/* 2-Column Overview Tables: 1. Thu nhập & Phụ cấp | 2. Bảo hiểm & Khấu trừ */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 14, alignItems: 'start' }}>
              <div className="pp-card">
                <div className="pp-card-head">
                  <h3>1. Danh mục Thu nhập & Phụ cấp</h3>
                  <span>{incomeRules.length} khoản mục</span>
                </div>
                <table className="pp-dtable">
                  <thead>
                    <tr><th>Khoản mục</th><th>Loại tính</th><th className="r">Định mức / Công thức</th></tr>
                  </thead>
                  <tbody>
                    {incomeRules.length ? incomeRules.map((r) => (
                      <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setRuleForm(r)}>
                        <td className="b">{r.name}</td>
                        <td>
                          <span className="pp-st-badge" style={{
                            background: r.amount_type === 'fixed' ? '#DCFCE7' : '#FEF3C7',
                            color: r.amount_type === 'fixed' ? '#005F49' : '#92400E',
                          }}>
                            {r.amount_type === 'fixed' ? 'Cố định' : r.amount_type === 'lookup' ? 'Tra bảng' : 'Công thức'}
                          </span>
                        </td>
                        <td className="r b" style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }} title={fmtRuleVal(r)}>
                          {fmtRuleVal(r)}
                        </td>
                      </tr>
                    )) : (
                      <tr><td colSpan={3} className="m">Chưa có khoản thu nhập / phụ cấp.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pp-card">
                <div className="pp-card-head">
                  <h3>2. Bảo hiểm, Thuế & Khấu trừ</h3>
                  <span>Quy định hiện hành</span>
                </div>
                <table className="pp-dtable">
                  <thead>
                    <tr><th>Hạng mục</th><th>Mã</th><th className="r">Mức trích / Công thức</th></tr>
                  </thead>
                  <tbody>
                    {dedRules.length ? dedRules.map((r) => (
                      <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => setRuleForm(r)}>
                        <td className="b">{r.name}</td>
                        <td className="m" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11.5 }}>{r.code}</td>
                        <td className="r is-red" style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }} title={fmtRuleVal(r)}>
                          {fmtRuleVal(r)}
                        </td>
                      </tr>
                    )) : (
                      <tr><td colSpan={3} className="m">Chưa có khoản khấu trừ.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Full Reorderable Rules Table */}
            <div style={{
              flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
              border: '1px solid #E2E8F0', borderRadius: 14,
              background: '#fff', overflow: 'hidden',
            }}>
              <div style={{ padding: '12px 18px', borderBottom: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: '#0F172A' }}>3. Thứ tự tính toán toàn bộ thành phần ({rules.length})</h3>
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>Kéo thả hoặc bấm mũi tên để thay đổi thứ tự tính toán của hệ thống</div>
                </div>
              </div>
              {rules.length === 0 ? (
                <div style={{ padding: 28, textAlign: 'center' }}><EmptyState>Chưa có thành phần lương.</EmptyState></div>
              ) : (
                <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
                <TblWrap id="cfg-rules">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th style={{ width: 70 }}>Thứ tự</th>
                          <th>Tên thành phần</th>
                          <th>Loại tính</th>
                          <th>Giá trị / Công thức</th>
                          <th style={{ width: 100 }}>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rules.slice((Math.min(rulePage, Math.max(1, Math.ceil(rules.length / RULE_PAGE_SIZE))) - 1) * RULE_PAGE_SIZE, Math.min(rulePage, Math.max(1, Math.ceil(rules.length / RULE_PAGE_SIZE))) * RULE_PAGE_SIZE).map((r, relIdx) => {
                          const i = (Math.min(rulePage, Math.max(1, Math.ceil(rules.length / RULE_PAGE_SIZE))) - 1) * RULE_PAGE_SIZE + relIdx;
                          return (
                          <tr
                            key={r.id}
                            draggable
                            onDragStart={() => onDragStart(i)}
                            onDragOver={(e) => onDragOver(e, i)}
                            onDragEnd={onDragEnd}
                            onDrop={() => onDrop(i)}
                            style={{
                              cursor: 'grab',
                              background: dragOver === i ? '#ECFDF5' : '#fff',
                              borderTop: dragOver === i ? '2px solid #005F49' : undefined,
                            }}
                            onMouseEnter={(e) => { if (dragOver == null) e.currentTarget.style.background = '#F9FBF9'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = dragOver === i ? '#ECFDF5' : '#fff'; }}
                          >
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                            <button
                              className="icon-btn"
                              title="Lên"
                              onClick={() => move(i, -1)}
                              disabled={i === 0}
                              style={{ padding: 2 }}
                            >
                              <Icon name="arrowUp" size={14} />
                            </button>
                            <button
                              className="icon-btn"
                              title="Xuống"
                              onClick={() => move(i, 1)}
                              disabled={i === rules.length - 1}
                              style={{ padding: 2 }}
                            >
                              <Icon name="arrowDown" size={14} />
                            </button>
                            <span style={{ fontSize: 12, color: '#6b7280', marginLeft: 4 }}>{i + 1}</span>
                          </div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{r.name}</td>
                        <td>
                          <span style={{
                            display: 'inline-block', padding: '2px 8px', borderRadius: 4,
                            fontSize: 12, fontWeight: 600,
                            background: r.amount_type === 'formula' ? 'var(--blue-50)'
                              : r.amount_type === 'lookup' ? '#fef3c7'
                              : 'var(--green-50)',
                            color: r.amount_type === 'formula' ? 'var(--blue-600)'
                              : r.amount_type === 'lookup' ? '#92400e'
                              : 'var(--green-700)',
                          }}>
                            {TYPE_LABEL[r.amount_type] || r.amount_type}
                          </span>
                        </td>
                        <td style={{ fontSize: 12.5, fontFamily: 'monospace', color: '#6b7280' }}>
                          {r.amount_type === 'fixed' ? (r.amount_fixed != null && r.amount_fixed !== '' ? Number(r.amount_fixed).toLocaleString('vi') + ' ₫' : '—')
                            : r.amount_type === 'formula' ? (r.amount_formula || '—')
                            : r.amount_type === 'lookup' ? `${r.lookup_source || '?'}.${r.lookup_field || '?'}`
                            : '—'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button className="icon-btn" title="Sửa" onClick={() => setRuleForm(r)}>
                              <Icon name="edit" size={15} />
                            </button>
                            <button className="icon-btn" title="Xoá" onClick={() => delRule(r)} disabled={ruleBusy === r.id}>
                              <Icon name="trash" size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TblWrap>
            </div>
          )}
          <PaginationBar page={rulePage} pageSize={RULE_PAGE_SIZE} total={(rules || []).length} onChange={setRulePage} unit="thành phần" />
        </div>
          </div>
        );
      })()}

      {/* ── TAB: LƯƠNG SALE LEVEL KPI ── */}
      {tab === 'sale_levels' && <KpiCommissionConfig />}

      {/* ── TAB: THƯỞNG / PHỤ CẤP THEO ROLE ── */}
      {tab === 'role_allowances' && <RoleAllowanceConfig />}

      {/* ════════════════════════════════════════════════════════
          TAB: NGÂN HÀNG (unified)
          ════════════════════════════════════════════════════════ */}
      {tab === 'banks' && banks && (
        <div style={{
          flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
          border: '1px solid #E2E8F0', borderRadius: 16,
          background: '#fff', overflow: 'hidden',
        }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Danh sách mẫu file Bank</h3>
              <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 2 }}>
                Mẫu file ngân hàng dùng cho chi trả lương
                <span style={{ marginLeft: 6, fontWeight: 600 }}>({(banks || []).length} ngân hàng)</span>
              </div>
            </div>
            <input
              type="search"
              placeholder="Tìm mã hoặc tên ngân hàng..."
              value={bankSearch}
              onChange={(e) => { setBankSearch(e.target.value); setBankPage(1); }}
              style={{ width: 240, padding: '8px 14px', fontSize: 13, borderRadius: 10, border: '1px solid #E2E8F0', background: '#F8FAFC', outline: 'none' }}
            />
            <button type="button" className="btn btn-primary btn-sm" style={{ borderRadius: 10, padding: '8px 14px' }} onClick={startBankAdd}>
              <Icon name="plus" size={14} /> Thêm ngân hàng
            </button>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            <TblWrap id="cfg-banks">
              <table className="tbl hb-grid-tbl" style={{ tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th style={{ width: 130 }}>Mã</th>
                    <th>Tên ngân hàng</th>
                    <th style={{ width: 220 }}>Hình thức chuyển</th>
                    <th style={{ width: 140, textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Inline add row */}
                  {bankEditing === 'new' && (
                    <tr style={{ background: '#F0FDF4' }}>
                      <td>
                        <input type="text" value={bankEditForm.code}
                          onChange={(e) => setBankEditForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                          placeholder="VD: ACB"
                          style={{ width: '100%', padding: '7px 10px', fontSize: 13, borderRadius: 9, border: '1px solid #86EFAC', background: '#FFFFFF', boxSizing: 'border-box' }}
                          autoFocus
                        />
                      </td>
                      <td>
                        <input type="text" value={bankEditForm.name}
                          onChange={(e) => setBankEditForm((f) => ({ ...f, name: e.target.value }))}
                          placeholder="VD: ACB - Ngân hàng TMCP Á Châu"
                          style={{ width: '100%', padding: '7px 10px', fontSize: 13, borderRadius: 9, border: '1px solid #86EFAC', background: '#FFFFFF', boxSizing: 'border-box' }}
                        />
                      </td>
                      <td>
                        <select value={bankEditForm.transfer_type}
                          onChange={(e) => setBankEditForm((f) => ({ ...f, transfer_type: e.target.value }))}
                          style={{ width: '100%', padding: '7px 10px', fontSize: 13, borderRadius: 9, border: '1px solid #86EFAC', background: '#FFFFFF' }}
                        >
                          <option value="normal">CK THƯỜNG</option>
                          <option value="fast_247">CK NHANH 24/7</option>
                        </select>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" className="btn btn-primary btn-sm" onClick={saveBankEntry} disabled={bankBusy === 'new'}>Lưu</button>
                          <button type="button" className="btn btn-sm" onClick={cancelBankEdit}>Hủy</button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {pagedBanks.map((entry) => (
                    bankEditing === entry.id ? (
                      /* Inline edit row */
                      <tr key={entry.id} style={{ background: '#eff6ff' }}>
                        <td>
                          <input type="text" className="inp" value={bankEditForm.code}
                            onChange={(e) => setBankEditForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                            style={{ width: '100%', padding: '5px 8px', fontSize: 13 }}
                            autoFocus
                          />
                        </td>
                        <td>
                          <input type="text" className="inp" value={bankEditForm.name}
                            onChange={(e) => setBankEditForm((f) => ({ ...f, name: e.target.value }))}
                            style={{ width: '100%', padding: '5px 8px', fontSize: 13 }}
                          />
                        </td>
                        <td>
                          <select className="sel" value={bankEditForm.transfer_type}
                            onChange={(e) => setBankEditForm((f) => ({ ...f, transfer_type: e.target.value }))}
                            style={{ width: '100%', padding: '5px 8px', fontSize: 13 }}
                          >
                            <option value="normal">CK THƯỜNG</option>
                            <option value="fast_247">CK NHANH 24/7</option>
                          </select>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button className="icon-btn" title="Lưu" onClick={saveBankEntry} disabled={bankBusy === entry.id}>
                              <Icon name="check" size={15} style={{ color: 'var(--green-600)' }} />
                            </button>
                            <button className="icon-btn" title="Huỷ" onClick={cancelBankEdit}>
                              <Icon name="x" size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      /* Display row */
                      <tr key={entry.id}
                        style={{ background: '#fff' }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#f8fafc'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}
                      >
                        <td style={{ fontSize: 12.5, fontFamily: 'monospace' }}>{entry.code || ''}</td>
                        <td style={{ fontSize: 13 }}>{entry.name}</td>
                        <td>
                          <span style={{
                            display: 'inline-block', padding: '2px 8px', borderRadius: 4,
                            fontSize: 12, fontWeight: 600,
                            background: entry.transfer_type === 'fast_247' ? '#dbeafe' : '#f3f4f6',
                            color: entry.transfer_type === 'fast_247' ? '#1d4ed8' : '#374151',
                          }}>
                            {entry.transfer_type === 'fast_247' ? 'CK NHANH 24/7' : 'CK THƯỜNG'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button className="icon-btn" title="Sửa" onClick={() => startBankEdit(entry)}>
                              <Icon name="edit" size={15} />
                            </button>
                            <button className="icon-btn" title="Xoá" onClick={() => delBank(entry)} disabled={bankBusy === entry.id}>
                              <Icon name="trash" size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  ))}
                </tbody>
              </table>
            </TblWrap>
          </div>
          {filteredBanks.length > BANK_PAGE_SIZE && (
            <div style={{
              padding: '10px 18px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13,
            }}>
              <span className="muted">
                Hiển thị {(safeBankPage - 1) * BANK_PAGE_SIZE + 1}–{Math.min(safeBankPage * BANK_PAGE_SIZE, filteredBanks.length)} / {filteredBanks.length} ngân hàng
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button type="button" className="btn btn-sm" disabled={safeBankPage <= 1}
                  onClick={() => setBankPage(safeBankPage - 1)}>‹ Trước</button>
                <span style={{ fontWeight: 600, padding: '0 8px', color: '#334155' }}>
                  Trang {safeBankPage} / {bankTotalPages}
                </span>
                <button type="button" className="btn btn-sm" disabled={safeBankPage >= bankTotalPages}
                  onClick={() => setBankPage(safeBankPage + 1)}>Sau ›</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          TAB: XÁC NHẬN LƯƠNG
          ════════════════════════════════════════════════════════ */}
      {tab === 'confirm' && (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 16,
        }}>
          {/* ── Card chính ── */}
          <div style={{
            border: '1px solid #e5e7eb', borderRadius: 12,
            background: '#fff', overflow: 'hidden',
          }}>
            {/* Header */}
            <div style={{
              padding: '16px 22px', borderBottom: '1px solid #e5e7eb',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Quy trình chốt & Phản hồi phiếu lương</h3>
                <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 3 }}>
                  Cấu hình khoảng thời gian nhân viên phản hồi và chốt bảng lương
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={cfmSaving}
                  onClick={async () => {
                    setCfmSaving(true); setCfmMsg('');
                    if (cfmEndDay < cfmStartDay) {
                      setCfmMsg('Lỗi: Ngày kết thúc không được nhỏ hơn Ngày bắt đầu!');
                      setCfmSaving(false);
                      return;
                    }
                    try {
                      await saveConfirmConfig({
                        confirm_start_day: cfmStartDay,
                        confirm_end_day: cfmEndDay,
                        confirm_period_days: cfmDays,
                        auto_send_mail: cfmAutoMail,
                      });
                      setCfmMsg('Đã lưu!');
                    } catch (e) {
                      setCfmMsg('Lỗi: ' + e.message);
                    } finally { setCfmSaving(false); }
                  }}
                >
                  {cfmSaving ? 'Đang lưu...' : 'Lưu cấu hình'}
                </button>
                {cfmMsg && (
                  <span style={{
                    fontSize: 12.5, fontWeight: 600,
                    color: cfmMsg.startsWith('Lỗi') ? '#dc2626' : '#16a34a',
                  }}>{cfmMsg}</span>
                )}
              </div>
            </div>

            <div style={{ padding: '20px 22px' }}>
              {/* Info banner */}
              <div style={{
                padding: '14px 18px', marginBottom: 20, borderRadius: 10,
                background: 'linear-gradient(135deg, #eff6ff 0%, #f0f9ff 100%)',
                border: '1px solid #bfdbfe',
                display: 'flex', gap: 12, alignItems: 'flex-start',
              }}>
                <span style={{ fontSize: 22, lineHeight: 1 }}>💡</span>
                <div style={{ fontSize: 13, color: '#1e40af', lineHeight: 1.6 }}>
                  <strong>Quy trình chốt lương & Khoảng thời gian gửi phiếu:</strong>
                  <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                    <li>HR chủ động bấm <strong>"Gửi mail"</strong> cho nhân viên trong khoảng từ <strong>Ngày bắt đầu</strong> đến <strong>Ngày kết thúc</strong>.</li>
                    <li>Mỗi người có {cfmDays} ngày phản hồi tính từ khi gửi phiếu thành công.</li>
                    <li>Hết hạn, hệ thống chỉ tự xác nhận phiếu đã gửi thành công, chưa phản hồi và không có khiếu nại. Thay đổi này áp dụng cho những lần gửi tiếp theo.</li>
                  </ul>
                </div>
              </div>

              {/* Confirm window start & end day inputs */}
              <div style={{
                display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 20,
                padding: '18px 20px', borderRadius: 10,
                background: '#fafafa', border: '1px solid #e5e7eb',
              }}>
                {/* Start day */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>📅 Ngày bắt đầu cho phép gửi mail</div>
                    <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 3 }}>
                      Ngày trong tháng (dương lịch) bắt đầu cho phép HR bấm gửi mail phiếu lương cho nhân viên
                    </div>
                  </div>
                  <select
                    className="sel"
                    value={cfmStartDay}
                    onChange={(e) => { setCfmStartDay(Number(e.target.value)); setCfmMsg(''); }}
                    style={{
                      width: 150, padding: '8px 12px', fontSize: 14,
                      fontWeight: 700, borderRadius: 8,
                      border: '2px solid #cbd5e1',
                      background: '#fff', color: '#0f172a',
                    }}
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>Ngày {String(d).padStart(2, '0')}</option>
                    ))}
                  </select>
                </div>

                <div style={{ height: 1, background: '#e5e7eb' }} />

                {/* End day */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>⏰ Ngày cuối gửi phiếu</div>
                    <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 3 }}>
                      Ngày cuối cùng HR được gửi phiếu trong tháng. Hạn phản hồi được tính riêng cho từng người.
                    </div>
                  </div>
                  <select
                    className="sel"
                    value={cfmEndDay}
                    onChange={(e) => { setCfmEndDay(Number(e.target.value)); setCfmMsg(''); }}
                    style={{
                      width: 150, padding: '8px 12px', fontSize: 14,
                      fontWeight: 700, borderRadius: 8,
                      border: cfmEndDay < cfmStartDay ? '2px solid #dc2626' : '2px solid #cbd5e1',
                      background: '#fff', color: cfmEndDay < cfmStartDay ? '#dc2626' : '#0f172a',
                    }}
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>Ngày {String(d).padStart(2, '0')}</option>
                    ))}
                  </select>
                </div>

                {cfmEndDay < cfmStartDay && (
                  <div style={{ color: '#dc2626', fontSize: 12.5, fontWeight: 600, marginTop: 4 }}>
                    Ngày kết thúc (ngày {cfmEndDay}) phải lớn hơn hoặc bằng Ngày bắt đầu (ngày {cfmStartDay})!
                  </div>
                )}
              </div>
            </div>
          </div>

          <label style={{display:'flex',gap:12,alignItems:'center',paddingBlock:12}}>
            Số ngày phản hồi tính từ khi gửi thành công
            <input className="sel" type="number" min="1" max="90" value={cfmDays}
              onChange={e=>setCfmDays(Math.max(1,Math.min(90,Math.floor(+e.target.value))))}/>
          </label>
          {/* ── Preview card ── */}
          <div style={{
            border: '1px solid #e5e7eb', borderRadius: 12,
            background: '#fff', overflow: 'hidden',
          }}>
            <div style={{
              padding: '14px 22px', borderBottom: '1px solid #e5e7eb',
            }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#374151' }}>Tóm tắt khoảng thời gian hiện tại</h3>
            </div>
            <div style={{ padding: '16px 22px', display: 'flex', gap: 16 }}>
              <div style={{
                flex: 1, padding: '14px 18px', borderRadius: 10,
                background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)',
                border: '1px solid #bbf7d0',
              }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#16a34a', textTransform: 'uppercase', letterSpacing: 0.5 }}>Khoảng thời gian gửi phiếu</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#065f46', marginTop: 4 }}>
                  Từ ngày {String(cfmStartDay).padStart(2, '0')} đến {String(cfmEndDay).padStart(2, '0')} hàng tháng
                </div>
                <div style={{ fontSize: 11.5, color: '#15803d', marginTop: 2 }}>Sau {cfmDays} ngày kể từ khi gửi thành công, chỉ tự xác nhận phiếu chưa phản hồi và không có khiếu nại.</div>
              </div>
              <div style={{
                flex: 1, padding: '14px 18px', borderRadius: 10,
                background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                border: '1px solid #93c5fd',
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#2563eb', textTransform: 'uppercase', letterSpacing: 0.5 }}>Hình thức gửi mail</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#1d4ed8', marginTop: 4 }}>
                  HR CHỦ ĐỘNG
                </div>
                <div style={{ fontSize: 11.5, color: '#3b82f6', marginTop: 2 }}>
                  Chỉ được gửi mail trong khoảng từ ngày {String(cfmStartDay).padStart(2, '0')} đến ngày {String(cfmEndDay).padStart(2, '0')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════
          TAB: MẪU EMAIL
          ════════════════════════════════════════════════════════ */}
      {tab === 'mail' && (
        <div style={{
          display: 'flex', flexDirection: 'column',
          border: '1px solid #e5e7eb', borderRadius: 10,
          background: '#fff', overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            padding: '14px 20px', borderBottom: '1px solid #e5e7eb', flexShrink: 0,
            display: 'flex', alignItems: 'center', gap: 12,
          }}>
            <div style={{ flex: 1 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Cấu hình EmailJS (dịch vụ gửi mail)</h3>
              <div style={{ fontSize: 12.5, color: '#6b7280', marginTop: 2 }}>
                Thay thế SMTP — gửi qua tài khoản Gmail/Outlook của bạn
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                className="btn btn-primary btn-sm"
                disabled={ejsSaving}
                onClick={async () => {
                  setEjsSaving(true); setEjsMsg('');
                  try {
                    await saveEmailjsConfig({
                      service_id: ejsServiceId,
                      template_id: ejsTemplateId,
                      public_key: ejsPublicKey,
                    });
                    setEjsMsg('Đã lưu!');
                  } catch (e) {
                    setEjsMsg('Lỗi: ' + e.message);
                  } finally { setEjsSaving(false); }
                }}
              >
                {ejsSaving ? 'Đang lưu...' : 'Lưu EmailJS'}
              </button>
              {ejsMsg && (
                <span style={{ fontSize: 12.5, fontWeight: 600, color: ejsMsg.startsWith('Lỗi') ? '#dc2626' : '#16a34a' }}>
                  {ejsMsg}
                </span>
              )}
            </div>
          </div>

          <div style={{ padding: '16px 20px' }}>
            {/* EmailJS guide */}
            <div style={{
              padding: '10px 14px', marginBottom: 14, borderRadius: 8,
              background: '#fefce8', border: '1px solid #fde68a', fontSize: 12.5, color: '#92400e',
            }}>
              <strong>Cách lấy thông tin:</strong> Đăng nhập{' '}
              <strong>emailjs.com</strong> → Email Services (lấy Service ID) →
              Email Templates (tạo template, lấy Template ID) →
              Account → API Keys (lấy Public Key).
              <br />
              <strong>Biến trong template EmailJS:</strong>{' '}
              <code>{'{{to_email}}'}</code>, <code>{'{{employee_name}}'}</code>,{' '}
              <code>{'{{month}}'}</code>, <code>{'{{year}}'}</code>,{' '}
              <code>{'{{gross}}'}</code>, <code>{'{{net}}'}</code>,{' '}
              <code>{'{{view_url}}'}</code>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', width: 100, flexShrink: 0 }}>
                  Service ID
                </label>
                <input className="inp" value={ejsServiceId}
                  onChange={(e) => { setEjsServiceId(e.target.value); setEjsMsg(''); }}
                  placeholder="service_xxxxxxx" style={{ flex: 1 }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', width: 100, flexShrink: 0 }}>
                  Template ID
                </label>
                <input className="inp" value={ejsTemplateId}
                  onChange={(e) => { setEjsTemplateId(e.target.value); setEjsMsg(''); }}
                  placeholder="template_xxxxxxx" style={{ flex: 1 }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', width: 100, flexShrink: 0 }}>
                  Public Key
                </label>
                <input className="inp" value={ejsPublicKey}
                  onChange={(e) => { setEjsPublicKey(e.target.value); setEjsMsg(''); }}
                  placeholder="xxxxxxxxxxxxxxxxxxxx" style={{ flex: 1 }} />
              </div>
            </div>
          </div>
        </div>
      )}

      {showCfmModal && (
        <Modal onClose={() => setShowCfmModal(false)}>
          <div style={{ padding: '18px 22px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>Cấu hình hạn chốt &amp; phản hồi phiếu lương</h3>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>Thiết lập khoảng ngày nhân viên xác nhận phiếu lương hàng tháng</div>
            </div>
            <button type="button" className="icon-btn" onClick={() => setShowCfmModal(false)}
              style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: '#F1F5F9', cursor: 'pointer' }}>✕</button>
          </div>
          <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Ngày bắt đầu gửi mail</label>
                <select value={cfmStartDay} onChange={(e) => { setCfmStartDay(Number(e.target.value)); setCfmMsg(''); }}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, background: '#FFFFFF' }}>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>Ngày {String(d).padStart(2, '0')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#334155', marginBottom: 5 }}>Ngày cuối gửi phiếu</label>
                <select value={cfmEndDay} onChange={(e) => { setCfmEndDay(Number(e.target.value)); setCfmMsg(''); }}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 10, border: '1px solid #CBD5E1', fontSize: 13.5, background: '#FFFFFF' }}>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>Ngày {String(d).padStart(2, '0')}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 12, padding: '10px 14px', fontSize: 12.5, color: '#166534' }}>
              Gửi phiếu từ ngày {cfmStartDay} đến ngày {cfmEndDay}. Mỗi người có {cfmDays} ngày sau khi gửi thành công để xác nhận hoặc báo sai.
            </div>
            {cfmMsg && <div style={{ fontSize: 12.5, color: '#059669', fontWeight: 600 }}>{cfmMsg}</div>}
          </div>
          <div style={{ padding: '14px 22px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button type="button" className="btn" onClick={() => setShowCfmModal(false)}>Đóng</button>
            <button type="button" className="btn btn-primary" disabled={cfmSaving} onClick={async () => {
              setCfmSaving(true); setCfmMsg('');
              try {
                await saveConfirmConfig({ confirm_start_day: cfmStartDay, confirm_end_day: cfmEndDay, confirm_period_days: cfmDays, auto_send_mail: cfmAutoMail });
                setCfmMsg('Đã lưu cấu hình hạn chốt lương!');
              } catch (e) { setCfmMsg(e.message || 'Lỗi lưu cấu hình'); }
              finally { setCfmSaving(false); }
            }}>
              {cfmSaving ? 'Đang lưu...' : 'Lưu cấu hình'}
            </button>
          </div>
        </Modal>
      )}

      {/* ── Modals ── */}
      {ruleForm && (
        <SalaryRuleForm
          item={ruleForm === 'new' ? null : ruleForm}
          structureId={null}
          nextSequence={rules ? Math.max(...rules.map((r) => r.sequence || 0), 0) + 10 : 10}
          onClose={() => setRuleForm(null)}
          onSaved={() => { setRuleForm(null); loadRules(); }}
        />
      )}
    </div>
  );
}
