import { enrich } from './period.js';

const columns = Object.entries({
  luong_co_ban: 'Lương cơ bản', cong: 'Công đi làm', ngay_nghi: 'Nghỉ hưởng lương',
  nctt: 'Công tính lương', xang_xe: 'Xăng xe', role_allowance: 'Phụ cấp',
  bonus_extra: 'Thưởng', tong_thu_nhap: 'Tổng thu nhập', thuc_lanh: 'Thực lĩnh',
}).map(([code,name]) => ({ code, name }));

export function samplePeriod(month, year, stage) {
  const draft = stage === 'draft';
  const prefix = year + '-' + String(month).padStart(2, '0');
  const employees = ['Nguyễn Minh An','Lê Ngọc Hà','Trần Minh Tú','Vũ Anh Quân','Hoàng Thảo Vy','Phạm Văn Nam']
    .map((name, i) => {
      const negative = draft && i === 0;
      const missing = draft && i === 1;
      const gross = negative ? 0 : 9000000 + i * 1000000;
      const days = negative ? 0 : 22;
      return enrich({
        name, id: i + 1, code: 'MẪU-0' + (i + 1),
        department: ['Vận hành','Đào tạo','Kinh doanh'][i % 3],
        job_title: ['Chuyên viên','Giảng viên','Tư vấn viên'][i % 3],
        pay_type: ['Hành chính','Giảng viên','Cộng tác viên'][i % 3],
        payslip_id: -(i + 1), computed: !missing, email_sent: !draft || i > 2,
        employee_confirm: draft && i < 4 ? 'pending' : 'confirmed',
        confirm_deadline: draft && i === 3 ? prefix + '-28 10:00:00' : null,
        work_email: 'demo@example.invalid',
        amounts: missing ? {} : {
          luong_co_ban: negative ? 10000000 : gross - 1000000,
          nctt: days, cong: days, ngay_nghi: 0, xang_xe: negative ? 1000000 : 0,
          role_allowance: negative ? 0 : 500000, bonus_extra: negative ? 0 : 500000,
          tong_thu_nhap: gross, thuc_lanh: negative ? -2702500 : gross - 850000,
        },
      });
    });
  return { stage, locked: true, standard_days: 22, columns, employees,
    cutoff: prefix + '-' + new Date(year, month, 0).getDate() };
}
