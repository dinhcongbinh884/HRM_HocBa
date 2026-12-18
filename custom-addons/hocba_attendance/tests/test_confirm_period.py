from datetime import timedelta
from unittest.mock import patch
from odoo import fields
from odoo.tests.common import TransactionCase
from odoo.tests import tagged
from odoo.exceptions import UserError


@tagged('post_install','-at_install')
class TestConfirmPeriod(TransactionCase):
    def setUp(self):
        super().setUp()
        self.period = self.env['hb.attendance.period'].create({'year':2037,'month':7,'state':'confirming'})
        self.emp = self.env['hr.employee'].create({'name':'QA','work_email':'qa@example.invalid'})
        self.c = self.env['hb.attendance.confirmation'].create({
            'employee_id':self.emp.id,'period_id':self.period.id,'summary_text':'QA'})
        self.now = fields.Datetime.now()

    def test_no_mail(self):
        self.c.reply_by = self.now-timedelta(days=1)
        with self.assertRaises(UserError):
            self.period.action_lock()

    def test_sent_expired(self):
        self.c.write({'sent_at':self.now-timedelta(days=3),'reply_by':self.now-timedelta(days=1)})
        self.period.action_lock()
        self.assertEqual(self.c.state,'auto_confirmed')

    def test_disputed(self):
        self.c.write({'state':'disputed','sent_at':self.now-timedelta(days=3),'reply_by':self.now-timedelta(days=1)})
        self.period._expire_pending()
        self.assertEqual(self.c.state,'disputed')
        with self.assertRaises(UserError):
            self.period.action_lock()

    def test_mock_mail(self):
        def accept(mail,**kw):
            mail.write({'state':'sent'})
        with patch.object(type(self.env['mail.mail']),'send',accept):
            self.assertEqual(self.period.action_send(), (1,0))
            deadline=self.c.reply_by
            self.assertEqual(self.period.action_send(), (0,0))
            self.assertEqual(self.period.action_send(remind=True),(1,0))
            self.assertEqual(self.c.reply_by, deadline)
            with self.assertRaises(UserError):
                self.period.action_lock()

    def test_failure(self):
        with patch.object(type(self.env['mail.mail']),'send',side_effect=UserError('offline')):
            self.assertEqual(self.period.action_send(), (0,1))
            self.assertFalse(self.c.sent_at)
            self.assertFalse(self.c.reply_by)
