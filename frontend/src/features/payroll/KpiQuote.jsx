import {useState} from 'react';
import { uiConfirm } from '../../utils/dialog';

const labels = {revenue:'Doanh thu (đ)',ratio:'Chi phí quảng cáo / doanh thu (%)',target:'Chỉ tiêu',actual:'Đã tuyển',size:'Số người',students:'Học viên'};
const roles = {
  sale:['Sale','revenue'],lead_sale:['Lead Sale','revenue','size','target'],
  ops:['Vận hành','revenue','students'],hcns:['HCNS','target','actual'],
  digital:['Digital','revenue','ratio'],lead_mkt:['Lead Marketing','revenue','ratio'],content:['Content','revenue','ratio']
};
export default function KpiQuote({emp,onDone}){
  const [args,change]=useState(emp.commission?.args || {role:'sale'});
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  function edit(next){change(next);setResult(null);setError('')}
  async function run(apply){
    if(apply&&!(await uiConfirm('Thay KPI cũ và tính lại phiếu của '+emp.name+'?')))return;
    setBusy(true);setError('');
    try {
      const response=await fetch('/hocba-hrm/api/payroll/kpi-quote',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({slip_id:emp.payslip_id,args,apply,expected:result})});
      const data=await response.json();
      if(!response.ok || !data.success)throw new Error(data.error||'Chưa tính được KPI.');
      if(apply)onDone();else setResult(data.data);
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <details style={{marginBlock:10,padding:12,background:'#f5f7ff',borderRadius:10}}>
    <summary style={{cursor:'pointer',fontWeight:600}}>KPI và hoa hồng · {emp.commission ? emp.commission.amount.toLocaleString('vi-VN')+' đ':'Chưa nhập'}</summary>
    <fieldset disabled={busy} style={{border:0,padding:0,display:'flex',flexWrap:'wrap',alignItems:'end',gap:10,marginTop:10}}>
      <select className="sel" aria-label="Nhóm KPI" value={args.role} onChange={e=>edit({role:e.target.value})}>{Object.entries(roles).map(([key,[label]])=><option key={key} value={key}>{label}</option>)}</select>
      {roles[args.role].slice(1).map(k=><label key={k}>{k==='revenue' && args.role==='lead_mkt'?'Doanh thu nhóm, trừ cá nhân Lead (đ)':labels[k]}
        <input className="sel" style={{display:'block',width:155}} type="number" min="0" step="any" value={args[k]??''} onChange={e=>edit({...args,[k]:e.target.value})}/></label>)}
      <button type="button" className="btn" onClick={()=>run(false)}>Tính thử</button>
      {result && <><b>{result.level} · {result.amount.toLocaleString('vi-VN')} đ</b><button type="button" className="btn btn-primary" onClick={()=>run(true)}>Áp dụng và tính lại</button></>}
    </fieldset>{error && <p role="alert" style={{color:'#b42318'}}>{error}</p>}
  </details>
}
