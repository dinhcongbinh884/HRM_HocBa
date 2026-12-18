"""Employee payslip links require a signed-in owner and a valid token."""
import logging

from odoo import http, fields, _
from odoo.http import request, Response

_logger = logging.getLogger(__name__)


class PayrollPublicController(http.Controller):

    def _get_payslip_by_token(self, token):
        if not token:
            return None
        slip = request.env['hb.payslip'].sudo().search(
            [('x_access_token', '=', token)], limit=1,
        )
        from odoo.addons.hocba_attendance.workflow_access import permissions
        env = request.env
        if not slip or slip.employee_id != env.user.employee_id or not permissions(env)['personal']:
            return None
        return slip

    @http.route('/payslip/view/<string:token>', type='http',
                auth='user', methods=['GET'], csrf=False)
    def view_payslip(self, token, **kw):
        slip = self._get_payslip_by_token(token)
        if not slip:
            return request.render('hocba_payroll.payslip_public_not_found')

        return request.redirect(f'/hocba-hrm?payslip_id={slip.id}')

    @http.route('/payslip/view/<string:token>/confirm', type='http',
                auth='user', methods=['POST'], csrf=True)
    def confirm_payslip_public(self, token, **kw):
        slip = self._get_payslip_by_token(token)
        if not slip:
            return Response('Payslip not found.', status=404)

        now = fields.Datetime.now()
        if slip.payslip_run_id.state != 'draft' or not slip.x_email_sent or slip.x_employee_confirm != 'pending':
            return request.redirect(f'/payslip/view/{token}?msg=expired')
        if slip.x_confirm_deadline and now > slip.x_confirm_deadline:
            return request.redirect(f'/payslip/view/{token}?msg=expired')

        slip.sudo().write({
            'x_employee_confirm': 'confirmed',
            'x_auto_confirm': False,
            'x_confirmed_date': now,
        })
        slip.sudo().message_post(
            body=_('Nhân viên <b>%(name)s</b> đã <b>xác nhận (đồng ý)</b> phiếu lương.', name=slip.employee_id.name),
            message_type='comment',
            subtype_xmlid='mail.mt_note',
        )
        return request.redirect(f'/payslip/view/{token}?msg=confirmed')

    @http.route('/payslip/view/<string:token>/reject', type='http',
                auth='user', methods=['POST'], csrf=True)
    def reject_payslip_public(self, token, **kw):
        slip = self._get_payslip_by_token(token)
        if not slip:
            return Response('Payslip not found.', status=404)

        now = fields.Datetime.now()
        if slip.payslip_run_id.state != 'draft' or not slip.x_email_sent or slip.x_employee_confirm != 'pending':
            return request.redirect(f'/payslip/view/{token}?msg=expired')
        if slip.x_confirm_deadline and now > slip.x_confirm_deadline:
            return request.redirect(f'/payslip/view/{token}?msg=expired')

        feedback = kw.get('feedback', '').strip()
        if not feedback:
            return request.redirect(f'/payslip/view/{token}?msg=feedback_required')

        slip.sudo().write({
            'x_employee_confirm': 'rejected',
            'x_auto_confirm': False,
            'x_employee_feedback': feedback,
            'x_confirmed_date': now,
        })
        slip.sudo().message_post(
            body=_(
                'Nhân viên <b>%(name)s</b> đã gửi <b>phản hồi / khiếu nại</b> phiếu lương. Lý do: %(fb)s',
                name=slip.employee_id.name, fb=feedback,
            ),
            message_type='comment',
            subtype_xmlid='mail.mt_note',
        )
        return request.redirect(f'/payslip/view/{token}?msg=rejected')
