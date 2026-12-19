/* Shell: Sidebar + Topbar — file CHUNG, sửa phải qua review (quy ước §2) */
import { useState, useEffect } from 'react';
import Icon from '../components/Icon';
import NotificationBell from '../components/NotificationBell';
import ChangePasswordForm from '../components/ChangePasswordForm';
import brandLogo from '../assets/hocba-logo-official.png';

/* Nav theo vai trò (họp #2 — tách tài khoản quản lý ↔ cá nhân).
   need 'manage' = chỉ Admin/HR/Quản lý/Giáo vụ; không gắn need = mọi nhân viên.
   need 'self'   = ẩn với MỌI tài khoản vai trò quản lý (Admin/HR/Giáo vụ/Trưởng phòng)
   — phần cá nhân của họ đi theo luồng nhân viên ở tài khoản riêng; chỉ nhân viên
   thường mới thấy "Hồ sơ của tôi". */
const NAV = [
  { sec: 'Tổng quan', items: [
    { id: 'dashboard', label: 'Tổng quan', icon: 'grid', need: 'manage' },
  ]},
  { sec: 'Quản lý Công & Lương', need: 'workflows', items: [
    { id: 'attendance', label: 'Chấm công', icon: 'clock', need: 'attendanceManage' },
    { id: 'payroll', label: 'Bảng lương', icon: 'wallet', need: 'payrollManage' },
    { id: 'attendanceConfig', label: 'Cấu hình chấm công', icon: 'settings', need: 'lock' },
    { id: 'timeoff', label: 'Nghỉ phép', icon: 'calendar', need: 'manage' },
  ]},
  { sec: 'Tuyển dụng & Vòng đời NV', need: 'manage', items: [
    { id: 'recruitment', label: 'Tuyển dụng', icon: 'briefcase', need: 'manage' },
    { id: 'onboarding', label: 'Nhận việc', icon: 'checkCircle', need: 'manage' },
    { id: 'employees', label: 'Nhân viên', icon: 'users', need: 'manage' },
    { id: 'offboarding', label: 'Nghỉ việc', icon: 'logout', need: 'manage' },
  ]},
  { sec: 'Phát triển & Dịch vụ HR', need: 'manage', items: [
    { id: 'reviews', label: 'Đánh giá', icon: 'star', need: 'manage' },
    { id: 'career', label: 'Lộ trình sự nghiệp', icon: 'trend', need: 'manage' },
    { id: 'service', label: 'Yêu cầu dịch vụ', icon: 'mail', need: 'manage' },
  ]},
  { sec: 'Tổ chức & Tài chính', need: 'manage', items: [
    { id: 'departments', label: 'Phòng ban', icon: 'building', need: 'hr' },
    { id: 'accounts', label: 'Tài khoản', icon: 'idcard', need: 'hr' },
    { id: 'finance', label: 'Dòng tiền', icon: 'wallet', need: 'finance' },
  ]},
  // Mọi màn cấu hình quy trình gom về đây (need section 'hrm' để HR Manager vẫn
  // thấy Cấu hình nhận việc; từng item tự chặn theo vai trò).
  { sec: 'Hệ thống', need: 'hrm', items: [
    { id: 'onboarding-config', label: 'Cấu hình nhận việc', icon: 'settings', need: 'hrm' },
    { id: 'recruitment-config', label: 'Cấu hình tuyển dụng', icon: 'settings', need: 'hrm' },
    // Bộ câu hỏi/trọng số/ngưỡng của đánh giá định kỳ — sửa là ảnh hưởng cả
    // trung tâm nên chỉ HR Manager/Admin, trưởng phòng & giáo vụ không thấy.
    { id: 'reviewsConfig', label: 'Cấu hình đánh giá', icon: 'settings', need: 'hrm' },
    { id: 'timeoffConfig', label: 'Cấu hình nghỉ phép', icon: 'settings', need: 'admin' },

  ]},
  { sec: 'Cá nhân', need: 'personalAny', items: [
    { id: 'myAttendance', label: 'Chấm công của tôi', icon: 'clock', need: 'personalManage' },
    { id: 'attendance', label: 'Chấm công', icon: 'clock', need: 'attendanceSelf' },
    { id: 'payroll', label: 'Phiếu lương của tôi', icon: 'wallet', need: 'payrollSelf' },
    // Nghỉ phép cá nhân của nhân viên/Trưởng phòng. Tài khoản vai trò thuần
    // (Admin/HR/Giáo vụ) thấy Nghỉ phép ở mục Quản lý nhân sự (need:manage);
    // component TimeOff tự bổ sung tab Chờ duyệt/Đơn đã duyệt theo data.isOfficer.
    { id: 'timeoff', label: 'Nghỉ phép', icon: 'calendar', need: 'self' },
    // Gửi yêu cầu/góp ý (kể cả ẩn danh) tới HR hoặc trưởng phòng.
    { id: 'service', label: 'Yêu cầu & Góp ý', icon: 'mail', need: 'self' },
    { id: 'offboarding', label: 'Nghỉ việc', icon: 'logout', need: 'self' },

    { id: 'profile', label: 'Hồ sơ của tôi', icon: 'user', need: 'self' },
    // Cùng view 'career', tự ghim vào bản thân — khách muốn nhân viên xem
    // được "họ được đánh giá như thế nào, thăng tiến như thế nào" (08:13).
    { id: 'career', label: 'Lộ trình của tôi', icon: 'trend', need: 'self' },
  ]},
];

/* Tài khoản vai trò quản lý (không gắn với cá nhân): Admin/HR/Giáo vụ/Trưởng phòng
   → ẩn 'Hồ sơ của tôi' (họp #2: HR cấp phòng ban cũng phải tách, dùng tài khoản
   cá nhân riêng). */
const isRoleAccount = (me) => !!(me && (me.isAdmin || me.isHrManager || me.isHrUser || me.isGiaovu || me.isManager));

const allow = (need, me) => {
  if (need === 'manage') return !!(me && me.canManage);
  if (need==='workflows') return true;
  if (need==='attendance') return !me?.workflow ? !!me?.hasEmployee : (me.workflow.personal || me.workflow.attendance!=='self');
  if (need==='attendanceManage') return !!(me?.workflow && me.workflow.attendance && me.workflow.attendance !== 'self');
  if (need==='attendanceSelf') return !me?.workflow ? !!me?.hasEmployee : (me.workflow.personal && (!me.workflow.attendance || me.workflow.attendance === 'self'));
  if (need==='personalManage') return !!(me?.workflow?.personal && me?.workflow?.attendance && me.workflow.attendance !== 'self');
  if (need==='personalAny') return !isRoleAccount(me) || !!me?.workflow?.personal;
  if (need==='lock') return !!me?.workflow?.lock;
  if (need==='payroll') return !me?.workflow ? !!me?.hasEmployee : (me.workflow.personal || me.workflow.payroll!=='self');
  if (need==='payrollManage') return !!(me?.workflow && me.workflow.payroll && me.workflow.payroll !== 'self');
  if (need==='payrollSelf') return !me?.workflow ? !!me?.hasEmployee : (me.workflow.personal && (!me.workflow.payroll || me.workflow.payroll === 'self'));
  if (need === 'hr') return !!(me && (me.isHrUser || me.isHrManager || me.isAdmin));
  if (need === 'admin') return !!(me && me.isAdmin);
  if (need === 'hrm') return !!(me && (me.isHrManager || me.isAdmin));
  if (need === 'finance') return !!(me && (me.isFinance || me.isAdmin));
  if (need === 'self') return !isRoleAccount(me);
  return true;
};

/* Danh sách section/item user được thấy theo vai trò. */
export function visibleNav(me) {
  const w = me?.workflow;
  return NAV
    .filter((g) => allow(g.need, me))
    .map((g) => {
      const items = g.items
        .filter((it) => allow(it.need, me))
        .map((it) => it.id === 'payroll' && (w?.payroll || 'self') === 'self' ? { ...it, label: 'Phiếu lương của tôi' } : it);
      let sec = g.sec;
      if (g.sec === 'Quản lý Công & Lương') {
        if (w?.attendance === 'teachers') sec = 'Chấm công giảng viên';
        else if (!w?.payroll || w.payroll === 'self') sec = 'Quản lý Công & Phép';
      }
      return { ...g, sec, items };
    })
    .filter((g) => g.items.length);
}

/* Tập id view hợp lệ với vai trò hiện tại (để chặn truy cập view quản lý). */
export function allowedViews(me) {
  return new Set(visibleNav(me).flatMap((g) => g.items.map((it) => it.id)));
}

/* View mặc định: quản lý → dashboard; nhân viên thường → hồ sơ của tôi. */
export const defaultView = (me) => (me && me.canManage ? 'dashboard' : 'profile');

export const PAGE_META = {
  dashboard: { t: 'Tổng quan nhân sự', c: 'Tổng quan' },
  employees: { t: 'Nhân viên', c: 'Quản lý nhân sự / Hồ sơ' },
  onboarding: { t: 'Nhận việc', c: 'Quản lý nhân sự / Onboarding' },
  attendance: { t: 'Chấm công', c: 'Quản lý Công & Lương / Bảng công' },
  timeoff: { t: 'Nghỉ phép', c: 'Cá nhân / Nghỉ phép' },
  offboarding: { t: 'Nghỉ việc', c: 'Nhân sự / Offboarding' },
  payroll: { t: 'Bảng lương', c: 'Quản lý Công & Lương / Kỳ lương' },
  finance: { t: 'Tài chính — Dòng tiền', c: 'Tài chính / Quản lý dòng tiền' },
  reviews: { t: 'Đánh giá nhân viên', c: 'Quản lý nhân sự / Đánh giá định kỳ' },
  recruitment: { t: 'Tuyển dụng', c: 'Quản lý nhân sự / Recruitment' },
  accounts: { t: 'Tài khoản', c: 'Quản lý nhân sự / Tài khoản' },
  departments: { t: 'Phòng ban', c: 'Quản lý nhân sự / Phòng ban' },
  'onboarding-config': { t: 'Cấu hình nhận việc', c: 'Hệ thống / Cấu hình quy trình' },
  'recruitment-config': { t: 'Cấu hình tuyển dụng', c: 'Hệ thống / Cấu hình quy trình' },
  profile: { t: 'Hồ sơ của tôi', c: 'Cá nhân / Self-service' },
  // Crumb trung tính: view này ở CẢ 2 mục nav (quản lý + cá nhân).
  career: { t: 'Lộ trình sự nghiệp', c: 'Nhân sự / Thăng tiến & Đánh giá' },
  // Crumb trung tính: view này xuất hiện ở CẢ 2 mục nav (quản lý + cá nhân),
  // PAGE_META lại theo view nên "Cá nhân / Self-service" sẽ sai với HR.
  service: { t: 'Yêu cầu dịch vụ nhân sự', c: 'Nhân sự / Yêu cầu & Góp ý' },
  reviewsConfig: { t: 'Cấu hình đánh giá', c: 'Hệ thống / Đánh giá định kỳ' },
  timeoffConfig: { t: 'Cấu hình nghỉ phép', c: 'Hệ thống / Time Off' },
  attendanceConfig: { t: 'Cấu hình chấm công', c: 'Quản lý Công & Lương / Cấu hình' },
};

/* Đăng xuất phiên Odoo rồi quay lại SPA (SPA sẽ hiện màn đăng nhập).
   Dùng chung cho nút ở sidebar và ở topbar. */
async function logout() {
  try {
    await fetch('/web/session/destroy', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: {} }),
    });
  } catch { /* ignore */ }
  window.location.reload();
}

function menuSection(view, tab, isGiaovuOnly = false) {
  if (view === 'attendance') {
    if (isGiaovuOnly) return tab === 'ot_list' ? 'ot' : tab;
    return tab === 'ot_list' ? 'ot' : ['day','lock'].includes(tab) ? 'mgr' : tab;
  }
  if (view === 'payroll') return ['batches','review','history','bank','flexible'].includes(tab) ? tab : 'policy';
  return tab;
}

const SUB_NAV = {
  attendance: [
    ['mgr', 'Bảng chấm công'],
    ['ot', 'Lịch ca & OT'],
    ['requests', 'Đơn từ & Giải trình'],
  ],
  attendanceGiaovu: [
    ['mgr', 'Bảng công giảng viên'],
    ['day', 'Lịch dạy & Điểm danh'],
    ['requests', 'Đơn từ & Giải trình GV'],
    ['ot', 'Lịch ca & Công quy đổi'],
  ],
  attendanceTeam: [
    ['mgr', 'Bảng công phòng ban'],
    ['day', 'Chấm công ngày'],
    ['ot', 'Lịch ca & Duyệt OT'],
    ['requests', 'Đơn từ & Giải trình'],
  ],
  attendanceHcns: [
    ['mgr', 'Bảng công toàn công ty'],
    ['day', 'Chấm công ngày'],
    ['lock', 'Gửi & Đối soát công'],
    ['ot', 'Lịch ca & OT'],
    ['requests', 'Đơn từ & Giải trình'],
  ],
  attendanceTpns: [
    ['lock', 'Xác nhận & Khóa công'],
    ['mgr', 'Bảng công toàn công ty'],
    ['day', 'Chấm công ngày'],
    ['ot', 'Lịch ca & OT'],
    ['requests', 'Đơn từ & Giải trình'],
  ],
  attendanceSelf: [
    ['me', 'Chấm công của tôi'],
    ['history', 'Lịch sử chấm công'],
    ['requests', 'Đơn của tôi'],
    ['ot', 'Đăng ký làm thêm'],
  ],
  attendanceTeacher: [
    ['teaching', 'Công giảng dạy (CMS)'],
    ['history', 'Lịch sử giảng dạy'],
    ['requests', 'Đơn giải trình'],
  ],
  myAttendance: [
    ['me', 'Chấm công hôm nay'],
    ['history', 'Lịch sử của tôi'],
    ['mine', 'Đơn của tôi'],
  ],
  payroll: [
    ['batches', 'Kỳ tính lương'],
    ['flexible', 'Đơn giá & lương cá nhân'],
    ['policy', 'Chính sách lương'],
  ],
};

/* badges: { [viewId]: number } — số việc cần xử lý hiện cạnh tên mục menu
   (vd Nghỉ phép: số đơn chờ duyệt). 0 / thiếu key = không hiện. */
export function Sidebar({ view, setView, me, badges, collapsed }) {
  const groups = visibleNav(me);
  // Đổi mật khẩu đặt ở đây (không phải trong "Hồ sơ của tôi") vì tài khoản vai
  // trò quản lý — HR/Admin/Giáo vụ — không thấy màn hồ sơ cá nhân.
  const [pwOpen, setPwOpen] = useState(false);
  const [expanded, setExpanded] = useState({ attendance: true, payroll: false });
  const [subTab, setSubTab] = useState(() => {
    const savedPayrollTab = localStorage.getItem('hocba_payroll_tab') || 'batches';
    return {
      attendance: localStorage.getItem('hocba_att_tab') || (me?.workflow?.attendance === 'self' ? 'me' : 'mgr'),
      payroll: savedPayrollTab === 'config' ? 'flexible' : savedPayrollTab === 'banks' ? 'bank_config' : savedPayrollTab,
    };
  });

  useEffect(() => {
    const sync = ({detail}) => {
      if (!SUB_NAV[detail?.view]) return;
      setExpanded(prev => ({...prev, [detail.view]:true}));
      setSubTab(prev => ({...prev, [detail.view]:detail.tab}));
    };
    window.addEventListener('hocba:subtab', sync);
    return () => window.removeEventListener('hocba:subtab', sync);
  }, []);
  const toggleGroup = (id) => {
    if (view === id) {
      setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
    } else {
      setExpanded((prev) => ({ ...prev, [id]: true }));
      setView(id);
    }
  };

  const pickSub = (parentId, subId) => {
    const targetView = parentId === 'myAttendance' ? 'attendance' : parentId;
    setSubTab((prev) => ({ ...prev, [targetView]: subId }));
    if (targetView === 'attendance') localStorage.setItem('hocba_att_tab', subId);
    if (targetView === 'payroll') localStorage.setItem('hocba_payroll_tab', subId);
    setView(targetView);
    window.dispatchEvent(new CustomEvent('hocba:subtab', { detail: { view: targetView, tab: subId } }));
  };
  return (
    <>
    <aside className="sidebar">
      <div className="brand">
        {/* Logo mở website trung tâm ở tab mới (rel noopener: chặn tab đích
            đụng vào window.opener). */}
        <a className="brand-mark" href="https://hoc-ba.edu.vn/"
           target="_blank" rel="noopener noreferrer"
           title="Website Học Bá Education">
          <img src={brandLogo} alt="Học Bá" />
        </a>
        <div className="brand-text">
          <div className="brand-name">Học Bá <span style={{ color: 'var(--gold-500)' }}>HRM</span></div>
          <div className="brand-sub">Hệ thống Nhân sự</div>
        </div>
      </div>
      <nav className="nav">
        {groups.map((grp) => (
          <div key={grp.sec}>
            <div className="nav-label">{grp.sec}</div>
            {grp.items.map((it) => {
              const n = (badges && badges[it.id]) || 0;
              const w=me.workflow;
              const isGiaovuOnly = !!(w?.attendance === 'teachers' || (me?.isGiaovu && !me?.isAdmin && !me?.isHrManager));
              const isTeamOnly = w?.attendance === 'team';
              const isCompanyAtt = w?.attendance === 'company';
              const isTpns = isCompanyAtt && !!w?.lock;
              const isHcns = isCompanyAtt && !w?.lock;
              const hasDirectTabs = isGiaovuOnly || isTeamOnly || isCompanyAtt;
              const isTeacherSelf = !!(me?.isTeacher || (me?.name || '').toLowerCase().includes('giảng viên') || me?.login === 'giangvien@hocba.vn');
              const subs=it.id==='attendance'
                ? (w && w.attendance!=='self'
                  ? (isGiaovuOnly ? SUB_NAV.attendanceGiaovu : isTeamOnly ? SUB_NAV.attendanceTeam : isTpns ? SUB_NAV.attendanceTpns : isHcns ? SUB_NAV.attendanceHcns : SUB_NAV.attendance)
                  : (isTeacherSelf ? SUB_NAV.attendanceTeacher : SUB_NAV.attendanceSelf)) :
                it.id==='myAttendance' ? SUB_NAV.myAttendance :
                it.id==='payroll' && w?.payroll==='prepare'? SUB_NAV.payroll :
                it.id==='payroll' && w?.payroll==='approve' ? [['batches','Duyệt lương và chi trả']] :
                it.id==='payroll' && w?.payroll==='transfer'? [['bank','Lập file chi lương']] : [];
              const hasSubs = !collapsed && subs.length>0;
              const isOpen = hasSubs && !!expanded[it.id];
              return (
                <div key={it.id}>
                  <button
                    className={'nav-item' + (view === it.id ? ' active' : '')}
                    /* Thu gọn thì chữ bị ẩn → dựa vào tooltip để biết mục nào. */
                    title={collapsed ? it.label : undefined}
                    onClick={() => (hasSubs ? toggleGroup(it.id) : setView(it.id))}>
                    <Icon name={it.icon} size={19} className="ico" />
                    <span style={{ flex: 1, textAlign: 'left' }}>{it.label}</span>
                    {n > 0 && (
                      <span className="nav-badge" title={`${n} việc cần xử lý`}>
                        {n > 99 ? '99+' : n}
                      </span>
                    )}
                    {hasSubs && (
                      <span style={{ fontSize: 11, opacity: 0.65, marginLeft: 4 }}>
                        {isOpen ? '▾' : '▸'}
                      </span>
                    )}
                  </button>
                  {isOpen && (
                    <div className="nav-sub-list">
                      {subs.map(([sid, slabel]) => (
                        <button key={sid} type="button"
                          className={'nav-sub-item' + ((view === it.id || (it.id === 'myAttendance' && view === 'attendance')) && menuSection(it.id === 'myAttendance' ? 'attendance' : it.id, subTab[it.id === 'myAttendance' ? 'attendance' : it.id], hasDirectTabs) === sid ? ' active' : '')}
                          onClick={() => pickSub(it.id, sid)}>
                          {slabel}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className="org-card">
          <div className="dot"></div>
          <div className="org-text" style={{ flex: 1, minWidth: 0 }}>
            <div className="t" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {me ? me.name : 'Học Bá Education'}
            </div>
            <div className="s">{(me?.workflow?.title && ['attendance','payroll','attendanceConfig'].includes(view)) ? me.workflow.title : me ? me.roleLabel : '360 Giải Phóng'}</div>
          </div>
          {/* Nút đăng xuất đã dời lên topbar (góc phải) — ở đây chỉ còn thông tin
              tài khoản, tránh 2 nút cùng chức năng. Riêng Đổi mật khẩu vẫn ở
              đây: tài khoản vai trò quản lý không có màn "Hồ sơ của tôi". */}
          <button className="icon-btn" title="Đổi mật khẩu"
            onClick={() => setPwOpen(true)}>
            <Icon name="lock" size={18} />
          </button>
        </div>
      </div>
    </aside>
    {/* Modal PHẢI nằm ngoài <aside>: sidebar là position:sticky nên tạo
        stacking context riêng — để bên trong thì z-index:100 của .overlay chỉ
        có tác dụng trong phạm vi sidebar, và topbar (z:30) cùng nội dung trang
        vẫn đè lên modal. */}
    {pwOpen && <ChangePasswordForm onClose={() => setPwOpen(false)} />}
    </>
  );
}

export function Topbar({ view, onSearch, onOpenNotification, navCollapsed, onToggleNav }) {
  const m = PAGE_META[view] || { t: '', c: '' };
  return (
    <header className="topbar hb-topbar-v2">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button className="icon-btn nav-toggle"
          title={navCollapsed ? 'Mở thanh menu' : 'Thu gọn thanh menu'}
          aria-label={navCollapsed ? 'Mở thanh menu' : 'Thu gọn thanh menu'}
          aria-expanded={!navCollapsed}
          onClick={onToggleNav}>
          <Icon name="panel-left" size={19} />
        </button>
        <div className="hb-crumb-pill">
          <span className="hb-crumb-root">{m.c.split('/')[0]?.trim() || 'HRM'}</span>
          <span className="hb-crumb-sep">/</span>
          <span className="hb-crumb-cur">{m.t}</span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <NotificationBell onOpenNotification={onOpenNotification} />
        <button className="icon-btn" title="Đăng xuất" onClick={logout}>
          <Icon name="logout" size={19} />
        </button>
      </div>
    </header>
  );
}
