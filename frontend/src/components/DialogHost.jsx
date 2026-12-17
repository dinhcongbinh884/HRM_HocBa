/* Host render cho uiConfirm / uiAlert / uiPrompt (mount 1 lần ở main.jsx).
   Luôn xếp trên mọi Modal/Drawer hiện có (zIndex: 1000) và chặn phím Escape
   lan xuống modal bên dưới khi đang mở. */
import { useEffect, useRef, useState } from 'react';
import ModalHeader from './ModalHeader';
import { resolveActiveDialog, subscribeDialog } from '../utils/dialog';

export default function DialogHost() {
  const [dlg, setDlg] = useState(null);
  const [inputVal, setInputVal] = useState('');
  const inputRef = useRef(null);
  const primaryBtnRef = useRef(null);

  useEffect(() => subscribeDialog((next) => {
    setDlg(next);
    if (next && next.type === 'prompt') {
      setInputVal(next.defaultValue || '');
    }
  }), []);

  useEffect(() => {
    if (!dlg) return undefined;
    const t = setTimeout(() => {
      if (dlg.type === 'prompt' && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      } else if (primaryBtnRef.current) {
        primaryBtnRef.current.focus();
      }
    }, 0);
    return () => clearTimeout(t);
  }, [dlg]);

  useEffect(() => {
    if (!dlg) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (dlg.type === 'confirm') resolveActiveDialog(false);
        else if (dlg.type === 'prompt') resolveActiveDialog(null);
        else resolveActiveDialog(undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [dlg]);

  if (!dlg) return null;

  const cancel = () => {
    if (dlg.type === 'confirm') resolveActiveDialog(false);
    else if (dlg.type === 'prompt') resolveActiveDialog(null);
    else resolveActiveDialog(undefined);
  };

  const confirm = () => {
    if (dlg.type === 'confirm') resolveActiveDialog(true);
    else if (dlg.type === 'prompt') resolveActiveDialog(inputVal);
    else resolveActiveDialog(undefined);
  };

  const isError = dlg.type === 'alert' && dlg.variant === 'error';
  const isSuccess = dlg.type === 'alert' && dlg.variant === 'success';
  const isWarning = dlg.type === 'alert' && dlg.variant === 'warning';

  const messageBoxStyle = isError
    ? { padding: '10px 13px', background: 'var(--red-50)', border: '1px solid var(--red-100)', borderRadius: 10, color: 'var(--red-700)', fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-line' }
    : isSuccess
      ? { padding: '10px 13px', background: 'var(--green-50, #ecfdf5)', border: '1px solid var(--green-100, #d1fae5)', borderRadius: 10, color: 'var(--green-700, #047857)', fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-line' }
      : isWarning
        ? { padding: '10px 13px', background: 'var(--amber-50, #fffbeb)', border: '1px solid var(--amber-100, #fef3c7)', borderRadius: 10, color: 'var(--amber-700, #b45309)', fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-line' }
        : { fontSize: 13.5, color: 'var(--ink)', lineHeight: 1.5, whiteSpace: 'pre-line' };

  return (
    <div className="overlay" style={{ zIndex: 1000 }} onClick={cancel} role="dialog" aria-modal="true" aria-label={dlg.title}>
      <div
        className="modal"
        style={{ maxWidth: 440, width: '100%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <ModalHeader icon={dlg.icon} title={dlg.title} onClose={cancel} />
        <div style={{ padding: '18px 24px', display: 'grid', gap: 12 }}>
          <div style={messageBoxStyle}>{dlg.message}</div>
          {dlg.type === 'prompt' && (
            <input
              ref={inputRef}
              className="input"
              type="text"
              value={inputVal}
              placeholder={dlg.placeholder}
              onChange={(e) => setInputVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  confirm();
                }
              }}
              style={{ width: '100%' }}
            />
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '14px 24px', borderTop: '1px solid var(--border)' }}>
          {dlg.type !== 'alert' && (
            <button type="button" className="btn btn-ghost" onClick={cancel}>
              {dlg.cancelLabel}
            </button>
          )}
          <button
            ref={primaryBtnRef}
            type="button"
            className="btn btn-primary"
            onClick={confirm}
          >
            {dlg.type === 'alert' ? dlg.okLabel : dlg.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
