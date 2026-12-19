import { MonthFlow, openMonthView } from '../MonthFlow';
import { useState, useEffect } from 'react';
import BatchList from './BatchList';
import BankFile from './BankFile';
import ConfigView from './ConfigView';
import SalaryHistory from './SalaryHistory';
import MyPayslipsView from './MyPayslipsView';
import '../attendance/stitchEmployee.css';

const periodTabs = [['batches','Bảng lương'],['review','Theo dõi xác nhận'],['bank','Chi trả ngân hàng'],['history','Lịch sử lương']];
const policyTabs = [['rules','Thành phần lương'],['sale_levels','KPI và hoa hồng'],['role_allowances','Thưởng và phụ cấp'],
  ['confirm','Hạn xác nhận'],['mail','Mẫu email']];
export default function Payroll({ search, me, workMonth, setWorkMonth, onNavigate }) {
  const params = new URLSearchParams(window.location.search);
  const payslipIdFromUrl = params.get('payslip_id');

  const [selected, setTab] = useState(() => {
    const saved = localStorage.getItem('hocba_payroll_tab') || 'batches';
    if (saved === 'config') return 'flexible';
    if (saved === 'banks') return 'bank_config';
    return saved;
  });

  useEffect(() => {
    const h = (e) => {
      if (e.detail?.view === 'payroll' && e.detail?.tab) setTab(e.detail.tab);
    };
    window.addEventListener('hocba:subtab', h);
    return () => window.removeEventListener('hocba:subtab', h);
  }, []);

  const mode = me?.workflow?.payroll || 'self';
  const available = periodTabs.filter(([id])=>mode==='transfer'?id==='bank':mode==='prepare'?id!=='bank':mode==='approve');
  if(me?.workflow?.personal && mode!=='self') available.push(['mine','Phiếu lương của tôi']);
  const common = selected==='policy'?'rules':selected;
  const allowed=available.some(([id])=>id===common) || (mode==='prepare' && (common==='flexible'||policyTabs.some(([id])=>id===common)));
  const tab=allowed?common:available[0]?.[0];
  const isPeriod=available.some(([id])=>id===tab);
  const select = id => {
    localStorage.setItem('hocba_payroll_tab', id);
    window.dispatchEvent(new CustomEvent('hocba:subtab',{detail:{view:'payroll',tab:id}}));
  };
  const monthProps = {workMonth, setWorkMonth};
  // Regular employees (teachers/staff) see their own payslips view
  if (mode==='self' || (payslipIdFromUrl && me?.workflow?.personal)) {
    return <MyPayslipsView targetSlipId={payslipIdFromUrl} />;
  }

  return (
    <div className="content fade-in emp-stitch" style={{
      display: 'flex', flexDirection: 'column',
      height: 'calc(100vh - var(--topbar-h, 64px))',
      paddingTop: 18, paddingBottom: 0, overflow: 'hidden',
    }}>
      {!isPeriod && tab !== 'flexible' && <MonthFlow label="Chính sách lương" items={policyTabs} active={tab} select={select}/>}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: (tab === 'batches' || tab === 'review' || tab === 'history') ? 'hidden' : 'auto' }}>
        {['batches','review'].includes(tab) && (
          <BatchList
            mode={mode}
            key={tab}
            {...monthProps}
            reviewOnly={tab==='review'}
            search={search}
            onBank={()=>select('bank')}
            onOpenAttendance={me?.workflow?.attendance !== 'self' ? () => openMonthView(onNavigate, 'attendance', 'mgr') : null}
          />
        )}
        {tab==='mine' && <MyPayslipsView />}
        {tab === 'history' && <SalaryHistory {...monthProps} />}
        {tab === 'bank' && <BankFile mode={mode} {...monthProps} />}
        {['flexible', 'sale_levels', 'role_allowances', 'rules', 'confirm', 'bank_config', 'mail'].includes(tab) && <ConfigView key={tab} initialTab={tab === 'bank_config' ? 'banks' : tab} />}
      </div>
    </div>
  );
}
