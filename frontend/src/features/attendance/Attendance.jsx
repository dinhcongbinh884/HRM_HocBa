import './personalAttendance.css';
import RequestForm from './RequestForm';
import MyAttendanceReplies from './MyAttendanceReplies';
import { MonthFlow, openMonthView } from '../MonthFlow';
import './stitchEmployee.css';
/* Màn Chấm công — điều phối tab theo quyền (mẫu chuẩn: màn Nhân viên).
   Owner: Hoàng Anh. Spec: docs/superpowers/specs/2026-06-13-attendance-spa-screen-design.md */
import { useState, useEffect } from 'react';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';
import { fetchMyAttendance, fetchMyRequests, fetchPendingRequests, fetchAttendancePendingCount } from '../../api/attendance';
import { fetchRoles } from '../../api/employees';
import CheckInPanel from './CheckInPanel';
import AttendanceTable from './AttendanceTable';
import ManagerAttendanceBoard from './ManagerAttendanceBoard';
import ShiftCalendar from './ShiftCalendar';
import RequestList from './RequestList';
import ShiftAttendance from './ShiftAttendance';
import AttendanceHistory from './AttendanceHistory';
import TeachingSchedule from './TeachingSchedule';
import TeachingCalendar from './TeachingCalendar';
import OtTable from './OtTable';
import AttendanceLockView from './AttendanceLockView';
import GiaoVuDailyTeaching from './GiaoVuDailyTeaching';
import GiaoVuRequestsView from './GiaoVuRequestsView';
import GiaoVuShiftConversionView from './GiaoVuShiftConversionView';
import GiaoVuTeacherBoard from './GiaoVuTeacherBoard';
import TeamAttendanceBoard from './TeamAttendanceBoard';
import TeamDailyAttendance from './TeamDailyAttendance';
import TeamRequestsView from './TeamRequestsView';
import TeacherCmsView from './TeacherCmsView';

export default function Attendance({ search, onNavigate, onPendingCount, focus, workMonth, setWorkMonth, canPayroll }) {
  const [me, setMe] = useState(null);
  const [err, setErr] = useState(null);
  const [missing,setMissing]=useState(false);
  const [tab, setTab] = useState(null);
  const [reqs, setReqs] = useState({ rows: null, loading: false, error: null });

  // Listen to sidebar sub-menu selection
  useEffect(() => {
    const h = (e) => {
      if (e.detail?.view === 'attendance' && e.detail?.tab) {
        setTab(e.detail.tab);
        if (e.detail.tab === 'requests' && me?.canManage) loadReqs(true);
      }
    };
    window.addEventListener('hocba:subtab', h);
    return () => window.removeEventListener('hocba:subtab', h);
  }, [me?.canManage]);

  // Handle focus from notifications
  useEffect(() => {
    if (focus && focus.targetTab) {
      setTab(focus.targetTab);
      if (focus.targetTab === 'requests' && me?.canManage) {
        loadReqs(true);
      }
    }
  }, [focus, me?.canManage]);

  const refreshBadge = () => {
    if (onPendingCount) {
      fetchAttendancePendingCount().then(d => onPendingCount(d.count || 0)).catch(() => {});
    }
  };

  const loadReqs = (manager) => {
    setReqs({ rows: null, loading: true, error: null });
    const fn = manager ? fetchPendingRequests : fetchMyRequests;
    fn().then((d) => setReqs({ rows: d.rows, loading: false, error: null }))
      .catch((e) => setReqs({ rows: null, loading: false, error: e.message }));
    if (manager) refreshBadge();
  };

  const load = () => {
    setErr(null); setMe(null);
    // Tài khoản vai trò (HR/Admin/Giáo vụ) có thể KHÔNG gắn hồ sơ NV (tách tài khoản
    // quản lý ↔ cá nhân — họp #2). /api/attendance/me trả 400 'no_employee' cho các
    // tài khoản này, nên đọc cờ vai trò trước và chỉ gọi endpoint cá nhân khi có hồ sơ NV.
    fetchRoles().then((roles) => {
      const rights = roles.workflow || {personal:!!roles.hasEmployee,attendance:'self',lock:false};
      const info={canManage:!!rights && rights.attendance!=='self',hasEmployee:!!rights?.personal,rights};
      if (info.hasEmployee) return fetchMyAttendance().then(d=>setMe({...d,...info}));
      setMe(info);
    }).catch((e) => setErr(e.message));
  };
  useEffect(load, []);
  useEffect(() => {
    if (!me?.canManage || tab || focus?.targetTab) return;
    const saved = localStorage.getItem('hocba_att_tab');
    if (['mgr','day','issues','lock','requests','ot','ot_list'].includes(saved)) {
      setTab(saved);
      if (saved === 'requests') loadReqs(true);
    }
  }, [me?.canManage, tab, focus]);

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!me) return <LoadingState label="Đang tải dữ liệu chấm công…" />;
  // Không có hồ sơ NV và cũng không phải tài khoản quản lý → không có dữ liệu chấm công
  // cá nhân để hiển thị (tránh rơi vào tab cá nhân vốn cần employeeId).
  if (me.hasEmployee === false && !me.canManage)
    return <EmptyState>Tài khoản này chưa gắn hồ sơ nhân viên nên không có dữ liệu chấm công.</EmptyState>;

  const isManager = me.canManage;
  const isGiaovuOnly = !!(me.rights?.attendance === 'teachers' || (me.isGiaovu && !me.isAdmin && !me.isHrManager));
  const isTeamOnly = me.rights?.attendance === 'team';
  const isTeacher = !isManager && (!!me.isTeacher || (me.name || '').toLowerCase().includes('giảng viên') || me.login === 'giangvien@hocba.vn');
  const isCtv = !isManager && !me.isOfficial && !isTeacher;
  const tabs = isManager
    ? [['lock', 'Xác nhận & Khóa công (Bước 1)'], ['mgr', 'Bảng tổng hợp'], ['day', 'Chấm công ngày'], ['requests', 'Đơn từ & Giải trình'], ['ot', 'Lịch ca (OT/CTV)'], ['ot_list', 'Giờ làm và công quy đổi']]
    : isTeacher
      ? [['teaching', 'Công giảng dạy (CMS)'], ['history', 'Lịch sử giảng dạy'], ['requests', 'Đơn giải trình']]
      : isCtv
        ? [['shift', 'Chấm công của tôi'], ['history', 'Lịch sử chấm công'], ['requests', 'Đơn của tôi'], ['ot', 'Ca làm việc & đăng ký OT']]
        : [['me', 'Chấm công của tôi'], ['history', 'Lịch sử chấm công'], ['requests', 'Đơn của tôi'], ['ot', 'Đăng ký làm thêm']];
  const permitted = isManager ? ['mgr','day','issues','requests','ot','ot_list',...((me.rights.lock || me.rights.send_confirm || me.rights.attendance === 'company') ? ['lock'] : []),
    ...(me.hasEmployee?['me','shift','history','mine']:[])] : tabs.map(([id])=>id);
  const activeTab = permitted.includes(tab)?tab:permitted[0];

  const personalHome = !isManager && activeTab === tabs[0][0];
  const goTab = (id) => {
    if (id==='mine') loadReqs(false);
    if (isManager) {
      localStorage.setItem('hocba_att_tab', id);
      window.dispatchEvent(new CustomEvent('hocba:subtab', {detail:{view:'attendance',tab:id}}));
      return;
    }
    setTab(id);
    localStorage.setItem('hocba_att_tab', id);
    window.dispatchEvent(new CustomEvent('hocba:subtab', { detail: { view: 'attendance', tab: id } }));
    if (id === 'requests') loadReqs(isManager);
  };

  const SUB_TITLES = isGiaovuOnly ? {
    mgr: ['Bảng công giảng viên (Tổng hợp tháng)', 'Theo dõi tổng số buổi dạy, giờ dạy theo từng cấp độ lớp (HSK 0–2, HSK 3–4, HSK 5, Giao tiếp) và đối chiếu điểm danh từ CMS.'],
    day: ['Lịch dạy & Điểm danh theo ngày', 'Theo dõi trạng thái điểm danh của giảng viên theo từng ca học trong ngày hoặc tuần, kịp thời xử lý các buổi dạy bù / dạy thay.'],
    requests: ['Đơn từ & Giải trình giảng viên', 'Tiếp nhận và duyệt hoặc từ chối (kèm lý do) các đơn quên điểm danh, điều chỉnh buổi dạy, giải trình của giảng viên.'],
    ot: ['Lịch ca & Công quy đổi', 'Quản lý các buổi dạy bổ sung, ca trợ giảng và kiểm tra số giờ/buổi quy đổi trước khi bàn giao cho HCNS/TPNS khóa công cuối tháng.'],
    ot_list: ['Lịch ca & Công quy đổi', 'Đối chiếu giờ dạy bổ sung và công quy đổi của giảng viên / trợ giảng trong kỳ.'],
    issues: ['Buổi dạy cần kiểm tra', 'Các buổi dạy thiếu điểm danh hoặc cần đối chiếu lại với CMS.'],
    me: ['Chấm công của tôi', 'Theo dõi chấm công hàng ngày và xác nhận bảng công cuối tháng của bạn.'],
    history: ['Lịch sử chấm công của tôi', 'Tra cứu nhật ký chấm công cá nhân theo tháng hoặc khoảng ngày.'],
    mine: ['Đơn của tôi', 'Gửi và theo dõi trạng thái các đơn giải trình chấm công cá nhân.'],
  } : isTeamOnly ? {
    mgr: ['Bảng chấm công phòng ban (Tổng hợp tháng)', 'Theo dõi tình hình chuyên cần, ngày công thực tế, công OT đã duyệt và các trường hợp thiếu công/đi muộn của phòng ban.'],
    day: ['Chấm công ngày (Theo dõi trong ngày)', 'Nắm nhanh hôm nay trong phòng ai đã check-in đúng giờ, ai đi muộn, ai nghỉ phép hoặc chưa chấm công.'],
    ot: ['Lịch ca & Duyệt OT (Phòng ban)', 'Xếp ca làm việc (CTV/OT) và Duyệt hoặc Từ chối (kèm lý do) các yêu cầu đăng ký làm thêm giờ của nhân viên trong phòng.'],
    ot_list: ['Giờ làm và công quy đổi', 'Đối chiếu giờ tăng ca và giờ làm của nhân viên / CTV trong phòng ban.'],
    requests: ['Đơn từ & Giải trình (Phòng ban)', 'Tiếp nhận và Duyệt hoặc Từ chối (bắt buộc nhập lý do) các đơn quên chấm công, giải trình đi muộn/về sớm, WFH/công tác.'],
    issues: ['Công cần kiểm tra (Phòng ban)', 'Thiếu giờ vào, giờ ra hoặc thiếu công trong kỳ của nhân viên trong phòng.'],
    me: ['Chấm công của tôi', 'Theo dõi chấm công hàng ngày và xác nhận bảng công cuối tháng của bạn.'],
    history: ['Lịch sử chấm công của tôi', 'Tra cứu nhật ký chấm công cá nhân theo tháng hoặc khoảng ngày.'],
    mine: ['Đơn của tôi', 'Gửi và theo dõi trạng thái các đơn giải trình chấm công cá nhân.'],
  } : {
    lock: ['Xác nhận & khóa bảng công cuối tháng', 'Gửi bảng công, xử lý khiếu nại và khóa công tháng để mở kỳ tính lương.'],
    issues: ['Công cần kiểm tra','Thiếu giờ vào, giờ ra hoặc thiếu công trong kỳ'],
    mgr: ['Bảng chấm công tổng', 'Tổng hợp ngày công theo tháng hoặc khoảng ngày đã chọn'],
    day: ['Chấm công ngày', 'Theo dõi chi tiết lượt Check-in / Check-out trong ngày'],
    requests: ['Quản lý đơn từ & giải trình chấm công', 'Đối chiếu giờ đề xuất với giờ đã chấm trước khi duyệt.'],
    ot: ['Lịch ca & OT', 'Quản lý lịch ca CTV và đăng ký làm thêm giờ (OT)'],
    ot_list: ['Giờ làm và công quy đổi', 'Đối chiếu giờ tăng ca và giờ làm của cộng tác viên. Hệ số chỉ dùng để xem tại đây.'],
    me: ['Chấm công của tôi', 'Theo dõi chấm công hàng ngày và xác nhận bảng công cuối tháng của bạn.'],
    history: ['Lịch sử chấm công của tôi', 'Tra cứu nhật ký chấm công cá nhân theo tháng hoặc khoảng ngày.'],
    mine: ['Đơn của tôi', 'Gửi và theo dõi trạng thái các đơn giải trình chấm công cá nhân.'],
  };
  const [pageTitle, pageSub] = (isManager && SUB_TITLES[activeTab]) || ['Chấm công', 'Tự điểm danh bằng khuôn mặt & vị trí · dữ liệu trực tiếp từ Odoo'];
  const isPersonalTab = ['me', 'history', 'mine'].includes(activeTab);

  return (
    <div className="content fade-in personal-attendance emp-stitch">

      {isManager ? (
        <div className="page-head">
          <div>
            <h1>{pageTitle}</h1>
            <p>{pageSub}</p>
          </div>
          {activeTab === 'mgr' && !isGiaovuOnly && !isTeamOnly && me.rights?.attendance !== 'company' && (
            <div className="actions" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn btn-sm"
                onClick={() => window.dispatchEvent(new CustomEvent('hocba:export-att-csv'))}>
                Xuất Excel
              </button>
            </div>
          )}
        </div>
      ) : (
        <section className="st-page-header">
          <div>
            <h1>{personalHome ? 'Chấm công Cá nhân & Xác nhận công' : tabs.find(([id]) => id === activeTab)?.[1]}</h1>
            <p>{personalHome
              ? 'Theo dõi chấm công hàng ngày, gửi đơn giải trình và xác nhận bảng công cuối tháng trước khi chốt lương.'
              : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())}</p>
          </div>
        </section>
      )}

      {me.hasEmployee !== false && <MyAttendanceReplies />}
      {activeTab === 'me' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <CheckInPanel me={me} onChanged={load} onGoTab={goTab} />
        </div>
      )}
      {activeTab === 'history' && <AttendanceHistory me={me} />}
      {activeTab === 'shift' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <ShiftAttendance me={me} onChanged={load} />
        </div>
      )}
      {activeTab === 'lock' && <AttendanceLockView key={workMonth} workMonth={workMonth} setWorkMonth={setWorkMonth}
        canLock={!!me.rights.lock}
        onNavigate={canPayroll ? () => openMonthView(onNavigate,'payroll','batches') : null}/>}
      {isManager && ['mgr','issues'].includes(activeTab) && (isGiaovuOnly && activeTab === 'mgr'
        ? <GiaoVuTeacherBoard workMonth={workMonth} />
        : (isTeamOnly || me.rights?.attendance === 'company') && activeTab === 'mgr'
          ? <TeamAttendanceBoard month={workMonth} setMonth={setWorkMonth} />
          : <ManagerAttendanceBoard key={activeTab} issuesOnly={activeTab==='issues'} search={search} month={workMonth} setMonth={setWorkMonth} onReview={me.rights.lock ? ()=>goTab('lock') : null} />)}
      {activeTab === 'day' && (isGiaovuOnly ? <GiaoVuDailyTeaching /> : (isTeamOnly || me.rights?.attendance === 'company') ? <TeamDailyAttendance /> : <AttendanceTable search={search} />)}
      {activeTab === 'ot_list' && <OtTable month={workMonth} setMonth={setWorkMonth} />}
      {['requests','mine'].includes(activeTab) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(!isManager || activeTab==='mine') && (
            <div className="st-banner">
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 600 }}>Tạo đơn giải trình / Bổ sung công</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--st-ink-sub)' }}>
                  Nếu đã có giờ vào hoặc ra, hãy chọn ngày cần sửa trực tiếp trong mục Lịch sử chấm công.
                </p>
              </div>
              <button type="button" className="st-btn st-btn-primary" onClick={()=>setMissing(true)}>+ Bổ sung ngày quên chấm công</button>
              {missing && <RequestForm onClose={()=>setMissing(false)} onSaved={()=>loadReqs(false)}/>}
            </div>
          )}
          {isGiaovuOnly && activeTab === 'requests' ? (
            <GiaoVuRequestsView rows={reqs.rows} onReload={() => { loadReqs(true); refreshBadge(); }} />
          ) : (isTeamOnly || me.rights?.attendance === 'company') && activeTab === 'requests' ? (
            <TeamRequestsView rows={reqs.rows} loading={reqs.loading} error={reqs.error} onReload={() => { loadReqs(true); refreshBadge(); }} />
          ) : (
            <RequestList rows={reqs.rows} loading={reqs.loading} error={reqs.error}
              onReload={() => { loadReqs(isManager && activeTab!=='mine'); refreshBadge(); }} canReview={isManager && activeTab!=='mine'} />
          )}
        </div>
      )}
      {activeTab === 'ot' && (isGiaovuOnly ? <GiaoVuShiftConversionView /> : <ShiftCalendar canManage={isManager} me={me} onChanged={refreshBadge} />)}
      {activeTab === 'teaching' && (
        <TeacherCmsView me={me} onGoRequests={() => goTab('requests')} />
      )}
      {activeTab === 'cal' && <TeachingCalendar />}
    </div>
  );
}

