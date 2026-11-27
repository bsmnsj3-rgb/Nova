/* =====================================================================
   Super Nova — Client Types, Formatters, Stats, Pure-JS QR & Code128B
   (Zero hardcoded credentials, zero client-side seed databases)
   ===================================================================== */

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

export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

export const uid = (p: string): string => p + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-4);

export const toEn = (s: unknown): string =>
  String(s ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

export const digits = (s: unknown): string => toEn(s).replace(/\D/g, '');
export const pad = (n: number): string => String(n).padStart(2, '0');
export const iso = (d: Date): string => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const hm = (d: Date): string => pad(d.getHours()) + ':' + pad(d.getMinutes());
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
export const avg = (a: number[]): number | null => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const r0 = (n: number): number => Math.round(n);
export const short = (n: string): string => String(n || '').split(' ').slice(0, 2).join(' ');
export const maskFirstFather = (n: string): string => {
  const parts = String(n || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'ط.';
  const c1 = Array.from(parts[0])[0] || 'ط';
  if (parts.length === 1) return `${c1}.`;
  const c2 = Array.from(parts[1])[0] || '';
  return c2 ? `${c1}. ${c2}.` : `${c1}.`;
};

export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const STAGES = ['الأول الثانوي', 'الثاني الثانوي', 'الثالث الثانوي', 'الأول الإعدادي', 'الثاني الإعدادي', 'الثالث الإعدادي', 'الابتدائي'];
export const TRACKS = ['عام', 'أزهري'];
export const ALLDAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

export const satOff = (d: string): number => (DAYS.indexOf(d) + 1) % 7;
export const weekStart = (d: Date): Date => {
  const x = new Date(d);
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 1) % 7));
  return x;
};

export const stripMediaToken = (u: string): string => {
  const s = String(u || '').trim();
  const m = s.match(/^(\/api\/videos\/[a-zA-Z0-9._-]+)(?:\?.*)?$/i);
  return m ? m[1] : s;
};

export const safeUrl = (u: string): string => {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^\/api\/videos\/[a-zA-Z0-9._-]+(\?mt=[A-Za-z0-9_%.-]+)?$/i.test(s)) return s;
  return '';
};
export const safeLinkUrl = (u: string): string => {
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

export interface DetectedLinkMeta {
  kind: 'youtube' | 'whatsapp' | 'facebook' | 'instagram' | 'telegram' | 'tiktok' | 'socialX' | 'phone' | 'mail' | 'globe';
  icon: string;
  platform: string;
  color: string;
  bg: string;
  url: string;
}

export function detectLinkMeta(rawUrl: string): DetectedLinkMeta {
  const url = safeLinkUrl(rawUrl);
  const low = url.toLowerCase();
  if (low.startsWith('mailto:')) {
    return { kind: 'mail', icon: 'mail', platform: 'بريد إلكتروني', color: '#2563EB', bg: 'rgba(37,99,235,0.14)', url };
  }
  if (low.startsWith('tel:')) {
    return { kind: 'phone', icon: 'phone', platform: 'اتصال هاتفي', color: '#0F766E', bg: 'rgba(15,118,110,0.14)', url };
  }
  if (/(^|[./])(youtube\.com|youtu\.be)(\/|$)/i.test(low)) {
    return { kind: 'youtube', icon: 'youtube', platform: 'يوتيوب', color: '#DC2626', bg: 'rgba(220,38,38,0.14)', url };
  }
  if (/(^|[./])(wa\.me|whatsapp\.com)(\/|$)/i.test(low)) {
    return { kind: 'whatsapp', icon: 'whatsapp', platform: 'واتساب', color: '#16A34A', bg: 'rgba(22,163,74,0.15)', url };
  }
  if (/(^|[./])(facebook\.com|fb\.com|fb\.watch|m\.me)(\/|$)/i.test(low)) {
    return { kind: 'facebook', icon: 'facebook', platform: 'فيسبوك', color: '#1877F2', bg: 'rgba(24,119,242,0.14)', url };
  }
  if (/(^|[./])(instagram\.com|instagr\.am)(\/|$)/i.test(low)) {
    return { kind: 'instagram', icon: 'instagram', platform: 'إنستجرام', color: '#DB2777', bg: 'rgba(219,39,119,0.14)', url };
  }
  if (/(^|[./])(t\.me|telegram\.me|telegram\.org)(\/|$)/i.test(low)) {
    return { kind: 'telegram', icon: 'telegram', platform: 'تليجرام', color: '#0284C7', bg: 'rgba(2,132,199,0.15)', url };
  }
  if (/(^|[./])tiktok\.com(\/|$)/i.test(low)) {
    return { kind: 'tiktok', icon: 'tiktok', platform: 'تيك توك', color: '#0F172A', bg: 'rgba(148,163,184,0.2)', url };
  }
  if (/(^|[./])(x\.com|twitter\.com)(\/|$)/i.test(low)) {
    return { kind: 'socialX', icon: 'socialX', platform: 'منصة X', color: '#0F172A', bg: 'rgba(148,163,184,0.2)', url };
  }
  return { kind: 'globe', icon: 'globe', platform: 'رابط تواصل', color: '#1D5C96', bg: 'rgba(29,92,150,0.14)', url };
}

export const ytId = (u: string): string | null => {
  let s = String(u || '').trim();
  if (!s) return null;
  if (/^[\w-]{11}$/.test(s)) return s;
  const iframeSrc = s.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeSrc) s = iframeSrc[1].trim();
  if (/youtube\.com\/attribution_link/i.test(s)) {
    try {
      const parsed = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
      const inner = parsed.searchParams.get('u');
      if (inner) s = 'https://www.youtube.com' + decodeURIComponent(inner);
    } catch {
      /* ignore */
    }
  }
  const m = s.match(
    /(?:youtu\.be\/|(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/|e\/)|studio\.youtube\.com\/video\/)([\w-]{11})/i
  );
  return m ? m[1] : null;
};

export const normalizeVideoInput = (raw: string): string => {
  let s = String(raw || '').trim();
  if (!s) return '';
  const iframeSrc = s.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeSrc) {
    s = iframeSrc[1].trim();
  }
  if (/^\/\//.test(s)) {
    s = 'https:' + s;
  }
  if (!/^https?:\/\//i.test(s) && !s.startsWith('/api/videos/')) {
    if (/^[\w-]{11}$/.test(s)) {
      return `https://www.youtube.com/watch?v=${s}`;
    }
    if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/|\?|#|$)/i.test(s)) {
      s = 'https://' + s;
    }
  }
  if (/youtube\.com\/attribution_link/i.test(s) || /studio\.youtube\.com\/video\//i.test(s)) {
    const id = ytId(s);
    if (id) return `https://www.youtube.com/watch?v=${id}`;
  }
  const arch = s.match(/archive\.org\/details\/([a-zA-Z0-9_.-]+)/i);
  if (arch) {
    return `https://archive.org/embed/${arch[1]}`;
  }
  if (/dropbox\.com\/(?:s|scl\/fi)\//i.test(s)) {
    try {
      const u = new URL(s);
      u.searchParams.delete('dl');
      u.searchParams.set('raw', '1');
      return u.toString();
    } catch {
      /* ignore malformed URL */
    }
  }
  return s;
};
export const waLink = (phone: string, text: string): string => {
  let p = digits(phone);
  if (!p) return '';
  if (p.startsWith('00')) p = p.slice(2);
  else if (p.startsWith('0')) p = '2' + p;
  return 'https://wa.me/' + p + (text ? '?text=' + encodeURIComponent(text) : '');
};

export const PERMS: Record<string, string> = {
  students: 'تعديل بيانات الطلاب',
  register: 'تسجيل طلاب جدد',
  fees: 'تسجيل المصروفات',
  groups: 'إدارة المجموعات',
  attendance: 'الحضور والغياب (QR)',
  grades: 'رصد الدرجات',
  lectures: 'المحاضرات والفيديوهات',
  homework: 'الواجبات',
  exams: 'الامتحانات الإلكترونية',
  reports: 'تقارير أولياء الأمور'
};
export const SUP_DEFAULT = ['students', 'register', 'fees', 'attendance', 'lectures', 'homework', 'exams'];

/* Local storage helpers strictly for non-sensitive UI preferences (theme, local study notes) */
const mem: Record<string, string> = {};

export const lsGet = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return mem[k] ?? null;
  }
};
export const lsSet = (k: string, v: string): boolean => {
  try {
    localStorage.setItem(k, v);
    delete mem[k];
    return true;
  } catch {
    mem[k] = v;
    return false;
  }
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

export const LISTS: (keyof PlatformDB)[] = [
  'staff', 'groups', 'students', 'lectures', 'homework',
  'submissions', 'exams', 'attempts', 'grades', 'sessions',
  'attendance', 'notes', 'audit', 'examAlerts', 'feedEvents',
  'knowledgeCards', 'polls', 'transferRequests', 'parentMessages'
];

const fullDay = (d: string): string => {
  d = String(d || '').trim();
  return DAYS.find((x) => x === d || x === 'ال' + d) || d;
};

export function normalize(db: Partial<PlatformDB>): PlatformDB {
  const res = db as PlatformDB;
  LISTS.forEach((k) => {
    if (!Array.isArray(res[k])) (res as unknown as Record<string, unknown>)[k] = [];
  });
  const hasLinksProp = !!(res.settings && Array.isArray(res.settings.supportLinks));
  res.settings = Object.assign(defSettings(), res.settings || {});
  if (!hasLinksProp) {
    res.settings.supportLinks = DEF_SUPPORT_LINKS();
    if (!res.settings.supportWa) res.settings.supportWa = '201129787890';
  } else {
    res.settings.supportLinks = res.settings.supportLinks
      .map((x) => ({
        id: String(x?.id || uid('lnk')),
        label: String(x?.label || '').trim(),
        url: safeLinkUrl(String(x?.url || ''))
      }))
      .filter((x) => !!x.url);
  }
  (['studentBanner', 'teacherBanner'] as const).forEach((k) => {
    res.settings[k] = Object.assign(defSettings()[k], res.settings[k]);
  });
  res.owner = Object.assign({ code: '', name: 'د. سيد مجدي' }, res.owner || {});
  res.owner.code = String(res.owner.code || '');
  res.groups.forEach((g) => {
    if (!Array.isArray(g.days)) g.days = g.day ? String(g.day).split(/\s*[-–,،]\s*/).filter(Boolean) : [];
    g.days = g.days.map(fullDay);
    delete g.day;
    g.fee = Number(g.fee) || 0;
    g.time = g.time || '';
  });
  res.students.forEach((s) => {
    if (s.active === undefined) s.active = true;
    if (!s.payments) s.payments = {};
    s.code = Number(s.code);
    s.parentCode = Number(s.parentCode);
  });
  res.staff.forEach((m) => {
    m.code = String(m.code);
    m.perms = m.perms || [];
    m.groups = m.groups || [];
  });
  const normLevel = (lvl: unknown): QuestionLevel =>
    lvl === 'level2' || lvl === 'legend' ? lvl : 'level1';
  res.exams.forEach((e) => {
    if (e.instantFeedback === undefined) e.instantFeedback = true;
    if (e.allowRetake === undefined) e.allowRetake = true;
    e.protect = false;
    e.questions = (e.questions || []).map((q) => ({
      ...q,
      points: Number(q.points) || 1,
      level: normLevel(q.level),
      explain: String(q.explain || '').trim()
    }));
  });
  res.attempts.forEach((a) => {
    a.leaves = Math.max(0, Number(a.leaves) || 0);
    if (!a.finishedAt && a.leaves >= 3) a.leaves = 0;
  });
  res.examAlerts = (res.examAlerts || []).map((al) => ({
    ...al,
    warningNo: (Number(al.warningNo) >= 3 ? 3 : Number(al.warningNo) === 2 ? 2 : 1) as 1 | 2 | 3,
    closed: !!al.closed,
    readBy: Array.isArray(al.readBy) ? al.readBy.map(String) : []
  }));
  res.feedEvents = (res.feedEvents || []).map((ev) => ({
    ...ev,
    readBy: Array.isArray(ev.readBy) ? ev.readBy.map(String) : []
  }));
  res.knowledgeCards = (res.knowledgeCards || [])
    .filter((k) => k && k.title)
    .map((k) => ({
      id: String(k.id || uid('kc')),
      title: String(k.title || '').trim(),
      subject: String(k.subject || 'الفيزياء').trim(),
      unit: String(k.unit || 'عام').trim(),
      kind: (k.kind === 'summary' || k.kind === 'flashcard' ? k.kind : 'law') as KnowledgeCardKind,
      formula: String(k.formula || '').trim(),
      content: String(k.content || '').trim(),
      groupIds: Array.isArray(k.groupIds) ? k.groupIds.map(String).filter(Boolean) : [],
      createdBy: k.createdBy ?? 'owner',
      createdAt: String(k.createdAt || '')
    }));
  res.polls = (res.polls || [])
    .filter((p) => p && p.question && Array.isArray(p.options) && p.options.length >= 2)
    .map((p) => {
      const cleanVotes: Record<string, string> = {};
      if (p.votes && typeof p.votes === 'object' && !Array.isArray(p.votes)) {
        Object.entries(p.votes).forEach(([k, v]) => {
          if (k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && typeof v === 'string') {
            cleanVotes[k] = v;
          }
        });
      }
      return {
        id: String(p.id || uid('pl')),
        question: String(p.question || '').trim(),
        options: p.options
          .map((o, i) => ({ id: String(o?.id || 'o' + (i + 1)), text: String(o?.text || '').trim() }))
          .filter((o) => !!o.text),
        groupIds: Array.isArray(p.groupIds) ? p.groupIds.map(String).filter(Boolean) : [],
        votes: cleanVotes,
        createdAt: String(p.createdAt || ''),
        expiresAt: String(p.expiresAt || ''),
        createdBy: p.createdBy ?? 'owner'
      };
    });
  res.transferRequests = (res.transferRequests || [])
    .filter((tr) => tr && Number(tr.studentCode) > 0 && tr.toGroupId)
    .map((tr) => ({
      id: String(tr.id || uid('tr')),
      studentCode: Number(tr.studentCode),
      studentName: String(tr.studentName || ''),
      fromGroupId: String(tr.fromGroupId || ''),
      toGroupId: String(tr.toGroupId || ''),
      reason: String(tr.reason || ''),
      status: (tr.status === 'approved' || tr.status === 'rejected' ? tr.status : 'pending') as GroupTransferStatus,
      staffNote: String(tr.staffNote || ''),
      createdAt: String(tr.createdAt || ''),
      resolvedAt: tr.resolvedAt ? String(tr.resolvedAt) : undefined
    }));
  res.parentMessages = (res.parentMessages || [])
    .filter((pm) => pm && Number(pm.studentCode) > 0 && pm.text)
    .map((pm) => ({
      id: String(pm.id || uid('pm')),
      studentCode: Number(pm.studentCode),
      sender: (pm.sender === 'doctor' ? 'doctor' : 'parent') as 'parent' | 'doctor',
      senderName: String(pm.senderName || ''),
      text: String(pm.text || ''),
      at: String(pm.at || ''),
      readByStaff: !!pm.readByStaff,
      readByParent: !!pm.readByParent
    }));
  const cleanVp: Record<string, Record<string, VideoProgressItem>> = {};
  if (res.videoProgress && typeof res.videoProgress === 'object' && !Array.isArray(res.videoProgress)) {
    Object.entries(res.videoProgress).forEach(([stuKey, lecMap]) => {
      if (!/^\d{1,12}$/.test(stuKey) || !lecMap || typeof lecMap !== 'object' || Array.isArray(lecMap)) return;
      const cleanMap: Record<string, VideoProgressItem> = {};
      Object.entries(lecMap).forEach(([lecId, item]) => {
        if (!/^[a-zA-Z0-9_-]{1,64}$/.test(lecId) || !item || typeof item !== 'object') return;
        const time = Number(item.time);
        const duration = Number(item.duration);
        if (!Number.isFinite(time) || time < 0) return;
        cleanMap[lecId] = {
          time: Math.min(172800, Math.round(time * 10) / 10),
          duration: Number.isFinite(duration) && duration >= 0 ? Math.min(172800, Math.round(duration * 10) / 10) : 0,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt.slice(0, 64) : ''
        };
      });
      if (Object.keys(cleanMap).length) cleanVp[stuKey] = cleanMap;
    });
  }
  res.videoProgress = cleanVp;
  return res;
}

export function emptyDB(): PlatformDB {
  return normalize({ v: 4, settings: defSettings(), owner: { code: '', name: 'د. سيد مجدي' } });
}

/* Global mutable store populated strictly from authenticated server API */
export let DB: PlatformDB = emptyDB();
let _sc: Record<number, StudentStats> | null = null;

export function setDB(next: PlatformDB): void {
  DB = next;
  _sc = null;
}

export function clearStatsCache(): void {
  _sc = null;
}

export interface StudentStats {
  code: number;
  groupId: string;
  pct: number | null;
  att: number | null;
  overall: number | null;
  nGrades: number;
  nAtt: number;
  rankAll: number | null;
  nAll: number;
  rankGrp: number | null;
  nGrp: number;
  rankGrade: number | null;
  nGrade: number;
}

export const levelOf = (p: number | null | undefined): { k: string; c: string; t: string } =>
  p === null || p === undefined
    ? { k: 'لم يُقيَّم بعد', c: 'gray', t: 'لا توجد بيانات كافية بعد.' }
    : p >= 90
      ? { k: 'متفوق', c: 'green', t: 'أداء ممتاز يستحق التشجيع، نتمنى له الاستمرار.' }
      : p >= 75
        ? { k: 'شاطر', c: 'blue', t: 'مستوى جيد جدًا ويمكنه الوصول للتفوق بقليل من المجهود.' }
        : p >= 60
          ? { k: 'متوسط', c: 'yel', t: 'مستوى مقبول ويحتاج متابعة ومراجعة منتظمة.' }
          : p >= 40
            ? { k: 'ضعيف', c: 'orange', t: 'يحتاج اهتمامًا أكبر وانتظامًا في الحضور والمذاكرة.' }
            : { k: 'ضعيف جدًا', c: 'red', t: 'يحتاج تدخلًا عاجلًا ومتابعة يومية — نرجو التواصل مع الإدارة.' };

export const cumPct = (list: GradeItem[]): number | null => {
  const mx = list.reduce((n, g) => n + (Number(g.max) || 0), 0);
  return mx > 0 ? (list.reduce((n, g) => n + (Number(g.score) || 0), 0) / mx) * 100 : null;
};

export function allStats(): Record<number, StudentStats> {
  if (_sc) return _sc;
  const gradeTotals = new Map<number, { score: number; max: number; count: number }>();
  const attendanceTotals = new Map<number, { present: number; total: number }>();

  DB.grades.forEach((g) => {
    const k = Number(g.studentCode);
    const v = gradeTotals.get(k) || { score: 0, max: 0, count: 0 };
    v.score += Number(g.score) || 0;
    v.max += Number(g.max) || 0;
    v.count++;
    gradeTotals.set(k, v);
  });

  DB.attendance.forEach((a) => {
    const k = Number(a.studentCode);
    const v = attendanceTotals.get(k) || { present: 0, total: 0 };
    v.total++;
    if (a.status !== 'absent') v.present++;
    attendanceTotals.set(k, v);
  });

  const m: Record<number, StudentStats> = {};
  DB.students.forEach((s) => {
    const gs = gradeTotals.get(Number(s.code));
    const at = attendanceTotals.get(Number(s.code));
    const pct = gs && gs.max > 0 ? (gs.score / gs.max) * 100 : null;
    const att = at && at.total ? (at.present / at.total) * 100 : null;
    const overall = pct === null ? att : att === null ? pct : pct * 0.7 + att * 0.3;
    m[s.code] = {
      code: s.code,
      groupId: s.groupId,
      pct,
      att,
      overall,
      nGrades: gs ? gs.count : 0,
      nAtt: at ? at.total : 0,
      rankAll: null,
      nAll: 0,
      rankGrp: null,
      nGrp: 0,
      rankGrade: null,
      nGrade: 0
    };
  });

  const rank = (list: StudentStats[], rk: 'rankAll' | 'rankGrp' | 'rankGrade', nk: 'nAll' | 'nGrp' | 'nGrade') => {
    const a = list.filter((x) => x.pct !== null).sort((x, y) => y.pct! - x.pct!);
    let last: number | null = null;
    let r = 0;
    a.forEach((x, i) => {
      const v = Math.round(x.pct! * 10);
      if (v !== last) {
        r = i + 1;
        last = v;
      }
      x[rk] = r;
    });
    a.forEach((x) => (x[nk] = a.length));
  };

  const all = Object.values(m);
  rank(all, 'rankAll', 'nAll');
  const by = new Map<string, StudentStats[]>();
  const byGrade = new Map<string, StudentStats[]>();
  all.forEach((x) => {
    if (!by.has(x.groupId)) by.set(x.groupId, []);
    by.get(x.groupId)!.push(x);
    const stage = grp(x.groupId)?.grade || '';
    if (stage) {
      if (!byGrade.has(stage)) byGrade.set(stage, []);
      byGrade.get(stage)!.push(x);
    }
  });
  by.forEach((l) => rank(l, 'rankGrp', 'nGrp'));
  byGrade.forEach((l) => rank(l, 'rankGrade', 'nGrade'));
  return (_sc = m);
}

export const pctTxt = (p: number | null | undefined): string => (p === null || p === undefined ? '—' : r0(p) + '%');
export const stu = (c: number | string): StudentItem | undefined => DB.students.find((s) => s.code === Number(c));
export const grp = (id: string): GroupItem | undefined => DB.groups.find((g) => g.id === id);
export const gDays = (g: GroupItem | undefined): string[] => (g && g.days) || [];
export const grpLabel = (g: GroupItem | undefined): string => (g ? `${g.name} — ${g.grade} ${g.track}` : '—');
export const grpWhen = (g: GroupItem | undefined): string =>
  g ? (gDays(g).join(' - ') || 'الأيام غير محددة') + (g.time ? ' · ' + fmtT(g.time) : ' · الموعد غير محدد') : '';
export const paidNow = (s: StudentItem): boolean => !!(s.payments && s.payments[iso(new Date()).slice(0, 7)]);
export const monthName = (): string => new Date().toLocaleDateString('ar-EG-u-nu-latn', { month: 'long' });

export function weekReport(code: number, ws: Date) {
  const s = stu(code)!;
  const from = iso(ws);
  const to = iso(addDays(ws, 6));
  const st = allStats()[code];
  const lv = levelOf(st.overall);
  const att = DB.attendance.filter((a) => a.studentCode === code && a.date >= from && a.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
  const pres = att.filter((a) => a.status !== 'absent').length;
  const late = att.filter((a) => a.status === 'late').length;
  const abs = att.filter((a) => a.status === 'absent').length;
  const gr = DB.grades.filter((g) => g.studentCode === code && g.date >= from && g.date <= to);
  const wAvg = cumPct(gr);
  const g = grp(s.groupId);
  const text =
    `تقرير أسبوعي من منصة Super Nova\nالطالب/ة: ${s.name}\nالفترة: ${fmtDs(from)} – ${fmtDs(to)}\n` +
    `• الحضور: ${att.length ? `${pres} من ${att.length} حصة${late ? ` (تأخر ${late} مرة)` : ''}${abs ? ` — غاب ${abs}` : ''}` : 'لا توجد حصص مسجّلة هذا الأسبوع'}\n` +
    `• درجات الأسبوع: ${gr.length ? gr.map((x) => `${x.title} ${x.score}/${x.max}`).join('، ') + ` (النسبة ${r0(wAvg!)}%)` : 'لا توجد درجات هذا الأسبوع'}\n` +
    `• النسبة العامة: ${pctTxt(st.overall)} (الدرجات ${pctTxt(st.pct)} — الحضور ${pctTxt(st.att)})\n` +
    `• الترتيب في المجموعة: ${st.rankGrp ? st.rankGrp + ' من ' + st.nGrp : '—'}${g ? ` (${g.name})` : ''}\n` +
    `• مستوى الطالب: ${lv.k} — ${lv.t}\n` +
    `• المصروفات (${monthName()}): ${paidNow(s) ? 'مدفوعة' : 'غير مدفوعة'}`;
  return { from, to, att, pres, late, abs, gr, wAvg, st, lv, text };
}

export function notify(code: number, kind: string, title: string, text: string, weekKey?: string): void {
  DB.notes.push({ id: uid('n'), studentCode: code, kind, title, text, at: new Date().toISOString(), weekKey: weekKey || '' });
}

export function issueWeek(ws: Date, force?: boolean, list?: StudentItem[]): number {
  const wk = iso(ws);
  let n = 0;
  (list || DB.students).forEach((s) => {
    const i = DB.notes.findIndex((x) => x.kind === 'weekly' && x.weekKey === wk && x.studentCode === s.code);
    if (i >= 0 && !force) return;
    const r = weekReport(s.code, ws);
    if (!force && !r.att.length && !r.gr.length) return;
    if (i >= 0) DB.notes.splice(i, 1);
    notify(s.code, 'weekly', 'التقرير الأسبوعي', r.text, wk);
    n++;
  });
  return n;
}

/* =====================================================================
   Pure JS QR Code Generator (No External Libraries)
   ===================================================================== */
export const QR = (() => {
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const raw = (v: number): number => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) {
      const n = Math.floor(v / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (v >= 7) r -= 36;
    }
    return r;
  };
  const dcw = (v: number): number => Math.floor(raw(v) / 8) - ECC[v] * BLK[v];
  const mul = (x: number, y: number): number => {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  };
  const rsDiv = (d: number): number[] => {
    const r = new Array(d).fill(0);
    r[d - 1] = 1;
    let root = 1;
    for (let i = 0; i < d; i++) {
      for (let j = 0; j < d; j++) {
        r[j] = mul(r[j], root);
        if (j + 1 < d) r[j] ^= r[j + 1];
      }
      root = mul(root, 2);
    }
    return r;
  };
  const rsRem = (data: number[], div: number[]): number[] => {
    const r = new Array(div.length).fill(0);
    for (const b of data) {
      const f = b ^ r.shift()!;
      r.push(0);
      div.forEach((c, i) => (r[i] ^= mul(c, f)));
    }
    return r;
  };
  const alignPos = (v: number, size: number): number[] => {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2;
    const step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    const r = [6];
    for (let p = size - 7; r.length < n; p -= step) r.splice(1, 0, p);
    return r;
  };
  const maskFn: ((x: number, y: number) => boolean)[] = [
    (x, y) => (x + y) % 2 === 0,
    (_x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  ];

  function make(text: string): boolean[][] {
    const bytes = Array.from(new TextEncoder().encode(text));
    let ver = 1;
    for (; ver <= 10; ver++) {
      if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= dcw(ver) * 8) break;
    }
    if (ver > 10) throw new Error('QR text too long');
    const bits: number[] = [];
    const put = (v: number, l: number) => {
      for (let i = l - 1; i >= 0; i--) bits.push((v >>> i) & 1);
    };
    put(4, 4);
    put(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach((b) => put(b, 8));
    const cap = dcw(ver) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
    const data: number[] = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    const nb = BLK[ver];
    const el = ECC[ver];
    const rw = Math.floor(raw(ver) / 8);
    const ns = nb - (rw % nb);
    const sl = Math.floor(rw / nb);
    const div = rsDiv(el);
    const blocks: number[][] = [];
    let k = 0;
    for (let i = 0; i < nb; i++) {
      const d = data.slice(k, k + sl - el + (i < ns ? 0 : 1));
      k += d.length;
      const e = rsRem(d, div);
      if (i < ns) d.push(0);
      blocks.push(d.concat(e));
    }
    const all: number[] = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((b, j) => {
        if (i !== sl - el || j >= ns) all.push(b[i]);
      });
    }
    const size = ver * 4 + 17;
    const M = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    const F = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    const setF = (x: number, y: number, v: boolean) => {
      M[y][x] = v;
      F[y][x] = true;
    };
    for (let i = 0; i < size; i++) {
      setF(6, i, i % 2 === 0);
      setF(i, 6, i % 2 === 0);
    }
    const finder = (cx: number, cy: number) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          const x = cx + dx;
          const y = cy + dy;
          if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4);
        }
      }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    const ap = alignPos(ver, size);
    const na = ap.length;
    for (let i = 0; i < na; i++) {
      for (let j = 0; j < na; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) setF(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    const fmt = (mask: number) => {
      let rem = mask;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const b = ((mask << 10) | rem) ^ 0x5412;
      const g = (i: number) => ((b >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, g(i));
      setF(8, 7, g(6));
      setF(8, 8, g(7));
      setF(7, 8, g(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, g(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, g(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, g(i));
      setF(8, size - 8, true);
    };
    fmt(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const b = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const c = ((b >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const bb = Math.floor(i / 3);
        setF(a, bb, c);
        setF(bb, a, c);
      }
    }
    let bi = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const up = ((right + 1) & 2) === 0;
          const y = up ? size - 1 - vert : vert;
          if (!F[y][x] && bi < all.length * 8) {
            M[y][x] = ((all[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0;
            bi++;
          }
        }
      }
    }
    const apply = (m: number) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (!F[y][x] && maskFn[m](x, y)) M[y][x] = !M[y][x];
        }
      }
    };
    const penalty = () => {
      let p = 0;
      const lines: string[] = [];
      for (let y = 0; y < size; y++) lines.push(M[y].map((v) => (v ? 1 : 0)).join(''));
      for (let x = 0; x < size; x++) {
        let s = '';
        for (let y = 0; y < size; y++) s += M[y][x] ? 1 : 0;
        lines.push(s);
      }
      for (const s of lines) {
        const rn = s.match(/0{5,}|1{5,}/g);
        if (rn) rn.forEach((r) => (p += r.length - 2));
        const f = s.match(/(?=(10111010000|00001011101))/g);
        if (f) p += f.length * 40;
      }
      for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
          const c = M[y][x];
          if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3;
        }
      }
      let dk = 0;
      M.forEach((r) => r.forEach((v) => { if (v) dk++; }));
      const t = size * size;
      return p + (Math.ceil(Math.abs(dk * 20 - t * 10) / t) - 1) * 10;
    };
    let best = 0;
    let bp = Infinity;
    for (let m = 0; m < 8; m++) {
      apply(m);
      fmt(m);
      const p = penalty();
      if (p < bp) {
        bp = p;
        best = m;
      }
      apply(m);
    }
    apply(best);
    fmt(best);
    return M;
  }

  function svg(text: string, ink?: string): string {
    const M = make(text);
    const n = M.length;
    const q = 4;
    let d = '';
    M.forEach((r, y) => {
      let x = 0;
      while (x < n) {
        if (r[x]) {
          let e = x;
          while (e < n && r[e]) e++;
          d += `M${x + q} ${y + q}h${e - x}v1h-${e - x}z`;
          x = e;
        } else x++;
      }
    });
    return `<svg viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="${ink || '#0e2238'}"/></svg>`;
  }

  return { make, svg };
})();

/* ---------- Pure-JS Code 128B Linear Barcode SVG Generator ---------- */
export const BARCODE = (() => {
  const PATTERNS = [
    '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
    '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
    '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
    '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
    '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
    '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232','2331112'
  ];

  function encode(raw: string): string {
    const clean = String(raw || '').replace(/[^\x20-\x7e]/g, '') || '000000';
    const codes: number[] = [104];
    let sum = 104;
    for (let i = 0; i < clean.length; i++) {
      const v = clean.charCodeAt(i) - 32;
      codes.push(v);
      sum += v * (i + 1);
    }
    codes.push(sum % 103);
    codes.push(106);
    return codes.map((c) => PATTERNS[c]).join('');
  }

  function svg(raw: string, ink = '#0e2238'): string {
    const clean = String(raw || '').trim() || '000000';
    const widths = encode(clean);
    const quiet = 10;
    let totalModules = quiet * 2;
    for (let i = 0; i < widths.length; i++) totalModules += Number(widths[i]);

    const barH = 68;
    const padTop = 8;
    const totalH = barH + padTop * 2;
    let x = quiet;
    let d = '';
    for (let i = 0; i < widths.length; i++) {
      const w = Number(widths[i]);
      if (i % 2 === 0) {
        d += `M${x} ${padTop}h${w}v${barH}h-${w}z`;
      }
      x += w;
    }
    return `<svg viewBox="0 0 ${totalModules} ${totalH}" preserveAspectRatio="none" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#ffffff"/><path d="${d}" fill="${ink}"/></svg>`;
  }

  return { svg };
})();
