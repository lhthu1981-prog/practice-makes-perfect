// Giả lập Google Apps Script để chạy Code.gs trong Node
const vm = require('vm'), fs = require('fs'), crypto = require('crypto');
const STATS = { reads: 0, readCells: 0, writes: 0 };
function cellStr(v) { if (v === null || v === undefined) return ''; if (v instanceof Date) return v; let s = String(v); if (s[0] === "'") s = s.slice(1); return s; }
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getValues() { STATS.reads++; STATS.readCells += this.nr * this.nc; const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) { const v = (this.sh.d[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? '' : v); } out.push(row); } return out; }
  setValues(v) { STATS.writes++; for (let i = 0; i < v.length; i++) { const rr = this.r - 1 + i; while (this.sh.d.length <= rr) this.sh.d.push([]); for (let j = 0; j < v[i].length; j++) this.sh.d[rr][this.c - 1 + j] = cellStr(v[i][j]); } return this; }
  clearContent() { STATS.writes++; for (let i = 0; i < this.nr; i++) { const row = this.sh.d[this.r - 1 + i]; if (row) for (let j = 0; j < this.nc; j++) row[this.c - 1 + j] = ''; } this.sh.trim(); return this; }
  setNumberFormat() { return this; } setFontWeight() { return this; } setBackground() { return this; }
}
class Sheet {
  constructor(name) { this.name = name; this.d = []; }
  trim() { while (this.d.length && this.d[this.d.length - 1].every(v => v === '' || v == null)) this.d.pop(); }
  getName() { return this.name; }
  getLastRow() { this.trim(); return this.d.length; }
  getLastColumn() { return Math.max(0, ...this.d.map(r => { let n = r.length; while (n && (r[n - 1] === '' || r[n - 1] == null)) n--; return n; })); }
  getMaxRows() { return Math.max(1000, this.d.length); } getMaxColumns() { return Math.max(26, this.getLastColumn()); }
  insertColumnsAfter() {}
  getRange(r, c, nr, nc) { return new Range(this, r, c, nr || 1, nc || 1); }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(v) { STATS.writes++; this.trim(); this.d.push(v.map(cellStr)); }
  deleteRow(r) { STATS.writes++; this.d.splice(r - 1, 1); }
  setFrozenRows() {}
}
function makeEnv(dataFile) {
  const ss = { sheets: new Map(), getSheetByName(n) { return this.sheets.get(n) || null; }, insertSheet(n) { const s = new Sheet(n); this.sheets.set(n, s); return s; },
    getSheets() { return [...this.sheets.values()]; }, deleteSheet(s) { this.sheets.delete(s.name); }, getId() { return 'SS1'; }, getUrl() { return 'https://docs.google.com/x'; } };
  const cache = new Map();
  const bytes = s => Buffer.byteLength(String(s), 'utf8');
  const CacheService = { getScriptCache: () => ({
    get: k => cache.has(k) ? cache.get(k) : null,
    put: (k, v) => { if (bytes(v) > 100000) throw new Error('Argument too large: value'); cache.set(k, String(v)); },
    putAll: o => { Object.keys(o).forEach(k => { if (bytes(o[k]) > 100000) throw new Error('Argument too large: value'); cache.set(k, String(o[k])); }); },
    getAll: ks => { const o = {}; ks.forEach(k => { if (cache.has(k)) o[k] = cache.get(k); }); return o; },
    remove: k => cache.delete(k) }) };
  const props = new Map();
  const ctx = {
    SpreadsheetApp: { openById: () => ss, getActiveSpreadsheet: () => ss },
    CacheService, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) || null, setProperty: (k, v) => props.set(k, v) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock() { return true; }, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID(), computeDigest: (a, s) => [...crypto.createHash('sha256').update(s).digest()], base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64'),
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, formatDate: d => d.toISOString().slice(0, 10) },
    HtmlService: {}, ContentService: { createTextOutput: t => ({ setMimeType() { return this; }, t }), MimeType: { JSON: 1 } },
    Logger: { log() {} }, console, Date, Math, JSON,
  };
  vm.createContext(ctx);
  const code = fs.readFileSync(process.env.CODE || '/home/claude/practice-makes-perfect/Code.gs', 'utf8');
  return { ss, cache, ctx, code, STATS };
}
// Mỗi yêu cầu = một lượt chạy mới (biến toàn cục mới), dữ liệu Sheet + Cache dùng chung
function Server() {
  const env = makeEnv();
  const run = (fn, args) => { const c = vm.createContext(Object.assign({}, env.ctx)); vm.runInContext(env.code + '\n;this.__r = ' + fn + '.apply(null, ' + JSON.stringify(args) + ');', c); return c.__r; };
  run('setup', []);
  return { api: (a, p, t) => run('api', [a, p, t]), run, env };
}
module.exports = { Server, STATS };
