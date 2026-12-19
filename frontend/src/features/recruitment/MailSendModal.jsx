/* Modal gửi 1 mail mẫu cho 1 ứng viên — chọn mẫu, xem trước (render điền thông tin),
   chỉnh sửa nội dung rồi gửi. Dùng chung cho tab Offer & tab Danh sách PV. Owner: Việt.
   applicant: { id, name, email, jobName } · templates: [{ id, name }] */
import { useState, useRef } from 'react';
import Icon from '../../components/Icon';
import Modal from '../../components/Modal';
import { previewMailTemplate } from '../../api/recruitment';
import { renderForGmail, gmailComposeUrl, logSentMail } from './mailSend';

export default function MailSendModal({ applicant, templates, onClose, onSent }) {
  const [tmplId, setTmplId] = useState(() => (templates[0] ? String(templates[0].id) : ''));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [opened, setOpened] = useState(null);     // {subject, url} sau khi mở tab Gmail
  const [err, setErr] = useState(null);
  const [preview, setPreview] = useState(null);   // {subject, bodyHtml, emailTo, key}
  const [previewing, setPreviewing] = useState(false);
  const [subject, setSubject] = useState('');
  const bodyRef = useRef(null);
  const hasEmail = !!applicant.email;
  const selectedTmpl = templates.find((t) => String(t.id) === String(tmplId));
  const localOfferBlock = (
    (applicant.offerOrderState === 'submitted' || applicant.offerOrderState === 'returned')
    && selectedTmpl && /nhận việc|offer/i.test(selectedTmpl.name || '')
  ) ? `Đề xuất Offer đang ở trạng thái ${applicant.offerOrderState === 'submitted' ? 'chờ HR Manager duyệt' : 'bị trả lại chỉnh sửa'} — cần duyệt xong trước khi gửi Thư mời nhận việc.` : '';
  const offerBlockedMsg = (preview && preview.warning) || localOfferBlock;

  const onPickTmpl = (v) => { setTmplId(v); setPreview(null); };

  const doPreview = async () => {
    if (!tmplId) { setErr('Vui lòng chọn mẫu mail.'); return; }
    setPreviewing(true); setErr(null);
    try {
      const p = await previewMailTemplate(Number(tmplId), applicant.id);
      setSubject(p.subject || '');
      setPreview({ ...p, key: (preview?.key || 0) + 1 });
    } catch (e) { setErr(e.message || 'Không tạo được bản xem trước.'); } finally { setPreviewing(false); }
  };

  /* Mở tab Gmail soạn sẵn (to/subject/body). Người dùng bấm Gửi trong Gmail.

     Tab TRỐNG phải mở NGAY trong cú click, trước mọi `await`: render nội dung
     xong mới window.open là đã ra khỏi "user activation" của sự kiện ⇒ trình
     duyệt chặn popup (đúng lỗi "Trình duyệt chặn cửa sổ Gmail" gặp trước đây).
     Render xong thì trỏ tab đó sang Gmail.

     Không truyền 'noopener' vì cờ này làm window.open trả null — mất tay cầm để
     điều hướng; cắt liên kết bằng w.opener = null ngay sau khi mở.

     Vẫn bị chặn (popup blocker chặn cứng) thì không báo lỗi cụt: render xong rồi
     đưa sang màn xác nhận kèm link bấm tay — click vào thẻ <a> thì không bị chặn. */
  const openGmail = async () => {
    if (!tmplId) { setErr('Vui lòng chọn mẫu mail.'); return; }
    setBusy(true); setErr(null);
    const w = window.open('', '_blank');
    if (w) { try { w.opener = null; } catch (_) { /* trình duyệt chặn ghi, bỏ qua */ } }
    try {
      const override = preview
        ? { subject, bodyHtml: bodyRef.current ? bodyRef.current.innerHTML : preview.bodyHtml }
        : undefined;
      const { subject: subj, bodyText } = await renderForGmail(Number(tmplId), applicant.id, override);
      const url = gmailComposeUrl(applicant.email, subj, bodyText);
      if (w) w.location.replace(url);
      // Nhớ luôn mẫu đã dùng: BE cần templateId để biết có đẩy bước hay không
      // (Thư mời PV → Phỏng vấn · Thư mời nhận việc → Gửi Offer).
      setOpened({ subject: subj, url, tmplId: Number(tmplId), blocked: !w });
    } catch (e) {
      if (w) w.close();
      setErr(e.message || 'Không mở được Gmail.');
    } finally { setBusy(false); }
  };

  // Sau khi đã gửi trong Gmail → ghi lịch sử.
  const confirmSent = async () => {
    setBusy(true); setErr(null);
    try {
      await logSentMail([{ applicantId: applicant.id, subject: opened.subject, templateId: opened.tmplId }]);
      setResult({ sent: 1 });
      if (onSent) onSent();          // bước có thể vừa đổi ⇒ màn gọi tải lại
    } catch (e) { setErr(e.message || 'Không lưu được lịch sử.'); } finally { setBusy(false); }
  };

  const inp = {
    width: '100%', padding: '9px 12px', borderRadius: 10,
    border: '1px solid var(--border-strong)', background: '#fff',
    fontSize: 13.5, color: 'var(--ink)', outline: 'none', fontFamily: 'inherit',
  };

  return (
    <Modal onClose={onClose}>
      <div className="drawer-head" style={{ background: 'linear-gradient(120deg,var(--red-50),#fff)' }}>
        <div style={{ width: 48, height: 48, borderRadius: 12, background: 'var(--red-600)', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <Icon name="mail" size={22} />
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Gửi mail ứng viên</h2>
          <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{applicant.name}{applicant.jobName ? ' · ' + applicant.jobName : ''}</div>
        </div>
        <button className="icon-btn" onClick={onClose}><Icon name="x" size={20} /></button>
      </div>

      {result ? (
        <div style={{ padding: '28px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Đã ghi nhận đã gửi</div>
          <p className="muted" style={{ margin: 0 }}>
            Đã lưu lịch sử gửi mail tới <b>{applicant.email}</b>. Xem ở tab "Lịch sử gửi mail".
          </p>
          <button className="btn btn-primary" style={{ marginTop: 18 }} onClick={onClose}>Đóng</button>
        </div>
      ) : opened ? (
        <div style={{ padding: '24px' }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>
            {opened.blocked ? 'Thư đã soạn xong — mở Gmail bằng nút bên dưới' : 'Đã mở Gmail soạn thư'}</div>
          <p className="muted" style={{ margin: '0 0 14px', fontSize: 13.5, lineHeight: 1.6 }}>
            {opened.blocked ? (
              <>Trình duyệt chặn tab tự mở, nhưng nội dung thư tới <b>{applicant.email}</b> đã
                sẵn sàng — bấm <b>Mở Gmail</b> bên dưới (bấm tay thì không bị chặn).
                Gửi xong quay lại đây bấm <b>“Đã gửi — lưu lịch sử”</b>.</>
            ) : (
              <>Một tab Gmail đã mở sẵn thư tới <b>{applicant.email}</b> (tiêu đề &amp; nội dung điền sẵn).
                Bấm <b>Gửi</b> trong Gmail, rồi quay lại đây bấm <b>“Đã gửi — lưu lịch sử”</b>.</>
            )}
          </p>
          {err && <div style={{ color: 'var(--red-600)', fontSize: 12.5, marginBottom: 10 }}>{err}</div>}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <a className={opened.blocked ? 'btn btn-primary' : 'btn btn-soft'}
              href={opened.url} target="_blank" rel="noreferrer">
              <Icon name="mail" size={16} />{opened.blocked ? 'Mở Gmail' : 'Mở lại Gmail'}</a>
            <button className="btn btn-primary" onClick={confirmSent} disabled={busy} style={{ marginLeft: 'auto' }}>
              <Icon name="check" size={16} />{busy ? 'Đang lưu…' : 'Đã gửi — lưu lịch sử'}</button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="kv"><div className="k">Người nhận</div>
              <div className="v">{applicant.email
                ? applicant.email
                : <span style={{ color: 'var(--red-600)' }}>Ứng viên chưa có email — không gửi được</span>}</div>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.3px' }}>Mẫu mail</span>
              {templates.length === 0 ? (
                <span className="muted" style={{ fontSize: 13 }}>Chưa có mẫu mail nào. Tạo ở tab "Mail mẫu tuyển dụng".</span>
              ) : (
                <select style={inp} value={tmplId} onChange={(e) => onPickTmpl(e.target.value)}>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              )}
            </label>
            <div className="muted" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon name="check" size={14} />Bấm "Xem trước" để kiểm tra &amp; chỉnh sửa, rồi "Mở Gmail" để gửi bằng Gmail của bạn.
            </div>
            {offerBlockedMsg && (
              <div style={{ padding: '10px 13px', background: 'var(--red-50)', border: '1px solid #fecaca', borderRadius: 10, color: 'var(--red-700)', fontSize: 12.5, fontWeight: 600 }}>
                ⚠ {offerBlockedMsg}
              </div>
            )}

            {preview && (
              <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
                <div style={{ padding: '10px 14px', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>Tới</div>
                  <div style={{ fontSize: 13 }}>{preview.emailTo || '(trống)'}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginTop: 8, marginBottom: 3 }}>Tiêu đề</div>
                  <input value={subject} onChange={(e) => setSubject(e.target.value)}
                    style={{ width: '100%', padding: '6px 9px', borderRadius: 8, border: '1px solid var(--border-strong)', background: '#fff', fontSize: 13.5, fontWeight: 600, color: 'var(--ink)', outline: 'none', fontFamily: 'inherit' }} />
                </div>
                <div style={{ padding: '8px 10px' }}>
                  <div className="muted" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', margin: '2px 4px 6px' }}>Nội dung (có thể sửa)</div>
                  <div
                    key={preview.key}
                    ref={bodyRef}
                    contentEditable
                    suppressContentEditableWarning
                    style={{ padding: '12px 14px', minHeight: 120, maxHeight: '34vh', overflowY: 'auto', fontSize: 13.5, lineHeight: 1.6, border: '1px solid var(--border-strong)', borderRadius: 8, outline: 'none', background: '#fff' }}
                    dangerouslySetInnerHTML={{ __html: preview.bodyHtml || '<p>(Nội dung trống)</p>' }} />
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '14px 24px', borderTop: '1px solid var(--border)' }}>
            {err && <span style={{ color: 'var(--red-600)', fontSize: 12.5, marginRight: 'auto', alignSelf: 'center' }}>{err}</span>}
            <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Huỷ</button>
            <button className="btn btn-soft" onClick={doPreview} disabled={previewing || busy || !tmplId}>
              <Icon name="search" size={16} />{previewing ? 'Đang tạo…' : 'Xem trước'}</button>
            <button className="btn btn-primary" onClick={openGmail} disabled={busy || !tmplId || !hasEmail || !!offerBlockedMsg}>
              <Icon name="mail" size={16} />{busy ? 'Đang mở…' : 'Mở Gmail'}</button>
          </div>
        </>
      )}
    </Modal>
  );
}
