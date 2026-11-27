import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// On hosts with a persistent disk, set DATA_DIR to its mount path (for example /var/data).
export const DATA_DIR = process.env.DATA_DIR?.trim() || path.join(__dirname, '.data');
export const DB_FILE = path.join(DATA_DIR, 'supernova-db.json');

export interface BannerConfig {
  title: string;
  sub: string;
  img: string;
}

export interface SupportLinkItem {
  id: string;
  label: string;
  url: string;
}

export interface SettingsConfig {
  studentBanner: BannerConfig;
  teacherBanner: BannerConfig;
  supportWa: string;
  supportText: string;
  supportLinks: SupportLinkItem[];
  aiEndpoint: string;
  grace: number;
}

export interface StaffMember {
  id: string;
  code: string;
  name: string;
  role: 'supervisor' | 'teacher';
  subject: string;
  groups: string[];
  perms: string[];
}

export interface GroupItem {
  id: string;
  name: string;
  grade: string;
  track: string;
  days: string[];
  time: string;
  fee: number;
  day?: string;
}

export interface StudentItem {
  code: number;
  name: string;
  groupId: string;
  phone: string;
  parentPhone: string;
  parentCode: number;
  barcodeId?: string;
  payments: Record<string, boolean>;
  notes: string;
  active: boolean;
  createdAt: string;
}

export type QuestionLevel = 'level1' | 'level2' | 'legend';

export interface QuestionItem {
  q: string;
  choices: string[];
  answer: number;
  points: number;
  level?: QuestionLevel;
  explain?: string;
}

export interface LectureItem {
  id: string;
  title: string;
  subject: string;
  groupIds: string[];
  videoUrl: string;
  desc: string;
  support: string;
  links: { title: string; url: string }[];
  questions: QuestionItem[];
  createdBy: string | number;
  createdAt: string;
}

export interface HomeworkItem {
  id: string;
  title: string;
  desc: string;
  link: string;
  groupIds: string[];
  due: string;
  subject: string;
  createdBy: string | number;
  createdAt: string;
}

export interface SubmissionItem {
  id: string;
  hwId: string;
  studentCode: number;
  note: string;
  at: string;
  grade: string;
}

export interface ExamItem {
  id: string;
  title: string;
  subject: string;
  groupIds: string[];
  duration: number;
  open: boolean;
  showAnswers: boolean;
  instantFeedback?: boolean;
  allowRetake?: boolean;
  protect?: boolean;
  createdBy: string | number;
  createdAt: string;
  questions: QuestionItem[];
}

export interface AttemptItem {
  id: string;
  examId: string;
  studentCode: number;
  startedAt: number;
  finishedAt: number | null;
  answers: (number | null)[];
  score: number;
  max: number;
  leaves: number;
  closedByWarnings?: boolean;
  retakes?: number;
}

export interface ExamAlertItem {
  id: string;
  examId: string;
  examTitle: string;
  studentCode: number;
  studentName: string;
  groupId: string;
  warningNo: 1 | 2 | 3;
  closed: boolean;
  reason: string;
  at: string;
  readBy: string[];
}

export interface ExamRankedEntry {
  studentCode: number;
  rank: number;
  tied: boolean;
  score: number;
  max: number;
  pct: number;
  correctCount: number;
  wrongCount: number;
  finishedAt: number;
  leaves: number;
  closedByWarnings: boolean;
  retakes: number;
}

export interface GradeItem {
  id: string;
  studentCode: number;
  title: string;
  subject: string;
  score: number;
  max: number;
  date: string;
  source: string;
  examId?: string;
}

export interface SessionItem {
  id: string;
  groupId: string;
  date: string;
  start: string;
  token: string;
  code6: string;
  open: boolean;
  createdBy: string | number | null;
  createdAt: string;
}

export interface AttendanceItem {
  id: string;
  studentCode: number;
  groupId: string;
  date: string;
  status: 'present' | 'late' | 'absent';
  time: string;
  lateMin: number;
  method: string;
  sessionId: string | null;
}

export interface NoteItem {
  id: string;
  studentCode: number;
  kind: string;
  title: string;
  text: string;
  at: string;
  weekKey?: string;
}

export interface AuditItem {
  id: string;
  staffId: string;
  staffName: string;
  role: string;
  action: string;
  at: string;
}

export type FeedCategory =
  | 'lectures'
  | 'homework'
  | 'exams'
  | 'grades'
  | 'attendance'
  | 'warnings'
  | 'reports'
  | 'transfers'
  | 'polls'
  | 'messages';

export interface FeedEventItem {
  id: string;
  cat: FeedCategory;
  audience: 'student' | 'parent' | 'staff';
  title: string;
  body: string;
  groupIds?: string[];
  studentCode?: number;
  refId?: string;
  at: string;
  readBy: string[];
}

export interface VideoProgressItem {
  time: number;
  duration: number;
  updatedAt: string;
}

export type KnowledgeCardKind = 'law' | 'summary' | 'flashcard';

export interface KnowledgeCard {
  id: string;
  title: string;
  subject: string;
  unit: string;
  kind: KnowledgeCardKind;
  formula: string;
  content: string;
  groupIds: string[];
  createdBy: string | number;
  createdAt: string;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface PollItem {
  id: string;
  question: string;
  options: PollOption[];
  groupIds: string[];
  votes: Record<string, string>;
  createdAt: string;
  expiresAt: string;
  createdBy: string | number;
}

export type GroupTransferStatus = 'pending' | 'approved' | 'rejected';

export interface GroupTransferRequest {
  id: string;
  studentCode: number;
  studentName: string;
  fromGroupId: string;
  toGroupId: string;
  reason: string;
  status: GroupTransferStatus;
  staffNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface ParentMessage {
  id: string;
  studentCode: number;
  sender: 'parent' | 'doctor';
  senderName: string;
  text: string;
  at: string;
  readByStaff?: boolean;
  readByParent?: boolean;
}

export interface PlatformDB {
  v: number;
  settings: SettingsConfig;
  owner: { code: string; name: string };
  staff: StaffMember[];
  groups: GroupItem[];
  students: StudentItem[];
  lectures: LectureItem[];
  homework: HomeworkItem[];
  submissions: SubmissionItem[];
  exams: ExamItem[];
  attempts: AttemptItem[];
  grades: GradeItem[];
  sessions: SessionItem[];
  attendance: AttendanceItem[];
  notes: NoteItem[];
  audit: AuditItem[];
  examAlerts: ExamAlertItem[];
  feedEvents: FeedEventItem[];
  knowledgeCards: KnowledgeCard[];
  polls: PollItem[];
  transferRequests: GroupTransferRequest[];
  parentMessages: ParentMessage[];
  videoProgress?: Record<string, Record<string, VideoProgressItem>>;
}

export type PortalRole = 'student' | 'parent' | 'supervisor' | 'teacher' | 'owner';

export interface SessionPayload {
  role: PortalRole;
  code: string | number;
  staffId?: string;
  iat: number;
  exp: number;
}

export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const SUP_DEFAULT = ['students', 'register', 'fees', 'attendance', 'lectures', 'homework', 'exams'];
export const LISTS: (keyof PlatformDB)[] = [
  'staff', 'groups', 'students', 'lectures', 'homework',
  'submissions', 'exams', 'attempts', 'grades', 'sessions',
  'attendance', 'notes', 'audit', 'examAlerts', 'feedEvents',
  'knowledgeCards', 'polls', 'transferRequests', 'parentMessages'
];

export const toEn = (s: unknown): string =>
  String(s ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

export const digits = (s: unknown): string => toEn(s).replace(/\D/g, '');
export const normStaff = (s: unknown): string => toEn(s).replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
export const sameCode = (a: unknown, b: unknown): boolean => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
export const pad = (n: number): string => String(n).padStart(2, '0');
export const iso = (d: Date): string => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const hm = (d: Date): string => pad(d.getHours()) + ':' + pad(d.getMinutes());
export const uid = (p: string): string => p + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-4);
export const r0 = (n: number): number => Math.round(n);
export const addDays = (d: Date, n: number): Date => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const toDate = (s: string): Date => new Date(s + 'T12:00:00');
export const fmtD = (s: string): string => toDate(s).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtDs = (s: string): string => toDate(s).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' });
export const fmtT = (t: string): string => {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  return ((h % 12) || 12) + ':' + pad(m || 0) + ' ' + (h < 12 ? 'ص' : 'م');
};
export const satOff = (d: string): number => (DAYS.indexOf(d) + 1) % 7;
export const weekStart = (d: Date): Date => {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 1) % 7));
  return x;
};

const defaultOwnerCode = (): string => {
  const configured = normStaff(process.env.DOCTOR_CODE);
  if (configured.length >= 8) return configured;
  const codeFile = path.join(DATA_DIR, '.initial-doctor-code');
  try {
    const saved = normStaff(fs.readFileSync(codeFile, 'utf-8'));
    if (saved.length >= 8) return saved;
  } catch { /* first boot */ }
  const generated = 'SN' + crypto.randomBytes(5).toString('hex').toUpperCase();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(codeFile, generated, { encoding: 'utf-8', mode: 0o600, flag: 'wx' });
    console.warn(`[SuperNova] Initial doctor access code: ${generated}. Save it securely; it is also stored in ${codeFile}.`);
  } catch {
    // The database will still be initialized; production must use a persistent DATA_DIR.
  }
  return generated;
};

const safeServerLink = (u: string): string => {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^(https?:\/\/|tel:|mailto:)/i.test(s)) return s;
  if (/^\+?[0-9\s()-]{7,20}$/.test(s)) {
    let p = digits(s);
    if (p.startsWith('00')) p = p.slice(2);
    else if (p.startsWith('0')) p = '2' + p;
    return p ? 'https://wa.me/' + p : '';
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return 'https://' + s;
  return '';
};

export const DEF_SUPPORT_LINKS = (): SupportLinkItem[] => [
  { id: 'lnk_yt', label: 'قناة اليوتيوب — د. سيد مجدي', url: 'https://youtube.com/@drsayedmagdy?si=Ru30OD5GgnzJ4lxB' },
  { id: 'lnk_wa', label: 'واتساب الدعم والتواصل (+20 11 29787890)', url: 'https://wa.me/201129787890' }
];

export const defSettings = (): SettingsConfig => ({
  studentBanner: {
    title: 'THE SUPERNOVA — الفيزياء معانا مش صعبة أبداً',
    sub: 'د. سيد مجدي · فيزياء ثانوية عامة — ذاكر بذكاء، تابع تقدمك، ونافس على لوحة الشرف.',
    img: '/assets/aistudio/1794942934367_f748844b.jpg'
  },
  teacherBanner: {
    title: 'منصة Super Nova — إدارة التعليم باحترافية',
    sub: 'كل أدوات إدارة الطلاب، الحضور بالـ QR، الامتحانات، وتقارير أولياء الأمور في مكان واحد.',
    img: ''
  },
  supportWa: '201129787890',
  supportText: 'يسعدنا استقبال استفساراتك في منصة Super Nova',
  supportLinks: DEF_SUPPORT_LINKS(),
  aiEndpoint: '',
  grace: 10
});

const fullDay = (d: string): string => {
  const t = String(d || '').trim();
  return DAYS.find((x) => x === t || x === 'ال' + t) || t;
};

const BANNED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const safeIdStr = (s: unknown, fallback = ''): string => {
  const clean = String(s ?? '').replace(/['"<>\\`\r\n]/g, '').trim();
  return clean || fallback;
};
const safeServerAiEndpoint = (u: unknown): string => {
  const s = String(u ?? '').trim();
  if (!s) return '';
  if (/^https:\/\/[a-z0-9.-]+/i.test(s)) return s;
  return '';
};
const safeBannerImg = (u: unknown): string => {
  const s = String(u ?? '').trim();
  if (!s) return '';
  if (/^(\/assets\/|https?:\/\/|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i.test(s)) return s;
  return '';
};
export const stripMediaTokenFromUrl = (u: string): string =>
  String(u || '').trim().replace(/^(\/api\/videos\/[a-zA-Z0-9._-]+)\?.*$/i, '$1');

function sanitizeVideoProgress(raw: unknown): Record<string, Record<string, VideoProgressItem>> {
  const out: Record<string, Record<string, VideoProgressItem>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let totalEntries = 0;
  for (const stuKey of Object.keys(raw as Record<string, unknown>)) {
    if (BANNED_KEYS.has(stuKey) || !/^\d{1,12}$/.test(stuKey)) continue;
    const stuVal = (raw as Record<string, unknown>)[stuKey];
    if (!stuVal || typeof stuVal !== 'object' || Array.isArray(stuVal)) continue;
    const lecMap: Record<string, VideoProgressItem> = {};
    for (const lecKey of Object.keys(stuVal as Record<string, unknown>)) {
      if (BANNED_KEYS.has(lecKey) || !/^[a-zA-Z0-9_-]{1,64}$/.test(lecKey)) continue;
      const item = (stuVal as Record<string, unknown>)[lecKey] as Partial<VideoProgressItem> | null;
      if (!item || typeof item !== 'object') continue;
      const t = Number(item.time);
      const d = Number(item.duration);
      if (!Number.isFinite(t) || t < 0) continue;
      const duration = Number.isFinite(d) && d >= 0 ? Math.min(172800, Math.round(d * 10) / 10) : 0;
      const maxTime = duration > 0 ? Math.max(duration, 172800) : 172800;
      const time = Math.min(maxTime, Math.round(t * 10) / 10);
      const rawAt = String(item.updatedAt || '');
      const parsedAt = Date.parse(rawAt);
      const updatedAt = Number.isFinite(parsedAt) ? new Date(parsedAt).toISOString() : new Date().toISOString();
      lecMap[lecKey] = { time, duration, updatedAt };
      totalEntries++;
      if (totalEntries >= 5000) break;
    }
    if (Object.keys(lecMap).length) out[stuKey] = lecMap;
    if (totalEntries >= 5000) break;
  }
  return out;
}

const safeServerVideoUrl = (u: unknown): string => {
  const s = stripMediaTokenFromUrl(String(u ?? '').trim());
  if (!s) return '';
  if (/^\/api\/videos\/[a-zA-Z0-9._-]+$/i.test(s)) return s;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
  return '';
};

const DEF_KNOWLEDGE_CARDS = (): KnowledgeCard[] => {
  const now = new Date().toISOString();
  return [
    {
      id: 'kc_ohm_closed',
      title: 'قانون أوم للدائرة المغلقة',
      subject: 'الفيزياء',
      unit: 'التيار الكهربي وقانون أوم',
      kind: 'law',
      formula: 'I = V_B / (R_ext + r)   |   V = V_B - I · r',
      content: 'يحسب شدة التيار الكلي في الدائرة عند وجود مقاومة داخلية r للمصدر. عند فتح الدائرة (I = 0) يتساوى فرق الجهد بين قطبي البطارية مع القوة الدافعة الكهربية V_B.',
      groupIds: [],
      createdBy: 'owner',
      createdAt: now
    },
    {
      id: 'kc_wire_reshape',
      title: 'المقاومة النوعية وإعادة تشكيل السلك',
      subject: 'الفيزياء',
      unit: 'التيار الكهربي وقانون أوم',
      kind: 'law',
      formula: 'R = ρ_e · (L / A)   |   R₁ / R₂ = (L₁ / L₂)² = (A₂ / A₁)² = (r₂ / r₁)⁴',
      content: 'المقاومة النوعية ρ_e والتوصيلية σ = 1/ρ_e خاصيتان مميزتان للمادة وتتوقفان على نوع المادة ودرجة الحرارة فقط. عند سحب سلك بانتظام يظل الحجم ثابتًا.',
      groupIds: [],
      createdBy: 'owner',
      createdAt: now
    },
    {
      id: 'kc_kirchhoff',
      title: 'قانونا كيرشوف للشبكات الكهربية',
      subject: 'الفيزياء',
      unit: 'تطبيقات الدوائر',
      kind: 'summary',
      formula: 'الأول: Σ I_in = Σ I_out   |   الثاني: Σ V_B = Σ (I · R)',
      content: 'الأول يعبر عن قانون حفظ الشحنة عند نقطة التفرع، والثاني يعبر عن حفظ الطاقة في أي مسار مغلق. حافظ على فرض اتجاه موحد للمسار والإشارات.',
      groupIds: [],
      createdBy: 'owner',
      createdAt: now
    },
    {
      id: 'kc_power_cmp',
      title: 'مقارنة إضاءة المصابيح في التوالي والتوازي',
      subject: 'الفيزياء',
      unit: 'القدرة الكهربية',
      kind: 'flashcard',
      formula: 'توالي: P_w = I² · R   |   توازي: P_w = V² / R',
      content: 'سؤال مراجعة سريع: في التوصيل على التوالي (ثبوت التيار) المصباح الأكبر مقاومة يكون أكثر إضاءة، بينما في التوازي (ثبوت الجهد) الأقل مقاومة هو الأكثر إضاءة.',
      groupIds: [],
      createdBy: 'owner',
      createdAt: now
    },
    {
      id: 'kc_mag_fields',
      title: 'كثافة الفيض المغناطيسي للملفات والسلك',
      subject: 'الفيزياء',
      unit: 'التأثير المغناطيسي',
      kind: 'law',
      formula: 'سلك: B = μI/(2πd)  ·  دائري: B = μNI/(2r)  ·  لولبي: B = μNI/L',
      content: 'مقارنة سريعة لأهم ثلاث صيغ في المغناطيسية. تذكّر أن B عند محور الملف اللولبي تعتمد على عدد اللفات لوحدة الأطوال (n = N/L).',
      groupIds: [],
      createdBy: 'owner',
      createdAt: now
    },
    {
      id: 'kc_faraday_ac',
      title: 'قانون فاراداي والدينامو والمحول المثالي',
      subject: 'الفيزياء',
      unit: 'الحث الكهرومغناطيسي',
      kind: 'flashcard',
      formula: 'emf = -N(ΔΦ_m/Δt)   |   V_s/V_p = N_s/N_p = I_p/I_s',
      content: 'تذكّر: الإشارة السالبة في قانون فاراداي تعبّر عن قاعدة لنز، والقيمة الفعالة للتيار المتردد تساوي 0.707 من القيمة العظمى، والمحول لا يعمل بالتيار المستمر.',
      groupIds: [],
      createdBy: 'owner',
      createdAt: now
    }
  ];
};

export function normalizeDB(db: Partial<PlatformDB>): PlatformDB {
  const raw = (db && typeof db === 'object' ? db : {}) as Partial<PlatformDB>;
  const res = structuredClone(raw) as PlatformDB;
  LISTS.forEach((k) => {
    if (!Array.isArray(res[k])) (res as unknown as Record<string, unknown>)[k] = [];
  });
  res.v = 4;
  const hasLinksProp = !!(res.settings && Array.isArray(res.settings.supportLinks));
  const rawSettings = res.settings && typeof res.settings === 'object' && !Array.isArray(res.settings) ? res.settings : {};
  res.settings = Object.assign(defSettings(), rawSettings);
  res.settings.aiEndpoint = safeServerAiEndpoint(res.settings.aiEndpoint);
  if (!hasLinksProp) {
    res.settings.supportLinks = DEF_SUPPORT_LINKS();
    if (!res.settings.supportWa) res.settings.supportWa = '201129787890';
  } else {
    res.settings.supportLinks = res.settings.supportLinks
      .map((x) => ({
        id: safeIdStr(x?.id, uid('lnk')),
        label: String(x?.label || '').trim(),
        url: safeServerLink(String(x?.url || ''))
      }))
      .filter((x) => !!x.url)
      .slice(0, 30);
  }
  (['studentBanner', 'teacherBanner'] as const).forEach((k) => {
    res.settings[k] = Object.assign(defSettings()[k], res.settings[k]);
    res.settings[k].img = safeBannerImg(res.settings[k].img);
  });
  res.owner = Object.assign({ code: defaultOwnerCode(), name: 'د. سيد مجدي' }, res.owner || {});
  res.owner.code = String(res.owner.code || defaultOwnerCode());
  res.groups.forEach((g) => {
    g.id = safeIdStr(g.id, uid('g'));
    if (!Array.isArray(g.days)) g.days = g.day ? String(g.day).split(/\s*[-–,،]\s*/).filter(Boolean) : [];
    g.days = g.days.map(fullDay);
    delete g.day;
    g.fee = Number(g.fee) || 0;
    g.time = g.time || '';
  });
  res.students.forEach((s) => {
    if (s.active === undefined) s.active = true;
    const cleanPay: Record<string, boolean> = {};
    if (s.payments && typeof s.payments === 'object') {
      for (const pk of Object.keys(s.payments)) {
        if (!BANNED_KEYS.has(pk) && /^\d{4}-\d{2}$/.test(pk)) {
          cleanPay[pk] = !!s.payments[pk];
        }
      }
    }
    s.payments = cleanPay;
    s.code = Number(s.code);
    s.parentCode = Number(s.parentCode);
  });
  res.staff.forEach((m) => {
    m.id = safeIdStr(m.id, uid('st'));
    m.code = String(m.code);
    m.perms = Array.isArray(m.perms) ? m.perms.map(String) : [];
    m.groups = Array.isArray(m.groups) ? m.groups.map((gid) => safeIdStr(gid)) : [];
  });
  res.lectures.forEach((l) => {
    l.id = safeIdStr(l.id, uid('l'));
    l.videoUrl = safeServerVideoUrl(l.videoUrl);
    l.links = (Array.isArray(l.links) ? l.links : [])
      .map((k) => ({ title: String(k?.title || 'رابط').slice(0, 80), url: safeServerLink(String(k?.url || '')) }))
      .filter((k) => !!k.url);
    l.groupIds = Array.isArray(l.groupIds) ? l.groupIds.map((gid) => safeIdStr(gid)).filter(Boolean) : [];
  });
  res.homework.forEach((h) => {
    h.id = safeIdStr(h.id, uid('h'));
    h.link = safeServerLink(String(h.link || ''));
    h.groupIds = Array.isArray(h.groupIds) ? h.groupIds.map((gid) => safeIdStr(gid)).filter(Boolean) : [];
  });
  const normLevel = (lvl: unknown): QuestionLevel =>
    lvl === 'level2' || lvl === 'legend' ? lvl : 'level1';
  res.exams.forEach((e) => {
    e.id = safeIdStr(e.id, uid('e'));
    e.groupIds = Array.isArray(e.groupIds) ? e.groupIds.map((gid) => safeIdStr(gid)).filter(Boolean) : [];
    if (e.instantFeedback === undefined) e.instantFeedback = true;
    if (e.allowRetake === undefined) e.allowRetake = true;
    e.protect = false;
    e.questions = (Array.isArray(e.questions) ? e.questions : []).map((q) => ({
      ...q,
      q: String(q?.q || ''),
      choices: Array.isArray(q?.choices) ? q.choices.map(String) : [],
      answer: Number.isInteger(q?.answer) ? q.answer : Number(q?.answer) || 0,
      points: Number(q?.points) || 1,
      level: normLevel(q?.level),
      explain: String(q?.explain || '').trim()
    }));
  });
  res.attempts.forEach((a) => {
    a.id = safeIdStr(a.id, uid('at'));
    a.leaves = Math.max(0, Number(a.leaves) || 0);
    if (!a.finishedAt && a.leaves >= 3) a.leaves = 0;
  });
  res.examAlerts = (res.examAlerts || [])
    .filter((al) => al && al.id && al.examId)
    .map((al) => ({
      id: safeIdStr(al.id, uid('ea')),
      examId: safeIdStr(al.examId),
      examTitle: String(al.examTitle || ''),
      studentCode: Number(al.studentCode) || 0,
      studentName: String(al.studentName || ''),
      groupId: safeIdStr(al.groupId),
      warningNo: (Number(al.warningNo) >= 3 ? 3 : Number(al.warningNo) === 2 ? 2 : 1) as 1 | 2 | 3,
      closed: !!al.closed,
      reason: String(al.reason || ''),
      at: String(al.at || new Date().toISOString()),
      readBy: Array.isArray(al.readBy) ? al.readBy.map(String) : []
    }))
    .slice(0, 300);
  const VALID_CATS = new Set<FeedCategory>([
    'lectures', 'homework', 'exams', 'grades', 'attendance', 'warnings', 'reports', 'transfers', 'polls', 'messages'
  ]);
  res.feedEvents = (res.feedEvents || [])
    .filter((ev) => ev && ev.id && ev.title)
    .map((ev) => ({
      id: safeIdStr(ev.id, uid('fe')),
      cat: VALID_CATS.has(ev.cat) ? ev.cat : 'reports',
      audience: (ev.audience === 'parent' || ev.audience === 'staff' ? ev.audience : 'student') as FeedEventItem['audience'],
      title: String(ev.title || '').slice(0, 140),
      body: String(ev.body || '').slice(0, 400),
      groupIds: Array.isArray(ev.groupIds) ? ev.groupIds.map(String) : [],
      studentCode: ev.studentCode ? Number(ev.studentCode) : undefined,
      refId: ev.refId ? String(ev.refId) : undefined,
      at: String(ev.at || new Date().toISOString()),
      readBy: Array.isArray(ev.readBy) ? ev.readBy.map(String) : []
    }))
    .slice(0, 400);

  if (!Array.isArray(raw.knowledgeCards)) {
    res.knowledgeCards = DEF_KNOWLEDGE_CARDS();
  } else {
    res.knowledgeCards = res.knowledgeCards
      .filter((k) => k && k.title)
      .map((k) => ({
        id: safeIdStr(k.id, uid('kc')),
        title: String(k.title || '').trim().slice(0, 140),
        subject: String(k.subject || 'الفيزياء').trim().slice(0, 60),
        unit: String(k.unit || 'عام').trim().slice(0, 100),
        kind: (k.kind === 'summary' || k.kind === 'flashcard' ? k.kind : 'law') as KnowledgeCardKind,
        formula: String(k.formula || '').trim().slice(0, 320),
        content: String(k.content || '').trim().slice(0, 2000),
        groupIds: Array.isArray(k.groupIds) ? k.groupIds.map((gid) => safeIdStr(gid)).filter(Boolean) : [],
        createdBy: k.createdBy ?? 'owner',
        createdAt: String(k.createdAt || new Date().toISOString())
      }))
      .slice(0, 500);
  }

  res.polls = (res.polls || [])
    .filter((p) => p && p.question && Array.isArray(p.options) && p.options.length >= 2)
    .map((p) => {
      const cleanVotes: Record<string, string> = {};
      if (p.votes && typeof p.votes === 'object' && !Array.isArray(p.votes)) {
        for (const vk of Object.keys(p.votes)) {
          if (!BANNED_KEYS.has(vk) && /^\d+$/.test(vk)) {
            cleanVotes[vk] = safeIdStr((p.votes as Record<string, unknown>)[vk]);
          }
        }
      }
      const parsedExp = Date.parse(String(p.expiresAt || ''));
      const expiresAt = Number.isFinite(parsedExp) ? new Date(parsedExp).toISOString() : new Date(Date.now() + 86400000).toISOString();
      return {
        id: safeIdStr(p.id, uid('pl')),
        question: String(p.question || '').trim().slice(0, 240),
        options: p.options
          .map((o, i) => ({
            id: safeIdStr(o?.id, 'o' + (i + 1)),
            text: String(o?.text || '').trim().slice(0, 140)
          }))
          .filter((o) => !!o.text)
          .slice(0, 6),
        groupIds: Array.isArray(p.groupIds) ? p.groupIds.map((gid) => safeIdStr(gid)).filter(Boolean) : [],
        votes: cleanVotes,
        createdAt: String(p.createdAt || new Date().toISOString()),
        expiresAt,
        createdBy: p.createdBy ?? 'owner'
      };
    })
    .filter((p) => p.options.length >= 2)
    .slice(0, 100);

  res.transferRequests = (res.transferRequests || [])
    .filter((tr) => tr && Number(tr.studentCode) > 0 && tr.toGroupId)
    .map((tr) => ({
      id: safeIdStr(tr.id, uid('tr')),
      studentCode: Number(tr.studentCode),
      studentName: String(tr.studentName || '').trim().slice(0, 120),
      fromGroupId: safeIdStr(tr.fromGroupId),
      toGroupId: safeIdStr(tr.toGroupId),
      reason: String(tr.reason || '').trim().slice(0, 500),
      status: (tr.status === 'approved' || tr.status === 'rejected' ? tr.status : 'pending') as GroupTransferStatus,
      staffNote: String(tr.staffNote || '').trim().slice(0, 300),
      createdAt: String(tr.createdAt || new Date().toISOString()),
      resolvedAt: tr.resolvedAt ? String(tr.resolvedAt) : undefined
    }))
    .slice(0, 300);

  res.parentMessages = (res.parentMessages || [])
    .filter((pm) => pm && Number(pm.studentCode) > 0 && pm.text)
    .map((pm) => ({
      id: safeIdStr(pm.id, uid('pm')),
      studentCode: Number(pm.studentCode),
      sender: (pm.sender === 'doctor' ? 'doctor' : 'parent') as 'parent' | 'doctor',
      senderName: String(pm.senderName || '').trim().slice(0, 120),
      text: String(pm.text || '').trim().slice(0, 1200),
      at: String(pm.at || new Date().toISOString()),
      readByStaff: !!pm.readByStaff,
      readByParent: !!pm.readByParent
    }))
    .slice(0, 600);

  res.videoProgress = sanitizeVideoProgress(raw.videoProgress);
  return res;
}

export function rankExamLeaderboard(db: PlatformDB, examId: string, scopeStudentCodes?: Set<number>): ExamRankedEntry[] {
  const exam = db.exams.find((e) => e.id === examId);
  const done = db.attempts.filter(
    (a) =>
      a.examId === examId &&
      !!a.finishedAt &&
      (!scopeStudentCodes || scopeStudentCodes.has(a.studentCode))
  );

  const enriched = done.map((a) => {
    let correctCount = 0;
    let wrongCount = 0;
    if (exam) {
      exam.questions.forEach((q, idx) => {
        const picked = a.answers[idx];
        if (picked === null || picked === undefined) wrongCount++;
        else if (picked === q.answer) correctCount++;
        else wrongCount++;
      });
    }
    const max = a.max || 1;
    const pct = Math.round((a.score / max) * 10000) / 100;
    return {
      studentCode: a.studentCode,
      score: a.score,
      max: a.max,
      pct,
      correctCount,
      wrongCount,
      finishedAt: a.finishedAt || 0,
      leaves: a.leaves || 0,
      closedByWarnings: !!a.closedByWarnings,
      retakes: a.retakes || 0
    };
  });

  enriched.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.pct !== a.pct) return b.pct - a.pct;
    return a.finishedAt - b.finishedAt;
  });

  const scoreCounts = new Map<number, number>();
  enriched.forEach((x) => {
    scoreCounts.set(x.score, (scoreCounts.get(x.score) || 0) + 1);
  });

  let curRank = 0;
  let prevScore: number | null = null;
  return enriched.map((row, idx) => {
    if (prevScore === null || row.score !== prevScore) {
      curRank = idx + 1;
      prevScore = row.score;
    }
    return {
      ...row,
      rank: curRank,
      tied: (scoreCounts.get(row.score) || 0) > 1
    };
  });
}

const REAL: [string, string, string, string, string, string][] = [];

export function seedReal(): PlatformDB {
  const db: Partial<PlatformDB> = {
    v: 4,
    settings: defSettings(),
    owner: { code: defaultOwnerCode(), name: 'د. سيد مجدي' },
    // No publicly-known default staff codes are created on a fresh installation.
    staff: []
  };
  LISTS.forEach((k) => {
    if (!db[k]) (db as Record<string, unknown>)[k] = [];
  });
  const gm = new Map<string, GroupItem>();
  const today = iso(new Date());
  const initialGroups: [string, string, string][] = [
    ['الأول الثانوي', 'عام', 'سبت - اثنين - أربعاء'],
    ['الأول الثانوي', 'أزهري', 'أحد - ثلاثاء - خميس'],
    ['الثاني الثانوي', 'عام', 'أحد - ثلاثاء - خميس'],
    ['الثاني الثانوي', 'أزهري', 'سبت - اثنين - أربعاء'],
    ['الثالث الثانوي', 'عام', 'سبت - اثنين - أربعاء'],
    ['الثالث الثانوي', 'أزهري', 'أحد - ثلاثاء - خميس']
  ];
  initialGroups.forEach((r, i) => {
    const key = r[0] + '|' + r[1] + '|' + r[2];
    gm.set(key, {
      id: 'g' + (i + 1),
      name: 'مجموعة ' + 'ABCDEF'[i],
      grade: r[0],
      track: r[1],
      days: r[2].split(/\s*-\s*/),
      time: '16:00',
      fee: 250
    });
  });
  db.groups = [...gm.values()];
  REAL.forEach((r) => {
    const g = gm.get(r[3] + '|' + r[4] + '|' + r[5])!;
    db.students!.push({
      code: Number(r[1]),
      name: r[0],
      groupId: g.id,
      phone: '',
      parentPhone: '',
      parentCode: Number(r[2]),
      payments: {},
      notes: '',
      active: true,
      createdAt: today
    });
  });

  const q = (
    t: string,
    c: string[],
    a: number,
    level: QuestionLevel = 'level1',
    explain = '',
    points = 1
  ): QuestionItem => ({ q: t, choices: c, answer: a, points, level, explain });
  const allGids = db.groups!.map((g) => g.id);
  db.lectures = [
    {
      id: 'l_phys1',
      title: 'التيار الكهربي وقانون أوم',
      subject: 'الفيزياء',
      groupIds: allGids,
      videoUrl: '',
      desc: 'شرح مفهوم شدة التيار وفرق الجهد والمقاومة الكهربية مع تطبيقات د. سيد مجدي.',
      support: 'القوانين الأساسية:\n• شدة التيار: I = Q / t (الأمبير)\n• فرق الجهد: V = W / Q (الفولت)\n• قانون أوم: V = I × R\n• المقاومة النوعية: R = ρe × (L / A)',
      links: [],
      questions: [
        q('وحدة قياس شدة التيار الكهربي هي:', ['الأمبير', 'الفولت', 'الأوم', 'الكولوم'], 0, 'level1', 'الأمبير (A) هو وحدة قياس شدة التيار الكهربي في النظام الدولي.'),
        q('إذا زاد طول السلك للضعف وقلت مساحته للنصف فإن مقاومته:', ['تزيد أربعة أمثال', 'تزيد للضعف', 'تقل للنصف', 'تظل ثابتة'], 0, 'legend', 'بما أن R ∝ L/A، فعند مضاعفة الطول وتقليل المساحة للنصف تصبح النسبة 2 ÷ 0.5 = 4 أمثال.')
      ],
      createdBy: 'owner',
      createdAt: today
    }
  ];
  db.homework = [
    {
      id: 'h_phys1',
      title: 'تمارين الدرس الأول — قانون أوم',
      desc: 'حل المسائل من 1 إلى 15 في مذكرة Super Nova للفيزياء.',
      link: '',
      groupIds: allGids,
      due: iso(addDays(new Date(), 4)),
      subject: 'الفيزياء',
      createdBy: 'owner',
      createdAt: today
    }
  ];
  db.exams = [
    {
      id: 'e_phys1',
      title: 'اختبار تفاعلي: التيار والمقاومة الكهربية',
      subject: 'الفيزياء',
      groupIds: allGids,
      duration: 10,
      open: true,
      showAnswers: true,
      instantFeedback: true,
      allowRetake: true,
      protect: false,
      createdBy: 'owner',
      createdAt: today,
      questions: [
        q('إذا مر تيار شدته 2 أمبير في موصل خلال 5 ثوانٍ، فإن كمية الشحنة المارة تساوي:', ['10 كولوم', '2.5 كولوم', '7 كولوم', '0.4 كولوم'], 0, 'level1', 'كمية الشحنة Q = I × t = 2 × 5 = 10 كولوم.', 1),
        q('المقاومة النوعية لمادة موصل تعتمد على:', ['نوع المادة ودرجة الحرارة', 'طول السلك فقط', 'مساحة المقطع فقط', 'شدة التيار'], 0, 'level2', 'المقاومة النوعية خاصية فيزيائية مميزة للمادة تعتمد على نوع المادة ودرجة الحرارة فقط.', 2),
        q('سلكان من نفس المادة لهما نفس الطول، ومساحة مقطع الأول ضعف الثاني، فتكون النسبة R1 / R2:', ['1 : 2', '2 : 1', '1 : 4', '4 : 1'], 0, 'legend', 'المقاومة تتناسب عكسيًا مع المساحة (R ∝ 1/A)؛ ولأن A1 = 2 A2 إذًا R1 / R2 = 1 : 2.', 3)
      ]
    }
  ];

  return normalizeDB(db);
}

export function seedDemo(): PlatformDB {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const mk = iso(today).slice(0, 7);
  const prev = iso(addDays(today, -30)).slice(0, 7);
  const db: Partial<PlatformDB> = {
    v: 4,
    settings: defSettings(),
    owner: { code: defaultOwnerCode(), name: 'د. سيد مجدي' },
    staff: [
      { id: 's1', code: 'Su4M9', name: 'أ. أحمد كمال', role: 'supervisor', subject: 'الفيزياء', groups: ['gA', 'gB'], perms: [...SUP_DEFAULT] },
      { id: 's2', code: '2222', name: 'أ. سارة علي', role: 'supervisor', subject: 'الفيزياء', groups: ['gC', 'gD'], perms: [...SUP_DEFAULT] }
    ],
    groups: [
      { id: 'gA', name: 'مجموعة A', grade: 'الأول الثانوي', track: 'عام', days: ['السبت', 'الاثنين'], time: '16:00', fee: 250 },
      { id: 'gB', name: 'مجموعة B', grade: 'الثاني الثانوي', track: 'أزهري', days: ['الأحد', 'الثلاثاء'], time: '18:00', fee: 250 },
      { id: 'gC', name: 'مجموعة C', grade: 'الثالث الثانوي', track: 'عام', days: ['الاثنين', 'الأربعاء'], time: '15:00', fee: 300 },
      { id: 'gD', name: 'مجموعة D', grade: 'الثالث الثانوي', track: 'أزهري', days: ['الثلاثاء', 'الخميس'], time: '17:00', fee: 300 }
    ],
    students: [],
    lectures: [],
    homework: [],
    submissions: [],
    exams: [],
    attempts: [],
    grades: [],
    sessions: [],
    attendance: [],
    notes: [],
    audit: [],
    examAlerts: [],
    feedEvents: []
  };

  const S: [number, string, string, number, number[], string][] = [
    [1001, 'أحمد محمد علي', 'gA', 1, [88, 75, 92, 65], 'PLA'],
    [1002, 'ياسمين خالد', 'gA', 0, [70, 80, 60, 55], 'PPL'],
    [1003, 'عمر يوسف', 'gB', 1, [95, 90, 88, 92], 'PPP'],
    [1004, 'نور سامي', 'gD', 1, [82, 78, 85, 80], 'LAP'],
    [1005, 'مريم إبراهيم', 'gC', 0, [45, 50, 40, 55], 'AAP'],
    [1006, 'كريم حسن', 'gA', 1, [91, 94, 89, 96], 'PPP'],
    [1007, 'سلمى عادل', 'gA', 1, [58, 62, 49, 66], 'PAL'],
    [1008, 'يوسف مصطفى', 'gB', 0, [72, 68, 75, 70], 'PPA'],
    [1009, 'هدى طارق', 'gC', 1, [85, 88, 90, 82], 'PPP'],
    [1010, 'آدم رضا', 'gD', 1, [30, 35, 28, 40], 'AAL']
  ];
  const GT: [string, number, number][] = [
    ['اختبار الباب الأول: التيار الكهربي', 100, 24],
    ['واجب تقييمي: قانون أوم', 50, 17],
    ['اختبار شهري: المغناطيسية', 100, 10],
    ['اختبار قصير: الحث الكهرومغناطيسي', 20, 3]
  ];
  S.forEach(([code, name, gid, paid, pcts, pat]) => {
    db.students!.push({
      code,
      name,
      groupId: gid,
      phone: '',
      parentPhone: '0100000' + code,
      parentCode: 600000 + code,
      payments: paid ? { [mk]: true, [prev]: true } : { [prev]: true },
      notes: '',
      active: true,
      createdAt: iso(addDays(today, -60))
    });
    pcts.forEach((p, i) => {
      const [t, mx, ago] = GT[i];
      db.grades!.push({
        id: uid('g'),
        studentCode: code,
        title: t,
        subject: 'الفيزياء',
        score: Math.round((p * mx) / 100),
        max: mx,
        date: iso(addDays(today, -ago)),
        source: 'manual'
      });
    });
    void pat;
  });

  const ws0 = weekStart(today);
  db.groups!.forEach((g) => {
    for (let w = 2; w >= 0; w--) {
      const d = addDays(ws0, -7 * w + satOff(g.days[0]));
      if (d > today) continue;
      const sid = 'se_' + g.id + '_' + w;
      db.sessions!.push({
        id: sid,
        groupId: g.id,
        date: iso(d),
        start: g.time,
        token: uid('k'),
        code6: String(100000 + Math.floor(Math.random() * 899999)),
        open: false,
        createdBy: 'owner',
        createdAt: d.toISOString()
      });
      S.filter((s) => s[2] === g.id).forEach((s) => {
        const ch = s[5][2 - w] || 'P';
        const lateMin = ch === 'L' ? 7 + (s[0] % 4) * 4 : 0;
        const [hh, mm] = g.time.split(':').map(Number);
        const t = new Date(d);
        t.setHours(hh, mm + (ch === 'A' ? 0 : lateMin), 0, 0);
        db.attendance!.push({
          id: uid('a'),
          studentCode: s[0],
          groupId: g.id,
          date: iso(d),
          status: ch === 'A' ? 'absent' : lateMin > 10 ? 'late' : 'present',
          time: ch === 'A' ? '' : hm(t),
          lateMin,
          method: 'qr',
          sessionId: sid
        });
      });
    }
  });

  const q = (
    t: string,
    c: string[],
    a: number,
    level: QuestionLevel = 'level1',
    explain = '',
    points = 1
  ): QuestionItem => ({ q: t, choices: c, answer: a, points, level, explain });
  db.lectures = [
    {
      id: 'l1',
      title: 'التيار الكهربي وقانون أوم للدوائر المغلقة',
      subject: 'الفيزياء',
      groupIds: ['gA', 'gC', 'gD'],
      videoUrl: '',
      desc: 'شرح قانون أوم للدوائر المغلقة والقوة الدافعة الكهربية وكيفية توزيع الجهد.',
      support: 'القانون الأساسي: I = V_B / (R_ext + r)\n• فرق الجهد بين قطبي المصدر: V = V_B − I·r\n• عند فتح الدائرة (I = 0) فإن V = V_B',
      links: [],
      questions: [
        q('عند زيادة المقاومة الخارجية في دائرة مغلقة فإن فرق الجهد بين قطبي البطارية:', ['يزيد', 'يقل', 'لا يتغير', 'ينعدم'], 0, 'level2', 'بزيادة المقاومة الخارجية تقل شدة التيار I، وبما أن V = V_B − I·r فإن فرق الجهد V يزداد.'),
        q('تقاس القوة الدافعة الكهربية بوحدة:', ['الفولت', 'الأمبير', 'الأوم', 'الوات'], 0, 'level1', 'القوة الدافعة الكهربية تمثل الشغل الكلي لنقل وحدة الشحنات، ووحدتها الفولت.')
      ],
      createdBy: 'owner',
      createdAt: iso(addDays(today, -9))
    },
    {
      id: 'l2',
      title: 'قانونا كيرشوف وتحليل الشبكات الكهربية',
      subject: 'الفيزياء',
      groupIds: ['gB', 'gC', 'gD'],
      videoUrl: '',
      desc: 'قانون حفظ الشحنة (كيرشوف الأول) وقانون حفظ الطاقة (كيرشوف الثاني) مع أمثلة محلولة.',
      support: 'كيرشوف الأول: Σ I_in = Σ I_out عند أي نقطة تفرع.\nكيرشوف الثاني: Σ V_B = Σ (I · R) في أي مسار مغلق.',
      links: [],
      questions: [q('يُعرف قانون كيرشوف الأول بقانون حفظ:', ['الشحنة', 'الطاقة', 'الكتلة', 'الزخم'], 0, 'level1', 'لأن الشحنات لا تتراكم عند نقطة التفرع فمجموع التيارات الداخلة يساوي مجموع الخارجة.')],
      createdBy: 'owner',
      createdAt: iso(addDays(today, -6))
    }
  ];
  db.homework = [
    { id: 'h1', title: 'حل مسائل قانون أوم للدوائر المغلقة', desc: 'حل التمارين من 1 إلى 12 في مذكرة Super Nova.', link: '', groupIds: ['gA', 'gC', 'gD'], due: iso(addDays(today, 3)), subject: 'الفيزياء', createdBy: 'owner', createdAt: iso(addDays(today, -2)) },
    { id: 'h2', title: 'تطبيقات كيرشوف', desc: 'حل المسائل من 1 إلى 8 وتجهيز الأسئلة الصعبة للحصة.', link: '', groupIds: ['gB', 'gC', 'gD'], due: iso(addDays(today, 5)), subject: 'الفيزياء', createdBy: 'owner', createdAt: iso(addDays(today, -1)) }
  ];
  db.submissions = [{ id: uid('sb'), hwId: 'h2', studentCode: 1003, note: 'تم الحل والمراجعة', at: new Date().toISOString(), grade: '' }];
  db.exams = [
    {
      id: 'e1',
      title: 'اختبار تفاعلي: الدوائر الكهربية وقانون أوم',
      subject: 'الفيزياء',
      groupIds: ['gA', 'gC', 'gD'],
      duration: 10,
      open: true,
      showAnswers: true,
      instantFeedback: true,
      allowRetake: true,
      protect: false,
      createdBy: 'owner',
      createdAt: iso(addDays(today, -1)),
      questions: [
        q('وحدة قياس المقاومة النوعية هي:', ['أوم . متر', 'أوم / متر', 'فولت . متر', 'أمبير . متر'], 0, 'level1', 'من العلاقة ρe = R·A/L يكون الناتج أوم × م² / م = أوم.متر.', 1),
        q('في التوصيل على التوالي تكون الشدة ثابتة بينما يتجزأ:', ['فرق الجهد', 'شدة التيار', 'الزمن', 'المقاومة النوعية'], 0, 'level2', 'في التوصيل على التوالي يمر نفس التيار في جميع المقاومات ويتوزع فرق الجهد الكلي بنسب طردية مع المقاومات.', 2),
        q('أُعيد تشكيل سلك بانتظام بحيث زاد طوله للضعف مع ثبوت الحجم، فإن مقاومته:', ['تزداد إلى أربعة أمثالها', 'تزداد للضعف', 'تقل للنصف', 'تظل ثابتة'], 0, 'legend', 'عند زيادة الطول للضعف مع ثبوت الحجم تقل المساحة للنصف، وبما أن R ∝ L/A فتزيد المقاومة 2 / (1/2) = 4 أمثال.', 3)
      ]
    }
  ];

  return normalizeDB(db);
}

let cachedDB: PlatformDB | null = null;
let remoteWriteQueue: Promise<void> = Promise.resolve();

const remoteStateUrl = (): string => String(process.env.DATABASE_API_URL || '').trim().replace(/\/$/, '');
const remoteStateKey = (): string => String(process.env.DATABASE_API_KEY || '').trim();

async function persistRemoteState(clean: PlatformDB): Promise<void> {
  const base = remoteStateUrl();
  const key = remoteStateKey();
  if (!base || !key) return;
  const response = await fetch(base + '/state', {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(clean)
  });
  if (!response.ok) throw new Error(`Remote database save failed: HTTP ${response.status}`);
}

export async function initServerDB(): Promise<void> {
  if (cachedDB) return;
  const base = remoteStateUrl();
  const key = remoteStateKey();
  if (base && key) {
    const response = await fetch(base + '/state', {
      headers: { Authorization: 'Bearer ' + key, 'Cache-Control': 'no-store' }
    });
    if (!response.ok) throw new Error(`Remote database load failed: HTTP ${response.status}`);
    const raw = await response.text();
    if (raw && raw !== 'null') {
      cachedDB = normalizeDB(JSON.parse(raw));
      console.log('[SuperNova DB] Loaded persistent Cloudflare D1 state.');
      return;
    }
    cachedDB = seedReal();
    saveServerDB(cachedDB);
    await remoteWriteQueue;
    console.log('[SuperNova DB] Initialized persistent Cloudflare D1 state.');
    return;
  }
  loadServerDB();
}

export function loadServerDB(): PlatformDB {
  if (cachedDB) return cachedDB;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      cachedDB = normalizeDB(JSON.parse(raw));
      return cachedDB;
    }
  } catch (err) {
    console.warn('[SuperNova DB] Failed to load existing DB file, regenerating:', err);
  }
  cachedDB = seedReal();
  saveServerDB(cachedDB);
  return cachedDB;
}

export function saveServerDB(db: PlatformDB): void {
  const clean = normalizeDB(db);
  cachedDB = clean;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(clean, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn('[SuperNova DB] Local cache write skipped:', err);
  }
  if (remoteStateUrl() && remoteStateKey()) {
    const snapshot = structuredClone(clean);
    remoteWriteQueue = remoteWriteQueue
      .then(() => persistRemoteState(snapshot))
      .catch((err) => console.error('[SuperNova DB] Persistent Cloudflare save failed:', err));
  }
}

export function runAutoWeeklyOnServer(db: PlatformDB): boolean {
  const t = new Date();
  const ws = weekStart(t);
  const target = t.getDay() === 5 ? ws : addDays(ws, -7);
  const from = iso(target);
  const to = iso(addDays(target, 6));
  let changed = 0;

  db.students.forEach((s) => {
    const idx = db.notes.findIndex((x) => x.kind === 'weekly' && x.weekKey === from && x.studentCode === s.code);
    if (idx >= 0) return;
    const att = db.attendance.filter((a) => a.studentCode === s.code && a.date >= from && a.date <= to);
    const gr = db.grades.filter((g) => g.studentCode === s.code && g.date >= from && g.date <= to);
    if (!att.length && !gr.length) return;
    const pres = att.filter((a) => a.status !== 'absent').length;
    const late = att.filter((a) => a.status === 'late').length;
    const abs = att.filter((a) => a.status === 'absent').length;
    const mx = gr.reduce((n, x) => n + (Number(x.max) || 0), 0);
    const wAvg = mx > 0 ? (gr.reduce((n, x) => n + (Number(x.score) || 0), 0) / mx) * 100 : null;
    const g = db.groups.find((x) => x.id === s.groupId);
    const text =
      `تقرير أسبوعي من منصة Super Nova\nالطالب/ة: ${s.name}\nالفترة: ${fmtDs(from)} – ${fmtDs(to)}\n` +
      `• الحضور: ${att.length ? `${pres} من ${att.length} حصة${late ? ` (تأخر ${late} مرة)` : ''}${abs ? ` — غاب ${abs}` : ''}` : 'لا توجد حصص مسجّلة هذا الأسبوع'}\n` +
      `• درجات الأسبوع: ${gr.length ? gr.map((x) => `${x.title} ${x.score}/${x.max}`).join('، ') + ` (النسبة ${r0(wAvg!)}%)` : 'لا توجد درجات هذا الأسبوع'}` +
      (g ? `\n• المجموعة: ${g.name}` : '');
    db.notes.push({ id: uid('n'), studentCode: s.code, kind: 'weekly', title: 'التقرير الأسبوعي', text, at: new Date().toISOString(), weekKey: from });
    changed++;
  });

  if (changed > 0) saveServerDB(db);
  return changed > 0;
}

export function maskFirstFather(n: string): string {
  const parts = String(n || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'ط.';
  const c1 = Array.from(parts[0])[0] || 'ط';
  if (parts.length === 1) return `${c1}.`;
  const c2 = Array.from(parts[1])[0] || '';
  return c2 ? `${c1}. ${c2}.` : `${c1}.`;
}

export function isSessionValidOnServer(db: PlatformDB, session: SessionPayload): boolean {
  if (session.role === 'owner') return sameCode(db.owner.code, session.code);
  if (session.role === 'teacher' || session.role === 'supervisor') {
    return db.staff.some((m) => m.role === session.role && sameCode(m.code, session.code));
  }
  const s = db.students.find((x) => x.code === Number(session.code) && x.active !== false);
  return !!s;
}

export function scopeDBForSession(
  db: PlatformDB,
  session: SessionPayload,
  signVideoUrl: (rawUrl: string) => string = (u) => u
): PlatformDB {
  const signLecture = (l: LectureItem): LectureItem => ({
    ...structuredClone(l),
    videoUrl: l.videoUrl ? signVideoUrl(l.videoUrl) : ''
  });

  if (session.role === 'owner') {
    const out = structuredClone(db);
    out.lectures = out.lectures.map(signLecture);
    out.videoProgress = structuredClone(db.videoProgress || {});
    return out;
  }

  if (session.role === 'teacher' || session.role === 'supervisor') {
    const member = db.staff.find((m) => m.role === session.role && sameCode(m.code, session.code));
    if (!member) {
      return normalizeDB({ owner: { code: '', name: db.owner.name } });
    }
    const hasFilter = member.groups && member.groups.length > 0;
    const allowedGrpIds = new Set(hasFilter ? member.groups : db.groups.map((g) => g.id));
    const allowedStudents = db.students.filter((s) => allowedGrpIds.has(s.groupId));
    const allowedStudentCodes = new Set(allowedStudents.map((s) => s.code));
    const matchGroupScope = (gids?: string[]) => !gids || !gids.length || gids.some((id) => allowedGrpIds.has(id));
    const scopedLectures = db.lectures.filter((l) => matchGroupScope(l.groupIds)).map(signLecture);
    const allowedLecIds = new Set(scopedLectures.map((l) => l.id));
    const scopedFeed = (db.feedEvents || []).filter(
      (ev) =>
        ev.audience === 'staff' &&
        (ev.studentCode ? allowedStudentCodes.has(ev.studentCode) : matchGroupScope(ev.groupIds))
    );
    const scopedVp: Record<string, Record<string, VideoProgressItem>> = {};
    for (const [stuKey, stuMap] of Object.entries(db.videoProgress || {})) {
      if (!allowedStudentCodes.has(Number(stuKey))) continue;
      const filteredMap: Record<string, VideoProgressItem> = {};
      for (const [lecKey, item] of Object.entries(stuMap || {})) {
        if (allowedLecIds.has(lecKey)) filteredMap[lecKey] = structuredClone(item);
      }
      if (Object.keys(filteredMap).length) scopedVp[stuKey] = filteredMap;
    }

    const scopedPolls = (db.polls || [])
      .filter((p) => matchGroupScope(p.groupIds))
      .map((p) => {
        const scopedVotes: Record<string, string> = {};
        for (const [k, v] of Object.entries(p.votes || {})) {
          if (allowedStudentCodes.has(Number(k))) scopedVotes[k] = v;
        }
        return { ...structuredClone(p), votes: scopedVotes };
      });
    const canTransfers = member.perms.includes('students') || member.perms.includes('groups');
    const canParentMsgs = member.perms.includes('reports');

    return {
      v: db.v,
      settings: structuredClone(db.settings),
      owner: { code: '', name: db.owner.name },
      staff: [structuredClone(member)],
      groups: structuredClone(db.groups.filter((g) => allowedGrpIds.has(g.id))),
      students: structuredClone(allowedStudents),
      lectures: scopedLectures,
      homework: structuredClone(db.homework.filter((h) => matchGroupScope(h.groupIds))),
      submissions: structuredClone(db.submissions.filter((x) => allowedStudentCodes.has(x.studentCode))),
      exams: structuredClone(db.exams.filter((e) => matchGroupScope(e.groupIds))),
      attempts: structuredClone(db.attempts.filter((a) => allowedStudentCodes.has(a.studentCode))),
      grades: structuredClone(db.grades.filter((g) => allowedStudentCodes.has(g.studentCode))),
      sessions: structuredClone(db.sessions.filter((se) => allowedGrpIds.has(se.groupId))),
      attendance: structuredClone(db.attendance.filter((a) => allowedStudentCodes.has(a.studentCode))),
      notes: structuredClone(db.notes.filter((n) => allowedStudentCodes.has(n.studentCode))),
      audit: [],
      examAlerts: structuredClone(db.examAlerts.filter((al) => allowedStudentCodes.has(al.studentCode))),
      feedEvents: structuredClone(scopedFeed),
      knowledgeCards: structuredClone((db.knowledgeCards || []).filter((kc) => matchGroupScope(kc.groupIds))),
      polls: scopedPolls,
      transferRequests: canTransfers
        ? structuredClone((db.transferRequests || []).filter((tr) => allowedStudentCodes.has(tr.studentCode) || allowedGrpIds.has(tr.toGroupId)))
        : [],
      parentMessages: canParentMsgs
        ? structuredClone((db.parentMessages || []).filter((pm) => allowedStudentCodes.has(pm.studentCode)))
        : [],
      videoProgress: scopedVp
    };
  }

  // Student or Parent: Strictly isolate own private data + anonymized 2-initial peer stats for group/grade rank
  const targetCode = Number(session.code);
  const me = db.students.find((s) => s.code === targetCode && s.active !== false);
  if (!me) {
    return normalizeDB({ owner: { code: '', name: db.owner.name } });
  }

  const peerMap = new Map<number, number>();
  let peerIdx = 1;
  db.students.forEach((s) => {
    if (s.code !== me.code) {
      peerMap.set(s.code, -peerIdx++);
    }
  });

  const scopedStudents: StudentItem[] = db.students.map((s) => {
    if (s.code === me.code) {
      return {
        ...structuredClone(s),
        parentCode: session.role === 'parent' ? s.parentCode : 0
      };
    }
    const anonCode = peerMap.get(s.code)!;
    return {
      code: anonCode,
      name: maskFirstFather(s.name),
      groupId: s.groupId,
      phone: '',
      parentPhone: '',
      parentCode: 0,
      payments: {},
      notes: '',
      active: s.active,
      createdAt: ''
    };
  });

  const scopedGrades: GradeItem[] = db.grades.map((g) => ({
    ...structuredClone(g),
    title: g.studentCode === me.code ? g.title : 'درجة',
    studentCode: g.studentCode === me.code ? me.code : (peerMap.get(g.studentCode) ?? -999999)
  })).filter((g) => g.studentCode !== -999999);

  const scopedAttendance: AttendanceItem[] = db.attendance.map((a) => ({
    ...structuredClone(a),
    time: a.studentCode === me.code ? a.time : '',
    studentCode: a.studentCode === me.code ? me.code : (peerMap.get(a.studentCode) ?? -999999)
  })).filter((a) => a.studentCode !== -999999);

  const forMeGroup = (item: { groupIds?: string[] }) =>
    !item.groupIds || !item.groupIds.length || item.groupIds.includes(me.groupId);

  const myAttempts = db.attempts.filter((a) => a.studentCode === me.code);
  const attemptByExam = new Map(myAttempts.map((a) => [a.examId, a]));

  const scopedExams: ExamItem[] = db.exams
    .filter((e) => forMeGroup(e) && (e.open || attemptByExam.has(e.id)))
    .map((e) => {
      const at = attemptByExam.get(e.id);
      const instantOn = e.instantFeedback !== false;
      return {
        ...structuredClone(e),
        questions: (Array.isArray(e.questions) ? e.questions : []).map((q, qi) => {
          const answeredThis = !!(at && at.answers && at.answers[qi] !== null && at.answers[qi] !== undefined);
          const canSeeAns = !!(at && at.finishedAt && e.showAnswers) || (instantOn && answeredThis);
          return {
            ...q,
            choices: Array.isArray(q?.choices) ? [...q.choices] : [],
            answer: canSeeAns ? q.answer : -1,
            explain: canSeeAns ? (q.explain || '') : ''
          };
        })
      };
    });

  const audience = session.role === 'parent' ? 'parent' : 'student';
  const scopedFeed = (db.feedEvents || []).filter(
    (ev) =>
      ev.audience === audience &&
      (ev.studentCode ? ev.studentCode === me.code : forMeGroup(ev))
  );

  const myLectures = db.lectures.filter(forMeGroup).map(signLecture);
  const myLecIds = new Set(myLectures.map((l) => l.id));
  const rawMyVp = (db.videoProgress && db.videoProgress[String(me.code)]) || {};
  const myVp: Record<string, VideoProgressItem> = {};
  for (const [lecKey, item] of Object.entries(rawMyVp)) {
    if (myLecIds.has(lecKey)) myVp[lecKey] = structuredClone(item);
  }

  const scopedPolls = (db.polls || [])
    .filter(forMeGroup)
    .map((p) => {
      const anonVotes: Record<string, string> = {};
      let anonIdx = 1;
      for (const [vk, opt] of Object.entries(p.votes || {})) {
        if (Number(vk) === me.code) {
          anonVotes[String(me.code)] = opt;
        } else {
          anonVotes[`_p_${anonIdx++}`] = opt;
        }
      }
      return { ...structuredClone(p), votes: anonVotes };
    });

  return {
    v: db.v,
    settings: {
      ...structuredClone(db.settings),
      aiEndpoint: ''
    },
    owner: { code: '', name: db.owner.name },
    staff: [],
    groups: structuredClone(db.groups),
    students: scopedStudents,
    lectures: myLectures,
    homework: structuredClone(db.homework.filter(forMeGroup)),
    submissions: structuredClone(db.submissions.filter((sb) => sb.studentCode === me.code)),
    exams: scopedExams,
    attempts: structuredClone(myAttempts),
    grades: scopedGrades,
    sessions: db.sessions
      .filter((se) => se.open && se.groupId === me.groupId)
      .map((se) => ({
        id: se.id,
        groupId: se.groupId,
        date: se.date,
        start: se.start,
        token: '',
        code6: '',
        open: se.open,
        createdBy: null,
        createdAt: se.createdAt
      })),
    attendance: scopedAttendance,
    notes: structuredClone(db.notes.filter((n) => n.studentCode === me.code)),
    audit: [],
    examAlerts: [],
    feedEvents: structuredClone(scopedFeed),
    knowledgeCards: structuredClone((db.knowledgeCards || []).filter(forMeGroup)),
    polls: scopedPolls,
    transferRequests: session.role === 'student'
      ? structuredClone((db.transferRequests || []).filter((tr) => tr.studentCode === me.code))
      : [],
    parentMessages: session.role === 'parent'
      ? structuredClone((db.parentMessages || []).filter((pm) => pm.studentCode === me.code))
      : [],
    videoProgress: Object.keys(myVp).length ? { [String(me.code)]: myVp } : {}
  };
}
