// 학번 진입 · 활동 기록 저장 · AI 피드백 (Vercel API ↔ Supabase)
(function () {
  const LS_T = 'kmlab_token', LS_S = 'kmlab_who', LS_SCH = 'kmlab_school';
  const QUESTIONS = [
    '기준 1(원자가 전자 수 × 전기음성도)과 기준 2(원자 번호 × 원자량)의 족 일치율이 다른 까닭은 무엇일까?',
    '초기 중심점을 다르게 놓았을 때 결과가 달라졌는가? 달라졌다면(또는 같았다면) 그 까닭은 무엇일까?',
    '기준 3에서 apple·banana가 원소와 따로 묶이는 것은 생성형 AI의 어떤 원리와 관련될까?',
    'AI가 만든 무리가 과학적으로 의미 있으려면 사람이 무엇을 정해 주어야 할까?'
  ];
  const CRIT_NAME = { A: '기준 1', B: '기준 2', C: '기준 3' };
  let token = localStorage.getItem(LS_T), sid = null;
  try { sid = JSON.parse(localStorage.getItem(LS_S) || 'null'); } catch (_) {}
  let initMethod = 'random', saved = false;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  async function api(path, body) {
    const res = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (res.status === 401) { logout(data.error); throw new Error(data.error || '다시 들어와 주세요.'); }
    if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
    return data;
  }

  // ---------- 진입 화면: 수업 코드 + 학교 + 학번 ----------
  function buildOverlay() {
    const urlCode = (new URLSearchParams(location.search).get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const o = document.createElement('div');
    o.id = 'kl-overlay';
    o.className = 'fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4';
    o.innerHTML = `
      <form id="kl-login" class="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 space-y-3">
        <div>
          <div class="text-xs font-bold text-indigo-700">원소의 주기성 × AI 군집화(K-평균) 실습실</div>
          <h2 class="text-lg font-bold text-slate-900 mt-1">수업에 들어가기</h2>
          <p class="text-xs text-slate-500 mt-1 leading-relaxed">선생님이 알려 준 수업 코드와 내 학교, 학번을 입력한다. 실습 기록과 AI 피드백은 선생님에게 전달된다. 다른 사람의 학번으로 들어가지 않는다.</p>
        </div>
        <label class="block text-[11px] font-bold text-slate-600">수업 코드 (6자리)
          <input id="kl-code" maxlength="6" autocomplete="off" value="${esc(urlCode)}" placeholder="예: K7P2QX" class="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base font-mono-code uppercase tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-indigo-500"></label>
        <label class="block text-[11px] font-bold text-slate-600">학교
          <input id="kl-school" maxlength="40" autocomplete="off" value="${esc(localStorage.getItem(LS_SCH) || '')}" placeholder="예: 인창고등학교" class="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"></label>
        <label class="block text-[11px] font-bold text-slate-600">학번
          <input id="kl-no" inputmode="numeric" maxlength="20" autocomplete="off" placeholder="예: 10105" class="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base font-mono-code focus:outline-none focus:ring-2 focus:ring-indigo-500"></label>
        <p id="kl-login-err" class="text-xs text-rose-700 min-h-[1rem]"></p>
        <button class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold">들어가기</button>
      </form>`;
    document.body.appendChild(o);
    $('kl-login').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.submitter; btn.disabled = true; $('kl-login-err').textContent = '';
      try {
        const d = await api('join', { code: $('kl-code').value, school: $('kl-school').value, no: $('kl-no').value });
        token = d.token; sid = { code: d.code, school: d.school, no: d.no, title: d.title };
        localStorage.setItem(LS_T, token); localStorage.setItem(LS_S, JSON.stringify(sid)); localStorage.setItem(LS_SCH, d.school);
        o.remove(); onLoggedIn();
      } catch (err) { $('kl-login-err').textContent = err.message; }
      btn.disabled = false;
    });
    setTimeout(() => (urlCode ? (localStorage.getItem(LS_SCH) ? $('kl-no') : $('kl-school')) : $('kl-code'))?.focus(), 50);
  }

  function logout(msg) {
    localStorage.removeItem(LS_T); localStorage.removeItem(LS_S);
    token = null; sid = null;
    $('kl-user')?.remove();
    if (!$('kl-overlay')) buildOverlay();
    if (msg) $('kl-login-err').textContent = msg;
  }

  // ---------- 로그인 뒤 화면 ----------
  function onLoggedIn() {
    const head = document.querySelector('header .max-w-7xl');
    if (head && !$('kl-user')) {
      const u = document.createElement('div');
      u.id = 'kl-user';
      u.className = 'mt-2 flex items-center gap-2 text-xs';
      u.innerHTML = `<span class="px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-100">${esc(sid.title || '')} <span class="font-mono-code">${esc(sid.code)}</span></span>
        <span class="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-slate-100">${esc(sid.school)} · <span class="font-mono-code">${esc(sid.no)}</span></span>
        <span id="kl-save" class="text-emerald-300"></span>
        <button id="kl-out" class="ml-auto px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-slate-100">나가기</button>`;
      head.appendChild(u);
      $('kl-out').onclick = () => logout();
    }
    buildPanel();
    loadHistory();
  }

  function buildPanel() {
    if ($('kl-panel')) return;
    const main = document.querySelector('main');
    const p = document.createElement('section');
    p.id = 'kl-panel';
    p.className = 'bg-white rounded-2xl border-2 border-indigo-100 p-5 shadow-sm space-y-4';
    p.innerHTML = `
      <div class="border-b border-slate-100 pb-3">
        <h3 class="text-base font-bold text-slate-900">활동 5. 탐구 질문에 답하고 AI 피드백 받기</h3>
        <p class="text-xs text-slate-500 mt-0.5">실습실에서 여러 기준으로 수렴까지 돌려 본 뒤 답을 쓰세요. AI는 내 답과 내가 실행한 기록을 함께 읽고 피드백합니다. 수렴할 때마다 실행 기록은 자동으로 저장됩니다.</p>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="space-y-3">
          <label class="block text-[11px] font-bold text-slate-500">탐구 질문 고르기</label>
          <select id="kl-q" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white">
            ${QUESTIONS.map((q, i) => `<option value="${i}">${i + 1}. ${esc(q)}</option>`).join('')}
          </select>
          <textarea id="kl-a" rows="6" maxlength="3000" placeholder="내 생각을 근거와 함께 써 보세요. 실습 결과(일치율, 반복 횟수 등)를 넣으면 더 좋습니다." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm leading-relaxed"></textarea>
          <div class="flex items-center gap-3">
            <button id="kl-send" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold disabled:opacity-50">AI 피드백 받기</button>
            <span id="kl-send-msg" class="text-xs text-slate-500"></span>
          </div>
          <div id="kl-fb" class="hidden bg-indigo-50 border border-indigo-200 rounded-xl p-4 text-sm leading-relaxed text-indigo-950 whitespace-pre-line"></div>
        </div>
        <div class="space-y-3">
          <div class="text-[11px] font-bold text-slate-500">내 실행 기록 (최근)</div>
          <div class="overflow-x-auto max-h-56 overflow-y-auto border border-slate-200 rounded-xl">
            <table class="w-full text-xs">
              <thead class="bg-slate-50 text-slate-600 sticky top-0"><tr><th class="py-1.5 px-2 text-left">시각</th><th class="px-2">기준</th><th class="px-2">K</th><th class="px-2">반복</th><th class="px-2">일치율</th><th class="px-2">초기 중심점</th></tr></thead>
              <tbody id="kl-runs" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
          <div class="text-[11px] font-bold text-slate-500">내가 받은 피드백</div>
          <div id="kl-refl" class="space-y-2 max-h-72 overflow-y-auto"></div>
        </div>
      </div>`;
    main.appendChild(p);
    $('kl-send').onclick = sendFeedback;
  }

  async function loadHistory() {
    try {
      const h = await api('history', { token });
      const ai = h.ai || {};
      $('kl-send').disabled = !ai.ready;
      $('kl-send-msg').textContent = !ai.ready
        ? (ai.enabled === false ? '선생님이 AI 피드백을 잠시 꺼 두었습니다.' : '선생님이 AI 피드백을 켜면 사용할 수 있습니다.')
        : `오늘 남은 AI 피드백 ${ai.remaining}번`;
      $('kl-runs').innerHTML = (h.runs || []).map(r => `<tr><td class="py-1.5 px-2">${fmt(r.created_at)}</td><td class="px-2 text-center">${CRIT_NAME[r.criterion] || esc(r.criterion)}</td><td class="px-2 text-center">${r.k}</td><td class="px-2 text-center">${r.iterations}</td><td class="px-2 text-center font-mono-code">${Number(r.accuracy).toFixed(1)}%</td><td class="px-2 text-center">${r.init_method === 'click' ? '직접' : '랜덤'}</td></tr>`).join('')
        || '<tr><td colspan="6" class="py-3 text-center text-slate-400">아직 기록이 없습니다. 실습실에서 수렴까지 돌려 보세요.</td></tr>';
      $('kl-refl').innerHTML = (h.reflections || []).map(f => `<details class="border border-slate-200 rounded-xl p-3 text-xs"><summary class="cursor-pointer font-bold text-slate-700">${fmt(f.created_at)} · ${esc(f.question.slice(0, 40))}…</summary><p class="mt-2 text-slate-600 whitespace-pre-line"><b>내 답:</b> ${esc(f.answer)}</p><p class="mt-2 text-indigo-900 whitespace-pre-line"><b>AI 피드백:</b> ${esc(f.ai_feedback)}</p></details>`).join('')
        || '<p class="text-xs text-slate-400">아직 받은 피드백이 없습니다.</p>';
    } catch (e) { console.warn(e); }
  }

  async function sendFeedback() {
    const btn = $('kl-send'), msg = $('kl-send-msg');
    const q = QUESTIONS[Number($('kl-q').value)], a = $('kl-a').value.trim();
    if (a.length < 10) { msg.textContent = '답을 10자 이상 써 주세요.'; return; }
    btn.disabled = true; msg.textContent = 'AI가 답을 읽고 있습니다…';
    try {
      const d = await api('feedback', { token, question: q, answer: a });
      $('kl-fb').textContent = d.feedback; $('kl-fb').classList.remove('hidden');
      loadHistory().then(() => { msg.textContent = `저장했습니다. 오늘 남은 AI 피드백 ${d.remaining}번`; });
      return;
    } catch (e) { msg.textContent = e.message; }
    btn.disabled = false;
  }

  // ---------- 실습실과 연결: 수렴하면 자동 저장 ----------
  function hook() {
    const _rand = window.kmRandomInit, _click = window.kmCanvasClick, _reset = window.kmReset, _upd = window.kmUpdateStep;
    window.kmRandomInit = function () { const r = _rand.apply(this, arguments); initMethod = 'random'; return r; };
    window.kmReset = function () { saved = false; return _reset.apply(this, arguments); };
    window.kmUpdateStep = function () {
      const r = _upd.apply(this, arguments);
      if (kmConverged && !saved) { saved = true; saveRun(); }
      return r;
    };
    // 캔버스 클릭 리스너는 kmInit에서 원래 함수로 걸리므로, 클릭 여부는 별도로 기록한다
    document.getElementById('km-canvas')?.addEventListener('click', () => { if (kmCentroids.length > 0) initMethod = 'click'; });
    void _click;
  }

  async function saveRun() {
    if (!token) return;
    const K = KM_CRITERIA[kmCrit].K, acc = kmAccuracy();
    const clusters = Array.from({ length: K }, (_, k) => kmPoints.filter((_, i) => kmAssign[i] === k).map(p => p.id));
    const st = $('kl-save');
    try {
      await api('run', { token, run: { criterion: kmCrit, k: K, iterations: kmIter, accuracy: Number(acc.pct.toFixed(1)), matched: acc.score, total: kmPoints.length, init_method: initMethod, clusters } });
      if (st) { st.textContent = `💾 ${CRIT_NAME[kmCrit]} 실행 기록 저장됨`; setTimeout(() => { st.textContent = ''; }, 4000); }
      loadHistory();
    } catch (e) { if (st) st.textContent = `저장 실패: ${e.message}`; }
  }

  window.addEventListener('load', () => {
    hook();
    if (token && sid) onLoggedIn(); else buildOverlay();
  });
})();
