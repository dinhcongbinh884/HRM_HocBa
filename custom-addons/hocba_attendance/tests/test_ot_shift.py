import json

from odoo.tests.common import TransactionCase
from odoo.tests import tagged


@tagged('post_install', '-at_install')
class TestOtShift(TransactionCase):

    def setUp(self):
        super().setUp()
        self.emp = self.env['hr.employee'].create({
            'name': 'CTV OT', 'x_employment_status': 'ctv'})

    def _shift(self, **vals):
        base = {
            'employee_id': self.emp.id,
            'start': '2026-06-15 02:00:00', 'end': '2026-06-15 04:00:00',
            'shift_type': 'ot',
        }
        base.update(vals)
        return self.env['hocba.work_shift'].with_context(
            tz='Asia/Ho_Chi_Minh').create(base)

    def test_default_weekday(self):
        self.assertEqual(self._shift().rate, 1.5)

    def test_ctv_ignores_ot(self):
        self.assertEqual(self._shift(shift_type='ctv',ot_level='300').rate,1.0)

    def test_level_maps_to_rate(self):
        self.assertEqual(self._shift(ot_level='100').rate, 1.5)
        self.assertEqual(self._shift(start='2026-06-21 02:00:00',end='2026-06-21 04:00:00').rate, 2.0)

    def test_changing_level_does_not_override_schedule(self):
        s = self._shift()
        s.ot_level = '300'
        self.assertEqual(s.rate, 1.5)

    def test_holiday_priority(self):
        self.env['resource.calendar.leaves'].create({
            'name':'QA holiday','calendar_id':self.emp.resource_calendar_id.id,
            'date_from':'2026-06-15 00:00:00','date_to':'2026-06-15 10:00:00'})
        self.assertEqual(self._shift().rate, 3.0)

    def test_overlapping(self):
        from odoo.exceptions import ValidationError
        self._shift()
        with self.assertRaises(ValidationError):
            self._shift(shift_type='ctv')

    def test_do_check_non_official_in_window_not_flagged(self):
        from odoo import fields as f
        from datetime import timedelta
        Att = self.env['hocba.attendance'].with_context(tz='Asia/Ho_Chi_Minh')
        now = f.Datetime.now()
        # ca approved quanh thời điểm hiện tại (start = now)
        self.env['hocba.work_shift'].create({
            'employee_id': self.emp.id, 'state': 'approved', 'shift_type': 'ot',
            'ot_level': '150',
            'start': now, 'end': now + timedelta(hours=2)})
        self.emp.x_face_descriptor = json.dumps([0.1] * 128)
        res = Att.sudo()._do_check({
            'employee_id': self.emp.id, 'descriptor': [0.1] * 128, 'photo': False,
            'latitude': 0.0, 'longitude': 0.0}, 'in')
        self.assertFalse(res['out_of_window'])
        rec = Att.browse(res['record_id'])
        self.assertFalse(rec.needs_review)
