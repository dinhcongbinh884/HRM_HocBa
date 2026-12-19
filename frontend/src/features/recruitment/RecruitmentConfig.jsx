/* ============================================================
   Màn "Cấu hình tuyển dụng" (sidebar riêng, Admin hoặc HR Manager — spec v1.2,
   backend gate _can_config()) — chỉnh quy trình
   stages (kéo-thả thứ tự, SLA từng bước, bước hired) + chế độ tự đóng tuyển.
   Owner: Việt. Pattern theo OnboardingConfig (kéo-thả + editor modal).
   Spec: docs/superpowers/specs/2026-07-23-recruitment-config-design.md
   ============================================================ */
import { useRef, useState } from 'react';
import useFetch from '../../hooks/useFetch';
import {
  fetchRecruitConfig, createRecruitStage, updateRecruitStage,
  deleteRecruitStage, reorderRecruitStages, saveRecruitSettings, saveSlotHours,
} from '../../api/recruitment';
import Icon from '../../components/Icon';
import Badge from '../../components/Badge';
import Modal from '../../components/Modal';
import ModalHeader from '../../components/ModalHeader';
import ConfirmModal from '../../components/ConfirmModal';
import { LoadingState, ErrorState, EmptyState } from '../../components/states';

const inp = {
  padding: '7px 10px', borderRadius: 9, border: '1px solid var(--border-strong)',
  background: '#fff', fontSize: 13, color: 'var(--ink)', outline: 'none',
  fontFamily: 'inherit',
};

/* Editor 1 bước: tên, người hỗ trợ, SLA, cờ hired, yêu cầu, tiêu chí. */
function StageEditor({ stage, onClose, onSaved }) {
  const isNew = !stage.id;
  const [f, setF] = useState({
    name: stage.name || '',
    supportPerson: stage.supportPerson || '',
    slaDays: stage.slaDays || 0,
    hiredStage: !!stage.hiredStage,
    requirements: stage.requirements || '',
    successCriteria: stage.successCriteria || '',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setErr(null);
    if (!f.name.trim()) { setErr('Cần nhập tên bước.'); return; }
    const payload = { ...f, name: f.name.trim(), slaDays: Number(f.slaDays) || 0 };
    setBusy(true);
    try {
      const d = isNew ? await createRecruitStage(payload)
        : await updateRecruitStage(stage.id, payload);
      onSaved(d);
    } catch (e) { setErr(e.message || 'Lưu thất bại.'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    try { await deleteRecruitStage(stage.id); onSaved(null); }
    catch (e) {
      setDeleting(false);
      setErr(e.message || 'Xoá thất bại.');
      throw e;
    }
  };
  const toggleHide = async () => {
    setErr(null); setBusy(true);
    try {
      await updateRecruitStage(stage.id, { active: stage.active === false });
      onSaved(null);
    } catch (e) {
      setErr(e.message || 'Thao tác thất bại.');
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <ModalHeader icon="settings" onClose={onClose}
        title={isNew ? 'Thêm bước quy trình' : `Sửa bước: ${stage.name}`}
        sub="Thay đổi áp dụng ngay cho kanban CV — ứng viên đang chạy giữ nguyên bước hiện tại." />
      <div style={{ padding: '18px 24px', maxHeight: 'min(70vh, calc(100vh - 220px))', overflowY: 'auto' }}>
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="faint" style={{ fontSize: 11 }}>Tên bước *</span>
            <input style={inp} value={f.name} onChange={(e) => set('name', e.target.value)}
              placeholder="VD: Phỏng vấn vòng 2" />
          </label>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 160 }}>
              <span className="faint" style={{ fontSize: 11 }}>Người hỗ trợ</span>
              <input style={inp} value={f.supportPerson}
                onChange={(e) => set('supportPerson', e.target.value)}
                placeholder="VD: BP tuyển dụng / TBP" />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 130 }}>
              <span className="faint" style={{ fontSize: 11 }}>Hạn xử lý (ngày) — 0 = không áp</span>
              <input type="number" min="0" style={inp} value={f.slaDays}
                onChange={(e) => set('slaDays', e.target.value)} />
            </label>
          </div>
          <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: 13 }}>
            <input type="checkbox" checked={f.hiredStage}
              onChange={(e) => set('hiredStage', e.target.checked)} />
            Bước "Đã tuyển" (hired) — ứng viên vào bước này được tính là nhận việc,
            trừ chỉ tiêu và kích hoạt tự đóng tuyển
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="faint" style={{ fontSize: 11 }}>Yêu cầu / mô tả bước</span>
            <textarea style={{ ...inp, minHeight: 64, resize: 'vertical' }}
              value={f.requirements} onChange={(e) => set('requirements', e.target.value)} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="faint" style={{ fontSize: 11 }}>Tiêu chí thành công</span>
            <textarea style={{ ...inp, minHeight: 64, resize: 'vertical' }}
              value={f.successCriteria} onChange={(e) => set('successCriteria', e.target.value)} />
          </label>
        </div>

        {err && <div style={{ marginTop: 12, fontSize: 12.5, color: 'var(--red-600)' }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
          {!isNew && (
            <button className="btn btn-ghost btn-sm" disabled={busy}
              onClick={() => setDeleting(true)}
              style={{ marginRight: 'auto', color: 'var(--red-700)' }}>
              <Icon name="trash" size={14} />Xoá bước</button>
          )}
          {!isNew && (
            <button className="btn btn-ghost btn-sm" disabled={busy}
              onClick={toggleHide}
              title={stage.active === false
                ? 'Đưa bước trở lại kanban CV'
                : 'Ẩn khỏi kanban CV — không xoá dữ liệu, hiện lại được'}>
              <Icon name={stage.active === false ? 'eye' : 'eye-off'} size={14} />
              {stage.active === false ? 'Hiện lại' : 'Ẩn bước'}</button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Huỷ</button>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={save}>
            {busy ? 'Đang lưu…' : 'Lưu bước'}</button>
        </div>
        {deleting && (
          <ConfirmModal title="Xoá bước quy trình"
            message={stage.applicantCount
              ? `Bước này đang có ${stage.applicantCount} ứng viên (kể cả lưu trữ) — hệ thống sẽ từ chối xoá; hãy chuyển họ sang bước khác trước. Vẫn thử xoá?`
              : `Xoá bước "${stage.name}" khỏi quy trình? Hành động không hoàn tác được.`}
            confirmLabel="Xoá"
            onConfirm={remove}
            onClose={() => setDeleting(false)} />
        )}
      </div>
    </Modal>
  );
}

/* Khối "cần biết" đầu mỗi tab — giải thích cấu hình tác động tới đâu.
   Đặt ngay trên nội dung để người cấu hình không phải mở tài liệu ngoài. */
function InfoNote({ title, children }) {
  return (
    <div style={{
      maxWidth: 760, marginBottom: 14, padding: '12px 15px',
      background: 'var(--surface-2)', border: '1px solid var(--border)',
      borderLeft: '3px solid var(--red-600)', borderRadius: 0,
    }}>
      <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 5 }}>
        <Icon name="help-circle" size={15} />
        <span style={{ fontWeight: 700, fontSize: 13 }}>{title}</span>
      </div>
      <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.65 }}>
        {children}
      </div>
    </div>
  );
}

/* Giải thích chi tiết 4 chế độ tự đóng tuyển — cột "Hệ thống làm gì" (2 mốc PA 1). */
const AUTO_CLOSE_EFFECT = {
  full: 'Mốc 1 (đủ người nhận việc / đang thử việc): tự Tạm tắt tin trên web, giữ phiếu mở để bảo hành thử việc. Mốc 2 (đủ người lên Chính thức / Bàn giao): tự Đóng phiếu yêu cầu.',
  stop: 'Tự Tạm tắt tin trên web khi đủ người nhận việc (và khi đủ Chính thức). Phiếu yêu cầu luôn giữ ở trạng thái đang tuyển để bộ phận tự đóng.',
  warn: 'Không tắt tin hay đóng phiếu, chỉ ghi cảnh báo vào lịch sử trao đổi khi đủ người nhận việc / đủ Chính thức để HR tự quyết.',
  off: 'Không làm gì. Vị trí vẫn đăng tuyển dù đã đủ người nhận việc hoặc chính thức — dùng khi muốn tuyển dự phòng liên tục.',
};

const TABS = [
  ['stages', 'Quy trình & hạn xử lý'],
  ['workflow', 'Phân vai & Duyệt'],
  ['slothours', 'Khung giờ phỏng vấn'],
  ['autoclose', 'Tự đóng tuyển'],
  ['notify', 'Thông báo'],
  ['help', 'Cách hoạt động và chú thích'],
];

const CV_ROUTING_EFFECT = {
  hr_first: 'HR kiểm tra xét duyệt cấp độ 1 rồi gửi sang cho Trưởng phòng.',
  direct_to_manager: 'CV sẽ gửi trực tiếp cho Trưởng phòng duyệt.',
};

const OO_APPROVAL_EFFECT = {
  over_budget_only: 'Đề xuất Offer trong khung lương tự động chuyển thẳng sang HR User (+ gửi chuông FYI cho HR Manager). Vượt trần lương, phiếu thiếu trần, hoặc lệch cấp bậc mới chờ HR Manager duyệt.',
  always: 'Mọi đề xuất offer từ Trưởng phòng đều phải chờ Quản lý Nhân sự duyệt.',
};

/* Khung giờ khai lịch rảnh phỏng vấn. Nguồn sự thật là BE (ir.config_parameter);
   ô chọn giờ dựng từ chính danh sách BE trả về nên xem trước luôn khớp cái mà
   trưởng bộ phận sẽ thấy khi khai slot.
   Spec: docs/superpowers/specs/2026-08-11-interview-hours-config-design.md */
const ALL_HOURS = (() => {
  const out = [];
  for (let h = 0; h <= 24; h += 0.25) {
    const hh = String(Math.floor(h)).padStart(2, '0');
    const mm = String(Math.round((h % 1) * 60)).padStart(2, '0');
    out.push([h, `${hh}:${mm}`]);
  }
  return out;
})();

function SlotHoursPanel({ cfg, onSaved, onError }) {
  const [open, setOpen] = useState(cfg.open);
  const [close, setClose] = useState(cfg.close);
  const [step, setStep] = useState(cfg.stepMinutes);
  const [busy, setBusy] = useState(false);

  const dirty = open !== cfg.open || close !== cfg.close || step !== cfg.stepMinutes;
  // Xem trước tính tại chỗ để admin thấy hệ quả TRƯỚC khi lưu; sau khi lưu thì
  // danh sách thật của BE về qua reload và hai bên khớp nhau.
  const preview = [];
  for (let h = open; h <= close + 1e-9; h += step / 60) preview.push(h);
  const fmt = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  const invalid = !(open < close) || (close - open) < step / 60;

  const save = async () => {
    setBusy(true);
    try {
      await saveSlotHours({ open, close, stepMinutes: step });
      await onSaved();
    } catch (e) { onError(e.message || 'Lưu khung giờ thất bại.'); }
    finally { setBusy(false); }
  };

  const sel = {
    padding: '7px 10px', borderRadius: 9, border: '1px solid var(--border-strong)',
    background: '#fff', fontSize: 13, color: 'var(--ink)', fontFamily: 'inherit',
  };

  return (
    <div className="card" style={{ maxWidth: 760, padding: '16px 18px' }}>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700 }}>Giờ mở</span>
          <select style={sel} value={open} onChange={(e) => setOpen(Number(e.target.value))}>
            {ALL_HOURS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700 }}>Giờ đóng</span>
          <select style={sel} value={close} onChange={(e) => setClose(Number(e.target.value))}>
            {ALL_HOURS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700 }}>Bước nhảy</span>
          <select style={sel} value={step} onChange={(e) => setStep(Number(e.target.value))}>
            {(cfg.stepChoices || [15, 30, 60]).map((s) => (
              <option key={s} value={s}>{s} phút</option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary btn-sm" disabled={busy || !dirty || invalid}
          onClick={save}>
          <Icon name="checkCircle" size={15} />{busy ? 'Đang lưu…' : 'Lưu khung giờ'}
        </button>
      </div>

      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 6 }}>
          Xem trước ô chọn giờ {dirty && <span className="muted">(chưa lưu)</span>}
        </div>
        {invalid ? (
          <div style={{ fontSize: 12.5, color: 'var(--red-700)' }}>
            Giờ mở phải nhỏ hơn giờ đóng, và khung giờ phải rộng ít nhất một bước
            nhảy — nếu không thì không khai được slot nào.
          </div>
        ) : (
          <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
            {preview.map(fmt).join(' · ')}
            <div style={{ marginTop: 4, fontWeight: 700 }}>{preview.length} mốc giờ</div>
          </div>
        )}
      </div>
    </div>
  );
}

/* Hệ quả từng chế độ nhắc quá hạn — hiện dưới nhãn để admin biết mình đang tắt gì. */
const OVERDUE_NOTIFY_EFFECT = {
  both: 'HR nắm toàn bộ, Trưởng phòng chỉ nhận CV thuộc phòng mình. Dùng khi Trưởng phòng có tham gia lọc CV / phỏng vấn.',
  hr_only: 'Chỉ bộ phận tuyển dụng bị nhắc. Dùng khi Trưởng phòng không muốn bị làm phiền, hoặc phòng quá đông ứng viên.',
  manager_only: 'Chỉ Trưởng phòng bị nhắc. Dùng khi việc tồn đọng nằm ở phía phòng ban chứ không phải bộ phận tuyển dụng.',
  off: 'Không ai nhận thông báo. Badge "Quá hạn N ngày" trên kanban vẫn hiện bình thường.',
};

/* Nhóm radio chọn chế độ — dùng chung cho Tự đóng tuyển và Thông báo. */
function ModeRadioGroup({ name, labels, value, effects, disabled, onPick }) {
  return (
    <div className="card" style={{ padding: 16, maxWidth: 760 }}>
      <div style={{ display: 'grid', gap: 12 }}>
        {Object.entries(labels || {}).map(([mode, label]) => (
          <label key={mode}
            style={{
              display: 'flex', gap: 10, alignItems: 'flex-start',
              fontSize: 13, cursor: 'pointer', opacity: disabled ? 0.6 : 1,
              padding: 11, borderRadius: 10,
              border: '1px solid ' + (value === mode ? 'var(--red-600)' : 'var(--border)'),
              background: value === mode ? 'var(--red-50)' : 'transparent',
            }}>
            <input type="radio" name={name} disabled={disabled}
              style={{ marginTop: 2 }}
              checked={value === mode} onChange={() => onPick(mode)} />
            <span>
              <span style={{ fontWeight: 700 }}>{label}</span>
              <span className="muted" style={{ display: 'block', fontSize: 12.5, marginTop: 2 }}>
                {(effects || {})[mode] || ''}
              </span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

export default function RecruitmentConfig() {
  const { data, err, loading, reload } = useFetch(
    fetchRecruitConfig, [], 'recruitment:config');
  const [tab, setTab] = useState(
    () => localStorage.getItem('hocba_reccfg_tab') || 'stages');
  const [editing, setEditing] = useState(null); // null | {} (mới) | stage
  const [msg, setMsg] = useState(null);
  const [reordering, setReordering] = useState(false);
  const [savingMode, setSavingMode] = useState(false);
  const [dragIdx, setDragIdx] = useState(null);
  const [overIdx, setOverIdx] = useState(null);
  const dragDone = useRef(false); // chặn click mở editor ngay sau khi thả

  if (err) return <ErrorState message={err} onRetry={reload} />;
  if (loading || !data) return <LoadingState label="Đang tải cấu hình tuyển dụng…" />;

  const allStages = data.stages || [];
  const stages = allStages.filter((s) => s.active !== false);
  const hiddenStages = allStages.filter((s) => s.active === false);
  const noHired = !stages.some((s) => s.hiredStage);

  const doReorder = async (ids) => {
    setReordering(true);
    try { await reorderRecruitStages(ids); await reload(); }
    catch (e) { setMsg(e.message || 'Đổi thứ tự thất bại.'); }
    finally { setReordering(false); }
  };
  const moveStage = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= stages.length) return;
    const ids = stages.map((s) => s.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    doReorder(ids);
  };
  const dropOn = (i) => {
    if (dragIdx === null || dragIdx === i) return;
    const ids = stages.map((s) => s.id);
    const [moved] = ids.splice(dragIdx, 1);
    ids.splice(i, 0, moved);
    doReorder(ids);
  };
  const unhide = async (s) => {
    setMsg(null);
    try { await updateRecruitStage(s.id, { active: true }); await reload(); }
    catch (e) { setMsg(e.message || 'Hiện lại bước thất bại.'); }
  };
  /* Route settings nhận rời từng khoá (autoCloseMode / overdueNotifyMode) nên
     một hàm dùng chung cho mọi nhóm radio cấu hình. */
  const saveSetting = async (key, mode) => {
    if (mode === data[key]) return;
    setSavingMode(true); setMsg(null);
    try { await saveRecruitSettings({ [key]: mode }); await reload(); }
    catch (e) { setMsg(e.message || 'Lưu cấu hình thất bại.'); }
    finally { setSavingMode(false); }
  };
  const select = (id) => {
    setTab(id); setMsg(null);
    localStorage.setItem('hocba_reccfg_tab', id);
  };
  const activeTab = TABS.some(([id]) => id === tab) ? tab : 'stages';

  return (
    <div className="content fade-in">
      <div className="page-head">
        <div>
          <h1>Cấu hình tuyển dụng</h1>
          <p>Quy trình tuyển dụng dùng chung toàn hệ thống — mọi thay đổi ở đây
            áp dụng ngay cho tất cả vị trí đang tuyển</p>
        </div>
      </div>

      <div className="tabs">
        {TABS.map(([id, l]) => (
          <button key={id} className={'tab' + (activeTab === id ? ' active' : '')}
            onClick={() => select(id)}>{l}</button>
        ))}
      </div>

      {msg && (
        <div style={{ maxWidth: 760, marginBottom: 12, padding: '9px 13px', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12.5 }}>
          {msg}
        </div>
      )}

      {activeTab === 'workflow' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760 }}>
          <div>
            <InfoNote title="Chế độ duyệt CV">
              Quyết định luồng sàng lọc CV 2 lớp giữa <b>HR User</b> và <b>Trưởng phòng / Giáo vụ</b>.
            </InfoNote>
            {data.cvRoutingLabels && (
              <ModeRadioGroup name="cvRoutingMode" labels={data.cvRoutingLabels}
                value={data.cvRoutingMode} effects={CV_ROUTING_EFFECT}
                disabled={savingMode}
                onPick={(m) => saveSetting('cvRoutingMode', m)} />
            )}
          </div>

          <div>
            <InfoNote title="Chế độ duyệt Đề xuất Offer">
              Quyết định khi Trưởng phòng đánh giá và gửi đề xuất offer, cấp quyền duyệt đề xuất offer.
            </InfoNote>
            {data.offerOrderApprovalLabels && (
              <ModeRadioGroup name="offerOrderApprovalMode" labels={data.offerOrderApprovalLabels}
                value={data.offerOrderApprovalMode} effects={OO_APPROVAL_EFFECT}
                disabled={savingMode}
                onPick={(m) => saveSetting('offerOrderApprovalMode', m)} />
            )}
          </div>

          <div className="card" style={{ padding: '14px 16px' }}>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!data.allowHrProxy} disabled={savingMode}
                onChange={(e) => saveSetting('allowHrProxy', e.target.checked)}
                style={{ marginTop: 3 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                  Cho phép HR User thao tác hộ bước của Trưởng phòng (có Audit Log)
                </div>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                  Khi bật, HR User có thể duyệt CV hộ / nhập kết quả PV hoặc gửi Đề xuất Offer hộ khi
                  Trưởng phòng bận hoặc phòng ban chưa gán quản lý; mọi thao tác hộ đều tự động ghi dấu
                  vết vào lịch sử hồ sơ (Chatter).
                </div>
              </div>
            </label>
          </div>
        </div>
      )}

      {activeTab === 'slothours' && (
        <>
          <InfoNote title="Khung giờ này dùng ở đâu?">
            Trưởng bộ phận khai lịch rảnh phỏng vấn ở tab <b>Danh sách PV</b> —
            hai ô chọn giờ trong form đó dựng từ khung giờ dưới đây. Trung tâm
            dạy buổi tối thì nới <b>giờ đóng</b> ra (vd 20:00) để còn xếp phỏng
            vấn giáo viên ngoài giờ hành chính.
            <div style={{ marginTop: 6 }}>
              Thu hẹp khung giờ <b>không làm hỏng slot đã khai</b>: slot cũ vẫn
              hiện và vẫn đặt lịch phỏng vấn được, chỉ là không khai <b>mới</b>
              &nbsp;ngoài khung được nữa.
            </div>
          </InfoNote>
          {data.slotHours
            ? <SlotHoursPanel cfg={data.slotHours} onSaved={reload} onError={setMsg} />
            : <EmptyState>Không đọc được khung giờ phỏng vấn.</EmptyState>}
        </>
      )}

      {activeTab === 'autoclose' && (
        <>
          <InfoNote title="Cơ chế tự đóng tuyển 2 mốc hoạt động thế nào?">
            Hệ thống tách bạch <b>2 mốc</b> để không bị treo tin ảo trên web suốt 2 tháng thử việc:
            <br />
            • <b>Mốc 1 — Đủ người đến nhận việc / đang thử việc</b> (Onboarding &amp; Đang thử việc):
            Khi toàn bộ phiếu đang mở của vị trí đã đủ người đi làm, hệ thống tự <b>Tạm tắt tin đăng web</b> để ngừng nhận CV thừa.
            Phiếu yêu cầu <b>vẫn giữ mở</b> — nếu nhân sự rớt thử việc / nghỉ sớm, HR chỉ cần bấm 1 nút <b>Bật đăng tuyển</b> lại ngay.
            <br />
            • <b>Mốc 2 — Đủ người lên Chính thức / Bàn giao nhân sự</b> (bước có cờ <b>&quot;Đã tuyển&quot;</b>):
            Hệ thống trừ chỉ tiêu chính thức và tự <b>Đóng phiếu yêu cầu</b> (ở chế độ Đóng toàn phần).
          </InfoNote>
          <ModeRadioGroup name="autoCloseMode" labels={data.autoCloseLabels}
            value={data.autoCloseMode} effects={AUTO_CLOSE_EFFECT}
            disabled={savingMode}
            onPick={(m) => saveSetting('autoCloseMode', m)} />
          {noHired && (
            <div style={{ maxWidth: 760, padding: '10px 14px', background: 'var(--gold-50)', border: '1px solid var(--gold-200)', borderRadius: 11, marginTop: 12, fontSize: 12.5 }}>
              ⚠ Chưa có bước nào gắn cờ <b>"Đã tuyển"</b> nên chế độ trên sẽ không
              bao giờ chạy. Sang tab <b>Quy trình &amp; hạn xử lý</b> bật cờ này cho bước
              cuối quy trình.
            </div>
          )}
        </>
      )}

      {activeTab === 'notify' && (
        <>
          <InfoNote title="Thông báo này bắn khi nào?">
            Mỗi sáng <b>08:00</b> hệ thống quét ứng viên đang đứng ở một bước
            <b> lâu hơn hạn xử lý</b> của bước đó, rồi đẩy thông báo lên chuông.
            Bấm vào thông báo là mở thẳng hồ sơ ứng viên ở tab Danh sách CV.
            Ứng viên đã <b>Fail PV</b>, bước để hạn = 0, và bước có cờ "Đã tuyển"
            đều không bị nhắc.
          </InfoNote>
          <ModeRadioGroup name="overdueNotifyMode" labels={data.overdueNotifyLabels}
            value={data.overdueNotifyMode} effects={OVERDUE_NOTIFY_EFFECT}
            disabled={savingMode}
            onPick={(m) => saveSetting('overdueNotifyMode', m)} />
          <div style={{ maxWidth: 760, padding: '10px 14px', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 11, marginTop: 12, fontSize: 12.5 }}>
            💡 Một ứng viên quá hạn chỉ sinh <b>một dòng chưa đọc</b> cho mỗi
            người nhận — chạy 30 ngày liền vẫn một dòng. Đọc rồi mà vẫn chưa xử
            lý thì hôm sau nhắc lại.
          </div>
        </>
      )}

      {activeTab === 'help' && (
        <div style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <InfoNote title="Bước quy trình là gì?">
            Mỗi bước là <b>một cột trên kanban CV</b>. Thứ tự bước ở đây quyết
            định thứ tự cột; đổi thứ tự là kanban đổi theo ngay. Ứng viên đang
            chạy giữ nguyên bước hiện tại, không bị nhảy lung tung.
          </InfoNote>
          <InfoNote title="Hạn xử lý được tính thế nào?">
            Hạn xử lý là <b>số ngày tối đa</b> một ứng viên được nằm ở bước đó. Hệ
            thống đếm từ lúc ứng viên <b>chuyển vào bước hiện tại</b> (không phải từ
            ngày nhận CV), theo <b>ngày lịch</b> — tính cả thứ bảy, chủ nhật. Quá số
            ngày cấu hình thì thẻ ứng viên hiện badge đỏ <b>"Quá hạn N ngày"</b> với
            N là số ngày vượt. Đặt <b>hạn = 0</b> nghĩa là bước đó không áp hạn. Bước
            có cờ "Đã tuyển" không bao giờ bị tính quá hạn vì đó là đích đến.
          </InfoNote>
          <InfoNote title="Màu thẻ ứng viên trên Kanban nghĩa là gì?">
            <b style={{ color: 'var(--green)' }}>Xanh</b> = đã <b>Pass PV</b>, và
            giữ nguyên màu này qua các bước sau (Gửi Offer, Onboarding, Đã tuyển).
            <b style={{ color: 'var(--red-700)' }}> Đỏ</b> = <b>không đi tiếp lần
              này</b>: <b>Fail PV</b>, <b>Tiềm năng PV</b> hoặc <b>Fail CV</b>.
            <b style={{ color: 'var(--amber)' }}> Vàng</b> = <b>đang chạy</b> —
            chưa có kết quả lọc CV / phỏng vấn.
            <br /><br />
            Màu đọc từ hai ô <b>Trạng thái CV</b> và <b>Kết quả PV</b> chứ không
            đọc từ tên bước — vì bước quy trình sửa được nên bám vào tên bước sẽ
            sai ngay khi ai đó đổi cấu hình. <b>Kết quả PV xét trước</b> vì đó là
            phán quyết mới hơn; chỉ khi chưa có kết quả PV mới xét tới Fail CV.
            Hệ quả: kéo ứng viên sang bước Offer mà <b>quên điền Kết quả PV</b>
            thì thẻ vẫn vàng — đó là chủ ý, để lộ ra chỗ thiếu dữ liệu.
          </InfoNote>
          <InfoNote title="Badge đỏ &quot;Quá hạn N ngày&quot; trên thẻ">
            Chỉ hiện khi ứng viên ở bước lâu hơn hạn xử lý; <b>N là số ngày
              vượt</b> chứ không phải số ngày đã nằm ở bước. Ví dụ bước "Lọc CV"
            hạn 1 ngày, ứng viên nằm đó 4 ngày ⇒ badge ghi "Quá hạn 3 ngày".
            Ứng viên <b>Fail PV không hiện badge</b> — đã dừng thì giục vô nghĩa.
          </InfoNote>
          <InfoNote title="Chip lọc ở tab Danh sách CV">
            Hàng chip sinh tự động từ hai danh mục: hậu tố <b>CV</b> là kết quả
            <b> lọc hồ sơ</b> (Pass CV, Fail CV, Tiềm năng CV, Liên hệ sau CV),
            hậu tố <b>PV</b> là kết quả <b>phỏng vấn</b> (Pass PV, Fail PV, Tiềm
            năng PV). Hai nhóm này độc lập: một người có thể <b>Pass CV</b> nhưng
            <b> Fail PV</b>. Số trên chip đếm theo tập đang xem, nên chip số 0 chỉ
            nghĩa là chưa có ai ở trạng thái đó.
          </InfoNote>
          <InfoNote title="Khi nào hệ thống tự chuyển bước?">
            Các hành động dưới đây tự đẩy ứng viên đi tiếp, khỏi phải kéo tay
            trên kanban:
            <br /><br />
            • Đặt <b>Trạng thái CV = Pass</b> → sang <b>Lên lịch phỏng vấn</b><br />
            • Đặt <b>Ngày hẹn phỏng vấn</b> → sang <b>Hẹn &amp; mời phỏng vấn</b><br />
            • Gửi <b>Thư mời tham gia phỏng vấn</b> → sang <b>Phỏng vấn</b><br />
            • Điền <b>Kết quả PV</b> (Pass, Fail hay Tiềm năng đều vậy) → sang
            <b> Kết quả phỏng vấn</b><br />
            • Gửi <b>Thư mời nhận việc</b> → sang <b>Gửi Offer</b><br />
            • Bấm <b>Onboard</b> (tạo hồ sơ nhân viên) → sang <b>Onboarding</b><br />
            • Nhân viên <b>hết thử việc, lên Chính thức</b> ở module Nhân sự → sang
            <b> Bàn giao nhân sự</b>
            <br /><br />
            Bước <b>Gửi Offer</b> vẫn kéo tay được: có kết quả Pass không đồng nghĩa
            đã quyết định offer, nên máy không tự đẩy khi chấm Pass — chỉ đẩy khi
            thư mời nhận việc đã gửi đi.
            <br /><br />
            Bốn quy tắc an toàn: <b>chỉ đẩy tới, không kéo lùi</b> (ứng viên đã
            đi xa hơn thì đứng yên); <b>xoá trắng giá trị không đổi bước</b>;
            ở khâu lọc CV chỉ luồng <b>Pass</b> mới tự động, còn Fail / Tiềm năng
            / Liên hệ sau do HR tự quyết; bước đích bị <b>xoá hoặc ẩn</b> thì bỏ
            qua im lặng, không chặn thao tác. Mỗi lần máy đổi bước đều ghi một
            dòng vào lịch sử trao đổi của ứng viên, xem lại được ai/khi nào.
            <br /><br />
            Lưu ý: đổi bước làm <b>reset đồng hồ hạn xử lý</b> — ứng viên vừa tự
            nhảy bước sẽ hết badge "Quá hạn", vì họ vừa được xử lý xong.
          </InfoNote>
          <InfoNote title="Cờ &quot;Đã tuyển&quot; dùng để làm gì?">
            Đánh dấu bước đích của quy trình. Ứng viên vào bước này được tính là
            đã nhận việc: trừ vào chỉ tiêu tuyển, lên thống kê dashboard, và kích
            hoạt chế độ tự đóng tuyển. Nên chỉ gắn cờ cho <b>đúng một bước</b> —
            thường là bước cuối.
          </InfoNote>
          <InfoNote title="Ẩn bước hay xoá bước?">
            <b>Ẩn</b> là lựa chọn an toàn: bước biến khỏi kanban và các form chọn
            bước, nhưng dữ liệu ứng viên cũ giữ nguyên và hiện lại được bất cứ lúc
            nào. Chỉ ẩn được khi bước không còn ứng viên đang hoạt động.
            <b> Xoá</b> là vĩnh viễn và bị chặn nếu bước từng có ứng viên — kể cả
            ứng viên đã lưu trữ. Muốn bỏ một bước khỏi quy trình thì hãy ẩn.
          </InfoNote>
          <InfoNote title="Thông báo &quot;CV quá hạn xử lý&quot; gửi cho ai?">
            Mặc định là <b>HR tuyển dụng</b> (nhóm quyền Tuyển dụng) cộng
            <b> Trưởng phòng</b> của phòng ban gắn với vị trí ứng tuyển. Đổi hoặc
            tắt ở tab <b>Thông báo</b>. Lưu ý: phòng <b>chưa gán Trưởng phòng</b>
            thì chỉ HR nhận — không phải lỗi, chỉ là phòng đó thiếu người phụ trách.
          </InfoNote>
          <InfoNote title="Ai sửa được màn này?">
            Tài khoản <b>Admin hệ thống</b> và <b>HR Manager</b> .
            Nhóm <b>Tuyển dụng</b> dùng quy trình hằng ngày nhưng không đổi được
            quy trình/hạn xử lý. Cấu hình dùng chung toàn hệ thống nên thay đổi
            ảnh hưởng tới mọi phòng ban và mọi vị trí đang tuyển — sửa xong nên
            báo bộ phận tuyển dụng.
          </InfoNote>
        </div>
      )}

      {activeTab === 'stages' && (
        <>
          <InfoNote title="Cần biết trước khi sửa">
            Mỗi bước là một cột trên kanban CV, thứ tự ở đây là thứ tự cột.
            <b> Hạn xử lý </b>là số ngày tối đa ứng viên được ở bước đó, đếm theo ngày
            lịch từ lúc chuyển vào bước — vượt hạn thì thẻ ứng viên hiện badge đỏ
            "Quá hạn N ngày". Đặt hạn = 0 để không áp hạn. Chi tiết xem tab
            <b> Cách hoạt động</b>.
          </InfoNote>

          <div className="between" style={{ marginBottom: 10, maxWidth: 760 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                Quy trình tuyển dụng ({stages.length} bước)
              </div>
              <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
                Kéo thẻ (hoặc bấm ▲▼) đổi thứ tự cột kanban; click thẻ để sửa/ẩn/xoá.
              </p>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => setEditing({})}>
              <Icon name="plus" size={15} />Thêm bước</button>
          </div>

          {noHired && (
            <div style={{ maxWidth: 760, padding: '10px 14px', background: 'var(--gold-50)', border: '1px solid var(--gold-200)', borderRadius: 11, marginBottom: 12, fontSize: 12.5 }}>
              ⚠ Chưa có bước nào đánh dấu <b>"Đã tuyển" (hired)</b> — thống kê đã tuyển
              và tự đóng tuyển sẽ không hoạt động. Hãy bật cờ hired cho bước cuối quy trình.
            </div>
          )}

          {!stages.length && <EmptyState>Chưa có bước nào — bấm "Thêm bước".</EmptyState>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 760 }}>
            {stages.map((s, i) => (
              <div key={s.id} className="card" draggable={!reordering}
                onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(s.id)); setDragIdx(i); }}
                onDragOver={(e) => { e.preventDefault(); if (overIdx !== i) setOverIdx(i); }}
                onDrop={(e) => { e.preventDefault(); dropOn(i); dragDone.current = true; }}
                onDragEnd={() => {
                  setDragIdx(null); setOverIdx(null);
                  setTimeout(() => { dragDone.current = false; }, 0);
                }}
                onClick={() => { if (dragDone.current) return; setEditing(s); }}
                style={{
                  padding: '11px 14px', cursor: 'pointer', display: 'flex', gap: 12,
                  alignItems: 'center',
                  outline: overIdx === i && dragIdx !== null && dragIdx !== i
                    ? '2px dashed var(--red-600)' : 'none',
                  opacity: dragIdx === i ? 0.5 : 1,
                }}>
                <div onClick={(e) => e.stopPropagation()}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, flexShrink: 0, cursor: 'grab' }}>
                  <span className="mono" style={{ fontWeight: 800, fontSize: 14, color: 'var(--red-600)' }}>
                    #{i + 1}
                  </span>
                  <span style={{ display: 'flex', gap: 0 }}>
                    <button type="button" title="Đưa lên" disabled={reordering || i === 0}
                      onClick={() => moveStage(i, -1)}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 2, color: i === 0 ? 'var(--border-strong)' : 'var(--muted)' }}>
                      <Icon name="arrowUp" size={14} />
                    </button>
                    <button type="button" title="Đưa xuống" disabled={reordering || i === stages.length - 1}
                      onClick={() => moveStage(i, 1)}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 2, color: i === stages.length - 1 ? 'var(--border-strong)' : 'var(--muted)' }}>
                      <Icon name="arrowDown" size={14} />
                    </button>
                  </span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 13.5 }}>{s.name}</span>
                    {s.hiredStage && <Badge kind="green" dot>Đã tuyển</Badge>}
                    {s.slaDays > 0 && <Badge kind="gold">Hạn {s.slaDays} ngày</Badge>}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                    {s.supportPerson ? `Hỗ trợ: ${s.supportPerson} · ` : ''}
                    {s.applicantCount} ứng viên đang ở bước này
                  </div>
                </div>
              </div>
            ))}
          </div>

          {hiddenStages.length > 0 && (
            <div style={{ maxWidth: 760, marginTop: 22 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 2 }}>
                Bước đã ẩn ({hiddenStages.length})
              </div>
              <p className="muted" style={{ fontSize: 12.5, margin: '0 0 10px' }}>
                Không hiển thị trên kanban CV và form chọn bước — dữ liệu ứng viên cũ
                giữ nguyên; bấm "Hiện lại" để đưa về quy trình.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {hiddenStages.map((s) => (
                  <div key={s.id} className="card"
                    onClick={() => setEditing(s)}
                    style={{
                      padding: '11px 14px', cursor: 'pointer', display: 'flex',
                      gap: 12, alignItems: 'center', opacity: 0.72,
                    }}>
                    <Icon name="eye-off" size={16} className="muted" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: 13.5 }}>{s.name}</span>
                        <Badge kind="gray">Đã ẩn</Badge>
                        {s.hiredStage && <Badge kind="green" dot>Đã tuyển</Badge>}
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
                        {s.applicantCount} ứng viên (kể cả lưu trữ) từng ở bước này
                      </div>
                    </div>
                    <button className="btn btn-ghost btn-sm"
                      onClick={(e) => { e.stopPropagation(); unhide(s); }}>
                      <Icon name="eye" size={14} />Hiện lại</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {editing !== null && (
        <StageEditor stage={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }} />
      )}
    </div>
  );
}
