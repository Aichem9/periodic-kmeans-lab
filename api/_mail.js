// Gmail(앱 비밀번호)로 메일 보내기 — 환경 변수 GMAIL_USER, GMAIL_APP_PASSWORD
import nodemailer from 'nodemailer';
import { rpc } from './_lib.js';

export const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,180}\.[A-Za-z]{2,}$/;
export const mailReady = () => Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function siteUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || 'periodic-kmeans-lab.vercel.app';
  return `https://${host}`;
}

let transport;
async function send({ to, subject, text, html }) {
  if (!mailReady()) return { ok: false, reason: '메일 발송 설정이 아직 없습니다.' };
  transport ||= nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, '') }
  });
  try {
    await transport.sendMail({
      from: `"${process.env.MAIL_FROM_NAME || 'K-평균 실습실'}" <${process.env.GMAIL_USER}>`,
      to, subject, text, html
    });
    return { ok: true };
  } catch (e) {
    console.error('mail error', e?.code, e?.message);
    return { ok: false, reason: '메일을 보내지 못했습니다.' };
  }
}

// 같은 주소로 1시간에 너무 많이 보내지 않도록 막는다
async function allow(email, kind, perHour = 5) {
  return await rpc('api_mail_allow', { p_email: email, p_kind: kind, p_per_hour: perHour });
}

const box = (inner) => `<div style="font-family:'Apple SD Gothic Neo','Noto Sans KR',sans-serif;max-width:560px;margin:0 auto;color:#0f172a;line-height:1.6">
<div style="background:#1e1b4b;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0"><div style="font-size:12px;color:#c7d2fe">원소의 주기성 × AI 군집화(K-평균) 실습실</div></div>
<div style="border:1px solid #e2e8f0;border-top:none;padding:20px;border-radius:0 0 12px 12px">${inner}
<p style="font-size:12px;color:#64748b;margin-top:20px">이 메일은 실습실 교사 화면에서 요청이 있을 때만 보낸다. 비밀번호는 메일로 보내지 않는다. 직접 요청하지 않았다면 이 메일은 무시해도 된다.</p></div></div>`;

export async function sendClassCode(req, email, cls, kind = 'create') {
  if (!(await allow(email, kind))) return { ok: false, reason: '같은 주소로 메일을 너무 자주 보냈습니다. 잠시 뒤 다시 시도해 주세요.' };
  const site = siteUrl(req);
  const link = `${site}/?code=${cls.code}`;
  const subject = `[K-평균 실습실] 수업 코드 ${cls.code} · ${cls.title}`;
  const text = `수업 이름: ${cls.title}\n수업 코드: ${cls.code}\n학생 접속 주소: ${link}\n교사 화면: ${site}/teacher.html\n\n학생은 수업 코드, 학교, 학번으로 들어온다. 교사 화면에는 수업 코드와 비밀번호로 들어온다.\n비밀번호는 메일로 보내지 않는다.`;
  const html = box(`<p style="margin:0 0 6px;font-size:14px">${kind === 'create' ? '수업이 만들어졌다.' : '요청한 수업 코드를 보낸다.'}</p>
<p style="margin:0;font-size:16px;font-weight:700">${esc(cls.title)}</p>
<div style="margin:14px 0;padding:14px;background:#eef2ff;border-radius:10px;text-align:center">
<div style="font-size:12px;color:#4338ca">수업 코드</div>
<div style="font-family:Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#3730a3">${esc(cls.code)}</div></div>
<p style="margin:6px 0;font-size:14px">학생 접속 주소: <a href="${esc(link)}">${esc(link)}</a></p>
<p style="margin:6px 0;font-size:14px">교사 화면: <a href="${esc(site)}/teacher.html">${esc(site)}/teacher.html</a></p>
<p style="margin:12px 0 0;font-size:13px;color:#334155">학생은 수업 코드, 학교, 학번으로 들어온다. 교사 화면에는 수업 코드와 비밀번호로 들어온다.</p>`);
  return await send({ to: email, subject, text, html });
}

export async function sendCodeList(req, email, list) {
  if (!(await allow(email, 'find', 3))) return { ok: false };
  const site = siteUrl(req);
  const rows = list.slice(0, 30).map(c => `<tr><td style="padding:6px 8px;font-family:Menlo,Consolas,monospace;font-weight:700;letter-spacing:3px;color:#3730a3">${esc(c.code)}</td><td style="padding:6px 8px">${esc(c.title)}${c.teacher_school ? ' · ' + esc(c.teacher_school) : ''}</td><td style="padding:6px 8px;color:#64748b;font-size:12px">${new Date(c.created_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}</td></tr>`).join('');
  const text = list.map(c => `${c.code}  ${c.title}`).join('\n') + `\n\n교사 화면: ${site}/teacher.html`;
  const html = box(`<p style="margin:0 0 10px;font-size:14px">이 이메일로 만든 수업 ${list.length}개의 코드이다.</p>
<table style="border-collapse:collapse;width:100%;font-size:14px;border:1px solid #e2e8f0">${rows}</table>
<p style="margin:12px 0 0;font-size:14px">교사 화면: <a href="${esc(site)}/teacher.html">${esc(site)}/teacher.html</a></p>`);
  return await send({ to: email, subject: `[K-평균 실습실] 내 수업 코드 ${list.length}개`, text, html });
}
