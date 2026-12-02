// 공용 도우미: Supabase RPC 호출, 학번 토큰 서명·확인, 요청 본문 읽기
import crypto from 'node:crypto';

const env = (k) => {
  const v = process.env[k];
  if (!v) throw new HttpError(500, `서버 설정(${k})이 비어 있습니다.`);
  return v;
};

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function rpc(fn, args) {
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: env('SUPABASE_KEY'),
      Authorization: `Bearer ${env('SUPABASE_KEY')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ p_secret: env('APP_SECRET'), ...args })
  });
  const text = await res.text();
  if (!res.ok) {
    console.error('rpc error', fn, res.status, text.slice(0, 300));
    throw new HttpError(502, '데이터베이스 요청에 실패했습니다.');
  }
  return text ? JSON.parse(text) : null;
}

const b64url = (s) => Buffer.from(s).toString('base64url');
const sign = (data) => crypto.createHmac('sha256', env('SESSION_SECRET')).update(data).digest('base64url');

export function makeToken(sid) {
  const payload = b64url(JSON.stringify({ sid, exp: Date.now() + 12 * 3600 * 1000 }));
  return `${payload}.${sign(payload)}`;
}

export function readToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) throw new HttpError(401, '다시 학번으로 들어와 주세요.');
  const [payload, sig] = token.split('.');
  const good = sign(payload);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) {
    throw new HttpError(401, '다시 학번으로 들어와 주세요.');
  }
  const { sid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
  if (!sid || Date.now() > exp) throw new HttpError(401, '접속 시간이 지났습니다. 다시 학번으로 들어와 주세요.');
  return sid;
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString();
  return raw ? JSON.parse(raw) : {};
}

export function handler(fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') { res.status(405).json({ error: 'POST만 받습니다.' }); return; }
    try {
      const body = await readBody(req);
      const out = await fn(body, req);
      res.status(200).json(out);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      res.status(status).json({ error: e.status ? e.message : '서버 오류가 발생했습니다.' });
    }
  };
}

export const cleanSid = (s) => String(s ?? '').trim().replace(/\s+/g, '').slice(0, 20);
