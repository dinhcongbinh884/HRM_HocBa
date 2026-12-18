import './month-flow.css';

export function openMonthView(onNavigate, view, tab) {
  localStorage.setItem(view === 'payroll' ? 'hocba_payroll_tab' : 'hocba_att_tab', tab);
  onNavigate(view);
  window.dispatchEvent(new CustomEvent('hocba:subtab', { detail: { view, tab } }));
}

export function MonthFlow({items, active, select, action, label}) {
  return <nav className="month-flow" aria-label={label}>
    {items.map(([key,name]) => <button key={key} type="button"
      aria-current={active === key ? 'page' : undefined}
      onClick={() => select(key)}>{name}</button>)}
    {action && <div>{action}</div>}
  </nav>;
}
