/* Màn Tuyển dụng — UX Redesign Option B (4 bước tuần tự + 1 Kho & Tiện ích + Action Queue theo vai trò).
   Spec: docs/SPEC_API_RECRUITMENT.md (v2.1). */
import { useState, useEffect, useCallback } from 'react';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import { fetchRecruitmentSummary } from '../../api/recruitment';
import Campaigns from './Campaigns';
import CvList from './CvList';
import InterviewSlots from './InterviewSlots';
import Offers from './Offers';
import LibraryHub from './LibraryHub';

const LEGACY_TAB_MAP = {
  requests: 'campaigns',
  jobs: 'campaigns',
  cv: 'candidates',
  jd: 'library',
  mails: 'library',
  maillog: 'library',
};

function normalizeTab(raw) {
  const mapped = LEGACY_TAB_MAP[raw] || raw;
  return ['campaigns', 'candidates', 'interviews', 'offers', 'library'].includes(mapped)
    ? mapped
    : 'campaigns';
}

function roleLabel(caps = {}) {
  if (caps.isAdmin) return 'Admin · Toàn quyền';
  if (caps.isHrManager) return 'HR Manager';
  if (caps.isHrUser) return 'HR User (HCNS)';
  if (caps.isGiaovu) return 'Giáo vụ';
  if (caps.isLineManager) return 'Trưởng phòng';
  return 'Tuyển dụng';
}

function roleQuickHelp(caps = {}) {
  if (caps.isHrManager || caps.isAdmin) {
    return 'Nhìn thanh Việc cần xử lý hôm nay để duyệt nhanh Phiếu yêu cầu tuyển dụng và Đề xuất Offer vượt khung. Quản trị Danh sách đen (Blacklist) ở tab ⑤ Kho & Tiện ích và chỉnh luồng ở Cấu hình tuyển dụng.';
  }
  if (caps.isHrUser) {
    return '① Tạo & bật đăng tuyển ở Đợt tuyển dụng → ② Sơ lọc lớp 1 ở Ứng viên & Lọc CV → ③ Xếp lịch & gửi thư mời ở Phỏng vấn → ④ Gửi Offer & tạo hồ sơ NV ở Offer & Nhận việc → ⑤ Quản lý Kho JD & Mail mẫu ở Kho & Tiện ích.';
  }
  return '① Tạo phiếu ở Đợt tuyển dụng → ② Bấm thẻ đỏ đầu trang để Duyệt CV chờ phòng mình → ③ Khai lịch rảnh & chấm kết quả ở Phỏng vấn → ④ Tạo Đề xuất Offer ngay trong Hồ sơ 360° hoặc tab Offer & Nhận việc.';
}

export default function Recruitment({ search, focus, onPendingCount }) {
  const [tab, setTab] = useState(() => normalizeTab(localStorage.getItem('hocba_rec_tab') || 'campaigns'));
  const [summary, setSummary] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // Preset điều hướng chéo từ Action Queue / Đợt tuyển dụng sang tab con
  const [campaignPreset, setCampaignPreset] = useState(null);
  const [cvPreset, setCvPreset] = useState(null);
  const [pvPreset, setPvPreset] = useState(null);
  const [offerPreset, setOfferPreset] = useState(null);
  const [libraryPreset, setLibraryPreset] = useState(null);

  const loadSummary = useCallback(() => {
    fetchRecruitmentSummary().then(setSummary).catch(() => {});
  }, []);

  useEffect(() => {
    loadSummary();
    let lastRefresh = Date.now();
    const onReturn = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastRefresh < 5000) return;
      lastRefresh = now;
      loadSummary();
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [loadSummary]);

  const select = (id) => {
    const next = normalizeTab(id);
    setTab(next);
    localStorage.setItem('hocba_rec_tab', next);
  };

  /* Bấm thông báo ở chuông -> về đúng tab mới rồi để màn con mở drawer. */
  useEffect(() => {
    if (!focus || !focus.targetTab) return;
    select(focus.targetTab);
  }, [focus && focus.nonce]);

  const caps = (summary && summary.capabilities) || {};
  const counts = (summary && summary.counts) || {};
  const isHrManager = !!(caps.isHrManager || caps.isAdmin);
  const isHrUser = !!caps.isHrUser;
  const isManagerOnly = !!caps.isLineManager && !isHrUser;

  const jump = (targetTab, setter, payload) => {
    select(targetTab);
    if (setter) setter({ ...payload, nonce: Date.now() });
  };

  // Action Queue KPI cards theo đúng 3 vai trò
  let kpiCards = [];
  if (summary) {
    if (isHrManager) {
      kpiCards = [
        {
          title: 'Phiếu YC chờ duyệt', count: counts.pendingRequests || 0,
          sub: 'Phê duyệt mở đợt tuyển', tone: 'red',
          onClick: () => jump('campaigns', setCampaignPreset, { state: 'submitted' }),
        },
        {
          title: 'ĐX Offer chờ duyệt', count: counts.waitApproveOfferOrder || 0,
          sub: 'Vượt khung / cần chốt', tone: 'amber',
          onClick: () => jump('offers', setOfferPreset, { subTab: 'proposal' }),
        },
        {
          title: 'Đợt tuyển trễ hạn', count: counts.lateRequests || 0,
          sub: 'Quá deadline còn thiếu', tone: 'red',
          onClick: () => jump('campaigns', setCampaignPreset, { state: 'late' }),
        },
        {
          title: 'Danh sách đen', count: counts.blacklistCount || 0,
          sub: 'Tra cứu & gỡ Blacklist', tone: 'gray',
          onClick: () => jump('library', setLibraryPreset, { subTab: 'blacklist' }),
        },
      ];
    } else if (isHrUser) {
      kpiCards = [
        {
          title: 'CV mới chờ sơ lọc', count: counts.waitScreen || 0,
          sub: 'Kiểm tra cấp độ 1', tone: 'red',
          onClick: () => jump('candidates', setCvPreset, { filter: 'wait_screen', requestId: 'all' }),
        },
        {
          title: 'Đã duyệt · Chờ xếp PV', count: counts.waitSchedule || 0,
          sub: 'Đặt vào lịch trống', tone: 'amber',
          onClick: () => jump('interviews', setPvPreset, { subTab: 'schedule' }),
        },
        {
          title: 'Offer đã duyệt · Chờ gửi', count: counts.waitSendOffer || 0,
          sub: 'Gửi thư mời nhận việc', tone: 'blue',
          onClick: () => jump('offers', setOfferPreset, { subTab: 'send' }),
        },
        {
          title: 'Hồ sơ quá hạn SLA', count: counts.slaOverdue || 0,
          sub: 'Cần đôn đốc xử lý', tone: 'red',
          onClick: () => jump('candidates', setCvPreset, { filter: 'sla', requestId: 'all' }),
        },
      ];
    } else {
      kpiCards = [
        {
          title: 'CV chờ tôi duyệt', count: counts.waitReview || 0,
          sub: 'HR đã sơ lọc đạt', tone: 'red',
          onClick: () => jump('candidates', setCvPreset, { filter: 'wait_review', requestId: 'all' }),
        },
        {
          title: 'Buổi PV cần chấm', count: counts.waitEval || 0,
          sub: 'Cập nhật kết quả PV', tone: 'amber',
          onClick: () => jump('interviews', setPvPreset, { subTab: 'evaluate' }),
        },
        {
          title: 'Chưa gửi ĐX Offer', count: counts.waitCreateOfferOrder || 0,
          sub: 'Ứng viên đã Đạt PV', tone: 'blue',
          onClick: () => jump('offers', setOfferPreset, { subTab: 'proposal' }),
        },
        {
          title: 'Đợt tuyển đang mở', count: counts.recruitingRequests || 0,
          sub: 'Theo dõi chỉ tiêu phòng', tone: 'green',
          onClick: () => jump('campaigns', setCampaignPreset, { state: 'recruiting' }),
        },
      ];
    }
  }

  const tabs = [
    ['campaigns',  '① Đợt tuyển dụng',   isHrManager ? counts.pendingRequests : 0],
    ['candidates', '② Ứng viên & Lọc CV', isManagerOnly ? counts.waitReview : (isHrUser && !isHrManager ? counts.waitScreen : 0)],
    ['interviews', '③ Phỏng vấn',        isManagerOnly ? counts.waitEval : counts.waitSchedule],
    ['offers',     '④ Offer & Nhận việc', isHrManager ? counts.waitApproveOfferOrder : (isHrUser ? counts.waitSendOffer : counts.waitCreateOfferOrder)],
    ['library',    isManagerOnly ? '⑤ Kho JD' : '⑤ Kho & Tiện ích', 0],
  ];

  const toneColor = (tone, count) => {
    if (!count) return 'var(--muted)';
    if (tone === 'red') return 'var(--red-600)';
    if (tone === 'amber') return 'var(--amber)';
    if (tone === 'blue') return 'var(--blue)';
    if (tone === 'green') return 'var(--green)';
    return 'var(--ink)';
  };

  return (
    <div className="content fade-in">
      <div className="page-head" style={{ alignItems: 'flex-start' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0 }}>Tuyển dụng</h1>
            {summary && <Badge kind="red">{roleLabel(caps)}</Badge>}
          </div>
          <p style={{ marginTop: 4 }}>
            Đợt tuyển dụng → Ứng viên &amp; Lọc CV → Phỏng vấn → Offer &amp; Nhận việc
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setHelpOpen((v) => !v)}
        >
          <Icon name="help-circle" size={15} />
          <span>{helpOpen ? 'Ẩn hướng dẫn' : 'Hướng dẫn nhanh'}</span>
        </button>
      </div>

      {helpOpen && (
        <div
          className="card"
          style={{
            marginBottom: 14, padding: '12px 16px',
            borderLeft: '3px solid var(--red-600)', fontSize: 12.5, lineHeight: 1.65,
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Luồng thao tác gợi ý ({roleLabel(caps)})</div>
          <div className="muted">{roleQuickHelp(caps)}</div>
        </div>
      )}

      {kpiCards.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
          gap: 10,
          marginBottom: 16,
        }}>
          {kpiCards.map((k) => (
            <button
              key={k.title}
              type="button"
              onClick={k.onClick}
              className="card"
              style={{
                textAlign: 'left', padding: '12px 14px', cursor: 'pointer',
                display: 'flex', flexDirection: 'column', gap: 4,
                transition: 'border-color .15s ease',
              }}
            >
              <div className="between" style={{ gap: 8 }}>
                <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>{k.title}</span>
                <Icon name="chevR" size={14} className="faint" />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span className="mono" style={{ fontSize: 22, fontWeight: 800, color: toneColor(k.tone, k.count) }}>
                  {k.count}
                </span>
                <span className="muted" style={{ fontSize: 11.5 }}>{k.sub}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      <div className="tabs">
        {tabs.map(([id, label, badgeCt]) => (
          <button
            key={id}
            className={'tab' + (tab === id ? ' active' : '')}
            onClick={() => select(id)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
          >
            <span>{label}</span>
            {badgeCt > 0 && (
              <span style={{
                background: 'var(--red-600)', color: '#fff',
                fontSize: 11, fontWeight: 700, padding: '1px 6px',
                borderRadius: 99, lineHeight: 1.4,
              }}>
                {badgeCt}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'campaigns' ? (
        <Campaigns
          search={search}
          focus={focus}
          presetFilter={campaignPreset}
          onPendingCount={onPendingCount}
          onSummaryRefresh={loadSummary}
          onOpenCandidates={(requestId) => jump('candidates', setCvPreset, { filter: 'all', requestId: String(requestId) })}
        />
      ) : tab === 'candidates' ? (
        <CvList
          search={search}
          focus={focus}
          presetFilter={cvPreset}
          onSummaryRefresh={loadSummary}
          onJumpToInterview={() => jump('interviews', setPvPreset, { subTab: 'schedule' })}
        />
      ) : tab === 'interviews' ? (
        <InterviewSlots
          presetFilter={pvPreset}
          onSummaryRefresh={loadSummary}
        />
      ) : tab === 'offers' ? (
        <Offers
          search={search}
          presetFilter={offerPreset}
          onSummaryRefresh={loadSummary}
        />
      ) : (
        <LibraryHub
          search={search}
          capabilities={caps}
          presetFilter={libraryPreset}
          onSummaryRefresh={loadSummary}
        />
      )}
    </div>
  );
}
