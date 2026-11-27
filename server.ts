import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as webpush from 'web-push';
import {
  DATA_DIR,
  LISTS,
  digits,
  isSessionValidOnServer,
  initServerDB,
  loadServerDB,
  maskFirstFather,
  normStaff,
  normalizeDB,
  rankExamLeaderboard,
  runAutoWeeklyOnServer,
  sameCode,
  saveServerDB,
  scopeDBForSession,
  seedDemo,
  seedReal,
  stripMediaTokenFromUrl,
  toEn,
  uid,
  type FeedCategory,
  type FeedEventItem,
  type PlatformDB,
  type PortalRole,
  type SessionPayload,
  type StudentItem
} from './serverStore.ts';
import { buildDeployZipBuffer } from './zipBuilder.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function resolveSessionSecret(): string {
  const envSec = process.env.SESSION_SECRET?.trim();
  if (envSec) return envSec;
  const secFile = path.join(DATA_DIR, '.session-secret');
  try {
    if (fs.existsSync(secFile)) {
      const saved = fs.readFileSync(secFile, 'utf-8').trim();
      if (saved.length >= 32) return saved;
    }
  } catch {
    /* ignore */
  }
  const fresh = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(secFile, fresh, { encoding: 'utf-8', mode: 0o600 });
  } catch {
    /* ignore */
  }
  return fresh;
}

const TOKEN_SECRET = resolveSessionSecret();

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

/* ---------- Signed HMAC Bearer Session Tokens ---------- */
function signToken(payload: Omit<SessionPayload, 'iat' | 'exp'>): { token: string; full: SessionPayload } {
  const now = Date.now();
  const full: SessionPayload = { ...payload, iat: now, exp: now + TOKEN_TTL_MS };
  const bodyB64 = Buffer.from(JSON.stringify(full), 'utf-8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', TOKEN_SECRET).update(bodyB64).digest('base64url');
  return { token: `${bodyB64}.${sigB64}`, full };
}

function verifyToken(token: string): SessionPayload | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(bodyB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf-8');
  const expBuf = Buffer.from(expected, 'utf-8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed || !parsed.role || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface MediaTokenPayload {
  f: string;
  r: PortalRole;
  c: string | number;
  sid?: string;
  exp: number;
}

function signMediaToken(file: string, session: SessionPayload): string {
  const payload: MediaTokenPayload = {
    f: file,
    r: session.role,
    c: session.code,
    sid: session.staffId,
    exp: Date.now() + TOKEN_TTL_MS
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', TOKEN_SECRET).update(`mt:${bodyB64}`).digest('base64url');
  return `${bodyB64}.${sigB64}`;
}

function verifyMediaToken(mt: string, expectedFile: string): SessionPayload | null {
  const parts = String(mt || '').split('.');
  if (parts.length !== 2) return null;
  const [bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(`mt:${bodyB64}`).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf-8');
  const expBuf = Buffer.from(expected, 'utf-8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const p = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf-8')) as MediaTokenPayload;
    if (!p || p.f !== expectedFile || !p.r || !p.exp || Date.now() > p.exp) return null;
    return { role: p.r, code: p.c, staffId: p.sid, iat: 0, exp: p.exp };
  } catch {
    return null;
  }
}

function createSessionUrlSigner(session: SessionPayload): (rawUrl: string) => string {
  return (rawUrl: string) => {
    const clean = stripMediaTokenFromUrl(rawUrl);
    const m = clean.match(/^\/api\/videos\/([a-zA-Z0-9._-]+)$/i);
    if (!m) return clean;
    const file = path.basename(m[1]);
    if (!SAFE_VIDEO_NAME.test(file)) return clean;
    const mt = signMediaToken(file, session);
    return `/api/videos/${file}?mt=${encodeURIComponent(mt)}`;
  };
}

function extractBearer(req: Request): string {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  const session = verifyToken(token);
  if (!session) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول أولًا.', code: 'UNAUTHORIZED' });
    return;
  }
  const db = loadServerDB();
  if (!isSessionValidOnServer(db, session)) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة أو تم تعديل الكود.', code: 'SESSION_INVALID' });
    return;
  }
  req.session = session;
  next();
}

/* ---------- Login IP Rate Limiter ---------- */
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 8;
const loginAttempts = new Map<string, { fails: number; resetAt: number }>();

function getClientIp(req: Request): string {
  // Express resolves the client IP using the configured trusted proxy. Never trust a raw client-supplied X-Forwarded-For header.
  return req.ip || req.socket.remoteAddress || 'local';
}

function isRateLimited(ip: string): boolean {
  const rec = loginAttempts.get(ip);
  if (!rec) return false;
  if (Date.now() > rec.resetAt) {
    loginAttempts.delete(ip);
    return false;
  }
  return rec.fails >= LOGIN_MAX_FAILS;
}

function noteLoginFail(ip: string) {
  const now = Date.now();
  if (loginAttempts.size > 10000) {
    for (const [key, value] of loginAttempts) if (now > value.resetAt) loginAttempts.delete(key);
  }
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(ip, { fails: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    rec.fails++;
  }
}

function clearLoginFails(ip: string) {
  loginAttempts.delete(ip);
}

function validateAccountCodes(db: PlatformDB): string | null {
  const used = new Map<string, string>();
  const add = (raw: unknown, label: string, minLength = 4): string | null => {
    const code = String(raw ?? '').trim();
    if (code.length < minLength) return `${label}: الكود قصير أو غير صالح.`;
    const key = code.toLowerCase();
    const previous = used.get(key);
    if (previous) return `يوجد تعارض بين ${previous} و${label}. يجب أن يكون كل كود فريدًا.`;
    used.set(key, label);
    return null;
  };
  let error = add(db.owner?.code, 'كود الدكتور');
  if (error) return error;
  for (const staff of db.staff || []) {
    error = add(staff.code, `كود ${staff.name || 'أحد أفراد الإدارة'}`);
    if (error) return error;
  }
  for (const student of db.students || []) {
    if (!Number.isSafeInteger(Number(student.code)) || Number(student.code) <= 0) return 'يوجد كود طالب غير صالح.';
    if (!Number.isSafeInteger(Number(student.parentCode)) || Number(student.parentCode) <= 0) return 'يوجد كود ولي أمر غير صالح.';
    error = add(student.code, `كود الطالب ${student.name || ''}`);
    if (error) return error;
    error = add(student.parentCode, `كود ولي أمر الطالب ${student.name || ''}`);
    if (error) return error;
  }
  return null;
}

const todayISOServer = () => new Date().toISOString().slice(0, 10);

const VIDEO_DIR = path.join(DATA_DIR, 'videos');
const VIDEO_MAX_BYTES = 600 * 1024 * 1024;
const VIDEO_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.ogg': 'video/ogg'
};
const SAFE_VIDEO_NAME = /^vid_[a-zA-Z0-9_-]+\.(mp4|webm|mov|m4v|ogg)$/i;

/* ---------- Server-Side Web Push (VAPID) & Category Notification Feed ---------- */
const VAPID_FILE = path.join(DATA_DIR, 'vapid-keys.json');
const PUSH_SUBS_FILE = path.join(DATA_DIR, 'push-subs.json');

interface StoredPushSub {
  id: string;
  viewerKey: string;
  role: PortalRole;
  code: string | number;
  staffId?: string;
  endpoint: string;
  subscription: webpush.PushSubscription;
  createdAt: string;
}

let vapidConfigured = false;
let cachedVapidKeys: { publicKey: string; privateKey: string } | null = null;

function getVapidKeys(): { publicKey: string; privateKey: string } {
  if (cachedVapidKeys) return cachedVapidKeys;
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (envPub && envPriv) {
    cachedVapidKeys = { publicKey: envPub, privateKey: envPriv };
  } else {
    try {
      if (fs.existsSync(VAPID_FILE)) {
        const raw = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf-8'));
        if (raw?.publicKey && raw?.privateKey) {
          cachedVapidKeys = { publicKey: String(raw.publicKey), privateKey: String(raw.privateKey) };
        }
      }
    } catch {
      /* regenerate below */
    }
    if (!cachedVapidKeys) {
      cachedVapidKeys = webpush.generateVAPIDKeys();
      try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(VAPID_FILE, JSON.stringify(cachedVapidKeys, null, 2), 'utf-8');
      } catch (err) {
        console.warn('[SuperNova Push] Failed to persist VAPID keys:', err);
      }
    }
  }
  if (!vapidConfigured) {
    try {
      webpush.setVapidDetails('mailto:support@supernova-edu.local', cachedVapidKeys.publicKey, cachedVapidKeys.privateKey);
      vapidConfigured = true;
    } catch (err) {
      console.warn('[SuperNova Push] Failed to configure VAPID details:', err);
    }
  }
  return cachedVapidKeys;
}

function loadPushSubs(): StoredPushSub[] {
  try {
    if (fs.existsSync(PUSH_SUBS_FILE)) {
      const arr = JSON.parse(fs.readFileSync(PUSH_SUBS_FILE, 'utf-8'));
      return Array.isArray(arr) ? arr : [];
    }
  } catch {
    /* ignore */
  }
  return [];
}

function savePushSubs(subs: StoredPushSub[]) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${PUSH_SUBS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(subs.slice(0, 1000), null, 2), 'utf-8');
    fs.renameSync(tmpFile, PUSH_SUBS_FILE);
  } catch (err) {
    console.warn('[SuperNova Push] Failed to write push subs:', err);
  }
}

function resolveViewerScope(db: PlatformDB, session: SessionPayload) {
  if (session.role === 'owner') {
    return {
      viewerKey: 'owner',
      audience: 'staff' as const,
      allowedStudentCodes: null as Set<number> | null,
      allowedGrpIds: null as Set<string> | null,
      canManageExams: true
    };
  }
  if (session.role === 'teacher' || session.role === 'supervisor') {
    const member = db.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
    if (!member) return null;
    const hasFilter = member.groups && member.groups.length > 0;
    const allowedGrpIds = new Set(hasFilter ? member.groups : db.groups.map((g) => g.id));
    const allowedStudentCodes = new Set(
      db.students.filter((s) => allowedGrpIds.has(s.groupId)).map((s) => s.code)
    );
    return {
      viewerKey: member.id,
      audience: 'staff' as const,
      allowedStudentCodes,
      allowedGrpIds,
      canManageExams: (member.perms || []).includes('exams')
    };
  }
  const codeNum = Number(session.code);
  const me = db.students.find((s) => s.code === codeNum && s.active !== false);
  if (!me) return null;
  return {
    viewerKey: (session.role === 'parent' ? 'par:' : 'stu:') + me.code,
    audience: (session.role === 'parent' ? 'parent' : 'student') as 'parent' | 'student',
    allowedStudentCodes: new Set([me.code]),
    allowedGrpIds: new Set([me.groupId]),
    canManageExams: false
  };
}

function isFeedEventVisibleTo(
  ev: FeedEventItem,
  scope: NonNullable<ReturnType<typeof resolveViewerScope>>
): boolean {
  if (ev.audience !== scope.audience) return false;
  if (scope.audience === 'staff') {
    if (!scope.allowedStudentCodes || !scope.allowedGrpIds) return true;
    if (ev.studentCode) return scope.allowedStudentCodes.has(ev.studentCode);
    if (!ev.groupIds || !ev.groupIds.length) return true;
    return ev.groupIds.some((gid) => scope.allowedGrpIds!.has(gid));
  }
  const myCode = Array.from(scope.allowedStudentCodes || [])[0];
  const myGid = Array.from(scope.allowedGrpIds || [])[0];
  if (ev.studentCode) return ev.studentCode === myCode;
  if (!ev.groupIds || !ev.groupIds.length) return true;
  return !!myGid && ev.groupIds.includes(myGid);
}

function doesSubMatchEvent(db: PlatformDB, sub: StoredPushSub, ev: FeedEventItem): boolean {
  const scope = resolveViewerScope(db, {
    role: sub.role,
    code: sub.code,
    staffId: sub.staffId,
    iat: 0,
    exp: Date.now() + 1000
  });
  return !!scope && isFeedEventVisibleTo(ev, scope);
}

async function dispatchWebPush(db: PlatformDB, ev: FeedEventItem) {
  const subs = loadPushSubs().filter((s) => doesSubMatchEvent(db, s, ev));
  if (!subs.length) return;
  getVapidKeys();
  const payload = JSON.stringify({
    title: ev.title,
    body: ev.body,
    cat: ev.cat,
    url: '/',
    tag: `sn-${ev.cat}-${ev.id}`
  });
  const staleEndpoints = new Set<string>();
  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(sub.subscription, payload);
      } catch (err: any) {
        const status = Number(err?.statusCode || 0);
        if (status === 404 || status === 410) {
          staleEndpoints.add(sub.endpoint);
        }
      }
    })
  );
  if (staleEndpoints.size > 0) {
    savePushSubs(loadPushSubs().filter((s) => !staleEndpoints.has(s.endpoint)));
  }
}

function publishFeedEvents(db: PlatformDB, items: Omit<FeedEventItem, 'id' | 'at' | 'readBy'>[]) {
  if (!items.length) return;
  const now = new Date().toISOString();
  const built: FeedEventItem[] = items.map((item) => ({
    ...item,
    id: uid('fe'),
    at: now,
    readBy: []
  }));
  db.feedEvents = [...built, ...(db.feedEvents || [])].slice(0, 400);
  built.forEach((ev) => {
    void dispatchWebPush(db, ev);
  });
}

function collectSaveDiffEvents(prevDB: PlatformDB, nextDB: PlatformDB): Omit<FeedEventItem, 'id' | 'at' | 'readBy'>[] {
  const events: Omit<FeedEventItem, 'id' | 'at' | 'readBy'>[] = [];
  const stuMap = new Map(nextDB.students.map((s) => [s.code, s]));

  // New lectures -> students
  const prevLecIds = new Set(prevDB.lectures.map((l) => l.id));
  nextDB.lectures.forEach((l) => {
    if (!prevLecIds.has(l.id)) {
      events.push({
        cat: 'lectures',
        audience: 'student',
        title: 'محاضرة جديدة أضيفت الآن',
        body: `تمت إضافة محاضرة «${l.title}» في ${l.subject || 'الفيزياء'}.`,
        groupIds: l.groupIds || [],
        refId: l.id
      });
    }
  });

  // New homework -> students
  const prevHwIds = new Set(prevDB.homework.map((h) => h.id));
  nextDB.homework.forEach((h) => {
    if (!prevHwIds.has(h.id)) {
      events.push({
        cat: 'homework',
        audience: 'student',
        title: 'واجب منزلي جديد',
        body: `واجب «${h.title}» متاح الآن (آخر موعد ${h.due}).`,
        groupIds: h.groupIds || [],
        refId: h.id
      });
    }
  });

  // New active timed polls -> students
  const prevPollIds = new Set((prevDB.polls || []).map((p) => p.id));
  (nextDB.polls || []).forEach((p) => {
    if (!prevPollIds.has(p.id) && Date.parse(p.expiresAt) > Date.now()) {
      events.push({
        cat: 'polls',
        audience: 'student',
        title: 'استطلاع رأي جديد من الدكتور',
        body: `شارك برأيك الآن في: «${p.question}» قبل انتهاء الوقت.`,
        groupIds: p.groupIds || [],
        refId: p.id
      });
    }
  });

  // New open exam or newly opened exam -> students
  const prevExamById = new Map(prevDB.exams.map((e) => [e.id, e]));
  nextDB.exams.forEach((e) => {
    const prev = prevExamById.get(e.id);
    if (e.open && (!prev || !prev.open)) {
      events.push({
        cat: 'exams',
        audience: 'student',
        title: 'اختبار تفاعلي متاح الآن',
        body: `يمكنك الآن بدء اختبار «${e.title}» (${e.duration} دقيقة).`,
        groupIds: e.groupIds || [],
        refId: e.id
      });
    }
  });

  // New manual/staff grades -> students & parents (exclude source==='exam' handled by finish_exam)
  const prevGradeIds = new Set(prevDB.grades.map((g) => g.id));
  nextDB.grades.forEach((g) => {
    if (!prevGradeIds.has(g.id) && g.source !== 'exam') {
      const s = stuMap.get(g.studentCode);
      const gid = s ? [s.groupId] : [];
      events.push({
        cat: 'grades',
        audience: 'student',
        title: 'تم رصد درجة جديدة',
        body: `حصلت على ${g.score} من ${g.max} في «${g.title}».`,
        groupIds: gid,
        studentCode: g.studentCode,
        refId: g.id
      });
      events.push({
        cat: 'grades',
        audience: 'parent',
        title: 'تحديث درجات الطالب',
        body: `حصل ${s?.name || 'الطالب'} على ${g.score} من ${g.max} في «${g.title}».`,
        groupIds: gid,
        studentCode: g.studentCode,
        refId: g.id
      });
    }
  });

  // Attendance changes / new records -> students, parents, & absent/late for staff
  const prevAttById = new Map(prevDB.attendance.map((a) => [a.id, a]));
  nextDB.attendance.forEach((a) => {
    const prev = prevAttById.get(a.id);
    if (!prev || prev.status !== a.status) {
      const s = stuMap.get(a.studentCode);
      const stTxt =
        a.status === 'absent'
          ? 'غائب'
          : a.status === 'late'
            ? `متأخر ${a.lateMin} دقيقة`
            : 'حاضر';
      events.push({
        cat: 'attendance',
        audience: 'student',
        title: a.status === 'absent' ? 'تنبيه غياب' : 'تحديث سجل الحضور',
        body: `تم تسجيل حالتك (${stTxt}) في حصة ${a.date}.`,
        groupIds: [a.groupId],
        studentCode: a.studentCode,
        refId: a.id
      });
      events.push({
        cat: 'attendance',
        audience: 'parent',
        title: a.status === 'absent' ? 'تنبيه غياب الطالب' : 'تحديث حضور الطالب',
        body: `تم تسجيل ${s?.name || 'الطالب'}: ${stTxt} بتاريخ ${a.date}.`,
        groupIds: [a.groupId],
        studentCode: a.studentCode,
        refId: a.id
      });
      if (a.status === 'absent' || a.status === 'late') {
        events.push({
          cat: 'attendance',
          audience: 'staff',
          title: a.status === 'absent' ? 'تسجيل غياب طالب' : 'تسجيل تأخر طالب',
          body: `${s?.name || 'طالب'} (${stTxt}) بتاريخ ${a.date}.`,
          groupIds: [a.groupId],
          studentCode: a.studentCode,
          refId: a.id
        });
      }
    }
  });

  // New notes / weekly reports -> student & parent (exclude auto 'grade'/'warning' from exam finish)
  const prevNoteIds = new Set(prevDB.notes.map((n) => n.id));
  nextDB.notes.forEach((n) => {
    if (!prevNoteIds.has(n.id) && n.kind !== 'warning' && n.kind !== 'grade') {
      const s = stuMap.get(n.studentCode);
      const gid = s ? [s.groupId] : [];
      events.push({
        cat: 'reports',
        audience: 'student',
        title: n.title || 'تقرير وملاحظة جديدة',
        body: String(n.text || '').split('\n').slice(0, 2).join(' — '),
        groupIds: gid,
        studentCode: n.studentCode,
        refId: n.id
      });
      events.push({
        cat: 'reports',
        audience: 'parent',
        title: n.title || 'تقرير جديد لولي الأمر',
        body: String(n.text || '').split('\n').slice(0, 2).join(' — '),
        groupIds: gid,
        studentCode: n.studentCode,
        refId: n.id
      });
    }
  });

  return events.slice(0, 40);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use('/api', (req, res, next) => {
    if (req.path === '/lectures/upload-video') return next();
    express.json({ limit: '5mb' })(req, res, next);
  });

  // Baseline security headers (no X-Frame-Options so iframe preview works cleanly)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  // Load the durable database before accepting traffic.
  await initServerDB();
  loadServerDB();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/public/support', (_req: Request, res: Response) => {
    const db = loadServerDB();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      supportWa: db.settings.supportWa || '',
      supportText: db.settings.supportText || '',
      supportLinks: db.settings.supportLinks || []
    });
  });

  /* ---------- Auth Endpoints ---------- */
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        error: 'تم تجاوز عدد المحاولات المسموح بها مؤقتًا. انتظر قليلًا ثم حاول مرة أخرى.',
        code: 'TOO_MANY_ATTEMPTS'
      });
      return;
    }

    const tabRole = String(req.body?.tabRole || '').trim();
    const rawCode = String(req.body?.code || '').trim().slice(0, 32);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    const db = loadServerDB();

    let role: PortalRole | null = null;
    let sessionCode: string | number | null = null;
    let staffId: string | undefined;

    if (tabRole === 'student' || tabRole === 'parent') {
      const c = Number(digits(rawCode));
      if (!c) {
        res.status(400).json({ error: 'اكتب كود الدخول (أرقام فقط).' });
        return;
      }
      if (tabRole === 'student') {
        const s = db.students.find((x) => x.code === c && x.active !== false);
        if (s) {
          role = 'student';
          sessionCode = s.code;
        }
      } else {
        const s = db.students.find((x) => x.parentCode === c && x.active !== false);
        if (s) {
          role = 'parent';
          sessionCode = s.code;
        }
      }
    } else if (tabRole === 'doctor' || tabRole === 'supervisor') {
      const c = normStaff(rawCode);
      if (c.length < 4) {
        res.status(400).json({ error: 'اكتب كود الدخول بشكل صحيح.' });
        return;
      }
      if (tabRole === 'doctor') {
        const envDocCode = normStaff(process.env.DOCTOR_CODE || '');
        if (sameCode(db.owner.code, c) || (envDocCode.length >= 4 && sameCode(envDocCode, c))) {
          role = 'owner';
          sessionCode = db.owner.code;
          staffId = 'owner';
        } else {
          const m = db.staff.find((x) => x.role === 'teacher' && sameCode(x.code, c));
          if (m) {
            role = 'teacher';
            sessionCode = m.code;
            staffId = m.id;
          }
        }
      } else {
        const m = db.staff.find((x) => x.role === 'supervisor' && sameCode(x.code, c));
        if (m) {
          role = 'supervisor';
          sessionCode = m.code;
          staffId = m.id;
        }
      }
    } else {
      res.status(400).json({ error: 'قسم الدخول غير صالح.' });
      return;
    }

    if (!role || sessionCode === null) {
      noteLoginFail(ip);
      res.status(401).json({ error: 'الكود غير صحيح أو الحساب غير مفعّل.' });
      return;
    }

    clearLoginFails(ip);
    if (role === 'owner' || role === 'teacher' || role === 'supervisor') {
      const staffName = role === 'owner' ? db.owner.name : (db.staff.find((x) => x.id === staffId)?.name || 'مشرف');
      db.audit.unshift({
        id: uid('au'),
        staffId: staffId || 'staff',
        staffName,
        role,
        action: 'تسجيل الدخول',
        at: new Date().toISOString()
      });
      if (db.audit.length > 600) db.audit.length = 600;
      saveServerDB(db);
    }

    runAutoWeeklyOnServer(db);
    const { token, full } = signToken({ role, code: sessionCode, staffId });

    res.json({
      token,
      role,
      code: sessionCode,
      loginAt: full.iat,
      db: scopeDBForSession(db, full, createSessionUrlSigner(full))
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const db = loadServerDB();
    if (session.role === 'owner' || session.role === 'teacher' || session.role === 'supervisor') {
      const mins = Math.max(0, Math.round((Date.now() - session.iat) / 60000));
      const staffName =
        session.role === 'owner'
          ? db.owner.name
          : db.staff.find((x) => x.id === session.staffId || sameCode(x.code, session.code))?.name || 'مشرف';
      db.audit.unshift({
        id: uid('au'),
        staffId: session.staffId || 'staff',
        staffName,
        role: session.role,
        action: `تسجيل الخروج — مدة الجلسة ${mins} دقيقة`,
        at: new Date().toISOString()
      });
      if (db.audit.length > 600) db.audit.length = 600;
      saveServerDB(db);
    }
    res.json({ ok: true });
  });

  /* ---------- Portal State & Sync Endpoints ---------- */
  app.get('/api/portal/state', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadServerDB();
    runAutoWeeklyOnServer(db);
    res.json({
      role: req.session!.role,
      code: req.session!.code,
      db: scopeDBForSession(db, req.session!, createSessionUrlSigner(req.session!))
    });
  });

  app.post('/api/portal/save', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'owner' && session.role !== 'teacher' && session.role !== 'supervisor') {
      res.status(403).json({ error: 'غير مسموح بهذه العملية إلا للإدارة.' });
      return;
    }

    const incoming = req.body?.db as Partial<PlatformDB> | undefined;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'بيانات التحديث غير صالحة.' });
      return;
    }

    const currentDB = loadServerDB();

    if (session.role === 'owner') {
      const nextOwnerCode = normStaff(incoming.owner?.code || currentDB.owner.code);
      if (nextOwnerCode.length < 4) {
        res.status(400).json({ error: 'كود الدكتور يجب أن يكون 4 حروف أو أرقام على الأقل.' });
        return;
      }
      const prevVotesByPoll = new Map((currentDB.polls || []).map((p) => [p.id, p.votes || {}]));
      const mergedPolls = Array.isArray(incoming.polls)
        ? incoming.polls.map((p) => ({
            ...p,
            votes: { ...(prevVotesByPoll.get(p.id) || {}), ...(p.votes || {}) }
          }))
        : currentDB.polls;
      const next = normalizeDB({
        ...incoming,
        polls: mergedPolls,
        transferRequests: currentDB.transferRequests,
        parentMessages: currentDB.parentMessages,
        examAlerts: currentDB.examAlerts,
        feedEvents: currentDB.feedEvents,
        videoProgress: currentDB.videoProgress,
        owner: {
          code: nextOwnerCode,
          name: String(incoming.owner?.name || currentDB.owner.name).trim() || currentDB.owner.name
        }
      });
      const codeError = validateAccountCodes(next);
      if (codeError) {
        res.status(409).json({ error: codeError, code: 'DUPLICATE_OR_INVALID_ACCOUNT_CODE' });
        return;
      }
      const diffEvents = collectSaveDiffEvents(currentDB, next);
      if (diffEvents.length) publishFeedEvents(next, diffEvents);
      saveServerDB(next);

      let newToken: string | undefined;
      let activeSession = session;
      if (!sameCode(next.owner.code, session.code)) {
        const refreshed = signToken({ role: 'owner', code: next.owner.code, staffId: 'owner' });
        newToken = refreshed.token;
        activeSession = refreshed.full;
      }

      res.json({
        ok: true,
        newToken,
        db: scopeDBForSession(next, activeSession, createSessionUrlSigner(activeSession))
      });
      return;
    }

    // Supervisor or Teacher: enforce scope boundaries — cannot modify owner, staff, settings, audit, or out-of-scope records
    const member = currentDB.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
    if (!member) {
      res.status(403).json({ error: 'الحساب الإداري غير موجود.' });
      return;
    }

    const perms = new Set(member.perms || []);
    const hasFilter = member.groups && member.groups.length > 0;
    const allowedGrpIds = new Set(hasFilter ? member.groups : currentDB.groups.map((g) => g.id));
    const inScopeStudentsBefore = new Set(
      currentDB.students.filter((s) => allowedGrpIds.has(s.groupId)).map((s) => s.code)
    );
    const matchesScope = (gids?: string[]) => !gids || !gids.length || gids.some((id) => allowedGrpIds.has(id));

    const cleanIncoming = normalizeDB(incoming);
    const updated = structuredClone(currentDB);

    if (perms.has('groups')) {
      const keepGroups = updated.groups.filter((g) => !allowedGrpIds.has(g.id));
      const newScopedGroups = cleanIncoming.groups.filter((g) => allowedGrpIds.has(g.id) || !updated.groups.some((og) => og.id === g.id));
      newScopedGroups.forEach((g) => allowedGrpIds.add(g.id));
      if (hasFilter) {
        member.groups = Array.from(allowedGrpIds);
        const targetStaff = updated.staff.find((x) => x.id === member.id);
        if (targetStaff) targetStaff.groups = Array.from(allowedGrpIds);
      }
      updated.groups = [...keepGroups, ...newScopedGroups];
    }

    if (perms.has('students') || perms.has('register') || perms.has('fees')) {
      const outScopeStudents = updated.students.filter((s) => !allowedGrpIds.has(s.groupId));
      const outScopeCodes = new Set(outScopeStudents.map((s) => Number(s.code)));
      const outScopeParentCodes = new Set(outScopeStudents.map((s) => Number(s.parentCode)).filter(Boolean));
      const nextScopedStudents = cleanIncoming.students.filter(
        (s) =>
          allowedGrpIds.has(s.groupId) &&
          Number.isInteger(s.code) &&
          s.code > 0 &&
          !outScopeCodes.has(Number(s.code)) &&
          !outScopeParentCodes.has(Number(s.parentCode))
      );
      updated.students = [...outScopeStudents, ...nextScopedStudents];
    }

    const activeScopedStudents = new Set(
      updated.students.filter((s) => allowedGrpIds.has(s.groupId)).map((s) => s.code)
    );
    const isScopedStu = (code: number) => activeScopedStudents.has(Number(code)) || inScopeStudentsBefore.has(Number(code));

    if (perms.has('lectures')) {
      updated.lectures = [
        ...updated.lectures.filter((l) => !matchesScope(l.groupIds)),
        ...cleanIncoming.lectures.filter((l) => matchesScope(l.groupIds))
      ];
    }
    if (perms.has('homework')) {
      updated.homework = [
        ...updated.homework.filter((h) => !matchesScope(h.groupIds)),
        ...cleanIncoming.homework.filter((h) => matchesScope(h.groupIds))
      ];
      updated.submissions = [
        ...updated.submissions.filter((sb) => !isScopedStu(sb.studentCode)),
        ...cleanIncoming.submissions.filter((sb) => isScopedStu(sb.studentCode))
      ];
    }
    if (perms.has('exams')) {
      updated.exams = [
        ...updated.exams.filter((e) => !matchesScope(e.groupIds)),
        ...cleanIncoming.exams.filter((e) => matchesScope(e.groupIds))
      ];
      updated.attempts = [
        ...updated.attempts.filter((a) => !isScopedStu(a.studentCode)),
        ...cleanIncoming.attempts.filter((a) => isScopedStu(a.studentCode))
      ];
    }
    if (perms.has('grades') || perms.has('exams')) {
      updated.grades = [
        ...updated.grades.filter((g) => !isScopedStu(g.studentCode)),
        ...cleanIncoming.grades.filter((g) => isScopedStu(g.studentCode))
      ];
    }
    if (perms.has('attendance')) {
      updated.sessions = [
        ...updated.sessions.filter((se) => !allowedGrpIds.has(se.groupId)),
        ...cleanIncoming.sessions.filter((se) => allowedGrpIds.has(se.groupId))
      ];
      updated.attendance = [
        ...updated.attendance.filter((a) => !isScopedStu(a.studentCode)),
        ...cleanIncoming.attendance.filter((a) => isScopedStu(a.studentCode))
      ];
    }
    if (perms.has('reports') || perms.has('grades') || perms.has('attendance')) {
      updated.notes = [
        ...updated.notes.filter((n) => !isScopedStu(n.studentCode)),
        ...cleanIncoming.notes.filter((n) => isScopedStu(n.studentCode))
      ];
    }
    if (perms.has('lectures')) {
      updated.knowledgeCards = [
        ...(updated.knowledgeCards || []).filter((kc) => !matchesScope(kc.groupIds)),
        ...(cleanIncoming.knowledgeCards || []).filter((kc) => matchesScope(kc.groupIds))
      ];
    }

    // Preserve and prepend new valid audit records added during this client action
    const existingAuditIds = new Set(updated.audit.map((a) => a.id));
    const newAudits = cleanIncoming.audit
      .filter((a) => !existingAuditIds.has(a.id) && a.staffId === member.id)
      .slice(0, 5);
    if (newAudits.length) {
      updated.audit = [...newAudits, ...updated.audit].slice(0, 600);
    }

    const codeError = validateAccountCodes(updated);
    if (codeError) {
      res.status(409).json({ error: codeError, code: 'DUPLICATE_OR_INVALID_ACCOUNT_CODE' });
      return;
    }
    const diffEvents = collectSaveDiffEvents(currentDB, updated);
    if (diffEvents.length) publishFeedEvents(updated, diffEvents);
    saveServerDB(updated);
    res.json({
      ok: true,
      db: scopeDBForSession(updated, session, createSessionUrlSigner(session))
    });
  });

  /* ---------- Student-Specific Authoritative Actions ---------- */
  app.post('/api/portal/student-action', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'student') {
      res.status(403).json({ error: 'هذا الإجراء مخصص للطلاب فقط.' });
      return;
    }

    const db = loadServerDB();
    const studentCode = Number(session.code);
    const me = db.students.find((s) => s.code === studentCode && s.active !== false);
    if (!me) {
      res.status(404).json({ error: 'حساب الطالب غير موجود.' });
      return;
    }

    const action = String(req.body?.action || '');

    if (action === 'hw_save') {
      const hwId = String(req.body?.hwId || '');
      const note = String(req.body?.note || '').slice(0, 1500);
      const hw = db.homework.find((h) => h.id === hwId && (!h.groupIds.length || h.groupIds.includes(me.groupId)));
      if (!hw) {
        res.status(404).json({ error: 'الواجب غير متاح لمجموعتك.' });
        return;
      }
      const existing = db.submissions.find((x) => x.hwId === hwId && x.studentCode === studentCode);
      if (existing) {
        existing.note = note;
        existing.at = new Date().toISOString();
      } else {
        db.submissions.push({
          id: uid('sb'),
          hwId,
          studentCode,
          note,
          at: new Date().toISOString(),
          grade: ''
        });
        publishFeedEvents(db, [
          {
            cat: 'homework',
            audience: 'staff',
            title: 'تسليم واجب جديد',
            body: `سلّم الطالب ${me.name} واجب «${hw.title}».`,
            groupIds: [me.groupId],
            studentCode,
            refId: hwId
          }
        ]);
      }
      saveServerDB(db);
      res.json({ ok: true, db: scopeDBForSession(db, session, createSessionUrlSigner(session)) });
      return;
    }

    if (action === 'save_video_progress') {
      const lecId = String(req.body?.lecId || '').trim();
      const rawTime = Number(req.body?.time);
      const rawDuration = Number(req.body?.duration);
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(lecId)) {
        res.status(400).json({ error: 'معرّف المحاضرة غير صالح.' });
        return;
      }
      const lec = db.lectures.find((l) => l.id === lecId && (!l.groupIds.length || l.groupIds.includes(me.groupId)));
      if (!lec) {
        res.status(404).json({ error: 'المحاضرة غير متاحة لمجموعتك.' });
        return;
      }
      if (!Number.isFinite(rawTime) || rawTime < 0) {
        res.status(400).json({ error: 'توقيت الفيديو غير صالح.' });
        return;
      }
      const cleanTime = Math.min(172800, Math.round(rawTime * 10) / 10);
      const cleanDuration = Number.isFinite(rawDuration) && rawDuration >= 0
        ? Math.min(172800, Math.round(rawDuration * 10) / 10)
        : 0;
      db.videoProgress = db.videoProgress || {};
      const stuKey = String(studentCode);
      if (!db.videoProgress[stuKey] || typeof db.videoProgress[stuKey] !== 'object') {
        db.videoProgress[stuKey] = {};
      }
      const entry = {
        time: cleanTime,
        duration: cleanDuration,
        updatedAt: new Date().toISOString()
      };
      db.videoProgress[stuKey][lecId] = entry;
      saveServerDB(db);
      res.json({ ok: true, entry });
      return;
    }

    if (action === 'start_exam') {
      const examId = String(req.body?.examId || '');
      const exam = db.exams.find(
        (e) => e.id === examId && e.open && (!e.groupIds.length || e.groupIds.includes(me.groupId))
      );
      if (!exam) {
        res.status(404).json({ error: 'الامتحان غير متاح الآن.' });
        return;
      }
      let attempt = db.attempts.find((a) => a.examId === examId && a.studentCode === studentCode);
      if (!attempt) {
        attempt = {
          id: uid('at'),
          examId,
          studentCode,
          startedAt: Date.now(),
          finishedAt: null,
          answers: exam.questions.map(() => null),
          score: 0,
          max: 0,
          leaves: 0
        };
        db.attempts.push(attempt);
        saveServerDB(db);
      }
      res.json({ ok: true, db: scopeDBForSession(db, session, createSessionUrlSigner(session)) });
      return;
    }

    const finalizeAttemptServer = (
      exam: (typeof db.exams)[number],
      attempt: (typeof db.attempts)[number],
      closedByWarnings: boolean
    ) => {
      if (!attempt.finishedAt) {
        let sc = 0;
        let mx = 0;
        exam.questions.forEach((q, i) => {
          const pts = Number(q.points) || 1;
          mx += pts;
          if (attempt.answers[i] === q.answer) sc += pts;
        });
        attempt.finishedAt = Date.now();
        attempt.score = sc;
        attempt.max = mx;
        if (closedByWarnings) attempt.closedByWarnings = true;

        const existingGrade = db.grades.find((g) => g.studentCode === studentCode && g.examId === exam.id && g.source === 'exam');
        if (existingGrade) {
          existingGrade.score = sc;
          existingGrade.max = mx;
          existingGrade.title = exam.title;
          existingGrade.subject = exam.subject;
          existingGrade.date = todayISOServer();
        } else {
          db.grades.push({
            id: uid('g'),
            studentCode,
            title: exam.title,
            subject: exam.subject,
            score: sc,
            max: mx,
            date: todayISOServer(),
            source: 'exam',
            examId: exam.id
          });
        }

        db.notes.push({
          id: uid('n'),
          studentCode,
          kind: closedByWarnings ? 'warning' : 'grade',
          title: closedByWarnings ? 'إغلاق اختبار (الإنذار الثالث)' : 'تم تسليم امتحان',
          text: closedByWarnings
            ? `تم إغلاق اختبار «${exam.title}» تلقائيًا لـ ${me.name} بعد الوصول للإنذار الثالث (خروج متكرر من الامتحان). الدرجة: ${sc} من ${mx}.`
            : `${me.name} أنهى «${exam.title}» وحصل على ${sc} من ${mx}.`,
          at: new Date().toISOString()
        });

        const examFeedItems: Omit<FeedEventItem, 'id' | 'at' | 'readBy'>[] = [
          {
            cat: 'exams',
            audience: 'staff',
            title: closedByWarnings ? 'إغلاق اختبار بالإنذار الثالث' : 'تسليم اختبار تفاعلي',
            body: `${me.name} — «${exam.title}»: ${sc} من ${mx}.`,
            groupIds: [me.groupId],
            studentCode,
            refId: exam.id
          },
          {
            cat: 'grades',
            audience: 'parent',
            title: closedByWarnings ? 'إغلاق اختبار بعد الإنذار الثالث' : 'نتيجة اختبار الطالب',
            body: `${me.name} حصل على ${sc} من ${mx} في «${exam.title}».`,
            groupIds: [me.groupId],
            studentCode,
            refId: exam.id
          },
          {
            cat: 'grades',
            audience: 'student',
            title: closedByWarnings ? 'تم إغلاق الاختبار تلقائيًا' : 'نتيجة اختبارك',
            body: `درجتك في «${exam.title}»: ${sc} من ${mx}.`,
            groupIds: [me.groupId],
            studentCode,
            refId: exam.id
          }
        ];
        publishFeedEvents(db, examFeedItems);
        saveServerDB(db);
      }

      let correctCount = 0;
      let wrongCount = 0;
      exam.questions.forEach((q, i) => {
        if (attempt.answers[i] === q.answer) correctCount++;
        else wrongCount++;
      });
      const ranked = rankExamLeaderboard(db, exam.id);
      const mine = ranked.find((r) => r.studentCode === studentCode);

      return {
        score: attempt.score,
        max: attempt.max,
        correctCount,
        wrongCount,
        totalQuestions: exam.questions.length,
        showAnswers: !!exam.showAnswers,
        allowRetake: exam.allowRetake !== false,
        closedByWarnings: !!attempt.closedByWarnings,
        leaves: attempt.leaves || 0,
        rank: mine?.rank || 0,
        tied: !!mine?.tied,
        totalParticipants: ranked.length
      };
    };

    if (action === 'pick_ans') {
      const examId = String(req.body?.examId || '');
      const qi = Number(req.body?.qi);
      const ci = Number(req.body?.ci);
      const exam = db.exams.find((e) => e.id === examId);
      const attempt = db.attempts.find((a) => a.examId === examId && a.studentCode === studentCode && !a.finishedAt);
      if (!exam || !attempt) {
        res.status(400).json({ error: 'لا توجد محاولة نشطة.' });
        return;
      }
      if (exam.groupIds.length && !exam.groupIds.includes(me.groupId)) {
        res.status(403).json({ error: 'هذا الامتحان غير متاح لمجموعتك.' });
        return;
      }
      if (!exam.open) {
        res.status(403).json({ error: 'تم إغلاق هذا الامتحان من قِبل الدكتور.' });
        return;
      }
      const deadlineMs = attempt.startedAt + (Number(exam.duration) || 15) * 60_000 + 15_000;
      if (Date.now() > deadlineMs) {
        const result = finalizeAttemptServer(exam, attempt, false);
        res.status(400).json({
          ok: false,
          expired: true,
          error: 'انتهى وقت الامتحان وتم التسليم تلقائيًا.',
          result,
          db: scopeDBForSession(db, session, createSessionUrlSigner(session))
        });
        return;
      }
      if (!Number.isInteger(qi) || qi < 0 || qi >= exam.questions.length) {
        res.status(400).json({ error: 'رقم السؤال غير صحيح.' });
        return;
      }
      const instantOn = exam.instantFeedback !== false;
      // In instant feedback mode, once a question is answered it stays locked
      if (instantOn && attempt.answers[qi] !== null && attempt.answers[qi] !== undefined) {
        const qItem = exam.questions[qi];
        const chosenPrev = attempt.answers[qi] as number;
        let scoreSoFar = 0;
        let maxTotal = 0;
        let correctCount = 0;
        let wrongCount = 0;
        let answeredCount = 0;
        exam.questions.forEach((q, idx) => {
          const pts = Number(q.points) || 1;
          maxTotal += pts;
          const a = attempt.answers[idx];
          if (a !== null && a !== undefined) {
            answeredCount++;
            if (a === q.answer) {
              scoreSoFar += pts;
              correctCount++;
            } else {
              wrongCount++;
            }
          }
        });
        res.json({
          ok: true,
          feedback: {
            qi,
            chosen: chosenPrev,
            correct: chosenPrev === qItem.answer,
            correctIndex: qItem.answer,
            explain: String(qItem.explain || ''),
            points: Number(qItem.points) || 1,
            scoreSoFar,
            maxTotal,
            correctCount,
            wrongCount,
            answeredCount,
            totalQuestions: exam.questions.length
          }
        });
        return;
      }

      if (Number.isInteger(ci) && ci >= 0 && ci < exam.questions[qi].choices.length) {
        attempt.answers[qi] = ci;
        saveServerDB(db);
      }

      let scoreSoFar = 0;
      let maxTotal = 0;
      let correctCount = 0;
      let wrongCount = 0;
      let answeredCount = 0;
      exam.questions.forEach((q, idx) => {
        const pts = Number(q.points) || 1;
        maxTotal += pts;
        const a = attempt.answers[idx];
        if (a !== null && a !== undefined) {
          answeredCount++;
          if (a === q.answer) {
            scoreSoFar += pts;
            correctCount++;
          } else {
            wrongCount++;
          }
        }
      });

      const qItem = exam.questions[qi];
      const chosen = attempt.answers[qi];
      res.json({
        ok: true,
        feedback: instantOn && chosen !== null && chosen !== undefined
          ? {
              qi,
              chosen,
              correct: chosen === qItem.answer,
              correctIndex: qItem.answer,
              explain: String(qItem.explain || ''),
              points: Number(qItem.points) || 1,
              scoreSoFar,
              maxTotal,
              correctCount,
              wrongCount,
              answeredCount,
              totalQuestions: exam.questions.length
            }
          : null
      });
      return;
    }

    if (action === 'leave_exam') {
      const examId = String(req.body?.examId || '');
      const exam = db.exams.find((e) => e.id === examId && (!e.groupIds.length || e.groupIds.includes(me.groupId)));
      const attempt = db.attempts.find((a) => a.examId === examId && a.studentCode === studentCode && !a.finishedAt);
      if (!exam || !attempt) {
        res.json({ ok: true, alreadyFinished: true, warningNo: 0, closed: false });
        return;
      }

      const nextLeaves = Math.min(3, (attempt.leaves || 0) + 1) as 1 | 2 | 3;
      attempt.leaves = nextLeaves;

      const reasonMap: Record<1 | 2 | 3, string> = {
        1: `إنذار أول (1/3): خرج الطالب من صفحة اختبار «${exam.title}» أو انتقل لتطبيق آخر.`,
        2: `إنذار ثانٍ (2/3): تكرار الخروج من اختبار «${exam.title}» — تحذير أخير قبل الإغلاق.`,
        3: `إنذار ثالث (3/3): تم إغلاق اختبار «${exam.title}» وتسليمه تلقائيًا بسبب الخروج المتكرر.`
      };
      const customReason = String(req.body?.reason || '').trim().slice(0, 180);
      const alertText = customReason ? `${reasonMap[nextLeaves]} (${customReason})` : reasonMap[nextLeaves];

      db.examAlerts.unshift({
        id: uid('ea'),
        examId,
        examTitle: exam.title,
        studentCode,
        studentName: me.name,
        groupId: me.groupId,
        warningNo: nextLeaves,
        closed: nextLeaves >= 3,
        reason: alertText,
        at: new Date().toISOString(),
        readBy: []
      });
      if (db.examAlerts.length > 300) db.examAlerts.length = 300;

      const warnEvents: Omit<FeedEventItem, 'id' | 'at' | 'readBy'>[] = [
        {
          cat: 'warnings',
          audience: 'staff',
          title: nextLeaves >= 3 ? `إنذار 3/3 وإغلاق اختبار — ${me.name}` : `إنذار خروج (${nextLeaves}/3) — ${me.name}`,
          body: alertText,
          groupIds: [me.groupId],
          studentCode,
          refId: examId
        }
      ];
      if (nextLeaves >= 3) {
        warnEvents.push({
          cat: 'warnings',
          audience: 'parent',
          title: `إغلاق اختبار لـ ${me.name} (الإنذار الثالث)`,
          body: alertText,
          groupIds: [me.groupId],
          studentCode,
          refId: examId
        });
        warnEvents.push({
          cat: 'warnings',
          audience: 'student',
          title: 'إغلاق الاختبار بالإنذار الثالث',
          body: alertText,
          groupIds: [me.groupId],
          studentCode,
          refId: examId
        });
      }
      publishFeedEvents(db, warnEvents);

      if (nextLeaves >= 3) {
        const result = finalizeAttemptServer(exam, attempt, true);
        res.json({
          ok: true,
          warningNo: 3,
          leaves: 3,
          closed: true,
          result,
          db: scopeDBForSession(db, session, createSessionUrlSigner(session))
        });
        return;
      }

      saveServerDB(db);
      res.json({
        ok: true,
        warningNo: nextLeaves,
        leaves: nextLeaves,
        closed: false,
        db: scopeDBForSession(db, session, createSessionUrlSigner(session))
      });
      return;
    }

    if (action === 'finish_exam') {
      const examId = String(req.body?.examId || '');
      const exam = db.exams.find((e) => e.id === examId && (!e.groupIds.length || e.groupIds.includes(me.groupId)));
      const attempt = db.attempts.find((a) => a.examId === examId && a.studentCode === studentCode);
      if (!exam || !attempt) {
        res.status(404).json({ error: 'بيانات المحاولة غير موجودة.' });
        return;
      }
      const result = finalizeAttemptServer(exam, attempt, false);
      res.json({
        ok: true,
        result,
        db: scopeDBForSession(db, session, createSessionUrlSigner(session))
      });
      return;
    }

    if (action === 'retake_exam') {
      const examId = String(req.body?.examId || '');
      const exam = db.exams.find(
        (e) => e.id === examId && e.open && (!e.groupIds.length || e.groupIds.includes(me.groupId))
      );
      if (!exam) {
        res.status(404).json({ error: 'الامتحان غير متاح للإعادة حاليًا.' });
        return;
      }
      if (exam.allowRetake === false) {
        res.status(403).json({ error: 'إعادة هذا الاختبار غير مفعّلة من الدكتور.' });
        return;
      }
      const existing = db.attempts.find((a) => a.examId === examId && a.studentCode === studentCode);
      const prevRetakes = existing?.retakes || 0;
      db.attempts = db.attempts.filter((a) => !(a.examId === examId && a.studentCode === studentCode));
      db.attempts.push({
        id: uid('at'),
        examId,
        studentCode,
        startedAt: Date.now(),
        finishedAt: null,
        answers: exam.questions.map(() => null),
        score: 0,
        max: 0,
        leaves: 0,
        retakes: prevRetakes + 1
      });
      saveServerDB(db);
      res.json({ ok: true, db: scopeDBForSession(db, session, createSessionUrlSigner(session)) });
      return;
    }

    res.status(400).json({ error: 'إجراء غير مدعوم.' });
  });

  /* ---------- Exam Leaderboard (Top 10, Dual Scope Group/Stage, 2-Initial Privacy) ---------- */
  app.get('/api/portal/exam-leaderboard/:examId', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const examId = String(req.params.examId || '');
    const reqScope = String(req.query.scope || '').trim();
    const top10OnlyParam = String(req.query.top10 || '') === '1';
    const db = loadServerDB();
    const exam = db.exams.find((e) => e.id === examId);
    if (!exam) {
      res.status(404).json({ error: 'الاختبار غير موجود.' });
      return;
    }

    const isStaffRole = session.role === 'owner' || session.role === 'teacher' || session.role === 'supervisor';
    let scopeCodes: Set<number> | undefined;
    let meCode = -1;
    let scopeUsed: 'grade' | 'group' | 'all' = 'all';
    let scopeLabel = 'جميع المجموعات';

    if (!isStaffRole) {
      meCode = Number(session.code);
      const me = db.students.find((s) => s.code === meCode);
      if (!me || (exam.groupIds.length && !exam.groupIds.includes(me.groupId))) {
        res.status(403).json({ error: 'غير مصرح بعرض نتائج هذا الاختبار.' });
        return;
      }
      const myGrp = db.groups.find((g) => g.id === me.groupId);
      const stage = myGrp?.grade || '';
      scopeUsed = reqScope === 'group' ? 'group' : 'grade';
      if (scopeUsed === 'group') {
        scopeLabel = `المجموعة: ${myGrp?.name || 'مجموعتك'}`;
        scopeCodes = new Set(db.students.filter((s) => s.groupId === me.groupId).map((s) => s.code));
      } else {
        scopeLabel = stage ? `الترتيب العام على ${stage}` : 'الترتيب العام على جميع المجموعات';
        const stageGrpIds = new Set(
          db.groups.filter((g) => !stage || g.grade === stage).map((g) => g.id)
        );
        scopeCodes = new Set(
          db.students
            .filter(
              (s) =>
                stageGrpIds.has(s.groupId) &&
                (!exam.groupIds.length || exam.groupIds.includes(s.groupId))
            )
            .map((s) => s.code)
        );
      }
    } else if (session.role !== 'owner') {
      const member = db.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
      if (member && member.groups && member.groups.length) {
        const gset = new Set(member.groups);
        scopeCodes = new Set(db.students.filter((s) => gset.has(s.groupId)).map((s) => s.code));
      }
    }

    const ranked = rankExamLeaderboard(db, examId, scopeCodes);
    const allRows = ranked.map((r) => {
      const stuObj = db.students.find((s) => s.code === r.studentCode);
      const stuGrp = stuObj ? db.groups.find((g) => g.id === stuObj.groupId) : undefined;
      const isMe = r.studentCode === meCode;
      return {
        rank: r.rank,
        tied: r.tied,
        studentCode: isStaffRole || isMe ? r.studentCode : 0,
        name: isStaffRole || isMe ? (stuObj?.name || 'طالب') : maskFirstFather(stuObj?.name || ''),
        groupName: stuGrp?.name || '',
        gradeName: stuGrp?.grade || '',
        isMe,
        score: r.score,
        max: r.max,
        pct: r.pct,
        correctCount: r.correctCount,
        wrongCount: r.wrongCount,
        leaves: isStaffRole ? r.leaves : 0,
        closedByWarnings: isStaffRole ? !!r.closedByWarnings : false,
        retakes: r.retakes
      };
    });

    const enforceTop10 = !isStaffRole || top10OnlyParam;
    const rows = enforceTop10 ? allRows.slice(0, 10) : allRows;
    const meRow = meCode > 0 ? allRows.find((r) => r.isMe) || null : null;

    res.json({
      ok: true,
      examTitle: exam.title,
      scopeUsed,
      scopeLabel,
      totalParticipants: allRows.length,
      meRow,
      rows
    });
  });

  /* ---------- Web Push Subscriptions & Universal Category Notification Feed ---------- */
  app.get('/api/push/vapid-key', requireAuth, (_req: AuthedRequest, res: Response) => {
    const { publicKey } = getVapidKeys();
    res.json({ ok: true, publicKey });
  });

  app.post('/api/push/subscribe', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const db = loadServerDB();
    const scope = resolveViewerScope(db, session);
    if (!scope) {
      res.status(403).json({ error: 'حساب غير صالح.' });
      return;
    }
    const sub = req.body?.subscription as webpush.PushSubscription | undefined;
    if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub.keys?.p256dh || !sub.keys?.auth) {
      res.status(400).json({ error: 'بيانات اشتراك الإشعارات غير صالحة.' });
      return;
    }
    const list = loadPushSubs().filter((x) => x.endpoint !== sub.endpoint);
    list.push({
      id: uid('ps'),
      viewerKey: scope.viewerKey,
      role: session.role,
      code: session.code,
      staffId: session.staffId,
      endpoint: sub.endpoint,
      subscription: {
        endpoint: sub.endpoint,
        keys: {
          p256dh: String(sub.keys.p256dh),
          auth: String(sub.keys.auth)
        }
      },
      createdAt: new Date().toISOString()
    });
    savePushSubs(list);
    res.json({ ok: true });
  });

  app.post('/api/push/unsubscribe', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const db = loadServerDB();
    const scope = resolveViewerScope(db, session);
    if (!scope) {
      res.status(403).json({ error: 'حساب غير صالح.' });
      return;
    }
    const endpoint = String(req.body?.endpoint || '');
    const list = loadPushSubs().filter(
      (x) => !(x.viewerKey === scope.viewerKey && (!endpoint || x.endpoint === endpoint))
    );
    savePushSubs(list);
    res.json({ ok: true });
  });

  app.post('/api/push/test', requireAuth, async (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const db = loadServerDB();
    const scope = resolveViewerScope(db, session);
    if (!scope) {
      res.status(403).json({ error: 'حساب غير صالح.' });
      return;
    }
    const subs = loadPushSubs().filter((x) => x.viewerKey === scope.viewerKey);
    if (!subs.length) {
      res.json({ ok: true, sent: 0 });
      return;
    }
    getVapidKeys();
    const payload = JSON.stringify({
      title: 'Super Nova — تم تفعيل الإشعارات',
      body: 'ستصلك تنبيهات المنصة الجديدة أولًا بأول على جهازك.',
      url: '/',
      tag: 'sn-push-test'
    });
    let sent = 0;
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(sub.subscription, payload);
          sent++;
        } catch {
          /* ignore */
        }
      })
    );
    res.json({ ok: true, sent });
  });

  const feedSummaryForScope = (db: PlatformDB, scope: NonNullable<ReturnType<typeof resolveViewerScope>>) => {
    const events = (db.feedEvents || []).filter((ev) => isFeedEventVisibleTo(ev, scope));
    const byCat: Record<FeedCategory, number> = {
      lectures: 0,
      homework: 0,
      exams: 0,
      grades: 0,
      attendance: 0,
      warnings: 0,
      reports: 0,
      transfers: 0,
      polls: 0,
      messages: 0
    };
    let unreadCount = 0;
    events.forEach((ev) => {
      if (!(ev.readBy || []).includes(scope.viewerKey)) {
        unreadCount++;
        if (ev.cat in byCat) byCat[ev.cat]++;
      }
    });
    return { viewerKey: scope.viewerKey, events, unreadCount, byCat };
  };

  app.get('/api/portal/feed', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadServerDB();
    const scope = resolveViewerScope(db, req.session!);
    if (!scope) {
      res.status(403).json({ error: 'حساب غير صالح.' });
      return;
    }
    res.json({ ok: true, ...feedSummaryForScope(db, scope) });
  });

  app.post('/api/portal/feed/read', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = loadServerDB();
    const scope = resolveViewerScope(db, req.session!);
    if (!scope) {
      res.status(403).json({ error: 'حساب غير صالح.' });
      return;
    }
    const mode = String(req.body?.mode || '');
    const eventId = String(req.body?.eventId || '');
    const cat = String(req.body?.cat || '') as FeedCategory;

    if (mode === 'read_one' && eventId) {
      const target = (db.feedEvents || []).find((ev) => ev.id === eventId && isFeedEventVisibleTo(ev, scope));
      if (target && !target.readBy.includes(scope.viewerKey)) {
        target.readBy.push(scope.viewerKey);
        saveServerDB(db);
      }
    } else if (mode === 'read_all') {
      (db.feedEvents || []).forEach((ev) => {
        if (isFeedEventVisibleTo(ev, scope) && (!cat || ev.cat === cat) && !ev.readBy.includes(scope.viewerKey)) {
          ev.readBy.push(scope.viewerKey);
        }
      });
      saveServerDB(db);
    } else {
      res.status(400).json({ error: 'إجراء غير صالح.' });
      return;
    }

    res.json({ ok: true, ...feedSummaryForScope(db, scope) });
  });

  /* ---------- Live Exam Exit Alerts Feed for Doctor & Supervisors ---------- */
  const resolveStaffScope = (db: PlatformDB, session: SessionPayload) => {
    if (session.role === 'owner') {
      return { viewerKey: 'owner', allowedStudentCodes: null as Set<number> | null, canManageExams: true };
    }
    const member = db.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
    if (!member) return null;
    const hasFilter = member.groups && member.groups.length > 0;
    const allowedGrpIds = new Set(hasFilter ? member.groups : db.groups.map((g) => g.id));
    const allowedStudentCodes = new Set(
      db.students.filter((s) => allowedGrpIds.has(s.groupId)).map((s) => s.code)
    );
    return {
      viewerKey: member.id,
      allowedStudentCodes,
      canManageExams: (member.perms || []).includes('exams')
    };
  };

  app.get('/api/portal/exam-alerts', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'owner' && session.role !== 'teacher' && session.role !== 'supervisor') {
      res.status(403).json({ error: 'متاح للدكتور والمشرفين فقط.' });
      return;
    }
    const db = loadServerDB();
    const scope = resolveStaffScope(db, session);
    if (!scope) {
      res.status(403).json({ error: 'الحساب الإداري غير موجود.' });
      return;
    }
    const alerts = scope.allowedStudentCodes
      ? db.examAlerts.filter((al) => scope.allowedStudentCodes!.has(al.studentCode))
      : db.examAlerts;
    const unreadCount = alerts.filter((al) => !(al.readBy || []).includes(scope.viewerKey)).length;
    res.json({ ok: true, viewerKey: scope.viewerKey, alerts, unreadCount });
  });

  app.post('/api/portal/exam-alerts/ack', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'owner' && session.role !== 'teacher' && session.role !== 'supervisor') {
      res.status(403).json({ error: 'متاح للدكتور والمشرفين فقط.' });
      return;
    }
    const db = loadServerDB();
    const scope = resolveStaffScope(db, session);
    if (!scope) {
      res.status(403).json({ error: 'الحساب الإداري غير موجود.' });
      return;
    }
    const mode = String(req.body?.mode || '');
    const alertId = String(req.body?.alertId || '');
    const inScope = (al: (typeof db.examAlerts)[number]) =>
      !scope.allowedStudentCodes || scope.allowedStudentCodes.has(al.studentCode);

    if (mode === 'read_one' && alertId) {
      const target = db.examAlerts.find((al) => al.id === alertId && inScope(al));
      if (target) {
        if (!target.readBy.includes(scope.viewerKey)) target.readBy.push(scope.viewerKey);
        saveServerDB(db);
      }
    } else if (mode === 'read_all') {
      db.examAlerts.forEach((al) => {
        if (inScope(al) && !al.readBy.includes(scope.viewerKey)) {
          al.readBy.push(scope.viewerKey);
        }
      });
      saveServerDB(db);
    } else if (mode === 'delete_one' && alertId) {
      if (!scope.canManageExams && session.role !== 'owner') {
        res.status(403).json({ error: 'لا تملك صلاحية حذف التنبيهات.' });
        return;
      }
      db.examAlerts = db.examAlerts.filter((al) => !(al.id === alertId && inScope(al)));
      saveServerDB(db);
    } else if (mode === 'clear_all') {
      if (!scope.canManageExams && session.role !== 'owner') {
        res.status(403).json({ error: 'لا تملك صلاحية مسح التنبيهات.' });
        return;
      }
      db.examAlerts = db.examAlerts.filter((al) => !inScope(al));
      saveServerDB(db);
    } else {
      res.status(400).json({ error: 'إجراء غير صالح.' });
      return;
    }

    const alerts = scope.allowedStudentCodes
      ? db.examAlerts.filter((al) => scope.allowedStudentCodes!.has(al.studentCode))
      : db.examAlerts;
    const unreadCount = alerts.filter((al) => !(al.readBy || []).includes(scope.viewerKey)).length;
    res.json({ ok: true, viewerKey: scope.viewerKey, alerts, unreadCount });
  });

  /* ---------- Owner-Only Administrative Actions & Deployment ZIP ---------- */
  app.post('/api/portal/action', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'owner') {
      res.status(403).json({ error: 'هذا الإجراء متاح للدكتور مالك المنصة فقط.' });
      return;
    }

    const db = loadServerDB();
    const action = String(req.body?.action || '');

    if (action === 'load_real' || action === 'load_demo') {
      const fresh = action === 'load_demo' ? seedDemo() : seedReal();
      fresh.owner = db.owner;
      fresh.settings = db.settings;
      saveServerDB(fresh);
      res.json({ ok: true, db: scopeDBForSession(fresh, session, createSessionUrlSigner(session)) });
      return;
    }

    if (action === 'clear_all') {
      const next = normalizeDB({
        ...db,
        ...Object.fromEntries(LISTS.map((k) => [k, []])),
        videoProgress: {}
      });
      saveServerDB(next);
      res.json({ ok: true, db: scopeDBForSession(next, session, createSessionUrlSigner(session)) });
      return;
    }

    if (action === 'import_backup') {
      const backup = req.body?.backup as Partial<PlatformDB> | undefined;
      if (!backup || typeof backup !== 'object' || Array.isArray(backup) || !Array.isArray(backup.students) || !backup.owner || typeof backup.owner !== 'object') {
        res.status(400).json({ error: 'ملف النسخة الاحتياطية غير صالح.' });
        return;
      }
      const next = normalizeDB(backup);
      saveServerDB(next);
      let newToken: string | undefined;
      let activeSession = session;
      if (!sameCode(next.owner.code, session.code)) {
        const refreshed = signToken({ role: 'owner', code: next.owner.code, staffId: 'owner' });
        newToken = refreshed.token;
        activeSession = refreshed.full;
      }
      res.json({ ok: true, newToken, db: scopeDBForSession(next, activeSession, createSessionUrlSigner(activeSession)) });
      return;
    }

    if (action === 'clear_audit') {
      db.audit = [];
      saveServerDB(db);
      res.json({ ok: true, db: scopeDBForSession(db, session, createSessionUrlSigner(session)) });
      return;
    }

    if (action === 'del_audit') {
      const idx = Number(req.body?.idx);
      if (Number.isInteger(idx) && idx >= 0 && idx < db.audit.length) {
        db.audit.splice(idx, 1);
        saveServerDB(db);
      }
      res.json({ ok: true, db: scopeDBForSession(db, session, createSessionUrlSigner(session)) });
      return;
    }

    res.status(400).json({ error: 'إجراء غير معروف.' });
  });

  app.get('/api/owner/export-zip', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.session!.role !== 'owner') {
      res.status(403).json({ error: 'متاح للدكتور مالك المنصة فقط.' });
      return;
    }
    try {
      const buf = buildDeployZipBuffer(__dirname);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="supernova-platform.zip"');
      res.setHeader('Content-Length', String(buf.length));
      res.send(buf);
    } catch (err) {
      console.error('[SuperNova ZIP]', err);
      res.status(500).json({ error: 'تعذّر تجهيز ملف الـ ZIP حاليًا.' });
    }
  });

  app.get(['/supernova-site.zip', '/api/download-zip'], requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.session!.role !== 'owner') {
      res.status(403).json({ error: 'متاح للدكتور مالك المنصة فقط.' });
      return;
    }
    try {
      const buf = buildDeployZipBuffer(__dirname);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="supernova-site.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(buf.length));
      res.send(buf);
    } catch (err) {
      console.error('[SuperNova Site ZIP]', err);
      res.status(500).json({ error: 'تعذّر تجهيز ملف الـ ZIP حاليًا.' });
    }
  });

  /* ---------- Timed Polls, Group Transfer Requests & Parent-Doctor Messaging ---------- */
  app.post('/api/polls/vote', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'student') {
      res.status(403).json({ error: 'التصويت متاح للطلاب فقط.' });
      return;
    }
    const pollId = String(req.body?.pollId || '').trim();
    const optionId = String(req.body?.optionId || '').trim();
    const db = loadServerDB();
    const me = db.students.find((s) => s.code === Number(session.code) && s.active !== false);
    if (!me) {
      res.status(401).json({ error: 'حساب الطالب غير نشط.' });
      return;
    }
    const poll = (db.polls || []).find(
      (p) => p.id === pollId && (!p.groupIds.length || p.groupIds.includes(me.groupId))
    );
    if (!poll) {
      res.status(404).json({ error: 'الاستطلاع غير موجود أو غير متاح لمجموعتك.' });
      return;
    }
    if (Date.now() >= Date.parse(poll.expiresAt)) {
      res.status(400).json({ error: 'انتهى وقت هذا الاستطلاع.' });
      return;
    }
    if (!poll.options.some((o) => o.id === optionId)) {
      res.status(400).json({ error: 'الخيار المحدد غير صالح.' });
      return;
    }
    poll.votes[String(me.code)] = optionId;
    saveServerDB(db);
    res.json({
      ok: true,
      db: scopeDBForSession(db, session, createSessionUrlSigner(session))
    });
  });

  app.post('/api/transfers/request', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'student') {
      res.status(403).json({ error: 'تقديم طلب النقل متاح للطلاب فقط.' });
      return;
    }
    const toGroupId = String(req.body?.toGroupId || '').trim();
    const reason = String(req.body?.reason || '').trim().slice(0, 400);
    if (!toGroupId || !reason) {
      res.status(400).json({ error: 'اختر المجموعة المطلوبة واكتب سبب النقل.' });
      return;
    }
    const db = loadServerDB();
    const me = db.students.find((s) => s.code === Number(session.code) && s.active !== false);
    if (!me) {
      res.status(401).json({ error: 'حساب الطالب غير نشط.' });
      return;
    }
    if (me.groupId === toGroupId) {
      res.status(400).json({ error: 'أنت مسجل بالفعل في هذه المجموعة.' });
      return;
    }
    const targetGrp = db.groups.find((g) => g.id === toGroupId);
    if (!targetGrp) {
      res.status(404).json({ error: 'المجموعة المطلوبة غير متوفرة.' });
      return;
    }
    const hasPending = (db.transferRequests || []).some(
      (tr) => tr.studentCode === me.code && tr.status === 'pending'
    );
    if (hasPending) {
      res.status(400).json({ error: 'لديك طلب نقل قيد المراجعة حاليًا — انتظر رد الدكتور.' });
      return;
    }
    const fromGrp = db.groups.find((g) => g.id === me.groupId);
    db.transferRequests.unshift({
      id: uid('tr'),
      studentCode: me.code,
      studentName: me.name,
      fromGroupId: me.groupId,
      toGroupId,
      reason,
      status: 'pending',
      staffNote: '',
      createdAt: new Date().toISOString()
    });
    publishFeedEvents(db, [
      {
        cat: 'transfers',
        audience: 'staff',
        title: `طلب نقل مجموعة من ${me.name}`,
        body: `من ${fromGrp?.name || 'مجموعة حالية'} إلى ${targetGrp.name} — السبب: ${reason.slice(0, 120)}`,
        groupIds: [me.groupId, toGroupId],
        studentCode: me.code
      }
    ]);
    saveServerDB(db);
    res.json({
      ok: true,
      db: scopeDBForSession(db, session, createSessionUrlSigner(session))
    });
  });

  app.post('/api/transfers/resolve', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'owner' && session.role !== 'teacher' && session.role !== 'supervisor') {
      res.status(403).json({ error: 'غير مصرح بالبت في طلبات النقل.' });
      return;
    }
    const reqId = String(req.body?.id || req.body?.requestId || '').trim();
    const status = req.body?.status === 'approved' ? 'approved' : req.body?.status === 'rejected' ? 'rejected' : null;
    const staffNote = String(req.body?.staffNote || '').trim().slice(0, 300);
    if (!reqId || !status) {
      res.status(400).json({ error: 'بيانات القرار غير صالحة.' });
      return;
    }
    const db = loadServerDB();
    if (session.role !== 'owner') {
      const member = db.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
      if (!member || (!member.perms.includes('students') && !member.perms.includes('groups'))) {
        res.status(403).json({ error: 'ليس لديك صلاحية البت في طلبات النقل.' });
        return;
      }
    }
    const tr = (db.transferRequests || []).find((x) => x.id === reqId);
    if (!tr || tr.status !== 'pending') {
      res.status(404).json({ error: 'الطلب غير موجود أو تم البت فيه مسبقًا.' });
      return;
    }
    const scope = resolveViewerScope(db, session);
    if (
      scope?.allowedStudentCodes &&
      !scope.allowedStudentCodes.has(tr.studentCode) &&
      !scope.allowedGrpIds?.has(tr.toGroupId)
    ) {
      res.status(403).json({ error: 'هذا الطالب خارج نطاق مجموعاتك.' });
      return;
    }
    const st = db.students.find((s) => s.code === tr.studentCode);
    const toGrp = db.groups.find((g) => g.id === tr.toGroupId);
    if (status === 'approved' && (!st || !toGrp)) {
      res.status(404).json({ error: 'الطالب أو المجموعة المستهدفة غير موجودة.' });
      return;
    }
    tr.status = status;
    tr.staffNote = staffNote;
    tr.resolvedAt = new Date().toISOString();
    if (status === 'approved' && st && toGrp) {
      st.groupId = toGrp.id;
      publishFeedEvents(db, [
        {
          cat: 'transfers',
          audience: 'student',
          title: 'تمت الموافقة على طلب نقلك',
          body: `تم نقلك رسميًا إلى ${toGrp.name} (${toGrp.grade} · ${toGrp.track}).`,
          studentCode: st.code,
          refId: tr.id
        },
        {
          cat: 'transfers',
          audience: 'parent',
          title: 'تحديث مجموعة الطالب',
          body: `تم نقل ${st.name} إلى ${toGrp.name} بناءً على طلب النقل وموافقة الدكتور.`,
          studentCode: st.code,
          refId: tr.id
        }
      ]);
    } else if (st) {
      publishFeedEvents(db, [
        {
          cat: 'transfers',
          audience: 'student',
          title: 'تحديث طلب النقل',
          body: staffNote ? `تعذّر قبول طلب النقل: ${staffNote}` : 'لم تتم الموافقة على طلب النقل حاليًا.',
          studentCode: st.code,
          refId: tr.id
        }
      ]);
    }
    saveServerDB(db);
    res.json({
      ok: true,
      db: scopeDBForSession(db, session, createSessionUrlSigner(session))
    });
  });

  app.post('/api/parent-messages', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const text = String(req.body?.text || '').trim().slice(0, 1000);
    if (!text) {
      res.status(400).json({ error: 'اكتب نص الرسالة أولًا.' });
      return;
    }
    const db = loadServerDB();

    if (session.role === 'parent') {
      const me = db.students.find((s) => s.code === Number(session.code) && s.active !== false);
      if (!me) {
        res.status(401).json({ error: 'حساب ولي الأمر غير نشط.' });
        return;
      }
      db.parentMessages.push({
        id: uid('pm'),
        studentCode: me.code,
        sender: 'parent',
        senderName: `ولي أمر ${me.name}`,
        text,
        at: new Date().toISOString(),
        readByStaff: false,
        readByParent: true
      });
      publishFeedEvents(db, [
        {
          cat: 'messages',
          audience: 'staff',
          title: `رسالة من ولي أمر ${me.name}`,
          body: text.slice(0, 140),
          groupIds: [me.groupId],
          studentCode: me.code
        }
      ]);
      saveServerDB(db);
      res.json({
        ok: true,
        db: scopeDBForSession(db, session, createSessionUrlSigner(session))
      });
      return;
    }

    if (session.role === 'owner' || session.role === 'teacher' || session.role === 'supervisor') {
      const studentCode = Number(req.body?.studentCode);
      if (!Number.isInteger(studentCode) || studentCode <= 0) {
        res.status(400).json({ error: 'حدد الطالب المطلوب الرد على ولي أمره.' });
        return;
      }
      let senderName = db.owner.name || 'د. سيد مجدي';
      if (session.role !== 'owner') {
        const member = db.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
        if (!member || !member.perms.includes('reports')) {
          res.status(403).json({ error: 'ليس لديك صلاحية الرد على رسائل أولياء الأمور.' });
          return;
        }
        senderName = member.name;
      }
      const scope = resolveViewerScope(db, session);
      if (scope?.allowedStudentCodes && !scope.allowedStudentCodes.has(studentCode)) {
        res.status(403).json({ error: 'هذا الطالب خارج نطاق صلاحياتك.' });
        return;
      }
      const st = db.students.find((s) => s.code === studentCode);
      if (!st) {
        res.status(404).json({ error: 'الطالب غير موجود.' });
        return;
      }
      db.parentMessages.forEach((pm) => {
        if (pm.studentCode === studentCode && pm.sender === 'parent') pm.readByStaff = true;
      });
      db.parentMessages.push({
        id: uid('pm'),
        studentCode,
        sender: 'doctor',
        senderName,
        text,
        at: new Date().toISOString(),
        readByStaff: true,
        readByParent: false
      });
      publishFeedEvents(db, [
        {
          cat: 'messages',
          audience: 'parent',
          title: `رد جديد من ${senderName}`,
          body: text.slice(0, 140),
          studentCode
        }
      ]);
      saveServerDB(db);
      res.json({
        ok: true,
        db: scopeDBForSession(db, session, createSessionUrlSigner(session))
      });
      return;
    }

    res.status(403).json({ error: 'غير مسموح بهذه العملية.' });
  });

  /* ---------- Built-in Lecture Video Hosting & HTTP Range Streaming ---------- */
  app.post('/api/lectures/upload-video', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    if (session.role !== 'owner') {
      const db = loadServerDB();
      const member = db.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
      if (!member || !(member.perms || []).includes('lectures')) {
        res.status(403).json({ error: 'غير مسموح برفع الفيديوهات إلا لصاحب المنصة أو من لديه صلاحية المحاضرات.' });
        return;
      }
    }

    const rawHeaderName = String(req.headers['x-file-name'] || 'lecture.mp4');
    const decodedName = (() => {
      try {
        return decodeURIComponent(rawHeaderName);
      } catch {
        return rawHeaderName;
      }
    })();
    const extRaw = path.extname(decodedName).toLowerCase();
    const ext = VIDEO_MIME[extRaw] ? extRaw : '.mp4';

    if (!fs.existsSync(VIDEO_DIR)) {
      fs.mkdirSync(VIDEO_DIR, { recursive: true });
    }
    const filename = `vid_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}${ext}`;
    const destPath = path.join(VIDEO_DIR, filename);

    let totalBytes = 0;
    let finished = false;
    const outStream = fs.createWriteStream(destPath);

    const cleanup = () => {
      outStream.destroy();
      fs.promises.unlink(destPath).catch(() => {});
    };

    req.on('data', (chunk: Buffer) => {
      if (finished) return;
      totalBytes += chunk.length;
      if (totalBytes > VIDEO_MAX_BYTES) {
        finished = true;
        cleanup();
        res.status(413).json({ error: 'حجم الفيديو يتجاوز الحد المسموح (600 ميجابايت).' });
        req.destroy();
      }
    });

    req.on('aborted', () => {
      if (!finished) {
        finished = true;
        cleanup();
      }
    });

    outStream.on('error', () => {
      if (!finished) {
        finished = true;
        cleanup();
        if (!res.headersSent) res.status(500).json({ error: 'تعذر حفظ ملف الفيديو على الخادم.' });
      }
    });

    outStream.on('finish', () => {
      if (finished) return;
      finished = true;
      if (totalBytes === 0) {
        fs.promises.unlink(destPath).catch(() => {});
        res.status(400).json({ error: 'ملف الفيديو فارغ.' });
        return;
      }
      res.json({
        ok: true,
        url: `/api/videos/${filename}`,
        filename,
        size: totalBytes
      });
    });

    req.pipe(outStream);
  });

  app.get('/api/videos/:file', (req: Request, res: Response) => {
    const file = path.basename(String(req.params.file || ''));
    if (!SAFE_VIDEO_NAME.test(file)) {
      res.status(400).end();
      return;
    }
    const mt = typeof req.query.mt === 'string' ? req.query.mt : '';
    const bearer = extractBearer(req);
    const sess = (mt ? verifyMediaToken(mt, file) : null) || (bearer ? verifyToken(bearer) : null);
    if (!sess) {
      res.status(401).json({ error: 'مطلوب تصريح تشغيل صالح للفيديو.' });
      return;
    }
    const db = loadServerDB();
    if (!isSessionValidOnServer(db, sess)) {
      res.status(401).json({ error: 'انتهت صلاحية تصريح الفيديو.' });
      return;
    }
    const expectedPath = `/api/videos/${file}`;
    if (sess.role !== 'owner') {
      const scope = resolveViewerScope(db, sess);
      if (!scope) {
        res.status(403).end();
        return;
      }
      const allowed = db.lectures.some((l) => {
        if (stripMediaTokenFromUrl(l.videoUrl) !== expectedPath) return false;
        if (!l.groupIds.length) return true;
        return l.groupIds.some((gid) => scope.allowedGrpIds?.has(gid));
      });
      if (!allowed) {
        res.status(403).json({ error: 'غير مصرح بمشاهدة هذا الفيديو.' });
        return;
      }
    }
    const filePath = path.join(VIDEO_DIR, file);
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const ext = path.extname(file).toLowerCase();
    const mime = VIDEO_MIME[ext] || 'video/mp4';

    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
      if (isNaN(start) || isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(filePath).pipe(res);
  });

  // Avoid unused import warnings
  void toEn;

  const distDir = path.join(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const isTsxDev =
    process.env.npm_lifecycle_event === 'dev' ||
    process.argv.some((a) => a.includes('tsx'));
  const useViteDev =
    process.env.NODE_ENV !== 'production' && (isTsxDev || !fs.existsSync(distIndex));

  let servedWithVite = false;
  if (useViteDev) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa'
      });
      app.use(vite.middlewares);
      servedWithVite = true;
    } catch (err) {
      console.warn('[SuperNova] Vite dev middleware unavailable, falling back to dist/:', err);
    }
  }

  if (!servedWithVite) {
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith(`${path.sep}sw.js`)) {
            res.setHeader('Cache-Control', 'no-store, must-revalidate');
          }
        }
      })
    );
    app.use((_req: Request, res: Response) => {
      if (fs.existsSync(distIndex)) {
        res.setHeader('Cache-Control', 'no-store, must-revalidate');
        res.sendFile(distIndex);
      } else {
        res.status(503).send('Build output missing. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Super Nova server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
