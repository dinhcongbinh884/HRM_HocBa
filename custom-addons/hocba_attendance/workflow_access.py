"""Permissions for attendance/payroll only. Exact titles from Cơ cấu phòng ban.xlsx."""
import unicodedata

LEADS = {
    'trưởng bộ phận công nghệ',
    'trưởng bộ phận design',
    'trưởng bộ phận digital',
    'trưởng bộ phận hành chính',
    'trưởng bộ phận kinh doanh',
    'trưởng bộ phận mkt',
    'trưởng bộ phận nhân sự',
    'trưởng bộ phận phát triển khách hàng doanh nghiệp',
    'trưởng bộ phận r&d',
    'trưởng bộ phận social',
    'trưởng bộ phận tuyển dụng',
    'trưởng bộ phận vận hành',
    'trưởng bộ phận đào tạo',
    'trưởng nhóm kinh doanh',
    'trưởng nhóm quản lý học viên',
    'trưởng nhóm vận hành',
    'trưởng nhóm đào tạo',
    'trưởng phòng kinh doanh',
    'trưởng phòng marketing',
    'trưởng phòng mkt',
    'trưởng phòng nhân sự',
    'trưởng phòng r&d',
    'trưởng phòng vh&sp',
    'trưởng phòng vận hành đào tạo',
    'kế toán trưởng',
}


def key(value):
    return ' '.join(unicodedata.normalize('NFC', value or '').casefold().split())


def permissions(env, employee=None):
    emp = (env.user.employee_id if employee is None else employee).sudo()
    valid = bool(emp and emp.active and emp.company_id == env.company and emp.user_id and emp.user_id.active)
    if employee is None and valid:
        valid = emp.user_id.id == env.uid
    title = key(emp.job_id.name) if valid else ''
    departments = set()
    dept = emp.department_id if valid else None
    visited=set()
    while dept and dept.id not in visited and dept.company_id in (env.company,env['res.company']):
        visited.add(dept.id)
        departments.add(key(dept.name))
        dept=dept.parent_id
    personnel = bool(departments & {'nhân sự','phòng nhân sự'})
    finance = bool(departments & {'kế toán','phòng kế toán'})
    director = personnel and title=='trưởng phòng nhân sự'
    hr = director or (personnel and title in {'chuyên viên hành chính nhân sự','nhân viên hành chính nhân sự',
                                               'chuyên viên hcns','nhân viên hcns'})
    academic = bool(departments & {'phòng vận hành đào tạo','vận hành đào tạo','vh&sp','phòng vh&sp'}) and title in {
        'chuyên viên giáo vụ','nhân viên giáo vụ'}
    chief = finance and title=='kế toán trưởng'
    accountant = finance and title in {'nhân viên kế toán','chuyên viên kế toán'}
    scope = 'company' if hr else 'teachers' if academic else 'team' if title in LEADS else 'self'
    return dict(title=emp.job_id.name if title else '', attendance=scope,
                personal=bool(valid and not emp.x_is_role_account), lock=director,
                send_confirm=hr,
                payroll='prepare' if director else 'approve' if chief else 'transfer' if accountant else 'self')


def attendance_domain(env):
    access=permissions(env)
    emp=env.user.employee_id
    base=[('company_id','=',env.company.id),('x_is_role_account','=',False)]
    if access['attendance']=='company':
        return base
    employees=env['hr.employee'].sudo().with_context(active_test=False)
    if access['attendance']=='teachers':
        return base+[('id','in',employees.search(base+['|',('x_employee_type_id.code','=','teacher'),
                                                        ('job_id.name','=ilike','Giáo viên')]).ids)]
    if access['attendance']=='team':
        departments=env['hr.department'].sudo().search([('manager_id','=',emp.id),('company_id','in',[False,env.company.id])])
        ids=employees.search(base+['|',('parent_id','=',emp.id),('department_id','child_of',departments.ids)]).ids if departments else employees.search(base+[('parent_id','=',emp.id)]).ids
        return base+[('id','in',ids)]
    return base+[('id','=',emp.id if access['personal'] else -1)]


def attendance_manager(env):
    return permissions(env)['attendance']!='self'


def in_scope(env, employee):
    return bool(employee and attendance_manager(env) and env['hr.employee'].sudo().with_context(active_test=False).search_count(
        [('id','=',employee.id)]+attendance_domain(env),limit=1))


def payroll_allowed(mode,method,step=None):
    if method=='review_period':
        return step in {'approve','return'} if mode=='approve' else mode=='prepare' and step in {'submit','close','return'}
    if method in {'generate_bank_file','seed_salary_history'}:
        return False
    if method in {'list_bank_files','transfer_list'}:
        return mode in {'transfer','approve'}
    if method in {'create_transfer_file','mark_bank_file_uploaded'}:
        return mode=='transfer'
    if method=='mark_bank_file_confirmed':
        return mode=='approve'
    if method=='list_bank_formats':
        return mode in {'transfer','prepare'}
    if method in {'employee_payroll_summary','salary_history','compute_status'}:
        return mode in {'prepare','approve'}
    return mode=='prepare'
