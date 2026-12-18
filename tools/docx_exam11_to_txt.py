import re, sys, json
# usage: conv11.py de.txt N link1 link2 speakers_json explain.txt know.txt > out.txt
# speakers_json: {"Mark": ["Mark","nam"], "_mono": ["Ms Hoa","nữ"], "Speaker 1": ["Speaker 1","nam"]}
src = open(sys.argv[1]).read().replace('’', "'").replace('‘', "'").replace('“', '"').replace('”', '"')
N, L1, L2 = sys.argv[2], sys.argv[3], sys.argv[4]
SP = json.loads(sys.argv[5])
EXP = {}
for ln in open(sys.argv[6]).read().split('\n'):
    m = re.match(r'\s*(\d+)\s*\|\s*(.+)', ln)
    if m: EXP[int(m.group(1))] = m.group(2).strip()
KNOW = open(sys.argv[7]).read().strip()

main = src.split('**––')[0]
tape = src.split('LỜI BÀI NGHE (TAPESCRIPT)')[-1].split('**III.')[0]
# answer key: rows of numbers followed by rows of letters
rows = [l for l in src.split('**ĐÁP ÁN')[1].split('LỜI BÀI NGHE')[0].split('\n') if l.startswith('[ROW]')]
ANS = {}
import docx
d = docx.Document(sys.argv[8])
for t in d.tables:
    tr = [[c.text.strip() for c in r.cells] for r in t.rows]
    for i in range(len(tr) - 1):
        if tr[i] and all(x.isdigit() for x in tr[i]) and all(re.fullmatch(r'[A-F]', x or '-') for x in tr[i + 1]):
            for a, b in zip(tr[i], tr[i + 1]): ANS[int(a)] = b
assert len(ANS) == 28, ANS
assert len(EXP) == 28, sorted(EXP)

def clean(s): return re.sub(r'\*\*\*\*', '', s).replace('…………', '________').strip()
def plain(s): return re.sub(r'\*\*|//', '', s).strip()

def parse_opts(s):
    parts = re.split(r'\*\*([A-F])\.\*\*', s)
    return [(parts[i], clean(parts[i + 1]).strip()) for i in range(1, len(parts), 2)]

def qblock(n, stem, opts):
    o = [(f'{n}. ' + stem).rstrip() if stem else f'{n}.']
    o += [f'{L}. {t}' for L, t in opts]
    o += [f'Đáp án: {ANS[n]}', f'Giải thích: {EXP[n]}', '']
    return o

def questions(text, lo, hi):
    """'**n.** stem' blocks with option lines (**A.** ...)."""
    qs = {}; cur = None
    for ln in text.split('\n'):
        m = re.match(r'\*\*(\d+)\.\*\*\s*(.*)', ln)
        if m and lo <= int(m.group(1)) <= hi:
            cur = [int(m.group(1)), [], []]; qs[cur[0]] = cur
            rest = m.group(2)
            if re.search(r'\*\*[A-F]\.\*\*', rest): cur[2] += parse_opts(rest)
            elif rest.strip(): cur[1].append(rest.strip())
            continue
        if cur is None or not ln.strip() or ln.startswith('[ROW]') or ln.startswith('**SECTION') or ln.startswith('**Read') or ln.startswith('**Part') or ln.startswith('**Task'):
            if ln.startswith('**SECTION'): cur = None
            continue
        if re.search(r'\*\*[A-F]\.\*\*', ln): cur[2] += parse_opts(ln)
        else: cur[1].append(ln.strip())
    return qs

def fmt_stem(lines):
    out = []
    for s in lines:
        s = clean(s)
        s = re.sub(r'The (word|phrase) \*\*(.+?)\*\*', r'The \1 "\2"', s)
        m = re.match(r'(.*?)\s*//"(.+?)"//\s*$', s)
        if m: out += [m.group(1).strip(), '"' + m.group(2) + '"']; continue
        if s.startswith('//') and s.endswith('//'): s = s[2:-2].strip()
        out.append(s)
    return [x for x in out if x]

def between(a, b):
    i = main.index(a); j = main.index(b, i + 1) if b else len(main)
    return main[i:j]

S1 = between('**SECTION 1.', '**SECTION 2.'); S2 = between('**SECTION 2.', '**SECTION 3.')
S3 = between('**SECTION 3.', '**SECTION 4.'); S4 = between('**SECTION 4.', None)
S4 = S4.split('**Part 2.')[0]

def sp(name):
    tts, g = SP[name]
    if not hasattr(sp, 'seen'): sp.seen = set()
    if tts in sp.seen: return tts
    sp.seen.add(tts); return f'{tts} ({g})'

def tape_lines(block):
    out = []
    for ln in block.split('\n')[1:]:
        ln = ln.strip()
        if not ln: continue
        m = re.match(r'\*\*(.+?):\*\*\s*(.*)', ln)
        if m: out.append(f'{sp(m.group(1))}: {m.group(2).strip()}')
        else: out.append(f'{sp("_mono")}: {plain(ln)}')
    return out

O = [f'# Đề kiểm tra cuối kì I – Tiếng Anh 11 – Đề {N}', 'Khối: 11', 'Loại: CK1', 'Thời gian: 45', 'Xem đáp án: ngay', 'Xem kiến thức: trong khi làm', '',
     '## SECTION 1. LISTENING (2.0 points)']
heads = re.findall(r'\*\*((?:Task|Part) [12])\. (.*?)\*\*\n', S1)
tblocks = re.split(r'\*\*(?:Task|Part) [12] \(Questions[^\n]*\n', tape)
t1, t2 = tblocks[1], tblocks[2]
(lab1, ins1), (lab2, ins2) = heads
O += [f'### {lab1}. True / False (Questions 1 – 4)', '[HƯỚNG DẪN]', ins1, '[NGHE]', 'Link: ' + L1] + tape_lines('\n' + t1) + ['[CÂU HỎI]']
st = dict((int(a), clean(b)) for a, b in re.findall(r'\[ROW\] \*\*(\d)\*\* \| (.*?) \|', S1))
for i in range(1, 5): O += qblock(i, st[i], [('A', 'True'), ('B', 'False')])
p2 = S1.split(f'**{lab2}.')[1]
match = 'Match each speaker' in ins2
O += [f'### {lab2}. ' + ('Matching' if match else 'Multiple choice') + ' (Questions 5 – 8)', '[HƯỚNG DẪN]', ins2, '[NGHE]', 'Link: ' + L2] + tape_lines('\n' + t2) + ['[CÂU HỎI]']
if match:
    row = [l for l in p2.split('\n') if l.startswith('[ROW] **A.**')][0]
    opts = [(L, clean(t).strip(' /')) for L, t in parse_opts(row[6:].replace(' / ', ' '))]
    for i in range(4): O += qblock(5 + i, f'Speaker {i + 1}', opts)
else:
    for n, q in sorted(questions(p2, 5, 8).items()): O += qblock(n, ' '.join(fmt_stem(q[1])), q[2])

O.append('## SECTION 2. LANGUAGE USE (2.0 points)')
ins = re.findall(r'\*\*(Read the following (?:advertisement|leaflet).*?)\*\*', S2)
rws = [l for l in S2.split('\n') if l.startswith('[ROW]')]
qs2 = questions(S2, 9, 16)
for (title, a, b), instr, rw in zip((('Advertisement', 9, 12), ('Leaflet', 13, 16)), ins, rws):
    segs = [s.strip() for s in rw[6:].split(' / ')]
    body = ['= ' + segs[0]]
    for k, s in enumerate(segs[1:]):
        s = clean(s)
        if k == 0 and s.startswith('//') and s.endswith('//'): body.append('= ' + s)
        elif k == len(segs) - 2 and s.startswith('**') and s.endswith('**'): body.append('= ' + s)
        else: body.append(s)
    O += [f'### {title} (Questions {a} – {b})', '[HƯỚNG DẪN]', instr, '[BÀI ĐỌC]'] + body + ['[CÂU HỎI]']
    for n in range(a, b + 1): O += qblock(n, '', qs2[n][2])

O.append('## SECTION 3. READING (2.0 points)')
instr = re.search(r'\*\*(Read the following passage.*?)\*\*', S3).group(1)
rw = [l for l in S3.split('\n') if l.startswith('[ROW]')][0]
segs = [s.strip() for s in rw[6:].split(' / ')]
def bold2(s):
    s = re.sub(r'\*\*\[(I{1,3}|IV)\]\*\*', lambda m: '\x01' + m.group(1) + '\x02', s)
    s = re.sub(r'\*\*([^*]+?)\*\*', r'##\1##', s)
    return s.replace('\x01', '**[').replace('\x02', ']**')
O += ['### Reading passage (Questions 17 – 24)', '[HƯỚNG DẪN]', instr, '[BÀI ĐỌC]', '= **' + plain(segs[0]) + '**'] + [bold2(clean(s)) for s in segs[1:]] + ['[CÂU HỎI]']
for n, q in sorted(questions(S3, 17, 24).items()): O += qblock(n, '\n'.join(fmt_stem(q[1])), q[2])

O.append('## SECTION 4. WRITING (1.0 point)')
instr = re.search(r'\*\*Part 1\. (Choose the correct arrangement.*?)\*\*', S4).group(1)
O += ['### Arrangement (Questions 25 – 28)', '[HƯỚNG DẪN]', instr, '[CÂU HỎI]']
for n, q in sorted(questions(S4, 25, 28).items()): O += qblock(n, '\n'.join(fmt_stem(q[1])), q[2])

O += ['', KNOW]
txt = '\n'.join(O)
txt = re.sub(r'\n{3,}', '\n\n', txt)
print(txt)
