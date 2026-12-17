import docx,sys
from docx.oxml.ns import qn
d=docx.Document(sys.argv[1])
def runs(p):
    out=''
    for r in p.runs:
        t=r.text
        if not t: continue
        if r.bold and r.underline: t='##'+t+'##'
        elif r.bold: t='**'+t+'**'
        elif r.underline: t='~~'+t+'~~'
        elif r.italic: t='//'+t+'//'
        out+=t
    return out
body=d.element.body
for el in body.iterchildren():
    if el.tag==qn('w:p'):
        p=docx.text.paragraph.Paragraph(el,d); s=runs(p)
        if s.strip(): print(s)
    elif el.tag==qn('w:tbl'):
        t=docx.table.Table(el,d)
        for row in t.rows:
            cells=[]
            for c in row.cells:
                txt=' / '.join(runs(p) for p in c.paragraphs if p.text.strip())
                if not cells or cells[-1]!=txt: cells.append(txt)
            print('[ROW] '+' | '.join(cells))
