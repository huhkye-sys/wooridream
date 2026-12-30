'use strict';
const { PAGE_TITLES, VOTE_LABELS } = require('./pages');

const ALLOWED = new Set(['id', 'name', 'vote', 'newName', 'hearts', 'message', 'version', 'voteNote', 'expect']);
const MAX_BODY = 8 * 1024;          // 요청 본문 상한 (바이트)
const MAX_MESSAGE = 500, MAX_NAME = 30, MAX_NOTE = 300;
const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const VERSION = 'ISSUE 000 · 2027';

class ValidationError extends Error {}

// 제어문자 제거 + 유니코드 정규화. keepNewline: 의견은 줄바꿈 허용
function clean(v, keepNewline) {
  let s = String(v).normalize('NFC').replace(/\r\n?/g, '\n');
  s = s.replace(keepNewline ? /[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g : /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '');
  return s.trim();
}
const len = (s) => [...s].length;

/** 요청 본문(객체) → 시트에 쓸 정제된 값. 문제가 있으면 ValidationError */
function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ValidationError('bad body');
  for (const k of Object.keys(body)) if (!ALLOWED.has(k)) throw new ValidationError('unknown field');

  if (typeof body.id !== 'string' || !ID_RE.test(body.id)) throw new ValidationError('bad id');

  let name = '';
  if (body.name != null) {
    if (typeof body.name !== 'string') throw new ValidationError('bad name');
    name = clean(body.name, false);
    if (len(name) > MAX_NAME) throw new ValidationError('name too long');
  }

  let vote = '';
  if (body.vote != null && body.vote !== '') {
    if (typeof body.vote !== 'string' || !Object.prototype.hasOwnProperty.call(VOTE_LABELS, body.vote)) throw new ValidationError('bad vote');
    vote = body.vote;
  }

  let newName = '';
  if (body.newName != null && body.newName !== '') {
    if (typeof body.newName !== 'string') throw new ValidationError('bad newName');
    newName = clean(body.newName, false);
    if (len(newName) > MAX_NAME) throw new ValidationError('newName too long');
  }
  if (vote !== 'new') newName = '';

  let hearts = [];
  if (body.hearts != null) {
    if (!Array.isArray(body.hearts) || body.hearts.length > PAGE_TITLES.length) throw new ValidationError('bad hearts');
    const set = new Set();
    for (const n of body.hearts) {
      if (!Number.isInteger(n) || n < 1 || n > PAGE_TITLES.length) throw new ValidationError('bad page');
      set.add(n);
    }
    hearts = [...set].sort((a, b) => a - b);
  }

  let message = '';
  if (body.message != null) {
    if (typeof body.message !== 'string') throw new ValidationError('bad message');
    message = clean(body.message, true);
    if (len(message) > MAX_MESSAGE) throw new ValidationError('message too long');
  }

  let voteNote = '';
  if (body.voteNote != null) {
    if (typeof body.voteNote !== 'string') throw new ValidationError('bad voteNote');
    voteNote = clean(body.voteNote, true);
    if (len(voteNote) > MAX_NOTE) throw new ValidationError('voteNote too long');
  }
  if (!vote) voteNote = '';

  let expect = '';
  if (body.expect != null) {
    if (typeof body.expect !== 'string') throw new ValidationError('bad expect');
    expect = clean(body.expect, true);
    if (len(expect) > MAX_MESSAGE) throw new ValidationError('expect too long');
  }

  if (body.version != null && body.version !== VERSION) throw new ValidationError('bad version');

  // 완전히 빈 응답은 저장하지 않음 (이름만 있는 경우도 의견 없음으로 간주)
  if (!message && !expect && !vote && hearts.length === 0) throw new ValidationError('empty');

  return { id: body.id, name, vote, newName, hearts, message, voteNote, expect };
}

/** 시트 한 행 (A~K). 새 항목은 기존 데이터가 밀리지 않게 맨 뒤(J, K)에만 추가. valueInputOption=RAW 로 저장되므로 '=' 로 시작하는 입력도 수식이 아닌 문자열로 기록된다. */
function toRow(v, now = new Date()) {
  const kst = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).format(now);                                   // "2027-01-03 14:05:09"
  const voteText = v.vote ? VOTE_LABELS[v.vote] : '';
  return [
    kst,
    v.id,
    (v.name || '이름 미기재'),
    voteText,
    (v.vote === 'new' ? v.newName : ''),
    v.hearts.join(', '),
    v.hearts.map(n => `${String(n).padStart(2, '0')} ${PAGE_TITLES[n - 1]}`).join('\n'),
    (v.message),
    VERSION,
    v.voteNote,
    v.expect
  ];
}

module.exports = { validate, toRow, ValidationError, MAX_BODY, VERSION };
