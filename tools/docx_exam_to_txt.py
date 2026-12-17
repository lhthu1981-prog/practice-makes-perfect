import re, sys, json
# usage: conv.py de.txt N link1 link2 genders_json > body.txt
src = open(sys.argv[1]).read().replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
N = sys.argv[2]; L1, L2 = sys.argv[3], sys.argv[4]
G = json.loads(sys.argv[5])  # {"Hùng": ["Hung","nam"], ...}
lines = src.split('\n')
main = src.split('**––')[0]
ans_part = src.split('**ĐÁP ÁN')[1].split('**TAPESCRIPT')[0]
tape = src.split('**TAPESCRIPT')[1].split('**ĐỀ KIỂM TRA SPEAKING')[0]

ANS = {int(a): b for a, b in re.findall(r'\*\*(\d+)\.\*\* ([TFABCD])', ans_part)}
ANS = {k: {'T': 'A', 'F': 'B'}.get(v, v) for k, v in ANS.items()}
EXP = {int(a): c.strip() for a, b, c in re.findall(r'\[ROW\] (\d+) \| ([TFABCD]) \| (.*)', ans_part)}
assert len(ANS) == 32 and len(EXP) == 32, (len(ANS), len(EXP))

def clean(s):
    s = s.replace('****', '').strip()
    return s

def stripb(s):
    return re.sub(r'\*\*|//', '', s).strip()

# ---------- split main into chunks
def between(a, b):
    i = main.index(a); j = main.index(b, i + len(a)) if b else len(main)
    return main[i:j]

partA = between('**PART A.', '**PART B.')
partB = between('**PART B.', '**PART C.')
partC = between('**PART C.', '**PART D.')
partD = between('**PART D.', None)

def opts_from(text):
    """parse question blocks: returns list of (num, stemlines, options)"""
    qs = []; cur = None
    for ln in text.split('\n'):
        m = re.match(r'\*\*Question (\d+)\.\*\*\s*(.*)', ln)
        if m:
            cur = [int(m.group(1)), [], []]; qs.append(cur)
            rest = m.group(2)
            if '**A.**' in rest:
                cur[2] += parse_opts(rest)
            elif rest.strip():
                cur[1].append(rest.strip())
            continue
        if cur is None: continue
        if re.search(r'\*\*[A-D]\.\*\*', ln):
            cur[2] += parse_opts(ln)
        elif ln.strip() and not ln.startswith('[ROW]') and not ln.startswith('**PART') and not ln.startswith('//Read') and not ln.startswith('//Mark'):
            cur[1].append(ln.strip())
    return qs

def parse_opts(s):
    parts = re.split(r'\*\*([A-D])\.\*\*', s)
    out = []
    for i in range(1, len(parts), 2):
        out.append((parts[i], clean(parts[i + 1]).strip()))
    return out

def qblock(num, stem, opts):
    o = []
    o.append((f'{num}. ' + stem).rstrip() if stem else f'{num}.')
    for L, t in opts:
        o.append(f'{L}. {t}')
    o.append(f'Đáp án: {ANS[num]}')
    o.append(f'Giải thích: {EXP[num]}')
    return '\n'.join(o)

def fmt_stem(lines):
    out = []
    for s in lines:
        s = clean(s)
        if s.startswith('//') and s.endswith('//'):
            s = '"' + s[2:-2].strip() + '"'
        s = re.sub(r'The word \*\*(.+?)\*\*', r'The word "\1"', s)
        s = re.sub(r'The phrase \*\*(.+?)\*\*', r'The phrase "\1"', s)
        s = re.sub(r'^([a-e])\. \*\*([^*]+?):\*\*', r'\1. \2:', s)
        out.append(s)
    return out

def rows_text(row):
    segs = row[len('[ROW] '):].split(' / ')
    return segs

def fmt_cloze(row):
    segs = rows_text(row)
    out = ['= ' + segs[0].strip()]
    for s in segs[1:]:
        s = s.strip()
        if s.startswith('•'):
            out.append('- ' + s.lstrip('• ').strip())
        elif len(re.findall(r'\*\*[^*]+:\*\*', s)) >= 2:
            out.append('= ' + re.sub(r'\s{3,}', ' – ', s))
        else:
            out.append(s)
    return out

def instr(part, kw):
    m = re.search(r'//(Read the following ' + kw + r'[^/]*)//', part)
    return m.group(1).strip()

def rng(text):
    m = re.search(r'from (\d+) to (\d+)', text); return int(m.group(1)), int(m.group(2))

O = []
# ---------- PART A
O.append('## PART A. LISTENING (1.5 points)')
t1 = re.search(r'\*\*Task 1\.\*\* //(.*?)//', partA).group(1).replace('True (T) or False (F)', 'True (A) or False (B)')
t2 = re.search(r'\*\*Task 2\.\*\* //(.*?)//', partA).group(1)
O += ['### Task 1. True / False (Questions 1 – 4)', '[HƯỚNG DẪN]', t1 + ' You will hear the recording TWICE.', '[NGHE]', 'Link: ' + L1]
tp1 = tape.split('**Task 1 (')[1].split('**Task 2 (')[0].split('\n')[1:]
tp1 = ' '.join(x.strip() for x in tp1 if x.strip())
O += ['Speaker (nữ): ' + tp1, '[CÂU HỎI]']
st = dict((int(a), clean(b)) for a, b in re.findall(r'\[ROW\] \*\*Question (\d)\.\*\* \| (.*?) \|', partA))
for i in range(1, 5):
    O.append(qblock(i, st[i], [('A', 'True'), ('B', 'False')])); O.append('')
O += ['### Task 2. Multiple choice (Questions 5 – 6)', '[HƯỚNG DẪN]', t2 + ' You will hear the recording TWICE.', '[NGHE]', 'Link: ' + L2]
seen = set()
for ln in tape.split('**Task 2 (')[1].split('\n')[1:]:
    ln = ln.strip()
    if not ln: continue
    m = re.match(r'//(Conversation \d+)//', ln)
    if m:
        O.append(f'= **{m.group(1)}**'); continue
    m = re.match(r'\*\*(.+?):\*\*\s*(.*)', ln)
    if m:
        nm, tx = m.group(1), m.group(2).strip()
        tts, g = G[nm]
        if tts not in seen:
            seen.add(tts); O.append(f'{tts} ({g}): {tx}')
        else:
            O.append(f'{tts}: {tx}')
O.append('[CÂU HỎI]')
for num, stem, opts in opts_from(partA.split('**Task 2.**')[1]):
    O.append(qblock(num, ' '.join(fmt_stem(stem)), opts)); O.append('')

# ---------- PART B
O.append('## PART B. LANGUAGE IN USE (2.75 points)')
ia = instr(partB, 'advertisement'); il = instr(partB, 'leaflet')
rows = [l for l in partB.split('\n') if l.startswith('[ROW]')]
qsB = {q[0]: q for q in opts_from(partB)}
for title, ins, row in (('Advertisement', ia, rows[0]), ('Leaflet', il, rows[1])):
    a, b = rng(ins)
    O += [f'### {title} (Questions {a} – {b})', '[HƯỚNG DẪN]', ins, '[BÀI ĐỌC]'] + fmt_cloze(row) + ['[CÂU HỎI]']
    for n in range(a, b + 1):
        O.append(qblock(n, '', qsB[n][2])); O.append('')

# ---------- PART C
O.append('## PART C. READING (2.5 points)')
ir = re.search(r'//(Read the following passage[^/]*)//', partC).group(1)
row = [l for l in partC.split('\n') if l.startswith('[ROW]')][0]
O += ['### Reading passage (Questions 18 – 27)', '[HƯỚNG DẪN]', ir, '[BÀI ĐỌC]'] + [s.strip() for s in rows_text(row)] + ['[CÂU HỎI]']
for num, stem, opts in opts_from(partC):
    O.append(qblock(num, '\n'.join(fmt_stem(stem)), opts)); O.append('')

# ---------- PART D
O.append('## PART D. WRITING (1.25 points)')
iw = re.search(r'//(Mark the letter[^/]*)//', partD).group(1)
O += ['### Arrangement (Questions 28 – 32)', '[HƯỚNG DẪN]', iw, '[CÂU HỎI]']
for num, stem, opts in opts_from(partD):
    sl = fmt_stem(stem)
    O.append(qblock(num, '\n'.join(sl), opts)); O.append('')

body = '\n'.join(O).replace('\n\n\n', '\n\n')
# first stem line of writing: "28. " + newline issue -> join
body = re.sub(r'^(\d+)\. \n', r'\1. ', body, flags=re.M)
print(body.rstrip())
