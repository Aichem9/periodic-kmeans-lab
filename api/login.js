import { handler, rpc, makeToken, cleanSid, HttpError } from './_lib.js';

export default handler(async (body) => {
  const sid = cleanSid(body.sid);
  if (!/^[0-9A-Za-z-]{3,20}$/.test(sid)) throw new HttpError(400, '학번을 숫자로 입력해 주세요.');
  const ok = await rpc('api_login', { p_sid: sid });
  if (!ok) throw new HttpError(403, '명단에 없는 학번입니다. 선생님께 확인해 주세요.');
  return { sid, token: makeToken(sid) };
});
