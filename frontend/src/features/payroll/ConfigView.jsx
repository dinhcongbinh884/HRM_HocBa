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
import './Period.css';

const TYPE_LABEL = { fixed: 'Số tiền cố định', formula: 'Công thức tính toán', lookup: 'Tra bảng biểu / Định mức' };
const TYPE_SHORT = { fixed: 'Cố định', formula: 'Công thức', lookup: 'Tra bảng', code: 'Mã Python' };
const isDayRule = (r) => /ngay|so_cong|cong_/i.test(r.code || '') || /^(số )?ngày|ngày công|công chuẩn/i.test(r.name || '');
/* Giá trị hiển thị của 1 thành phần lương: text + kind (money|day|code|missing) */
const ruleValue = (r) => {
  if (r.amount_type === 'fixed') {
    if (r.amount_fixed == null || r.amount_fixed === '') return { text: 'Chưa cấu hình', kind: 'missing' };
    const n = Number(r.amount_fixed);
    return isDayRule(r) ? { text: `${n.toLocaleString('vi-VN')} ngày`, kind: 'day' } : { text: `${n.toLocaleString('vi-VN')} đ`, kind: 'money' };
  }
  if (r.amount_type === 'code') return r.amount_python_compute || r.amount_formula ? { text: r.amount_python_compute || r.amount_formula, kind: 'code' } : { text: 'Chưa có mã tính', kind: 'missing' };
  if (r.amount_type === 'formula') return r.amount_formula ? { text: r.amount_formula, kind: 'code' } : { text: 'Chưa có công thức', kind: 'missing' };
  if (r.amount_type === 'lookup') return (r.lookup_source && r.lookup_field) ? { text: `${r.lookup_source}.${r.lookup_field}`, kind: 'code' } : { text: 'Chưa chọn nguồn tra', kind: 'missing' };
  return { text: 'Chưa cấu hình', kind: 'missing' };
};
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
        const rulePages = Math.max(1, Math.ceil(rules.length / RULE_PAGE_SIZE));
        const curRulePage = Math.min(rulePage, rulePages);
        const pageStart = (curRulePage - 1) * RULE_PAGE_SIZE;

        const valCell = (r) => {
          const v = ruleValue(r);
          return (
            <td className="r">
              <span className={'pc-val is-' + v.kind} title={v.text}>{v.text}</span>
            </td>
          );
        };
        const actCell = (r) => (
          <td className="pc-act">
            <button type="button" className="pc-ic" title="Sửa" onClick={() => setRuleForm(r)}><Icon name="edit" size={15} /></button>
            <button type="button" className="pc-ic is-danger" title="Xoá" onClick={() => delRule(r)} disabled={ruleBusy === r.id}><Icon name="trash" size={15} /></button>
          </td>
        );

        return (
          <div className="pp" style={{ paddingBottom: 24 }}>
            <div className="pp-banner">
              <div className="pp-banner-left">
                <span className="pp-banner-icon is-ok">ƒ</span>
                <div>
                  <div className="pp-banner-title">Chính sách lương &amp; Công thức tính lương</div>
                  <div className="pp-banner-sub">
                    {rules.length} thành phần · {incomeRules.length} thu nhập &amp; phụ cấp · {dedRules.length} bảo hiểm, thuế &amp; khấu trừ
                  </div>
                </div>
              </div>
              <div className="pp-banner-actions">
                <button type="button" className="pp-main" onClick={() => setRuleForm('new')}>+ Thêm thành phần</button>
              </div>
            </div>

            <div className="pc-summary">
              <div className="pc-sum-card is-emerald">
                <div className="pc-sum-k">Công thức thực lĩnh (Salary Rules Engine)</div>
                <code className="pc-code">{netFormula}</code>
              </div>
              <button type="button" className="pc-sum-card" onClick={() => setTab('confirm')}>
                <div className="pc-sum-k">Hạn xác nhận phiếu lương</div>
                <div className="pc-sum-v">
                  Gửi phiếu ngày {String(cfmStartDay).padStart(2, '0')}–{String(cfmEndDay).padStart(2, '0')} · phản hồi trong {cfmDays} ngày
                </div>
                <span className="pp-text-link">Sửa hạn xác nhận →</span>
              </button>
            </div>

            <div className="pp-card">
              <div className="pp-card-head">
                <div>
                  <h3>Thành phần lương theo thứ tự tính ({rules.length})</h3>
                  <div className="pc-sub">Kéo thả dòng hoặc bấm mũi tên để đổi thứ tự hệ thống tính</div>
                </div>
              </div>
              {rules.length === 0 ? (
                <div style={{ padding: 28 }}><EmptyState>Chưa có thành phần lương.</EmptyState></div>
              ) : (
                <table className="pc-tbl is-order">
                  <colgroup><col style={{ width: 110 }} /><col style={{ width: '26%' }} /><col style={{ width: 120 }} /><col style={{ width: 120 }} /><col /><col style={{ width: 96 }} /></colgroup>
                  <thead><tr><th>Thứ tự</th><th>Thành phần</th><th>Nhóm</th><th>Loại tính</th><th className="r">Giá trị / Công thức</th><th className="pc-act">Thao tác</th></tr></thead>
                  <tbody>
                    {rules.slice(pageStart, pageStart + RULE_PAGE_SIZE).map((r, relIdx) => {
                      const i = pageStart + relIdx;
                      return (
                        <tr key={r.id} draggable
                          onDragStart={() => onDragStart(i)} onDragOver={(e) => onDragOver(e, i)}
                          onDragEnd={onDragEnd} onDrop={() => onDrop(i)}
                          className={dragOver === i ? 'is-drop' : ''}>
                          <td>
                            <div className="pc-order">
                              <span className="pc-grip">⋮⋮</span>
                              <button type="button" className="pc-ic" title="Lên" onClick={() => move(i, -1)} disabled={i === 0}><Icon name="arrowUp" size={13} /></button>
                              <button type="button" className="pc-ic" title="Xuống" onClick={() => move(i, 1)} disabled={i === rules.length - 1}><Icon name="arrowDown" size={13} /></button>
                              <span className="pc-num">{i + 1}</span>
                            </div>
                          </td>
                          <td><b className="pc-clip" title={r.name}>{r.name}</b><small className="pc-mono">{r.code}</small></td>
                          <td>{r.code === 'thuc_lanh' || r.code === 'tong_thu_nhap' ? <span className="pc-grp is-sum">Tổng hợp</span> : isDedRule(r) ? <span className="pc-grp is-ded">Khấu trừ</span> : <span className="pc-grp is-inc">Thu nhập</span>}</td>
                          <td><span className={'pc-type is-' + r.amount_type}>{TYPE_SHORT[r.amount_type] || r.amount_type}</span></td>
                          {valCell(r)}
                          {actCell(r)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              <PaginationBar page={curRulePage} pageSize={RULE_PAGE_SIZE} total={rules.length} onChange={setRulePage} unit="thành phần" />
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
      {tab === 'confirm' && (() => {
        const bad = cfmEndDay < cfmStartDay;
        const save = async () => {
          setCfmMsg('');
          if (bad) { setCfmMsg('Lỗi: Ngày cuối gửi phiếu không được nhỏ hơn ngày bắt đầu.'); return; }
          if (!await uiConfirm(`Lưu hạn xác nhận: gửi phiếu ngày ${cfmStartDay}–${cfmEndDay}, phản hồi trong ${cfmDays} ngày?`)) return;
          setCfmSaving(true);
          try {
            await saveConfirmConfig({ confirm_start_day: cfmStartDay, confirm_end_day: cfmEndDay, confirm_period_days: cfmDays, auto_send_mail: cfmAutoMail });
            setCfmMsg('Đã lưu cấu hình hạn xác nhận.');
          } catch (e) { setCfmMsg('Lỗi: ' + e.message); }
          finally { setCfmSaving(false); }
        };
        const dayOpts = (n) => Array.from({ length: n }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Ngày {String(d).padStart(2, '0')}</option>);
        return (
          <div className="pp" style={{ paddingBottom: 24 }}>
            <div className="pp-banner">
              <div className="pp-banner-left">
                <span className="pp-banner-icon is-ok">⏰</span>
                <div>
                  <div className="pp-banner-title">Hạn xác nhận phiếu lương</div>
                  <div className="pp-banner-sub">Khoảng ngày HR được gửi phiếu và thời hạn nhân sự phản hồi</div>
                </div>
              </div>
              <div className="pp-banner-actions">
                {cfmMsg && <span className={'pc-msg' + (cfmMsg.startsWith('Lỗi') ? ' is-err' : '')}>{cfmMsg}</span>}
                <button type="button" className="pp-main" disabled={cfmSaving || bad} onClick={save}>{cfmSaving ? 'Đang lưu…' : 'Lưu cấu hình'}</button>
              </div>
            </div>

            <div className="pc-two">
              <div className="pp-card">
                <div className="pp-card-head"><h3>Thiết lập</h3></div>
                <div className="pc-form">
                  <div className="pc-field">
                    <div><b>Ngày bắt đầu gửi phiếu</b><small>Từ ngày này HR mới bấm được "Gửi mail" phiếu lương</small></div>
                    <select className="pc-input" value={cfmStartDay} onChange={(e) => { setCfmStartDay(Number(e.target.value)); setCfmMsg(''); }}>{dayOpts(28)}</select>
                  </div>
                  <div className="pc-field">
                    <div><b>Ngày cuối gửi phiếu</b><small>Sau ngày này không gửi phiếu mới trong tháng</small></div>
                    <select className={'pc-input' + (bad ? ' is-err' : '')} value={cfmEndDay} onChange={(e) => { setCfmEndDay(Number(e.target.value)); setCfmMsg(''); }}>{dayOpts(31)}</select>
                  </div>
                  <div className="pc-field">
                    <div><b>Số ngày phản hồi</b><small>Tính từ lúc gửi phiếu thành công cho từng người (1–90)</small></div>
                    <input className="pc-input" type="number" min="1" max="90" value={cfmDays}
                      onChange={(e) => { setCfmDays(Math.max(1, Math.min(90, Math.floor(+e.target.value || 1)))); setCfmMsg(''); }} />
                  </div>
                  {bad && <div className="pp-alert-red">Ngày cuối ({cfmEndDay}) phải lớn hơn hoặc bằng ngày bắt đầu ({cfmStartDay}).</div>}
                </div>
              </div>

              <div className="pp-card">
                <div className="pp-card-head"><h3>Tóm tắt quy trình</h3></div>
                <div className="pc-form">
                  <div className="al-box is-emerald">
                    <div className="al-box-k">Khoảng gửi phiếu</div>
                    <div className="pc-big">Ngày {String(cfmStartDay).padStart(2, '0')} → {String(cfmEndDay).padStart(2, '0')} hàng tháng</div>
                  </div>
                  <ol className="pc-steps">
                    <li>HR chủ động bấm <b>Gửi mail</b> phiếu lương trong khoảng ngày trên.</li>
                    <li>Mỗi người có <b>{cfmDays} ngày</b> để xác nhận hoặc báo sai sót.</li>
                    <li>Hết hạn, hệ thống chỉ tự xác nhận phiếu đã gửi thành công, chưa phản hồi và <b>không có khiếu nại</b>.</li>
                    <li>Thay đổi áp dụng cho các lần gửi tiếp theo.</li>
                  </ol>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ════════════════════════════════════════════════════════
          TAB: MẪU EMAIL
          ════════════════════════════════════════════════════════ */}
      {tab === 'mail' && (() => {
        const save = async () => {
          setEjsMsg('');
          if (!ejsServiceId.trim() || !ejsTemplateId.trim() || !ejsPublicKey.trim()) { setEjsMsg('Lỗi: Vui lòng nhập đủ 3 trường.'); return; }
          setEjsSaving(true);
          try {
            await saveEmailjsConfig({ service_id: ejsServiceId, template_id: ejsTemplateId, public_key: ejsPublicKey });
            setEjsMsg('Đã lưu cấu hình EmailJS.');
          } catch (e) { setEjsMsg('Lỗi: ' + e.message); }
          finally { setEjsSaving(false); }
        };
        const field = (label, val, set, ph) => (
          <div className="pc-field">
            <div><b>{label}</b></div>
            <input className="pc-input is-wide" value={val} placeholder={ph} onChange={(e) => { set(e.target.value); setEjsMsg(''); }} />
          </div>
        );
        return (
          <div className="pp" style={{ paddingBottom: 24 }}>
            <div className="pp-banner">
              <div className="pp-banner-left">
                <span className="pp-banner-icon is-ok">✉</span>
                <div>
                  <div className="pp-banner-title">Mẫu email phiếu lương (EmailJS)</div>
                  <div className="pp-banner-sub">Gửi phiếu lương qua tài khoản Gmail/Outlook thay cho SMTP</div>
                </div>
              </div>
              <div className="pp-banner-actions">
                {ejsMsg && <span className={'pc-msg' + (ejsMsg.startsWith('Lỗi') ? ' is-err' : '')}>{ejsMsg}</span>}
                <button type="button" className="pp-main" disabled={ejsSaving} onClick={save}>{ejsSaving ? 'Đang lưu…' : 'Lưu EmailJS'}</button>
              </div>
            </div>
            <div className="pc-two">
              <div className="pp-card">
                <div className="pp-card-head"><h3>Thông tin kết nối</h3></div>
                <div className="pc-form">
                  {field('Service ID', ejsServiceId, setEjsServiceId, 'service_xxxxxxx')}
                  {field('Template ID', ejsTemplateId, setEjsTemplateId, 'template_xxxxxxx')}
                  {field('Public Key', ejsPublicKey, setEjsPublicKey, 'xxxxxxxxxxxxxxxxxxxx')}
                </div>
              </div>
              <div className="pp-card">
                <div className="pp-card-head"><h3>Hướng dẫn</h3></div>
                <div className="pc-form">
                  <ol className="pc-steps">
                    <li>Đăng nhập <b>emailjs.com</b> → Email Services → lấy <b>Service ID</b>.</li>
                    <li>Email Templates → tạo mẫu → lấy <b>Template ID</b>.</li>
                    <li>Account → API Keys → lấy <b>Public Key</b>.</li>
                  </ol>
                  <div className="al-box">
                    <div className="al-box-k">Biến dùng trong mẫu</div>
                    <div className="pc-vars">
                      {['to_email', 'employee_name', 'month', 'year', 'gross', 'net', 'view_url'].map((v) => <code key={v}>{`{{${v}}}`}</code>)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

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
