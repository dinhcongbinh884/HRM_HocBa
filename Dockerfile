FROM odoo:19

USER root

# Install pymysql for CMS MySQL integration and psycopg2-binary
RUN pip install pymysql psycopg2-binary --break-system-packages

# Copy custom addons to ODOO addons directory
COPY custom-addons /mnt/extra-addons

# Copy helpers and entrypoint script
COPY tools/fix_stale_assets.py /fix_stale_assets.py
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

USER odoo

EXPOSE 8069 10000

ENTRYPOINT ["/entrypoint.sh"]
