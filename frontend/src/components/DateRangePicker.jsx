/* Custom Soft Date Range Picker — thay thế popup <input type="date"> vuông cứng của trình duyệt.
   Bo tròn mềm mại (20px), chọn nhanh (7 ngày qua, Tháng này, Tháng trước), highlight khoảng ngày pastel. */
import { useState, useRef, useEffect } from 'react';

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toYmd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function fmtVi(ymd) {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

export default function DateRangePicker({ from, to, onChange }) {
  const [open, setOpen] = useState(false);
  const [viewDate, setViewDate] = useState(() => {
    const [y, m] = (from || toYmd(new Date())).split('-').map(Number);
    return new Date(y, m - 1, 1);
  });
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const wrapRef = useRef(null);

  useEffect(() => { setDraftFrom(from); setDraftTo(to); }, [from, to]);

  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    window.addEventListener('mousedown', h);
    return () => window.removeEventListener('mousedown', h);
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDow; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(toYmd(new Date(year, month, d)));

  const pickDay = (ymd) => {
    if (!draftFrom || (draftFrom && draftTo)) {
      setDraftFrom(ymd);
      setDraftTo('');
    } else if (ymd < draftFrom) {
      setDraftTo(draftFrom);
      setDraftFrom(ymd);
    } else {
      setDraftTo(ymd);
    }
  };

  const applyPreset = (f, t) => {
    setDraftFrom(f); setDraftTo(t);
    onChange(f, t);
    setOpen(false);
  };

  const today = new Date();
  const presets = [
    ['7 ngày qua', toYmd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6)), toYmd(today)],
    ['Tháng này', toYmd(new Date(today.getFullYear(), today.getMonth(), 1)), toYmd(new Date(today.getFullYear(), today.getMonth() + 1, 0))],
    ['Tháng trước', toYmd(new Date(today.getFullYear(), today.getMonth() - 1, 1)), toYmd(new Date(today.getFullYear(), today.getMonth(), 0))],
  ];

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button type="button" onClick={() => setOpen((o) => !o)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 14px',
          borderRadius: 12, border: '1px solid #E2E8F0', background: '#F8FAFC',
          fontSize: 13, fontWeight: 600, color: '#0F172A', cursor: 'pointer',
        }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
        <span>{fmtVi(from)}</span>
        <span style={{ color: '#94A3B8' }}>→</span>
        <span>{fmtVi(to)}</span>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: 320, zIndex: 60,
          background: '#FFFFFF', borderRadius: 20, border: '1px solid #E2E8F0',
          boxShadow: '0 20px 48px -12px rgba(15, 23, 42, 0.16)', padding: 16,
        }}>
          {/* Quick Presets */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            {presets.map(([lbl, f, t]) => (
              <button key={lbl} type="button" onClick={() => applyPreset(f, t)}
                style={{
                  border: 'none', borderRadius: 999, padding: '4px 10px', fontSize: 11.5,
                  fontWeight: 600, background: '#EEF2FF', color: '#4F46E5', cursor: 'pointer',
                }}>{lbl}</button>
            ))}
          </div>

          {/* Month Header */}
          <div className="between" style={{ marginBottom: 10 }}>
            <button type="button" onClick={() => setViewDate(new Date(year, month - 1, 1))}
              style={{ border: 'none', background: '#F1F5F9', borderRadius: 999, width: 28, height: 28, cursor: 'pointer', color: '#475569' }}>‹</button>
            <strong style={{ fontSize: 13.5, color: '#0F172A' }}>Tháng {month + 1}, {year}</strong>
            <button type="button" onClick={() => setViewDate(new Date(year, month + 1, 1))}
              style={{ border: 'none', background: '#F1F5F9', borderRadius: 999, width: 28, height: 28, cursor: 'pointer', color: '#475569' }}>›</button>
          </div>

          {/* Weekday Headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 6 }}>
            {DAYS.map((d) => (
              <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 700, color: '#94A3B8', padding: '4px 0' }}>{d}</div>
            ))}
          </div>

          {/* Day Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3 }}>
            {cells.map((ymd, idx) => {
              if (!ymd) return <div key={`e-${idx}`} />;
              const isStart = ymd === draftFrom;
              const isEnd = ymd === draftTo;
              const inRange = draftFrom && draftTo && ymd > draftFrom && ymd < draftTo;
              return (
                <button key={ymd} type="button" onClick={() => pickDay(ymd)}
                  style={{
                    height: 34, border: 'none', borderRadius: 999, fontSize: 12.5, cursor: 'pointer',
                    fontWeight: (isStart || isEnd) ? 700 : 500,
                    background: (isStart || isEnd) ? '#4F46E5' : inRange ? '#EEF2FF' : 'transparent',
                    color: (isStart || isEnd) ? '#FFFFFF' : inRange ? '#4F46E5' : '#334155',
                    transition: 'background 0.12s ease',
                  }}>
                  {Number(ymd.slice(8))}
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="between" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #F1F5F9' }}>
            <span className="muted" style={{ fontSize: 11.5 }}>{fmtVi(draftFrom)} → {fmtVi(draftTo || draftFrom)}</span>
            <button type="button" className="btn btn-primary btn-sm"
              onClick={() => { onChange(draftFrom, draftTo || draftFrom); setOpen(false); }}>
              Áp dụng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
