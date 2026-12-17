/* Tab ⑤ "Kho & Tiện ích" — gom nhóm tài sản dùng lại và tra cứu:
   Kho JD · Danh sách đen (Blacklist) · Mail mẫu · Lịch sử gửi mail.
   Trưởng phòng / Giáo vụ chỉ thấy Kho JD (không hiện các sub-tab của bộ phận HR). */
import { useState, useEffect } from 'react';
import JdLibrary from './JdLibrary';
import BlacklistPanel from './BlacklistPanel';
import MailTemplates from './MailTemplates';
import MailLogs from './MailLogs';

export default function LibraryHub({ search, capabilities = {}, presetFilter, onSummaryRefresh }) {
  const isHr = !!(capabilities.isHrUser || capabilities.isHrManager || capabilities.isAdmin);
  const [subTab, setSubTab] = useState('jd');

  useEffect(() => {
    if (!presetFilter || !presetFilter.subTab) return;
    if (isHr || presetFilter.subTab === 'jd') {
      setSubTab(presetFilter.subTab);
    }
  }, [presetFilter && presetFilter.nonce, isHr]);

  if (!isHr) {
    return <JdLibrary search={search} />;
  }

  const subTabs = [
    ['jd',        'Kho JD'],
    ['blacklist', 'Danh sách đen (Blacklist)'],
    ['mails',     'Mail mẫu tuyển dụng'],
    ['maillog',   'Lịch sử gửi mail'],
  ];

  const active = subTabs.some(([k]) => k === subTab) ? subTab : 'jd';

  return (
    <div>
      <div className="filterbar" style={{ marginBottom: 14 }}>
        {subTabs.map(([k, l]) => (
          <button
            key={k}
            className={'chip' + (active === k ? ' active' : '')}
            onClick={() => setSubTab(k)}
          >
            {l}
          </button>
        ))}
      </div>

      {active === 'jd' ? (
        <JdLibrary search={search} />
      ) : active === 'blacklist' ? (
        <BlacklistPanel search={search} onSummaryRefresh={onSummaryRefresh} />
      ) : active === 'mails' ? (
        <MailTemplates search={search} />
      ) : (
        <MailLogs search={search} />
      )}
    </div>
  );
}
