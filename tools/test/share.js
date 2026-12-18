process.env.CODE = '/home/claude/practice-makes-perfect/Code.gs';
const { Server } = require('./mock');
const S = Server(), ss = S.env.ss;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ FAIL ') + m); if (!c) process.exitCode = 1; };
const A = (a, p, t) => { const r = S.api(a, p, t); if (!r.ok) throw new Error(a + ': ' + r.error); return r.data; };
const adm = A('login', { username: 'admin', password: 'doimatkhau123' }).token;
A('saveClass', { name: '11A1', level: 'THPT' }, adm); A('saveClass', { name: '12A1', level: 'THPT' }, adm);
const cls = A('listClasses', {}, adm), c11 = cls.find(c => c.name === '11A1').id, c12 = cls.find(c => c.name === '12A1').id;
A('saveTeacher', { username: 'gva', password: '123456', fullName: 'Cô A', scope: 'classes', classes: ['11A1'] }, adm);
A('saveTeacher', { username: 'gvb', password: '123456', fullName: 'Thầy B', scope: 'classes', classes: ['12A1'] }, adm);
const ga = A('login', { username: 'gva', password: '123456' }).token, gb = A('login', { username: 'gvb', password: '123456' }).token;
// GV A tạo đề + bài tập + bộ từ
A('examSave', { exam: { title: 'Đề của A', grade: '11', examType: 'CK1', duration: 10 }, sections: [{ part: 'P', title: 'S', questions: [{ type: 'mcq', q: 'x', options: { A: 'a', B: 'b' }, answer: 'A' }] }], knowledge: '# G\n### T (Câu 1)\n- x' }, ga);
const exA = A('examsAdmin', {}, ga).find(e => e.title === 'Đề của A');
A('saveExercise', { exercise: { title: 'Bài của A', level: 'THPT', subLevel: 'Lớp 11', skill: 'grammar', status: 'open' }, questions: [{ type: 'mcq', question: 'q', A: 'a', B: 'b', answer: 'A' }] }, ga);
const bA = A('listExercises', {}, ga).find(e => e.title === 'Bài của A');
ok(!A('examsAdmin', {}, gb).some(e => e.id === exA.id), 'chưa chia sẻ: GV B không thấy đề của A');
ok(S.api('shareDoc', { kind: 'exam', id: exA.id, all: true }, gb).ok === false, 'GV B không chia sẻ được đề của A');
const cs = A('colleagues', {}, ga); ok(cs.some(c => c.username === 'gvb') && !cs.some(c => c.username === 'gva'), 'danh sách đồng nghiệp không gồm bản thân');
const idB = cs.find(c => c.username === 'gvb').id;
ok(A('shareDoc', { kind: 'exam', id: exA.id, ids: [idB, idB, 'rac'] }, ga).sharedWith === idB, 'chia sẻ cho GV B (lọc id trùng/sai)');
A('shareDoc', { kind: 'ex', id: bA.id, all: true }, ga);
const seen = A('examsAdmin', {}, gb).find(e => e.id === exA.id);
ok(seen && seen.mine === false && seen.shared === true, 'GV B thấy đề được chia sẻ (không sửa được)');
ok(A('listExercises', {}, gb).find(e => e.id === bA.id).shared, 'chia sẻ mọi GV: GV B thấy bài tập');
ok(S.api('examToggle', { id: exA.id }, gb).ok === false, 'GV B không đóng/mở được bản gốc');
ok(S.api('setAntiCheat', { kind: 'exam', id: exA.id, mode: 'off' }, gb).ok === false, 'GV B không đổi chống gian lận bản gốc');
ok(A('examFull', { id: exA.id }, gb).sections.length === 1, 'GV B xem thử được đề');
A('assign', { kind: 'exam', refId: exA.id, classIds: [c12] }, gb); ok(true, 'GV B giao đề cho lớp 12A1');
// bản sao
const cp = A('copyDoc', { kind: 'exam', id: exA.id }, gb);
const mine = A('examsAdmin', {}, gb).find(e => e.id === cp.id);
ok(mine && mine.mine && mine.status === 'closed' && /bản sao/.test(mine.title), 'bản sao: của GV B, trạng thái Đóng');
const full = A('examFull', { id: cp.id }, gb); ok(full.sections.length === 1 && /### T/.test(full.knowledge), 'bản sao giữ nguyên câu hỏi và kiến thức');
const cpe = A('copyDoc', { kind: 'ex', id: bA.id }, gb);
ok(A('exerciseFull', { id: cpe.id }, gb).questions.length === 1, 'bản sao bài tập giữ câu hỏi');
// thôi chia sẻ
A('shareDoc', { kind: 'exam', id: exA.id, ids: [] }, ga);
ok(!A('examsAdmin', {}, gb).some(e => e.id === exA.id), 'thôi chia sẻ → GV B không thấy nữa (bản sao vẫn còn)');
ok(A('examsAdmin', {}, gb).some(e => e.id === cp.id), 'bản sao vẫn còn');
// chống gian lận từng bài + công tắc chung
A('register', { username: 'hs1', password: '123456', fullName: 'HS 1', className: '11A1', level: 'THPT' }); A('approveAll', {}, adm);
const hs = A('login', { username: 'hs1', password: '123456' }).token;
A('assign', { kind: 'exam', refId: exA.id, classIds: [c11] }, ga); A('assign', { kind: 'exercise', refId: bA.id, classIds: [c11] }, ga); A('assign', { kind: 'exercise', refId: cpe.id, classIds: [c11] }, adm);
A('saveSettings', { acOff: true }, adm);
ok(A('examGet', { id: exA.id }, hs).antiCheat === 'off', 'tắt chung → đề không bật riêng: tắt');
A('setAntiCheat', { kind: 'exam', id: exA.id, mode: 'strict' }, ga);
const ea = A('examsAdmin', {}, ga).find(e => e.id === exA.id); ok(ea.antiCheat === 'strict' && ea.acPin === true, 'đặt nhanh: strict + bật riêng 📌');
ok(A('examGet', { id: exA.id }, hs).antiCheat === 'strict', 'tắt chung nhưng đề bật riêng → vẫn nghiêm ngặt');
A('setAntiCheat', { kind: 'ex', id: bA.id, mode: 'warn' }, ga);
ok(A('getExercise', { id: bA.id }, hs).antiCheat === 'warn', 'bài tập bật riêng → nhắc nhở dù tắt chung');
A('saveSettings', { acOff: false }, adm);
ok(S.api('getExercise', { id: cpe.id }, hs).ok === false, 'bản sao đang Đóng: học sinh chưa làm được');
// kết quả: HS 11A1 làm đề → GV A thấy, khối 11
A('examSubmit', { id: exA.id, answers: { 1: 'A' }, seconds: 400, nonce: 'n1', auto: true }, hs); ok(true, 'HS 11A1 nộp đề được chia sẻ');

console.log('done');
