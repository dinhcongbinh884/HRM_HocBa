#!/usr/bin/env python3
"""
Seed rich mock data for Attendance & Payroll screens on Neon DB (neondb)
to test all flows, statuses/states, and pagination.

Idempotent-friendly: skips duplicates where unique constraints exist (e.g., period month/year,
sale level_code, cms_session_id) and creates plenty of records across all states.
"""
import base64
from datetime import date, datetime, timedelta


def run(env):
    employees = env['hr.employee'].search([('active', '=', True)], limit=60)
    if not employees:
        print("ERROR: No active employees found!")
        return

    print(f"Found {len(employees)} active employees for mock seeding.")

    # =========================================================================
    # 1. LỊCH CA & OT: hocba.work_shift, hocba.shift.attendance, hocba.teaching.attendance
    # =========================================================================
    WorkShift = env['hocba.work_shift']
    ShiftAtt = env['hocba.shift.attendance']
    TeachAtt = env['hocba.teaching.attendance']

    shift_states = ['pending', 'approved', 'rejected']
    shift_types = ['ot', 'ctv']
    ot_levels = ['100', '150', '300']

    created_shifts = []
    base_dt = datetime(2026, 12, 1, 8, 0, 0)
    for i in range(36):
        emp = employees[i % len(employees)]
        st = shift_states[i % len(shift_states)]
        stype = shift_types[i % len(shift_types)]
        ot_lvl = ot_levels[i % len(ot_levels)]
        start_dt = base_dt + timedelta(days=(i % 25), hours=(i % 4) * 2)
        end_dt = start_dt + timedelta(hours=3)
        vals = {
            'employee_id': emp.id,
            'start': start_dt,
            'end': end_dt,
            'shift_type': stype,
            'ot_level': ot_lvl,
            'state': st,
        }
        if 'note' in WorkShift._fields:
            vals['note'] = f'[MOCK] Ca {stype.upper()} OT {ot_lvl}% #{i+1}'
        try:
            with env.cr.savepoint():
                rec = WorkShift.create(vals)
                created_shifts.append(rec)
        except Exception as e:
            print(f"  skip work_shift #{i+1}: {e}")

    print(f"Created {len(created_shifts)} hocba.work_shift records.")

    # Shift attendance (30+ records)
    all_shifts = WorkShift.search([], limit=60)
    sa_created = 0
    for idx, sh in enumerate(all_shifts[:35]):
        if ShiftAtt.search_count([('shift_id', '=', sh.id)]) > 0:
            continue
        vals = {'shift_id': sh.id}
        if 'check_in' in ShiftAtt._fields and sh.start:
            vals['check_in'] = sh.start + timedelta(minutes=(idx % 15))
        if 'check_out' in ShiftAtt._fields and sh.end:
            vals['check_out'] = sh.end + timedelta(minutes=(idx % 10))
        try:
            with env.cr.savepoint():
                ShiftAtt.create(vals)
                sa_created += 1
        except Exception as e:
            print(f"  skip shift_attendance #{idx+1}: {e}")
    print(f"Created {sa_created} hocba.shift.attendance records.")

    # Teaching attendance (25+ records)
    ta_created = 0
    for i in range(30):
        sess_id = f'MOCK-CMS-202612-{i+1:03d}'
        if TeachAtt.search_count([('cms_session_id', '=', sess_id)]) > 0:
            continue
        emp = employees[i % len(employees)]
        vals = {
            'cms_session_id': sess_id,
            'employee_id': emp.id,
        }
        if 'class_name' in TeachAtt._fields:
            vals['class_name'] = f'HSK{(i % 6) + 1}-K{20 + i}'
        if 'session_date' in TeachAtt._fields:
            vals['session_date'] = date(2026, 12, (i % 28) + 1)
        if 'hours' in TeachAtt._fields:
            vals['hours'] = 1.5 + (i % 3) * 0.5
        if 'check_in' in TeachAtt._fields:
            vals['check_in'] = datetime(2026, 12, (i % 28) + 1, 18, 0, 0)
        if 'check_out' in TeachAtt._fields:
            vals['check_out'] = datetime(2026, 12, (i % 28) + 1, 20, 0, 0)
        try:
            with env.cr.savepoint():
                TeachAtt.create(vals)
                ta_created += 1
        except Exception as e:
            print(f"  skip teaching_attendance #{i+1}: {e}")
    print(f"Created {ta_created} hocba.teaching.attendance records.")

    # =========================================================================
    # 2. ĐƠN TỪ & GIẢI TRÌNH: hocba.attendance.request
    # =========================================================================
    AttReq = env['hocba.attendance.request']
    req_states = ['pending', 'approved', 'rejected']
    reasons = [
        'Quên chấm công vào sáng do họp gấp với khách hàng',
        'Đi công tác ngoài văn phòng gặp đối tác',
        'Lỗi thiết bị chấm công không nhận diện khuôn mặt',
        'Đi muộn 15 phút do kẹt xe tuyến Nguyễn Trãi',
        'Về sớm 30 phút có xin phép trưởng phòng',
        'Giải trình công tác tuyển sinh cuối tuần',
    ]
    req_created = 0
    for i in range(36):
        emp = employees[i % len(employees)]
        st = req_states[i % len(req_states)]
        rdate = date(2026, 12, (i % 28) + 1)
        vals = {
            'employee_id': emp.id,
            'request_date': rdate,
            'reason': f'[MOCK #{i+1}] {reasons[i % len(reasons)]}',
            'state': st,
        }
        try:
            with env.cr.savepoint():
                AttReq.create(vals)
                req_created += 1
        except Exception as e:
            print(f"  skip attendance_request #{i+1}: {e}")
    print(f"Created {req_created} hocba.attendance.request records.")

    # =========================================================================
    # 3. XÁC NHẬN & KHÓA CÔNG: hb.attendance.period & hb.attendance.confirmation
    # =========================================================================
    AttPeriod = env['hb.attendance.period']
    AttConf = env['hb.attendance.confirmation']

    # Create 15 periods across 2025 & 2026 covering draft, confirming, locked
    period_specs = [
        (2025, 1, 'locked'), (2025, 2, 'locked'), (2025, 3, 'locked'),
        (2025, 4, 'locked'), (2025, 5, 'locked'), (2025, 6, 'locked'),
        (2025, 7, 'locked'), (2025, 8, 'locked'), (2025, 9, 'locked'),
        (2025, 10, 'locked'), (2025, 11, 'confirming'), (2025, 12, 'confirming'),
        (2026, 1, 'locked'), (2026, 2, 'confirming'), (2026, 3, 'draft'),
        (2026, 4, 'draft'), (2026, 5, 'confirming'), (2026, 12, 'confirming'),
    ]
    created_periods = []
    for yr, mo, st in period_specs:
        existing = AttPeriod.search([('year', '=', yr), ('month', '=', mo)], limit=1)
        if existing:
            created_periods.append(existing)
            continue
        try:
            with env.cr.savepoint():
                p = AttPeriod.create({'year': yr, 'month': mo, 'state': st})
                created_periods.append(p)
        except Exception as e:
            print(f"  skip period {mo}/{yr}: {e}")
    print(f"Ensured {len(created_periods)} hb.attendance.period records (draft/confirming/locked).")

    # Add confirmations with ALL 4 states (pending, confirmed, disputed, auto_confirmed)
    # on a confirming period
    confirming_period = AttPeriod.search([('state', '=', 'confirming')], limit=1)
    conf_created = 0
    if confirming_period:
        conf_states = ['pending', 'confirmed', 'disputed', 'auto_confirmed']
        work_groups = ['office', 'teacher', 'hybrid']
        for idx, emp in enumerate(employees[:40]):
            if AttConf.search_count([('period_id', '=', confirming_period.id), ('employee_id', '=', emp.id)]) > 0:
                continue
            st = conf_states[idx % len(conf_states)]
            vals = {
                'period_id': confirming_period.id,
                'employee_id': emp.id,
                'state': st,
            }
            if 'work_group' in AttConf._fields:
                vals['work_group'] = work_groups[idx % len(work_groups)]
            if 'dispute_reason' in AttConf._fields and st == 'disputed':
                vals['dispute_reason'] = f'[MOCK] Khiếu nại thiếu 1.0 công ngày {(idx % 20) + 1}'
            try:
                with env.cr.savepoint():
                    AttConf.create(vals)
                    conf_created += 1
            except Exception as e:
                print(f"  skip confirmation #{idx+1}: {e}")
    print(f"Created {conf_created} hb.attendance.confirmation records (including disputed).")

    # =========================================================================
    # 4. KỲ TÍNH LƯƠNG: hb.payslip.run
    # =========================================================================
    PayslipRun = env['hb.payslip.run']
    run_states = ['draft', 'verify', 'close']
    compute_statuses = ['idle', 'completed', 'failed', 'processing']
    runs_created = []
    for i in range(20):
        mo = (i % 12) + 1
        yr = 2025 if i < 12 else 2026
        name = f'[MOCK] Kỳ lương T{mo:02d}/{yr} #{i+1}'
        if PayslipRun.search_count([('name', '=', name)]) > 0:
            continue
        d_start = date(yr, mo, 1)
        d_end = date(yr, mo, 28)
        vals = {
            'name': name,
            'date_start': d_start,
            'date_end': d_end,
            'state': run_states[i % len(run_states)],
        }
        if 'compute_status' in PayslipRun._fields:
            vals['compute_status'] = compute_statuses[i % len(compute_statuses)]
        try:
            with env.cr.savepoint():
                r = PayslipRun.create(vals)
                runs_created.append(r)
        except Exception as e:
            print(f"  skip payslip.run #{i+1}: {e}")
    print(f"Created {len(runs_created)} hb.payslip.run records.")

    # =========================================================================
    # 5. LỊCH SỬ LƯƠNG: hb.payslip (ensure ALL states including cancel & verify + x_employee_confirm)
    # =========================================================================
    Payslip = env['hb.payslip']
    slip_states = ['draft', 'verify', 'done', 'cancel']
    confirm_states = ['pending', 'confirmed', 'rejected']
    sample_run = PayslipRun.search([], limit=1)
    slips_created = 0
    for i in range(32):
        emp = employees[i % len(employees)]
        st = slip_states[i % len(slip_states)]
        c_st = confirm_states[i % len(confirm_states)]
        vals = {
            'employee_id': emp.id,
            'date_from': date(2026, 11, 1),
            'date_to': date(2026, 11, 30),
            'state': st,
        }
        if 'name' in Payslip._fields:
            vals['name'] = f'[MOCK] Phiếu lương T11/2026 - {emp.name} #{i+1}'
        if sample_run and 'payslip_run_id' in Payslip._fields:
            vals['payslip_run_id'] = sample_run.id
        if 'x_employee_confirm' in Payslip._fields:
            vals['x_employee_confirm'] = c_st
        try:
            with env.cr.savepoint():
                Payslip.create(vals)
                slips_created += 1
        except Exception as e:
            print(f"  skip payslip #{i+1}: {e}")
    print(f"Created {slips_created} hb.payslip records (draft/verify/done/cancel).")

    # =========================================================================
    # 6. FILE CHI LƯƠNG BANK: hb.bank.file
    # =========================================================================
    BankFile = env['hb.bank.file']
    BankFormat = env['hb.bank.format']
    bank_formats = BankFormat.search([], limit=5)
    all_runs = PayslipRun.search([], limit=25)
    bf_states = ['generated', 'uploaded', 'confirmed']
    bf_created = 0
    sample_csv = base64.b64encode(b"STT,HoTen,SoTK,SoTien\n1,Nguyen Van A,1903000111222,15000000\n")
    for i in range(24):
        st = bf_states[i % len(bf_states)]
        vals = {'state': st}
        if 'name' in BankFile._fields:
            vals['name'] = f'[MOCK] File chi lương Bank #{i+1:02d} ({st})'
        if 'batch_id' in BankFile._fields and all_runs:
            vals['batch_id'] = all_runs[i % len(all_runs)].id
        if 'payment_date' in BankFile._fields:
            vals['payment_date'] = date(2026, (i % 12) + 1, 5)
        if 'bank_format_id' in BankFile._fields and bank_formats:
            vals['bank_format_id'] = bank_formats[i % len(bank_formats)].id
        if 'file_name' in BankFile._fields:
            vals['file_name'] = f'chi_luong_mock_{i+1:02d}.csv'
        if 'file_data' in BankFile._fields:
            vals['file_data'] = sample_csv
        if 'total_amount' in BankFile._fields:
            vals['total_amount'] = 120_000_000 + i * 5_500_000
        if 'employee_count' in BankFile._fields:
            vals['employee_count'] = 15 + (i % 20)
        try:
            with env.cr.savepoint():
                BankFile.create(vals)
                bf_created += 1
        except Exception as e:
            print(f"  skip bank.file #{i+1}: {e}")
    print(f"Created {bf_created} hb.bank.file records (generated/uploaded/confirmed).")

    # =========================================================================
    # 7. CẤU HÌNH LƯƠNG: role allowance, sale level, teacher rate, salary override
    # =========================================================================
    RoleAllowance = env['hb.role.allowance.config']
    a_types = ['responsibility', 'holiday_bonus', 'position_allowance', 'other']
    ra_created = 0
    for i in range(20):
        at = a_types[i % len(a_types)]
        name = f'[MOCK] Phụ cấp {at} #{i+1:02d}'
        if RoleAllowance.search_count([('name', '=', name)]) > 0:
            continue
        vals = {
            'name': name,
            'allowance_type': at,
            'amount': 500_000 + (i % 10) * 250_000,
        }
        try:
            with env.cr.savepoint():
                RoleAllowance.create(vals)
                ra_created += 1
        except Exception as e:
            print(f"  skip role.allowance #{i+1}: {e}")
    print(f"Created {ra_created} hb.role.allowance.config records.")

    SaleLevel = env['hb.sale.salary.level']
    sl_created = 0
    for i in range(1, 16):
        code = f'MOCK_L{i:02d}'
        if SaleLevel.search_count([('level_code', '=', code)]) > 0:
            continue
        vals = {
            'level_code': code,
            'name': f'[MOCK] Sale Level {i:02d}',
            'kpi_target': 50_000_000 + i * 15_000_000,
            'base_wage': 7_000_000 + i * 1_000_000,
        }
        try:
            with env.cr.savepoint():
                SaleLevel.create(vals)
                sl_created += 1
        except Exception as e:
            print(f"  skip sale.salary.level #{i}: {e}")
    print(f"Created {sl_created} hb.sale.salary.level records.")

    TeacherRate = env['hb.teacher.rate.table']
    course_levels = ['hsk_0_2', 'hsk_3', 'hsk_4', 'hsk_5', 'hsk_6', 'gt_basic', 'office_chinese', 'business_chinese', 'logistics_chinese']
    role_types = ['main_teacher', 'ta', 'native_teacher']
    pay_modes = ['class', 'hour']
    tr_created = 0
    for i in range(15):
        vals = {
            'course_level': course_levels[i % len(course_levels)],
            'role_type': role_types[i % len(role_types)],
            'pay_mode': pay_modes[i % len(pay_modes)],
            'rate_amount': 250_000 + (i % 8) * 50_000,
        }
        try:
            with env.cr.savepoint():
                TeacherRate.create(vals)
                tr_created += 1
        except Exception as e:
            # likely unique constraint on (course_level, role_type, pay_mode)
            pass
    print(f"Created {tr_created} hb.teacher.rate.table records.")

    SalOverride = env['hb.employee.salary.override']
    struct_modes = ['office', 'teacher_class', 'teacher_hour', 'hybrid']
    pit_modes = ['progressive', 'flat_10', 'exempt_08']
    so_created = 0
    for i in range(24):
        emp = employees[i % len(employees)]
        vals = {
            'employee_id': emp.id,
            'effective_date': date(2026, (i % 12) + 1, 1),
            'structure_mode': struct_modes[i % len(struct_modes)],
            'pit_mode': pit_modes[i % len(pit_modes)],
        }
        try:
            with env.cr.savepoint():
                SalOverride.create(vals)
                so_created += 1
        except Exception as e:
            print(f"  skip salary.override #{i+1}: {e}")
    print(f"Created {so_created} hb.employee.salary.override records.")

    env.cr.commit()
    print("=== COMMITTED ALL MOCK DATA SUCCESSFULLY ===")


if __name__ == '__main__':
    run(env)  # noqa: F821
