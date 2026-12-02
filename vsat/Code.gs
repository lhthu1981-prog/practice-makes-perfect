/**
 * VSAT NÂNG CAO 2027 – Máy chủ (Google Apps Script gắn với Google Sheet dữ liệu)
 * ---------------------------------------------------------------------------
 * Cách cài (chỉ làm một lần):
 *  1. Mở Google Sheet "VSAT Nâng cao 2027 – Dữ liệu" → Tiện ích mở rộng → Apps Script.
 *  2. Xoá hết mã cũ, dán toàn bộ file này, sửa dòng ADMIN_PASSWORD bên dưới → Lưu (biểu tượng đĩa).
 *  3. Chọn hàm "setup" ở thanh trên → ▶ Chạy → cấp quyền (Nâng cao → Đi tới … → Cho phép).
 *  4. Triển khai → Tùy chọn triển khai mới → ⚙ Ứng dụng web:
 *       Thực thi với tư cách: Tôi · Người có quyền truy cập: Bất kỳ ai → Triển khai.
 *  5. Sao chép "URL ứng dụng web" (đuôi /exec) gửi cho Claude.
 * Mỗi lần dán mã mới (bản 2, 3…): chạy lại hàm "setup" một lần (thêm cột/trang tính mới, cấp quyền Google Drive).
 * Lần sau chỉ sửa: Triển khai → Quản lý các bản triển khai → ✏️ → Phiên bản: Phiên bản mới → Triển khai.
 */
const ADMIN_USER = 'admin';
const ADMIN_PASSWORD = 'doimatkhau123';   // ← ĐỔI mật khẩu quản trị trước khi chạy setup
const SERVER_VERSION = 3;
const SESSION_HOURS = 6;
const TOTAL_ITEMS = 67;

const SCHEMA = {
  Users:    ['username', 'name', 'cls', 'role', 'status', 'hash', 'salt', 'createdAt', 'lastLogin', 'dob', 'phone', 'school'],
  Exams:    ['n', 'Tên đề', 'Chủ đề', 'Mở cho HS', 'Lớp được làm', 'Xem đáp án', 'Số lần làm tối đa', 'Thời gian (phút)', 'paper', 'key', 'Phí (đ)', 'Học sinh được giao'],
  Attempts: ['id', 'username', 'n', 'start', 'end', 'status', 'answers', 'saved'],
  Results:  ['id', 'submittedAt', 'username', 'name', 'cls', 'n', 'title', 'correct', 'score', 'p1', 'p2', 'p3', 'p4',
             'durationSec', 'auto', 'leave', 'flags', 'wrong', 'answers', 'attemptId', 'device'],
  Docs:     ['id', 'Tiêu đề', 'Mô tả', 'Loại', 'Đường dẫn', 'Lớp được xem', 'Ngày đăng', 'fileId'],
  Messages: ['id', 'at', 'student', 'from', 'fromName', 'role', 'text', 'seenStaff', 'seenStudent'],
  Payments: ['id', 'at', 'username', 'name', 'cls', 'n', 'amount', 'memo', 'status', 'by', 'doneAt']
};
const DOC_FOLDER = 'VSAT 2027 – Tài liệu';

/* =============================== WEB ================================== */
function doGet() { return out_({ ok: true, app: 'VSAT Nâng cao 2027', version: SERVER_VERSION }); }
function doPost(e) {
  let req = {};
  try { req = JSON.parse(e.postData.contents || '{}'); } catch (err) { return out_({ ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' }); }
  return out_(api(req.action, req.payload || {}, req.token || ''));
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

const ACTIONS = {
  ping: () => ({ version: SERVER_VERSION }),
  login: login_, me: me_, logout: logout_, changePassword: changePassword_,
  listExams: listExams_, startExam: startExam_, saveProgress: saveProgress_, submitExam: submitExam_,
  myResults: myResults_, review: review_,
  adminData: adminData_, addStudents: addStudents_, resetPassword: resetPassword_, resetClass: resetClass_,
  setUserStatus: setUserStatus_, deleteUser: deleteUser_, editUser: editUser_,
  updateExams: updateExams_, results: results_, deleteResult: deleteResult_, revokeAll: revokeAll_,
  examSource: examSource_, addExam: addExam_, deleteExam: deleteExam_,
  listDocs: listDocs_, addDoc: addDoc_, deleteDoc: deleteDoc_,
  regInfo: regInfo_, register: register_, approve: approve_, addTeacher: addTeacher_, editTeacher: editTeacher_,
  getSettings: getSettings_, saveSettings: saveSettings_, badges: badges_,
  chatThreads: chatThreads_, chatGet: chatGet_, chatSend: chatSend_,
  payInfo: payInfo_, payRequest: payRequest_, payments: payments_, paySet: paySet_, payGrant: payGrant_
};
function api(action, p, token) {
  try {
    const fn = ACTIONS[action];
    if (!fn) throw new Error('Chức năng không tồn tại: ' + action);
    return { ok: true, data: fn(p || {}, token) };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

/* ============================== SHEETS ================================ */
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sh_(name) {
  const ss = ss_(); let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]); sh.setFrozenRows(1); }
  return sh;
}
function rows_(name) {
  const sh = sh_(name), v = sh.getDataRange().getValues(); if (v.length < 2) return [];
  const h = v[0].map(String);
  return v.slice(1).map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = r[j] === null || r[j] === undefined ? '' : r[j]); return o; });
}
// Tiêu đề cột; tự thêm cột còn thiếu (khi thầy/cô dán mã mới mà chưa chạy setup)
const HDR_ = {};
function hdr_(name, sh) {
  if (HDR_[name]) return HDR_[name];
  const h = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  (SCHEMA[name] || []).forEach(k => { if (h.indexOf(k) < 0) { sh.getRange(1, h.length + 1).setValue(k); h.push(k); } });
  return HDR_[name] = h;
}
function append_(name, obj) {
  const sh = sh_(name), h = hdr_(name, sh);
  sh.appendRow(h.map(k => obj[k] === undefined ? '' : txt_(obj[k])));
}
function update_(name, row, obj) {
  const sh = sh_(name), h = hdr_(name, sh);
  Object.keys(obj).forEach(k => { const c = h.indexOf(k); if (c >= 0) sh.getRange(row, c + 1).setValue(txt_(obj[k])); });
}
// Chuỗi được thêm dấu ' ở đầu để Google Sheet giữ nguyên dạng chữ (không tự đổi thành ngày/số)
function txt_(v) { if (typeof v === 'number' || typeof v === 'boolean') return v; const s = String(v == null ? '' : v); return s === '' ? '' : "'" + s; }
function withLock_(fn) { const l = LockService.getScriptLock(); l.waitLock(25000); try { return fn(); } finally { l.releaseLock(); } }
const now_ = () => new Date().toISOString();

/* ============================== SETUP ================================= */
function setup() {
  const ss = ss_();
  // Trang tính đề thi có thể được tạo sẵn từ file CSV (trang đầu tiên có ô A1 = "n")
  if (!ss.getSheetByName('Exams')) {
    const first = ss.getSheets().find(s => String(s.getRange(1, 1).getValue()) === 'n');
    if (first) first.setName('Exams');
  }
  Object.keys(SCHEMA).forEach(n => {
    const sh = sh_(n);
    const h = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
    SCHEMA[n].filter(k => h.indexOf(k) < 0).forEach(k => { const c = sh.getLastColumn() + 1; sh.getRange(1, c).setValue(k).setFontWeight('bold').setBackground('#1d3fa8').setFontColor('#ffffff'); });
    sh.getRange(1, 1, 1, SCHEMA[n].length).setFontWeight('bold').setBackground('#1d3fa8').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  const ex = sh_('Exams');
  ex.setColumnWidth(9, 120); ex.setColumnWidth(10, 120);
  if (!rows_('Users').some(u => u.username === ADMIN_USER)) {
    const salt = Utilities.getUuid();
    append_('Users', { username: ADMIN_USER, name: 'Quản trị', cls: '', role: 'admin', status: 'active', hash: hash_(ADMIN_PASSWORD, salt), salt, createdAt: now_() });
  }
  try { docFolder_(); } catch (e) { Logger.log('Chưa tạo được thư mục tài liệu: ' + e); }
  const n = rows_('Exams').filter(r => r.n).length;
  Logger.log('Xong. Có ' + n + ' đề trong trang Exams. Đăng nhập: ' + ADMIN_USER);
}
function resetAdminPassword() {
  const u = rows_('Users').find(x => x.username === ADMIN_USER);
  if (!u) { setup(); return; }
  const salt = Utilities.getUuid(); update_('Users', u._row, { hash: hash_(ADMIN_PASSWORD, salt), salt, status: 'active' });
  Logger.log('Đã đặt lại mật khẩu cho tài khoản ' + ADMIN_USER);
}

/* =============================== AUTH ================================= */
function hash_(pw, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function epoch_() { return PropertiesService.getScriptProperties().getProperty('EPOCH') || '1'; }
function login_(p) {
  const un = String(p.username || '').trim().toLowerCase(), pw = String(p.password || '');
  if (!un || !pw) throw new Error('Hãy nhập tên đăng nhập và mật khẩu.');
  const u = rows_('Users').find(x => String(x.username).toLowerCase() === un);
  if (!u || hash_(pw, u.salt) !== u.hash) throw new Error('Sai tên đăng nhập hoặc mật khẩu.');
  if (u.status === 'pending') throw new Error('Tài khoản đang chờ giáo viên duyệt. Em hãy quay lại sau nhé.');
  if (u.status !== 'active') throw new Error('Tài khoản đang bị khoá. Hãy liên hệ giáo viên.');
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('t_' + token, JSON.stringify({ u: u.username, e: epoch_() }), SESSION_HOURS * 3600);
  update_('Users', u._row, { lastLogin: now_() });
  return { token, user: pub_(u) };
}
function pub_(u) { return { username: u.username, name: u.name, cls: u.cls, role: u.role }; }
function currentUser_(token) {
  const raw = token && CacheService.getScriptCache().get('t_' + token);
  if (!raw) throw new Error('PHIEN_HET_HAN');
  const s = JSON.parse(raw);
  if (s.e !== epoch_()) throw new Error('PHIEN_HET_HAN');
  const u = rows_('Users').find(x => x.username === s.u);
  if (!u || u.status !== 'active') throw new Error('PHIEN_HET_HAN');
  return u;
}
function clsList_(s) { return String(s || '').split(/[,;]/).map(x => x.trim().toUpperCase()).filter(Boolean); }
// Giáo viên (admin: mọi lớp; teacher: các lớp được giao)
function staff_(token) {
  const u = currentUser_(token);
  if (u.role === 'admin') { u.scope = null; return u; }
  if (u.role === 'teacher') { u.scope = clsList_(u.cls); return u; }
  throw new Error('Chỉ giáo viên mới dùng được chức năng này.');
}
function inScope_(u, cls) { return !u.scope || u.scope.indexOf(String(cls || '').toUpperCase()) >= 0; }
function requireAdmin_(token) { const u = currentUser_(token); if (u.role !== 'admin') throw new Error('Chỉ tài khoản quản trị mới dùng được chức năng này.'); return u; }
function me_(p, token) { return pub_(currentUser_(token)); }
function logout_(p, token) { if (token) CacheService.getScriptCache().remove('t_' + token); return true; }
function changePassword_(p, token) {
  const u = currentUser_(token);
  if (hash_(String(p.old || ''), u.salt) !== u.hash) throw new Error('Mật khẩu cũ không đúng.');
  const nw = String(p.new || ''); if (nw.length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 kí tự.');
  const salt = Utilities.getUuid(); update_('Users', u._row, { hash: hash_(nw, salt), salt });
  return true;
}
function revokeAll_(p, token) {
  requireAdmin_(token);
  PropertiesService.getScriptProperties().setProperty('EPOCH', String(Date.now()));
  return true; // mọi phiên (kể cả của giáo viên) hết hạn – đăng nhập lại
}

/* ============================== EXAMS ================================= */
function examRows_() { return rows_('Exams').filter(r => r.n !== '' && r.paper); }
function cfg_(r) {
  const open = /^(có|co|mở|mo|yes|true|x)$/i.test(String(r['Mở cho HS']).trim());
  const cls = String(r['Lớp được làm'] || '').trim();
  const show = /^\s*ngay/i.test(String(r['Xem đáp án'])) ? 'ngay' : 'gv';
  return { n: Number(r.n), title: String(r['Tên đề']), vi: String(r['Chủ đề']), open,
    classes: !cls || /^tất cả|^all$/i.test(cls) ? [] : cls.split(/[,;]/).map(s => s.trim().toUpperCase()).filter(Boolean),
    students: String(r['Học sinh được giao'] || '').split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean),
    show, max: Number(r['Số lần làm tối đa']) || 0, minutes: Number(r['Thời gian (phút)']) || 60, fee: Math.max(0, Number(r['Phí (đ)']) || 0) };
}
function canSee_(u, c) {
  if (u.role === 'admin' || u.role === 'teacher') return true;
  if (!c.open) return false;
  if (!c.classes.length && !c.students.length) return true; // giao cho tất cả
  return c.classes.indexOf(String(u.cls).toUpperCase()) >= 0 || c.students.indexOf(String(u.username).toLowerCase()) >= 0;
}
function getExam_(n) {
  const r = examRows_().find(x => Number(x.n) === Number(n)); if (!r) throw new Error('Không tìm thấy đề ' + n + '.');
  return { r, c: cfg_(r) };
}
function listExams_(p, token) {
  const u = currentUser_(token), res = rows_('Results').filter(x => x.username === u.username);
  const att = rows_('Attempts').filter(a => a.username === u.username && a.status === 'open');
  const pays = rows_('Payments').filter(x => x.username === u.username);
  return examRows_().map(r => cfg_(r)).filter(c => canSee_(u, c)).map(c => {
    const mine = res.filter(x => Number(x.n) === c.n), a = att.find(x => Number(x.n) === c.n && new Date(x.end) > new Date());
    return { n: c.n, title: c.title, vi: c.vi, minutes: c.minutes, max: c.max, open: c.open, show: c.show,
      tries: mine.length, best: mine.length ? Math.max.apply(null, mine.map(x => Number(x.score))) : null,
      last: mine.length ? mine[mine.length - 1].id : null, active: a ? { id: a.id, end: a.end } : null,
      fee: c.fee, pay: c.fee ? payState_(pays, c.n) : null };
  }).sort((a, b) => a.n - b.n);
}
function startExam_(p, token) {
  const u = currentUser_(token), E = getExam_(p.n), c = E.c;
  if (!canSee_(u, c)) throw new Error('Đề này chưa được mở cho lớp của em.');
  if (u.role === 'student' && c.fee && !(payState_(rows_('Payments').filter(x => x.username === u.username), c.n) || {}).paid)
    throw new Error('Đề này cần thanh toán phí trước khi làm. Bấm “Thanh toán” trên thẻ đề.');
  return withLock_(() => {
    const atts = rows_('Attempts').filter(a => a.username === u.username && Number(a.n) === c.n && a.status === 'open');
    let a = atts.find(x => new Date(x.end).getTime() + 120000 > Date.now());
    if (!a) {
      const tries = rows_('Results').filter(x => x.username === u.username && Number(x.n) === c.n).length;
      if (u.role === 'student' && c.max && tries >= c.max) throw new Error('Em đã dùng hết ' + c.max + ' lượt làm đề này.');
      const st = new Date(), en = new Date(st.getTime() + c.minutes * 60000);
      a = { id: 'A' + st.getTime().toString(36) + Math.random().toString(36).slice(2, 6), username: u.username, n: c.n,
        start: st.toISOString(), end: en.toISOString(), status: 'open', answers: '{}', saved: st.toISOString() };
      append_('Attempts', a);
    }
    let ans = {}; try { ans = JSON.parse(a.answers || '{}'); } catch (e) {}
    return { attempt: { id: a.id, start: a.start, end: a.end, n: c.n }, answers: ans, paper: JSON.parse(E.r.paper), minutes: c.minutes, serverNow: now_() };
  });
}
function saveProgress_(p, token) {
  const u = currentUser_(token);
  const a = rows_('Attempts').find(x => x.id === p.attemptId && x.username === u.username);
  if (!a || a.status !== 'open') return false;
  const s = JSON.stringify(p.answers || {}); if (s.length > 40000) return false;
  update_('Attempts', a._row, { answers: s, saved: now_() });
  return true;
}
function items_(key) {
  const L = [];
  key.p1.forEach((q, i) => q.forEach((k, j) => L.push({ id: (i + 1) + '.' + j, q: i + 1, k, part: 0 })));
  key.q8.forEach((k, j) => L.push({ id: '8.' + j, q: 8, k, part: 1 }));
  key.q9.forEach((k, j) => L.push({ id: '9.' + j, q: 9, k, part: 1 }));
  Object.keys(key.mcq).forEach(n => L.push({ id: n, q: Number(n), k: key.mcq[n].key, part: 1 }));
  Object.keys(key.match).forEach(n => key.match[n].key.forEach((k, j) => L.push({ id: n + '.' + j, q: Number(n), k, part: 2 })));
  key.cloze.forEach((k, j) => L.push({ id: String(21 + j), q: 21 + j, k, part: 3, text: true }));
  return L;
}
const norm_ = s => String(s == null ? '' : s).trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').replace(/[.,!?;:]+$/, '');
function grade_(key, ans) {
  const L = items_(key), by = [0, 0, 0, 0], tot = [0, 0, 0, 0]; let c = 0; const wrongQ = {}, marks = {};
  L.forEach(it => {
    tot[it.part]++; const v = ans[it.id];
    const ok = it.text ? norm_(v) === norm_(it.k) && norm_(v) !== '' : String(v || '') === it.k;
    marks[it.id] = ok ? 1 : 0; if (ok) { c++; by[it.part]++; } else wrongQ[it.q] = 1;
  });
  return { correct: c, score: Math.round(c * 150 / TOTAL_ITEMS), by, tot, wrong: Object.keys(wrongQ).join(', '), marks };
}
function submitExam_(p, token) {
  const u = currentUser_(token);
  return withLock_(() => {
    const a = rows_('Attempts').find(x => x.id === p.attemptId && x.username === u.username);
    if (!a) throw new Error('Không tìm thấy lượt làm bài.');
    const prev = rows_('Results').find(x => x.attemptId === a.id);
    if (a.status !== 'open' && prev) return resultOut_(prev, u);
    const E = getExam_(a.n), key = JSON.parse(E.r.key), ans = p.answers || {};
    const g = grade_(key, ans), sec = Math.round((Date.now() - new Date(a.start).getTime()) / 1000);
    const late = Date.now() > new Date(a.end).getTime() + 120000;
    const flags = [];
    if (late) flags.push('nộp trễ');
    if (Number(p.leave) >= 3) flags.push('rời màn hình ' + p.leave + ' lần');
    if (sec < 600 && g.correct >= 50) flags.push('nộp rất nhanh');
    const L = items_(key), compact = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25].map(q =>
      q + ':' + L.filter(it => it.q === q).map(it => String(ans[it.id] || '-').trim() || '-').join(q >= 21 ? '' : '')).join(' ');
    const r = { id: 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), submittedAt: now_(), username: u.username, name: u.name, cls: u.cls,
      n: E.c.n, title: E.c.title, correct: g.correct, score: g.score, p1: g.by[0] + '/' + g.tot[0], p2: g.by[1] + '/' + g.tot[1],
      p3: g.by[2] + '/' + g.tot[2], p4: g.by[3] + '/' + g.tot[3], durationSec: Math.min(sec, E.c.minutes * 60 + 120),
      auto: p.auto ? 'Hết giờ – tự nộp' : 'Tự nộp', leave: Number(p.leave) || 0, flags: flags.join('; '), wrong: g.wrong,
      answers: JSON.stringify(ans), attemptId: a.id, device: String(p.device || '').slice(0, 30) };
    append_('Results', r);
    update_('Attempts', a._row, { status: 'done', answers: JSON.stringify(ans), saved: now_() });
    return resultOut_(r, u);
  });
}
function resultOut_(r, u) {
  const E = getExam_(r.n);
  const out = { id: r.id, n: Number(r.n), title: r.title, correct: Number(r.correct), score: Number(r.score), submittedAt: r.submittedAt,
    parts: [r.p1, r.p2, r.p3, r.p4], durationSec: Number(r.durationSec), auto: r.auto, canReview: u.role !== 'student' || E.c.show === 'ngay' };
  return out;
}
function myResults_(p, token) {
  const u = currentUser_(token);
  return rows_('Results').filter(x => x.username === u.username).map(r => resultOut_(r, u)).reverse();
}
function review_(p, token) {
  const u = currentUser_(token);
  const r = rows_('Results').find(x => x.id === p.id); if (!r) throw new Error('Không tìm thấy bài làm.');
  const staff = u.role === 'admin' || (u.role === 'teacher' && inScope_({ scope: clsList_(u.cls) }, r.cls));
  if (!staff && r.username !== u.username) throw new Error('Em không xem được bài này.');
  const E = getExam_(r.n);
  if (!staff && E.c.show !== 'ngay') throw new Error('Giáo viên chưa mở đáp án đề này.');
  const ans = JSON.parse(r.answers || '{}'), key = JSON.parse(E.r.key);
  return { result: resultOut_(r, u), paper: JSON.parse(E.r.paper), key, answers: ans, marks: grade_(key, ans).marks, student: { name: r.name, cls: r.cls } };
}

/* ============================== ADMIN ================================= */
function adminData_(p, token) {
  const me = staff_(token), all = rows_('Users');
  const users = all.filter(u => u.role === 'student' && inScope_(me, u.cls)).map(u => ({ username: u.username, name: u.name, cls: u.cls, status: u.status, lastLogin: u.lastLogin, createdAt: u.createdAt,
    dob: u.dob instanceof Date ? Utilities.formatDate(u.dob, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd') : String(u.dob || ''), phone: String(u.phone || ''), school: String(u.school || '') }));
  const teachers = me.role === 'admin' ? all.filter(u => u.role === 'teacher').map(u => ({ username: u.username, name: u.name, classes: clsList_(u.cls), status: u.status, lastLogin: u.lastLogin })) : [];
  const res = rows_('Results');
  const exams = examRows_().map(r => { const c = cfg_(r); const rr = res.filter(x => Number(x.n) === c.n);
    return Object.assign(c, { done: rr.length, avg: rr.length ? Math.round(rr.reduce((a, x) => a + Number(x.score), 0) / rr.length) : null }); });
  return { users, teachers, exams, version: SERVER_VERSION, role: me.role, scope: me.scope };
}
function slug_(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
}
function makeUsername_(name, cls, taken) {
  const w = slug_(name).split(/\s+/).filter(Boolean); if (!w.length) throw new Error('Tên trống.');
  const base = w[w.length - 1] + w.slice(0, -1).map(x => x[0]).join('') + slug_(cls).replace(/\s/g, '');
  let un = base, k = 1; while (taken[un]) un = base + (++k);
  taken[un] = 1; return un;
}
const pin_ = () => String(Math.floor(100000 + Math.random() * 900000));
function addStudents_(p, token) {
  const me = staff_(token);
  const list = (p.rows || []).map(r => ({ name: String(r.name || '').trim().replace(/\s+/g, ' '), cls: String(r.cls || '').trim().toUpperCase() })).filter(r => r.name && r.cls);
  const out = list.find(r => !inScope_(me, r.cls)); if (out) throw new Error('Thầy/cô chỉ tạo được tài khoản cho lớp mình quản lí (' + me.scope.join(', ') + ').');
  if (!list.length) throw new Error('Danh sách trống. Mỗi dòng: Họ và tên | Lớp');
  if (list.length > 300) throw new Error('Mỗi lần tối đa 300 học sinh.');
  return withLock_(() => {
    const taken = {}; rows_('Users').forEach(u => taken[String(u.username).toLowerCase()] = 1);
    const out = [], sh = sh_('Users'), h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String), vals = [];
    list.forEach(r => {
      const un = makeUsername_(r.name, r.cls, taken), pw = pin_(), salt = Utilities.getUuid();
      const o = { username: un, name: r.name, cls: r.cls, role: 'student', status: 'active', hash: hash_(pw, salt), salt, createdAt: now_(), lastLogin: '' };
      vals.push(h.map(k => txt_(o[k]))); out.push({ name: r.name, cls: r.cls, username: un, password: pw });
    });
    sh.getRange(sh.getLastRow() + 1, 1, vals.length, h.length).setValues(vals);
    return out;
  });
}
function findStudent_(username, me) {
  const u = rows_('Users').find(x => x.username === username); if (!u) throw new Error('Không tìm thấy tài khoản.');
  if (u.role === 'admin') throw new Error('Không thao tác trên tài khoản quản trị ở đây.');
  if (me && u.role === 'teacher' && me.role !== 'admin') throw new Error('Chỉ quản trị mới sửa được tài khoản giáo viên.');
  if (me && u.role === 'student' && !inScope_(me, u.cls)) throw new Error('Học sinh này không thuộc lớp thầy/cô quản lí.');
  return u;
}
function resetPassword_(p, token) {
  const me = staff_(token); const u = findStudent_(p.username, me), pw = pin_(), salt = Utilities.getUuid();
  update_('Users', u._row, { hash: hash_(pw, salt), salt }); return { username: u.username, name: u.name, cls: u.cls, password: pw };
}
function resetClass_(p, token) {
  const me = staff_(token); const cls = String(p.cls || '').toUpperCase(); if (!cls) throw new Error('Hãy chọn lớp.');
  if (!inScope_(me, cls)) throw new Error('Lớp này không thuộc thầy/cô quản lí.');
  return withLock_(() => rows_('Users').filter(u => u.role === 'student' && u.status !== 'pending' && String(u.cls).toUpperCase() === cls).map(u => {
    const pw = pin_(), salt = Utilities.getUuid(); update_('Users', u._row, { hash: hash_(pw, salt), salt });
    return { username: u.username, name: u.name, cls: u.cls, password: pw }; }));
}
function setUserStatus_(p, token) {
  const me = staff_(token);
  const names = [].concat(p.usernames || p.username || []), st = p.status === 'locked' ? 'locked' : 'active';
  return withLock_(() => { let k = 0; rows_('Users').forEach(u => { if (names.indexOf(u.username) >= 0 && ((u.role === 'student' && inScope_(me, u.cls)) || (u.role === 'teacher' && me.role === 'admin'))) { update_('Users', u._row, { status: st }); k++; } }); return k; });
}
function editUser_(p, token) {
  const me = staff_(token); const u = findStudent_(p.username, me), cls = String(p.cls || u.cls).trim().toUpperCase();
  if (!inScope_(me, cls)) throw new Error('Lớp mới không thuộc thầy/cô quản lí.');
  update_('Users', u._row, { name: String(p.name || u.name).trim(), cls }); return true;
}
function deleteUser_(p, token) {
  const me = staff_(token);
  return withLock_(() => { const u = findStudent_(p.username, me); sh_('Users').deleteRow(u._row);
    if (p.withResults) { const rr = rows_('Results').filter(x => x.username === u.username).map(x => x._row).sort((a, b) => b - a); rr.forEach(r => sh_('Results').deleteRow(r)); }
    return true; });
}
function updateExams_(p, token) {
  requireAdmin_(token);
  const ns = [].concat(p.ns || []).map(Number), f = p.fields || {};
  return withLock_(() => { let k = 0;
    examRows_().forEach(r => { if (ns.indexOf(Number(r.n)) < 0) return; const o = {};
      if ('open' in f) o['Mở cho HS'] = f.open ? 'Có' : 'Không';
      if ('classes' in f) o['Lớp được làm'] = f.classes && f.classes.length ? [].concat(f.classes).join(', ') : 'Tất cả';
      if ('show' in f) o['Xem đáp án'] = f.show === 'ngay' ? 'Ngay sau khi nộp' : 'Giáo viên mở sau';
      if ('max' in f) o['Số lần làm tối đa'] = Number(f.max) || 0;
      if ('minutes' in f) o['Thời gian (phút)'] = Math.max(5, Number(f.minutes) || 60);
      if ('students' in f) o['Học sinh được giao'] = [].concat(f.students || []).map(x => String(x).trim().toLowerCase()).filter(Boolean).join(', ');
      if ('fee' in f) o['Phí (đ)'] = Math.max(0, Math.round(Number(f.fee) || 0));
      update_('Exams', r._row, o); k++; });
    return k; });
}
function results_(p, token) {
  const me = staff_(token);
  return rows_('Results').filter(r => inScope_(me, r.cls) && (!p.cls || String(r.cls).toUpperCase() === String(p.cls).toUpperCase()) && (!p.n || Number(r.n) === Number(p.n)))
    .map(r => ({ id: r.id, submittedAt: r.submittedAt, username: r.username, name: r.name, cls: r.cls, n: Number(r.n), title: r.title,
      correct: Number(r.correct), score: Number(r.score), parts: [r.p1, r.p2, r.p3, r.p4], durationSec: Number(r.durationSec),
      auto: r.auto, leave: Number(r.leave) || 0, flags: r.flags, wrong: r.wrong })).reverse();
}
function deleteResult_(p, token) {
  requireAdmin_(token);
  return withLock_(() => { const r = rows_('Results').find(x => x.id === p.id); if (!r) throw new Error('Không tìm thấy kết quả.'); sh_('Results').deleteRow(r._row); return true; });
}

/* ======================= TẢI ĐỀ MỚI LÊN (bản 2) ======================= */
function examSource_(p, token) { requireAdmin_(token); const E = getExam_(p.n); return { paper: JSON.parse(E.r.paper), key: JSON.parse(E.r.key), cfg: E.c }; }
function checkExam_(paper, key) {
  if (!paper || !key) throw new Error('Thiếu nội dung đề.');
  const n = Number(paper.n); if (!(n > 0 && n < 10000 && n === Math.floor(n))) throw new Error('Số đề không hợp lệ.');
  if (!paper.en) throw new Error('Thiếu tên đề.');
  if (!(paper.notices || []).length || paper.notices.length !== 7) throw new Error('Phần 1 cần đúng 7 câu.');
  if ((paper.passage || []).length < 1) throw new Error('Phần 2 thiếu bài đọc.');
  let L; try { L = items_(key); } catch (e) { throw new Error('Đáp án chưa đầy đủ.'); }
  if (L.length !== TOTAL_ITEMS) throw new Error('Đề phải có đúng ' + TOTAL_ITEMS + ' ý chấm (hiện có ' + L.length + ').');
  if (L.some(it => !String(it.k == null ? '' : it.k).trim())) throw new Error('Có ý chưa có đáp án.');
  const s1 = JSON.stringify(paper), s2 = JSON.stringify(key);
  if (s1.length > 45000 || s2.length > 45000) throw new Error('Đề quá dài (mỗi ô Google Sheet tối đa 50.000 kí tự).');
  return { n, s1, s2 };
}
function addExam_(p, token) {
  requireAdmin_(token);
  const c = checkExam_(p.paper, p.key), paper = p.paper;
  return withLock_(() => {
    const old = examRows_().find(r => Number(r.n) === c.n);
    const title = 'Đề ' + c.n + ' · ' + String(paper.en).trim(), vi = String(paper.vi || '').trim();
    if (old) {
      if (!p.replace) throw new Error('TRUNG_DE');
      update_('Exams', old._row, { 'Tên đề': title, 'Chủ đề': vi, paper: c.s1, key: c.s2 });
      return { n: c.n, replaced: true };
    }
    append_('Exams', { n: c.n, 'Tên đề': title, 'Chủ đề': vi, 'Mở cho HS': 'Không', 'Lớp được làm': 'Tất cả', 'Xem đáp án': 'Ngay sau khi nộp',
      'Số lần làm tối đa': 0, 'Thời gian (phút)': 60, paper: c.s1, key: c.s2 });
    // sắp xếp lại theo số đề
    const sh = sh_('Exams'); if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).sort(1);
    return { n: c.n, replaced: false };
  });
}
function deleteExam_(p, token) {
  requireAdmin_(token);
  return withLock_(() => { const r = examRows_().find(x => Number(x.n) === Number(p.n)); if (!r) throw new Error('Không tìm thấy đề.'); sh_('Exams').deleteRow(r._row); return true; });
}

/* ============================ TÀI LIỆU (bản 2) ============================ */
function docFolder_() {
  const pr = PropertiesService.getScriptProperties(), id = pr.getProperty('DOC_FOLDER');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(DOC_FOLDER), f = it.hasNext() ? it.next() : DriveApp.createFolder(DOC_FOLDER);
  pr.setProperty('DOC_FOLDER', f.getId()); return f;
}
function docType_(name, mime, url) {
  const s = (String(name || '') + ' ' + String(mime || '')).toLowerCase(), u = String(url || '').toLowerCase();
  if (/youtube\.com|youtu\.be|vimeo\.com/.test(u) || /video|\.mp4|\.mov/.test(s)) return 'vid';
  if (/pdf/.test(s) || /\.pdf(\?|$)/.test(u)) return 'pdf';
  if (/word|\.docx?\b|opendocument\.text/.test(s) || /docs\.google\.com\/document/.test(u)) return 'doc';
  if (/powerpoint|presentation|\.pptx?\b/.test(s) || /docs\.google\.com\/presentation/.test(u)) return 'ppt';
  if (/excel|spreadsheet|\.xlsx?\b|\.csv/.test(s) || /docs\.google\.com\/spreadsheets/.test(u)) return 'xls';
  if (/image|\.png|\.jpe?g|\.gif|\.webp/.test(s)) return 'img';
  if (/audio|\.mp3|\.m4a|\.wav|\.ogg/.test(s)) return 'aud';
  return s.trim() ? 'file' : 'link';
}
function docOut_(r) {
  const cls = String(r['Lớp được xem'] || '').trim();
  return { id: r.id, title: String(r['Tiêu đề']), desc: String(r['Mô tả'] || ''), type: String(r['Loại'] || 'link'), url: String(r['Đường dẫn']),
    classes: !cls || /^tất cả|^all$/i.test(cls) ? [] : cls.split(/[,;]/).map(x => x.trim().toUpperCase()).filter(Boolean), createdAt: r['Ngày đăng'], file: !!r.fileId };
}
function listDocs_(p, token) {
  const u = currentUser_(token);
  return rows_('Docs').filter(r => r.id).map(docOut_)
    .filter(d => u.role !== 'student' || !d.classes.length || d.classes.indexOf(String(u.cls).toUpperCase()) >= 0).reverse();
}
function addDoc_(p, token) {
  requireAdmin_(token);
  const title = String(p.title || '').trim(); if (!title) throw new Error('Hãy nhập tiêu đề tài liệu.');
  let url = String(p.url || '').trim(), fileId = '', type, warn = '';
  if (p.file && p.file.b64) {
    const bytes = Utilities.base64Decode(p.file.b64);
    if (bytes.length > 20 * 1024 * 1024) throw new Error('Tệp quá lớn (tối đa 20 MB). Hãy tải lên Google Drive rồi dán đường dẫn.');
    const f = docFolder_().createFile(Utilities.newBlob(bytes, p.file.mime || 'application/octet-stream', String(p.file.name || title).slice(0, 120)));
    try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
    catch (e) { warn = 'Tài khoản Google của trường không cho chia sẻ công khai – học sinh cần đăng nhập Google của trường để mở tệp.'; }
    url = f.getUrl(); fileId = f.getId(); type = docType_(p.file.name, p.file.mime, '');
  } else {
    if (!/^https?:\/\//i.test(url)) throw new Error('Đường dẫn phải bắt đầu bằng http:// hoặc https://');
    type = docType_('', '', url);
  }
  const cls = [].concat(p.classes || []).map(x => String(x).trim().toUpperCase()).filter(Boolean);
  const d = { id: 'D' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), 'Tiêu đề': title, 'Mô tả': String(p.desc || '').trim(), 'Loại': type,
    'Đường dẫn': url, 'Lớp được xem': cls.length ? cls.join(', ') : 'Tất cả', 'Ngày đăng': now_(), fileId };
  append_('Docs', d);
  const o = docOut_(d); o.warn = warn; return o;
}
function deleteDoc_(p, token) {
  requireAdmin_(token);
  return withLock_(() => { const r = rows_('Docs').find(x => x.id === p.id); if (!r) throw new Error('Không tìm thấy tài liệu.');
    if (r.fileId) { try { DriveApp.getFileById(r.fileId).setTrashed(true); } catch (e) {} }
    sh_('Docs').deleteRow(r._row); return true; });
}

/* ================= BẢN 3: ĐĂNG KÝ · DUYỆT · GIÁO VIÊN LỚP ================= */
function prop_(k, d) { const v = PropertiesService.getScriptProperties().getProperty(k); return v === null ? d : v; }
function regInfo_() { return { open: prop_('REG_OPEN', '1') === '1', classes: clsList_(prop_('REG_CLASSES', '')) }; }
function register_(p) {
  const R = regInfo_(); if (!R.open) throw new Error('Hiện giáo viên chưa mở đăng ký. Em hãy nhờ giáo viên cấp tài khoản.');
  const name = String(p.name || '').trim().replace(/\s+/g, ' '), cls = String(p.cls || '').trim().toUpperCase(), pw = String(p.password || '');
  if (name.length < 4 || name.split(' ').length < 2) throw new Error('Hãy nhập đầy đủ họ và tên.');
  if (!/^[0-9A-Z]{2,8}$/.test(cls)) throw new Error('Lớp không hợp lệ (vd: 12A1).');
  if (R.classes.length && R.classes.indexOf(cls) < 0) throw new Error('Lớp ' + cls + ' chưa được mở đăng ký.');
  if (pw.length < 6) throw new Error('Mật khẩu cần ít nhất 6 kí tự.');
  const dob = String(p.dob || '').trim(), phone = String(p.phone || '').replace(/[\s.-]/g, ''), school = String(p.school || '').trim().slice(0, 80);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw new Error('Hãy chọn ngày sinh.');
  if (!/^0\d{9,10}$/.test(phone)) throw new Error('Số điện thoại chưa đúng.');
  if (!school) throw new Error('Hãy nhập tên trường.');
  return withLock_(() => {
    const all = rows_('Users');
    if (all.filter(u => u.status === 'pending').length >= 300) throw new Error('Đang có quá nhiều tài khoản chờ duyệt. Em hãy thử lại sau.');
    if (all.some(u => slug_(u.name) === slug_(name) && String(u.cls).toUpperCase() === cls)) throw new Error('Lớp ' + cls + ' đã có tài khoản tên “' + name + '”. Nếu quên mật khẩu, em hãy nhờ giáo viên cấp lại.');
    const taken = {}; all.forEach(u => taken[String(u.username).toLowerCase()] = 1);
    let un; const want = String(p.username || '').trim().toLowerCase();
    if (want) {
      if (!/^[a-z0-9._]{4,20}$/.test(want)) throw new Error('Tên đăng nhập 4–20 kí tự, chỉ gồm chữ thường không dấu, số, dấu chấm hoặc gạch dưới.');
      if (taken[want] || want === ADMIN_USER) throw new Error('Tên đăng nhập “' + want + '” đã có người dùng. Em hãy chọn tên khác (vd: thêm năm sinh).');
      un = want;
    } else un = makeUsername_(name, cls, taken);
    const salt = Utilities.getUuid();
    append_('Users', { username: un, name, cls, role: 'student', status: 'pending', hash: hash_(pw, salt), salt, createdAt: now_(), lastLogin: '', dob, phone, school });
    return { username: un, name, cls };
  });
}
function approve_(p, token) {
  const me = staff_(token), names = [].concat(p.usernames || []), ok = p.approve !== false;
  return withLock_(() => {
    const L = rows_('Users').filter(u => u.status === 'pending' && u.role === 'student' && names.indexOf(u.username) >= 0 && inScope_(me, u.cls));
    if (ok) L.forEach(u => update_('Users', u._row, { status: 'active' }));
    else L.map(u => u._row).sort((a, b) => b - a).forEach(r => sh_('Users').deleteRow(r));
    return L.length;
  });
}
function addTeacher_(p, token) {
  requireAdmin_(token);
  const name = String(p.name || '').trim().replace(/\s+/g, ' '), classes = clsList_([].concat(p.classes || []).join(','));
  if (!name) throw new Error('Hãy nhập họ tên giáo viên.'); if (!classes.length) throw new Error('Hãy nhập ít nhất một lớp quản lí.');
  return withLock_(() => {
    const taken = {}; rows_('Users').forEach(u => taken[String(u.username).toLowerCase()] = 1);
    const un = makeUsername_(name, 'gv', taken), pw = pin_(), salt = Utilities.getUuid();
    append_('Users', { username: un, name, cls: classes.join(', '), role: 'teacher', status: 'active', hash: hash_(pw, salt), salt, createdAt: now_(), lastLogin: '' });
    return { username: un, name, cls: classes.join(', '), password: pw };
  });
}
function editTeacher_(p, token) {
  requireAdmin_(token);
  const u = rows_('Users').find(x => x.username === p.username && x.role === 'teacher'); if (!u) throw new Error('Không tìm thấy giáo viên.');
  const classes = clsList_([].concat(p.classes || []).join(',')); if (!classes.length) throw new Error('Hãy nhập ít nhất một lớp.');
  update_('Users', u._row, { name: String(p.name || u.name).trim(), cls: classes.join(', ') }); return true;
}
function getSettings_(p, token) {
  requireAdmin_(token);
  return { regOpen: prop_('REG_OPEN', '1') === '1', regClasses: prop_('REG_CLASSES', ''), payQr: prop_('PAY_QR', ''), payName: prop_('PAY_NAME', ''), payNote: prop_('PAY_NOTE', '') };
}
function saveSettings_(p, token) {
  requireAdmin_(token); const pr = PropertiesService.getScriptProperties();
  if ('regOpen' in p) pr.setProperty('REG_OPEN', p.regOpen ? '1' : '0');
  if ('regClasses' in p) pr.setProperty('REG_CLASSES', clsList_(p.regClasses).join(', '));
  if ('payQr' in p) { const q = String(p.payQr || '').trim(); if (q && !/^000201/.test(q)) throw new Error('Mã QR không phải mã chuyển khoản ngân hàng (VietQR).'); pr.setProperty('PAY_QR', q); }
  if ('payName' in p) pr.setProperty('PAY_NAME', String(p.payName || '').trim().slice(0, 60));
  if ('payNote' in p) pr.setProperty('PAY_NOTE', String(p.payNote || '').trim().slice(0, 300));
  return getSettings_(p, token);
}

/* ============================== TIN NHẮN ============================== */
function msgOut_(m, me) { return { id: m.id, at: m.at, from: m.from, fromName: m.fromName, role: m.role, text: m.text, mine: m.from === me.username }; }
function chatThreads_(p, token) {
  const me = staff_(token), users = {}; rows_('Users').forEach(u => users[u.username] = u);
  const T = {};
  rows_('Messages').forEach(m => { const st = users[m.student]; if (!st || !inScope_(me, st.cls)) return;
    const t = T[m.student] = T[m.student] || { student: m.student, name: st.name, cls: st.cls, unread: 0, n: 0 };
    t.n++; t.last = String(m.text).slice(0, 80); t.lastAt = m.at; t.lastRole = m.role;
    if (m.role === 'student' && !m.seenStaff) t.unread++; });
  return Object.keys(T).map(k => T[k]).sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)));
}
function thread_(p, token) {
  const u = currentUser_(token);
  if (u.role === 'student') return { u, student: u.username, staff: false };
  const me = staff_(token), st = rows_('Users').find(x => x.username === p.student && x.role === 'student');
  if (!st || !inScope_(me, st.cls)) throw new Error('Không tìm thấy học sinh.');
  return { u: me, student: st.username, staff: true, st };
}
function chatGet_(p, token) {
  const T = thread_(p, token), L = rows_('Messages').filter(m => m.student === T.student);
  const col = T.staff ? 'seenStaff' : 'seenStudent';
  const unseen = L.filter(m => (T.staff ? m.role === 'student' : m.role !== 'student') && !m[col]);
  if (unseen.length) withLock_(() => unseen.forEach(m => update_('Messages', m._row, { [col]: now_() })));
  return { messages: L.slice(-200).map(m => msgOut_(m, T.u)), student: T.st ? { username: T.st.username, name: T.st.name, cls: T.st.cls } : null };
}
function chatSend_(p, token) {
  const T = thread_(p, token), text = String(p.text || '').trim().slice(0, 1000);
  if (!text) throw new Error('Tin nhắn trống.');
  if (!T.staff) { const since = Date.now() - 10 * 60000;
    if (rows_('Messages').filter(m => m.from === T.u.username && new Date(m.at).getTime() > since).length >= 15) throw new Error('Em gửi nhiều quá, hãy chờ vài phút rồi gửi tiếp.'); }
  const m = { id: 'M' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: now_(), student: T.student, from: T.u.username, fromName: T.u.name,
    role: T.u.role, text, seenStaff: T.staff ? now_() : '', seenStudent: T.staff ? '' : now_() };
  append_('Messages', m); return msgOut_(m, T.u);
}
function badges_(p, token) {
  const u = currentUser_(token);
  if (u.role === 'student') return { chat: rows_('Messages').filter(m => m.student === u.username && m.role !== 'student' && !m.seenStudent).length };
  const me = staff_(token), users = {}; rows_('Users').forEach(x => users[x.username] = x);
  return {
    chat: rows_('Messages').filter(m => m.role === 'student' && !m.seenStaff && users[m.student] && inScope_(me, users[m.student].cls)).length,
    pending: Object.keys(users).filter(k => users[k].status === 'pending' && users[k].role === 'student' && inScope_(me, users[k].cls)).length,
    pay: rows_('Payments').filter(x => x.status === 'cho' && inScope_(me, x.cls)).length
  };
}

/* ============================== THANH TOÁN ============================== */
function payState_(pays, n) {
  const L = pays.filter(x => Number(x.n) === Number(n)); if (!L.length) return null;
  if (L.some(x => x.status === 'da')) return { paid: true, status: 'da' };
  const last = L[L.length - 1]; return { paid: false, status: last.status, memo: last.memo, amount: Number(last.amount), id: last.id };
}
function payInfo_(p, token) { currentUser_(token); return { qr: prop_('PAY_QR', ''), name: prop_('PAY_NAME', ''), note: prop_('PAY_NOTE', '') }; }
function payMemo_(n, un) { return ('VSAT' + n + ' ' + String(un).toUpperCase()).replace(/[^A-Z0-9 ]/g, '').slice(0, 25); }
function payRequest_(p, token) {
  const u = currentUser_(token); if (u.role !== 'student') throw new Error('Chỉ học sinh mới cần thanh toán.');
  const E = getExam_(p.n); if (!canSee_(u, E.c)) throw new Error('Đề này chưa được mở cho lớp của em.');
  if (!E.c.fee) throw new Error('Đề này miễn phí.');
  return withLock_(() => {
    const st = payState_(rows_('Payments').filter(x => x.username === u.username), E.c.n);
    if (st && (st.paid || st.status === 'cho')) return st;
    const r = { id: 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: now_(), username: u.username, name: u.name, cls: u.cls,
      n: E.c.n, amount: E.c.fee, memo: payMemo_(E.c.n, u.username), status: 'cho', by: '', doneAt: '' };
    append_('Payments', r); return { paid: false, status: 'cho', memo: r.memo, amount: r.amount, id: r.id };
  });
}
function payments_(p, token) {
  const me = staff_(token);
  return rows_('Payments').filter(x => inScope_(me, x.cls) && (!p.status || x.status === p.status)).map(x => ({ id: x.id, at: x.at, username: x.username, name: x.name, cls: x.cls,
    n: Number(x.n), amount: Number(x.amount), memo: x.memo, status: x.status, by: x.by, doneAt: x.doneAt })).reverse();
}
function paySet_(p, token) {
  const me = staff_(token), ids = [].concat(p.ids || []), st = p.status === 'da' ? 'da' : p.status === 'tuchoi' ? 'tuchoi' : 'cho';
  return withLock_(() => { let k = 0; rows_('Payments').forEach(x => { if (ids.indexOf(x.id) >= 0 && inScope_(me, x.cls)) { update_('Payments', x._row, { status: st, by: me.username, doneAt: now_() }); k++; } }); return k; });
}
function payGrant_(p, token) {
  const me = staff_(token), st = findStudent_(p.username, me), E = getExam_(p.n);
  append_('Payments', { id: 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: now_(), username: st.username, name: st.name, cls: st.cls,
    n: E.c.n, amount: 0, memo: 'Miễn phí', status: 'da', by: me.username, doneAt: now_() });
  return true;
}
