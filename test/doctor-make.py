"""Builds the 50 workbooks for doctor-bench.js: ten kinds of sheets as people keep them, each with mistakes put in on
purpose and written down in truth.json. All names and numbers are invented. LibreOffice works the results out, so that
they do not come from the program under test. Books 1 to 25 come from five kinds of sheets, 26 to 50 from five others.

    python3 test/doctor-make.py FOLDER
"""
import datetime as dt, json, os, random, subprocess, sys
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter as L

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
TOWNS = 'Ashford Brill Corby Dunmore Elstow Farley Girton Hexham Ilkley Jarrow Kelso Ludlow Marlow Neston Oakham Penrith Quorn Ripon Selby Thirsk'.split()
THINGS = 'Lamp Desk Chair Shelf Rug Clock Vase Mirror Frame Basket Stool Bench Kettle Plate Bowl Mug Tray Candle Blanket Cushion'.split()


class Book:
    def __init__(self, seed):
        self.r, self.wb, self.truth, self.can = random.Random(seed), Workbook(), [], []
        self.ws = self.wb.active
        self.money = self.r.choice(['"$"#,##0.00', '#,##0.00 "€"', '#,##0.00', '[$£-809]#,##0.00'])
        self.other = '#,##0.00 "€"' if '"$"' in self.money or '£' in self.money else '"$"#,##0.00'

    def put(self, ws, at, v, f=None, bold=False):
        c = ws[at]
        c.value = v
        if f: c.number_format = f
        if bold: c.font = Font(bold=True)
        return c

    def heads(self, ws, row, names, col=1):
        for i, n in enumerate(names): self.put(ws, f'{L(col + i)}{row}', n, bold=True)

    def fault(self, kind, ws, cells, near=(), late=None):
        self.truth.append(dict(kind=kind, sheet=ws.title, cells=list(cells), near=list(near), **({'late': late} if late else {})))

    # Mistakes that go into any column of formulas or numbers.
    def typed(self, ws, col, rows, value):
        r = self.r.choice(rows[1:-1])
        f = ws[f'{col}{r}'].number_format
        self.put(ws, f'{col}{r}', value, f)
        self.fault('typed', ws, [f'{col}{r}'])

    def odd(self, ws, col, rows, make):
        r = self.r.choice(rows[1:-1])
        self.put(ws, f'{col}{r}', make(r), ws[f'{col}{r}'].number_format)
        self.fault('odd', ws, [f'{col}{r}'])

    def text(self, ws, col, rows, style=None):
        r = self.r.choice(rows)
        v = ws[f'{col}{r}'].value
        s = self.r.choice([lambda x: f'{x} ', lambda x: f'{x}\u00a0', lambda x: f'{x:,.2f}', lambda x: f'{x}'])(v)
        self.put(ws, f'{col}{r}', s, self.r.choice(['@', 'General']))
        self.fault('text', ws, [f'{col}{r}'])

    def hide(self, ws, rows, users, on=None):
        n = self.r.choice([1, 2, 3])
        a = self.r.choice(rows[2:-n - 1])
        for r in range(a, a + n): ws.row_dimensions[r].hidden = True
        self.fault('hidden', on or ws, users)

    def coin(self, ws, col, rows):
        r = self.r.choice(rows[1:-1])
        ws[f'{col}{r}'].number_format = self.other
        self.fault('units', ws, [f'{col}{r}'])

    def day(self, ws, col, rows):
        r = self.r.choice(rows[1:-1])
        d = ws[f'{col}{r}'].value
        s = self.r.choice(['%d/%m/%Y', '%d.%m.%Y', '%b %d, %Y', '%Y-%m-%d'])
        self.put(ws, f'{col}{r}', d.strftime(s), 'General')
        self.fault('dates', ws, [f'{col}{r}'])


def days(b, n, start=None):
    d = start or dt.date(2026, b.r.randint(1, 6), b.r.randint(1, 20))
    l = []
    for _ in range(n):
        l.append(d)
        d += dt.timedelta(days=b.r.randint(0, 5))
    return l


def invoices(b, v):
    """A list of invoices with tax and a total."""
    ws, top, n = b.ws, 1 + v % 3 * 2, 14 + 9 * v
    ws.title = 'Invoices'
    if top > 1: b.put(ws, 'A1', 'Invoices, first half', bold=True)
    b.heads(ws, top, ['Date', 'No.', 'Customer', 'Net', 'VAT rate', 'VAT', 'Gross'])
    rows = list(range(top + 1, top + 1 + n))
    for r, d in zip(rows, days(b, n)):
        b.put(ws, f'A{r}', d, 'yyyy-mm-dd'); b.put(ws, f'B{r}', f'00{r + 410}'); b.put(ws, f'C{r}', b.r.choice(TOWNS) + ' Ltd')
        b.put(ws, f'D{r}', round(b.r.uniform(80, 4200), 2), b.money); b.put(ws, f'E{r}', b.r.choice([0.05, 0.2, 0.2]), '0%')
        b.put(ws, f'F{r}', f'=D{r}*E{r}', b.money); b.put(ws, f'G{r}', f'=D{r}+F{r}', b.money)
    t = rows[-1] + 2
    b.put(ws, f'C{t}', 'Total', bold=True)
    for c in 'DFG': b.put(ws, f'{c}{t}', f'=SUM({c}{rows[0]}:{c}{rows[-1]})', b.money, True)

    def short():
        k = b.r.choice([1, 2])
        ws[f'G{t}'].value = f'=SUM(G{rows[0]}:G{rows[-1] - k})'
        b.fault('short', ws, [f'G{t}'], [f'G{rows[-1]}'])
    b.can = [lambda: b.typed(ws, 'F', rows, round(b.r.uniform(10, 400), 2)), short, lambda: b.odd(ws, 'G', rows, lambda r: f'=D{r}+F{r - 1}'), lambda: b.text(ws, 'D', rows[2:-2]),
             lambda: b.coin(ws, 'D', rows), lambda: b.day(ws, 'A', rows), lambda: b.hide(ws, rows, [f'D{t}', f'F{t}', f'G{t}']),
             lambda: b.fault('ring', ws, [f'D{t}'], late=dict(cell=f'D{t}', f=f'SUM(D{rows[0]}:D{t})', v=0)),
             lambda: b.fault('links', ws, [f'E{rows[3]}'], late=dict(cell=f'E{rows[3]}', link='rates-2024.xlsx'))]


def budget(b, v):
    """Months across, costs down, a second sheet that sums up."""
    ws, months = b.ws, 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()[:6 + v]
    ws.title = 'Budget'
    b.put(ws, 'A1', 'Budget 2026', bold=True)
    b.heads(ws, 3, ['Item'] + months + ['Year'])
    names = b.r.sample(['Rent', 'Heating', 'Salaries', 'Travel', 'Software', 'Insurance', 'Phones', 'Post', 'Cleaning', 'Training', 'Advertising', 'Repairs'], 8)
    rows = list(range(4, 12)); last, y = L(len(months) + 1), L(len(months) + 2)
    for r, n in zip(rows, names):
        b.put(ws, f'A{r}', n)
        base = b.r.uniform(300, 9000)
        for i in range(len(months)): b.put(ws, f'{L(i + 2)}{r}', round(base * b.r.uniform(0.8, 1.2)), '#,##0')
        b.put(ws, f'{y}{r}', f'=SUM(B{r}:{last}{r})', '#,##0')
    b.put(ws, 'A13', 'Total', bold=True)
    b.put(ws, 'A14', 'So far')
    for i in range(len(months) + 1): b.put(ws, f'{L(i + 2)}13', f'=SUM({L(i + 2)}4:{L(i + 2)}11)', '#,##0', True)
    for i in range(len(months)): b.put(ws, f'{L(i + 2)}14', f'=SUM($B$13:{L(i + 2)}13)', '#,##0')
    s = b.wb.create_sheet('Summary')
    b.heads(s, 1, ['What', 'Amount'])
    b.put(s, 'A2', 'Whole year'); b.put(s, 'B2', f'=Budget!{y}13', '#,##0')
    b.put(s, 'A3', 'Monthly average'); b.put(s, 'B3', f'=B2/{len(months)}', '#,##0')
    b.put(s, 'A4', 'Reserve of 5%'); b.put(s, 'B4', '=B2*0.05', '#,##0')
    b.put(s, 'A5', 'Together'); b.put(s, 'B5', '=B2+B4', '#,##0')

    def short():
        r = b.r.choice(rows[1:-1])
        ws[f'{y}{r}'].value = f'=SUM(B{r}:{L(len(months))}{r})'
        b.fault('short', ws, [f'{y}{r}'], [f'{last}{r}'])

    def typed():
        c = L(b.r.randint(3, len(months)))
        b.put(ws, f'{c}13', b.r.randint(9000, 30000), '#,##0', True)
        b.fault('typed', ws, [f'{c}13'])

    def odd():
        r = b.r.choice(rows[1:-1])
        ws[f'{y}{r}'].value = f'=SUM(B{r}:{last}{r})*1.02'
        b.fault('odd', ws, [f'{y}{r}'])
    b.can = [typed, short, odd, lambda: b.text(ws, L(b.r.randint(2, len(months))), rows), lambda: b.hide(ws, rows, [f'{L(i + 2)}13' for i in range(len(months) + 1)]),
             lambda: b.fault('ring', s, ['B2', 'B4', 'B5'], late=dict(cell='B2', f='B5', v=0)), lambda: b.fault('links', ws, ['B6'], late=dict(cell='B6', link='salaries.xlsx'))]


def payroll(b, v):
    """Hours and wages, with a tax table that rightly takes the nearest step."""
    ws, n = b.ws, 10 + 6 * v
    ws.title = 'Payroll'
    b.heads(ws, 1, ['Staff no.', 'Name', 'Hours', 'Rate', 'Wage', 'Tax rate', 'Tax', 'Paid out'])
    rows = list(range(2, n + 2))
    t = b.wb.create_sheet('Tax')
    b.heads(t, 1, ['From', 'Rate'])
    for i, (a, q) in enumerate([(0, 0), (800, 0.1), (1600, 0.18), (2800, 0.25), (4000, 0.32)]): b.put(t, f'A{i + 2}', a, '#,##0'); b.put(t, f'B{i + 2}', q, '0%')
    for r in rows:
        b.put(ws, f'A{r}', f'0{r + 100}'); b.put(ws, f'B{r}', b.r.choice(TOWNS)); b.put(ws, f'C{r}', b.r.randint(20, 180)); b.put(ws, f'D{r}', b.r.choice([14.5, 16, 18.25, 22, 27.4]), b.money)
        b.put(ws, f'E{r}', f'=C{r}*D{r}', b.money); b.put(ws, f'F{r}', f'=VLOOKUP(E{r},Tax!$A$2:$B$6,2)', '0%'); b.put(ws, f'G{r}', f'=E{r}*F{r}', b.money); b.put(ws, f'H{r}', f'=E{r}-G{r}', b.money)
    z = rows[-1] + 1
    b.put(ws, f'B{z}', 'Total', bold=True)
    for c in 'CEGH': b.put(ws, f'{c}{z}', f'=SUM({c}2:{c}{rows[-1]})', None if c == 'C' else b.money, True)

    def rounding():
        for r in rows: ws[f'G{r}'].value = f'=ROUND(E{r}*F{r},-1)'
        b.fault('rounding', ws, [f'G{r}' for r in rows])

    def short():
        ws[f'E{z}'].value = f'=SUM(E2:E{rows[-1] - 1})'
        b.fault('short', ws, [f'E{z}'], [f'E{rows[-1]}'])
    b.can = [lambda: b.typed(ws, 'E', rows, b.r.randint(500, 3000)), rounding, short, lambda: b.odd(ws, 'H', rows, lambda r: f'=E{r}-F{r}'), lambda: b.text(ws, 'C', rows[1:-1]), lambda: b.coin(ws, 'D', rows),
             lambda: b.hide(ws, rows, [f'{c}{z}' for c in 'CEGH']), lambda: b.fault('ring', ws, [f'E{rows[2]}', f'F{rows[2]}', f'G{rows[2]}', f'H{rows[2]}'], late=dict(cell=f'E{rows[2]}', f=f'C{rows[2]}*D{rows[2]}+H{rows[2]}', v=0))]


def orders(b, v):
    """Orders that look their prices up on another sheet."""
    ws, n = b.ws, 18 + 11 * v
    ws.title = 'Orders'
    p = b.wb.create_sheet('Prices')
    b.heads(p, 1, ['Article', 'Name', 'Price'])
    goods = b.r.sample(THINGS, 14)
    keys = [f'{g[:2].upper()}-{b.r.randint(10, 99)}' for g in goods]
    for i, g in enumerate(goods): b.put(p, f'A{i + 2}', keys[i]); b.put(p, f'B{i + 2}', g); b.put(p, f'C{i + 2}', round(b.r.uniform(4, 240), 2), b.money)
    b.heads(ws, 1, ['Date', 'Article', 'Quantity', 'Price', 'Amount'])
    rows = list(range(2, n + 2))
    for r, d in zip(rows, days(b, n)):
        b.put(ws, f'A{r}', d, 'dd/mm/yyyy'); b.put(ws, f'B{r}', b.r.choice(keys)); b.put(ws, f'C{r}', b.r.randint(1, 60))
        b.put(ws, f'D{r}', f'=VLOOKUP(B{r},Prices!$A$2:$C$15,3,FALSE)', b.money); b.put(ws, f'E{r}', f'=C{r}*D{r}', b.money)
    b.put(ws, 'G1', 'Pieces'); b.put(ws, 'H1', f'=SUM(C2:C{rows[-1]})'); b.put(ws, 'G2', 'Turnover'); b.put(ws, 'H2', f'=SUM(E2:E{rows[-1]})', b.money, True)
    b.put(ws, 'G3', 'Average order'); b.put(ws, 'H3', f'=AVERAGE(E2:E{rows[-1]})', b.money)

    def nearest():
        for r in rows: ws[f'D{r}'].value = f'=VLOOKUP(B{r},Prices!$A$2:$C$15,3)' if v % 2 else f'=VLOOKUP(B{r},Prices!$A$2:$C$15,3,TRUE)'
        b.fault('nearest', ws, [f'D{r}' for r in rows])

    def short():
        ws['H2'].value = f'=SUM(E2:E{rows[-1] - b.r.randint(1, 3)})'
        b.fault('short', ws, ['H2'], [f'E{rows[-1]}'])

    def table():
        for r in rows: ws[f'D{r}'].value = f'=VLOOKUP(B{r},Prices!$A$2:$C$13,3,FALSE)'
        b.fault('short', ws, [f'D{r}' for r in rows], ['A14'])

    def unseen():
        p.sheet_state = 'hidden'
        b.fault('hidden', ws, [f'D{r}' for r in rows])
    b.can = [nearest, short, table, unseen, lambda: b.typed(ws, 'D', rows, round(b.r.uniform(5, 200), 2)), lambda: b.odd(ws, 'E', rows, lambda r: f'=C{r}*D{r}*0.9'), lambda: b.text(ws, 'C', rows[1:-1]), lambda: b.day(ws, 'A', rows),
             lambda: b.fault('links', ws, [f'C{rows[4]}'], late=dict(cell=f'C{rows[4]}', link='shop-export.xlsx'))]


def loan(b, v):
    """A loan paid back month by month, where each row builds on the one above."""
    ws, n = b.ws, 24 + 12 * v
    ws.title = 'Loan'
    for i, (k, x, f) in enumerate([('Amount', 1000 * b.r.randint(20, 90), b.money), ('Rate a year', b.r.choice([0.035, 0.042, 0.051]), '0.0%'), ('Months', n, '0'), ('Payment', f'=-PMT(B2/12,B3,B1)', b.money)]): b.put(ws, f'A{i + 1}', k); b.put(ws, f'B{i + 1}', x, f)
    b.heads(ws, 7, ['Month', 'Due', 'Interest', 'Paid back', 'Balance'])
    rows = list(range(8, 8 + n))
    d = dt.date(2026, 1, 1)
    for i, r in enumerate(rows):
        b.put(ws, f'A{r}', i + 1); b.put(ws, f'B{r}', dt.date(2026 + i // 12, i % 12 + 1, 1), 'mmm yyyy')
        b.put(ws, f'C{r}', f'=E{r - 1}*$B$2/12' if i else '=B1*$B$2/12', b.money); b.put(ws, f'D{r}', f'=$B$4-C{r}', b.money); b.put(ws, f'E{r}', f'=E{r - 1}-D{r}' if i else f'=B1-D{r}', b.money)
    z = rows[-1] + 2
    b.put(ws, f'A{z}', 'Total')
    for c in 'CD': b.put(ws, f'{c}{z}', f'=SUM({c}8:{c}{rows[-1]})', b.money, True)

    def short():
        ws[f'C{z}'].value = f'=SUM(C8:C{rows[-1] - 1})'
        b.fault('short', ws, [f'C{z}'], [f'C{rows[-1]}'])

    def rounding():
        for r in rows: ws[f'C{r}'].value = '=ROUND(' + ws[f'C{r}'].value[1:] + ',0)'
        b.fault('rounding', ws, [f'C{r}' for r in rows])
    b.can = [short, lambda: b.typed(ws, 'C', rows[2:], b.r.randint(20, 90)), lambda: b.odd(ws, 'D', rows, lambda r: f'=$B$4-C{r - 1}'), lambda: b.day(ws, 'B', rows), lambda: b.hide(ws, rows, [f'C{z}', f'D{z}']),
             lambda: b.fault('ring', ws, [f'C{z}'], late=dict(cell=f'C{z}', f=f'SUM(C8:C{z})', v=0)), lambda: b.fault('links', ws, ['B2'], late=dict(cell='B2', link='bank-rates.xlsx'))]


# ---- the other half ------------------------------------------------------------------------------------------------

def stock(b, v):
    """A store room: how much is there, what it is worth, what has to be ordered."""
    ws, n = b.ws, 16 + 8 * v
    ws.title = 'Stock'
    b.put(ws, 'B2', 'Stock at the end of the month', bold=True)
    b.heads(ws, 4, ['Code', 'Article', 'In stock', 'Unit', 'Cost', 'Value', 'Least', 'Order'], 2)
    rows = list(range(5, 5 + n))
    for r in rows:
        b.put(ws, f'B{r}', f'0{b.r.randint(1000, 9999)}'); b.put(ws, f'C{r}', b.r.choice(THINGS)); b.put(ws, f'D{r}', b.r.randint(0, 300)); b.put(ws, f'E{r}', 'pcs'); b.put(ws, f'F{r}', round(b.r.uniform(1, 90), 2), b.money)
        b.put(ws, f'G{r}', f'=D{r}*F{r}', b.money); b.put(ws, f'H{r}', b.r.choice([20, 40, 60])); b.put(ws, f'I{r}', f'=IF(D{r}<H{r},H{r}-D{r},0)')
    z = rows[-1] + 1
    b.put(ws, f'C{z}', 'Total', bold=True); b.put(ws, f'D{z}', f'=SUM(D5:D{rows[-1]})'); b.put(ws, f'G{z}', f'=SUM(G5:G{rows[-1]})', b.money, True); b.put(ws, f'I{z}', f'=SUM(I5:I{rows[-1]})')

    def units():
        r = b.r.choice(rows[1:-1]); ws[f'E{r}'].value = 'kg'
        for q in rows[:len(rows) // 3]: ws[f'E{q}'].value = 'kg'
        b.fault('units', ws, [f'D{z}'], [f'E{r}'])

    def words():
        r = b.r.choice(rows[1:-1])
        b.put(ws, f'D{r}', f'{b.r.randint(2, 40)} boxes')
        b.fault('units', ws, [f'D{r}'])

    def short():
        ws[f'G{z}'].value = f'=SUM(G5:G{rows[-1] - 2})'
        b.fault('short', ws, [f'G{z}'], [f'G{rows[-1]}'])
    b.can = [units, short, words, lambda: b.typed(ws, 'G', rows, b.r.randint(100, 9000)), lambda: b.odd(ws, 'I', rows, lambda r: f'=IF(D{r}<H{r},H{r},0)'), lambda: b.text(ws, 'F', rows[1:-1]), lambda: b.hide(ws, rows, [f'D{z}', f'G{z}', f'I{z}']),
             lambda: b.fault('ring', ws, [f'G{z}'], late=dict(cell=f'G{z}', f=f'SUM(G5:G{z})', v=0)), lambda: b.fault('links', ws, [f'F{rows[5]}'], late=dict(cell=f'F{rows[5]}', link='supplier/list.xlsx'))]


def hours(b, v):
    """Who worked how long, put together by person on a second sheet."""
    ws, n = b.ws, 30 + 14 * v
    ws.title = 'Log'
    b.heads(ws, 1, ['Day', 'Person', 'Task', 'Start', 'End', 'Hours', 'Rate', 'Cost'])
    rows, who = list(range(2, n + 2)), b.r.sample(TOWNS, 5)
    for r, d in zip(rows, days(b, n)):
        a = b.r.randint(7, 11); e = a + b.r.randint(2, 8) + 0.25
        b.put(ws, f'A{r}', d, 'mm/dd/yyyy'); b.put(ws, f'B{r}', b.r.choice(who)); b.put(ws, f'C{r}', b.r.choice(['Plan', 'Build', 'Check'])); b.put(ws, f'D{r}', a, '0.00'); b.put(ws, f'E{r}', e, '0.00')
        b.put(ws, f'F{r}', f'=E{r}-D{r}', '0.00'); b.put(ws, f'G{r}', b.r.choice([55, 70, 85]), b.money); b.put(ws, f'H{r}', f'=F{r}*G{r}', b.money)
    s = b.wb.create_sheet('By person')
    b.heads(s, 1, ['Person', 'Hours', 'Cost'])
    for i, w in enumerate(who): b.put(s, f'A{i + 2}', w); b.put(s, f'B{i + 2}', f'=SUMIF(Log!$B$2:$B${rows[-1]},A{i + 2},Log!$F$2:$F${rows[-1]})', '0.00'); b.put(s, f'C{i + 2}', f'=SUMIF(Log!$B$2:$B${rows[-1]},A{i + 2},Log!$H$2:$H${rows[-1]})', b.money)
    b.put(s, 'A8', 'All'); b.put(s, 'B8', '=SUM(B2:B6)', '0.00', True); b.put(s, 'C8', '=SUM(C2:C6)', b.money, True)

    def short():
        k = rows[-1] - b.r.randint(1, 6)
        for i in range(5): s[f'C{i + 2}'].value = f'=SUMIF(Log!$B$2:$B${k},A{i + 2},Log!$H$2:$H${k})'
        b.fault('short', s, [f'C{i + 2}' for i in range(5)], [f'H{rows[-1]}'])

    def rounding():
        for r in rows: ws[f'H{r}'].value = f'=ROUNDUP(F{r}*G{r},-1)'
        s['C8'].value = f'=SUM(Log!H2:H{rows[-1]})'
        b.fault('rounding', ws, [f'H{r}' for r in rows])

    def turned():
        c = [r for r in rows[1:-1] if ws[f'A{r}'].value.day <= 12 and ws[f'A{r}'].value.day != ws[f'A{r}'].value.month and abs(ws[f'A{r}'].value.day - ws[f'A{r}'].value.month) > 1]
        r = b.r.choice(c); d = ws[f'A{r}'].value
        ws[f'A{r}'].value = dt.date(d.year, d.day, d.month)
        b.fault('dates', ws, [f'A{r}'])
    b.can = [short, rounding, turned, lambda: b.typed(ws, 'H', rows, b.r.randint(90, 900)), lambda: b.odd(ws, 'F', rows, lambda r: f'=E{r}-D{r}-0.5'), lambda: b.text(ws, 'E', rows[1:-1]), lambda: b.day(ws, 'A', rows), lambda: b.coin(ws, 'G', rows),
             lambda: b.hide(ws, rows, ['C2', 'C3', 'C4', 'C5', 'C6', 'B2'], s)]


def travel(b, v):
    """Expenses in several currencies, each with its rate, which is how it should be."""
    ws, n = b.ws, 12 + 7 * v
    ws.title = 'Travel'
    b.heads(ws, 2, ['When', 'What', 'Paid', 'Currency', 'Rate', 'In euros', 'Own share', 'Refund'])
    x = b.wb.create_sheet('Rates')
    b.heads(x, 1, ['Currency', 'Rate'])
    for i, (c, q) in enumerate([('USD', 0.92), ('EUR', 1), ('GBP', 1.17), ('CHF', 1.04)]): b.put(x, f'A{i + 2}', c); b.put(x, f'B{i + 2}', q, '0.0000')
    rows, E = list(range(3, 3 + n)), '#,##0.00 "€"'
    for r, d in zip(rows, days(b, n)):
        b.put(ws, f'A{r}', d, 'd mmm yyyy'); b.put(ws, f'B{r}', b.r.choice(['Train', 'Hotel', 'Taxi', 'Dinner', 'Flight'])); b.put(ws, f'C{r}', round(b.r.uniform(8, 700), 2), '#,##0.00'); b.put(ws, f'D{r}', b.r.choice(['USD', 'EUR', 'GBP', 'CHF']))
        b.put(ws, f'E{r}', f'=INDEX(Rates!$B$2:$B$5,MATCH(D{r},Rates!$A$2:$A$5,0))', '0.0000'); b.put(ws, f'F{r}', f'=C{r}*E{r}', E); b.put(ws, f'G{r}', b.r.choice([0, 0, 0.1, 0.05]), '0%'); b.put(ws, f'H{r}', f'=F{r}*(1-G{r})', E)
    z = rows[-1] + 1
    b.put(ws, f'B{z}', 'Sum', bold=True); b.put(ws, f'F{z}', f'=SUM(F3:F{rows[-1]})', E, True); b.put(ws, f'H{z}', f'=SUM(H3:H{rows[-1]})', E, True)

    def nearest():
        for r in rows: ws[f'E{r}'].value = f'=INDEX(Rates!$B$2:$B$5,MATCH(D{r},Rates!$A$2:$A$5))'
        b.fault('nearest', ws, [f'E{r}' for r in rows])

    def blind():
        ws[f'C{z}'].value = f'=SUM(C3:C{rows[-1]})'
        ws[f'C{z}'].number_format = '#,##0.00'
        b.fault('units', ws, [f'C{z}'])

    def share():
        r = b.r.choice(rows[1:-1]); ws[f'G{r}'].value = 5
        for q in rows[::2]:
            if q != r: ws[f'G{q}'].value = 0.1
        b.fault('units', ws, [f'G{r}'])

    def short():
        ws[f'H{z}'].value = f'=SUM(H3:H{rows[-1] - 1})'
        b.fault('short', ws, [f'H{z}'], [f'H{rows[-1]}'])
    b.can = [nearest, blind, short, share, lambda: b.typed(ws, 'E', rows, 0.88), lambda: b.typed(ws, 'F', rows, b.r.randint(20, 500)), lambda: b.odd(ws, 'H', rows, lambda r: f'=F{r}*(1+G{r})'), lambda: b.text(ws, 'C', rows[1:-1]), lambda: b.day(ws, 'A', rows), lambda: b.hide(ws, rows, [f'F{z}', f'H{z}']),
             lambda: b.fault('links', x, ['B2'], late=dict(cell='B2', link='ecb.xlsx'))]


def forecast(b, v):
    """Years across; each row has its own formula, and that is no mistake."""
    ws, n = b.ws, 5 + v
    ws.title = 'Forecast'
    b.put(ws, 'A1', 'Plan', bold=True)
    b.put(ws, 'A2', 'Growth'); b.put(ws, 'B2', 0.06, '0%'); b.put(ws, 'A3', 'Cost of goods'); b.put(ws, 'B3', 0.42, '0%'); b.put(ws, 'A4', 'Tax'); b.put(ws, 'B4', 0.25, '0%')
    b.put(ws, 'A6', 'Year', bold=True)
    names = ['Sales', 'Goods', 'Gross profit', 'Staff', 'Rent', 'Other', 'Costs', 'Profit before tax', 'Tax due', 'Profit']
    for i, x in enumerate(names): b.put(ws, f'A{7 + i}', x)
    cols = [L(i + 2) for i in range(n)]
    for i, c in enumerate(cols):
        p = L(i + 1)
        b.put(ws, f'{c}6', 2026 + i, bold=True)
        f = {7: f'={p}7*(1+$B$2)' if i else 1000 * b.r.randint(200, 900), 8: f'={c}7*$B$3', 9: f'={c}7-{c}8', 10: 1000 * b.r.randint(40, 60), 11: 1000 * b.r.randint(12, 15), 12: 1000 * b.r.randint(3, 9), 13: f'=SUM({c}10:{c}12)', 14: f'={c}9-{c}13', 15: f'=MAX(0,{c}14*$B$4)', 16: f'={c}14-{c}15'}
        for r, x in f.items(): b.put(ws, f'{c}{r}', x, '#,##0')
    b.put(ws, 'A18', 'All years'); b.put(ws, 'B18', f'=SUM(B16:{cols[-1]}16)', '#,##0', True)
    mid = lambda: b.r.choice(cols[1:-1])

    def typed():
        c = mid(); r = b.r.choice([8, 9, 13, 14, 16]); b.put(ws, f'{c}{r}', 1000 * b.r.randint(20, 300), '#,##0'); b.fault('typed', ws, [f'{c}{r}'])

    def odd():
        c = mid(); ws[f'{c}8'].value = f'={c}7*0.4'; b.fault('odd', ws, [f'{c}8'])

    def odd2():
        c = mid(); ws[f'{c}14'].value = f'={c}9-{c}12'; b.fault('odd', ws, [f'{c}14'])

    def short():
        ws['B18'].value = f'=SUM(B16:{cols[-2]}16)'; b.fault('short', ws, ['B18'], [f'{cols[-1]}16'])

    def short2():
        c = mid(); ws[f'{c}13'].value = f'=SUM({c}10:{c}11)'; b.fault('short', ws, [f'{c}13'], [f'{c}12'])

    def rounding():
        for c in cols: ws[f'{c}16'].value = f'=ROUND({c}14-{c}15,-3)'
        b.fault('rounding', ws, [f'{c}16' for c in cols])

    def text():
        c = mid(); b.put(ws, f'{c}10', f'{b.r.randint(40, 60)},000', 'General'); b.fault('text', ws, [f'{c}10'])
    b.can = [typed, odd, short, odd2, short2, rounding, text, lambda: (setattr(ws.row_dimensions[11], 'hidden', True), b.fault('hidden', ws, [f'{c}13' for c in cols])),
             lambda: b.fault('ring', ws, ['B8', 'B9', 'B14'], late=dict(cell='B8', f='B7*$B$3+B14*0', v=0)), lambda: b.fault('links', ws, ['B4'], late=dict(cell='B4', link='tax/2026.xlsx'))]


def marks(b, v):
    """Marks of a class, with weights and grades by points, where the nearest step is right."""
    ws, n = b.ws, 14 + 5 * v
    ws.title = 'Class'
    b.heads(ws, 1, ['Name', 'Test 1', 'Test 2', 'Test 3', 'Homework', 'Points', 'Grade', 'Fee', 'Paid'])
    g = b.wb.create_sheet('Steps')
    b.heads(g, 1, ['Points', 'Grade'])
    for i, (a, q) in enumerate([(0, 'F'), (50, 'D'), (62, 'C'), (75, 'B'), (88, 'A')]): b.put(g, f'A{i + 2}', a); b.put(g, f'B{i + 2}', q)
    b.put(ws, 'L1', 'Weight'); b.put(ws, 'L2', 0.25, '0%'); b.put(ws, 'L3', 0.4, '0%')
    rows = list(range(2, n + 2))
    for r in rows:
        b.put(ws, f'A{r}', b.r.choice(TOWNS) + ' ' + L(r))
        for c in 'BCDE': b.put(ws, f'{c}{r}', b.r.randint(35, 100))
        b.put(ws, f'F{r}', f'=B{r}*$L$2+C{r}*$L$2+D{r}*$L$2+E{r}*$L$2', '0.0'); b.put(ws, f'G{r}', f'=VLOOKUP(F{r},Steps!$A$2:$B$6,2,TRUE)'); b.put(ws, f'H{r}', b.r.choice([120, 145.5, 90.25]), b.money); b.put(ws, f'I{r}', f'=H{r}*(1-IF(F{r}>=88,0.5,0))', b.money)
    z = rows[-1] + 2
    b.put(ws, f'A{z}', 'Average', bold=True)
    for c in 'BCDEF': b.put(ws, f'{c}{z}', f'=AVERAGE({c}2:{c}{rows[-1]})', '0.0')
    b.put(ws, f'H{z}', f'=SUM(H2:H{rows[-1]})', b.money); b.put(ws, f'I{z}', f'=SUM(I2:I{rows[-1]})', b.money)

    def short():
        ws[f'F{z}'].value = f'=AVERAGE(F2:F{rows[-1] - 1})'; b.fault('short', ws, [f'F{z}'], [f'F{rows[-1]}'])

    def nearest():
        ws['K6'].value = 'Look up'; ws['K7'].value = ws[f'A{rows[2]}'].value; ws['L7'].value = f'=LOOKUP(K7,A2:A{rows[-1]},F2:F{rows[-1]})'
        b.fault('nearest', ws, ['L7'])
    b.can = [short, nearest, lambda: b.typed(ws, 'F', rows, 71), lambda: b.typed(ws, 'I', rows, 100), lambda: b.odd(ws, 'F', rows, lambda r: f'=B{r}*$L$2+C{r}*$L$2+D{r}*$L$2+E{r}*$L$3'), lambda: b.text(ws, 'D', rows[1:-1]), lambda: b.coin(ws, 'H', rows), lambda: b.hide(ws, rows, [f'{c}{z}' for c in 'BCDEFHI']),
             lambda: b.fault('ring', ws, [f'I{z}'], late=dict(cell=f'I{z}', f=f'SUM(I2:I{z})', v=0))]


KINDS = [invoices, budget, payroll, orders, loan, stock, hours, travel, forecast, marks]
truth, total, n = {}, {}, 0
for half in (KINDS[:5], KINDS[5:]):
    for v in range(5):
        for k, make in enumerate(half):
            n += 1
            b = Book(8000 + n)
            make(b, v)
            # Three or four different mistakes in each, never two of a kind or in the same place; the rarest kinds first.
            def kind(i):
                probe = Book(8000 + n)
                make(probe, v)
                probe.can[i]()
                return probe.truth[0]
            each = [kind(i) for i in range(len(b.can))]
            order = sorted(range(len(b.can)), key=lambda i: (total.get((n > 25, each[i]['kind']), 0), (i + v) % len(b.can)))
            for i in order:
                places = {(t['sheet'], c) for t in b.truth for c in t['cells']}
                if any(t['kind'] == each[i]['kind'] for t in b.truth) or any((each[i]['sheet'], c) in places for c in each[i]['cells'] + each[i]['near']): continue
                b.can[i]()
                total[(n > 25, each[i]['kind'])] = total.get((n > 25, each[i]['kind']), 0) + 1
                if len(b.truth) >= 3 + n % 2: break
            name = f'{n:02d}-{make.__name__}'
            b.wb.save(os.path.join(out, f'{name}.xlsx'))
            truth[name] = b.truth
raw = [os.path.join(out, f'{x}.xlsx') for x in truth]
done = os.path.join(out, 'done')
subprocess.run(['soffice', '--headless', f'-env:UserInstallation=file://{os.path.abspath(out)}/profile', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', done] + raw, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
json.dump(truth, open(os.path.join(out, 'truth.json'), 'w'), indent=1)
count = {}
for l in truth.values():
    for t in l: count[t['kind']] = count.get(t['kind'], 0) + 1
print(len(truth), 'workbooks,', sum(count.values()), 'mistakes', count)
