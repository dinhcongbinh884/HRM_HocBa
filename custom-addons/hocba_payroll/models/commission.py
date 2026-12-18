from decimal import Decimal, ROUND_HALF_UP
from odoo.exceptions import UserError


def quote(cfg, args):
    def number(x):
        if x is None or str(x).strip()=='':
            raise UserError('Chưa nhập đủ dữ liệu KPI.')
        try:
            n=Decimal(str(x))
        except ArithmeticError as exc:
            raise UserError('Dữ liệu KPI phải là số.') from exc
        if not n.is_finite() or n<0 or n>10**15:
            raise UserError('Dữ liệu KPI nằm ngoài phạm vi hợp lệ.')
        return n
    def best(rows, key, value):
        return max((r for r in rows if number(r[key])<=value),key=lambda r:number(r[key]),default=None)

    role=args.get('role')
    base=None
    level='Chưa đạt'
    money=Decimal(0)
    if role=='hcns':
        actual,target=number(args.get('actual')),number(args.get('target'))
        if not target or actual%1 or target%1:
            raise UserError('Nhập số người và chỉ tiêu nguyên dương.')
        row=best(cfg['hcns'],'pct',actual*100/target)
        if row:
            money=number(row['com'])
            level=str(row['pct'])+'%'
    else:
        rev=number(args.get('revenue'))
        if role=='sale':
            row=best(cfg['sale'],'kpi',rev)
            base=int(number((row or min(cfg['sale'],key=lambda r:number(r['kpi'])))['base']))
            if row:
                level=row['lv']
                money=rev*number(row['pct'])/100
        elif role in ('digital','content','lead_mkt'):
            ratio=number(args.get('ratio'))
            row=best(cfg[role]['levels'],'rev',rev)
            factor=min((r for r in cfg[role]['mere'] if number(r['mere'])>=ratio),
                       key=lambda r:number(r['mere']),default=None)
            if ratio>19:
                level='Vượt giới hạn 19%'
            elif not factor:
                raise UserError('Tỷ lệ chưa có mức tương ứng trong chính sách.')
            elif row:
                level=row['lv']+' × '+factor['lv']
                money=rev*number(row['pct'])*number(factor['mult'])/10000
        elif role=='ops':
            students=number(args.get('students'))
            if students%1:
                raise UserError('Số học viên phải nguyên.')
            levels=cfg['opsStaff']
            row=best([levels[0]]+[r for r in levels[1:] if number(r['kpi'])<=rev],'hv',students)
            if not row or (row==levels[0] and rev>60000000):
                raise UserError('Quy mô và doanh thu không cùng bậc. Cần đối chiếu.')
            level=row['lv']
            money=rev*number(row['pct'])/100
        elif role=='lead_sale':
            size=number(args.get('size'))
            target=number(args.get('target'))
            if not target or size%1 or size<1 or (size>7 and size not in (10,16,25)):
                raise UserError('Chưa có quy định cho quy mô hoặc chỉ tiêu này.')
            if rev>=target:
                team=cfg['leadSaleTeam'][[7,10,16,25].index(max(7,int(size)))]
                level=team['size']
                money=rev*number(team['min'])/100
        else:
            raise UserError('Nhóm KPI không hợp lệ.')
    return {'amount':int(money.quantize(Decimal('1'),rounding=ROUND_HALF_UP)), 'level':level,'base':base}
