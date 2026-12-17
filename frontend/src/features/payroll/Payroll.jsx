import { useState, useEffect } from 'react';
import BatchList from './BatchList';
import BankFile from './BankFile';
import ConfigView from './ConfigView';
import SalaryHistory from './SalaryHistory';
import MyPayslipsView from './MyPayslipsView';

export default function Payroll({ search, me }) {
  const params = new URLSearchParams(window.location.search);
  const payslipIdFromUrl = params.get('payslip_id');

  const [tab, setTab] = useState(() => {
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

  // Regular employees (teachers/staff) see their own payslips view
  if (me && !me.canManage) {
    return <MyPayslipsView targetSlipId={payslipIdFromUrl} />;
  }

  return (
    <div className="content fade-in" style={{
      display: 'flex', flexDirection: 'column',
      height: 'calc(100vh - var(--topbar-h, 64px))',
      paddingTop: 10, paddingBottom: 0, overflow: 'hidden',
    }}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: (tab === 'batches' || tab === 'history') ? 'hidden' : 'auto' }}>
        {tab === 'batches' && <BatchList search={search} />}
        {tab === 'history' && <SalaryHistory />}
        {tab === 'bank' && <BankFile />}
        {['flexible', 'sale_levels', 'role_allowances', 'rules', 'confirm', 'bank_config', 'mail'].includes(tab) && <ConfigView key={tab} initialTab={tab === 'bank_config' ? 'banks' : tab} />}
      </div>
    </div>
  );
}
