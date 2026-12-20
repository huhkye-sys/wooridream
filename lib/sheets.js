'use strict';
// 의존성 없는 Google Sheets 클라이언트: 서비스 계정 JWT(RS256) → 액세스 토큰 → Sheets REST API
const crypto = require('crypto');

const TAB_DEFAULT = 'ISSUE_000';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

function getConfig(env = process.env) {
  const sheetId = (env.GOOGLE_SHEET_ID || '').trim();
  const email = (env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim();
  let key = env.GOOGLE_PRIVATE_KEY || '';
  key = key.trim().replace(/^"|"$/g, '').replace(/\\n/g, '\n');   // Vercel/.env 에서 \n 으로 들어온 줄바꿈 복원
  const tab = (env.GOOGLE_SHEET_TAB || TAB_DEFAULT).trim();
  if (!sheetId || !email || !key.includes('PRIVATE KEY')) return null;
  return { sheetId, email, key, tab };
}

const b64u = (b) => Buffer.from(b).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

let tokenCache = { token: '', exp: 0 };
async function getToken(cfg, fetchImpl = fetch) {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache.token && tokenCache.exp - 60 > now) return tokenCache.token;
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: cfg.email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(cfg.key);
  const res = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64u(sig)}` })
  });
  if (!res.ok) throw new Error('auth_failed:' + res.status);
  const j = await res.json();
  tokenCache = { token: j.access_token, exp: now + (j.expires_in || 3600) };
  return tokenCache.token;
}

const q = (tab) => encodeURIComponent(`'${tab}'`);

async function api(cfg, path, opts = {}, fetchImpl = fetch) {
  const token = await getToken(cfg, fetchImpl);
  const res = await fetchImpl(`${API}/${cfg.sheetId}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
  if (!res.ok) { const e = new Error('sheets_failed:' + res.status); e.status = res.status; throw e; }
  return res.json();
}

/** 같은 응답 ID가 이미 있는지 (B열 조회) */
async function hasId(cfg, id, fetchImpl) {
  const j = await api(cfg, `/values/${q(cfg.tab)}!B:B?majorDimension=COLUMNS`, {}, fetchImpl);
  const col = (j.values && j.values[0]) || [];
  return col.includes(id);
}

/** 새 행으로 추가 (기존 데이터는 절대 덮어쓰지 않음). RAW: 입력값이 수식으로 해석되지 않는다. */
async function appendRow(cfg, row, fetchImpl) {
  const url = `/values/${q(cfg.tab)}!A:I:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  return api(cfg, url, { method: 'POST', body: JSON.stringify({ values: [row] }) }, fetchImpl);
}

module.exports = { getConfig, getToken, api, hasId, appendRow, TAB_DEFAULT, _resetToken: () => { tokenCache = { token: '', exp: 0 }; } };
