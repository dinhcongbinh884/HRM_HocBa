import { useState, useEffect } from 'react';
import BatchList from './BatchList';
import BankFile from './BankFile';
import ConfigView from './ConfigView';
import SalaryHistory from './SalaryHistory';
import MyPayslipsView from './MyPayslipsView';
import FlexibleSalaryConfig from './FlexibleSalaryConfig';

const TABS = [
  ['batches', 'Kỳ tính lương'],
  ['flexible', 'Lương linh hoạt & 9 khóa học'],
  ['history', 'Lịch sử lương'],
  ['bank', 'File chi lương Bank'],
  ['config', 'Cấu hình lương'],
];

export default function Payroll({ search, me }) {
  const params = new URLSearchParams(window.location.search);
  const payslipIdFromUrl = params.get('payslip_id');

  const [tab, setTab] = useState(() => localStorage.getItem('hocba_payroll_tab') || 'batches');

  useEffect(() => {
    const h = (e) => {
      if (e.detail?.view === 'payroll' && e.detail?.tab) setTab(e.detail.tab);
    };
    window.addEventListener('hocba:subtab', h);
    return () => window.removeEventListener('hocba:subtab', h);
  }, []);

  const select = (id) => { setTab(id); localStorage.setItem('hocba_payroll_tab', id); };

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
      <div className="tabs" style={{ marginTop: 0, marginBottom: 10, flexShrink: 0 }}>
        {TABS.map(([id, l]) => (
          <button key={id} className={'tab' + (tab === id ? ' active' : '')} onClick={() => select(id)}>{l}</button>
        ))}
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: (tab === 'batches' || tab === 'history') ? 'hidden' : 'auto' }}>
        {tab === 'batches' && <BatchList search={search} />}
        {tab === 'flexible' && <FlexibleSalaryConfig />}
        {tab === 'history' && <SalaryHistory />}
        {tab === 'bank' && <BankFile />}
        {tab === 'config' && <ConfigView />}
      </div>
    </div>
  );
}
