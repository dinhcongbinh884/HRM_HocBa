/* Thanh phân trang dùng chung cho mọi bảng dữ liệu dài trong HOCBA HRM. */
export default function PaginationBar({ page, pageSize, total, onChange, unit = 'bản ghi' }) {
  if (!total || total <= pageSize) return null;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = (safePage - 1) * pageSize + 1;
  const to = Math.min(safePage * pageSize, total);

  return (
    <div style={{
      padding: '10px 18px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC',
      display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, flexShrink: 0,
    }}>
      <span className="muted">
        Hiển thị {from}–{to} / {total} {unit}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" className="btn btn-sm" disabled={safePage <= 1}
          onClick={() => onChange(safePage - 1)}>‹ Trước</button>
        <span style={{ fontWeight: 600, padding: '0 8px', color: '#334155' }}>
          Trang {safePage} / {totalPages}
        </span>
        <button type="button" className="btn btn-sm" disabled={safePage >= totalPages}
          onClick={() => onChange(safePage + 1)}>Sau ›</button>
      </div>
    </div>
  );
}
