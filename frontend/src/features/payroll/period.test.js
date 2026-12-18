import test from 'node:test';
import assert from 'node:assert/strict';
import { enrich, fmt, blockers, deadline } from './period.js';

const period = { locked: true };
const slip = { payslip_id: 1, computed: true, employee_confirm: 'confirmed',
  email_sent: true, amounts: { thuc_lanh: 0, tong_thu_nhap: 200000 } };
const row = enrich(slip);
test('Phiếu đủ, thực lĩnh 0 khác với thiếu tiền thực lĩnh', () => {
  assert.equal(blockers([row],period), '');
  assert.equal(row.amounts.deductions, 200000);
  assert.equal(enrich({...slip, amounts:{}}).status,'incomplete');
  assert.equal(enrich({}).status,'missing');
});
test('Khóa công, phiếu trùng, chưa gửi và khiếu nại đều được kiểm tra', () => {
  assert.ok(blockers([row],{}));
  assert.ok(blockers([row],{...period,duplicate:true}));
  for (const change of [{email_sent:false},{employee_confirm:'pending'},{employee_confirm:'rejected'}]) {
    assert.ok(blockers([enrich({...slip,...change})],period));
  }
});
test('Không bù trừ phiếu âm với phiếu dương để trình duyệt', () => {
  const negative = enrich({...slip,amounts:{thuc_lanh:-2702500,nctt:0,xang_xe:1000000}});
  assert.equal(negative.issues.length,2);
  assert.ok(blockers([negative,{...row,net:5000000}],period));
  assert.equal(fmt(negative.net),'-2.702.500');
  assert.equal(fmt(130500000),'130.500.000');
});
test('0 công có phụ cấp chỉ cảnh báo, không tự sửa tiền', () => {
  const e=enrich({...slip,amounts:{...slip.amounts,nctt:0,xang_xe:1000000}});
  assert.equal(e.issues.length,1);
  assert.equal(e.amounts.xang_xe,1000000);
});
test('Hạn phản hồi theo giờ Việt Nam', () => {
  assert.match(deadline('2026-12-18 18:30:00'),/19.12.2026/);
  assert.equal(deadline(null),'');
});
