'use strict';
// POST /api/submit — 의견을 구글 시트에 한 행으로 추가한다. 저장이 확인된 경우에만 { ok: true } 를 돌려준다.
const { validate, toRow, ValidationError, MAX_BODY } = require('../lib/validate');
const sheets = require('../lib/sheets');

// ---- 요청 제한 (메모리, 인스턴스별 best-effort). IP는 이 메모리 안에서만 쓰고 시트/로그에 남기지 않는다. ----
const hits = new Map();
const WINDOW_MS = 10 * 60 * 1000, MAX_HITS = 8;
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < WINDOW_MS)) hits.delete(k);
  return arr.length > MAX_HITS;
}
// 같은 ID 동시 요청(더블탭/재시도 겹침) 방지
const inflight = new Set();

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const o = new URL(origin);
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (o.host === host) return true;
    return o.hostname === 'localhost' || o.hostname === '127.0.0.1';
  } catch (e) { return false; }
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new ValidationError('too large');
    chunks.push(c);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (Buffer.byteLength(text) > MAX_BODY) throw new ValidationError('too large');
  try { return JSON.parse(text); } catch (e) { throw new ValidationError('bad json'); }
}

module.exports = async function handler(req, res, deps = {}) {
  const S = deps.sheets || sheets;
  try {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { ok: false, error: 'method' }); }
    if (!sameOrigin(req)) return send(res, 403, { ok: false, error: 'origin' });
    const ctype = String(req.headers['content-type'] || '');
    if (!ctype.includes('application/json')) return send(res, 415, { ok: false, error: 'type' });
    const len = Number(req.headers['content-length'] || 0);
    if (len > MAX_BODY) return send(res, 413, { ok: false, error: 'size' });

    const ip = String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || 'x').trim();
    if (limited(ip)) { res.setHeader('Retry-After', '600'); return send(res, 429, { ok: false, error: 'rate' }); }

    let data;
    try { data = validate(await readBody(req)); }
    catch (e) {
      if (e instanceof ValidationError) return send(res, e.message === 'too large' ? 413 : 400, { ok: false, error: 'invalid' });
      throw e;
    }

    const cfg = S.getConfig();
    if (!cfg) return send(res, 503, { ok: false, error: 'not_configured' });

    if (inflight.has(data.id)) return send(res, 409, { ok: false, error: 'busy' });
    inflight.add(data.id);
    try {
      if (await S.hasId(cfg, data.id)) return send(res, 200, { ok: true, duplicate: true });   // 재시도: 이미 저장됨
      await S.appendRow(cfg, toRow(data));
      return send(res, 200, { ok: true });
    } finally { inflight.delete(data.id); }
  } catch (e) {
    // 이름·의견 등 사용자 입력은 로그에 남기지 않는다. 오류 종류만 기록.
    console.error('submit_failed', String(e && e.message).slice(0, 60));
    return send(res, 502, { ok: false, error: 'upstream' });
  }
};
