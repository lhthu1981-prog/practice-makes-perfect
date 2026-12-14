process.env.CODE = '/home/claude/practice-makes-perfect/Code.gs';
const { Server } = require('./mock');
const S = Server(), ss = S.env.ss;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ FAIL ') + m); if (!c) process.exitCode = 1; };
const A = (a, p, t) => { const r = S.api(a, p, t); if (!r.ok) throw new Error(a + ': ' + r.error); return r.data; };
const adm = A('login', { username: 'admin', password: 'doimatkhau123' }).token;
A('saveClass', { name: '10A1', level: 'THPT' }, adm); const cid = A('listClasses', {}, adm)[0].id;
['a', 'b'].forEach(n => A('register', { username: 'hs' + n, password: '123456', fullName: 'HS ' + n, className: '10A1', level: 'THPT' }));
ok(S.api('login', { username: 'hsa', password: '123456' }).ok === false, 'chưa duyệt thì chưa đăng nhập được');
A('approveAll', {}, adm);
const ta = A('login', { username: 'hsa', password: '123456' }).token, tb = A('login', { username: 'hsb', password: '123456' }).token;
ok(!!ta && !!tb, 'duyệt xong đăng nhập được (bộ nhớ Users làm mới)');
const exs = A('listExercises', {}, adm); const e0 = exs[0];
const full = A('exerciseFull', { id: e0.id }, adm); full.exercise.maxAttempts = 2; full.exercise.antiCheat = 'off';
A('saveExercise', { exercise: full.exercise, questions: full.questions }, adm);
exs.forEach(e => A('assign', { kind: 'exercise', refId: e.id, classIds: [cid] }, adm));
const cat0 = A('catalog', {}, tb); ok(cat0.exercises.find(x => x.id === e0.id).tries === 0, 'hsb catalog ban đầu tries=0');
A('getExercise', { id: e0.id }, ta);
const r1 = A('submit', { id: e0.id, answers: { 1: 'B' }, seconds: 30, nonce: 'X1' }, ta);
const r1b = A('submit', { id: e0.id, answers: { 1: 'B' }, seconds: 30, nonce: 'X1' }, ta);
ok(r1.id === r1b.id, 'gửi lại cùng mã → trả về cùng kết quả');
ok(ss.getSheetByName('Results').d.length - 1 === 1, 'chỉ lưu 1 dòng kết quả');
let c = A('catalog', {}, ta).exercises.find(x => x.id === e0.id); ok(c.tries === 1 && c.best === r1.percent, 'catalog cập nhật ngay sau khi nộp (tries=1)');
A('submit', { id: e0.id, answers: {}, seconds: 30, nonce: 'X2' }, ta);
ok(S.api('getExercise', { id: e0.id }, ta).ok === false, 'hết lượt (2) → chặn làm tiếp');
ok(S.api('submit', { id: e0.id, answers: {}, nonce: 'X3' }, ta).ok === false, 'hết lượt → chặn nộp');
ok(A('myResults', {}, ta).length === 2, 'myResults = 2');
const det = A('resultDetail', { id: r1.id }, ta); ok(det.items && det.items.length > 0, 'xem lại bài: có chi tiết từng câu (findById_)');
ok(S.api('resultDetail', { id: r1.id }, tb).ok === false, 'hsb không xem được bài của hsa');
ok(A('catalog', {}, tb).exercises.find(x => x.id === e0.id).tries === 0, 'hsb không bị tính lượt của hsa');
// GV sửa tên bài → HS thấy ngay
full.exercise.title = 'TÊN MỚI'; A('saveExercise', { exercise: Object.assign({}, full.exercise, { id: e0.id }), questions: full.questions }, adm);
ok(A('catalog', {}, tb).exercises.find(x => x.id === e0.id).title === 'TÊN MỚI', 'GV sửa bài → HS thấy ngay');
// sửa tay trong Sheet → cần làm mới
const Ex = ss.getSheetByName('Exercises'); Ex.d[1][Ex.d[0].indexOf('title')] = 'SỬA TAY';
const t1 = A('catalog', {}, tb).exercises.find(x => x.id === Ex.d[1][0]).title;
A('clearCache', {}, adm);
const t2 = A('catalog', {}, tb).exercises.find(x => x.id === Ex.d[1][0]).title;
ok(t1 !== 'SỬA TAY' && t2 === 'SỬA TAY', 'sửa tay trong Sheet: thấy sau khi bấm Làm mới dữ liệu (' + t1 + ' → ' + t2 + ')');
// GV chấm/nhận xét → HS thấy
A('gradeResult', { id: r1.id, essayScore: 0, comment: 'Tốt lắm' }, adm);
ok(A('myResults', {}, ta).find(x => x.id === r1.id).teacherComment === 'Tốt lắm', 'GV nhận xét → HS thấy ngay');
// đổi mật khẩu
A('changePassword', { oldPassword: '123456', newPassword: '654321' }, tb);
ok(S.api('login', { username: 'hsb', password: '654321' }).ok, 'đổi mật khẩu xong đăng nhập bằng mật khẩu mới');
// bảng điểm lớp
const gb = A('classGradebook', { classId: cid }, adm); ok(gb.rows.length === 2 && gb.rows.find(r => r.username === 'hsa').cells.some(x => x.d), 'bảng điểm lớp đúng');
// đề thi
A('examSave', { exam: { title: 'Đề 1', grade: '10', examType: 'UNIT', duration: 1 }, sections: [{ part: 'P', title: 'S', questions: [{ type: 'mcq', q: 'x', options: { A: 'a', B: 'b' }, answer: 'A' }] }] }, adm);
const ex1 = A('examsAdmin', {}, adm)[0]; A('assign', { kind: 'exam', refId: ex1.id, classIds: [cid] }, adm);
A('examGet', { id: ex1.id }, tb);
const x1 = A('examSubmit', { id: ex1.id, answers: { 1: 'A' }, seconds: 40, auto: true, nonce: 'E1' }, tb);
const x2 = A('examSubmit', { id: ex1.id, answers: { 1: 'A' }, seconds: 40, auto: true, nonce: 'E1' }, tb);
ok(x1.id === x2.id && ss.getSheetByName('ExamResults').d.length - 1 === 1, 'đề thi: gửi lại cùng mã không lưu 2 lần');
ok(A('examsList', {}, tb).find(e => e.id === ex1.id).tries === 1, 'examsList tries=1');
ok(A('examResultDetail', { id: x1.id }, tb).score === 10, 'xem lại đề (findById_)');
// lưu trữ
const Rs = ss.getSheetByName('Results'); Rs.d[1][Rs.d[0].indexOf('submittedAt')] = '2025-01-01T00:00:00.000Z';
const arc = A('archiveResults', { before: '2026-01-01', label: 'HK1' }, adm);
ok(arc.Results === 1 && ss.getSheetByName('LuuTru Results HK1').d.length === 2, 'lưu trữ: chuyển 1 kết quả cũ sang trang lưu trữ');
ok(A('myResults', {}, ta).length === 1, 'sau lưu trữ: HS chỉ còn kết quả mới');
// xoá tài khoản kèm kết quả
const users = A('listUsers', {}, adm); const ub = users.find(u => u.username === 'hsb');
A('deleteUser', { userId: ub.id, withResults: true }, adm);
ok(ss.getSheetByName('ExamResults').d.length === 1 && S.api('login', { username: 'hsb', password: '654321' }).ok === false, 'xoá tài khoản + kết quả');
ok(A('myResults', {}, ta).length === 1, 'HS khác không ảnh hưởng');
// bài rất dài (bộ nhớ đệm chia nhỏ)
const longQ = Array.from({ length: 60 }, (_, i) => ({ type: 'mcq', question: ('Câu hỏi dài có dấu tiếng Việt 😀 ' + i + ' ').repeat(40), A: 'a', B: 'b', C: 'c', D: 'd', answer: 'A', explanation: 'Giải thích '.repeat(50) }));
const nid = A('saveExercise', { exercise: { title: 'Bài dài', level: 'THPT', subLevel: 'Lớp 10', skill: 'Ngữ pháp', status: 'open' }, questions: longQ }, adm).id;
A('clearCache', {}, adm); A('getExercise', { id: nid }, adm);
const g2 = A('getExercise', { id: nid }, adm); ok(g2.questions.length === 60 && g2.questions[5].question.includes('😀'), 'bài dài >100KB: bộ nhớ đệm chia nhỏ đọc đúng, emoji không lỗi');
console.log('cache keys:', S.env.cache.size);
