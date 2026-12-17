/* Khối hướng dẫn thao tác thu gọn (Option B UX Redesign).
   Mặc định gập gọn thành 1 dòng nhẹ để màn hình thoáng; người mới bấm mở xem khi cần. */
import { useState } from 'react';
import Icon from '../../components/Icon';

export default function GuideNote({ title, steps, note }) {
  const [open, setOpen] = useState(false);

  return (
    <div style={{ marginTop: 18 }}>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => setOpen((v) => !v)}
        style={{ fontSize: 12.5, color: 'var(--muted)', padding: '6px 10px' }}
      >
        <Icon name="help-circle" size={14} />
        <span>{title || 'Hướng dẫn thao tác'}</span>
        <span style={{ fontSize: 11 }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div
          className="card"
          style={{
            marginTop: 8,
            padding: '14px 16px',
            borderLeft: '3px solid var(--red-600)',
          }}
        >
          <ol
            className="muted"
            style={{
              margin: 0,
              paddingLeft: 20,
              fontSize: 12.5,
              lineHeight: 1.7,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {steps.map(([stepTitle, body]) => (
              <li key={stepTitle}>
                <b style={{ color: 'var(--ink)' }}>{stepTitle}.</b> {body}
              </li>
            ))}
          </ol>
          {note && (
            <div className="muted" style={{ fontSize: 12, marginTop: 10, lineHeight: 1.6 }}>
              {note}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
