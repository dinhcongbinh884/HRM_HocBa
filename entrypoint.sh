#!/bin/bash
set -e

# Railway and Render inject PORT for the web HTTP server.
# Ensure HTTP_PORT is used for Odoo HTTP server and DB_PORT is for PostgreSQL.
HTTP_PORT="${PORT:-8069}"
DB_PORT="${DB_PORT:-5432}"

# Neon PostgreSQL connection settings (read from .env / environment variables)
DB_HOST="${DB_HOST:-${HOST:-}}"
DB_USER="${DB_USER:-${USER:-}}"
DB_PASSWORD="${DB_PASSWORD:-${PASSWORD:-}}"
DB_NAME="${DB_NAME:-neondb}"
DB_SSLMODE="${DB_SSLMODE:-require}"

export DB_HOST DB_PORT DB_USER DB_PASSWORD DB_NAME DB_SSLMODE

# Clean up stale web asset attachments on rebuild (prevents 500 asset errors on ephemeral containers)
if [ -f /fix_stale_assets.py ]; then
    python3 /fix_stale_assets.py || true
fi

ODOO_DEFAULT_ARGS=(
    --http-interface="0.0.0.0"
    --http-port="$HTTP_PORT"
    --db_host="$DB_HOST"
    --db_port="$DB_PORT"
    --db_user="$DB_USER"
    --db_password="$DB_PASSWORD"
    --database="$DB_NAME"
    --db_sslmode="$DB_SSLMODE"
    --addons-path="/mnt/extra-addons,/usr/lib/python3/dist-packages/odoo/addons"
)

# Route execution depending on how container command was passed
if [ $# -eq 0 ]; then
    # No arguments passed (Railway, Render, plain container run)
    exec odoo "${ODOO_DEFAULT_ARGS[@]}"
elif [ "$1" = "odoo" ]; then
    # "odoo" passed as command with optional flags
    shift
    exec odoo "${ODOO_DEFAULT_ARGS[@]}" "$@"
elif [[ "$1" == -* ]]; then
    # Flags passed directly (e.g. -u hocba_payroll)
    exec odoo "${ODOO_DEFAULT_ARGS[@]}" "$@"
else
    # Custom shell command (e.g. bash, sh, python3)
    exec "$@"
fi
