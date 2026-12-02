import { handler, rpc, readToken, HttpError } from './_lib.js';

const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };

export default handler(async (body) => {
  const sid = readToken(body.token);
  const r = body.run || {};
  if (!['A', 'B', 'C'].includes(r.criterion)) throw new HttpError(400, '기준 값이 올바르지 않습니다.');
  const clusters = Array.isArray(r.clusters) ? r.clusters.slice(0, 6).map(c => (Array.isArray(c) ? c : []).slice(0, 20).map(x => String(x).slice(0, 12))) : [];
  const id = await rpc('api_save_run', {
    p_sid: sid,
    p: {
      criterion: r.criterion,
      k: num(r.k, 1, 6),
      iterations: num(r.iterations, 0, 100),
      accuracy: num(r.accuracy, 0, 100),
      matched: num(r.matched, 0, 50),
      total: num(r.total, 0, 50),
      init_method: r.init_method === 'click' ? 'click' : 'random',
      clusters
    }
  });
  return { id };
});
