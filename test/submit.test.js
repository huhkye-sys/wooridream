'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { validate, toRow, ValidationError } = require('../lib/validate');
const { PAGE_TITLES } = require('../lib/pages');
const handler = require('../api/submit');

const ID = 'abcdefghijklmnop1234';
const ok = (o) => validate({ id: ID, ...o });

test('서버 페이지 목록이 index.html 목차와 동일', () => {
  const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  const m = html.match(/const tocTitles = \[([\s\S]*?)\];/)[1];
  const titles = [...m.matchAll(/'([^']*)'/g)].map(x => x[1]);
  assert.deepStrictEqual(titles, PAGE_TITLES);
});
test('검증: 정상/경계', () => {
  assert.strictEqual(ok({ message: 'a'.repeat(500) }).message.length, 500);
  assert.throws(() => ok({ message: 'a'.repeat(501) }), ValidationError);
  assert.throws(() => ok({ message: 'x', name: 'n'.repeat(31) }), ValidationError);
  assert.throws(() => ok({ message: 'x', hearts: [0] }), ValidationError);
  assert.throws(() => ok({ message: 'x', hearts: [10] }), ValidationError);
  assert.throws(() => ok({ message: 'x', hearts: ['3'] }), ValidationError);
  assert.throws(() => ok({ message: 'x', vote: 'hack' }), ValidationError);
  assert.throws(() => ok({ message: 'x', title: 'injected' }), ValidationError);
  assert.throws(() => validate({ message: 'x' }), ValidationError);          // id 없음
  assert.throws(() => ok({}), ValidationError);                              // 완전 빈 응답
  assert.throws(() => ok({ name: '홍길동' }), ValidationError);               // 이름만 있는 응답
  assert.deepStrictEqual(ok({ hearts: [9, 3, 3, 6] }).hearts, [3, 6, 9]);
});
test('행 구성: 이름 미기재 / 페이지 정렬 / 제목은 서버 기준 / 수식 문자열 그대로', () => {
  const row = toRow(ok({ hearts: [9, 3], vote: 'new', newName: 'WAVE', message: '=HYPERLINK("x")' }), new Date('2027-01-03T05:05:09Z'));
  assert.strictEqual(row.length, 11);
  assert.strictEqual(row[0], '2027-01-03 14:05:09');
  assert.strictEqual(row[2], '이름 미기재');
  assert.strictEqual(row[3], '새로운 이름을 제안하고 싶어요');
  assert.strictEqual(row[4], 'WAVE');
  assert.strictEqual(row[5], '3, 9');
  assert.strictEqual(row[6], '03 다음 모임이 기다려지는 팀\n09 여러분의 이야기');
  assert.strictEqual(row[7], '=HYPERLINK("x")');
  assert.strictEqual(toRow(ok({ vote: 'flow', newName: 'ignored' }))[4], '');
});

test('새 항목: 선택사항 · J/K열 · 길이 제한 · 예전 선택값 호환', () => {
  const row = toRow(ok({ vote: 'explore', voteNote: '물결\n배', expect: '웃는 팀' }));
  assert.deepStrictEqual([row[9], row[10]], ['물결\n배', '웃는 팀']);
  assert.deepStrictEqual(toRow(ok({ message: 'x' })).slice(9), ['', '']);      // 새 항목 없이도 저장
  assert.strictEqual(ok({ expect: 'x' }).expect, 'x');                        // 새 질문만 답해도 저장
  assert.strictEqual(ok({ message: 'x', voteNote: '선택 없음' }).voteNote, '');
  assert.throws(() => ok({ vote: 'flow', voteNote: 'a'.repeat(301) }), ValidationError);
  assert.throws(() => ok({ expect: 'a'.repeat(501) }), ValidationError);
  for (const v of ['develop', 'explore', 'keep', 'undecided']) assert.strictEqual(ok({ vote: v }).vote, v);
});

// ---- 핸들러 (가짜 시트) ----
function call(body, { method = 'POST', headers = {}, deps } = {}) {
  const req = { method, body, headers: { origin: 'https://wooridream-tau.vercel.app', host: 'wooridream-tau.vercel.app', 'content-type': 'application/json', 'x-forwarded-for': '9.9.9.' + Math.floor(Math.random() * 250), ...headers }, socket: {} };
  let status, out;
  const res = { setHeader() {}, set statusCode(v) { status = v; }, end(t) { out = JSON.parse(t); } };
  return handler(req, res, deps).then(() => ({ status, out }));
}
function fake(over = {}) {
  const rows = [];
  return { rows, getConfig: () => ({ tab: 'T' }), hasId: async (c, id) => rows.some(r => r[1] === id), appendRow: async (c, r) => { rows.push(r); }, ...over };
}
test('핸들러: 저장 성공 / 같은 ID 재시도는 중복 저장 안 됨', async () => {
  const s = fake(); const body = { id: ID, message: '안녕' };
  assert.deepStrictEqual((await call(body, { deps: { sheets: s } })).out, { ok: true });
  const again = await call(body, { deps: { sheets: s } });
  assert.strictEqual(again.out.ok, true); assert.strictEqual(again.out.duplicate, true);
  assert.strictEqual(s.rows.length, 1);
});
test('핸들러: 시트 오류면 ok:true 를 절대 돌려주지 않음', async () => {
  const s = fake({ appendRow: async () => { throw new Error('sheets_failed:500'); } });
  const r = await call({ id: ID, message: 'x' }, { deps: { sheets: s } });
  assert.strictEqual(r.status, 502); assert.notStrictEqual(r.out.ok, true);
});
test('핸들러: 미설정 503 / GET 405 / 타 도메인 403 / 잘못된 입력 400', async () => {
  assert.strictEqual((await call({ id: ID, message: 'x' }, { deps: { sheets: fake({ getConfig: () => null }) } })).status, 503);
  assert.strictEqual((await call({}, { method: 'GET', deps: { sheets: fake() } })).status, 405);
  assert.strictEqual((await call({ id: ID, message: 'x' }, { headers: { origin: 'https://evil.example' }, deps: { sheets: fake() } })).status, 403);
  assert.strictEqual((await call({ id: ID, message: 'x', extra: 1 }, { deps: { sheets: fake() } })).status, 400);
});
test('핸들러: 요청 제한', async () => {
  const s = fake(); let last;
  for (let i = 0; i < 10; i++) last = await call({ id: 'id' + String(i).padStart(18, '0'), message: 'x' }, { headers: { 'x-forwarded-for': '1.2.3.4' }, deps: { sheets: s } });
  assert.strictEqual(last.status, 429);
});
test('로그에 사용자 입력이 남지 않음', async () => {
  const logs = []; const orig = console.error; console.error = (...a) => logs.push(a.join(' '));
  await call({ id: ID, message: '비밀의견', name: '비밀이름' }, { deps: { sheets: fake({ appendRow: async () => { throw new Error('boom'); } }) } });
  console.error = orig;
  assert.ok(logs.length && !logs.join('').includes('비밀'));
});

// ---- Google 인증/시트 호출 형태 (가짜 fetch + 임시 RSA 키) ----
test('sheets: JWT 서명 · RAW append · ID 조회 요청 형태', async () => {
  const crypto = require('crypto');
  const sheets = require('../lib/sheets');
  sheets._resetToken();
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const cfg = sheets.getConfig({ GOOGLE_SHEET_ID: 'SID', GOOGLE_SERVICE_ACCOUNT_EMAIL: 'sa@x.iam.gserviceaccount.com', GOOGLE_PRIVATE_KEY: privateKey.replace(/\n/g, '\\n') });
  assert.ok(cfg && cfg.key.includes('\n') && cfg.tab === 'ISSUE_000');
  const calls = [];
  const f = async (url, o) => {
    calls.push({ url: String(url), o });
    if (String(url).includes('oauth2')) return { ok: true, json: async () => ({ access_token: 'T', expires_in: 3600 }) };
    if (String(url).includes('!B:B')) return { ok: true, json: async () => ({ values: [['응답 고유 ID', 'old-id']] }) };
    return { ok: true, json: async () => ({}) };
  };
  assert.strictEqual(await sheets.hasId(cfg, 'old-id', f), true);
  assert.strictEqual(await sheets.hasId(cfg, 'new-id', f), false);
  await sheets.appendRow(cfg, ['a'], f);
  const [, assertion] = [0, new URLSearchParams(calls[0].o.body).get('assertion')];
  const [h, c, sig] = assertion.split('.');
  assert.ok(crypto.createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(sig.replace(/-/g, '+').replace(/_/g, '/'), 'base64')));
  assert.strictEqual(JSON.parse(Buffer.from(c, 'base64url')).scope, 'https://www.googleapis.com/auth/spreadsheets');
  const app = calls.find(x => x.url.includes(':append'));
  assert.ok(app.url.includes('valueInputOption=RAW') && app.url.includes('INSERT_ROWS'));
  assert.strictEqual(app.o.headers.Authorization, 'Bearer T');
  assert.strictEqual(calls.filter(x => x.url.includes('oauth2')).length, 1);   // 토큰 재사용
});
