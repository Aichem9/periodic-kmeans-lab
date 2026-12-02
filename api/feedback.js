import { handler, rpc, readToken, HttpError } from './_lib.js';

const DAILY_LIMIT = Number(process.env.FEEDBACK_DAILY_LIMIT || 10);
const CRIT = { A: '기준 1(원자가 전자 수 × 전기음성도)', B: '기준 2(원자 번호 × 원자량)', C: '기준 3(AI 임베딩 벡터 공간, 원소 + 영어 단어)' };

const SYSTEM = `너는 고등학교 통합과학1 '원소의 주기성' 단원에서 AI 군집화(K-평균) 실습을 돕는 과학 선생님이다.
학생은 원소 12종(1족 Li·Na·K·Rb, 17족 F·Cl·Br·I, 18족 He·Ne·Ar·Kr)을 세 가지 기준 중 하나로 좌표에 놓고 K-평균(무리 배정 → 평균 이동 반복)으로 묶은 뒤, 결과를 실제 주기율표 족과 비교했다.
- 기준 1(원자가 전자 수 × 앨런 전기음성도)은 족과 대개 일치한다.
- 기준 2(원자 번호 × 원자량)는 두 값이 거의 비례해 무게 순서로 묶이므로 족과 잘 맞지 않는다(약 41.7%).
- 기준 3은 원소와 단어(apple, banana)를 벡터로 만든 뒤 주성분 분석으로 2차원에 그린 임베딩 공간이다.
- 초기 중심점 위치에 따라 지역 최적해에 빠질 수 있다.

학생의 질문과 답, 그리고 학생이 실제로 실행한 기록을 읽고 피드백을 써라.
형식: 한국어, 존댓말(~습니다/~요), 4~6문장. 
1) 답에서 과학적으로 옳은 점을 구체적으로 짚는다.
2) 빠졌거나 틀린 개념이 있으면 정답을 통째로 알려 주지 말고, 생각을 이끄는 힌트로 바로잡는다.
3) 학생의 실행 기록(기준, 일치율, 반복 횟수)을 근거로 하나 이상 언급한다. 기록이 없으면 실습실에서 직접 돌려 보라고 권한다.
4) 마지막 문장은 다음에 해 볼 탐구 질문 하나로 끝낸다.
답이 질문과 관계없거나 부적절하면 정중하게 질문으로 돌아오도록 안내한다. 마크다운 기호는 쓰지 않는다.`;

export default handler(async (body) => {
  const sid = readToken(body.token);
  const question = String(body.question ?? '').trim().slice(0, 500);
  const answer = String(body.answer ?? '').trim().slice(0, 3000);
  if (!question) throw new HttpError(400, '질문을 골라 주세요.');
  if (answer.length < 10) throw new HttpError(400, '답을 조금 더 자세히(10자 이상) 써 주세요.');

  const used = await rpc('api_count_reflections_today', { p_sid: sid });
  if (used >= DAILY_LIMIT) throw new HttpError(429, `AI 피드백은 하루 ${DAILY_LIMIT}번까지 받을 수 있습니다.`);

  const hist = await rpc('api_my_history', { p_sid: sid });
  const runs = (hist?.runs || []).slice(0, 8).map(r =>
    `- ${CRIT[r.criterion] || r.criterion}, K=${r.k}, 반복 ${r.iterations}회, 일치율 ${Number(r.accuracy).toFixed(1)}% (${r.matched}/${r.total}), 초기 중심점: ${r.init_method === 'click' ? '직접 찍음' : '랜덤'}`
  ).join('\n') || '(아직 수렴까지 실행한 기록이 없음)';

  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new HttpError(500, 'AI 피드백 설정(ANTHROPIC_API_KEY)이 아직 없습니다. 선생님께 알려 주세요.');

  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      max_tokens: 700,
      system: SYSTEM,
      messages: [{ role: 'user', content: `[탐구 질문]\n${question}\n\n[학생의 답]\n${answer}\n\n[학생의 최근 실행 기록]\n${runs}` }]
    })
  });
  if (!resp.ok) {
    console.error('anthropic', resp.status, (await resp.text()).slice(0, 300));
    throw new HttpError(502, 'AI 피드백을 받지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
  }
  const data = await resp.json();
  const feedback = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
  const id = await rpc('api_save_reflection', { p_sid: sid, p_question: question, p_answer: answer, p_feedback: feedback, p_model: model });
  return { id, feedback, remaining: Math.max(0, DAILY_LIMIT - used - 1) };
});
