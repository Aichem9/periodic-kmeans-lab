import { handler, rpc, safeEqual, cleanSid, HttpError } from './_lib.js';

export default handler(async (body) => {
  const pw = process.env.TEACHER_PASSWORD;
  if (!pw) throw new HttpError(500, '교사 비밀번호(TEACHER_PASSWORD)가 아직 설정되지 않았습니다.');
  if (!safeEqual(body.password, pw)) {
    await new Promise(r => setTimeout(r, 800));
    throw new HttpError(401, '비밀번호가 맞지 않습니다.');
  }
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(cleanSid).filter(Boolean).slice(0, 2000);
  switch (body.action) {
    case 'data':
      return await rpc('api_teacher_data', {});
    case 'add':
      if (!ids.length) throw new HttpError(400, '추가할 학번이 없습니다.');
      return { added: await rpc('api_roster_add', { p_ids: ids, p_memo: String(body.memo ?? '').slice(0, 50) }) };
    case 'delete':
      if (!ids.length) throw new HttpError(400, '삭제할 학번이 없습니다.');
      return { deleted: await rpc('api_roster_delete', { p_ids: ids }) };
    default:
      throw new HttpError(400, '알 수 없는 요청입니다.');
  }
});
