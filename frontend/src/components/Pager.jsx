import { useEffect, useState } from 'react';

export const PAGE_SIZE = 15;

/** Phân trang phía client. `resetKey` đổi (bộ lọc/tìm kiếm) → về trang 1. */
export function usePaged(items, resetKey, size = PAGE_SIZE) {
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [resetKey]);
  const list = items || [];
  const totalPages = Math.max(1, Math.ceil(list.length / size));
  const safePage = Math.min(page, totalPages);
  const pageItems = list.slice((safePage - 1) * size, safePage * size);
  return { page: safePage, setPage, totalPages, pageItems, total: list.length, size, offset: (safePage - 1) * size };
}

/** Thanh phân trang theo mẫu "Thành phần lương". Ẩn khi ≤ 1 trang. */
export default function Pager({ page, totalPages, total, size = PAGE_SIZE, setPage, unit = 'bản ghi' }) {
  if (!total || total <= size) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const btn = (dis) => ({ border: 'none', background: 'none', fontWeight: 700, fontSize: 13, cursor: dis ? 'default' : 'pointer', color: dis ? '#CBD5E1' : '#0F172A', padding: '4px 6px' });
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', fontSize: 13 }}>
      <span style={{ color: '#64748B' }}>Hiển thị {from}–{to} / {total} {unit}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <button type="button" style={btn(page <= 1)} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button>
        <span style={{ fontWeight: 700, color: '#0F172A' }}>Trang {page} / {totalPages}</span>
        <button type="button" style={btn(page >= totalPages)} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Sau ›</button>
      </div>
    </div>
  );
}
