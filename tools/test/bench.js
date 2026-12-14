const mock = require('./mock');
function bench(codeFile) {
  process.env.CODE = codeFile;
  delete require.cache[require.resolve('./mock')];
  const { Server, STATS } = require('./mock');
  const S = Server(); const ss = S.env.ss;
  const admin = S.api('login', { username: 'admin', password: 'doimatkhau123' }).data.token;
  S.api('saveClass', { name: '10A1', level: 'THPT' }, admin);
  const cid = S.api('listClasses', {}, admin).data[0].id;
  const exs = S.api('listExercises', {}, admin).data;
  exs.forEach(e => S.api('assign', { kind: 'exercise', refId: e.id, classIds: [cid] }, admin));
  // 1000 học sinh, 20 000 kết quả cũ (chèn thẳng vào Sheet)
  const U = ss.getSheetByName('Users'), Uh = U.d[0];
  const salt = 's', pass = S.api('register', { username: 'hs0', password: '123456', fullName: 'HS 0', className: '10A1', level: 'THPT' });
  S.api('approveAll', {}, admin);
  const proto = U.d[U.d.length - 1];
  for (let i = 1; i < 1000; i++) { const r = proto.slice(); r[Uh.indexOf('id')] = 'U' + i; r[Uh.indexOf('username')] = 'hs' + i; r[Uh.indexOf('fullName')] = 'HS ' + i; U.d.push(r); }
  const Rs = ss.getSheetByName('Results'), Rh = Rs.d[0];
  const big = JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ order: i, question: 'Question text number ' + i + ' lorem ipsum dolor sit amet', given: 'A', correct: true, explanation: 'Giải thích chi tiết câu ' + i })));
  for (let i = 0; i < 20000; i++) { const r = Rh.map(() => ''); const set = (k, v) => r[Rh.indexOf(k)] = v;
    set('id', 'R' + i); set('userId', 'U' + (i % 1000)); set('exerciseId', exs[i % exs.length].id); set('percent', '80'); set('className', '10A1'); set('answersJson', big); set('submittedAt', new Date(Date.now() - i * 60000).toISOString()); set('fullName', 'HS'); Rs.d.push(r); }
  S.api('clearCache', {}, admin);
  const st = S.api('login', { username: 'hs0', password: '123456' }).data.token;
  const steps = [['catalog', {}], ['examsList', {}], ['getExercise', { id: exs[0].id }], ['submit', { id: exs[0].id, answers: {}, seconds: 50, nonce: 'n1' }], ['catalog', {}], ['myResults', {}], ['catalog', {}], ['wordSets', {}]];
  const out = [];
  for (const [a, p] of steps) {
    const before = STATS.readCells, t = Date.now();
    const r = S.api(a, p, st);
    out.push([a, STATS.readCells - before, Date.now() - t, r.ok ? '' : r.error]);
  }
  return out;
}
const old = bench('/tmp/old.gs'), neu = bench('/home/claude/practice-makes-perfect/Code.gs');
console.log('action        | ô đọc (cũ → mới) | ms (cũ → mới)');
old.forEach((o, i) => console.log(o[0].padEnd(13), '|', String(o[1]).padStart(8), '→', String(neu[i][1]).padEnd(7), '|', String(o[2]).padStart(5), '→', neu[i][2], o[3], neu[i][3]));
// học sinh thứ 2 vào sau khi hs0 đã làm nóng bộ nhớ
process.env.CODE = '/home/claude/practice-makes-perfect/Code.gs';
