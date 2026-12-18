export const defaultCodes = ['nctt', 'luong_co_ban', 'role_allowance', 'bonus_extra', 'tong_thu_nhap', 'deductions'];
export const labels = {
  cong: 'Công đi làm', ngay_nghi: 'Nghỉ hưởng lương', nctt: 'Công tính lương',
  role_allowance: 'Phụ cấp theo vai trò', deductions: 'Chênh lệch thu nhập và thực lĩnh',
};
export const stages = {
  draft: 'Nháp', reconcile: 'Đối soát', verify: 'Chờ duyệt', approved: 'Đã duyệt', close: 'Đã khóa',
  paid: 'Đã chi trả', mixed: 'Nhiều trạng thái',
};
export function enrich(e) {
  const amounts = { ...e.amounts };
  const net = amounts.thuc_lanh;
  const ready = !!e.computed && Number.isFinite(net);
  if (ready && Number.isFinite(amounts.tong_thu_nhap)) amounts.deductions = amounts.tong_thu_nhap - net;
  const status = !e.payslip_id ? 'missing' : !ready ? 'incomplete'
    : e.employee_confirm === 'rejected' ? 'rejected'
    : e.employee_confirm === 'confirmed' ? (e.auto_confirm ? 'auto_confirmed' : 'confirmed')
    : e.email_sent ? 'pending_sent' : 'pending_unsent';
  const issues = [];
  if (e.personal_allowance > 0 && amounts.role_allowance !== e.personal_allowance)
    issues.push('Đối chiếu phụ cấp riêng ' + fmt(e.personal_allowance) + ' đ');
  if (!ready) issues.push(e.payslip_id ? 'Thiếu kết quả tính' : 'Chưa có phiếu');
  if (ready && net < 0) issues.push('Thực lĩnh âm');
  if (amounts.nctt === 0 && ['xang_xe', 'an_ca', 'role_allowance', 'dien_thoai'].some(k => amounts[k] > 0))
    issues.push('0 công, kiểm tra phụ cấp');
  if (status === 'rejected') issues.push(e.employee_feedback || 'Có khiếu nại');
  if (e.warning) issues.push(e.warning);
  if (!e.work_email && !e.email_sent) issues.push('Thiếu email');
  return { ...e, amounts, ready, status, issues, net };
}
export function blockers(rows, data) {
  if (!data.locked) return 'Cần khóa bảng công trước khi tính lương.';
  if (data.compute_error) return 'Có lỗi tính lương. Kiểm tra và tính lại trước khi trình duyệt.';
  if (data.duplicate) return 'Có phiếu trùng nhân viên. Hãy đối chiếu trước khi chốt.';
  if (!rows.length) return 'Chưa có nhân viên đủ điều kiện trong kỳ.';
  if (rows.some(e => !e.ready)) return 'Cần tính đủ phiếu lương cho cả kỳ.';
  if (rows.some(e => e.net < 0)) return 'Có phiếu âm. Kiểm tra công, phụ cấp và các khoản khấu trừ.';
  if (rows.some(e => e.status === 'rejected')) return 'Cần xử lý khiếu nại trước khi trình duyệt.';
  if (rows.some(e => !e.email_sent || e.employee_confirm !== 'confirmed')) return 'Cần gửi và xác nhận đầy đủ phiếu lương.';
  return '';
}
export const fmt = v => Number.isFinite(v) ? v.toLocaleString('vi-VN') : '—';
export const deadline = v => v ? new Date(v.replace(' ', 'T') + 'Z').toLocaleString('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
}) : '';
