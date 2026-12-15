#!/usr/bin/env python3
"""
Chạy trước khi khởi động Odoo để dọn sạch web asset attachments lỗi.
Áp dụng khi filestore local bị xóa nhưng Neon DB vẫn còn records cũ.
"""
import os
import sys
import psycopg2

DB_HOST = os.environ.get("DB_HOST") or os.environ.get("HOST") or "ep-cool-wave-aoam4gfh-pooler.c-2.ap-southeast-1.aws.neon.tech"
DB_PORT = int(os.environ.get("DB_PORT") or 5432)
DB_USER = os.environ.get("DB_USER") or os.environ.get("USER") or "neondb_owner"
DB_PASSWORD = os.environ.get("DB_PASSWORD") or os.environ.get("PASSWORD") or "npg_93IDXZaQneRu"
DB_NAME = os.environ.get("DB_NAME", "neondb")
DB_SSLMODE = os.environ.get("DB_SSLMODE", "require")
FILESTORE = f"/var/lib/odoo/.local/share/Odoo/filestore/{DB_NAME}"

def main():
    try:
        conn = psycopg2.connect(
            host=DB_HOST, port=DB_PORT, dbname=DB_NAME,
            user=DB_USER, password=DB_PASSWORD, sslmode=DB_SSLMODE,
            connect_timeout=10,
        )
    except Exception as e:
        print(f"[fix_stale_assets] Cannot connect to DB: {e}", file=sys.stderr)
        return

    cur = conn.cursor()

    # 1. Xóa web asset attachments (luôn regenerate được)
    cur.execute("DELETE FROM ir_attachment WHERE url LIKE '/web/assets/%'")
    n_assets = cur.rowcount

    # 2. Xóa attachments có store_fname nhưng file không còn trên disk
    cur.execute("SELECT id, store_fname FROM ir_attachment WHERE store_fname IS NOT NULL")
    stale_ids = []
    for row_id, store_fname in cur.fetchall():
        path = os.path.join(FILESTORE, store_fname[:2], store_fname)
        if not os.path.exists(path):
            stale_ids.append(row_id)

    if stale_ids:
        cur.execute(
            "DELETE FROM ir_attachment WHERE id = ANY(%s)",
            (stale_ids,),
        )

    # 3. Đánh dấu uninstalled cho các module hb_timeoff_* cũ đã gộp vào hocba_timeoff
    merged_modules = [
        'hb_timeoff_analytics', 'hb_timeoff_config', 'hb_timeoff_emergency',
        'hb_timeoff_medical_validation', 'hb_timeoff_policy',
        'hb_timeoff_schedule_conflict', 'hr_holidays_modern'
    ]
    cur.execute(
        "UPDATE ir_module_module SET state = 'uninstalled' WHERE name = ANY(%s) AND state != 'uninstalled'",
        (merged_modules,),
    )
    n_modules = cur.rowcount

    conn.commit()
    conn.close()

    print(f"[fix_stale_assets] Cleared {n_assets} web asset(s), {len(stale_ids)} stale filestore record(s), cleaned {n_modules} merged module(s)")

if __name__ == "__main__":
    main()
