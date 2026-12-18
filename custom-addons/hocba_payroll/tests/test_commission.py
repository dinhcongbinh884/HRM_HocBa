from odoo.tests import tagged
from odoo.tests.common import TransactionCase
from odoo.exceptions import UserError
from ..models.commission import quote


@tagged('post_install','-at_install')
class TestCommission(TransactionCase):
    def setUp(self):
        super().setUp()
        self.cfg={
            'sale':[dict(lv='A1',base=6200000,pct=1.5,kpi=90000000)],
            'hcns':[dict(pct=80,com=500000),dict(pct=150,com=3000000)],
            'opsStaff':[dict(lv='Level 0',hv=0,pct=2),dict(lv='Level 1',hv=170,kpi=60000000,pct=3)],
            'leadSaleTeam':[dict(size='7',min=0.45)],
            'digital':dict(levels=[dict(lv='A1',rev=150000000,pct=.55)],
                           mere=[dict(lv='L1',mere=19,mult=70),dict(lv='L2',mere=10,mult=150)])}

    def test_sale_boundary(self):
        self.assertEqual(quote(self.cfg,dict(role='sale',revenue=89999999))['amount'],0)
        self.assertEqual(quote(self.cfg,dict(role='sale',revenue=90000000))['amount'],1350000)

    def test_marketing_limit(self):
        for ratio,expected in [(19,577500),(19.01,0),(0,1237500)]:
            self.assertEqual(quote(self.cfg,dict(role='digital',revenue=150000000,ratio=ratio))['amount'],expected)

    def test_ops(self):
        self.assertEqual(quote(self.cfg,dict(role='ops',revenue=55000000,students=100))['amount'],1100000)
        self.assertEqual(quote(self.cfg,dict(role='ops',revenue=60000000,students=170))['amount'],1800000)

    def test_team(self):
        self.assertEqual(quote(self.cfg,dict(role='lead_sale',revenue=1040000000,size=7,target=1040000000))['amount'],4680000)
        with self.assertRaises(UserError):
            quote(self.cfg,dict(role='lead_sale',revenue=1040000000,size=8,target=1040000000))

    def test_hiring(self):
        for hires,expected in [(0,0),(8,500000),(15,3000000)]:
            self.assertEqual(quote(self.cfg,dict(role='hcns',actual=hires,target=10))['amount'],expected)

    def test_missing_input_not_zero(self):
        for invalid in (None,'',-1,'NaN'):
            with self.assertRaises(UserError):
                quote(self.cfg,dict(role='sale',revenue=invalid))
