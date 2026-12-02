# 원소의 주기성 × AI 군집화(K-평균) 실습실

2022 개정 통합과학1 [10통과1-02-03] 원소의 주기성과 AI 군집화(K-평균) 원리를 연결한 웹 실습 도구이다.
학생은 학번으로 들어와 실습하고, 실행 기록과 탐구 답변·AI 피드백이 Supabase에 저장된다.

## 화면
- `/` 학생 실습실: 학번 진입 → 활동 1~4(기준 선택, 초기 중심점, 무리 배정·평균 이동, 족 일치율) → 활동 5(탐구 질문 답변과 AI 피드백)
- `/teacher.html` 교사용: 학번 명단 관리, 학생별 요약, 답변·피드백 조회, CSV 내려받기

## 구조
- 정적 파일: `index.html`, `lab-online.js`, `teacher.html`
- Vercel 함수(`api/`): `login`, `run`, `history`, `feedback`(Claude API), `teacher`
- Supabase: `roster`, `runs`, `reflections`, `app_config` 표. 모든 표는 RLS로 막혀 있고, 서버 비밀값을 확인하는 RPC 함수로만 읽고 쓴다.

## Vercel 환경 변수
| 이름 | 내용 |
|---|---|
| `SUPABASE_URL` | Supabase 프로젝트 주소 |
| `SUPABASE_KEY` | Supabase publishable 키 |
| `APP_SECRET` | DB `app_config.server_secret`과 같은 값 |
| `SESSION_SECRET` | 학생 접속 토큰 서명용 임의 문자열 |
| `ANTHROPIC_API_KEY` | Claude API 키 (AI 피드백) |
| `TEACHER_PASSWORD` | 교사용 화면 비밀번호 |
| `ANTHROPIC_MODEL` | 선택. 기본 `claude-sonnet-5-5` |
| `FEEDBACK_DAILY_LIMIT` | 선택. 학생 1명당 24시간 AI 피드백 횟수, 기본 10 |

## 데이터
- 대표 원소 12종: Li·Na·K·Rb / F·Cl·Br·I / He·Ne·Ar·Kr
- 전기음성도는 18족 값까지 정의된 앨런(Allen) 척도를 사용한다. 18족의 원자가 전자 수는 0으로 둔다.
