import { handler, rpc, readToken } from './_lib.js';

export default handler(async (body) => {
  const sid = readToken(body.token);
  return await rpc('api_my_history', { p_sid: sid });
});
