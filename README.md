# 원소의 주기성 × AI 군집화(K-평균) 실습실

2022 개정 통합과학1 [10통과1-02-03] 원소의 주기성과 AI 군집화(K-평균) 원리를 연결한 웹 실습 도구이다.
전국의 선생님이 각자 수업 코드를 만들어 쓰는 구조이다.

## 사용 흐름
- **선생님** `/teacher.html`: 수업 이름, 이메일, 비밀번호로 6자리 수업 코드를 만든다. 코드는 그 이메일로도 보내진다(코드를 잊으면 이메일로 다시 받을 수 있다). 코드와 비밀번호로 다시 들어와 자기 수업 기록만 본다. 자기 Claude API 키를 넣으면 이 수업 학생의 탐구 답에 AI 피드백이 자동으로 만들어진다(사용료는 그 키의 계정 부담). 학생 입장 열기·닫기, 학생 삭제, CSV 내려받기를 할 수 있다.
- **학생** `/`: 수업 코드, 학교, 학번을 입력해 들어온다. `/?code=코드` 주소나 교사 화면의 QR로 들어오면 코드가 미리 채워진다. 수렴할 때마다 실행 기록이 저장되고, 활동 5에서 탐구 질문에 답하면 AI 피드백을 받는다.

## 구조
- 정적 파일: `index.html`, `lab-online.js`, `teacher.html`
- Vercel 함수(`api/`): `join`, `run`, `history`, `feedback`(Claude API), `teacher`(수업 관리·코드 메일), 메일 도우미 `_mail.js`(nodemailer + Gmail)
- Supabase 표: `classes`(수업, 비밀번호 해시, 암호화한 API 키, AI 설정), `students`(수업·학교·학번), `runs`, `reflections`, `app_config`
- 모든 표는 RLS로 막혀 있고, 서버 비밀값을 확인하는 RPC 함수로만 읽고 쓴다. API 키는 AES-256-GCM으로 암호화해 저장한다.

## Vercel 환경 변수
| 이름 | 내용 |
|---|---|
| `SUPABASE_URL` | Supabase 프로젝트 주소 |
| `SUPABASE_KEY` | Supabase publishable 키 |
| `APP_SECRET` | DB `app_config.server_secret`과 같은 값 |
| `GMAIL_USER` | 코드 메일을 보낼 Gmail 주소 |
| `GMAIL_APP_PASSWORD` | 그 Gmail 계정의 앱 비밀번호(16자리) |
| `SITE_URL` | 메일에 넣을 사이트 주소 |
| `MAIL_FROM_NAME` | 선택. 보내는 사람 이름 |
| `SESSION_SECRET` | 접속 토큰 서명과 API 키 암호화에 쓰는 임의 문자열(바꾸면 저장된 키를 다시 넣어야 한다) |

## 데이터
- 대표 원소 12종: Li·Na·K·Rb / F·Cl·Br·I / He·Ne·Ar·Kr
- 전기음성도는 18족 값까지 정의된 앨런(Allen) 척도를 사용한다. 18족의 원자가 전자 수는 0으로 둔다.
