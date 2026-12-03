import { EMAIL_RE, mailReady, sendClassCode, sendCodeList } from './_mail.js';
import { handler, rpc, makeToken, readToken, hashPw, checkPw, clean, HttpError, getClassById, classAi, encryptText, callClaude, MODELS } from './_lib.js';

const pub = (c) => {
  const ai = classAi(c);
  return {
    code: c.code, title: c.title, teacherSchool: c.teacher_school, teacherEmail: c.teacher_email || '', mailReady: mailReady(), isOpen: c.is_open, createdAt: c.created_at,
    ai: { hasKey: Boolean(ai.apiKey), keyHint: ai.keyHint, enabled: ai.enabled, model: ai.model, limit: ai.limit, models: MODELS }
  };
};

const pwRule = (pw) => { if (String(pw ?? '').length < 6) throw new HttpError(400, '비밀번호는 6자 이상으로 정해 주세요.'); };

export default handler(async (body, req) => {
  // 1) 새 수업 만들기
  if (body.action === 'create') {
    const title = clean(body.title, 60);
    if (title.length < 2) throw new HttpError(400, '수업 이름을 입력해 주세요.');
    const email = clean(body.email, 120).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new HttpError(400, '코드를 받을 이메일 주소를 정확히 입력해 주세요.');
    pwRule(body.newPassword);
    const r = await rpc('api_class_create', { p_title: title, p_school: clean(body.school, 60), p_pw_hash: hashPw(body.newPassword), p_email: email });
    const mail = await sendClassCode(req, email, { code: r.code, title }, 'create');
    return { code: r.code, token: makeToken({ r: 't', cid: r.id }), mailed: mail.ok, mailError: mail.ok ? '' : mail.reason };
  }

  // 1-2) 이메일로 내 수업 코드 다시 받기 (주소가 등록됐는지는 알려 주지 않는다)
  if (body.action === 'find_codes') {
    const email = clean(body.email, 120).toLowerCase();
    if (!EMAIL_RE.test(email)) throw new HttpError(400, '이메일 주소를 정확히 입력해 주세요.');
    if (!mailReady()) throw new HttpError(503, '아직 메일 발송이 설정되지 않았습니다. 관리자에게 알려 주세요.');
    const list = await rpc('api_classes_by_email', { p_email: email });
    if (list?.length) await sendCodeList(req, email, list);
    else await new Promise(r => setTimeout(r, 700));
    return { ok: true };
  }

  // 2) 코드 + 비밀번호로 들어오기
  if (body.action === 'login') {
    const code = clean(body.code, 10).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const c = code.length === 6 ? await rpc('api_class_get', { p_code: code }) : null;
    if (!c || !checkPw(body.password, c.pw_hash)) {
      await new Promise(r => setTimeout(r, 900));
      throw new HttpError(401, '수업 코드나 비밀번호가 맞지 않습니다.');
    }
    return { token: makeToken({ r: 't', cid: c.id }), cls: pub(c) };
  }

  // 3) 이후 요청은 교사 토큰 필요
  const t = readToken(body.token, 't');
  const c = await getClassById(t.cid);

  switch (body.action) {
    case 'data':
      return { cls: pub(c), ...(await rpc('api_teacher_data', { p_class_id: c.id })) };

    case 'settings': {
      const p = {};
      const key = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      if (key) {
        if (!/^sk-ant-[A-Za-z0-9_\-]{20,}$/.test(key)) throw new HttpError(400, 'Claude API 키 형식이 아닙니다(sk-ant-로 시작).');
        await callClaude({ apiKey: key, model: 'claude-haiku-5-5', system: '짧게 답하라.', user: '연결 확인: OK라고만 답하라.', maxTokens: 10 });
        p.anthropic_key_enc = encryptText(key);
        p.ai_enabled = true;
      }
      if (body.clearKey === true) p.anthropic_key_enc = null;
      if (typeof body.enabled === 'boolean') p.ai_enabled = body.enabled;
      if (MODELS.includes(body.model)) p.ai_model = body.model;
      if (body.limit !== undefined) {
        const n = Math.round(Number(body.limit));
        if (!(n >= 1 && n <= 100)) throw new HttpError(400, '하루 횟수는 1~100 사이로 정해 주세요.');
        p.feedback_limit = n;
      }
      if (typeof body.isOpen === 'boolean') p.is_open = body.isOpen;
      if (typeof body.email === 'string') {
        const em = clean(body.email, 120).toLowerCase();
        if (em && !EMAIL_RE.test(em)) throw new HttpError(400, '이메일 주소 형식이 맞지 않습니다.');
        p.teacher_email = em;
      }
      if (typeof body.title === 'string' && clean(body.title, 60).length >= 2) p.title = clean(body.title, 60);
      await rpc('api_class_update', { p_id: c.id, p });
      return { cls: pub(await getClassById(c.id)) };
    }

    case 'send_code': {
      if (!c.teacher_email) throw new HttpError(400, '등록된 이메일이 없습니다. 먼저 이메일을 저장해 주세요.');
      const r = await sendClassCode(req, c.teacher_email, c, 'resend');
      if (!r.ok) throw new HttpError(503, r.reason);
      return { ok: true, to: c.teacher_email };
    }

    case 'ai_test': {
      const ai = classAi(c);
      if (!ai.apiKey) throw new HttpError(400, '저장된 API 키가 없습니다.');
      const text = await callClaude({ apiKey: ai.apiKey, model: ai.model, system: '너는 고등학교 과학 선생님이다. 한 문장으로 답하라.', user: 'K-평균 군집화를 고등학생에게 한 문장으로 설명하라.', maxTokens: 150 });
      return { model: ai.model, sample: text };
    }

    case 'delete_students': {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger).slice(0, 2000);
      if (!ids.length) throw new HttpError(400, '삭제할 학생을 골라 주세요.');
      return { deleted: await rpc('api_student_delete', { p_class_id: c.id, p_ids: ids }) };
    }

    case 'change_pw':
      if (!checkPw(body.password, c.pw_hash)) throw new HttpError(401, '지금 비밀번호가 맞지 않습니다.');
      pwRule(body.newPassword);
      await rpc('api_class_update', { p_id: c.id, p: { pw_hash: hashPw(body.newPassword) } });
      return { ok: true };

    case 'delete_class':
      if (!checkPw(body.password, c.pw_hash)) throw new HttpError(401, '비밀번호가 맞지 않습니다.');
      await rpc('api_class_delete', { p_class_id: c.id });
      return { ok: true };

    default:
      throw new HttpError(400, '알 수 없는 요청입니다.');
  }
});
