import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource
} from '@zxing/library';
import { mountSuperNovaHero, type HeroController, type LoginRoleTab } from './heroSlider';
import { championRobinSvg, ic, SN_LOGO_SRC, snLogoSvg } from './icons';
import {
  ALLDAYS,
  BARCODE,
  DB,
  DAYS,
  PERMS,
  QR,
  STAGES,
  SUP_DEFAULT,
  TRACKS,
  addDays,
  allStats,
  avg,
  clearStatsCache,
  detectLinkMeta,
  digits,
  emptyDB,
  esc,
  fmtD,
  fmtDs,
  fmtT,
  gDays,
  grp,
  grpLabel,
  grpWhen,
  hm,
  iso,
  issueWeek,
  levelOf,
  lsGet,
  lsSet,
  maskFirstFather,
  monthName,
  normalize,
  normalizeVideoInput,
  notify,
  pad,
  paidNow,
  pctTxt,
  r0,
  safeLinkUrl,
  safeUrl,
  setDB,
  short,
  stripMediaToken,
  stu,
  toEn,
  uid,
  waLink,
  weekReport,
  weekStart,
  ytId,
  type AttendanceItem,
  type ExamAlertItem,
  type ExamItem,
  type FeedCategory,
  type FeedEventItem,
  type GroupTransferRequest,
  type KnowledgeCard,
  type KnowledgeCardKind,
  type LectureItem,
  type ParentMessage,
  type PlatformDB,
  type PollItem,
  type QuestionItem,
  type QuestionLevel,
  type SessionItem,
  type StaffMember,
  type StudentItem,
  type SupportLinkItem,
  type VideoProgressItem
} from './store';

/* ---------- Global Window Hook Registry ---------- */
declare global {
  interface Window {
    SN: Record<string, (...args: any[]) => any>;
    jsQR?: (data: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
    BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
  }
}

const $ = (id: string) => document.getElementById(id);
const val = (id: string): string => ((($(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null)?.value) ?? '').trim();
const checked = (name: string): string[] =>
  Array.from(document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)).map((i) => i.value);
const jsArg = (s: unknown): string =>
  esc(String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]+/g, ' '));

/* ---------- Session & Auth State ---------- */
type RoleType = 'student' | 'parent' | 'teacher' | 'supervisor' | 'owner' | null;

interface AppState {
  role: RoleType;
  code: string | number | null;
  tab: string;
  loginAt: number;
}

let S: AppState = { role: null, code: null, tab: 'home', loginAt: 0 };
let heroCtrl: HeroController | null = null;

const ROLE_TXT: Record<string, string> = {
  student: 'طالب',
  parent: 'ولي أمر',
  teacher: 'دكتور',
  supervisor: 'مشرف',
  owner: 'د. سيد مجدي'
};

const sameCode = (a: unknown, b: unknown): boolean => String(a).toLowerCase() === String(b).toLowerCase();
const normStaff = (s: unknown): string => toEn(s).replace(/[^A-Za-z0-9]/g, '').slice(0, 12);

function staffUser(): (Omit<StaffMember, 'role'> & { role: 'owner' | 'teacher' | 'supervisor' }) | null {
  if (S.role === 'owner') {
    return {
      id: 'owner',
      code: DB.owner.code,
      role: 'owner',
      name: DB.owner.name,
      perms: Object.keys(PERMS),
      groups: [],
      subject: 'الفيزياء'
    };
  }
  const m = DB.staff.find((x) => sameCode(x.code, S.code) && x.role === S.role);
  return m || null;
}

const can = (p: string): boolean => {
  const u = staffUser();
  return !!u && (u.role === 'owner' || (u.perms || []).includes(p));
};

const myGroups = () => {
  const u = staffUser();
  if (!u || u.role === 'owner' || !(u.groups && u.groups.length)) return DB.groups;
  const ids = new Set(u.groups);
  return DB.groups.filter((g) => ids.has(g.id));
};

const myStudents = () => {
  const ids = new Set(myGroups().map((g) => g.id));
  return DB.students.filter((s) => ids.has(s.groupId));
};

const codeTaken = (c: unknown): boolean => {
  const s = String(c);
  return (
    sameCode(DB.owner.code, s) ||
    DB.staff.some((x) => sameCode(x.code, s)) ||
    DB.students.some((x) => String(x.code) === s || String(x.parentCode) === s)
  );
};

function genCode(len: number): number {
  let c: number;
  const min = Math.pow(10, len - 1);
  const span = 9 * min;
  do {
    if (window.crypto?.getRandomValues) {
      const random = new Uint32Array(1);
      window.crypto.getRandomValues(random);
      c = min + (random[0] % span);
    } else {
      c = Math.floor(min + Math.random() * span);
    }
  } while (codeTaken(c));
  return c;
}

function genStaffCode(): string {
  const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let c = '';
  do {
    const b = new Uint8Array(6);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (let i = 0; i < 6; i++) b[i] = Math.floor(Math.random() * 256);
    c = Array.from(b, (x) => ch[x % ch.length]).join('');
  } while (codeTaken(c));
  return c;
}

const TOKEN_STORE = 'sn_tok';
const ROLE_STORE = 'sn_meta';

function readSessStore(k: string): string {
  try {
    return sessionStorage.getItem(k) || '';
  } catch {
    return '';
  }
}

function writeSessStore(k: string, v: string) {
  try {
    if (v) sessionStorage.setItem(k, v);
    else sessionStorage.removeItem(k);
  } catch {
    /* ignore in restricted frames */
  }
}

let authToken = readSessStore(TOKEN_STORE);

function setSessionAuth(token: string, meta?: { role: RoleType; code: string | number | null; loginAt: number }) {
  authToken = token;
  writeSessStore(TOKEN_STORE, token);
  if (token && meta) {
    writeSessStore(ROLE_STORE, JSON.stringify(meta));
  } else {
    writeSessStore(ROLE_STORE, '');
  }
}

async function apiFetch<T = any>(url: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T }> {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined)
  };
  if (authToken) headers['Authorization'] = 'Bearer ' + authToken;
  if (init.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';

  const r = await fetch(url, { ...init, headers });
  let data: any = null;
  try {
    data = await r.json();
  } catch {
    data = {};
  }
  if (r.status === 401 && S.role && !url.includes('/api/auth/')) {
    toast('انتهت صلاحية الجلسة — سجل الدخول مرة أخرى', 'err');
    void logout(true);
  }
  return { ok: r.ok, status: r.status, data };
}

let saveInFlight: Promise<void> | null = null;
let saveQueued = false;

async function syncStaffSave() {
  if (!authToken || !['owner', 'teacher', 'supervisor'].includes(S.role || '')) return;
  if (saveInFlight) {
    saveQueued = true;
    return saveInFlight;
  }
  saveInFlight = (async () => {
    do {
      saveQueued = false;
      try {
        const res = await apiFetch<{ ok?: boolean; error?: string; newToken?: string; db?: PlatformDB }>('/api/portal/save', {
          method: 'POST',
          body: JSON.stringify({ db: DB })
        });
        if (!res.ok) {
          toast(res.data?.error || 'تعذر حفظ التعديلات على الخادم', 'err');
        } else if (res.data?.newToken) {
          setSessionAuth(res.data.newToken, { role: S.role, code: S.code, loginAt: S.loginAt });
        }
      } catch {
        toast('تعذر الاتصال بالخادم أثناء الحفظ', 'err');
      }
    } while (saveQueued);
  })().finally(() => {
    saveInFlight = null;
  });
  return saveInFlight;
}

function save() {
  void syncStaffSave();
}

/* ---------- Toast, Modal, Confirm, Copy, Download ---------- */
function toast(msg: string, type = '') {
  const root = $('toast-root');
  if (!root) return;
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  root.appendChild(t);
  setTimeout(() => t.remove(), 3300);
}

let modalCloseCb: (() => void) | null = null;
let confirmCb: (() => void) | null = null;

function openModal(title: string, html: string, wide = false) {
  const mr = $('modal-root');
  if (!mr) return;
  if (heroCtrl) heroCtrl.setModalPaused(true);
  mr.innerHTML = `<div class="ov" onmousedown="if(event.target===this)window.SN.closeModal()"><div class="md ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><div class="md-h"><h3>${title}</h3><button class="x" onclick="window.SN.closeModal()" aria-label="إغلاق">${ic('x')}</button></div><div id="modal-body">${html}</div></div></div>`;
}

function closeModal() {
  const mr = $('modal-root');
  if (mr) mr.innerHTML = '';
  if (heroCtrl) heroCtrl.setModalPaused(false);
  if (modalCloseCb) {
    const f = modalCloseCb;
    modalCloseCb = null;
    f();
  }
}

function ask(msg: string, cb: () => void, yes = 'نعم، تأكيد') {
  confirmCb = cb;
  openModal(
    'تأكيد',
    `<p style="margin-bottom:16px">${msg}</p><div class="row"><button class="btn red" onclick="window.SN._runConfirm()">${yes}</button><button class="btn gray" onclick="window.SN.closeModal()">إلغاء</button></div>`
  );
}

function copyText(t: string) {
  const done = () => toast('تم النسخ', 'ok');
  const fb = () => {
    const a = document.createElement('textarea');
    a.value = t;
    document.body.appendChild(a);
    a.select();
    try {
      document.execCommand('copy');
      done();
    } catch {
      /* ignore */
    }
    a.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(t).then(done, fb);
  } else fb();
}

function download(name: string, text: string, mime = 'text/plain') {
  const b = new Blob(['\uFEFF' + text], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

/* ---------- Shared HTML Helpers ---------- */
const badge = (t: string, c = 'blue') => `<span class="badge b-${c}">${esc(t)}</span>`;
const empty = (m: string, i = 'inbox') => `<div class="empty">${ic(i)}${m}</div>`;
const lvBadge = (lv: { k: string; c: string }) => badge(lv.k, lv.c);
const bar = (p: number | null, c = 'teal') =>
  `<div class="bar"><i style="width:${Math.max(0, Math.min(100, p || 0))}%;background:var(--${c})"></i></div>`;

/* ---------- Multi-Ratio Lecture Video Player & Timestamp Resume ---------- */
let vpSeq = 0;
const ytPlayers = new Map<string, any>();
const ytReadySet = new Set<string>();
const ytPendingPlay = new Set<string>();
const vpHudTimers = new Map<string, number>();
const vpTopMaskTimers = new Map<string, number>();
const vpScrubbing = new Set<string>();
const vpScrubSeekThrottle = new Map<string, number>();
const vpTipHideTimers = new Map<string, number>();
const vpPreviewVideos = new Map<string, HTMLVideoElement>();
const vpChaptersMap = new Map<string, LectureChapter[]>();
const vpDirectSrcMap = new Map<string, string>();
const vpDurationCache = new Map<string, number>();
const vpProgressMeta = new Map<
  string,
  { lecId: string; lastTime: number; duration: number; lastSyncAt: number; lastSyncedTime: number }
>();
let ytApiLoading: Promise<boolean> | null = null;
let vpFsListenerBound = false;
let vpGlobalLifecycleBound = false;

function vpLocalKey(): string {
  return S.role === 'student' && S.code ? `sn_vp_${S.code}` : '';
}

function readLocalVpMap(): Record<string, VideoProgressItem> {
  const key = vpLocalKey();
  if (!key) return {};
  try {
    const raw = lsGet(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function getLectureProgress(lecId: string): VideoProgressItem | null {
  if (!lecId || S.role !== 'student' || !S.code) return null;
  const stuKey = String(S.code);
  const srv = DB.videoProgress?.[stuKey]?.[lecId] || null;
  const loc = readLocalVpMap()[lecId] || null;
  if (srv && loc) {
    const srvTs = Date.parse(srv.updatedAt || '') || 0;
    const locTs = Date.parse(loc.updatedAt || '') || 0;
    return locTs > srvTs ? loc : srv;
  }
  return srv || loc || null;
}

function isLectureCompleted(vp: VideoProgressItem | null): boolean {
  if (!vp || !Number.isFinite(vp.time)) return false;
  return vp.duration > 15 && vp.time >= Math.max(vp.duration - 10, vp.duration * 0.94);
}

function getResumeSeconds(vp: VideoProgressItem | null): number {
  if (!vp || !Number.isFinite(vp.time) || vp.time <= 2) return 0;
  if (isLectureCompleted(vp)) return 0;
  return Math.floor(vp.time);
}

function saveLectureProgress(lecId: string, timeRaw: number, durationRaw: number, immediate = false, vpId = '') {
  if (!lecId || S.role !== 'student' || !S.code) return;
  if (!Number.isFinite(timeRaw) || timeRaw < 0) return;
  const cleanTime = Math.min(172800, Math.round(timeRaw * 10) / 10);
  const cleanDur = Number.isFinite(durationRaw) && durationRaw >= 0 ? Math.min(172800, Math.round(durationRaw * 10) / 10) : 0;
  const entry: VideoProgressItem = {
    time: cleanTime,
    duration: cleanDur,
    updatedAt: new Date().toISOString()
  };

  const stuKey = String(S.code);
  DB.videoProgress = DB.videoProgress || {};
  DB.videoProgress[stuKey] = DB.videoProgress[stuKey] || {};
  DB.videoProgress[stuKey][lecId] = entry;

  const lKey = vpLocalKey();
  if (lKey) {
    const map = readLocalVpMap();
    map[lecId] = entry;
    lsSet(lKey, JSON.stringify(map));
  }

  const meta = vpId
    ? vpProgressMeta.get(vpId) || { lecId, lastTime: cleanTime, duration: cleanDur, lastSyncAt: 0, lastSyncedTime: -1 }
    : { lecId, lastTime: cleanTime, duration: cleanDur, lastSyncAt: 0, lastSyncedTime: -1 };
  meta.lastTime = cleanTime;
  if (cleanDur > 0) meta.duration = cleanDur;

  const now = Date.now();
  const changedEnough = Math.abs(cleanTime - meta.lastSyncedTime) >= 2 || (cleanTime === 0 && meta.lastSyncedTime > 0);
  const dueByInterval = now - meta.lastSyncAt >= 5000;
  if (!immediate && (!changedEnough || !dueByInterval)) {
    if (vpId) vpProgressMeta.set(vpId, meta);
    return;
  }
  if (immediate && meta.lastSyncedTime === cleanTime && cleanTime > 0 && now - meta.lastSyncAt < 800) {
    return;
  }

  meta.lastSyncAt = now;
  meta.lastSyncedTime = cleanTime;
  if (vpId) vpProgressMeta.set(vpId, meta);

  if (!authToken) return;
  void fetch('/api/portal/student-action', {
    method: 'POST',
    keepalive: immediate,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + authToken
    },
    body: JSON.stringify({
      action: 'save_video_progress',
      lecId,
      time: cleanTime,
      duration: cleanDur
    })
  }).catch(() => {
    /* local backup preserved */
  });
}

function flushAllVideoProgress(immediate = true) {
  if (S.role !== 'student' || !S.code) return;
  document.querySelectorAll<HTMLElement>('.sn-vplayer[data-vp-lec]').forEach((wrap) => {
    const vpId = wrap.dataset.vpId || '';
    const lecId = wrap.dataset.vpLec || '';
    if (!lecId) return;
    const vid = wrap.querySelector<HTMLVideoElement>('video');
    if (vid && Number.isFinite(vid.currentTime)) {
      const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
      if (vid.currentTime > 0 || dur > 0) {
        saveLectureProgress(lecId, vid.currentTime, dur, immediate, vpId);
      }
      return;
    }
    const ytp = ytPlayers.get(vpId);
    if (ytp && ytReadySet.has(vpId) && typeof ytp.getCurrentTime === 'function') {
      try {
        const cur = Number(ytp.getCurrentTime()) || 0;
        const dur = Number(ytp.getDuration?.() || 0);
        if (cur > 0 || dur > 0) {
          saveLectureProgress(lecId, cur, dur, immediate, vpId);
        }
      } catch {
        /* ignore */
      }
    }
  });
}

function disposeVpPreviewVideo(vpId: string) {
  const pv = vpPreviewVideos.get(vpId);
  if (pv) {
    try {
      pv.pause();
      pv.removeAttribute('src');
      pv.load();
    } catch {
      /* ignore */
    }
    vpPreviewVideos.delete(vpId);
  }
}

function cleanupOrphanedVideoPlayers() {
  const allIds = new Set<string>([
    ...ytPlayers.keys(),
    ...vpPreviewVideos.keys(),
    ...vpChaptersMap.keys(),
    ...vpDirectSrcMap.keys(),
    ...vpDurationCache.keys()
  ]);
  for (const vpId of allIds) {
    const el = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
    if (!el || !document.contains(el)) {
      const player = ytPlayers.get(vpId);
      if (player) {
        try {
          player?.destroy?.();
        } catch {
          /* ignore */
        }
        ytPlayers.delete(vpId);
      }
      ytReadySet.delete(vpId);
      ytPendingPlay.delete(vpId);
      vpScrubbing.delete(vpId);
      vpScrubSeekThrottle.delete(vpId);
      vpChaptersMap.delete(vpId);
      vpDirectSrcMap.delete(vpId);
      vpDurationCache.delete(vpId);
      disposeVpPreviewVideo(vpId);
      clearVpHudTimer(vpId);
      const tTid = vpTopMaskTimers.get(vpId);
      if (tTid) {
        window.clearTimeout(tTid);
        vpTopMaskTimers.delete(vpId);
      }
      const tipTid = vpTipHideTimers.get(vpId);
      if (tipTid) {
        window.clearTimeout(tipTid);
        vpTipHideTimers.delete(vpId);
      }
      vpProgressMeta.delete(vpId);
    }
  }
}

function ensureVpGlobalLifecycle() {
  if (vpGlobalLifecycleBound) return;
  vpGlobalLifecycleBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushAllVideoProgress(true);
  });
  window.addEventListener('pagehide', () => {
    flushAllVideoProgress(true);
  });
}

function ensureYouTubeAPI(): Promise<boolean> {
  if ((window as any).YT && typeof (window as any).YT.Player === 'function') {
    return Promise.resolve(true);
  }
  if (ytApiLoading) return ytApiLoading;
  ytApiLoading = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (!ok) ytApiLoading = null;
      resolve(ok);
    };

    const prev = (window as any).onYouTubeIframeAPIReady;
    (window as any).onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') {
        try { prev(); } catch {}
      }
      if ((window as any).YT && typeof (window as any).YT.Player === 'function') {
        finish(true);
      }
    };

    if (!document.querySelector('script[data-sn-yt-api="1"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.dataset.snYtApi = '1';
      s.onerror = () => finish(false);
      document.head.appendChild(s);
    }

    const started = Date.now();
    const poll = window.setInterval(() => {
      if ((window as any).YT && typeof (window as any).YT.Player === 'function') {
        window.clearInterval(poll);
        finish(true);
      } else if (Date.now() - started > 7500) {
        window.clearInterval(poll);
        finish(false);
      }
    }, 120);
  });
  return ytApiLoading;
}

function isDirectVideoUrl(u: string): boolean {
  if (/^\/api\/videos\//i.test(u)) return true;
  if (/dropbox\.com\/.*(?:raw=1|dl=1)/i.test(u)) return true;
  if (/archive\.org\/download\//i.test(u)) return true;
  const clean = u.split('?')[0].split('#')[0].toLowerCase();
  return /\.(mp4|webm|ogg|mov|m4v|m3u8)$/.test(clean);
}

function vimeoEmbedUrl(u: string): string | null {
  const s = String(u || '').trim();
  const pm = s.match(/player\.vimeo\.com\/video\/(\d{6,})(?:\?(.*))?/i);
  if (pm) {
    const hMatch = (pm[2] || '').match(/(?:^|&)h=([a-zA-Z0-9]+)/);
    const h = hMatch ? hMatch[1] : '';
    return `https://player.vimeo.com/video/${pm[1]}?${h ? `h=${h}&` : ''}title=0&byline=0&portrait=0`;
  }
  const m = s.match(/vimeo\.com\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/|video\/)?(\d{6,})(?:\/([a-zA-Z0-9]{6,}))?/i);
  if (!m) return null;
  let h = m[2] || '';
  if (!h) {
    const qh = s.match(/[?&]h=([a-zA-Z0-9]+)/);
    if (qh) h = qh[1];
  }
  return `https://player.vimeo.com/video/${m[1]}?${h ? `h=${h}&` : ''}title=0&byline=0&portrait=0`;
}

function gdriveEmbedUrl(u: string): string | null {
  const s = String(u || '').trim();
  const m = s.match(/(?:drive\.google\.com\/(?:file\/d\/|open\?(?:.*&)?id=|uc\?(?:.*&)?id=)|drive\.usercontent\.google\.com\/download\?(?:.*&)?id=)([a-zA-Z0-9_-]{12,})/i);
  return m ? `https://drive.google.com/file/d/${m[1]}/preview` : null;
}

function loomEmbedUrl(u: string): string | null {
  const m = String(u || '').match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9]{12,})/i);
  return m ? `https://www.loom.com/embed/${m[1]}` : null;
}

function dailymotionEmbedUrl(u: string): string | null {
  const m = String(u || '').match(/(?:dailymotion\.com\/(?:video|embed\/video)\/|dai\.ly\/)([a-zA-Z0-9]+)/i);
  return m ? `https://www.dailymotion.com/embed/video/${m[1]}` : null;
}

function streamableEmbedUrl(u: string): string | null {
  const m = String(u || '').match(/streamable\.com\/(?:e\/|o\/)?([a-zA-Z0-9]{4,})/i);
  return m ? `https://streamable.com/e/${m[1]}` : null;
}

function bunnyOrCfEmbedUrl(u: string): string | null {
  const s = String(u || '').trim();
  if (/^https?:\/\/iframe\.mediadelivery\.net\/embed\//i.test(s)) return s;
  if (/^https?:\/\/(?:customer-[a-z0-9-]+\.)?cloudflarestream\.com\/([a-zA-Z0-9_-]+)\/iframe/i.test(s)) return s;
  if (/^https?:\/\/(?:watch\.)?(?:videodelivery\.net|cloudflarestream\.com)\/([a-zA-Z0-9_-]{16,})/i.test(s)) {
    const id = s.match(/\/([a-zA-Z0-9_-]{16,})/)?.[1];
    return id ? `https://iframe.videodelivery.net/${id}` : null;
  }
  return null;
}

function archiveEmbedUrl(u: string): string | null {
  const m = String(u || '').match(/archive\.org\/(?:embed|details)\/([a-zA-Z0-9_.-]+)/i);
  return m ? `https://archive.org/embed/${m[1]}` : null;
}

function isSupportedLectureVideo(u: string): boolean {
  const clean = normalizeVideoInput(u);
  if (!safeUrl(clean)) return false;
  return !!(
    ytId(clean) ||
    vimeoEmbedUrl(clean) ||
    gdriveEmbedUrl(clean) ||
    loomEmbedUrl(clean) ||
    dailymotionEmbedUrl(clean) ||
    streamableEmbedUrl(clean) ||
    bunnyOrCfEmbedUrl(clean) ||
    archiveEmbedUrl(clean) ||
    isDirectVideoUrl(clean)
  );
}

interface LectureChapter {
  sec: number;
  label: string;
  timeText: string;
}

function extractLectureChapters(l: { desc?: string; support?: string }): LectureChapter[] {
  const src = `${l.desc || ''}\n${l.support || ''}`;
  if (!src.trim()) return [];
  const seen = new Set<number>();
  const out: LectureChapter[] = [];
  const lines = src.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = toEn(rawLine).trim();
    if (!line) continue;
    const m = line.match(/^(?:[-•*]\s*)?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\s*[-–—|:]\s*|\s+)(.+)$/);
    if (!m) continue;
    const h = m[1] ? Number(m[1]) : 0;
    const min = Number(m[2]);
    const sec = Number(m[3]);
    if (min >= 60 || sec >= 60) continue;
    const total = h * 3600 + min * 60 + sec;
    if (seen.has(total)) continue;
    seen.add(total);
    const label = m[4].trim().slice(0, 64);
    if (!label) continue;
    out.push({ sec: total, label, timeText: fmtSec(total) });
    if (out.length >= 16) break;
  }
  return out;
}

function fmtSec(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function vpRatio(vpId: string, ratio: '16x9' | '9x16' | '4x3') {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  wrap.classList.remove('is-ratio-16x9', 'is-ratio-9x16', 'is-ratio-4x3');
  wrap.classList.add('is-ratio-' + ratio);
  wrap.querySelectorAll<HTMLButtonElement>('[data-vp-ratio]').forEach((b) => {
    b.classList.toggle('on', b.dataset.vpRatio === ratio);
  });
}

function vpSpeed(vpId: string, rateRaw: string | number) {
  const rate = Number(rateRaw) || 1;
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid) vid.playbackRate = rate;
  const ytp = ytPlayers.get(vpId);
  try {
    if (ytp && typeof ytp.setPlaybackRate === 'function') ytp.setPlaybackRate(rate);
  } catch {
    /* ignore */
  }
  const iframe = wrap.querySelector<HTMLIFrameElement>('iframe');
  if (iframe?.contentWindow) {
    try {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'setPlaybackRate', args: [rate] }), '*');
    } catch {
      /* ignore */
    }
  }
  toast(`سرعة التشغيل: ${rate}x`, 'ok');
}

function vpQuality(vpId: string, quality: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const labels: Record<string, string> = {
    default: 'تلقائي',
    hd1080: '1080p HD',
    hd720: '720p HD',
    large: '480p',
    medium: '360p'
  };
  const ytp = ytPlayers.get(vpId);
  try {
    if (ytp && typeof ytp.setPlaybackQuality === 'function') ytp.setPlaybackQuality(quality);
  } catch {
    /* ignore */
  }
  const iframe = wrap.querySelector<HTMLIFrameElement>('iframe');
  if (iframe?.contentWindow) {
    try {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'setPlaybackQuality', args: [quality] }), '*');
    } catch {
      /* ignore */
    }
  }
  const qBadge = wrap.querySelector<HTMLElement>('[data-vp-qbadge]');
  if (qBadge) qBadge.textContent = labels[quality] || quality;
  toast(`الجودة المختارة: ${labels[quality] || quality}`, 'ok');
}

function clearVpHudTimer(vpId: string) {
  const tid = vpHudTimers.get(vpId);
  if (tid) {
    window.clearTimeout(tid);
    vpHudTimers.delete(vpId);
  }
}

function vpShowHud(vpId: string, autoHideMs = 3000) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  wrap.classList.remove('is-hud-hidden');
  clearVpHudTimer(vpId);
  if (wrap.classList.contains('is-playing') && autoHideMs > 0) {
    const tid = window.setTimeout(() => {
      vpHudTimers.delete(vpId);
      const cur = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
      if (!cur || !cur.classList.contains('is-playing')) return;
      const active = document.activeElement;
      if (active && cur.contains(active) && active.tagName === 'SELECT') return;
      cur.classList.add('is-hud-hidden');
    }, autoHideMs);
    vpHudTimers.set(vpId, tid);
  }
}

function vpHideHud(vpId: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  clearVpHudTimer(vpId);
  if (wrap.classList.contains('is-playing')) {
    wrap.classList.add('is-hud-hidden');
  }
}

function vpToggleHud(vpId: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  if (!wrap.classList.contains('is-playing')) {
    vpTogglePlay(vpId);
    return;
  }
  if (wrap.classList.contains('is-hud-hidden')) {
    vpShowHud(vpId, 3200);
  } else {
    vpHideHud(vpId);
  }
}

function vpPingHud(vpId: string) {
  vpShowHud(vpId, 3600);
}

function vpFlashYtTopMask(vpId: string, ms = 4400) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap || !wrap.dataset.vpYt) return;
  wrap.classList.add('is-yt-mask');
  const prev = vpTopMaskTimers.get(vpId);
  if (prev) window.clearTimeout(prev);
  const tid = window.setTimeout(() => {
    vpTopMaskTimers.delete(vpId);
    const cur = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
    if (cur) cur.classList.remove('is-yt-mask');
  }, ms);
  vpTopMaskTimers.set(vpId, tid);
}

function setVpPlayUI(wrap: HTMLElement, playing: boolean) {
  const vpId = wrap.dataset.vpId || '';
  wrap.classList.toggle('is-playing', playing);
  if (playing) {
    wrap.classList.add('has-started');
    wrap.classList.remove('is-ended');
  }
  const btn = wrap.querySelector<HTMLButtonElement>('[data-vp-playbtn]');
  if (btn) btn.innerHTML = playing ? ic('pause') : ic('play');
  const cbtn = wrap.querySelector<HTMLButtonElement>('[data-vp-centerplay]');
  if (cbtn) cbtn.innerHTML = playing ? ic('pause') : ic('play');
  const playTxt = wrap.querySelector<HTMLElement>('.sn-vp-play-txt');
  if (playTxt && !playing && wrap.classList.contains('has-started') && !wrap.classList.contains('is-ended')) {
    playTxt.textContent = 'متابعة التشغيل';
  }
  if (playing) {
    vpFlashYtTopMask(vpId, 4400);
    vpShowHud(vpId, 2600);
  } else {
    clearVpHudTimer(vpId);
    wrap.classList.remove('is-hud-hidden');
  }
}

let pendingAutoPlayLecId = '';

function shouldAutoLandscape(): boolean {
  return window.innerWidth <= 960 || window.innerHeight > window.innerWidth;
}

function syncAutoLandscapeOrientation() {
  const isPortrait = window.innerHeight > window.innerWidth;
  document.querySelectorAll<HTMLElement>('.sn-vplayer.is-fullscreen').forEach((wrap) => {
    const want = wrap.dataset.vpAutoland === '1';
    wrap.classList.toggle('is-auto-landscape', want && isPortrait);
  });
}

function activateFallbackYtIframe(wrap: HTMLElement, vpId: string, yt: string, autoplay = false, useStandardHost = false) {
  if (wrap.dataset.vpFallback === '1' && !useStandardHost) return;
  wrap.dataset.vpFallback = '1';
  wrap.classList.remove('is-loading');
  wrap.classList.add('is-fallback-native');
  const mount = document.getElementById('yt-mount-' + vpId);
  if (mount) {
    const originParam = encodeURIComponent(window.location.origin);
    const resumeSec = Math.max(0, Math.floor(Number(wrap.dataset.vpResume || 0)));
    const startParam = resumeSec > 2 ? `&start=${resumeSec}` : '';
    const hostBase = useStandardHost ? 'https://www.youtube.com' : 'https://www.youtube-nocookie.com';
    mount.innerHTML = `<iframe class="sn-vp-iframe" src="${hostBase}/embed/${esc(yt)}?rel=0&playsinline=1&controls=1&modestbranding=1&iv_load_policy=3&autoplay=${autoplay ? '1' : '0'}${startParam}&origin=${originParam}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen title="مشغل Super Nova"></iframe>`;
  }
  if (autoplay) setVpPlayUI(wrap, true);
}

function vpRetryYtStandard(vpId: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const yt = wrap.dataset.vpYt || '';
  if (!yt) return;
  wrap.querySelectorAll('.sn-vp-err-note').forEach((el) => el.remove());
  const old = ytPlayers.get(vpId);
  try {
    old?.destroy?.();
  } catch {}
  ytPlayers.delete(vpId);
  ytReadySet.delete(vpId);
  activateFallbackYtIframe(wrap, vpId, yt, true, true);
  toast('تم التبديل إلى مشغل يوتيوب القياسي', 'ok');
}

function vpJumpChapter(lecId: string, secRaw: number) {
  const sec = Math.max(0, Math.floor(Number(secRaw) || 0));
  const wrap = document.querySelector<HTMLElement>(`#sn-lec-theater .sn-vplayer[data-vp-lec="${lecId}"]`);
  if (!wrap) return;
  const vpId = wrap.dataset.vpId || '';
  wrap.dataset.vpResume = String(sec);
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid) {
    try {
      vid.currentTime = sec;
      if (vid.paused) vid.play().catch(() => {});
      setVpPlayUI(wrap, true);
      if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
        vpEnterFullscreen(wrap, true);
      }
      saveLectureProgress(lecId, sec, vid.duration, true, vpId);
    } catch {}
    return;
  }
  const ytp = ytPlayers.get(vpId);
  if (ytp && ytReadySet.has(vpId) && typeof ytp.seekTo === 'function') {
    try {
      ytp.seekTo(sec, true);
      ytp.playVideo?.();
      setVpPlayUI(wrap, true);
      if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
        vpEnterFullscreen(wrap, true);
      }
      saveLectureProgress(lecId, sec, Number(ytp.getDuration?.() || 0), true, vpId);
    } catch {}
    return;
  }
  if (wrap.dataset.vpYt) {
    ytPendingPlay.add(vpId);
    wrap.classList.add('is-loading');
    mountYtPlayer(wrap);
  }
}

function vpEnterFullscreen(wrap: HTMLElement, wantAutoLandscape = true) {
  ensureVpFsListener();
  const vpId = wrap.dataset.vpId || '';
  wrap.dataset.vpCssOnlyFs = '1';
  wrap.classList.add('is-fullscreen');
  if (wantAutoLandscape) {
    wrap.dataset.vpAutoland = '1';
    syncAutoLandscapeOrientation();
  }
  document.body.classList.add('sn-vp-fs-lock');
  syncVpFsButtons(wrap, true);
  if (vpId) vpShowHud(vpId, 2400);

  try {
    const reqFs =
      wrap.requestFullscreen ||
      (wrap as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen;
    if (typeof reqFs === 'function') {
      Promise.resolve(reqFs.call(wrap))
        .then(() => {
          delete wrap.dataset.vpCssOnlyFs;
          const orient = screen.orientation as { lock?: (o: string) => Promise<void> } | undefined;
          if (wantAutoLandscape && window.innerHeight > window.innerWidth) {
            if (orient && typeof orient.lock === 'function') {
              Promise.resolve(orient.lock('landscape'))
                .then(() => syncAutoLandscapeOrientation())
                .catch(() => {
                  wrap.dataset.vpCssOnlyFs = '1';
                  document.exitFullscreen?.().catch(() => {});
                  syncAutoLandscapeOrientation();
                });
            } else {
              wrap.dataset.vpCssOnlyFs = '1';
              document.exitFullscreen?.().catch(() => {});
              syncAutoLandscapeOrientation();
            }
          } else {
            syncAutoLandscapeOrientation();
          }
        })
        .catch(() => {
          syncAutoLandscapeOrientation();
        });
    }
  } catch {
    syncAutoLandscapeOrientation();
  }
}

function vpTogglePlay(vpId: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const lecId = wrap.dataset.vpLec || '';
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid) {
    if (vid.paused) {
      if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
        vpEnterFullscreen(wrap, true);
      }
      vid.play().catch(() => {});
      setVpPlayUI(wrap, true);
    } else {
      vid.pause();
      setVpPlayUI(wrap, false);
      if (lecId) saveLectureProgress(lecId, vid.currentTime, vid.duration, true, vpId);
    }
    return;
  }

  const yt = wrap.dataset.vpYt || '';
  if (!yt) {
    if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
      vpEnterFullscreen(wrap, true);
    }
    return;
  }

  if (wrap.dataset.vpFallback === '1') {
    if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
      vpEnterFullscreen(wrap, true);
    }
    if (wrap.dataset.vpFallbackPlayed !== '1') {
      wrap.dataset.vpFallbackPlayed = '1';
      const mount = document.getElementById('yt-mount-' + vpId);
      const iframe = mount?.querySelector('iframe');
      if (iframe && iframe.src.includes('autoplay=0')) {
        iframe.src = iframe.src.replace('autoplay=0', 'autoplay=1');
      }
    }
    setVpPlayUI(wrap, true);
    return;
  }

  const ytp = ytPlayers.get(vpId);
  if (ytp && ytReadySet.has(vpId) && typeof ytp.getPlayerState === 'function') {
    try {
      const st = ytp.getPlayerState();
      if (st === 1 || st === 3) {
        ytp.pauseVideo();
        setVpPlayUI(wrap, false);
        if (lecId) {
          saveLectureProgress(lecId, Number(ytp.getCurrentTime?.() || 0), Number(ytp.getDuration?.() || 0), true, vpId);
        }
      } else {
        if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
          vpEnterFullscreen(wrap, true);
        }
        wrap.classList.add('is-loading');
        vpFlashYtTopMask(vpId, 4600);
        ytp.playVideo();
      }
      return;
    } catch {
      /* fallback below */
    }
  }

  if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
    vpEnterFullscreen(wrap, true);
  }
  ytPendingPlay.add(vpId);
  wrap.classList.add('is-loading');
  vpFlashYtTopMask(vpId, 5000);
  mountYtPlayer(wrap);
}

function vpRestart(vpId: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const lecId = wrap.dataset.vpLec || '';
  wrap.dataset.vpResume = '0';
  wrap.querySelectorAll<HTMLElement>('.sn-vp-resume-bar').forEach((el) => el.remove());
  const seekEl = wrap.querySelector<HTMLInputElement>('[data-vp-seek]');
  if (seekEl) seekEl.value = '0';
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid) {
    vid.currentTime = 0;
    if (lecId) saveLectureProgress(lecId, 0, vid.duration, true, vpId);
    if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
      vpEnterFullscreen(wrap, true);
    }
    vid.play().catch(() => {});
    setVpPlayUI(wrap, true);
    return;
  }
  const ytp = ytPlayers.get(vpId);
  if (ytp && ytReadySet.has(vpId) && typeof ytp.seekTo === 'function') {
    try {
      ytp.seekTo(0, true);
      if (lecId) saveLectureProgress(lecId, 0, Number(ytp.getDuration?.() || 0), true, vpId);
      if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
        vpEnterFullscreen(wrap, true);
      }
      ytp.playVideo?.();
      setVpPlayUI(wrap, true);
      return;
    } catch {
      /* fallback below */
    }
  }
  if (lecId) saveLectureProgress(lecId, 0, 0, true, vpId);
  vpTogglePlay(vpId);
}

function vpSkip(vpId: string, deltaSec: number) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const lecId = wrap.dataset.vpLec || '';
  vpPingHud(vpId);
  vpFlashYtTopMask(vpId, 3800);
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid) {
    const dur = isFinite(vid.duration) ? vid.duration : 0;
    vid.currentTime = Math.max(0, Math.min(dur || Infinity, vid.currentTime + deltaSec));
    if (lecId) saveLectureProgress(lecId, vid.currentTime, dur, true, vpId);
    return;
  }
  const ytp = ytPlayers.get(vpId);
  if (ytp && ytReadySet.has(vpId) && typeof ytp.getCurrentTime === 'function' && typeof ytp.seekTo === 'function') {
    try {
      const cur = Number(ytp.getCurrentTime()) || 0;
      const dur = Number(ytp.getDuration()) || 0;
      const next = Math.max(0, dur > 0 ? Math.min(dur, cur + deltaSec) : cur + deltaSec);
      ytp.seekTo(next, true);
      if (lecId) saveLectureProgress(lecId, next, dur, true, vpId);
    } catch {
      /* ignore */
    }
  }
}

function vpMute(vpId: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  vpPingHud(vpId);
  const btn = wrap.querySelector<HTMLButtonElement>('[data-vp-mutebtn]');
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid) {
    vid.muted = !vid.muted;
    if (btn) btn.innerHTML = vid.muted ? ic('volumeMute') : ic('volumeOn');
    return;
  }
  const ytp = ytPlayers.get(vpId);
  if (ytp && ytReadySet.has(vpId) && typeof ytp.isMuted === 'function') {
    try {
      if (ytp.isMuted()) {
        ytp.unMute();
        if (btn) btn.innerHTML = ic('volumeOn');
      } else {
        ytp.mute();
        if (btn) btn.innerHTML = ic('volumeMute');
      }
    } catch {
      /* ignore */
    }
  }
}

function getVpDuration(wrap: HTMLElement, vpId: string): number {
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid && isFinite(vid.duration) && vid.duration > 0) {
    vpDurationCache.set(vpId, vid.duration);
    return vid.duration;
  }
  const ytp = ytPlayers.get(vpId);
  if (ytp && ytReadySet.has(vpId) && typeof ytp.getDuration === 'function') {
    try {
      const d = Number(ytp.getDuration() || 0);
      if (isFinite(d) && d > 0) {
        vpDurationCache.set(vpId, d);
        return d;
      }
    } catch {
      /* ignore */
    }
  }
  return vpDurationCache.get(vpId) || Number(wrap.dataset.vpDur || 0) || 0;
}

function syncSeekBarUI(wrap: HTMLElement, pctRaw: number, curSec: number, durSec: number, updateInput = true) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(pctRaw) ? pctRaw : 0));
  const seekEl = wrap.querySelector<HTMLInputElement>('[data-vp-seek]');
  const fillEl = wrap.querySelector<HTMLElement>('[data-vp-fill]');
  const thumbEl = wrap.querySelector<HTMLElement>('[data-vp-thumb]');
  const timeEl = wrap.querySelector<HTMLElement>('[data-vp-time]');
  if (updateInput && seekEl) seekEl.value = String(pct);
  if (fillEl) fillEl.style.width = `${pct}%`;
  if (thumbEl) thumbEl.style.left = `${pct}%`;
  if (timeEl) timeEl.textContent = `${fmtSec(curSec)} / ${fmtSec(durSec)}`;
}

function getPreviewVideo(vpId: string): HTMLVideoElement | null {
  let pv = vpPreviewVideos.get(vpId);
  if (pv) return pv;
  const src = vpDirectSrcMap.get(vpId);
  if (!src) return null;
  pv = document.createElement('video');
  pv.muted = true;
  pv.playsInline = true;
  pv.preload = 'auto';
  if (/^https?:\/\//i.test(src)) pv.crossOrigin = 'anonymous';
  pv.src = src;
  pv.addEventListener('seeked', () => {
    const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
    const canvas = wrap?.querySelector<HTMLCanvasElement>('[data-vp-canvas]');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    try {
      ctx.drawImage(pv!, 0, 0, canvas.width, canvas.height);
      canvas.classList.add('has-frame');
    } catch {
      canvas.classList.remove('has-frame');
    }
  });
  vpPreviewVideos.set(vpId, pv);
  return pv;
}

function updateVpScrubPreview(wrap: HTMLElement, vpId: string, pctRaw: number) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(pctRaw) ? pctRaw : 0));
  const dur = getVpDuration(wrap, vpId);
  const targetSec = dur > 0 ? (pct / 100) * dur : 0;

  const tip = wrap.querySelector<HTMLElement>('[data-vp-tip]');
  const tipTime = wrap.querySelector<HTMLElement>('[data-vp-tiptime]');
  const tipChap = wrap.querySelector<HTMLElement>('[data-vp-tipchap]');
  if (tip) {
    tip.style.left = `clamp(80px, ${pct}%, calc(100% - 80px))`;
  }
  if (tipTime) tipTime.textContent = dur > 0 ? fmtSec(targetSec) : `${Math.round(pct)}%`;

  const chaps = vpChaptersMap.get(vpId) || [];
  let activeChap = '';
  for (const ch of chaps) {
    if (ch.sec <= targetSec + 1) activeChap = ch.label;
    else break;
  }
  if (tipChap) {
    tipChap.textContent = activeChap;
    tipChap.style.display = activeChap ? 'block' : 'none';
  }

  const yt = wrap.dataset.vpYt || '';
  if (yt && /^[\w-]{11}$/.test(yt)) {
    const tipImg = wrap.querySelector<HTMLImageElement>('[data-vp-tipimg]');
    if (tipImg) {
      const slot = pct < 18 ? 'hqdefault' : pct < 46 ? '1' : pct < 75 ? '2' : '3';
      const nextSrc = `https://i.ytimg.com/vi/${yt}/${slot}.jpg`;
      if (tipImg.dataset.lastSlot !== slot) {
        tipImg.dataset.lastSlot = slot;
        tipImg.onerror = () => {
          tipImg.src = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
        };
        tipImg.src = nextSrc;
      }
    }
    return;
  }

  if (dur > 0 && vpDirectSrcMap.has(vpId)) {
    const pv = getPreviewVideo(vpId);
    if (pv) {
      try {
        if (pv.readyState >= 1 && Math.abs(pv.currentTime - targetSec) > 0.35) {
          pv.currentTime = Math.max(0, Math.min(dur - 0.05, targetSec));
        }
      } catch {
        /* ignore cross-origin canvas restrictions */
      }
    }
  }
}

function scheduleVpTipHide(vpId: string, delayMs = 650) {
  const prev = vpTipHideTimers.get(vpId);
  if (prev) window.clearTimeout(prev);
  const tid = window.setTimeout(() => {
    vpTipHideTimers.delete(vpId);
    vpScrubbing.delete(vpId);
    const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
    if (wrap) wrap.classList.remove('is-scrubbing');
  }, delayMs);
  vpTipHideTimers.set(vpId, tid);
}

function vpScrubStart(vpId: string) {
  const prev = vpTipHideTimers.get(vpId);
  if (prev) {
    window.clearTimeout(prev);
    vpTipHideTimers.delete(vpId);
  }
  vpScrubbing.add(vpId);
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (wrap) wrap.classList.add('is-scrubbing');
  vpPingHud(vpId);
}

function vpScrubHover(vpId: string, ev: MouseEvent | PointerEvent) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  const scrubber = wrap?.querySelector<HTMLElement>('.sn-vp-scrubber');
  if (!wrap || !scrubber) return;
  const rect = scrubber.getBoundingClientRect();
  if (rect.width <= 0) return;
  const pct = Math.max(0, Math.min(100, ((ev.clientX - rect.left) / rect.width) * 100));
  const prev = vpTipHideTimers.get(vpId);
  if (prev) {
    window.clearTimeout(prev);
    vpTipHideTimers.delete(vpId);
  }
  wrap.classList.add('is-scrubbing');
  updateVpScrubPreview(wrap, vpId, pct);
}

function vpScrubLeave(vpId: string) {
  if (vpScrubbing.has(vpId)) return;
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (wrap) wrap.classList.remove('is-scrubbing');
}

function vpScrubInput(vpId: string, pctVal: string | number) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  vpScrubStart(vpId);
  const pct = Math.max(0, Math.min(100, Number(pctVal) || 0));
  const dur = getVpDuration(wrap, vpId);
  const targetSec = dur > 0 ? (pct / 100) * dur : 0;
  syncSeekBarUI(wrap, pct, targetSec, dur, false);
  updateVpScrubPreview(wrap, vpId, pct);

  const now = Date.now();
  const lastSeek = vpScrubSeekThrottle.get(vpId) || 0;
  if (now - lastSeek >= 120) {
    vpScrubSeekThrottle.set(vpId, now);
    vpSeek(vpId, pct, false);
  }
}

function vpScrubCommit(vpId: string, pctVal: string | number) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const pct = Math.max(0, Math.min(100, Number(pctVal) || 0));
  const dur = getVpDuration(wrap, vpId);
  const targetSec = dur > 0 ? (pct / 100) * dur : 0;
  syncSeekBarUI(wrap, pct, targetSec, dur, true);
  updateVpScrubPreview(wrap, vpId, pct);
  vpSeek(vpId, pct, true);
  scheduleVpTipHide(vpId, 520);
}

function vpSeek(vpId: string, pctVal: string | number, commit = true) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  const lecId = wrap.dataset.vpLec || '';
  vpPingHud(vpId);
  vpFlashYtTopMask(vpId, 3800);
  const vid = wrap.querySelector<HTMLVideoElement>('video');
  if (vid && isFinite(vid.duration) && vid.duration > 0) {
    const next = (Number(pctVal) / 100) * vid.duration;
    vid.currentTime = next;
    syncSeekBarUI(wrap, (next / vid.duration) * 100, next, vid.duration, !vpScrubbing.has(vpId));
    if (commit && lecId) saveLectureProgress(lecId, next, vid.duration, true, vpId);
    return;
  }
  const ytp = ytPlayers.get(vpId);
  if (ytp && ytReadySet.has(vpId) && typeof ytp.getDuration === 'function' && typeof ytp.seekTo === 'function') {
    try {
      const dur = Number(ytp.getDuration()) || 0;
      if (dur > 0) {
        const next = (Number(pctVal) / 100) * dur;
        ytp.seekTo(next, true);
        syncSeekBarUI(wrap, (next / dur) * 100, next, dur, !vpScrubbing.has(vpId));
        if (commit && lecId) saveLectureProgress(lecId, next, dur, true, vpId);
      }
    } catch {
      /* ignore */
    }
  }
}

function syncVpFsButtons(wrap: HTMLElement, active: boolean) {
  wrap.querySelectorAll<HTMLButtonElement>('[data-vp-fsbtn]').forEach((btn) => {
    btn.innerHTML = active ? `${ic('minimize')}<span>تصغير</span>` : `${ic('expand')}<span>ملء الشاشة</span>`;
    btn.title = active ? 'الخروج من ملء الشاشة' : 'ملء الشاشة بالكامل';
  });
}

function vpExitFullscreenUI(wrap: HTMLElement) {
  wrap.classList.remove('is-fullscreen', 'is-auto-landscape');
  delete wrap.dataset.vpAutoland;
  syncVpFsButtons(wrap, false);
  if (!document.querySelector('.sn-vplayer.is-fullscreen')) {
    document.body.classList.remove('sn-vp-fs-lock');
  }
  try {
    (screen.orientation as { unlock?: () => void } | undefined)?.unlock?.();
  } catch {
    /* ignore */
  }
}

function ensureVpFsListener() {
  if (vpFsListenerBound) return;
  vpFsListenerBound = true;
  const onFsChange = () => {
    const fsEl = document.fullscreenElement || (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
    if (!fsEl) {
      document.querySelectorAll<HTMLElement>('.sn-vplayer.is-fullscreen').forEach((el) => {
        if (el.dataset.vpCssOnlyFs !== '1') {
          vpExitFullscreenUI(el);
        }
      });
    } else {
      syncAutoLandscapeOrientation();
    }
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);
  window.addEventListener('resize', syncAutoLandscapeOrientation);
  window.addEventListener('orientationchange', syncAutoLandscapeOrientation);
}

function vpFull(vpId: string) {
  const wrap = document.querySelector<HTMLElement>(`.sn-vplayer[data-vp-id="${vpId}"]`);
  if (!wrap) return;
  ensureVpFsListener();
  const isFs = wrap.classList.contains('is-fullscreen') || document.fullscreenElement === wrap;
  if (isFs) {
    delete wrap.dataset.vpCssOnlyFs;
    vpExitFullscreenUI(wrap);
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        const wDoc = document as unknown as { webkitExitFullscreen?: () => void };
        wDoc.webkitExitFullscreen?.();
      }
    } catch {
      /* ignore */
    }
    vpShowHud(vpId, 2600);
    return;
  }

  vpEnterFullscreen(wrap, true);
}

function mountYtPlayer(wrap: HTMLElement) {
  const vpId = wrap.dataset.vpId || '';
  const lecId = wrap.dataset.vpLec || '';
  const yt = wrap.dataset.vpYt || '';
  if (!vpId || !yt) return;
  if (wrap.dataset.vpYtMounting === '1' || ytPlayers.has(vpId) || wrap.dataset.vpFallback === '1') return;

  const detailsParent = wrap.closest('details');
  if (detailsParent && !detailsParent.open) return;

  wrap.dataset.vpYtMounting = '1';
  const resumeSec = Math.max(0, Math.floor(Number(wrap.dataset.vpResume || 0)));

  void ensureYouTubeAPI().then((ok) => {
    if (!document.contains(wrap)) return;
    const YT = (window as any).YT;
    const mountEl = document.getElementById('yt-mount-' + vpId);
    if (!ok || !YT || typeof YT.Player !== 'function' || !mountEl) {
      activateFallbackYtIframe(wrap, vpId, yt, ytPendingPlay.has(vpId));
      ytPendingPlay.delete(vpId);
      return;
    }

    let readyFired = false;
    const readyWatchdog = window.setTimeout(() => {
      if (!readyFired && document.contains(wrap) && !ytReadySet.has(vpId)) {
        activateFallbackYtIframe(wrap, vpId, yt, ytPendingPlay.has(vpId));
        ytPendingPlay.delete(vpId);
      }
    }, 8500);

    try {
      const playerVars: Record<string, any> = {
        autoplay: ytPendingPlay.has(vpId) ? 1 : 0,
        controls: 0,
        disablekb: 1,
        enablejsapi: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
        origin: window.location.origin
      };
      if (resumeSec > 2) playerVars.start = resumeSec;

      const player = new YT.Player(mountEl, {
        videoId: yt,
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        playerVars,
        events: {
          onReady: () => {
            readyFired = true;
            window.clearTimeout(readyWatchdog);
            ytReadySet.add(vpId);
            ytPlayers.set(vpId, player);
            wrap.classList.remove('is-loading');

            const targetResume = Math.max(0, Math.floor(Number(wrap.dataset.vpResume || 0)));
            if (targetResume > 2 && typeof player.seekTo === 'function') {
              try {
                const curAtReady = Number(player.getCurrentTime?.() || 0);
                if (Math.abs(curAtReady - targetResume) > 3) {
                  player.seekTo(targetResume, true);
                }
              } catch {
                /* ignore */
              }
            }

            if (ytPendingPlay.has(vpId)) {
              ytPendingPlay.delete(vpId);
              try {
                vpFlashYtTopMask(vpId, 4800);
                player.playVideo();
              } catch {
                setVpPlayUI(wrap, false);
              }
            }

            const poll = window.setInterval(() => {
              if (!document.contains(wrap)) {
                window.clearInterval(poll);
                clearVpHudTimer(vpId);
                ytPlayers.delete(vpId);
                ytReadySet.delete(vpId);
                ytPendingPlay.delete(vpId);
                return;
              }
              try {
                const dur = Number(player.getDuration?.() || 0);
                const cur = Number(player.getCurrentTime?.() || 0);
                if (dur > 0) {
                  vpDurationCache.set(vpId, dur);
                  wrap.dataset.vpDur = String(dur);
                  if (!vpScrubbing.has(vpId)) {
                    syncSeekBarUI(wrap, (cur / dur) * 100, cur, dur, true);
                  }
                }
                const pState = Number(player.getPlayerState?.());
                if (lecId && pState === 1 && cur > 0) {
                  saveLectureProgress(lecId, cur, dur, false, vpId);
                }
              } catch {
                /* ignore */
              }
            }, 400);
          },
          onStateChange: (ev: { data: number }) => {
            const st = Number(ev?.data);
            if (st === 1) {
              wrap.classList.remove('is-loading', 'is-ended');
              setVpPlayUI(wrap, true);
              if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
                vpEnterFullscreen(wrap, true);
              }
            } else if (st === 3) {
              wrap.classList.add('is-loading');
              vpFlashYtTopMask(vpId, 4400);
            } else {
              wrap.classList.remove('is-loading');
              if (st === 0) {
                wrap.classList.add('is-ended');
                const playTxt = wrap.querySelector<HTMLElement>('.sn-vp-play-txt');
                if (playTxt) playTxt.textContent = 'إعادة مشاهدة المحاضرة';
                try {
                  player.pauseVideo?.();
                } catch {}
              }
              setVpPlayUI(wrap, false);
              if (lecId && (st === 2 || st === 0)) {
                try {
                  const cur = Number(player.getCurrentTime?.() || 0);
                  const dur = Number(player.getDuration?.() || 0);
                  const saveT = st === 0 && dur > 0 ? dur : cur;
                  saveLectureProgress(lecId, saveT, dur, true, vpId);
                } catch {
                  /* ignore */
                }
              }
            }
          },
          onError: (ev: { data: number }) => {
            window.clearTimeout(readyWatchdog);
            wrap.classList.remove('is-loading');
            setVpPlayUI(wrap, false);
            const code = Number(ev?.data || 0);
            if (code === 101 || code === 150 || code === 100 || code === 2 || code === 5) {
              const stage = wrap.querySelector<HTMLElement>('.sn-vp-stage');
              if (stage && !stage.querySelector('.sn-vp-err-note')) {
                stage.insertAdjacentHTML(
                  'beforeend',
                  `<div class="sn-vp-err-note">${ic('shield')}<span>تعذّر تشغيل الفيديو بهذا الوضع (تأكد من تفعيل <b>السماح بالتضمين</b> للرابط <b>غير المُدرج</b> أو العام).</span><button type="button" class="btn sm teal" onclick="event.stopPropagation();window.SN.vpRetryYtStandard('${vpId}')">جرّب المشغل القياسي</button></div>`
                );
              }
            }
          }
        }
      });
      ytPlayers.set(vpId, player);
    } catch {
      window.clearTimeout(readyWatchdog);
      activateFallbackYtIframe(wrap, vpId, yt, ytPendingPlay.has(vpId));
      ytPendingPlay.delete(vpId);
    }
  });
}

function initVideoPlayers() {
  ensureVpGlobalLifecycle();
  const players = document.querySelectorAll<HTMLElement>('.sn-vplayer');
  if (!players.length) return;

  players.forEach((wrap) => {
    if (wrap.dataset.vpReady === '1') return;
    wrap.dataset.vpReady = '1';
    const vpId = wrap.dataset.vpId || '';
    const lecId = wrap.dataset.vpLec || '';
    const yt = wrap.dataset.vpYt || '';

    const vid = wrap.querySelector<HTMLVideoElement>('video');
    if (vid) {
      const syncVidTime = () => {
        const dur = isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
        if (dur > 0) {
          vpDurationCache.set(vpId, dur);
          wrap.dataset.vpDur = String(dur);
        }
        if (!vpScrubbing.has(vpId)) {
          const pct = dur > 0 ? (vid.currentTime / dur) * 100 : 0;
          syncSeekBarUI(wrap, pct, vid.currentTime, dur, true);
        }
      };
      vid.addEventListener('loadedmetadata', () => {
        const resumeSec = Math.max(0, Math.floor(Number(wrap.dataset.vpResume || 0)));
        if (resumeSec > 2 && (!isFinite(vid.duration) || resumeSec < vid.duration - 3)) {
          try {
            vid.currentTime = resumeSec;
          } catch {
            /* ignore */
          }
        }
        syncVidTime();
      });
      vid.addEventListener('timeupdate', () => {
        syncVidTime();
        if (lecId && !vid.paused && vid.currentTime > 0) {
          saveLectureProgress(lecId, vid.currentTime, vid.duration, false, vpId);
        }
      });
      vid.addEventListener('play', () => {
        wrap.classList.remove('is-ended');
        setVpPlayUI(wrap, true);
        if (shouldAutoLandscape() && !wrap.classList.contains('is-fullscreen')) {
          vpEnterFullscreen(wrap, true);
        }
      });
      vid.addEventListener('pause', () => {
        setVpPlayUI(wrap, false);
        if (lecId) saveLectureProgress(lecId, vid.currentTime, vid.duration, true, vpId);
      });
      vid.addEventListener('ended', () => {
        wrap.classList.add('is-ended');
        const playTxt = wrap.querySelector<HTMLElement>('.sn-vp-play-txt');
        if (playTxt) playTxt.textContent = 'إعادة مشاهدة المحاضرة';
        setVpPlayUI(wrap, false);
        if (lecId) saveLectureProgress(lecId, vid.duration || vid.currentTime, vid.duration, true, vpId);
      });
      vid.addEventListener('click', () => vpToggleHud(vpId));
    }

    if (yt) {
      const detailsParent = wrap.closest('details');
      if (detailsParent && !detailsParent.open) {
        detailsParent.addEventListener(
          'toggle',
          () => {
            if (detailsParent.open) mountYtPlayer(wrap);
          },
          { once: false }
        );
      } else {
        mountYtPlayer(wrap);
      }
    }

    if (pendingAutoPlayLecId && lecId === pendingAutoPlayLecId && wrap.closest('#sn-lec-theater')) {
      pendingAutoPlayLecId = '';
      vpTogglePlay(vpId);
    }
  });
}

function videoHTML(u: string, lecTitle = '', lecId = ''): string {
  const safe = safeUrl(normalizeVideoInput(u));
  if (!safe) return '';
  const y = ytId(safe);
  const vmUrl = vimeoEmbedUrl(safe);
  const gd = gdriveEmbedUrl(safe);
  const loom = loomEmbedUrl(safe);
  const dm = dailymotionEmbedUrl(safe);
  const stm = streamableEmbedUrl(safe);
  const bcf = bunnyOrCfEmbedUrl(safe);
  const arch = archiveEmbedUrl(safe);
  const isDirect = isDirectVideoUrl(safe);
  if (!y && !vmUrl && !gd && !loom && !dm && !stm && !bcf && !arch && !isDirect) {
    return `<div class="note red" style="margin:10px 0">${ic('shield')}<span>رابط الفيديو غير مدعوم — يُرجى استخدام رابط يوتيوب (غير مُدرج أو عام) أو Vimeo أو Google Drive أو ملف فيديو مباشر.</span></div>`;
  }

  const vpId = 'vp' + ++vpSeq;
  const hasSeek = isDirect || !!y;
  const thumbUrl = y ? `https://i.ytimg.com/vi/${esc(y)}/hqdefault.jpg` : '';
  const vpItem = lecId ? getLectureProgress(lecId) : null;
  const resumeSec = getResumeSeconds(vpItem);
  const completed = isLectureCompleted(vpItem);
  const initDur = vpItem && vpItem.duration > 0 ? vpItem.duration : 0;
  if (initDur > 0) vpDurationCache.set(vpId, initDur);
  const initPct = initDur > 0 && resumeSec > 0 ? Math.min(100, (resumeSec / initDur) * 100) : 0;
  const initTimeStr = `${fmtSec(resumeSec)} / ${fmtSec(initDur)}`;

  const lecObj = lecId ? DB.lectures.find((x) => x.id === lecId) : null;
  if (lecObj) vpChaptersMap.set(vpId, extractLectureChapters(lecObj));
  if (isDirect) vpDirectSrcMap.set(vpId, safe);

  let mediaMarkup = '';
  if (y) {
    mediaMarkup = `<div class="sn-vp-yt-wrap">
      <div id="yt-mount-${vpId}" class="sn-vp-ytbox"></div>
      <button type="button" class="sn-vp-stage-shield" onclick="window.SN.vpToggleHud('${vpId}')" aria-label="إظهار أو إخفاء عناصر التحكم"></button>
      <div class="sn-vp-yt-topmask" aria-hidden="true">${lecTitle ? `<span>${esc(lecTitle)}</span>` : ''}</div>
      <div class="sn-vp-top-shield" aria-hidden="true"></div>
      <div class="sn-vp-brand-corner" aria-hidden="true">
        ${snLogoSvg()}
        <span>Super Nova</span>
      </div>
    </div>`;
  } else if (vmUrl) {
    mediaMarkup = `<div class="sn-vp-yt-wrap">
      <iframe class="sn-vp-iframe" src="${esc(vmUrl)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy" title="مشغل Super Nova"></iframe>
      <div class="sn-vp-brand-corner" aria-hidden="true">${snLogoSvg()}<span>Super Nova</span></div>
    </div>`;
  } else if (gd) {
    mediaMarkup = `<div class="sn-vp-yt-wrap">
      <iframe class="sn-vp-iframe" src="${esc(gd)}" allow="autoplay; fullscreen" allowfullscreen loading="lazy" title="مشغل Super Nova"></iframe>
      <div class="sn-vp-drive-pop-shield" aria-hidden="true"></div>
      <div class="sn-vp-brand-corner" aria-hidden="true">${snLogoSvg()}<span>Super Nova</span></div>
    </div>`;
  } else if (loom || dm || stm || bcf || arch) {
    const emb = loom || dm || stm || bcf || arch || safe;
    mediaMarkup = `<div class="sn-vp-yt-wrap">
      <iframe class="sn-vp-iframe" src="${esc(emb)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy" title="مشغل Super Nova"></iframe>
      <div class="sn-vp-brand-corner" aria-hidden="true">${snLogoSvg()}<span>Super Nova</span></div>
    </div>`;
  } else {
    mediaMarkup = `<div class="sn-vp-yt-wrap">
      <video class="sn-vp-html5" playsinline webkit-playsinline preload="metadata" controlsList="nodownload noplaybackrate" disablePictureInPicture oncontextmenu="return false"><source src="${esc(safe)}"></video>
      <div class="sn-vp-brand-corner" aria-hidden="true">${snLogoSvg()}<span>Super Nova</span></div>
    </div>`;
  }

  const resumeBannerMarkup =
    resumeSec > 2
      ? `<div class="sn-vp-resume-bar" onclick="event.stopPropagation()">
          <span class="sn-vp-resume-pill">${ic('clock')}<span>استكمال من ${fmtSec(resumeSec)}</span></span>
          <button type="button" class="sn-vp-restart-btn" onclick="event.stopPropagation();window.SN.vpRestart('${vpId}')">${ic('refresh')}<span>من البداية</span></button>
        </div>`
      : completed
        ? `<div class="sn-vp-resume-bar" onclick="event.stopPropagation()">
            <span class="sn-vp-resume-pill is-done">${ic('check')}<span>تمت المشاهدة كاملة</span></span>
            <button type="button" class="sn-vp-restart-btn" onclick="event.stopPropagation();window.SN.vpRestart('${vpId}')">${ic('refresh')}<span>إعادة من البداية</span></button>
          </div>`
        : '';

  const playBtnLabel = resumeSec > 2 ? `استكمال المشاهدة (${fmtSec(resumeSec)})` : 'تشغيل المحاضرة';

  const posterMarkup = hasSeek
    ? `<div class="sn-vp-poster" onclick="window.SN.vpTogglePlay('${vpId}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.SN.vpTogglePlay('${vpId}')}" role="button" tabindex="0" aria-label="تشغيل المحاضرة">
        ${thumbUrl ? `<img class="sn-vp-poster-bg" src="${thumbUrl}" alt="" aria-hidden="true" />` : ''}
        <div class="sn-vp-poster-scrim"></div>
        <div class="sn-vp-poster-body">
          <div class="sn-vp-poster-logo">${snLogoSvg()}</div>
          <div class="sn-vp-poster-tag">منصة Super Nova التعليمية · د. سيد مجدي</div>
          ${lecTitle ? `<div class="sn-vp-poster-title">${esc(lecTitle)}</div>` : ''}
          ${resumeBannerMarkup}
          <span class="sn-vp-center-play-btn">${ic('play')}<b class="sn-vp-play-txt">${playBtnLabel}</b><b class="sn-vp-load-txt">جاري تجهيز المحاضرة…</b></span>
        </div>
      </div>`
    : '';

  const centerHudMarkup = hasSeek
    ? `<div class="sn-vp-center-hud" onclick="event.stopPropagation();window.SN.vpPingHud('${vpId}')">
        <button type="button" class="sn-vp-center-skip" onclick="window.SN.vpSkip('${vpId}',-10)" title="ترجيع 10 ثوانٍ" aria-label="ترجيع 10 ثوانٍ">${ic('rewind10')}</button>
        <button type="button" class="sn-vp-center-pp" data-vp-centerplay onclick="window.SN.vpTogglePlay('${vpId}')" aria-label="تشغيل أو إيقاف">${ic('pause')}</button>
        <button type="button" class="sn-vp-center-skip" onclick="window.SN.vpSkip('${vpId}',10)" title="تقديم 10 ثوانٍ" aria-label="تقديم 10 ثوانٍ">${ic('forward10')}</button>
      </div>`
    : '';

  return `<div class="sn-vplayer ${hasSeek ? 'has-overlay-hud' : ''} ${y ? 'is-yt-video' : ''}" data-vp-id="${vpId}" data-vp-yt="${esc(y || '')}" data-vp-lec="${esc(lecId)}" data-vp-resume="${resumeSec}" data-vp-dur="${initDur}">
    <div class="sn-vp-stage">
      <div class="sn-vp-top" onpointerdown="window.SN.vpPingHud('${vpId}')" onclick="event.stopPropagation();window.SN.vpPingHud('${vpId}')">
        <div class="sn-vp-brand">${snLogoSvg()}<span>Super Nova</span></div>
        <button type="button" class="sn-vp-pill sn-vp-fs-exit" onclick="window.SN.vpFull('${vpId}')" title="تصغير">${ic('minimize')}<span>تصغير</span></button>
      </div>

      ${mediaMarkup}
      ${posterMarkup}
      ${centerHudMarkup}

      <div class="sn-vp-controls" onpointerdown="window.SN.vpPingHud('${vpId}')" onclick="event.stopPropagation();window.SN.vpPingHud('${vpId}')">
        ${
          hasSeek
            ? `<div class="sn-vp-seekbar" dir="ltr">
                <button type="button" class="sn-vp-playbtn" data-vp-playbtn onclick="window.SN.vpTogglePlay('${vpId}')" aria-label="تشغيل أو إيقاف">${ic('play')}</button>
                <div class="sn-vp-scrubber" onpointermove="window.SN.vpScrubHover('${vpId}',event)" onpointerleave="window.SN.vpScrubLeave('${vpId}')">
                  <div class="sn-vp-scrub-tooltip" data-vp-tip style="left:clamp(80px, ${initPct}%, calc(100% - 80px))">
                    <div class="sn-vp-tip-media">
                      ${isDirect ? `<canvas class="sn-vp-tip-canvas" width="160" height="90" data-vp-canvas></canvas>` : ''}
                      ${y ? `<img class="sn-vp-tip-img" data-vp-tipimg src="https://i.ytimg.com/vi/${esc(y)}/hqdefault.jpg" alt="" />` : ''}
                      <span class="sn-vp-tip-badge" data-vp-tiptime dir="ltr">${fmtSec(resumeSec)}</span>
                    </div>
                    <div class="sn-vp-tip-chap" data-vp-tipchap></div>
                  </div>
                  <div class="sn-vp-scrub-track">
                    <div class="sn-vp-scrub-fill" data-vp-fill style="width:${initPct}%"></div>
                    <div class="sn-vp-scrub-thumb" data-vp-thumb style="left:${initPct}%"></div>
                  </div>
                  <input type="range" class="sn-vp-range" data-vp-seek min="0" max="100" step="0.1" value="${initPct}" onpointerdown="window.SN.vpScrubStart('${vpId}')" ontouchstart="window.SN.vpScrubStart('${vpId}')" oninput="window.SN.vpScrubInput('${vpId}',this.value)" onchange="window.SN.vpScrubCommit('${vpId}',this.value)" onpointerup="window.SN.vpScrubCommit('${vpId}',this.value)" onpointercancel="window.SN.vpScrubCommit('${vpId}',this.value)" aria-label="التقديم والتأخير" />
                </div>
                <span class="sn-vp-time" data-vp-time dir="ltr">${initTimeStr}</span>
              </div>`
            : ''
        }
        <div class="sn-vp-opts">
          ${
            hasSeek
              ? `<button type="button" class="sn-vp-mini-btn" data-vp-mutebtn onclick="window.SN.vpMute('${vpId}')" title="كتم / تشغيل الصوت" aria-label="كتم أو تشغيل الصوت">${ic('volumeOn')}</button>`
              : ''
          }
          <label class="sn-vp-select-wrap" title="سرعة التشغيل">
            ${ic('gauge')}
            <select class="sn-vp-sel" onchange="window.SN.vpSpeed('${vpId}',this.value);window.SN.vpPingHud('${vpId}')">
              <option value="0.5">0.5x</option>
              <option value="0.75">0.75x</option>
              <option value="1" selected>1x</option>
              <option value="1.25">1.25x</option>
              <option value="1.5">1.5x</option>
              <option value="2">2x</option>
            </select>
          </label>
          <label class="sn-vp-select-wrap" title="جودة الفيديو">
            ${ic('tv')}
            <select class="sn-vp-sel" onchange="window.SN.vpQuality('${vpId}',this.value);window.SN.vpPingHud('${vpId}')">
              <option value="default" selected>تلقائي</option>
              <option value="hd1080">1080p</option>
              <option value="hd720">720p</option>
              <option value="large">480p</option>
              <option value="medium">360p</option>
            </select>
          </label>
          <button type="button" class="sn-vp-pill sn-vp-fsbtn" data-vp-fsbtn onclick="window.SN.vpFull('${vpId}')" title="ملء الشاشة بالكامل">${ic('expand')}<span>ملء الشاشة</span></button>
        </div>
      </div>
    </div>
  </div>`;
}

const groupOptions = (list: typeof DB.groups, sel: string, all?: string) =>
  (all ? `<option value="">${all}</option>` : '') +
  list
    .map(
      (g) =>
        `<option value="${g.id}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)} — ${esc(g.grade)} ${esc(g.track)} — ${esc(grpWhen(g))}</option>`
    )
    .join('');

const groupChecks = (list: typeof DB.groups, sel: string[], name: string) =>
  `<div class="chips">${list
    .map(
      (g) =>
        `<label class="chipc"><input type="checkbox" name="${name}" value="${g.id}" ${sel.includes(g.id) ? 'checked' : ''}> ${esc(g.name)} · ${esc(g.grade)} ${esc(g.track)}</label>`
    )
    .join('')}</div>`;

const qrBox = (t: string) => `<div class="qrbox">${QR.svg(t)}</div>`;
const barcodeBox = (code: string) =>
  `<div class="barcode-box">${BARCODE.svg(code)}<div class="barcode-num" dir="ltr">${esc(code)}</div></div>`;
const infoLine = (k: string, v: string) => `<div class="list-i"><div class="m s">${k}</div><b style="color:var(--ink)">${v}</b></div>`;
const statI = (i: string, l: string, v: string | number, s: string, c = '') =>
  `<div class="stat ico ${c}"><div class="si">${ic(i)}</div><span class="stat-lbl">${l}</span><div class="n">${v}</div>${s ? `<small>${s}</small>` : ''}</div>`;

const PAGE_COLORS: Record<string, [string, string]> = {
  home: ['#1D5C96', 'rgba(29, 92, 150, 0.12)'],
  dash: ['#1D5C96', 'rgba(29, 92, 150, 0.12)'],
  scanner: ['#0F766E', 'rgba(15, 118, 110, 0.13)'],
  summary: ['#1D5C96', 'rgba(29, 92, 150, 0.12)'],
  bank: ['#0F766E', 'rgba(15, 118, 110, 0.13)'],
  polls: ['#1D5C96', 'rgba(29, 92, 150, 0.12)'],
  study: ['#0F766E', 'rgba(15, 118, 110, 0.13)'],
  rank: ['#B45309', 'rgba(180, 83, 9, 0.13)'],
  lectures: ['#2563EB', 'rgba(37, 99, 235, 0.12)'],
  homework: ['#C25E1A', 'rgba(194, 94, 26, 0.13)'],
  exams: ['#C43B3B', 'rgba(196, 59, 59, 0.13)'],
  grades: ['#C43B3B', 'rgba(196, 59, 59, 0.13)'],
  attendance: ['#16794C', 'rgba(22, 121, 76, 0.13)'],
  schedule: ['#0D9488', 'rgba(13, 148, 136, 0.13)'],
  groups: ['#0D9488', 'rgba(13, 94, 136, 0.13)'],
  fees: ['#9A5514', 'rgba(154, 85, 20, 0.13)'],
  notes: ['#D97706', 'rgba(217, 119, 6, 0.13)'],
  reports: ['#D97706', 'rgba(217, 119, 6, 0.13)'],
  team: ['#334155', 'rgba(51, 65, 85, 0.12)'],
  activity: ['#475569', 'rgba(71, 85, 105, 0.12)'],
  settings: ['#1E293B', 'rgba(30, 41, 59, 0.12)'],
  support: ['#0F766E', 'rgba(15, 118, 110, 0.13)']
};

/* ---------- Universal Linear (1D) & QR Camera / USB Scanner ---------- */
let scanStream: MediaStream | null = null;
let scanRAF = 0;
let scanOn = false;
let zxReader: MultiFormatReader | null = null;

const BARCODE_FORMATS = ['code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'codabar', 'qr_code'];

function getZxReader(): MultiFormatReader {
  if (zxReader) return zxReader;
  const r = new MultiFormatReader();
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.ITF,
    BarcodeFormat.CODABAR,
    BarcodeFormat.QR_CODE
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  r.setHints(hints);
  zxReader = r;
  return r;
}

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1320;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    window.setTimeout(() => ctx.close().catch(() => {}), 220);
  } catch {
    /* ignore audio restriction */
  }
  try {
    if (navigator.vibrate) navigator.vibrate(65);
  } catch {
    /* ignore */
  }
}

function decodeRgbaLuminance(rgba: Uint8ClampedArray, w: number, h: number): string | null {
  if (!w || !h) return null;
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (rgba[j] + (rgba[j + 1] << 1) + rgba[j + 2]) >> 2;
  }
  const reader = getZxReader();
  const src = new RGBLuminanceSource(gray, w, h);
  try {
    const res = reader.decode(new BinaryBitmap(new HybridBinarizer(src)));
    const txt = res?.getText();
    if (txt) return txt;
  } catch {
    /* try inverted luminance */
  }
  try {
    const resInv = reader.decode(new BinaryBitmap(new HybridBinarizer(src.invert())));
    const txt = resInv?.getText();
    if (txt) return txt;
  } catch {
    /* not found in frame */
  }
  return null;
}

function decodeCanvasFrame(v: HTMLVideoElement, cv: HTMLCanvasElement, cx: CanvasRenderingContext2D | null): string | null {
  if (!cx || !v.videoWidth || !v.videoHeight) return null;
  const maxW = 720;
  const scale = v.videoWidth > maxW ? maxW / v.videoWidth : 1;
  const w = Math.max(160, Math.round(v.videoWidth * scale));
  const h = Math.max(120, Math.round(v.videoHeight * scale));
  cv.width = w;
  cv.height = h;
  cx.drawImage(v, 0, 0, w, h);

  // First try focused central horizontal band (fast & accurate for 1D linear barcodes)
  const bandH = Math.max(80, Math.round(h * 0.46));
  const bandY = Math.max(0, Math.round((h - bandH) / 2));
  const bandIm = cx.getImageData(0, bandY, w, bandH);
  const bandHit = decodeRgbaLuminance(bandIm.data, w, bandH);
  if (bandHit) return bandHit;

  // Fallback to full frame (helpful for tilted codes or QR)
  const fullIm = cx.getImageData(0, 0, w, h);
  return decodeRgbaLuminance(fullIm.data, w, h);
}

function createBarcodeDetector(): { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> } | null {
  if (!window.BarcodeDetector) return null;
  try {
    return new window.BarcodeDetector({ formats: BARCODE_FORMATS });
  } catch {
    return null;
  }
}

function stopScan() {
  scanOn = false;
  cancelAnimationFrame(scanRAF);
  if (scanStream) {
    scanStream.getTracks().forEach((t) => t.stop());
    scanStream = null;
  }
}

function openScanner(title: string, onCode: (code: string) => void, hint: string) {
  openModal(
    title,
    `<div class="sn-cam-wrap"><video id="scan-v" class="scan-v" playsinline muted></video></div><p class="sub" style="margin:8px 0 0">${hint || 'وجّه الكاميرا نحو الكود الخطي (الباركود) أو رمز QR'}</p><div id="scan-msg" class="note blue" style="margin-top:8px">جاري تشغيل الكاميرا…</div><div class="fld" style="margin-top:14px"><label>أو اكتب الكود يدويًا</label><div class="row" style="flex-wrap:nowrap"><input id="scan-manual" class="in" placeholder="الكود" autocomplete="off"><button class="btn" id="scan-go">تأكيد</button></div></div>`
  );
  modalCloseCb = stopScan;
  const done = (txt: string) => {
    playScanBeep();
    stopScan();
    closeModal();
    onCode(String(txt).trim());
  };
  const goBtn = $('scan-go');
  const manIn = $('scan-manual') as HTMLInputElement | null;
  if (goBtn) goBtn.onclick = () => { const v = val('scan-manual'); if (v) done(v); };
  if (manIn) manIn.onkeydown = (e) => { if (e.key === 'Enter' && goBtn) goBtn.click(); };
  startCamera(done);
}

async function startCamera(done: (txt: string) => void) {
  const msg = $('scan-msg');
  const v = $('scan-v') as HTMLVideoElement | null;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (msg) msg.textContent = 'الكاميرا غير متاحة في هذا المتصفح — اكتب الكود يدويًا.';
    return;
  }
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
  } catch {
    if ($('scan-msg')) $('scan-msg')!.textContent = 'لم يتم السماح بالكاميرا — فعّلها من إعدادات المتصفح أو اكتب الكود يدويًا.';
    return;
  }
  if (!$('scan-v') || !v) {
    stopScan();
    return;
  }
  v.srcObject = scanStream;
  try {
    await v.play();
  } catch {
    /* ignore */
  }
  scanOn = true;
  if (msg) msg.textContent = 'وجّه الكود الخطي أمام الخط الأحمر…';
  const det = createBarcodeDetector();
  const cv = document.createElement('canvas');
  const cx = cv.getContext('2d', { willReadFrequently: true });
  let lastDecode = 0;
  const tick = async () => {
    if (!scanOn || !$('scan-v')) return;
    const now = performance.now();
    if (v.readyState >= 2 && now - lastDecode >= 110) {
      lastDecode = now;
      try {
        if (det) {
          const r = await det.detect(v);
          if (r.length && r[0].rawValue) {
            done(r[0].rawValue);
            return;
          }
        }
        const zxHit = decodeCanvasFrame(v, cv, cx);
        if (zxHit) {
          done(zxHit);
          return;
        }
      } catch {
        /* continue */
      }
    }
    scanRAF = requestAnimationFrame(tick);
  };
  tick();
}

/* ---------- Navigation & Shell ---------- */
const NAV: Record<'student' | 'parent', [string, string, string][]> = {
  student: [
    ['home', 'home', 'الرئيسية'],
    ['lectures', 'video', 'المحاضرات'],
    ['exams', 'edit', 'الامتحانات والدرجات'],
    ['bank', 'book', 'بنك القوانين والمراجعة'],
    ['study', 'target', 'متابعة المذاكرة'],
    ['rank', 'trophy', 'لوحة الشرف والترتيب'],
    ['homework', 'clip', 'الواجبات'],
    ['attendance', 'barcode', 'الحضور'],
    ['schedule', 'cal', 'المجموعات والجدول'],
    ['support', 'headset', 'الدعم']
  ],
  parent: [
    ['summary', 'file', 'الملخص الأسبوعي'],
    ['grades', 'edit', 'الدرجات والترتيب'],
    ['attendance', 'check', 'الحضور'],
    ['notes', 'bell', 'التنبيهات والتقارير'],
    ['support', 'headset', 'الدعم']
  ]
};

function navItems(): [string, string, string][] {
  if (S.role === 'student') return NAV.student;
  if (S.role === 'parent') return NAV.parent;
  const a: [string, string, string][] = [['dash', 'home', 'نظرة عامة']];
  if (can('students') || can('register') || can('attendance') || can('fees') || can('grades') || can('reports')) {
    a.push(['scanner', 'barcode', 'قارئ الكود الخطي']);
  }
  if (can('students') || can('register')) a.push(['students', 'users', 'الطلاب']);
  if (can('groups')) a.push(['groups', 'layers', 'المجموعات والمراحل']);
  if (can('attendance')) a.push(['attendance', 'qr', 'الحضور و QR']);
  if (can('grades')) a.push(['grades', 'edit', 'الدرجات']);
  if (can('exams')) a.push(['exams', 'file', 'الامتحانات']);
  if (can('lectures')) {
    a.push(['lectures', 'video', 'المحاضرات']);
    a.push(['bank', 'book', 'بنك القوانين والملخصات']);
  }
  if (S.role === 'owner') {
    a.push(['polls', 'barChart', 'الاستطلاعات المؤقتة']);
  }
  if (can('homework')) a.push(['homework', 'clip', 'الواجبات']);
  if (can('fees')) a.push(['fees', 'wallet', 'المصروفات']);
  if (can('reports')) a.push(['reports', 'bell', 'تقارير أولياء الأمور']);
  if (S.role === 'owner') {
    a.push(['team', 'shield', 'الفريق والمشرفون']);
    a.push(['activity', 'activity', 'سجل النشاط']);
    a.push(['settings', 'sliders', 'الإعدادات']);
  }
  return a;
}

const defaultTab = () => (S.role === 'student' ? 'home' : S.role === 'parent' ? 'summary' : 'dash');
const viewGroup = () => (S.role === 'student' ? 'student' : S.role === 'parent' ? 'parent' : 'staff');

/* ---------- Theme ---------- */
const getTheme = () => (lsGet('sn_theme') === 'dark' ? 'dark' : 'light');
function applyTheme() {
  const t = getTheme();
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#111722' : '#19263B');
}
function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  const btn = $('theme-btn') as HTMLButtonElement | null;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const commit = () => {
    lsSet('sn_theme', next);
    applyTheme();
    const curBtn = $('theme-btn');
    if (curBtn) {
      curBtn.innerHTML = next === 'dark' ? ic('sun') : ic('moon');
      if (!reduced) {
        curBtn.classList.remove('is-switching');
        void curBtn.offsetWidth;
        curBtn.classList.add('is-switching');
        window.setTimeout(() => curBtn.classList.remove('is-switching'), 560);
      }
    }
  };

  if (reduced) {
    commit();
    return;
  }

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> };
  };

  if (typeof doc.startViewTransition === 'function' && btn) {
    const rect = btn.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    document.documentElement.classList.add('sn-vt-active');

    const vt = doc.startViewTransition(() => {
      commit();
    });

    vt.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`]
          },
          {
            duration: 480,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      })
      .catch(() => {});

    vt.finished.finally(() => {
      document.documentElement.classList.remove('sn-vt-active');
    });
    return;
  }

  document.documentElement.classList.add('sn-theme-animating');
  commit();
  window.setTimeout(() => document.documentElement.classList.remove('sn-theme-animating'), 420);
}

/* ---------- Audit Log ---------- */
function logAct(action: string) {
  if (!['owner', 'teacher', 'supervisor'].includes(S.role || '')) return;
  const u = staffUser();
  if (!u) return;
  DB.audit.unshift({ id: uid('au'), staffId: u.id, staffName: u.name, role: S.role!, action, at: new Date().toISOString() });
  if (DB.audit.length > 600) DB.audit.length = 600;
}

/* ---------- Hero Landing + Inline Slide Code Login ---------- */
function renderLogin() {
  stopScan();
  stopInlineScanner();
  if (heroCtrl) {
    heroCtrl.destroy();
    heroCtrl = null;
  }
  const app = $('app');
  if (!app) return;
  heroCtrl = mountSuperNovaHero(app, handleDirectLogin);
}

async function handleDirectLogin(t: LoginRoleTab, raw: string, fail: (msg: string) => void) {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tabRole: t, code: raw })
    });
    const ct = res.headers.get('content-type') || '';
    const isJson = ct.includes('application/json');
    const data = isJson ? await res.json().catch(() => null) : null;

    if (!isJson || res.status === 404 || res.status === 405 || res.status >= 500) {
      fail('تعذّر إتمام الاتصال بخدمة الدخول حاليًا، أعد المحاولة بعد لحظات.');
      return;
    }

    if (!res.ok || !data?.token || !data?.db) {
      fail(String(data?.error || 'الكود غير صحيح أو الحساب غير مفعّل.'));
      return;
    }

    setDB(normalize(data.db));
    clearStatsCache();
    S = {
      role: data.role as RoleType,
      code: data.code,
      tab: defaultTab(),
      loginAt: Number(data.loginAt) || Date.now()
    };
    S.tab = defaultTab();
    setSessionAuth(String(data.token), { role: S.role, code: S.code, loginAt: S.loginAt });

    closeModal();
    if (heroCtrl) {
      heroCtrl.destroy();
      heroCtrl = null;
    }
    renderShell();
  } catch {
    fail('تعذّر الاتصال بالخادم، حاول مرة أخرى.');
  }
}

async function logout(skipServer = false) {
  flushAllVideoProgress(true);
  document.body.classList.remove('sn-vp-fs-lock');
  stopScan();
  stopInlineScanner();
  stopPollCountdownLoop();
  stopAlertPoller();
  stopStudyTimerLoop();
  for (const vpId of Array.from(vpPreviewVideos.keys())) {
    disposeVpPreviewVideo(vpId);
  }
  closeExam(true);
  if (!skipServer && authToken) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + authToken }
      });
    } catch {
      /* ignore network hiccup on logout */
    }
  }
  setSessionAuth('');
  setDB(emptyDB());
  clearStatsCache();
  S = { role: null, code: null, tab: 'home', loginAt: 0 };
  closeModal();
  renderLogin();
}

/* ---------- Universal Category Alerts + Web Push Phone Notifications ---------- */
let alertPollTimer = 0;
let alertVisHandler: (() => void) | null = null;
let alertKnownIds = new Set<string>();
let alertSeeded = false;
let feedKnownIds = new Set<string>();
let feedSeeded = false;
let feedByCat: Record<string, number> = {};
let activeFeedCat: string = 'all';
let swRegPromise: Promise<ServiceWorkerRegistration | null> | null = null;

const isStaffSession = (): boolean => S.role === 'owner' || S.role === 'teacher' || S.role === 'supervisor';

function staffViewerKey(): string {
  if (S.role === 'owner') return 'owner';
  return staffUser()?.id || '';
}

function currentViewerKey(): string {
  if (isStaffSession()) return staffViewerKey();
  if (S.role === 'parent') return 'par:' + String(S.code || '');
  if (S.role === 'student') return 'stu:' + String(S.code || '');
  return '';
}

function unreadExamAlerts(): ExamAlertItem[] {
  const vk = staffViewerKey();
  return (DB.examAlerts || []).filter((al) => !(al.readBy || []).includes(vk));
}

function unreadFeedEvents(): FeedEventItem[] {
  const vk = currentViewerKey();
  return (DB.feedEvents || []).filter((ev) => !(ev.readBy || []).includes(vk));
}

function playExamAlertTone(closed = false) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = closed ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(closed ? 520 : 840, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(closed ? 320 : 620, ctx.currentTime + 0.22);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.27);
    window.setTimeout(() => ctx.close().catch(() => {}), 350);
  } catch {
    /* ignore audio restriction */
  }
}

/* Service Worker + VAPID Web Push Helpers */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  if (!swRegPromise) {
    swRegPromise = navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => reg)
      .catch(() => null);
  }
  return swRegPromise;
}

function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function notificationPerm(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

async function showNativeNotification(title: string, body: string, tag = 'sn-alert') {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await registerServiceWorker();
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, {
        body,
        icon: SN_LOGO_SRC,
        badge: SN_LOGO_SRC,
        dir: 'rtl',
        lang: 'ar',
        tag,
        renotify: true
      } as NotificationOptions);
      return;
    }
    new Notification(title, { body, icon: SN_LOGO_SRC, dir: 'rtl', lang: 'ar', tag });
  } catch {
    /* fallback already handled via in-app toast */
  }
}

async function syncExistingPushSubscription() {
  if (!authToken || !isNotificationSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await registerServiceWorker();
    if (!reg || !reg.pushManager) return;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && lsGet('sn_push_enabled') === '1') {
      const keyRes = await apiFetch<{ ok?: boolean; publicKey?: string }>('/api/push/vapid-key');
      if (keyRes.ok && keyRes.data?.publicKey) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyRes.data.publicKey) as unknown as BufferSource
        });
      }
    }
    if (sub) {
      await apiFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({ subscription: sub.toJSON() })
      });
    }
  } catch {
    /* push manager unavailable in restricted origin */
  }
}

async function enablePhoneNotifications() {
  if (!isNotificationSupported()) {
    toast('متصفحك الحالي لا يدعم إشعارات الجهاز — يمكنك متابعة التنبيهات من جرس المنصة', 'err');
    return;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      toast('لم يتم السماح بالإشعارات. يمكنك تفعيلها لاحقًا من إعدادات المتصفح.', 'err');
      refreshPushUI();
      return;
    }
    lsSet('sn_push_enabled', '1');
    lsSet('sn_push_dismissed', '1');
    const reg = await registerServiceWorker();
    let pushSaved = false;
    if (reg && reg.pushManager) {
      try {
        const keyRes = await apiFetch<{ ok?: boolean; publicKey?: string }>('/api/push/vapid-key');
        if (keyRes.ok && keyRes.data?.publicKey) {
          let sub = await reg.pushManager.getSubscription();
          if (!sub) {
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(keyRes.data.publicKey) as unknown as BufferSource
            });
          }
          if (sub) {
            const subRes = await apiFetch<{ ok?: boolean }>('/api/push/subscribe', {
              method: 'POST',
              body: JSON.stringify({ subscription: sub.toJSON() })
            });
            pushSaved = subRes.ok;
          }
        }
      } catch {
        /* local ServiceWorker showNotification still works */
      }
    }

    if (pushSaved) {
      const tRes = await apiFetch<{ ok?: boolean; sent?: number }>('/api/push/test', { method: 'POST' });
      if (!tRes.ok || !(tRes.data?.sent && tRes.data.sent > 0)) {
        await showNativeNotification('Super Nova — تم تفعيل الإشعارات', 'ستصلك تنبيهات المنصة الجديدة حسب فئة حسابك.', 'sn-welcome');
      }
    } else {
      await showNativeNotification('Super Nova — تم تفعيل الإشعارات', 'ستصلك تنبيهات المنصة الجديدة حسب فئة حسابك.', 'sn-welcome');
    }
    toast('تم تفعيل إشعارات الجهاز والمنصة بنجاح!', 'ok');
    refreshPushUI();
  } catch {
    toast('تعذّر تفعيل إشعارات المتصفح الآن', 'err');
  }
}

async function disablePhoneNotifications() {
  lsSet('sn_push_enabled', '0');
  try {
    const reg = await registerServiceWorker();
    const sub = await reg?.pushManager?.getSubscription();
    const endpoint = sub?.endpoint || '';
    if (sub) await sub.unsubscribe().catch(() => {});
    await apiFetch('/api/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint }) });
  } catch {
    /* ignore */
  }
  toast('تم إيقاف إشعارات الجهاز مؤقتًا', 'ok');
  refreshPushUI();
}

async function testPhoneNotification() {
  if (notificationPerm() !== 'granted') {
    await enablePhoneNotifications();
    return;
  }
  const tRes = await apiFetch<{ ok?: boolean; sent?: number }>('/api/push/test', { method: 'POST' });
  if (!tRes.ok || !(tRes.data?.sent && tRes.data.sent > 0)) {
    await showNativeNotification('Super Nova — إشعار تجريبي', 'إشعارات التحديثات الجديدة تعمل بنجاح على جهازك.', 'sn-test');
  }
  toast('تم إرسال إشعار تجريبي لجهازك', 'ok');
}

function dismissPushOptIn() {
  lsSet('sn_push_dismissed', '1');
  refreshPushUI();
}

function refreshPushUI() {
  const host = $('sn-push-optin-host');
  if (host) host.innerHTML = renderPushOptInBanner();
  if ($('sn-feed-modal-host')) renderCategoryFeedModalBody();
}

function renderPushOptInBanner(): string {
  const perm = notificationPerm();
  if (perm === 'unsupported' || perm === 'granted' || lsGet('sn_push_dismissed') === '1') return '';
  return `<div class="card sn-push-card">
    <div class="row sp" style="gap:12px;flex-wrap:wrap">
      <div class="row" style="gap:10px;flex:1;min-width:220px">
        <div class="sn-push-ico">${ic('bell')}</div>
        <div>
          <b>تفعيل إشعارات الموبايل والمتصفح</b>
          <div class="sub" style="margin:2px 0 0">${
            perm === 'denied'
              ? 'الإشعارات محظورة حاليًا من المتصفح — يمكنك السماح بها من إعدادات الموقع.'
              : 'وافق لاستلام إشعارات فورية على هاتفك فور صدور درجات، حصص، واجبات أو تنبيهات جديدة.'
          }</div>
        </div>
      </div>
      <div class="row" style="gap:6px">
        ${perm !== 'denied' ? `<button class="btn sm" onclick="window.SN.enablePhoneNotifications()">${ic('check')} موافق — فعّل الإشعارات</button>` : ''}
        <button class="btn out sm" onclick="window.SN.dismissPushOptIn()">لاحقًا</button>
      </div>
    </div>
  </div>`;
}

function roleFeedCategories(): { id: string; label: string; icon: string }[] {
  if (S.role === 'student') {
    return [
      { id: 'all', label: 'الكل', icon: 'bell' },
      { id: 'polls', label: 'الاستطلاعات', icon: 'barChart' },
      { id: 'lectures', label: 'المحاضرات', icon: 'video' },
      { id: 'homework', label: 'الواجبات', icon: 'clip' },
      { id: 'exams', label: 'الاختبارات', icon: 'edit' },
      { id: 'grades', label: 'الدرجات', icon: 'award' },
      { id: 'attendance', label: 'الحضور', icon: 'barcode' },
      { id: 'transfers', label: 'نقل المجموعات', icon: 'swap' },
      { id: 'reports', label: 'التقارير والإنذارات', icon: 'file' }
    ];
  }
  if (S.role === 'parent') {
    return [
      { id: 'all', label: 'الكل', icon: 'bell' },
      { id: 'messages', label: 'رسائل الدكتور', icon: 'chat' },
      { id: 'grades', label: 'درجات الطالب', icon: 'award' },
      { id: 'attendance', label: 'الحضور والغياب', icon: 'check' },
      { id: 'transfers', label: 'نقل المجموعة', icon: 'swap' },
      { id: 'warnings', label: 'إنذارات الاختبار', icon: 'shield' },
      { id: 'reports', label: 'التقارير والملاحظات', icon: 'file' }
    ];
  }
  return [
    { id: 'all', label: 'الكل', icon: 'bell' },
    { id: 'transfers', label: 'طلبات النقل', icon: 'swap' },
    { id: 'messages', label: 'رسائل أولياء الأمور', icon: 'chat' },
    { id: 'warnings', label: 'إنذارات الخروج', icon: 'shield' },
    { id: 'exams', label: 'تسليم الاختبارات', icon: 'edit' },
    { id: 'homework', label: 'تسليم الواجبات', icon: 'clip' },
    { id: 'attendance', label: 'الغياب والتأخير', icon: 'barcode' }
  ];
}

function feedCatLabel(cat: FeedCategory): string {
  const m: Record<FeedCategory, string> = {
    lectures: 'محاضرات',
    homework: 'واجبات',
    exams: 'اختبارات',
    grades: 'درجات',
    attendance: 'حضور وغياب',
    warnings: 'إنذار اختبار',
    reports: 'تقارير',
    transfers: 'نقل مجموعات',
    polls: 'استطلاعات',
    messages: 'رسائل مباشرة'
  };
  return m[cat] || 'تنبيه';
}

function feedCatTone(cat: FeedCategory): string {
  if (cat === 'warnings') return 'red';
  if (cat === 'grades') return 'green';
  if (cat === 'exams' || cat === 'polls') return 'amber';
  if (cat === 'lectures' || cat === 'transfers') return 'teal';
  if (cat === 'homework' || cat === 'messages') return 'blue';
  if (cat === 'attendance') return 'orange';
  return 'gray';
}

function feedCatTargetTab(cat: FeedCategory): string {
  if (S.role === 'student') {
    if (cat === 'lectures') return 'lectures';
    if (cat === 'homework') return 'homework';
    if (cat === 'exams' || cat === 'grades') return 'exams';
    if (cat === 'attendance') return 'attendance';
    if (cat === 'transfers') return 'schedule';
    return 'home';
  }
  if (S.role === 'parent') {
    if (cat === 'grades') return 'grades';
    if (cat === 'attendance') return 'attendance';
    if (cat === 'messages') return 'summary';
    return 'notes';
  }
  if (cat === 'warnings' || cat === 'exams') return 'exams';
  if (cat === 'homework') return 'homework';
  if (cat === 'attendance') return 'attendance';
  if (cat === 'transfers') return 'groups';
  if (cat === 'messages') return 'reports';
  if (cat === 'polls') return 'polls';
  return 'dash';
}

function syncAlertBellBadge() {
  const bell = $('portal-alert-bell');
  const cntEl = $('portal-alert-cnt');
  if (!bell || !cntEl) return;
  const unread = unreadFeedEvents().length + (isStaffSession() ? unreadExamAlerts().length : 0);
  // Avoid double counting warnings if feedEvents already has recent items
  const feedUnread = unreadFeedEvents().length;
  const staffUnread = isStaffSession() ? unreadExamAlerts().length : 0;
  const displayUnread = Math.max(feedUnread, staffUnread);
  bell.classList.toggle('has-unread', displayUnread > 0);
  bell.classList.toggle('has-urgent', unread > 0 && isStaffSession() && staffUnread > 0);
  if (displayUnread > 0) {
    cntEl.textContent = displayUnread > 99 ? '99+' : String(displayUnread);
    cntEl.style.display = 'inline-flex';
  } else {
    cntEl.style.display = 'none';
  }
}

async function pollCategoryFeed(announceNew = true) {
  if (!authToken || !S.role) return;
  const res = await apiFetch<{
    ok?: boolean;
    viewerKey?: string;
    events?: FeedEventItem[];
    unreadCount?: number;
    byCat?: Record<string, number>;
  }>('/api/portal/feed');
  if (!res.ok || !Array.isArray(res.data?.events)) return;

  const incoming = res.data.events;
  feedByCat = res.data.byCat || {};
  DB.feedEvents = incoming;

  if (!feedSeeded) {
    incoming.forEach((ev) => feedKnownIds.add(ev.id));
    feedSeeded = true;
  } else {
    const newlyArrived = incoming.filter((ev) => !feedKnownIds.has(ev.id));
    newlyArrived.forEach((ev) => feedKnownIds.add(ev.id));
    if (announceNew && newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      if (!isStaffSession() || latest.cat !== 'warnings') {
        playExamAlertTone(latest.cat === 'warnings');
        toast(`${latest.title}: ${latest.body}`, latest.cat === 'warnings' ? 'err' : 'ok');
      }
      void showNativeNotification(latest.title, latest.body, `sn-${latest.cat}-${latest.id}`);
      if ($('sn-feed-modal-host')) renderCategoryFeedModalBody();
    }
  }

  syncAlertBellBadge();
}

async function pollExamAlerts(announceNew = true) {
  if (!authToken || !isStaffSession()) return;
  const res = await apiFetch<{ ok?: boolean; alerts?: ExamAlertItem[]; unreadCount?: number }>('/api/portal/exam-alerts');
  if (!res.ok || !Array.isArray(res.data?.alerts)) return;

  const incoming = res.data.alerts;
  const vk = staffViewerKey();
  DB.examAlerts = incoming;

  if (!alertSeeded) {
    incoming.forEach((al) => alertKnownIds.add(al.id));
    alertSeeded = true;
    const unread = incoming.filter((al) => !(al.readBy || []).includes(vk)).length;
    if (unread > 0 && announceNew) {
      toast(`يوجد ${unread} تنبيه خروج من الاختبارات بحاجة للمراجعة`, 'err');
    }
  } else {
    const newlyArrived = incoming.filter((al) => !alertKnownIds.has(al.id));
    newlyArrived.forEach((al) => alertKnownIds.add(al.id));
    if (announceNew && newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      playExamAlertTone(latest.closed);
      toast(
        latest.closed
          ? `إغلاق اختبار (3/3): ${short(latest.studentName)} في «${latest.examTitle}»`
          : `إنذار (${latest.warningNo}/3): ${short(latest.studentName)} خرج من «${latest.examTitle}»`,
        'err'
      );
      void showNativeNotification(
        latest.closed ? `إغلاق اختبار (3/3) — ${latest.studentName}` : `إنذار (${latest.warningNo}/3) — ${latest.studentName}`,
        latest.reason,
        `sn-warn-${latest.id}`
      );
      if (S.tab === 'dash' || S.tab === 'exams') refresh();
    }
  }

  syncAlertBellBadge();
  const dashFeed = $('sn-staff-alerts-host');
  if (dashFeed) dashFeed.innerHTML = renderStaffExamAlertsBanner();
}

function startAlertPoller() {
  stopAlertPoller();
  alertKnownIds = new Set((DB.examAlerts || []).map((al) => al.id));
  feedKnownIds = new Set((DB.feedEvents || []).map((ev) => ev.id));
  alertSeeded = false;
  feedSeeded = false;
  if (!S.role) return;

  void registerServiceWorker().then(() => void syncExistingPushSubscription());
  syncAlertBellBadge();
  void pollCategoryFeed(true);
  if (isStaffSession()) void pollExamAlerts(true);

  alertPollTimer = window.setInterval(() => {
    if (!document.hidden) {
      void pollCategoryFeed(true);
      if (isStaffSession()) void pollExamAlerts(true);
    }
  }, 5500);

  alertVisHandler = () => {
    if (!document.hidden) {
      void pollCategoryFeed(true);
      if (isStaffSession()) void pollExamAlerts(true);
    }
  };
  document.addEventListener('visibilitychange', alertVisHandler);
}

function stopAlertPoller() {
  if (alertPollTimer) {
    clearInterval(alertPollTimer);
    alertPollTimer = 0;
  }
  if (alertVisHandler) {
    document.removeEventListener('visibilitychange', alertVisHandler);
    alertVisHandler = null;
  }
  alertKnownIds.clear();
  feedKnownIds.clear();
  alertSeeded = false;
  feedSeeded = false;
  feedByCat = {};
}

async function ackFeedEvents(mode: 'read_one' | 'read_all', eventId = '', cat = '') {
  const res = await apiFetch<{
    ok?: boolean;
    error?: string;
    events?: FeedEventItem[];
    byCat?: Record<string, number>;
  }>('/api/portal/feed/read', {
    method: 'POST',
    body: JSON.stringify({ mode, eventId, cat: cat === 'all' ? '' : cat })
  });
  if (!res.ok || !Array.isArray(res.data?.events)) {
    toast(res.data?.error || 'تعذر تحديث الإشعارات', 'err');
    return;
  }
  DB.feedEvents = res.data.events;
  feedByCat = res.data.byCat || {};
  syncAlertBellBadge();
  if ($('sn-feed-modal-host')) renderCategoryFeedModalBody();
}

function setFeedCat(cat: string) {
  activeFeedCat = cat || 'all';
  if ($('sn-feed-modal-host')) renderCategoryFeedModalBody();
}

function openCategoryFeedModal(initialCat = 'all') {
  activeFeedCat = initialCat || 'all';
  openModal('مركز التنبيهات والإشعارات حسب الفئة', `<div id="sn-feed-modal-host"></div>`, true);
  renderCategoryFeedModalBody();
  void pollCategoryFeed(false);
}

function renderCategoryFeedModalBody() {
  const host = $('sn-feed-modal-host');
  if (!host) return;
  const vk = currentViewerKey();
  const cats = roleFeedCategories();
  const listAll = DB.feedEvents || [];
  const filtered = listAll.filter((ev) => {
    if (activeFeedCat === 'all') return true;
    if (S.role === 'student' && activeFeedCat === 'reports') return ev.cat === 'reports' || ev.cat === 'warnings';
    return ev.cat === activeFeedCat;
  });

  const perm = notificationPerm();
  const pushRow = `<div class="sn-push-status-row">
    <div class="row" style="gap:8px;flex:1;min-width:200px">
      ${ic('phone')}
      <div>
        <b>إشعارات الهاتف والمتصفح</b>
        <div class="sub" style="margin:0">${
          perm === 'granted'
            ? 'مفعّلة — ستصلك أحدث التنبيهات على جهازك.'
            : perm === 'denied'
              ? 'مرفوضة من إعدادات المتصفح.'
              : 'غير مفعّلة بعد — اضغط للموافقة واستلام التنبيهات على هاتفك.'
        }</div>
      </div>
    </div>
    <div class="row" style="gap:6px">
      ${
        perm === 'granted'
          ? `<button class="btn teal sm" onclick="window.SN.testPhoneNotification()">تجربة إشعار</button>
             <button class="btn out sm" onclick="window.SN.disablePhoneNotifications()">إيقاف</button>`
          : perm !== 'denied' && perm !== 'unsupported'
            ? `<button class="btn sm" onclick="window.SN.enablePhoneNotifications()">${ic('check')} تفعيل إشعارات الهاتف</button>`
            : ''
      }
      ${isStaffSession() ? `<button class="btn out sm" onclick="window.SN.openExamAlertsModal()">${ic('shield')} سجل إنذارات الاختبار (${(DB.examAlerts || []).length})</button>` : ''}
    </div>
  </div>`;

  const tabsHtml = `<div class="sn-feed-tabs">${cats
    .map((c) => {
      const cnt =
        c.id === 'all'
          ? unreadFeedEvents().length
          : c.id === 'reports' && S.role === 'student'
            ? (feedByCat.reports || 0) + (feedByCat.warnings || 0)
            : feedByCat[c.id] || 0;
      return `<button type="button" class="sn-feed-tab ${activeFeedCat === c.id ? 'on' : ''}" onclick="window.SN.setFeedCat('${c.id}')">
        ${ic(c.icon)}<span>${esc(c.label)}</span>${cnt > 0 ? `<em class="sn-feed-cnt">${cnt}</em>` : ''}
      </button>`;
    })
    .join('')}</div>`;

  const bodyHtml = filtered.length
    ? `<div class="row sp" style="margin:8px 0 10px">
         <span class="sub" style="margin:0">${filtered.length} تنبيه في هذه الفئة</span>
         <button class="btn teal sm" onclick="window.SN.ackFeedEvents('read_all','','${jsArg(activeFeedCat)}')">${ic('check')} تحديد القسم كمقروء</button>
       </div>` +
      filtered
        .slice(0, 80)
        .map((ev) => {
          const isUnread = !(ev.readBy || []).includes(vk);
          const targetTab = feedCatTargetTab(ev.cat);
          return `<div class="sn-al-item ${isUnread ? 'is-unread' : ''} ${ev.cat === 'warnings' ? 'is-closed' : ''}">
            <div class="sn-al-main">
              <div class="sn-al-top">
                ${badge(feedCatLabel(ev.cat), feedCatTone(ev.cat))}
                <b>${esc(ev.title)}</b>
                ${isUnread ? badge('جديد', 'teal') : ''}
              </div>
              <div class="sn-al-desc">${esc(ev.body)}</div>
              <div class="sn-al-meta">${ic('clock')} ${formatAlertTime(ev.at)}</div>
            </div>
            <div class="sn-al-act">
              <button class="btn out sm" onclick="window.SN.closeModal();window.SN.go('${jsArg(targetTab)}')">فتح القسم</button>
              ${isUnread ? `<button class="btn teal sm" onclick="window.SN.ackFeedEvents('read_one','${jsArg(ev.id)}')">مقروء</button>` : ''}
            </div>
          </div>`;
        })
        .join('')
    : empty('لا توجد تنبيهات جديدة في هذه الفئة حاليًا', 'bell');

  host.innerHTML = pushRow + tabsHtml + bodyHtml;
}

async function ackExamAlerts(mode: 'read_one' | 'read_all' | 'delete_one' | 'clear_all', alertId = '') {
  const res = await apiFetch<{ ok?: boolean; error?: string; alerts?: ExamAlertItem[] }>('/api/portal/exam-alerts/ack', {
    method: 'POST',
    body: JSON.stringify({ mode, alertId })
  });
  if (!res.ok || !Array.isArray(res.data?.alerts)) {
    toast(res.data?.error || 'تعذر تحديث التنبيهات', 'err');
    return;
  }
  DB.examAlerts = res.data.alerts;
  DB.examAlerts.forEach((al) => alertKnownIds.add(al.id));
  syncAlertBellBadge();
  if ($('sn-alerts-modal-list')) renderExamAlertsModalBody();
  if (S.tab === 'dash' || S.tab === 'exams') refresh();
}

function alertWarningLabel(w: number, closed: boolean): string {
  if (closed || w >= 3) return 'إنذار ثالث (3/3) — تم الإغلاق';
  if (w === 2) return 'إنذار ثانٍ (2/3)';
  return 'إنذار أول (1/3)';
}

function formatAlertTime(at: string): string {
  try {
    return new Date(at).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderExamAlertsModalBody() {
  const host = $('sn-alerts-modal-list');
  if (!host) return;
  const list = DB.examAlerts || [];
  const vk = staffViewerKey();
  const canDel = S.role === 'owner' || can('exams');
  if (!list.length) {
    host.innerHTML = empty('لا توجد تنبيهات خروج من الاختبارات حاليًا', 'bell');
    return;
  }
  host.innerHTML =
    `<div class="row" style="margin-bottom:10px;justify-content:space-between;flex-wrap:wrap">
      <span class="sub" style="margin:0">يصل التنبيه تلقائيًا للدكتور والمشرفين عند خروج أي طالب أثناء الاختبار (إغلاق تلقائي في الإنذار الثالث).</span>
      <div class="row" style="gap:6px">
        <button class="btn teal sm" onclick="window.SN.ackExamAlerts('read_all')">${ic('check')} تحديد الكل كمقروء</button>
        ${canDel ? `<button class="btn red sm" onclick="window.SN.ackExamAlerts('clear_all')">${ic('trash')} مسح السجل</button>` : ''}
      </div>
    </div>` +
    list
      .map((al) => {
        const isUnread = !(al.readBy || []).includes(vk);
        const g = grp(al.groupId);
        return `<div class="sn-al-item ${isUnread ? 'is-unread' : ''} ${al.closed ? 'is-closed' : ''}">
          <div class="sn-al-main">
            <div class="sn-al-top">
              <b>${esc(al.studentName)}</b>
              <span class="badge b-gray" dir="ltr">${al.studentCode}</span>
              ${g ? `<span class="badge b-blue">${esc(g.name)}</span>` : ''}
              ${badge(alertWarningLabel(al.warningNo, al.closed), al.closed || al.warningNo >= 2 ? 'red' : 'orange')}
              ${isUnread ? badge('جديد', 'teal') : ''}
            </div>
            <div class="sn-al-desc">${esc(al.reason)}</div>
            <div class="sn-al-meta">${ic('file')} ${esc(al.examTitle)} · ${ic('clock')} ${formatAlertTime(al.at)}</div>
          </div>
          <div class="sn-al-act">
            <button class="btn out sm" onclick="window.SN.closeModal();window.SN.examResults('${jsArg(al.examId)}')">النتائج</button>
            ${isUnread ? `<button class="btn teal sm" onclick="window.SN.ackExamAlerts('read_one','${jsArg(al.id)}')">تم الاطلاع</button>` : ''}
            ${canDel ? `<button class="btn out sm" style="color:var(--red)" onclick="window.SN.ackExamAlerts('delete_one','${jsArg(al.id)}')" aria-label="حذف">${ic('trash')}</button>` : ''}
          </div>
        </div>`;
      })
      .join('');
}

function openExamAlertsModal() {
  openModal('تنبيهات مراقبة الاختبارات (الدكتور والمشرفين)', `<div id="sn-alerts-modal-list"></div>`, true);
  renderExamAlertsModalBody();
}

function renderStaffExamAlertsBanner(compact = false): string {
  const list = DB.examAlerts || [];
  const vk = staffViewerKey();
  const unread = list.filter((al) => !(al.readBy || []).includes(vk));
  const show = unread.length ? unread.slice(0, 5) : compact ? [] : list.slice(0, 3);
  if (!show.length) return '';
  return `<div class="card sn-al-card ${unread.length ? 'has-unread' : ''}">
    <div class="row sp" style="margin-bottom:10px;flex-wrap:wrap;gap:8px">
      <div class="card-h" style="margin:0;color:var(--red)">${ic('bell')} تنبيهات الخروج من الاختبارات ${unread.length ? badge(unread.length + ' غير مقروء', 'red') : badge('أحدث التنبيهات', 'gray')}</div>
      <div class="row" style="gap:6px">
        ${unread.length ? `<button class="btn teal sm" onclick="window.SN.ackExamAlerts('read_all')">${ic('check')} تم الاطلاع على الكل</button>` : ''}
        <button class="btn out sm" onclick="window.SN.openExamAlertsModal()">عرض كل التنبيهات (${list.length})</button>
      </div>
    </div>
    <div class="sn-al-feed">
      ${show
        .map((al) => {
          const isUnread = !(al.readBy || []).includes(vk);
          const g = grp(al.groupId);
          return `<div class="sn-al-item ${isUnread ? 'is-unread' : ''} ${al.closed ? 'is-closed' : ''}">
            <div class="sn-al-main">
              <div class="sn-al-top">
                <b>${esc(al.studentName)}</b>
                <span class="badge b-gray" dir="ltr">${al.studentCode}</span>
                ${g ? `<span class="badge b-blue">${esc(g.name)}</span>` : ''}
                ${badge(alertWarningLabel(al.warningNo, al.closed), al.closed || al.warningNo >= 2 ? 'red' : 'orange')}
              </div>
              <div class="sn-al-desc">${esc(al.reason)}</div>
              <div class="sn-al-meta">${ic('file')} ${esc(al.examTitle)} · ${ic('clock')} ${formatAlertTime(al.at)}</div>
            </div>
            <div class="sn-al-act">
              <button class="btn out sm" onclick="window.SN.examResults('${jsArg(al.examId)}')">النتائج</button>
              ${isUnread ? `<button class="btn teal sm" onclick="window.SN.ackExamAlerts('read_one','${jsArg(al.id)}')">تم الاطلاع</button>` : ''}
            </div>
          </div>`;
        })
        .join('')}
    </div>
  </div>`;
}

/* ---------- Internal Shell ---------- */
function renderShell() {
  document.body.classList.remove('sn-hero-mode');
  document.body.style.background = '';

  const sObj = S.role === 'student' || S.role === 'parent' ? stu(S.code!) : null;
  const uObj = sObj ? null : staffUser();
  const name = sObj ? (S.role === 'parent' ? 'ولي أمر ' + sObj.name : sObj.name) : uObj!.name;
  const rt = ROLE_TXT[S.role || 'student'];
  const help =
    S.role === 'owner'
      ? ['استطلاعات وتواصل', 'تابع الاستطلاعات وطلبات النقل ورسائل أولياء الأمور', 'الاستطلاعات المؤقتة', 'polls']
      : S.role === 'student' || S.role === 'parent'
      ? ['تحتاج مساعدة؟', 'فريق دعم Super Nova معاك', 'تواصل معنا', 'support']
      : ['تحتاج مساعدة؟', 'تابع الحضور والطلاب بسرعة', 'لوحة المتابعة', 'dash'];

  const app = $('app');
  if (!app) return;
  app.innerHTML = `<div class="app-shell sn-portal-enter" id="app-shell">
    <aside class="sidebar" id="side">
      <div class="brand side-brand">
        <div class="brand-mark">${snLogoSvg()}</div>
        <div class="brand-txt"><b>Super Nova</b><small>د. سيد مجدي · فيزياء</small></div>
        <button type="button" class="side-exit-arrow" onclick="window.SN.sideExit()" title="إغلاق القائمة أو الرجوع" aria-label="إغلاق القائمة أو الرجوع">${ic('chevR')}</button>
      </div>
      <div class="side-label">التنقل السريع</div>
      <nav id="nav" aria-label="التنقل"></nav>
      <div class="side-bottom">
        <div class="help-card">${ic('headset')}<b>${help[0]}</b><span>${help[1]}</span><button onclick="window.SN.go('${help[3]}')">${help[2]} ${ic('chevL')}</button></div>
        <button class="logout" onclick="window.SN.logout()">${ic('logout')} تسجيل الخروج</button>
      </div>
    </aside>
    <div class="scrim" id="scrim" onclick="window.SN.toggleSide(false)"></div>
    <main class="main">
      <header class="topbar">
        <button class="hamb" onclick="window.SN.toggleSide()" aria-label="القائمة">${ic('menu')}</button>
        <div class="crumb-wrap"><span class="crumb">Super Nova</span><span id="crumb" class="crumb-pill"></span></div>
        <div class="tb-sp"></div>
        <div class="tb-act">
          <button class="icon-btn sn-alert-bell" id="portal-alert-bell" onclick="window.SN.openCategoryFeedModal()" title="التنبيهات والإشعارات حسب الفئة" aria-label="التنبيهات والإشعارات">${ic('bell')}<span class="sn-bell-cnt" id="portal-alert-cnt" style="display:none">0</span></button>
          <button class="top-out" onclick="window.SN.logout()" title="تسجيل الخروج">${ic('logout')}<span>خروج</span></button>
          <button class="icon-btn" id="theme-btn" onclick="window.SN.toggleTheme()" title="تغيير المظهر" aria-label="تغيير المظهر">${getTheme() === 'dark' ? ic('sun') : ic('moon')}</button>
          <span class="pill p-${S.role}">${rt}</span>
          <div class="avatar">${esc((name.replace(/^(د\.|أ\.|ولي أمر)\s*/, '') || 'س')[0])}</div>
          <div class="user-mini"><b>${esc(name)}</b><span>${rt}</span></div>
        </div>
      </header>
      <section class="content" id="view"></section>
    </main>
    <nav class="mobile-bottom-nav" id="mobile-nav" aria-label="التنقل السريع للهاتف"></nav>
  </div>`;
  startAlertPoller();
  refresh();
}

function toggleSide(f?: boolean) {
  const s = $('side');
  const c = $('scrim');
  if (!s || !c) return;
  const on = f === undefined ? !s.classList.contains('show') : f;
  s.classList.toggle('show', on);
  c.classList.toggle('show', on);
}

function sideExit() {
  const s = $('side');
  if (window.innerWidth <= 900 && s?.classList.contains('show')) {
    toggleSide(false);
    return;
  }
  const homeTab = defaultTab();
  if (S.tab !== homeTab) {
    go(homeTab);
  } else {
    logout();
  }
}

function drawNav() {
  const n = $('nav');
  const mn = $('mobile-nav');
  const items = navItems();
  const [accent, accentSoft] = PAGE_COLORS[S.tab] || ['#1D5C96', 'rgba(29, 92, 150, 0.12)'];
  const shell = $('app-shell');
  if (shell) {
    shell.style.setProperty('--page-accent', accent);
    shell.style.setProperty('--page-accent-s', accentSoft);
  }

  const pendingTransfers = isStaffSession() ? (DB.transferRequests || []).filter((t) => t.status === 'pending').length : 0;
  const unreadMsgs = isStaffSession() ? (DB.parentMessages || []).filter((m) => m.sender === 'parent' && !m.readByStaff).length : 0;
  const activePolls = isStaffSession() ? (DB.polls || []).filter((p) => Date.parse(p.expiresAt) > Date.now()).length : 0;

  if (n) {
    n.innerHTML = items
      .map(([k, i, l]) => {
        const cnt = k === 'groups' ? pendingTransfers : k === 'reports' ? unreadMsgs : k === 'polls' ? activePolls : 0;
        const cntHtml = cnt > 0 ? `<span class="nav-cnt tabular-nums">${cnt}</span>` : '';
        return `<button class="nav-item ${S.tab === k ? 'on' : ''}" data-nav-key="${k}" onclick="window.SN.go('${k}')">${ic(i, 'ni')}<span class="nav-lbl">${l}</span>${cntHtml}</button>`;
      })
      .join('');
  }
  if (mn) {
    const picks = items.slice(0, 4);
    const shortLabels: Record<string, string> = {
      'الرئيسية': 'الرئيسية',
      'نظرة عامة': 'الرئيسية',
      'الملخص الأسبوعي': 'الملخص',
      'بنك القوانين والمراجعة': 'بنك القوانين',
      'بنك القوانين والملخصات': 'القوانين',
      'الاستطلاعات المؤقتة': 'الاستطلاعات',
      'قارئ الكود الخطي': 'القارئ الخطي',
      'متابعة المذاكرة': 'المذاكرة',
      'لوحة الشرف والترتيب': 'الترتيب',
      'الامتحانات والدرجات': 'الامتحانات',
      'الدرجات والترتيب': 'الدرجات',
      'المجموعات والمراحل': 'المجموعات',
      'الحضور و QR': 'الحضور'
    };
    mn.innerHTML =
      picks
        .map(([k, i, l]) => `<button class="mbn-btn ${S.tab === k ? 'on' : ''}" onclick="window.SN.go('${k}')">${ic(i)}<span>${esc(shortLabels[l] || l)}</span></button>`)
        .join('') +
      `<button class="mbn-btn" onclick="window.SN.toggleSide(true)">${ic('menu')}<span>المزيد</span></button>`;
  }
  const c = $('crumb');
  const it = items.find((x) => x[0] === S.tab);
  if (c) {
    c.innerHTML = it ? `${ic(it[1])}<span>${esc(it[2])}</span>` : '';
  }
}

function drawView() {
  if (S.tab !== 'scanner') stopInlineScanner();
  stopPollCountdownLoop();
  flushAllVideoProgress(true);
  const v = $('view');
  if (!v) return;
  const f = VIEWS[viewGroup()][S.tab];
  if (!f) {
    S.tab = defaultTab();
    return refresh();
  }
  v.classList.remove('view-rise');
  v.innerHTML = f();
  cleanupOrphanedVideoPlayers();
  void v.offsetWidth;
  v.classList.add('view-rise');
  initVideoPlayers();
  syncPollCountdowns();
  if (S.tab === 'scanner') {
    window.setTimeout(() => {
      const inp = $('ls-in') as HTMLInputElement | null;
      if (inp) inp.focus();
    }, 60);
  }
}

function refresh() {
  if (!navItems().some((x) => x[0] === S.tab)) S.tab = defaultTab();
  drawNav();
  drawView();
}

function go(t: string) {
  flushAllVideoProgress(true);
  if (S.tab === 'scanner' && t !== 'scanner') stopInlineScanner();
  const pressed = document.querySelector<HTMLElement>(`.nav-item[data-nav-key="${t}"]`);
  if (pressed) {
    pressed.classList.add('is-switching');
    window.setTimeout(() => pressed.classList.remove('is-switching'), 220);
  }
  S.tab = t;
  toggleSide(false);
  refresh();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- Banners & Role Views ---------- */
const bannerHTML = (kicker: string, title: string, sub: string, portraitImg?: string, bgImg?: string) => `
  <div class="banner ${bgImg ? 'img' : ''}" ${bgImg ? `style="background-image:url(&quot;${esc(bgImg)}&quot;)"` : ''}>
    <div>
      <span>${esc(kicker)}</span>
      <h1>${esc(title)}</h1>
      <p>${esc(sub)}</p>
    </div>
    ${
      portraitImg
        ? `<div class="banner-portrait"><img src="${esc(portraitImg)}" alt="${esc(title)}" referrerpolicy="no-referrer" /></div>`
        : `<div class="banner-symbol">${ic('nova')}</div>`
    }
  </div>`;

function roleBanner(): string {
  const sb = DB.settings.studentBanner;
  const tb = DB.settings.teacherBanner;
  const defaultBanner = '/assets/aistudio/1794942934367_f748844b.jpg';

  let bannerImg = sb.img || defaultBanner;
  let heading = '';
  let actions = '';

  if (S.role === 'student') {
    heading = `مرحبا بك يا ${esc(short(stu(S.code!)?.name || 'طالبنا'))}`;
    actions = `
      <button class="btn sm" onclick="window.SN.go('lectures')">${ic('video')} المحاضرات</button>
      <button class="btn teal sm" onclick="window.SN.go('exams')">${ic('edit')} الامتحانات</button>`;
  } else if (S.role === 'parent') {
    heading = `مرحبا بك يا ولي أمر ${esc(short(stu(S.code!)?.name || 'الطالب'))}`;
    actions = `
      <button class="btn sm" onclick="window.SN.go('grades')">${ic('award')} الدرجات والترتيب</button>
      <button class="btn teal sm" onclick="window.SN.go('attendance')">${ic('check')} سجل الحضور</button>`;
  } else if (S.role === 'supervisor') {
    bannerImg = tb.img || sb.img || defaultBanner;
    heading = `مرحبا بك يا ${esc(staffUser()?.name || 'مشرفنا')}`;
    actions = `
      <button class="btn sm" onclick="window.SN.go('attendance')">${ic('qr')} الحضور و QR</button>
      <button class="btn teal sm" onclick="window.SN.go('students')">${ic('users')} الطلاب</button>`;
  } else {
    bannerImg = tb.img || sb.img || defaultBanner;
    const ownerName = esc(staffUser()?.name || DB.owner.name || 'د. سيد مجدي');
    heading =
      S.role === 'owner'
        ? `مرحبا بك يا <span class="sn-owner-electric">${ownerName}</span>`
        : `مرحبا بك يا ${ownerName}`;
    actions = `
      <button class="btn sm" onclick="window.SN.go('students')">${ic('users')} الطلاب</button>
      <button class="btn teal sm" onclick="window.SN.go('exams')">${ic('file')} الامتحانات</button>`;
  }

  return `<div class="student-showcase-banner">
    <div class="student-showcase-img-wrap">
      <img src="${esc(bannerImg)}" alt="THE SUPERNOVA — Dr. Sayed Magdy فيزياء ثانوية عامة" referrerpolicy="no-referrer" />
    </div>
    <div class="student-showcase-bar">
      <h2>${heading}</h2>
      <div class="row">${actions}</div>
    </div>
  </div>`;
}

/* =====================================================================
   STUDENT PORTAL
   ===================================================================== */
const forGroup = (x: { groupIds?: string[] }, s: StudentItem) => !x.groupIds || !x.groupIds.length || x.groupIds.includes(s.groupId);
const todayISO = () => iso(new Date());
const attemptOf = (eid: string, code: number) => DB.attempts.find((a) => a.examId === eid && a.studentCode === code);
const subOf = (hid: string, code: number) => DB.submissions.find((x) => x.hwId === hid && x.studentCode === code);
const stBadge = (a: AttendanceItem) =>
  a.status === 'absent'
    ? badge('غائب', 'red')
    : a.status === 'late'
      ? badge('متأخر ' + a.lateMin + ' د', 'orange')
      : badge(a.lateMin > 0 ? 'حاضر (بعد ' + a.lateMin + ' د)' : 'حاضر', 'green');

const gradeRows = (list: typeof DB.grades) =>
  list.length
    ? `<div class="tw"><table><thead><tr><th>التاريخ</th><th>الاختبار</th><th>المادة</th><th>الدرجة</th><th>النسبة</th></tr></thead><tbody>${list
        .map((g) => {
          const p = (g.score / g.max) * 100;
          return `<tr><td>${fmtDs(g.date)}</td><td>${esc(g.title)}</td><td>${esc(g.subject || '—')}</td><td><b>${g.score}</b> / ${g.max}</td><td>${badge(r0(p) + '%', p >= 75 ? 'green' : p >= 50 ? 'yel' : 'red')}</td></tr>`;
        })
        .join('')}</tbody></table></div>`
    : empty('لا توجد درجات مسجلة بعد', 'edit');

function rankGap(code: number) {
  const all = allStats();
  const me = all[code];
  if (!me || me.pct === null) return null;
  const list = Object.values(all)
    .filter((x) => x.groupId === me.groupId && x.pct !== null)
    .sort((a, b) => b.pct! - a.pct!);
  const higher = list.filter((x) => x.pct! > me.pct!);
  const next = higher[higher.length - 1];
  return {
    rank: me.rankGrp,
    n: me.nGrp,
    top: !next,
    gap: next ? next.pct! - me.pct! : 0,
    fill: next ? Math.max(6, Math.min(100, (me.pct! / next.pct!) * 100)) : 100
  };
}

const nextRankCard = (code: number) => {
  const r = rankGap(code);
  const st = allStats()[code];
  const g = grp(st?.groupId || '');
  if (!r) return `<div class="note blue" style="margin-bottom:14px">${ic('trophy')}<span>سيظهر ترتيبك بعد تسجيل أول درجة لك.</span></div>`;
  return `<div class="card" style="background:linear-gradient(110deg,var(--blue-s),var(--card));cursor:pointer" onclick="window.SN.go('rank')"><div class="row sp" style="flex-wrap:wrap;gap:6px"><b style="color:var(--blue)">${ic('trophy')} ترتيبك في المجموعة: المركز ${r.rank} من ${r.n}${st.rankGrade ? ` · الترتيب العام على ${esc(g?.grade || 'الصف')}: المركز ${st.rankGrade} من ${st.nGrade}` : ''}</b><span class="sub" style="margin:0">${r.top ? 'أنت في الصدارة! حافظ على تقدمك' : 'متبقي ' + r.gap.toFixed(1) + '% للوصول للمركز السابق'}</span></div>${bar(r.fill, 'teal')}</div>`;
};

const VIEWS: Record<'student' | 'parent' | 'staff', Record<string, () => string>> = {
  student: {},
  parent: {},
  staff: {}
};

let STU_LEC = {
  selectedId: '',
  filter: 'all' as 'all' | 'video' | 'quiz' | 'unwatched',
  query: ''
};

function toggleStuLectureDone(lecId: string) {
  if (S.role !== 'student' || !S.code || !lecId) return;
  const cur = getLectureProgress(lecId);
  const done = isLectureCompleted(cur);
  const dur = cur && cur.duration > 15 ? cur.duration : 60;
  if (done) {
    saveLectureProgress(lecId, 0, dur, true);
    toast('تم إعادة المحاضرة إلى قيد المذاكرة', 'ok');
  } else {
    saveLectureProgress(lecId, dur, dur, true);
    toast('أحسنت! تم تسجيل إتمام مذاكرة الدرس ✓', 'ok');
  }
  drawView();
}

function studentLecturesSorted(s: StudentItem) {
  return DB.lectures
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => forGroup(item, s))
    .sort((a, b) => {
      if (a.item.createdAt !== b.item.createdAt) return a.item.createdAt < b.item.createdAt ? 1 : -1;
      const aHasVid = a.item.videoUrl ? 1 : 0;
      const bHasVid = b.item.videoUrl ? 1 : 0;
      if (aHasVid !== bHasVid) return bHasVid - aHasVid;
      return b.idx - a.idx;
    })
    .map(({ item }) => item);
}

function lectureCoverHtml(l: { title: string; videoUrl?: string; subject?: string }) {
  const y = l.videoUrl ? ytId(normalizeVideoInput(l.videoUrl)) : null;
  if (y) {
    return `<div class="sn-lec-thumb is-vid">
      <img src="https://i.ytimg.com/vi/${esc(y)}/hqdefault.jpg" alt="" loading="lazy" />
      <div class="sn-lec-thumb-scrim"></div>
      <span class="sn-lec-thumb-logo">${snLogoSvg()}</span>
      <span class="sn-lec-thumb-play">${ic('play')}</span>
    </div>`;
  }
  if (l.videoUrl) {
    return `<div class="sn-lec-thumb is-vid">
      <div class="sn-lec-thumb-scrim"></div>
      <span class="sn-lec-thumb-logo">${snLogoSvg()}</span>
      <span class="sn-lec-thumb-play">${ic('play')}</span>
    </div>`;
  }
  return `<div class="sn-lec-thumb is-notes">
    <span class="sn-lec-thumb-logo">${snLogoSvg()}</span>
    <span class="sn-lec-thumb-notes">${ic('book')}</span>
  </div>`;
}

function selectStuLecture(id: string) {
  STU_LEC.selectedId = id;
  if (shouldAutoLandscape()) {
    pendingAutoPlayLecId = id;
  }
  if (S.tab !== 'lectures') {
    go('lectures');
    window.setTimeout(() => {
      document.getElementById('sn-lec-theater')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return;
  }
  drawView();
  window.setTimeout(() => {
    document.getElementById('sn-lec-theater')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 40);
}

function renderStuLectureCardsHtml(list: typeof DB.lectures, activeId: string) {
  const q = STU_LEC.query.trim().toLowerCase();
  const filtered = list.filter((l) => {
    if (STU_LEC.filter === 'video' && !l.videoUrl) return false;
    if (STU_LEC.filter === 'quiz' && !(l.questions || []).length) return false;
    if (STU_LEC.filter === 'unwatched' && isLectureCompleted(getLectureProgress(l.id))) return false;
    if (q) {
      const hay = `${l.title} ${l.subject || ''} ${l.desc || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    return empty('لا توجد محاضرات مطابقة لبحثك حاليًا', 'search');
  }

  return `<div class="sn-lec-grid">${filtered
    .map((l) => {
      const isActive = l.id === activeId;
      const qCount = (l.questions || []).length;
      const vp = getLectureProgress(l.id);
      const resumeSec = getResumeSeconds(vp);
      const done = isLectureCompleted(vp);
      const pct = vp && vp.duration > 0 ? Math.min(100, Math.round((vp.time / vp.duration) * 100)) : 0;
      const progBadge = done
        ? badge('مكتملة ✓', 'green')
        : resumeSec > 2
          ? badge(`توقف عند ${fmtSec(resumeSec)}`, 'amber')
          : '';
      const playLabel = isActive
        ? 'معروض الآن'
        : l.videoUrl
          ? resumeSec > 2
            ? `استكمال (${fmtSec(resumeSec)})`
            : 'تشغيل في المشغل المحمي'
          : 'فتح الدرس';
      return `<article class="sn-lec-card ${isActive ? 'is-active' : ''}" onclick="window.SN.selectStuLecture('${jsArg(l.id)}')">
        ${lectureCoverHtml(l)}
        ${l.videoUrl && (pct > 0 || done) ? `<div class="sn-lec-prog"><i style="width:${done ? 100 : pct}%"></i></div>` : ''}
        <div class="sn-lec-card-body">
          <div class="sn-lec-card-meta">
            ${badge(l.subject || 'الفيزياء', 'teal')}
            ${l.videoUrl ? badge('فيديو محمي', 'blue') : badge('ملخص', 'gray')}
            ${qCount ? badge(qCount + ' سؤال', 'amber') : ''}
            ${progBadge}
          </div>
          <h3 class="sn-lec-card-title">${esc(l.title)}</h3>
          ${l.desc ? `<p class="sn-lec-card-desc">${esc(l.desc)}</p>` : ''}
          <div class="sn-lec-card-foot">
            <span class="sub" style="margin:0;font-size:0.75rem">${l.createdAt ? fmtDs(l.createdAt.slice(0, 10)) : ''}</span>
            <button type="button" class="btn sm ${isActive ? 'teal' : ''}" onclick="event.stopPropagation();window.SN.selectStuLecture('${jsArg(l.id)}')">
              ${ic(l.videoUrl ? 'play' : 'book')} ${playLabel}
            </button>
          </div>
        </div>
      </article>`;
    })
    .join('')}</div>`;
}

function setStuLecFilter(f: 'all' | 'video' | 'quiz' | 'unwatched') {
  STU_LEC.filter = f;
  drawView();
}

function setStuLecQuery(q: string) {
  STU_LEC.query = q;
  const host = $('sn-lec-grid-host');
  const s = stu(S.code!);
  if (!host || !s) return;
  const list = studentLecturesSorted(s);
  const active = list.find((l) => l.id === STU_LEC.selectedId) || list[0];
  host.innerHTML = renderStuLectureCardsHtml(list, active ? active.id : '');
}

/* ---------- Timed Polls (Live Countdown & Voting) ---------- */
let pollCountdownTimer = 0;

function stopPollCountdownLoop() {
  if (pollCountdownTimer) {
    window.clearInterval(pollCountdownTimer);
    pollCountdownTimer = 0;
  }
}

function formatCountdownMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'انتهى التصويت';
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d}ي ${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function syncPollCountdowns() {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-poll-countdown]'));
  if (!nodes.length) {
    stopPollCountdownLoop();
    return;
  }
  const tick = () => {
    const cur = document.querySelectorAll<HTMLElement>('[data-poll-countdown]');
    if (!cur.length) {
      stopPollCountdownLoop();
      return;
    }
    const now = Date.now();
    cur.forEach((el) => {
      const exp = Date.parse(el.dataset.expires || '');
      const rem = exp - now;
      el.textContent = formatCountdownMs(rem);
      el.classList.toggle('is-ended', !Number.isFinite(rem) || rem <= 0);
    });
  };
  tick();
  if (!pollCountdownTimer) {
    pollCountdownTimer = window.setInterval(tick, 1000);
  }
}

function studentActivePolls(s: StudentItem): PollItem[] {
  const now = Date.now();
  return (DB.polls || [])
    .filter((p) => forGroup(p, s) && Date.parse(p.expiresAt) > now && (p.options || []).length >= 2)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

function renderStudentActivePollsHtml(s: StudentItem): string {
  const active = studentActivePolls(s);
  if (!active.length) return '';
  return active
    .map((p) => {
      const votesMap = p.votes || {};
      const myVote = votesMap[String(s.code)] || '';
      const totalVotes = Object.keys(votesMap).length;
      return `<section class="card sn-poll-banner" aria-label="استطلاع رأي مؤقت">
        <div class="sn-poll-head">
          <div class="sn-poll-title-wrap">
            <span class="sn-poll-kicker">${ic('barChart')} استطلاع رأي من الدكتور</span>
            <h3>${esc(p.question)}</h3>
          </div>
          <div class="sn-poll-timer-box">
            <small>متبقي</small>
            <span class="sn-poll-timer tabular-nums" data-poll-countdown data-expires="${esc(p.expiresAt)}">${formatCountdownMs(Date.parse(p.expiresAt) - Date.now())}</span>
          </div>
        </div>
        <div class="sn-poll-opts">
          ${p.options
            .map((o) => {
              const cnt = Object.values(votesMap).filter((v) => v === o.id).length;
              const pct = totalVotes > 0 ? Math.round((cnt / totalVotes) * 100) : 0;
              const picked = myVote === o.id;
              return `<button type="button" class="sn-poll-opt ${picked ? 'is-picked' : ''}" onclick="window.SN.votePoll('${jsArg(p.id)}','${jsArg(o.id)}')">
                <span class="sn-poll-bar" style="width:${pct}%"></span>
                <span class="sn-poll-opt-inner">
                  <span class="sn-poll-opt-lbl">${picked ? ic('check') : ''}<span>${esc(o.text)}</span></span>
                  <span class="sn-poll-opt-stat tabular-nums">${pct}% <small>(${cnt})</small></span>
                </span>
              </button>`;
            })
            .join('')}
        </div>
        <div class="sn-poll-foot">
          <span class="tabular-nums">${totalVotes} مشاركة حتى الآن</span>
          <span>${myVote ? 'تم تسجيل صوتك — يمكنك تغييره قبل انتهاء الوقت' : 'اختر إجابتك للمشاركة'}</span>
        </div>
      </section>`;
    })
    .join('');
}

async function votePoll(pollId: string, optionId: string) {
  if (S.role !== 'student') return;
  const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/polls/vote', {
    method: 'POST',
    body: JSON.stringify({ pollId, optionId })
  });
  if (!res.ok || !res.data?.db) {
    toast(res.data?.error || 'تعذر تسجيل التصويت الآن', 'err');
    return;
  }
  setDB(normalize(res.data.db));
  drawView();
  toast('تم تسجيل رأيك في الاستطلاع ✓', 'ok');
}

/* ---------- Daily Study Goals Widget (Student Home) ---------- */
interface DailyGoalItem {
  id: string;
  text: string;
  done: boolean;
}

let dgCelebrating = false;
let dgCelebrationTimer = 0;

const dgKey = () => `sn_daily_goals_${S.code || '0'}_${todayISO()}`;

function dgGet(): DailyGoalItem[] {
  try {
    const raw = lsGet(dgKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.text === 'string' && x.text.trim())
      .map((x) => ({ id: String(x.id || uid('dg')), text: String(x.text).trim().slice(0, 140), done: !!x.done }));
  } catch {
    return [];
  }
}

function dgSet(list: DailyGoalItem[]) {
  lsSet(dgKey(), JSON.stringify(list.slice(0, 30)));
}

function dgClearCelebrationTimer() {
  if (dgCelebrationTimer) {
    window.clearTimeout(dgCelebrationTimer);
    dgCelebrationTimer = 0;
  }
}

function dgAdd() {
  const inp = $('dg-new') as HTMLInputElement | null;
  const txt = String(inp?.value || '').trim();
  if (!txt) return toast('اكتب هدف المذاكرة أولًا', 'err');
  dgCelebrating = false;
  dgClearCelebrationTimer();
  const list = dgGet();
  list.unshift({ id: uid('dg'), text: txt.slice(0, 140), done: false });
  dgSet(list);
  drawView();
}

function dgQuickAdd(text: string) {
  const clean = String(text || '').trim().slice(0, 140);
  if (!clean) return;
  const list = dgGet();
  if (list.some((x) => x.text === clean)) return toast('هذا الهدف مضاف بالفعل في قائمة اليوم', 'ok');
  dgCelebrating = false;
  dgClearCelebrationTimer();
  list.unshift({ id: uid('dg'), text: clean, done: false });
  dgSet(list);
  drawView();
  toast('تمت إضافة الهدف لقائمة اليوم', 'ok');
}

function dgToggle(id: string) {
  const list = dgGet();
  const wasAllDone = list.length > 0 && list.every((x) => x.done);
  const item = list.find((x) => x.id === id);
  if (!item) return;
  item.done = !item.done;
  dgSet(list);
  const isNowAllDone = list.length > 0 && list.every((x) => x.done);
  if (isNowAllDone && !wasAllDone) {
    dgCelebrating = true;
    dgClearCelebrationTimer();
    dgCelebrationTimer = window.setTimeout(() => {
      dgCelebrating = false;
      const box = document.querySelector('.sn-dg-confetti');
      if (box) box.remove();
    }, 3400);
    toast('عاش يا بطل! أكملت 100% من أهداف مذاكرتك اليوم 🎉', 'ok');
  } else if (!isNowAllDone) {
    dgCelebrating = false;
    dgClearCelebrationTimer();
  }
  drawView();
}

function dgDel(id: string) {
  const list = dgGet().filter((x) => x.id !== id);
  dgSet(list);
  if (!list.length || !list.every((x) => x.done)) {
    dgCelebrating = false;
    dgClearCelebrationTimer();
  }
  drawView();
}

function renderDailyGoalsCardHtml(s: StudentItem): string {
  const goals = dgGet();
  const total = goals.length;
  const done = goals.filter((g) => g.done).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const allDone = total > 0 && done === total;

  const pendingHw = DB.homework.filter((h) => forGroup(h, s) && !subOf(h.id, s.code)).slice(0, 2);
  const unwatchedLec = studentLecturesSorted(s)
    .filter((l) => !isLectureCompleted(getLectureProgress(l.id)))
    .slice(0, 2);
  const quickSuggestions = [
    ...pendingHw.map((h) => `حل واجب: ${h.title}`),
    ...unwatchedLec.map((l) => `مذاكرة: ${l.title}`)
  ].filter((t) => !goals.some((g) => g.text === t));

  const confettiPieces =
    allDone && dgCelebrating
      ? `<div class="sn-dg-confetti" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>`
      : '';

  return `<section class="card sn-dg-card ${allDone ? 'is-complete' : ''}">
    ${confettiPieces}
    <div class="sn-dg-head">
      <div>
        <div class="card-h" style="margin:0">${ic('target')} أهداف المذاكرة اليومية</div>
        <div class="sub" style="margin:2px 0 0">${fmtD(todayISO())}</div>
      </div>
      <div class="sn-dg-pct-box">
        <strong class="tabular-nums">${pct}%</strong>
        <span class="tabular-nums">${done} / ${total} مكتمل</span>
      </div>
    </div>
    <div class="sn-dg-prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
      <i style="width:${pct}%"></i>
    </div>
    ${
      allDone
        ? `<div class="sn-dg-celebrate">${ic('trophy')}<span>أحسنت! حققت 100% من أهدافك اليوم — استمر على هذا المستوى الرائع.</span></div>`
        : ''
    }
    <div class="sn-dg-add">
      <input id="dg-new" class="in" placeholder="أضف هدفًا للمذاكرة اليوم (مثال: حل 20 مسألة على قانون أوم)…" onkeydown="if(event.key==='Enter')window.SN.dgAdd()">
      <button type="button" class="btn sm" onclick="window.SN.dgAdd()">${ic('plus')} إضافة</button>
    </div>
    ${
      quickSuggestions.length
        ? `<div class="sn-dg-sugg">
            <small>اقتراحات سريعة:</small>
            ${quickSuggestions
              .slice(0, 3)
              .map((t) => `<button type="button" class="sn-dg-sugg-btn" onclick="window.SN.dgQuickAdd('${jsArg(t)}')">+ ${esc(t)}</button>`)
              .join('')}
          </div>`
        : ''
    }
    <div class="sn-dg-list">
      ${
        goals.length
          ? goals
              .map(
                (g) => `<div class="sn-dg-row ${g.done ? 'is-done' : ''}">
                  <button type="button" class="sn-dg-chk" onclick="window.SN.dgToggle('${jsArg(g.id)}')" aria-label="${g.done ? 'إلغاء الإتمام' : 'تحديد كمكتمل'}">
                    ${g.done ? ic('check') : ''}
                  </button>
                  <span class="sn-dg-txt" onclick="window.SN.dgToggle('${jsArg(g.id)}')">${esc(g.text)}</span>
                  <button type="button" class="sn-dg-del" onclick="window.SN.dgDel('${jsArg(g.id)}')" aria-label="حذف الهدف">${ic('trash')}</button>
                </div>`
              )
              .join('')
          : `<div class="sn-dg-empty">حدد أهدافك اليومية أو اختر من الاقتراحات السريعة لمتابعة إنجازك لحظة بلحظة.</div>`
      }
    </div>
  </section>`;
}

VIEWS.student.home = () => {
  const s = stu(S.code!)!;
  const g = grp(s.groupId);
  const st = allStats()[s.code];
  const lv = levelOf(st.overall);
  const hw = DB.homework.filter((h) => forGroup(h, s) && !subOf(h.id, s.code)).sort((a, b) => (a.due < b.due ? -1 : 1));
  const ex = DB.exams.filter((e) => e.open && forGroup(e, s) && !(attemptOf(e.id, s.code) || {}).finishedAt);
  const lecturesList = studentLecturesSorted(s);
  const lecCount = lecturesList.length;
  const kcCount = (DB.knowledgeCards || []).filter((k) => forGroup(k, s)).length;
  const last = DB.grades
    .filter((x) => x.studentCode === s.code)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 4);

  return (
    roleBanner() +
    `<div id="sn-push-optin-host">${renderPushOptInBanner()}</div>` +
    renderStudentActivePollsHtml(s) +
    `<div class="quick-dock">
      <button class="quick-tile" onclick="window.SN.go('lectures')"><span class="qt-ic">${ic('video')}</span><div><b>المحاضرات</b><small>${lecCount ? lecCount + ' محاضرة متاحة' : 'فيديوهات وملاحظات'}</small></div></button>
      <button class="quick-tile blue" onclick="window.SN.go('bank')"><span class="qt-ic">${ic('book')}</span><div><b>بنك القوانين والمراجعة</b><small>${kcCount ? kcCount + ' كارت وملخص' : 'القوانين ودفتر الأخطاء'}</small></div></button>
      <button class="quick-tile amber" onclick="window.SN.go('rank')"><span class="qt-ic">${ic('trophy')}</span><div><b>لوحة الشرف (أول 10)</b><small>${st.rankGrade ? `ترتيبك على الصف: #${st.rankGrade}` : 'المجموعة والصف'}</small></div></button>
      <button class="quick-tile green" onclick="window.SN.go('study')"><span class="qt-ic">${ic('target')}</span><div><b>متابعة المذاكرة</b><small>بومودورو ومخطط اليوم</small></div></button>
    </div>` +
    `<div class="g4" style="margin-bottom:14px">
      ${statI('award', 'النسبة العامة', pctTxt(st.overall), lv.k, 'teal')}
      ${statI('trophy', 'ترتيب المجموعة', st.rankGrp ? '#' + st.rankGrp + ' من ' + st.nGrp : '—', g ? g.name : 'مجموعتك', 'yel')}
      ${statI('layers', 'الترتيب على الصف', st.rankGrade ? '#' + st.rankGrade + ' من ' + st.nGrade : '—', g ? g.grade : 'كل المجموعات', '')}
      ${statI('check', 'نسبة الحضور', pctTxt(st.att), 'التزام الحصص', 'green')}
    </div>` +
    renderDailyGoalsCardHtml(s) +
    `<div class="card" style="margin-bottom:14px">
      <div class="row sp" style="margin-bottom:10px">
        <div class="card-h" style="margin:0">${ic('video')} الدروس والمحاضرات المتاحة</div>
        <button class="btn out sm" onclick="window.SN.go('lectures')">عرض كل المحاضرات ${ic('chevL')}</button>
      </div>
      ${
        lecturesList.length
          ? `<div class="sn-lec-home-grid">${lecturesList
              .slice(0, 4)
              .map((l) => {
                const vp = getLectureProgress(l.id);
                const resumeSec = getResumeSeconds(vp);
                const done = isLectureCompleted(vp);
                const pct = vp && vp.duration > 0 ? Math.min(100, Math.round((vp.time / vp.duration) * 100)) : 0;
                return `<div class="sn-lec-home-item" onclick="window.SN.selectStuLecture('${jsArg(l.id)}')">
                  ${lectureCoverHtml(l)}
                  ${l.videoUrl && (pct > 0 || done) ? `<div class="sn-lec-prog"><i style="width:${done ? 100 : pct}%"></i></div>` : ''}
                  <div class="sn-lec-home-meta">
                    <b>${esc(l.title)}</b>
                    <div class="sn-lec-inline-meta">
                      <span>${esc(l.subject || 'الفيزياء')}</span>
                      ${done ? '<span class="is-done">مكتملة</span>' : resumeSec > 2 ? `<span class="is-resume">استكمال ${fmtSec(resumeSec)}</span>` : l.videoUrl ? '<span>مشغل محمي</span>' : ''}
                    </div>
                  </div>
                </div>`;
              })
              .join('')}</div>`
          : empty('لم تُضف محاضرات لمجموعتك بعد', 'video')
      }
    </div>` +
    nextRankCard(s.code) +
    `<div class="g2">
      <div class="card">
        <div class="card-h">${ic('user')} ملخص حسابك</div>
        ${infoLine('المجموعة', esc(g ? g.name : '—'))}
        ${infoLine('المرحلة', esc(g ? g.grade + ' · ' + g.track : '—'))}
        ${infoLine('الموعد', esc(grpWhen(g)))}
        ${infoLine('تقييم المستوى', lvBadge(lv))}
        ${infoLine('مصروفات ' + monthName(), badge(paidNow(s) ? 'مدفوعة' : 'غير مدفوعة', paidNow(s) ? 'green' : 'red'))}
        ${infoLine('كود الطالب', '<span dir="ltr" style="font-family:var(--mono)">' + s.code + '</span>')}
      </div>
      <div class="card">
        <div class="card-h">${ic('clip')} مطلوب منك</div>
        ${ex.length ? `<div class="list-i"><div class="m"><div class="t">${ex.length} امتحان متاح الآن</div></div><button class="btn sm" onclick="window.SN.go('exams')">ابدأ</button></div>` : ''}
        ${hw
          .slice(0, 3)
          .map(
            (h) =>
              `<div class="list-i"><div class="m"><div class="t">${esc(h.title)}</div><div class="s">التسليم: ${fmtDs(h.due)}</div></div>${h.due < todayISO() ? badge('متأخر', 'red') : badge('مطلوب', 'orange')}</div>`
          )
          .join('')}
        ${!ex.length && !hw.length ? empty('كل المهام مكتملة — أحسنت!', 'check') : ''}
        ${
          last.length
            ? `<div class="card-h" style="margin-top:12px">${ic('edit')} آخر درجاتك</div>${last
                .map((x) => {
                  const p = (x.score / x.max) * 100;
                  return `<div class="list-i"><div class="m"><div class="t">${esc(x.title)}</div><div class="s">${fmtDs(x.date)}</div></div><b class="tabular-nums">${x.score}/${x.max}</b>${badge(r0(p) + '%', p >= 75 ? 'green' : p >= 50 ? 'yel' : 'red')}</div>`;
                })
                .join('')}`
            : ''
        }
      </div>
    </div>`
  );
};

VIEWS.student.lectures = () => {
  const s = stu(S.code!)!;
  const g = grp(s.groupId);
  const list = studentLecturesSorted(s);
  const active = list.find((l) => l.id === STU_LEC.selectedId) || list[0] || null;
  if (active) STU_LEC.selectedId = active.id;

  const doneCount = list.filter((l) => isLectureCompleted(getLectureProgress(l.id))).length;
  const unwatchedCount = Math.max(0, list.length - doneCount);
  const overallPct = list.length ? Math.round((doneCount / list.length) * 100) : 0;
  const activeDone = active ? isLectureCompleted(getLectureProgress(active.id)) : false;
  const activeChapters = active && active.videoUrl ? extractLectureChapters(active) : [];

  const chaptersHtml = activeChapters.length
    ? `<div class="sn-lec-chapters">
        <div class="sn-lec-chapters-lbl">${ic('clock')} <span>أجزاء المحاضرة (قفز سريع):</span></div>
        <div class="sn-lec-chapters-list">
          ${activeChapters
            .map(
              (ch) =>
                `<button type="button" class="sn-chap-chip" onclick="window.SN.vpJumpChapter('${jsArg(active!.id)}',${ch.sec})"><b dir="ltr">${esc(ch.timeText)}</b><span>${esc(ch.label)}</span></button>`
            )
            .join('')}
        </div>
      </div>`
    : '';

  const courseBarHtml = list.length
    ? `<div class="sn-lec-course-prog">
        <div class="sn-lec-course-prog-top">
          <span>${ic('target')} إنجازك في المحاضرات المتاحة</span>
          <b>${doneCount} من ${list.length} مكتمل (${overallPct}%)</b>
        </div>
        <div class="sn-lec-course-track"><i style="width:${overallPct}%"></i></div>
      </div>`
    : '';

  const theaterHtml = active
    ? `<section id="sn-lec-theater" class="card sn-lec-theater">
        <div class="sn-lec-theater-head">
          <div>
            <div class="row" style="gap:6px;margin-bottom:6px">
              ${badge(active.subject || 'الفيزياء', 'teal')}
              ${active.videoUrl ? badge('مشغل Super Nova المحمي', 'blue') : badge('ملخص وتدريب', 'gray')}
              ${activeDone ? badge('تمت المذاكرة ✓', 'green') : ''}
              ${active.createdAt ? `<span class="sub" style="margin:0">${fmtDs(active.createdAt.slice(0, 10))}</span>` : ''}
            </div>
            <h2 class="sn-lec-theater-title">${esc(active.title)}</h2>
            ${active.desc ? `<p class="sub" style="margin:4px 0 0">${esc(active.desc)}</p>` : ''}
          </div>
          <div class="row" style="gap:6px">
            <button type="button" class="btn sm ${activeDone ? 'green' : 'out'}" onclick="window.SN.toggleStuLectureDone('${jsArg(active.id)}')">${ic('check')} ${activeDone ? 'مكتملة ✓' : 'تمت المذاكرة'}</button>
            ${(active.questions || []).length ? `<button class="btn teal sm" onclick="window.SN.lecQuiz('${jsArg(active.id)}')">${ic('edit')} اختبر نفسك (${active.questions.length} سؤال)</button>` : ''}
          </div>
        </div>
        ${
          active.videoUrl
            ? videoHTML(active.videoUrl, active.title, active.id)
            : `<div class="note" style="margin:10px 0">${ic('book')}<span>هذه المحاضرة تحتوي على ملاحظات الشرح والتدريب بدون فيديو مرفق حاليًا.</span></div>`
        }
        ${chaptersHtml}
        ${active.support ? `<div class="sup"><b>${ic('book')} الدعم والملاحظات</b>${esc(active.support)}</div>` : ''}
        ${
          (active.links || []).length
            ? `<div class="row" style="margin-top:8px">${active.links
                .map((k) => {
                  const u = safeLinkUrl(k.url) || safeUrl(k.url);
                  return u ? `<a class="btn out sm" href="${esc(u)}" target="_blank" rel="noopener">${ic('link')} ${esc(k.title || 'رابط')}</a>` : '';
                })
                .join('')}</div>`
            : ''
        }
      </section>`
    : '';

  const toolbarHtml = list.length
    ? `<div class="sn-lec-toolbar">
        <div class="sn-lec-search">
          ${ic('search')}
          <input class="in" placeholder="ابحث باسم الدرس أو الموضوع…" value="${esc(STU_LEC.query)}" oninput="window.SN.setStuLecQuery(this.value)" />
        </div>
        <div class="sn-lec-filter-tabs" role="group" aria-label="تصفية الدروس">
          <button type="button" class="btn sm ${STU_LEC.filter === 'all' ? '' : 'out'}" onclick="window.SN.setStuLecFilter('all')">الكل (${list.length})</button>
          <button type="button" class="btn sm ${STU_LEC.filter === 'unwatched' ? '' : 'out'}" onclick="window.SN.setStuLecFilter('unwatched')">غير مكتمل (${unwatchedCount})</button>
          <button type="button" class="btn sm ${STU_LEC.filter === 'video' ? '' : 'out'}" onclick="window.SN.setStuLecFilter('video')">بفيديو (${list.filter((x) => !!x.videoUrl).length})</button>
          <button type="button" class="btn sm ${STU_LEC.filter === 'quiz' ? '' : 'out'}" onclick="window.SN.setStuLecFilter('quiz')">باختبار (${list.filter((x) => (x.questions || []).length > 0).length})</button>
        </div>
      </div>`
    : '';

  return (
    `<div class="h1">${ic('video')} المحاضرات والدروس المتاحة <span class="sp"></span>${g ? badge(g.name + ' · ' + g.grade, 'blue') : ''}${list.length ? badge(list.length + ' درس', 'teal') : ''}</div>` +
    courseBarHtml +
    (list.length
      ? theaterHtml +
        `<div class="card-h" style="margin:14px 0 8px">${ic('layers')} قائمة الدروس المتاحة (${list.length})</div>` +
        toolbarHtml +
        `<div id="sn-lec-grid-host">${renderStuLectureCardsHtml(list, active ? active.id : '')}</div>`
      : empty('لم تُضف محاضرات لمجموعتك بعد', 'book'))
  );
};

let QZ: { id: string; answered: number; correct: number; total: number } | null = null;
function lecQuiz(id: string) {
  const l = DB.lectures.find((x) => x.id === id);
  if (!l) return;
  QZ = { id, answered: 0, correct: 0, total: l.questions.length };
  openModal(
    'اختبر نفسك — ' + esc(l.title),
    l.questions
      .map(
        (q, qi) =>
          `<div class="q"><div class="qt">${qi + 1}. ${esc(q.q)}</div>${q.choices
            .map((c, ci) => `<button class="ch" data-q="${qi}" onclick="window.SN.qzPick(${qi},${ci})">${esc(c)}</button>`)
            .join('')}</div>`
      )
      .join('') + '<div id="qz-res"></div>',
    true
  );
}

function qzPick(qi: number, ci: number) {
  if (!QZ) return;
  const l = DB.lectures.find((x) => x.id === QZ!.id);
  if (!l) return;
  const btns = Array.from(document.querySelectorAll('.md [data-q="' + qi + '"]'));
  if (!btns.length || btns[0].classList.contains('lock')) return;
  const ans = l.questions[qi].answer;
  btns.forEach((b, i) => {
    b.classList.add('lock');
    if (i === ans) b.classList.add('ok');
    else if (i === ci) b.classList.add('bad');
  });
  QZ.answered++;
  if (ci === ans) QZ.correct++;
  if (QZ.answered === QZ.total) {
    const r = $('qz-res');
    if (r) r.innerHTML = `<div class="note ok">${ic('award')}<span>نتيجتك: <b>${QZ.correct}</b> من ${QZ.total}</span></div>`;
  }
}

function qLevelBadge(lvl?: QuestionLevel): string {
  const k: QuestionLevel = lvl === 'level2' || lvl === 'legend' ? lvl : 'level1';
  const label = k === 'legend' ? 'Legend' : k === 'level2' ? 'Level 2' : 'Level 1';
  return `<span class="sn-lvl sn-lvl-${k}">${label}</span>`;
}

function examLevelsSummary(qs: QuestionItem[]): string {
  let l1 = 0;
  let l2 = 0;
  let lg = 0;
  qs.forEach((q) => {
    if (q.level === 'legend') lg++;
    else if (q.level === 'level2') l2++;
    else l1++;
  });
  return (
    (l1 ? `<span class="sn-lvl sn-lvl-level1">Level 1: ${l1}</span>` : '') +
    (l2 ? `<span class="sn-lvl sn-lvl-level2">Level 2: ${l2}</span>` : '') +
    (lg ? `<span class="sn-lvl sn-lvl-legend">Legend: ${lg}</span>` : '')
  );
}

VIEWS.student.exams = () => {
  const s = stu(S.code!)!;
  const list = DB.exams.filter((e) => forGroup(e, s) && (e.open || attemptOf(e.id, s.code))).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const gr = DB.grades.filter((g) => g.studentCode === s.code).sort((a, b) => (a.date < b.date ? 1 : -1));
  let doneCount = 0;
  let certCount = 0;
  let bestPct = 0;
  list.forEach((e) => {
    const at = attemptOf(e.id, s.code);
    if (at && at.finishedAt && at.max > 0) {
      doneCount++;
      const pct = r0((at.score / at.max) * 100);
      if (pct > bestPct) bestPct = pct;
      if (pct >= 90) certCount++;
    }
  });

  return (
    `<div class="h1">${ic('edit')} الاختبارات التفاعلية والدرجات</div>` +
    `<div class="sn-ex-hero">
      <div class="sn-ex-hero-copy">
        <div class="sn-ex-hero-badge">${ic('sparkles')} نظام التقييم التفاعلي وشهادات التفوق</div>
        <h2>اختبر فهمك خطوة بخطوة واحصل على شهادة تقدير عند 90% فأعلى</h2>
        <p>تصحيح فوري مع شرح كل سؤال، مستويات متدرجة (Level 1 · Level 2 · Legend)، ولوحة ترتيب الأوائل.</p>
      </div>
      <div class="sn-ex-hero-stats">
        <div class="sn-ex-mini"><b>${list.length}</b><span>اختبار متاح</span></div>
        <div class="sn-ex-mini"><b>${doneCount}</b><span>تم إنهاؤها</span></div>
        <div class="sn-ex-mini is-gold"><b>${certCount}</b><span>شهادات 90%+</span></div>
      </div>
    </div>` +
    (list.length
      ? list
          .map((e) => {
            const at = attemptOf(e.id, s.code);
            const done = !!(at && at.finishedAt);
            const pct = done && at!.max ? r0((at!.score / at!.max) * 100) : 0;
            const hasCert = done && pct >= 90;
            return `<div class="card sn-ex-card ${hasCert ? 'is-cert' : done ? 'is-done' : ''}">
              <div class="row sp" style="align-items:flex-start;gap:14px">
                <div style="flex:1;min-width:220px">
                  <div class="row" style="gap:8px;margin-bottom:4px">
                    <div style="font-weight:900;color:var(--ink);font-size:1.05rem">${esc(e.title)}</div>
                    ${hasCert ? `<span class="sn-cert-pill">${ic('award')} مؤهل لشهادة التقدير</span>` : ''}
                  </div>
                  <div class="sn-ex-meta">
                    <span>${ic('book')} ${esc(e.subject || 'المادة')}</span>
                    <span>${ic('edit')} ${e.questions.length} سؤال</span>
                    <span>${ic('clock')} ${e.duration} دقيقة</span>
                    ${e.instantFeedback !== false ? `<span class="is-teal">${ic('sparkles')} تصحيح فوري</span>` : ''}
                  </div>
                  <div class="row" style="gap:6px;margin-top:8px">${examLevelsSummary(e.questions)}${at && at.retakes ? badge('محاولة #' + (at.retakes + 1), 'gray') : ''}</div>
                </div>
                <div class="row" style="gap:6px;flex-wrap:wrap">${
                  done
                    ? badge('الدرجة ' + at!.score + ' / ' + at!.max + ' (' + pct + '%)', pct >= 75 ? 'green' : pct >= 50 ? 'yel' : 'red') +
                      (hasCert ? `<button class="btn sn-btn-gold sm" onclick="window.SN.viewExamCert('${e.id}',${s.code})">${ic('award')} شهادة التقدير</button>` : '') +
                      `<button class="btn out sm" onclick="window.SN.viewExamRank('${e.id}')">${ic('trophy')} الترتيب</button>` +
                      (e.showAnswers ? `<button class="btn out sm" onclick="window.SN.reviewExam('${e.id}',${s.code})">${ic('check')} المراجعة</button>` : '') +
                      (e.open && e.allowRetake !== false ? `<button class="btn teal sm" onclick="window.SN.retakeExam('${e.id}')">${ic('refresh')} إعادة الاختبار</button>` : '')
                    : at
                      ? `<button class="btn yel sm" onclick="window.SN.openExam('${e.id}')">${ic('play')} استكمال الاختبار</button>`
                      : `<button class="btn sm" onclick="window.SN.startExam('${e.id}')">${ic('play')} ابدأ الاختبار</button>`
                }</div>
              </div>
            </div>`;
          })
          .join('')
      : `<div class="card">${empty('لا توجد اختبارات متاحة الآن', 'edit')}</div>`) +
    `<div class="card-h" style="margin-top:12px">${ic('award')} سجل درجاتي${bestPct ? ` <span class="badge b-teal" style="margin-right:auto">أعلى نسبة: ${bestPct}%</span>` : ''}</div>` +
    gradeRows(gr)
  );
};

interface ExamFeedbackPayload {
  qi: number;
  chosen: number;
  correct: boolean;
  correctIndex: number;
  explain: string;
  points: number;
  scoreSoFar: number;
  maxTotal: number;
  correctCount: number;
  wrongCount: number;
  answeredCount: number;
  totalQuestions: number;
}

interface ExamRunState {
  id: string;
  idx: number;
  picking: boolean;
  feedbacks: Record<number, ExamFeedbackPayload>;
}

let examTimer = 0;
let EQ: ExamRunState | null = null;
let eqVisHandler: (() => void) | null = null;
let eqBlurHandler: (() => void) | null = null;
let eqFocusHandler: (() => void) | null = null;
let eqAway = false;
let eqLastLeaveAt = 0;
let eqWarnSending = false;
let eqFinishing = false;

function startExam(id: string) {
  const e = DB.exams.find((x) => x.id === id);
  if (!e) return;
  ask(
    `ستبدأ اختبار «${esc(e.title)}» — ${e.questions.length} سؤال، والمدة ${e.duration} دقيقة.${e.instantFeedback !== false ? '<br>يتم تصحيح كل سؤال فوريًا مع عرض الشرح.' : ''}<div class="note red" style="margin-top:10px">${ic('bell')}<span>تنبيه هام: الخروج من صفحة الاختبار أو الانتقال لتطبيق آخر يُحتسب إنذارًا ويصل فورًا للدكتور والمشرف (إنذار أول، ثم ثانٍ، وفي الثالث يُغلق الاختبار تلقائيًا).</span></div>`,
    async () => {
      const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/student-action', {
        method: 'POST',
        body: JSON.stringify({ action: 'start_exam', examId: id })
      });
      if (!res.ok || !res.data?.db) {
        toast(res.data?.error || 'تعذر بدء الاختبار', 'err');
        return;
      }
      setDB(normalize(res.data.db));
      openExam(id);
    },
    'ابدأ الآن'
  );
}

function computeAttemptFeedbacks(e: ExamItem, at: (typeof DB.attempts)[number]): Record<number, ExamFeedbackPayload> {
  const map: Record<number, ExamFeedbackPayload> = {};
  if (e.instantFeedback === false) return map;
  let scoreSoFar = 0;
  let maxTotal = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let answeredCount = 0;
  e.questions.forEach((q, i) => {
    const pts = Number(q.points) || 1;
    maxTotal += pts;
    const ch = at.answers[i];
    if (ch !== null && ch !== undefined && q.answer >= 0) {
      answeredCount++;
      if (ch === q.answer) {
        scoreSoFar += pts;
        correctCount++;
      } else {
        wrongCount++;
      }
    }
  });
  e.questions.forEach((q, i) => {
    const ch = at.answers[i];
    if (ch !== null && ch !== undefined && q.answer >= 0) {
      map[i] = {
        qi: i,
        chosen: ch,
        correct: ch === q.answer,
        correctIndex: q.answer,
        explain: String(q.explain || ''),
        points: Number(q.points) || 1,
        scoreSoFar,
        maxTotal,
        correctCount,
        wrongCount,
        answeredCount,
        totalQuestions: e.questions.length
      };
    }
  });
  return map;
}

function eqRender() {
  if (!EQ) return;
  const e = DB.exams.find((x) => x.id === EQ!.id);
  const at = attemptOf(EQ.id, Number(S.code));
  const stage = $('eq-stage');
  if (!e || !at || !stage) return;

  const total = e.questions.length;
  const qi = Math.max(0, Math.min(total - 1, EQ.idx));
  EQ.idx = qi;
  const q = e.questions[qi];
  const lvl: QuestionLevel = q.level === 'level2' || q.level === 'legend' ? q.level : 'level1';
  const instantOn = e.instantFeedback !== false;
  const fb = EQ.feedbacks[qi];
  const chosen = at.answers[qi];
  const locked = !!(instantOn && chosen !== null && chosen !== undefined && fb);

  let answeredCount = 0;
  let scoreSoFar = 0;
  let maxTotal = 0;
  e.questions.forEach((item, idx) => {
    const pts = Number(item.points) || 1;
    maxTotal += pts;
    const ansVal = at.answers[idx];
    if (ansVal !== null && ansVal !== undefined) {
      answeredCount++;
      const f = EQ!.feedbacks[idx];
      if (f && f.correct) scoreSoFar += pts;
    }
  });
  const remaining = Math.max(0, total - answeredCount);
  const progPct = total ? Math.round((answeredCount / total) * 100) : 0;

  const liveScoreEl = $('eq-live-score');
  if (liveScoreEl) {
    liveScoreEl.textContent = instantOn ? `${scoreSoFar} / ${maxTotal}` : `${answeredCount}/${total}`;
  }

  stage.innerHTML = `
    <div class="sn-eq-prog-card">
      <div class="sn-eq-prog-top">
        <span>${ic('activity')} شريط التقدم: تم حل <b>${answeredCount}</b> من <b>${total}</b> · متبقي <b>${remaining}</b></span>
        <span class="sn-eq-pct">${progPct}%</span>
      </div>
      <div class="sn-eq-bar"><i style="width:${progPct}%"></i></div>
      <div class="sn-eq-dots" role="navigation" aria-label="أرقام الأسئلة">
        ${e.questions
          .map((_, idx) => {
            const ansVal = at.answers[idx];
            const fItem = EQ!.feedbacks[idx];
            let cls = 'sn-eq-dot';
            if (idx === qi) cls += ' is-cur';
            if (fItem) cls += fItem.correct ? ' is-ok' : ' is-bad';
            else if (ansVal !== null && ansVal !== undefined) cls += ' is-done';
            return `<button type="button" class="${cls}" onclick="window.SN.eqGo(${idx})">${idx + 1}</button>`;
          })
          .join('')}
      </div>
    </div>

    <div class="sn-eq-card" data-level="${lvl}">
      <div class="sn-eq-qhead">
        <div class="sn-eq-qnum">السؤال <b>${qi + 1}</b> من <b>${total}</b></div>
        <div class="row" style="gap:6px">
          ${qLevelBadge(lvl)}
          <span class="badge b-gray">${q.points || 1} درجة</span>
        </div>
      </div>

      <div class="sn-eq-qtext">${esc(q.q)}</div>

      <div class="sn-eq-choices">
        ${q.choices
          .map((c, ci) => {
            let cls = 'ch sn-eq-opt';
            let tag = '';
            if (locked && fb) {
              cls += ' lock';
              if (ci === fb.correctIndex) {
                cls += ' ok';
                tag = `<span class="sn-opt-tag ok">${ic('check')} الإجابة الصحيحة</span>`;
              } else if (ci === fb.chosen) {
                cls += ' bad';
                tag = `<span class="sn-opt-tag bad">${ic('x')} إجابتك</span>`;
              }
            } else if (chosen === ci) {
              cls += ' sel';
            }
            const letter = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'][ci] || String(ci + 1);
            return `<button type="button" class="${cls}" data-q="${qi}" ${locked || EQ!.picking ? 'disabled' : ''} onclick="window.SN.pickAns('${jsArg(EQ!.id)}',${qi},${ci})">
              <span class="sn-opt-key">${letter}</span>
              <span class="sn-opt-txt">${esc(c)}</span>
              ${tag}
            </button>`;
          })
          .join('')}
      </div>

      ${
        locked && fb
          ? `<div class="sn-eq-feedback ${fb.correct ? 'ok' : 'bad'}">
              <div class="sn-eq-fb-head">
                ${ic(fb.correct ? 'sparkles' : 'x')}
                <span>${fb.correct ? `إجابة صحيحة! أحسنت (+${fb.points} درجة)` : 'إجابة خاطئة — الإجابة الصحيحة موضحة باللون الأخضر'}</span>
              </div>
              <div class="sn-eq-fb-exp">
                <b>التغذية الراجعة والشرح:</b>
                <p>${esc(fb.explain || 'راجع المفهوم العلمي لهذا السؤال في شرح المحاضرة المرتبطة.')}</p>
              </div>
            </div>`
          : ''
      }

      <div class="sn-eq-nav">
        <button type="button" class="btn out" ${qi === 0 ? 'disabled' : ''} onclick="window.SN.eqPrev()">${ic('chevR')} السؤال السابق</button>
        <div class="sn-eq-nav-right">
          ${
            qi < total - 1
              ? `<button type="button" class="btn" onclick="window.SN.eqNext()">السؤال التالي ${ic('chevL')}</button>`
              : `<button type="button" class="btn green" onclick="window.SN.finishExam('${jsArg(EQ.id)}')">${ic('check')} إنهاء وعرض النتيجة</button>`
          }
        </div>
      </div>
    </div>

    <div class="sn-eq-submit-row">
      <button type="button" class="btn green full" onclick="window.SN.finishExam('${jsArg(EQ.id)}')">${ic('check')} تسليم الاختبار الآن وعرض النتيجة النهائية</button>
    </div>
  `;
}

function eqGo(idx: number) {
  if (!EQ) return;
  EQ.idx = idx;
  eqRender();
}

function eqNext() {
  if (!EQ) return;
  const e = DB.exams.find((x) => x.id === EQ!.id);
  if (!e) return;
  if (EQ.idx < e.questions.length - 1) {
    EQ.idx++;
    eqRender();
  }
}

function eqPrev() {
  if (!EQ) return;
  if (EQ.idx > 0) {
    EQ.idx--;
    eqRender();
  }
}

function updateExamWarnPill(leaves: number) {
  const pill = $('eq-warn-pill');
  const txt = $('eq-warn-txt');
  if (!pill || !txt) return;
  const n = Math.max(0, Math.min(3, Number(leaves) || 0));
  txt.textContent = `إنذارات: ${n}/3`;
  pill.classList.toggle('is-warn', n === 1);
  pill.classList.toggle('is-crit', n >= 2);
}

function unbindExamExitWatcher() {
  if (eqVisHandler) {
    document.removeEventListener('visibilitychange', eqVisHandler);
    eqVisHandler = null;
  }
  if (eqBlurHandler) {
    window.removeEventListener('blur', eqBlurHandler);
    eqBlurHandler = null;
  }
  if (eqFocusHandler) {
    window.removeEventListener('focus', eqFocusHandler);
    eqFocusHandler = null;
  }
  eqAway = false;
  eqWarnSending = false;
}

function showExamResultModal(
  id: string,
  e: ExamItem,
  r: {
    score: number;
    max: number;
    correctCount: number;
    wrongCount: number;
    totalQuestions: number;
    showAnswers: boolean;
    allowRetake: boolean;
    closedByWarnings?: boolean;
    rank: number;
    tied: boolean;
    totalParticipants: number;
  },
  mode: 'manual' | 'timeout' | 'warnings'
) {
  const pct = r.max ? r0((r.score / r.max) * 100) : 0;
  const hasCert = pct >= 90 && mode !== 'warnings';
  const rankStr = r.rank ? `#${r.rank}${r.tied ? ' مكرر' : ''}` : '—';
  const title =
    mode === 'warnings'
      ? 'تم إغلاق الاختبار تلقائيًا — الإنذار الثالث (3/3)'
      : mode === 'timeout'
        ? 'انتهى الوقت — تم التسليم تلقائيًا'
        : 'النتيجة النهائية للاختبار';
  openModal(
    title,
    `${
      mode === 'warnings'
        ? `<div class="note red" style="margin-bottom:12px">${ic('lock')}<span>تم إغلاق الاختبار وتسليمه تلقائيًا بسبب الخروج من صفحة الاختبار 3 مرات (وصلت للإنذار الثالث)، وتم إرسال إشعار بذلك للدكتور والمشرف.</span></div>`
        : ''
    }
    <div class="sn-res-hero ${hasCert ? 'is-gold' : ''}">
      <div class="sn-res-score">${r.score} <span>/ ${r.max}</span></div>
      <div class="sn-res-pct">${pct}%</div>
      <div class="sn-res-msg">${
        mode === 'warnings'
          ? 'تم احتساب إجاباتك المسجّلة قبل الإغلاق.'
          : hasCert
            ? 'أداء استثنائي! حصلت على تقدير امتياز وتستحق شهادة التقدير!'
            : pct >= 75
              ? 'أداء ممتاز ومتقدم! اقتربت جدًا من شهادة الـ 90%!'
              : pct >= 55
                ? 'مستوى جيد — راجع الشرح لتحقق الامتياز!'
                : 'لا بأس — راجع التغذية الراجعة وحاول مجددًا'
      }</div>
    </div>
    ${
      hasCert
        ? `<div class="sn-cert-unlock-box">
             <div><b>${ic('award')} تم إصدار شهادة تقدير وتفوق لك!</b><span>حصولك على ${pct}% يؤهلك رسميًا لشهادة التقدير من المنصة.</span></div>
             <button class="btn sn-btn-gold full" onclick="window.SN.closeModal();window.SN.viewExamCert('${jsArg(id)}',${Number(S.code) || 0})">${ic('award')} عرض وتحميل شهادة التقدير (${pct}%)</button>
           </div>`
        : ''
    }
    <div class="g4 sn-res-grid">
      <div class="stat"><div class="n" style="color:var(--green)">${r.correctCount}</div><div class="l">إجابات صحيحة</div></div>
      <div class="stat"><div class="n" style="color:var(--red)">${r.wrongCount}</div><div class="l">إجابات خاطئة</div></div>
      <div class="stat"><div class="n">${r.totalQuestions}</div><div class="l">إجمالي الأسئلة</div></div>
      <div class="stat"><div class="n" style="color:var(--teal)">${rankStr}</div><div class="l">الترتيب (${r.totalParticipants})</div></div>
    </div>
    <div class="sn-res-actions">
      ${r.showAnswers ? `<button class="btn out full" onclick="window.SN.closeModal();window.SN.reviewExam('${jsArg(id)}',${Number(S.code) || 0})">${ic('check')} مراجعة الإجابات والشرح</button>` : ''}
      <button class="btn out full" onclick="window.SN.closeModal();window.SN.viewExamRank('${jsArg(id)}')">${ic('trophy')} عرض الترتيب ولوحة الشرف</button>
      ${r.allowRetake && e.open && mode !== 'warnings' ? `<button class="btn full" onclick="window.SN.closeModal();window.SN.retakeExam('${jsArg(id)}',true)">${ic('refresh')} إعادة الاختبار</button>` : ''}
    </div>`
  );
}

async function handleExamLeaveDetected(id: string, reason: string) {
  if (!EQ || EQ.id !== id || S.role !== 'student') return;
  const e = DB.exams.find((x) => x.id === id);
  const at = attemptOf(id, Number(S.code));
  if (!e || !at || at.finishedAt) return;
  if (eqAway || eqWarnSending || Date.now() - eqLastLeaveAt < 1800) return;

  eqAway = true;
  eqLastLeaveAt = Date.now();
  eqWarnSending = true;

  try {
    const res = await fetch('/api/portal/student-action', {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + authToken
      },
      body: JSON.stringify({ action: 'leave_exam', examId: id, reason })
    });
    const data = await res.json().catch(() => null);
    if (!data?.ok || data.alreadyFinished) return;

    if (data.db) setDB(normalize(data.db));
    const warnNo = Number(data.warningNo || data.leaves || 0);
    const updatedAt = attemptOf(id, Number(S.code));
    if (updatedAt) updatedAt.leaves = warnNo;
    updateExamWarnPill(warnNo);

    if (data.closed && data.result) {
      clearStatsCache();
      closeExam(true);
      refresh();
      showExamResultModal(id, e, data.result, 'warnings');
      return;
    }

    if (warnNo === 1) {
      toast('إنذار أول (1/3): تم رصد خروجك وإبلاغ الدكتور والمشرف', 'err');
      openModal(
        'إنذار أول (1 من 3)',
        `<div class="note orange" style="margin-bottom:12px">${ic('bell')}<span>تم رصد خروجك من صفحة الاختبار أو الانتقال لتطبيق آخر، وتم إرسال هذا الإنذار للدكتور والمشرف.</span></div>
         <p style="margin-bottom:14px;line-height:1.7">تبقّى لك تحذير واحد قبل الإغلاق. عند الوصول إلى <b>الإنذار الثالث (3/3)</b> سيتم إغلاق الاختبار وتسليمه تلقائيًا.</p>
         <button class="btn full" onclick="window.SN.closeModal()">فهمت — العودة للاختبار</button>`
      );
    } else if (warnNo === 2) {
      toast('إنذار ثانٍ (2/3): تحذير أخير قبل إغلاق الاختبار!', 'err');
      openModal(
        'إنذار ثانٍ (2 من 3) — تحذير أخير',
        `<div class="note red" style="margin-bottom:12px">${ic('bell')}<span>تم تسجيل الإنذار الثاني وإرساله فورًا للدكتور والمشرف بسبب تكرار الخروج من صفحة الاختبار.</span></div>
         <p style="margin-bottom:14px;line-height:1.7;color:var(--red);font-weight:700">تحذير نهائي: إذا خرجت من الاختبار أو فتحت أي تطبيق آخر مرة إضافية، سيتم إغلاق الاختبار وتسليمه تلقائيًا فورًا!</p>
         <button class="btn red full" onclick="window.SN.closeModal()">أقرّ بذلك — استكمال الاختبار</button>`
      );
    }
  } catch {
    /* ignore transient network error */
  } finally {
    eqWarnSending = false;
  }
}

function bindExamExitWatcher(id: string) {
  unbindExamExitWatcher();
  eqVisHandler = () => {
    if (document.hidden) {
      void handleExamLeaveDetected(id, 'إخفاء صفحة الاختبار أو تبديل التبويب/التطبيق');
    } else {
      window.setTimeout(() => {
        eqAway = false;
      }, 350);
    }
  };
  eqBlurHandler = () => {
    if (!document.hasFocus()) {
      void handleExamLeaveDetected(id, 'فقدان التركيز أو فتح نافذة/تطبيق آخر');
    }
  };
  eqFocusHandler = () => {
    window.setTimeout(() => {
      if (!document.hidden) eqAway = false;
    }, 350);
  };
  document.addEventListener('visibilitychange', eqVisHandler);
  window.addEventListener('blur', eqBlurHandler);
  window.addEventListener('focus', eqFocusHandler);
}

function openExam(id: string) {
  const e = DB.exams.find((x) => x.id === id);
  const at = attemptOf(id, Number(S.code));
  if (!e || !at || at.finishedAt || !e.questions.length) return;
  closeExam(true);

  const feedbacks = computeAttemptFeedbacks(e, at);
  const firstOpen = at.answers.findIndex((a) => a === null || a === undefined);
  EQ = { id, idx: firstOpen >= 0 ? firstOpen : 0, picking: false, feedbacks };

  const leavesNow = Math.max(0, Math.min(3, Number(at.leaves) || 0));
  const el = document.createElement('div');
  el.className = 'exam-fs';
  el.id = 'exam-fs';
  el.innerHTML = `
    <div class="exam-top">
      <div class="sn-eq-top-title">
        <div class="t">${esc(e.title)}</div>
        <div class="s">${esc(e.subject || '')}${e.instantFeedback !== false ? ' · تصحيح فوري' : ''}</div>
      </div>
      <div class="sn-warn-pill ${leavesNow >= 2 ? 'is-crit' : leavesNow === 1 ? 'is-warn' : ''}" id="eq-warn-pill" title="عدد إنذارات الخروج من الاختبار (يُغلق في الإنذار الثالث)">
        ${ic('bell')} <span id="eq-warn-txt">إنذارات: ${leavesNow}/3</span>
      </div>
      <div class="sn-eq-score-pill" title="النقاط المحققة">
        ${ic('award')} <span id="eq-live-score">0 / 0</span>
      </div>
      <div class="timer" id="timer">--:--</div>
    </div>
    <div class="exam-body">
      <div id="eq-stage"></div>
    </div>`;
  document.body.appendChild(el);
  eqRender();
  bindExamExitWatcher(id);

  const tick = () => {
    const left = at.startedAt + e.duration * 60000 - Date.now();
    if (left <= 0) {
      if (examTimer) {
        clearInterval(examTimer);
        examTimer = 0;
      }
      finishExam(id, true);
      return;
    }
    const t = $('timer');
    if (t) {
      const m = Math.floor(left / 60000);
      const sc = Math.floor(left / 1000) % 60;
      t.textContent = pad(m) + ':' + pad(sc);
      t.classList.toggle('low', left < 60000);
    }
  };
  tick();
  examTimer = window.setInterval(tick, 1000);
}

function closeExam(silent = false) {
  unbindExamExitWatcher();
  clearInterval(examTimer);
  examTimer = 0;
  eqFinishing = false;
  EQ = null;
  const el = $('exam-fs');
  if (el) el.remove();
  if (!silent) refresh();
}

async function pickAns(id: string, qi: number, ci: number) {
  const e = DB.exams.find((x) => x.id === id);
  const at = attemptOf(id, Number(S.code));
  if (!e || !at || at.finishedAt || !EQ || EQ.id !== id) return;
  const instantOn = e.instantFeedback !== false;
  if (instantOn && at.answers[qi] !== null && at.answers[qi] !== undefined && EQ.feedbacks[qi]) return;
  if (EQ.picking) return;

  EQ.picking = true;
  at.answers[qi] = ci;
  document.querySelectorAll('#exam-fs [data-q="' + qi + '"]').forEach((b, i) => b.classList.toggle('sel', i === ci));

  const res = await apiFetch<{ ok?: boolean; error?: string; feedback?: ExamFeedbackPayload | null }>('/api/portal/student-action', {
    method: 'POST',
    body: JSON.stringify({ action: 'pick_ans', examId: id, qi, ci })
  });
  if (EQ) EQ.picking = false;
  if (!res.ok) {
    toast(res.data?.error || 'تعذر حفظ الإجابة', 'err');
    return;
  }
  const fb = res.data?.feedback;
  if (fb && EQ && EQ.id === id) {
    at.answers[qi] = fb.chosen;
    if (e.questions[qi]) {
      e.questions[qi].answer = fb.correctIndex;
      e.questions[qi].explain = fb.explain;
    }
    EQ.feedbacks[qi] = fb;
  }
  if (EQ && EQ.id === id) eqRender();
}

function finishExam(id: string, auto = false) {
  const e = DB.exams.find((x) => x.id === id);
  const at = attemptOf(id, Number(S.code));
  if (!e || !at || at.finishedAt || eqFinishing) return;
  const doIt = async () => {
    if (at.finishedAt || eqFinishing) return;
    eqFinishing = true;
    try {
      const res = await apiFetch<{
        ok?: boolean;
        error?: string;
        result?: {
          score: number;
          max: number;
          correctCount: number;
          wrongCount: number;
          totalQuestions: number;
          showAnswers: boolean;
          allowRetake: boolean;
          closedByWarnings?: boolean;
          rank: number;
          tied: boolean;
          totalParticipants: number;
        };
        db?: PlatformDB;
      }>('/api/portal/student-action', {
        method: 'POST',
        body: JSON.stringify({ action: 'finish_exam', examId: id })
      });
      if (!res.ok || !res.data?.db || !res.data?.result) {
        eqFinishing = false;
        toast(res.data?.error || 'تعذر تسليم الاختبار', 'err');
        return;
      }
      const r = res.data.result;
      setDB(normalize(res.data.db));
      clearStatsCache();
      closeExam(true);
      refresh();
      showExamResultModal(id, e, r, r.closedByWarnings ? 'warnings' : auto ? 'timeout' : 'manual');
    } catch {
      eqFinishing = false;
      toast('تعذر تسليم الاختبار', 'err');
    }
  };
  if (auto) void doIt();
  else {
    const left = at.answers.filter((a) => a === null || a === undefined).length;
    ask(left ? `يوجد ${left} سؤال بدون إجابة. هل تريد التسليم وعرض النتيجة الآن؟` : 'تأكيد تسليم الاختبار وعرض النتيجة النهائية؟', () => void doIt(), 'تسليم الاختبار');
  }
}

function viewExamCert(examId: string, studentCode?: number) {
  const e = DB.exams.find((x) => x.id === examId);
  const code = Number(studentCode || S.code || 0);
  const at = attemptOf(examId, code);
  const s = stu(code);
  if (!e || !at || !at.finishedAt || !s || !at.max) {
    toast('تعذر العثور على بيانات النتيجة لإصدار الشهادة', 'err');
    return;
  }
  const pct = r0((at.score / at.max) * 100);
  if (pct < 90) {
    toast('شهادة التقدير تصدر للحاصلين على نسبة 90% فأعلى فقط', 'err');
    return;
  }
  const platformName = 'Super Nova';
  const doctorName = DB.owner?.name || 'د. سيد مجدي';
  const dateStr = fmtD(new Date(at.finishedAt).toISOString().slice(0, 10));
  const serial = `SN-${e.id.slice(-4).toUpperCase()}-${s.code}`;
  const gName = grp(s.groupId)?.name || '';

  openModal(
    'شهادة تقدير وتفوق علمي',
    `<div class="sn-cert-wrap">
      <div class="sn-cert-sheet" id="sn-cert-sheet">
        <div class="sn-cert-inner">
          <div class="sn-cert-top">
            <div class="sn-cert-brand">
              ${snLogoSvg()}
              <div>
                <b>${esc(platformName)}</b>
                <span>${esc(doctorName)}</span>
              </div>
            </div>
            <div class="sn-cert-seal">
              <b>${pct}%</b>
              <span>امتياز</span>
            </div>
          </div>

          <div class="sn-cert-ribbon">${ic('award')} شهادة تقدير وتفوق علمي</div>
          <p class="sn-cert-lead">تمنح منصة <b>${esc(platformName)}</b> هذه الشهادة تقديرًا وتكريمًا للطالب/ة</p>
          <div class="sn-cert-student">${esc(s.name)}</div>
          <div class="sn-cert-stu-meta">كود الطالب: <b>${s.code}</b>${gName ? ` · المجموعة: <b>${esc(gName)}</b>` : ''}</div>

          <div class="sn-cert-body">
            لتفوقه العلمي واجتيازه اختبار <b>«${esc(e.title)}»</b>${e.subject ? ` في مادة <b>${esc(e.subject)}</b>` : ''} بتقدير <b>امتياز</b>، وبمجموع درجات <b>${at.score} من ${at.max}</b> بنسبة نجاح <b>${pct}%</b>.
          </div>

          <div class="sn-cert-foot">
            <div class="sn-cert-sign">
              <div class="lbl">إشراف واعتماد</div>
              <div class="val">${esc(doctorName)}</div>
            </div>
            <div class="sn-cert-sign">
              <div class="lbl">تاريخ الإصدار</div>
              <div class="val">${esc(dateStr)}</div>
            </div>
            <div class="sn-cert-sign">
              <div class="lbl">رقم الشهادة</div>
              <div class="val" dir="ltr">${esc(serial)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="row no-print" style="margin-top:14px;gap:8px">
        <button class="btn sn-btn-gold" style="flex:1" onclick="window.SN.downloadExamCert('${e.id}',${s.code})">${ic('download')} تحميل الشهادة كصورة PNG</button>
        <button class="btn out" onclick="window.SN.printExamCert()">${ic('file')} طباعة الشهادة</button>
      </div>
    </div>`,
    true
  );
}

function printExamCert() {
  document.body.classList.add('sn-printing-cert');
  const clean = () => document.body.classList.remove('sn-printing-cert');
  window.addEventListener('afterprint', clean, { once: true });
  window.print();
  window.setTimeout(clean, 1500);
}

async function downloadExamCert(examId: string, studentCode?: number) {
  const e = DB.exams.find((x) => x.id === examId);
  const code = Number(studentCode || S.code || 0);
  const at = attemptOf(examId, code);
  const s = stu(code);
  if (!e || !at || !at.finishedAt || !s || !at.max) return;
  const pct = r0((at.score / at.max) * 100);
  if (pct < 90) return;

  const W = 1600;
  const H = 1130;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) {
    toast('المتصفح لا يدعم إنشاء الصورة', 'err');
    return;
  }

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FFFDF7');
  bg.addColorStop(0.5, '#FFFFFF');
  bg.addColorStop(1, '#F8FAFC');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Outer navy + gold frame
  ctx.strokeStyle = '#0F2744';
  ctx.lineWidth = 22;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  const goldGrad = ctx.createLinearGradient(0, 0, W, H);
  goldGrad.addColorStop(0, '#D97706');
  goldGrad.addColorStop(0.5, '#F59E0B');
  goldGrad.addColorStop(1, '#B45309');
  ctx.strokeStyle = goldGrad;
  ctx.lineWidth = 6;
  ctx.strokeRect(58, 58, W - 116, H - 116);
  ctx.lineWidth = 2;
  ctx.strokeRect(72, 72, W - 144, H - 144);

  // Subtle corner ornaments
  ctx.fillStyle = '#F59E0B';
  [
    [82, 82],
    [W - 82, 82],
    [82, H - 82],
    [W - 82, H - 82]
  ].forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  });

  // Load platform logo softly if available
  await new Promise<void>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = () => resolve();
    const t = window.setTimeout(done, 600);
    img.onload = () => {
      window.clearTimeout(t);
      try {
        ctx.save();
        ctx.beginPath();
        ctx.arc(W / 2, 165, 52, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, W / 2 - 52, 113, 104, 104);
        ctx.restore();
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(W / 2, 165, 54, 0, Math.PI * 2);
        ctx.stroke();
      } catch {
        /* ignore */
      }
      resolve();
    };
    img.onerror = () => {
      window.clearTimeout(t);
      resolve();
    };
    img.src = SN_LOGO_SRC;
  });

  const platformName = 'Super Nova';
  const doctorName = DB.owner?.name || 'د. سيد مجدي';
  const dateStr = fmtD(new Date(at.finishedAt).toISOString().slice(0, 10));
  const serial = `SN-${e.id.slice(-4).toUpperCase()}-${s.code}`;
  const gName = grp(s.groupId)?.name || '';

  ctx.textAlign = 'center';
  ctx.direction = 'rtl';

  ctx.fillStyle = '#0F2744';
  ctx.font = 'bold 34px Cairo, Tajawal, sans-serif';
  ctx.fillText(platformName, W / 2, 260);

  // Title banner
  ctx.fillStyle = '#B45309';
  ctx.font = 'bold 62px Cairo, Tajawal, sans-serif';
  ctx.fillText('شهادة تقدير وتفوق علمي', W / 2, 350);

  ctx.fillStyle = '#475569';
  ctx.font = '600 28px Cairo, Tajawal, sans-serif';
  ctx.fillText(`تتقدم منصة ${platformName} بأسمى آيات التهنئة والتقدير للطالب/ة`, W / 2, 425);

  // Student Name
  ctx.fillStyle = '#0B172A';
  ctx.font = 'bold 60px Cairo, Tajawal, sans-serif';
  ctx.fillText(s.name, W / 2, 520);

  // Decorative divider under name
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, 548);
  ctx.lineTo(W / 2 + 260, 548);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '600 26px Cairo, Tajawal, sans-serif';
  ctx.fillText(`كود الطالب: ${s.code}${gName ? `  ·  المجموعة: ${gName}` : ''}`, W / 2, 595);

  ctx.fillStyle = '#1E293B';
  ctx.font = '700 32px Cairo, Tajawal, sans-serif';
  ctx.fillText(`لاجتيازه اختبار «${e.title}» (${e.subject || 'الفيزياء'}) بتقدير امتياز`, W / 2, 680);

  // Score Seal Pill
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 240, 725, 480, 74, 37);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#92400E';
  ctx.font = 'bold 34px Cairo, Tajawal, sans-serif';
  ctx.fillText(`الدرجة: ${at.score} من ${at.max}   ·   النسبة: ${pct}%`, W / 2, 773);

  // Footer signatures
  ctx.fillStyle = '#64748B';
  ctx.font = '600 23px Cairo, Tajawal, sans-serif';
  ctx.fillText('إشراف واعتماد', W - 310, 910);
  ctx.fillText('تاريخ الإصدار', W / 2, 910);
  ctx.fillText('رقم الشهادة', 310, 910);

  ctx.fillStyle = '#0F2744';
  ctx.font = 'bold 30px Cairo, Tajawal, sans-serif';
  ctx.fillText(doctorName, W - 310, 960);
  ctx.fillText(dateStr, W / 2, 960);
  ctx.fillText(serial, 310, 960);

  const a = document.createElement('a');
  a.href = cv.toDataURL('image/png');
  a.download = `SuperNova-Certificate-${s.code}-${pct}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('تم تحميل شهادة التقدير بنجاح', 'ok');
}

function retakeExam(id: string, skipConfirm = false) {
  const e = DB.exams.find((x) => x.id === id);
  if (!e) return;
  const run = async () => {
    const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/student-action', {
      method: 'POST',
      body: JSON.stringify({ action: 'retake_exam', examId: id })
    });
    if (!res.ok || !res.data?.db) {
      toast(res.data?.error || 'تعذر إعادة الاختبار', 'err');
      return;
    }
    setDB(normalize(res.data.db));
    clearStatsCache();
    refresh();
    openExam(id);
  };
  if (skipConfirm) void run();
  else ask(`سيتم فتح محاولة جديدة لاختبار «${esc(e.title)}» واحتساب النتيجة الأحدث. هل تريد البدء الآن؟`, () => void run(), 'إعادة الاختبار');
}

interface LeaderboardRow {
  rank: number;
  tied: boolean;
  studentCode: number;
  name: string;
  groupName?: string;
  gradeName?: string;
  isMe: boolean;
  score: number;
  max: number;
  pct: number;
  correctCount: number;
  wrongCount: number;
  leaves: number;
  closedByWarnings?: boolean;
  retakes: number;
}

let EXAM_RANK_SCOPE: 'grade' | 'group' = 'grade';
let LAST_EXAM_RANK_ID = '';

function renderRankBadge(rank: number, tied: boolean): string {
  const medal = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';
  return `<span class="sn-rank-num ${medal}">#${rank}</span>${tied ? '<span class="sn-rank-tied">مكرر</span>' : ''}`;
}

function burstRobin(el: HTMLElement | null) {
  if (!el) return;
  el.classList.remove('is-turbo');
  void el.offsetWidth;
  el.classList.add('is-turbo');
  window.setTimeout(() => el.classList.remove('is-turbo'), 1200);
}

function renderTop3PodiumWithRobin(
  top3: {
    rank: number;
    tied?: boolean;
    name: string;
    pct: number;
    scoreLabel?: string;
    groupName?: string;
    isMe?: boolean;
  }[]
): string {
  if (!top3.length) return '';
  const slots = [1, 0, 2].map((idx) => top3[idx]).filter(Boolean);
  return `<div class="sn-podium-arena">
    ${slots
      .map((item) => {
        const isFirst = item.rank === 1;
        const posCls = item.rank === 1 ? 'p1' : item.rank === 2 ? 'p2' : 'p3';
        return `<div class="sn-pod-col ${posCls} ${item.isMe ? 'is-me' : ''}">
          ${
            isFirst
              ? `<button type="button" class="sn-robin-stage" onclick="window.SN.burstRobin(this)" title="روبن البطل! اضغط لشقلبة احتفالية" aria-label="روبن البطل">
                  <div class="sn-robin-orbit-ring"></div>
                  <div class="sn-robin-mover">${championRobinSvg()}</div>
                  <span class="sn-robin-tag">بطل المركز الأول</span>
                </button>`
              : `<div class="sn-pod-crown">${ic('award')}</div>`
          }
          <div class="sn-pod-block">
            <div class="sn-pod-rank">#${item.rank}${item.tied ? ' مكرر' : ''}</div>
            <b class="sn-pod-name">${esc(item.name)}${item.isMe ? ` ${badge('أنت', 'teal')}` : ''}</b>
            <strong class="sn-pod-pct">${item.pct}%</strong>
            ${item.scoreLabel ? `<small class="sn-pod-sub">${esc(item.scoreLabel)}</small>` : ''}
            ${item.groupName ? `<span class="sn-pod-grp">${esc(item.groupName)}</span>` : ''}
          </div>
        </div>`;
      })
      .join('')}
  </div>`;
}

async function setExamRankScope(scope: 'grade' | 'group') {
  EXAM_RANK_SCOPE = scope;
  if (LAST_EXAM_RANK_ID) await viewExamRank(LAST_EXAM_RANK_ID);
}

async function viewExamRank(id: string) {
  LAST_EXAM_RANK_ID = id;
  const e = DB.exams.find((x) => x.id === id);
  const scopeParam = isStaffSession() ? '' : `?scope=${EXAM_RANK_SCOPE}`;
  const res = await apiFetch<{
    ok?: boolean;
    error?: string;
    examTitle?: string;
    scopeUsed?: string;
    scopeLabel?: string;
    totalParticipants?: number;
    meRow?: LeaderboardRow | null;
    rows?: LeaderboardRow[];
  }>(`/api/portal/exam-leaderboard/${encodeURIComponent(id)}${scopeParam}`);
  if (!res.ok || !res.data?.rows) {
    toast(res.data?.error || 'تعذر تحميل الترتيب', 'err');
    return;
  }
  const rows = res.data.rows;
  const meRow = res.data.meRow || null;
  const top10 = rows.slice(0, 10);
  const sMe = !isStaffSession() && S.code ? stu(S.code) : null;
  const gMe = sMe ? grp(sMe.groupId) : null;

  const switcher = !isStaffSession()
    ? `<div class="sn-rank-tabs" style="margin-bottom:12px">
        <button type="button" class="sn-rank-tab ${EXAM_RANK_SCOPE === 'grade' ? 'on' : ''}" onclick="window.SN.setExamRankScope('grade')">${ic('layers')} الترتيب العام على ${esc(gMe?.grade || 'الصف')}</button>
        <button type="button" class="sn-rank-tab ${EXAM_RANK_SCOPE === 'group' ? 'on' : ''}" onclick="window.SN.setExamRankScope('group')">${ic('users')} ترتيب ${esc(gMe?.name || 'مجموعتك')}</button>
      </div>`
    : '';

  const podium = top10.length
    ? renderTop3PodiumWithRobin(
        top10.slice(0, 3).map((r) => ({
          rank: r.rank,
          tied: r.tied,
          name: r.name,
          pct: r0(r.pct),
          scoreLabel: `${r.score}/${r.max}`,
          groupName: r.groupName,
          isMe: r.isMe
        }))
      )
    : '';

  const rowsHtml = top10
    .map(
      (r) => `<tr class="${r.isMe ? 'sn-row-me' : ''}">
        <td style="white-space:nowrap">${renderRankBadge(r.rank, r.tied)}</td>
        <td><b>${esc(r.name)}</b>${r.isMe ? ` ${badge('أنت', 'teal')}` : ''}${r.pct >= 90 ? ` <span class="sn-cert-mini">${ic('award')} 90%+</span>` : ''}${r.groupName ? ` <span class="badge b-gray">${esc(r.groupName)}</span>` : ''}</td>
        <td><b>${r.score}</b> / ${r.max}</td>
        <td><span style="color:var(--green);font-weight:700">${r.correctCount}✓</span> / <span style="color:var(--red);font-weight:700">${r.wrongCount}✕</span></td>
        <td>${badge(r.pct + '%', r.pct >= 75 ? 'green' : r.pct >= 50 ? 'yel' : 'red')}</td>
      </tr>`
    )
    .join('');

  const myOutsideHtml =
    meRow && !top10.some((x) => x.isMe)
      ? `<div class="sn-rank-me-pin">
           <b>ترتيبك الحالي خارج قائمة أول 10</b>
           <div class="row sp" style="margin-top:6px">
             <span>${renderRankBadge(meRow.rank, meRow.tied)} <b>${esc(meRow.name)}</b></span>
             <span><b>${meRow.score} / ${meRow.max}</b> (${meRow.pct}%)</span>
           </div>
         </div>`
      : '';

  openModal(
    'أول عشرة — ' + esc(res.data.examTitle || e?.title || ''),
    switcher +
      (rows.length
        ? `<p class="sub" style="margin-bottom:10px">${esc(res.data.scopeLabel || '')} · إجمالي المشاركين: ${res.data.totalParticipants || rows.length} · يظهر أول 10 مراكز بالحرف الأول واسم الأب فقط لحماية الخصوصية.</p>
           ${podium}
           <div class="tw"><table><thead><tr><th>الترتيب</th><th>الطالب</th><th>الدرجة</th><th>صحيح / خطأ</th><th>النسبة</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
           ${myOutsideHtml}`
        : empty('لا توجد محاولات مكتملة بعد في هذا النطاق', 'trophy')),
    true
  );
}

function reviewExam(id: string, code: number) {
  const e = DB.exams.find((x) => x.id === id);
  const at = attemptOf(id, Number(code));
  if (!e || !at) return;
  openModal(
    'مراجعة الإجابات — ' + esc(e.title),
    e.questions
      .map(
        (q, qi) =>
          `<div class="q">
            <div class="row sp" style="margin-bottom:6px"><div class="qt" style="margin:0">${qi + 1}. ${esc(q.q)}</div><div class="row" style="gap:5px">${qLevelBadge(q.level)}<span class="badge b-gray">${q.points || 1} د</span></div></div>
            ${q.choices
              .map((c, ci) => `<div class="ch lock ${ci === q.answer ? 'ok' : ci === at.answers[qi] ? 'bad' : ''}">${esc(c)}${ci === at.answers[qi] ? ' <small>(إجابتك)</small>' : ''}</div>`)
              .join('')}
            ${q.explain ? `<div class="sn-rev-exp"><b>الشرح:</b> ${esc(q.explain)}</div>` : ''}
          </div>`
      )
      .join(''),
    true
  );
}

VIEWS.student.homework = () => {
  const s = stu(S.code!)!;
  const list = DB.homework.filter((h) => forGroup(h, s)).sort((a, b) => (a.due < b.due ? 1 : -1));
  return (
    `<div class="h1">${ic('clip')} الواجبات</div>` +
    (list.length
      ? list
          .map((h) => {
            const sub = subOf(h.id, s.code);
            return `<div class="card"><div class="row sp"><div style="flex:1;min-width:200px"><div style="font-weight:800;color:var(--ink)">${esc(h.title)}</div><div class="sub" style="margin:2px 0 6px">${esc(h.subject || '')} · آخر موعد ${fmtD(h.due)}</div>${h.desc ? `<p style="font-size:.9rem">${esc(h.desc)}</p>` : ''}${safeUrl(h.link) ? `<a class="btn out sm" style="margin-top:6px" href="${esc(safeUrl(h.link))}" target="_blank" rel="noopener">${ic('link')} رابط الواجب</a>` : ''}</div>
            <div class="row">${sub ? (sub.grade !== '' && sub.grade !== undefined ? badge('الدرجة ' + sub.grade, 'green') : badge('تم التسليم', 'green')) : h.due < todayISO() ? badge('متأخر', 'red') : badge('مطلوب', 'orange')}<button class="btn ${sub ? 'out' : ''} sm" onclick="window.SN.hwForm('${h.id}')">${sub ? 'تعديل التسليم' : 'تسليم الواجب'}</button></div></div></div>`;
          })
          .join('')
      : empty('لا توجد واجبات', 'clip'))
  );
};

function hwForm(id: string) {
  const h = DB.homework.find((x) => x.id === id);
  if (!h) return;
  const sub = subOf(id, Number(S.code));
  openModal(
    'تسليم: ' + esc(h.title),
    `<div class="fld"><label>ملاحظة أو رابط حلّك (اختياري)</label><textarea id="hw-note" class="in" placeholder="اكتب أي ملاحظة للمدرس…">${esc(sub ? sub.note : '')}</textarea></div><button class="btn full" onclick="window.SN.hwSave('${id}')">تأكيد التسليم</button>`
  );
}

async function hwSave(id: string) {
  const note = val('hw-note');
  const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/student-action', {
    method: 'POST',
    body: JSON.stringify({ action: 'hw_save', hwId: id, note })
  });
  if (!res.ok || !res.data?.db) {
    toast(res.data?.error || 'تعذر تسليم الواجب', 'err');
    return;
  }
  setDB(normalize(res.data.db));
  closeModal();
  toast('تم تسليم الواجب', 'ok');
  refresh();
}

/* ---------- Attendance & QR ---------- */
function markPresent(s: StudentItem, sess: SessionItem, method: string) {
  const ex = DB.attendance.find((a) => a.sessionId === sess.id && a.studentCode === s.code);
  if (ex && ex.status !== 'absent') return { ok: false, msg: 'تم تسجيل حضور ' + short(s.name) + ' مسبقًا الساعة ' + fmtT(ex.time), rec: ex };
  const now = new Date();
  const [hh, mm] = sess.start.split(':').map(Number);
  const st = new Date(sess.date + 'T12:00:00');
  st.setHours(hh, mm, 0, 0);
  const lateMin = Math.max(0, Math.round((now.getTime() - st.getTime()) / 60000));
  const status: 'present' | 'late' = lateMin > (Number(DB.settings.grace) || 0) ? 'late' : 'present';
  const rec: AttendanceItem = {
    id: ex ? ex.id : uid('a'),
    studentCode: s.code,
    groupId: s.groupId,
    date: sess.date,
    status,
    time: hm(now),
    lateMin,
    method,
    sessionId: sess.id
  };
  if (ex) Object.assign(ex, rec);
  else DB.attendance.push(rec);
  logAct('تسجيل حضور الطالب ' + s.name);
  save();
  return {
    ok: true,
    rec,
    msg: `تم تسجيل حضور ${short(s.name)} — ${fmtD(rec.date)} الساعة ${fmtT(rec.time)}${lateMin > 0 ? ' (متأخر ' + lateMin + ' دقيقة)' : ' (في الميعاد)'}`
  };
}

function attSummary(code: number) {
  const a = DB.attendance.filter((x) => x.studentCode === code);
  return {
    n: a.length,
    p: a.filter((x) => x.status === 'present').length,
    l: a.filter((x) => x.status === 'late').length,
    a: a.filter((x) => x.status === 'absent').length
  };
}

const attList = (code: number) => {
  const l = DB.attendance.filter((a) => a.studentCode === code).sort((a, b) => (a.date < b.date ? 1 : -1));
  return l.length
    ? l
        .map(
          (a) =>
            `<div class="list-i"><span class="dot" style="background:var(--${a.status === 'absent' ? 'red' : a.status === 'late' ? 'orange' : 'green'})"></span><div class="m"><div class="t">${fmtD(a.date)}</div><div class="s">${a.status === 'absent' ? 'لم يحضر' : 'وصل الساعة ' + fmtT(a.time) + (a.method === 'manual' ? ' · تسجيل يدوي' : ' · مسح الباركود')}</div></div>${stBadge(a)}</div>`
        )
        .join('')
    : empty('لا يوجد سجل حضور بعد', 'barcode');
};

VIEWS.student.attendance = () => {
  const s = stu(S.code!)!;
  const m = attSummary(s.code);
  const open = DB.sessions.find((x) => x.open && x.groupId === s.groupId && x.date === todayISO());
  const linearCode = String(s.barcodeId || s.code);
  return `<div class="h1">${ic('barcode')} الحضور وبطاقتي</div>
  ${open ? `<div class="note ok" style="margin-bottom:14px">${ic('barcode')}<span><span class="live">توجد حصة مفتوحة الآن لمجموعتك</span> — اعرض الكود الخطي بالأسفل على المشرف لتسجيل حضورك.</span></div>` : ''}
  <div class="g3" style="margin-bottom:14px"><div class="stat green"><div class="n">${m.p}</div><div class="l">حاضر</div></div><div class="stat orange"><div class="n">${m.l}</div><div class="l">متأخر</div></div><div class="stat red"><div class="n">${m.a}</div><div class="l">غائب</div></div></div>
  <div class="g2"><div class="card"><div class="card-h">${ic('check')} سجل الحضور</div>${attList(s.code)}</div>
   <div class="card" style="text-align:center"><div class="card-h">${ic('barcode')} بطاقتي (الكود الخطي)</div>${barcodeBox(linearCode)}<p class="sub" style="margin:10px 0 0">اعرض هذا الكود الخطي على المشرف أو الدكتور عند دخول الحصة.</p></div></div>`;
};

const achieve = (p: number | null) =>
  p === null ? 'بداية الطريق' : p >= 90 ? 'متفوق' : p >= 75 ? 'شاطر' : p >= 60 ? 'متوسط' : p >= 40 ? 'في تقدم' : 'يحتاج دعم';

let RANK_SCOPE: 'grade' | 'group' = 'grade';
let EXPANDED_RANK_CODE: number | null = null;

function setRankScope(scope: 'grade' | 'group') {
  RANK_SCOPE = scope;
  EXPANDED_RANK_CODE = null;
  if ($('sn-honor-modal-host')) {
    const host = $('sn-honor-modal-host');
    if (host && S.code) host.innerHTML = renderHonorRollInteractive(Number(S.code), true);
  } else {
    drawView();
  }
}

function toggleRankRow(code: number) {
  EXPANDED_RANK_CODE = EXPANDED_RANK_CODE === code ? null : code;
  if ($('sn-honor-modal-host')) {
    const host = $('sn-honor-modal-host');
    if (host && S.code) host.innerHTML = renderHonorRollInteractive(Number(S.code), true);
  } else {
    drawView();
  }
}

function openHonorRollModal() {
  if (!S.code) return;
  openModal('لوحة الشرف وأول عشرة', `<div id="sn-honor-modal-host">${renderHonorRollInteractive(Number(S.code), true)}</div>`, true);
}

function renderHonorRollInteractive(targetCode: number, inModal = false): string {
  const s = stu(targetCode)!;
  const all = allStats();
  const me = all[s.code];
  const g = grp(s.groupId);
  const stageName = g?.grade || '';
  const rg = rankGap(s.code);

  const stageGrpIds = new Set(DB.groups.filter((x) => !stageName || x.grade === stageName).map((x) => x.id));
  const rawList = Object.values(all)
    .filter((x) => x.pct !== null && (RANK_SCOPE === 'group' ? x.groupId === s.groupId : stageGrpIds.has(x.groupId)))
    .sort((a, b) => b.pct! - a.pct!);

  // Compute dense competition ranking inside selected scope
  const scoreFreq = new Map<number, number>();
  rawList.forEach((x) => {
    const key = Math.round(x.pct! * 10);
    scoreFreq.set(key, (scoreFreq.get(key) || 0) + 1);
  });
  let curR = 0;
  let lastV: number | null = null;
  const rankedList = rawList.map((x, idx) => {
    const v = Math.round(x.pct! * 10);
    if (v !== lastV) {
      curR = idx + 1;
      lastV = v;
    }
    const tied = (scoreFreq.get(v) || 0) > 1;
    return { stats: x, rank: curR, tied };
  });

  const top10 = rankedList.slice(0, 10);
  const myEntry = rankedList.find((item) => item.stats.code === s.code) || null;
  const myInTop10 = top10.some((item) => item.stats.code === s.code);
  const topPct = top10[0]?.stats.pct ?? 100;

  const displayName = (code: number) => {
    const obj = stu(code);
    if (!obj) return 'ط.';
    return code === s.code ? obj.name : maskFirstFather(obj.name);
  };

  const tabsHtml = `<div class="sn-rank-tabs">
    <button type="button" class="sn-rank-tab ${RANK_SCOPE === 'grade' ? 'on' : ''}" onclick="window.SN.setRankScope('grade')">${ic('layers')} الترتيب العام على ${esc(stageName || 'الصف')} (كل المجموعات)</button>
    <button type="button" class="sn-rank-tab ${RANK_SCOPE === 'group' ? 'on' : ''}" onclick="window.SN.setRankScope('group')">${ic('users')} الترتيب على ${esc(g ? g.name : 'مجموعتك')}</button>
  </div>`;

  const podiumHtml = top10.length
    ? renderTop3PodiumWithRobin(
        top10.slice(0, 3).map((item) => ({
          rank: item.rank,
          tied: item.tied,
          name: displayName(item.stats.code),
          pct: r0(item.stats.pct!),
          groupName: grp(item.stats.groupId)?.name || '',
          isMe: item.stats.code === s.code
        }))
      )
    : '';

  const rowsHtml = top10
    .map((item) => {
      const x = item.stats;
      const mine = x.code === s.code;
      const sg = grp(x.groupId);
      const isOpen = EXPANDED_RANK_CODE === x.code;
      const firstChar = Array.from(stu(x.code)?.name.trim() || 'ط')[0] || 'ط';
      const gapToFirst = Math.max(0, (topPct - (x.pct || 0)));
      return `<div class="sn-rank-item ${mine ? 'mine' : ''} ${item.rank <= 3 ? 'is-top3 r' + item.rank : ''} ${isOpen ? 'is-open' : ''}" onclick="window.SN.toggleRankRow(${x.code})" role="button" tabindex="0">
        <div class="sn-rank-item-main">
          <div class="sn-rank-pos">${renderRankBadge(item.rank, item.tied)}</div>
          <div class="lav">${esc(firstChar)}</div>
          <div style="min-width:0;flex:1">
            <div class="row" style="gap:6px;flex-wrap:wrap">
              <b style="color:var(--ink)">${esc(displayName(x.code))}</b>
              ${mine ? badge('أنت', 'teal') : `<span class="sn-privacy-tag">${ic('lock')}</span>`}
              ${sg && RANK_SCOPE === 'grade' ? `<span class="badge b-blue">${esc(sg.name)}</span>` : ''}
            </div>
            <div class="sub" style="margin:2px 0 0">${achieve(x.pct)}${x.pct !== null && x.pct >= 90 ? ' · وسام التفوق' : ''}</div>
          </div>
          <div class="sn-rank-score">
            <strong>${r0(x.pct!)}%</strong>
            <small>${isOpen ? 'إخفاء' : 'تفاصيل'}</small>
          </div>
        </div>
        ${
          isOpen
            ? `<div class="sn-rank-detail">
                <span>${ic('award')} متوسط الدرجات: <b>${r0(x.pct!)}%</b></span>
                <span>${ic('check')} الالتزام بالحضور: <b>${pctTxt(x.att)}</b></span>
                <span>${ic('target')} الفارق عن الأول: <b>${item.rank === 1 ? 'الصدارة!' : gapToFirst.toFixed(1) + '%'}</b></span>
              </div>`
            : ''
        }
      </div>`;
    })
    .join('');

  const pinOutsideHtml =
    myEntry && !myInTop10
      ? `<div class="sn-rank-me-pin">
          <b>ترتيبك الحالي (خارج أول 10)</b>
          <div class="row sp" style="margin-top:6px;flex-wrap:wrap;gap:8px">
            <span>${renderRankBadge(myEntry.rank, myEntry.tied)} <b>${esc(s.name)}</b></span>
            <span><b>${r0(me.pct!)}%</b> · متبقي للوصول للمركز العاشر ${(Math.max(0, (top10[top10.length - 1]?.stats.pct || 0) - (me.pct || 0))).toFixed(1)}%</span>
          </div>
        </div>`
      : '';

  return (
    (inModal ? '' : `<div class="h1">${ic('trophy')} لوحة الشرف — أول عشرة</div><p class="sub">منافسة تفاعلية على مستوى المجموعة وعلى مستوى الصف بالكامل (اضغط على روبن البطل أو أي متسابق للتفاصيل).</p>`) +
    `<div class="g3" style="margin-bottom:14px">
      ${statI('trophy', 'ترتيبك في مجموعتك', me.rankGrp ? '#' + me.rankGrp + ' من ' + me.nGrp : '—', esc(g ? g.name : 'مجموعتك'), 'yel')}
      ${statI('layers', `ترتيبك على ${stageName || 'الصف'}`, me.rankGrade ? '#' + me.rankGrade + ' من ' + me.nGrade : '—', 'جميع مجموعات الصف', 'teal')}
      ${statI('target', 'متبقي للمركز السابق', rg ? (rg.top ? 'أنت الأول' : rg.gap.toFixed(1) + '%') : '—', 'استمر في التقدم', 'green')}
    </div>` +
    tabsHtml +
    (top10.length
      ? `${podiumHtml}
         <div class="card">
           <div class="card-h">${ic('trophy')} قائمة أول عشرة (${RANK_SCOPE === 'grade' ? esc(stageName || 'الصف كاملًا') : esc(g ? g.name : 'المجموعة')}) <span class="sp"></span><span class="sub" style="margin:0">أول حرف من الطالب والأب فقط</span></div>
           <div class="sn-rank-list">${rowsHtml}</div>
           ${pinOutsideHtml}
         </div>
         <div class="note blue">${ic('shield')}<span>الخصوصية محفوظة: يظهر اسمك الكامل لك فقط، وتظهر أسماء أول 10 طلاب آخرين بالحرف الأول من الطالب والحرف الأول من الأب فقط.</span></div>`
      : `<div class="card">${empty('الترتيب سيظهر بعد تسجيل الدرجات في هذا النطاق', 'trophy')}</div>`)
  );
}

VIEWS.student.rank = () => renderHonorRollInteractive(Number(S.code), false);

VIEWS.student.schedule = () => {
  const s = stu(S.code!)!;
  const g = grp(s.groupId);
  const open = DB.sessions.find((x) => x.open && x.groupId === s.groupId && x.date === todayISO());
  if (!g) return `<div class="card">${empty('لا توجد مجموعة مسجلة لك', 'cal')}</div>`;
  const dn = DAYS[new Date().getDay()];
  const today = gDays(g).includes(dn);

  const myRequests = (DB.transferRequests || [])
    .filter((tr) => tr.studentCode === s.code)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const hasPending = myRequests.some((tr) => tr.status === 'pending');
  const otherGroups = DB.groups.filter((x) => x.id !== g.id);

  return `<div class="h1">${ic('cal')} المجموعات والجدول</div>
   <div class="card"><div class="card-h">${ic('layers')} مجموعتك الحالية: ${esc(g.name)}</div>
   ${infoLine('المرحلة', esc(g.grade + ' · ' + g.track))}${infoLine('أيام الحصص', esc(gDays(g).join(' - ') || 'غير محددة'))}${infoLine('الساعة', esc(g.time ? fmtT(g.time) : 'يحددها الدكتور'))}${g.fee > 0 ? infoLine('المصروفات الشهرية', g.fee + ' جنيه') : ''}${infoLine('مصروفات ' + monthName(), badge(paidNow(s) ? 'مدفوعة' : 'غير مدفوعة', paidNow(s) ? 'green' : 'red'))}</div>
   ${open ? `<div class="note ok">${ic('barcode')}<span>توجد حصة مفتوحة الآن — اعرض الكود الخطي الخاص بك للمشرف من تبويب «الحضور».</span></div>` : today ? `<div class="note blue">${ic('cal')}<span>اليوم (${dn}) موعد حصة مجموعتك.</span></div>` : ''}
   ${
     myRequests.length
       ? `<div class="card" style="margin-top:14px">
           <div class="card-h">${ic('swap')} طلبات النقل السابقة والحالية</div>
           ${myRequests
             .slice(0, 5)
             .map((tr) => {
               const fromG = grp(tr.fromGroupId)?.name || 'المجموعة السابقة';
               const toG = grp(tr.toGroupId)?.name || 'المجموعة المطلوبة';
               const statusLabel = tr.status === 'approved' ? 'تمت الموافقة ✓' : tr.status === 'rejected' ? 'مرفوض' : 'قيد مراجعة الدكتور';
               const statusTone = tr.status === 'approved' ? 'green' : tr.status === 'rejected' ? 'red' : 'amber';
               return `<div class="list-i">
                 <div class="m">
                   <div class="t">من ${esc(fromG)} إلى ${esc(toG)}</div>
                   <div class="s">${esc(tr.reason)}${tr.staffNote ? ' · رد الإدارة: ' + esc(tr.staffNote) : ''}</div>
                 </div>
                 ${badge(statusLabel, statusTone)}
               </div>`;
             })
             .join('')}
         </div>`
       : ''
   }
   <div class="card" style="margin-top:14px">
     <div class="row sp" style="margin-bottom:10px">
       <div class="card-h" style="margin:0">${ic('swap')} طلب نقل لمجموعة أخرى</div>
       ${hasPending ? badge('لديك طلب قيد المراجعة حاليًا', 'amber') : ''}
     </div>
     <p class="sub" style="margin-top:0">اختر المجموعة المناسبة لمواعيدك وأرسل طلبًا بالسبب، وسيتم نقلك فور موافقة الدكتور.</p>
     ${
       otherGroups.length
         ? `<div class="sn-tr-grid">${otherGroups
             .map((og) => {
               const cnt = DB.students.filter((st) => st.groupId === og.id).length;
               const sameStage = og.grade === g.grade;
               return `<article class="sn-tr-card ${sameStage ? 'is-match' : ''}">
                 <div class="row sp" style="gap:8px;margin-bottom:6px">
                   <b>${esc(og.name)}</b>
                   <span class="sub" style="margin:0">${esc(og.grade)} · ${esc(og.track)}</span>
                 </div>
                 <div class="sn-tr-meta">${ic('clock')} <span>${esc(grpWhen(og))}</span></div>
                 <div class="sn-tr-meta tabular-nums">${ic('users')} <span>${cnt} طالب${og.fee > 0 ? ' · ' + og.fee + ' جنيه' : ''}</span></div>
                 <button type="button" class="btn sm ${hasPending ? 'out' : 'teal'} full" style="margin-top:10px" ${hasPending ? 'disabled' : ''} onclick="window.SN.transferReqModal('${jsArg(og.id)}')">
                   ${ic('swap')} ${hasPending ? 'بانتظار الرد على طلبك الحالي' : 'طلب نقل لهذه المجموعة'}
                 </button>
               </article>`;
             })
             .join('')}</div>`
         : empty('لا توجد مجموعات أخرى متاحة حاليًا', 'layers')
     }
   </div>`;
};

function transferReqModal(toGroupId: string) {
  if (S.role !== 'student') return;
  const s = stu(S.code!);
  const fromG = s ? grp(s.groupId) : null;
  const toG = grp(toGroupId);
  if (!s || !toG) return;
  openModal(
    'تقديم طلب نقل لمجموعة أخرى',
    `<div class="card" style="background:var(--bg);margin-bottom:12px">
      ${infoLine('المجموعة الحالية', esc(fromG ? `${fromG.name} (${grpWhen(fromG)})` : '—'))}
      ${infoLine('المجموعة المطلوبة', esc(`${toG.name} — ${toG.grade} ${toG.track}`))}
      ${infoLine('مواعيدها', esc(grpWhen(toG)))}
    </div>
    <div class="fld">
      <label>سبب طلب النقل</label>
      <textarea id="tr-reason" class="in" placeholder="اكتب سبب طلب النقل بوضوح (مثال: تعارض الموعد مع حصة أخرى أو ظروف المواصلات)…"></textarea>
    </div>
    <button type="button" class="btn full" onclick="window.SN.submitTransferReq('${jsArg(toGroupId)}')">${ic('send')} إرسال الطلب للدكتور</button>`
  );
}

async function submitTransferReq(toGroupId: string) {
  if (S.role !== 'student') return;
  const reason = val('tr-reason');
  if (reason.length < 3) return toast('اكتب سبب طلب النقل بوضوح (3 أحرف على الأقل)', 'err');
  const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/transfers/request', {
    method: 'POST',
    body: JSON.stringify({ toGroupId, reason })
  });
  if (!res.ok || !res.data?.db) {
    toast(res.data?.error || 'تعذر إرسال طلب النقل', 'err');
    return;
  }
  setDB(normalize(res.data.db));
  closeModal();
  drawView();
  toast('تم إرسال طلب النقل للدكتور للمراجعة ✓', 'ok');
}

/* ---------- Study & Time Management Studio (Student Section Only) ---------- */
type StudyPriority = 'urgent' | 'normal' | 'review';
interface StudyTask {
  id: string;
  text: string;
  done: boolean;
  priority?: StudyPriority;
  mins?: number;
  tag?: string;
}
interface StudyDayStats {
  date: string;
  sessions: number;
  focusMins: number;
}
interface StudyPlanBlock {
  slot: string;
  title: string;
  detail: string;
  mins: number;
  kind: 'study' | 'break' | 'review';
}

const studyKey = () => 'sn_study_' + S.code;
const studyStatsKey = () => 'sn_study_stats_' + S.code;
const studyPlanKey = () => 'sn_study_plan_' + S.code;

const studyGet = (): StudyTask[] => {
  try {
    const arr = JSON.parse(lsGet(studyKey()) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
};
const studySet = (a: StudyTask[]) => lsSet(studyKey(), JSON.stringify(a));

const studyStatsGet = (): StudyDayStats => {
  const today = todayISO();
  try {
    const raw = JSON.parse(lsGet(studyStatsKey()) || '{}');
    if (raw && raw.date === today) {
      return {
        date: today,
        sessions: Math.max(0, Number(raw.sessions) || 0),
        focusMins: Math.max(0, Number(raw.focusMins) || 0)
      };
    }
  } catch {
    /* ignore */
  }
  return { date: today, sessions: 0, focusMins: 0 };
};
const studyStatsSet = (st: StudyDayStats) => lsSet(studyStatsKey(), JSON.stringify(st));

const studyPlanGet = (): StudyPlanBlock[] => {
  try {
    const raw = JSON.parse(lsGet(studyPlanKey()) || '{}');
    if (raw && raw.date === todayISO() && Array.isArray(raw.blocks)) return raw.blocks;
  } catch {
    /* ignore */
  }
  return [];
};
const studyPlanSet = (blocks: StudyPlanBlock[]) =>
  lsSet(studyPlanKey(), JSON.stringify({ date: todayISO(), blocks }));

let studyTimerMode: 'focus' | 'deep' | 'short' | 'long' = 'focus';
let studyTimerDurSec = 25 * 60;
let studyTimerPausedRem = 25 * 60;
let studyTimerEndAt = 0;
let studyTimerInterval = 0;
let studyActiveTaskId = '';
let studyAvailHours = 3;
let studyPeriod: 'morning' | 'afternoon' | 'evening' = 'afternoon';

function studyRemainingSec(): number {
  if (studyTimerEndAt > 0) {
    return Math.max(0, Math.ceil((studyTimerEndAt - Date.now()) / 1000));
  }
  return Math.max(0, studyTimerPausedRem);
}

function playStudyChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    });
  } catch {
    /* ignore */
  }
}

function stopStudyTimerLoop() {
  if (studyTimerInterval) {
    window.clearInterval(studyTimerInterval);
    studyTimerInterval = 0;
  }
}

function syncStudyTimerDOM() {
  const host = document.querySelector('.sn-study-studio');
  if (!host) {
    if (studyTimerEndAt === 0) stopStudyTimerLoop();
    return;
  }
  const rem = studyRemainingSec();
  const timeEl = $('sn-st-clock');
  const ringEl = document.getElementById('sn-st-ring') as SVGCircleElement | null;
  const pct = studyTimerDurSec > 0 ? Math.max(0, Math.min(1, (studyTimerDurSec - rem) / studyTimerDurSec)) : 0;
  if (timeEl) timeEl.textContent = fmtSec(rem);
  if (ringEl) {
    const r = 64;
    const c = 2 * Math.PI * r;
    ringEl.style.strokeDasharray = `${c}`;
    ringEl.style.strokeDashoffset = `${c * (1 - pct)}`;
  }
  if (studyTimerEndAt > 0 && rem <= 0) {
    const completedMins = Math.round(studyTimerDurSec / 60);
    const isFocus = studyTimerMode === 'focus' || studyTimerMode === 'deep';
    studyTimerEndAt = 0;
    studyTimerPausedRem = studyTimerDurSec;
    stopStudyTimerLoop();
    playStudyChime();
    if (isFocus && completedMins > 0) {
      const stats = studyStatsGet();
      stats.sessions += 1;
      stats.focusMins += completedMins;
      studyStatsSet(stats);
      toast(`عاش يا بطل! أتممت جلسة تركيز (${completedMins} دقيقة)`, 'ok');
    } else {
      toast('انتهت الاستراحة — جاهز لجلسة تركيز جديدة!', 'ok');
    }
    if (S.role === 'student' && S.tab === 'study') drawView();
  }
}

function ensureStudyTimerLoop() {
  if (studyTimerInterval) return;
  studyTimerInterval = window.setInterval(syncStudyTimerDOM, 450);
}

function studyTimerPreset(mode: 'focus' | 'deep' | 'short' | 'long') {
  const minsMap = { focus: 25, deep: 45, short: 5, long: 15 };
  studyTimerMode = mode;
  studyTimerEndAt = 0;
  stopStudyTimerLoop();
  studyTimerDurSec = minsMap[mode] * 60;
  studyTimerPausedRem = studyTimerDurSec;
  drawView();
}

function studyTimerToggle() {
  if (studyTimerEndAt > 0) {
    studyTimerPausedRem = studyRemainingSec();
    studyTimerEndAt = 0;
    stopStudyTimerLoop();
  } else {
    if (studyTimerPausedRem <= 0) studyTimerPausedRem = studyTimerDurSec;
    studyTimerEndAt = Date.now() + studyTimerPausedRem * 1000;
    ensureStudyTimerLoop();
  }
  drawView();
}

function studyTimerReset() {
  studyTimerEndAt = 0;
  stopStudyTimerLoop();
  studyTimerPausedRem = studyTimerDurSec;
  drawView();
}

function studyFocusTask(id: string) {
  const task = studyGet().find((x) => x.id === id);
  if (!task) return;
  studyActiveTaskId = id;
  const mins = Math.max(10, Math.min(90, Number(task.mins) || 25));
  studyTimerMode = mins >= 40 ? 'deep' : 'focus';
  studyTimerDurSec = mins * 60;
  studyTimerPausedRem = studyTimerDurSec;
  studyTimerEndAt = Date.now() + studyTimerDurSec * 1000;
  ensureStudyTimerLoop();
  toast(`بدأ التركيز على: ${task.text}`, 'ok');
  drawView();
}

function studyQuickAddReal(text: string, priority: StudyPriority, mins: number, tag: string) {
  const a = studyGet();
  if (a.some((x) => !x.done && x.text === text)) {
    toast('هذه المهمة موجودة بالفعل في قائمتك اليوم', 'ok');
    return;
  }
  a.unshift({ id: uid('t'), text: text.slice(0, 160), done: false, priority, mins, tag });
  studySet(a);
  toast('تمت إضافة المهمة لجدولك اليوم', 'ok');
  drawView();
}

function studySetHours(h: number) {
  studyAvailHours = Math.max(1, Math.min(8, Number(h) || 3));
  drawView();
}

function studySetPeriod(p: 'morning' | 'afternoon' | 'evening') {
  studyPeriod = p;
  drawView();
}

function studyGeneratePlan() {
  const s = stu(S.code!);
  const tasks = studyGet().filter((x) => !x.done);
  const priorityWeight: Record<StudyPriority, number> = { urgent: 0, normal: 1, review: 2 };
  const sortedTasks = [...tasks].sort(
    (a, b) => priorityWeight[a.priority || 'normal'] - priorityWeight[b.priority || 'normal']
  );

  const pendingHw = s
    ? DB.homework.filter((h) => forGroup(h, s) && !DB.submissions.some((sb) => sb.hwId === h.id && sb.studentCode === s.code))
    : [];
  const pendingLecs = s
    ? studentLecturesSorted(s).filter((l) => !isLectureCompleted(getLectureProgress(l.id)))
    : [];

  const queue: { title: string; detail: string; mins: number; kind: 'study' | 'review' }[] = [];
  sortedTasks.forEach((t) => {
    queue.push({
      title: t.text,
      detail: t.tag ? `تصنيف: ${t.tag}` : t.priority === 'urgent' ? 'أولوية قصوى' : 'مهمة يومية',
      mins: Math.max(20, Math.min(60, Number(t.mins) || 35)),
      kind: t.priority === 'review' ? 'review' : 'study'
    });
  });
  pendingHw.slice(0, 3).forEach((h) => {
    if (!queue.some((q) => q.title.includes(h.title))) {
      queue.push({ title: `حل واجب: ${h.title}`, detail: `آخر موعد ${h.due || 'قريبًا'}`, mins: 35, kind: 'study' });
    }
  });
  pendingLecs.slice(0, 3).forEach((l) => {
    if (!queue.some((q) => q.title.includes(l.title))) {
      queue.push({ title: `مشاهدة وتلخيص: ${l.title}`, detail: l.subject || 'الفيزياء', mins: 45, kind: 'study' });
    }
  });
  if (!queue.length) {
    queue.push(
      { title: 'مراجعة القوانين والمسائل المهمة', detail: 'تثبيت الأفكار الأساسية', mins: 40, kind: 'study' },
      { title: 'حل 10 مسائل تطبيقية شاملة', detail: 'تدريب سرعة الحل', mins: 35, kind: 'review' }
    );
  }
  queue.push({ title: 'مراجعة ختامية سريعة + ملخص القوانين', detail: 'تثبيت ما تم إنجازه قبل النوم', mins: 20, kind: 'review' });

  const startMinMap = { morning: 8 * 60, afternoon: 15 * 60, evening: 19 * 60 };
  let cursor = startMinMap[studyPeriod];
  const totalBudget = studyAvailHours * 60;
  let used = 0;
  const blocks: StudyPlanBlock[] = [];

  const fmtClock = (mTotal: number) => {
    const wrapped = mTotal % (24 * 60);
    const hh = Math.floor(wrapped / 60);
    const mm = wrapped % 60;
    const h12 = hh % 12 || 12;
    return `${h12}:${pad(mm)} ${hh < 12 ? 'ص' : 'م'}`;
  };

  let idx = 0;
  while (used < totalBudget - 15 && idx < queue.length) {
    const item = queue[idx++];
    const dur = Math.min(item.mins, totalBudget - used);
    if (dur < 15) break;
    blocks.push({
      slot: `${fmtClock(cursor)} – ${fmtClock(cursor + dur)}`,
      title: item.title,
      detail: item.detail,
      mins: dur,
      kind: item.kind
    });
    cursor += dur;
    used += dur;

    if (used + 10 < totalBudget && idx < queue.length) {
      blocks.push({
        slot: `${fmtClock(cursor)} – ${fmtClock(cursor + 10)}`,
        title: 'استراحة ذهنية بدون شاشات',
        detail: 'اشرب ماء وحرّك جسمك لتجديد التركيز',
        mins: 10,
        kind: 'break'
      });
      cursor += 10;
      used += 10;
    }
  }

  studyPlanSet(blocks);
  toast(`تم توزيع ${studyAvailHours} ساعات في جدول ذكي يناسب مهامك`, 'ok');
  drawView();
}

function studyClearDone() {
  const left = studyGet().filter((t) => !t.done);
  studySet(left);
  drawView();
}

VIEWS.student.study = () => {
  const s = stu(S.code!);
  const tasks = studyGet();
  const doneCount = tasks.filter((x) => x.done).length;
  const pct = tasks.length ? r0((doneCount / tasks.length) * 100) : 0;
  const stats = studyStatsGet();
  const rem = studyRemainingSec();
  const running = studyTimerEndAt > 0;
  if (running) ensureStudyTimerLoop();

  const r = 64;
  const circ = 2 * Math.PI * r;
  const ringRatio = studyTimerDurSec > 0 ? Math.max(0, Math.min(1, (studyTimerDurSec - rem) / studyTimerDurSec)) : 0;
  const ringOffset = circ * (1 - ringRatio);

  const activeTask = tasks.find((x) => x.id === studyActiveTaskId) || null;
  const pendingHw = s
    ? DB.homework.filter((h) => forGroup(h, s) && !DB.submissions.some((sb) => sb.hwId === h.id && sb.studentCode === s.code))
    : [];
  const pendingLecs = s
    ? studentLecturesSorted(s).filter((l) => !isLectureCompleted(getLectureProgress(l.id)))
    : [];

  const planBlocks = studyPlanGet();
  const firstName = (s?.name || 'بطل').split(/\s+/)[0];
  const pLabels: Record<StudyPriority, { t: string; cls: string }> = {
    urgent: { t: 'أولوية قصوى', cls: 'is-urgent' },
    normal: { t: 'عادي', cls: 'is-normal' },
    review: { t: 'مراجعة', cls: 'is-review' }
  };

  return `<div class="sn-study-studio">
    <section class="sn-st-hero">
      <div class="sn-st-hero-copy">
        <div class="sn-st-eyebrow">${ic('sparkles')}<span>استوديو تنظيم الوقت والمذاكرة الذكي</span></div>
        <h1>يومك المنظم يبدأ بخطوة يا ${esc(firstName)}</h1>
        <p>قسّم وقتك بجلسات تركيز، حوّل واجباتك ومحاضراتك إلى مهام واضحة، ودع الجدول الذكي ينسق ساعات يومك.</p>
      </div>
      <div class="sn-st-kpis">
        <div class="sn-st-kpi">
          <b>${stats.focusMins}<span>د</span></b>
          <small>تركيز اليوم</small>
        </div>
        <div class="sn-st-kpi">
          <b>${stats.sessions}</b>
          <small>جلسات مكتملة</small>
        </div>
        <div class="sn-st-kpi">
          <b>${pct}%</b>
          <small>إنجاز المهام (${doneCount}/${tasks.length})</small>
        </div>
      </div>
    </section>

    <div class="sn-st-grid">
      <section class="sn-st-card sn-st-timer-card">
        <div class="sn-st-card-head">
          <div class="sn-st-title">${ic('clock')} <span>مؤقت التركيز العميق</span></div>
          <span class="sn-st-mode-pill ${studyTimerMode === 'short' || studyTimerMode === 'long' ? 'is-rest' : 'is-focus'}">${
            studyTimerMode === 'focus'
              ? 'بومودورو 25د'
              : studyTimerMode === 'deep'
                ? 'تركيز عميق 45د'
                : studyTimerMode === 'short'
                  ? 'راحة قصيرة 5د'
                  : 'استراحة 15د'
          }</span>
        </div>

        <div class="sn-st-presets">
          <button type="button" class="sn-st-preset ${studyTimerMode === 'focus' ? 'on' : ''}" onclick="window.SN.studyTimerPreset('focus')">25د تركيز</button>
          <button type="button" class="sn-st-preset ${studyTimerMode === 'deep' ? 'on' : ''}" onclick="window.SN.studyTimerPreset('deep')">45د عميق</button>
          <button type="button" class="sn-st-preset ${studyTimerMode === 'short' ? 'on' : ''}" onclick="window.SN.studyTimerPreset('short')">5د راحة</button>
          <button type="button" class="sn-st-preset ${studyTimerMode === 'long' ? 'on' : ''}" onclick="window.SN.studyTimerPreset('long')">15د راحة</button>
        </div>

        <div class="sn-st-dial">
          <svg viewBox="0 0 156 156" class="sn-st-svg" aria-hidden="true">
            <defs>
              <linearGradient id="snStGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#38BDF8" />
                <stop offset="55%" stop-color="#2DD4BF" />
                <stop offset="100%" stop-color="#A78BFA" />
              </linearGradient>
            </defs>
            <circle cx="78" cy="78" r="${r}" class="sn-st-ring-bg" />
            <circle id="sn-st-ring" cx="78" cy="78" r="${r}" class="sn-st-ring-fg" style="stroke-dasharray:${circ};stroke-dashoffset:${ringOffset}" />
          </svg>
          <div class="sn-st-clock-inner">
            <div id="sn-st-clock" class="sn-st-clock" dir="ltr">${fmtSec(rem)}</div>
            <div class="sn-st-clock-sub">${activeTask ? esc(activeTask.text.slice(0, 32)) : running ? 'تركيز مستمر… أغلق المشتتات' : 'جاهز للبدء'}</div>
          </div>
        </div>

        <div class="sn-st-timer-actions">
          <button type="button" class="sn-st-btn-primary ${running ? 'is-pause' : ''}" onclick="window.SN.studyTimerToggle()">${ic(running ? 'pause' : 'play')} <span>${running ? 'إيقاف مؤقت' : 'ابدأ الجلسة'}</span></button>
          <button type="button" class="sn-st-btn-ghost" onclick="window.SN.studyTimerReset()" title="إعادة ضبط">${ic('refresh')} <span>إعادة</span></button>
        </div>
      </section>

      <section class="sn-st-card sn-st-tasks-card">
        <div class="sn-st-card-head">
          <div class="sn-st-title">${ic('target')} <span>خطة المهام اليومية</span></div>
          ${doneCount > 0 ? `<button type="button" class="sn-st-mini-link" onclick="window.SN.studyClearDone()">مسح المكتمل (${doneCount})</button>` : `<span class="sn-st-count-tag">${tasks.length} مهمة</span>`}
        </div>

        <div class="sn-st-progress-line"><i style="width:${pct}%"></i></div>

        <div class="sn-st-add-box">
          <input id="st-new" class="in" placeholder="أضف مهمة جديدة (مثال: حل 15 مسألة كيرشوف)..." onkeydown="if(event.key==='Enter')window.SN.studyAdd()" />
          <div class="sn-st-add-meta">
            <select id="st-prio" class="in sn-st-sel" aria-label="الأولوية">
              <option value="urgent">🔥 أولوية قصوى</option>
              <option value="normal" selected>📌 مهمة عادية</option>
              <option value="review">🔁 مراجعة</option>
            </select>
            <select id="st-mins" class="in sn-st-sel" aria-label="المدة المتوقعة">
              <option value="20">20 دقيقة</option>
              <option value="30" selected>30 دقيقة</option>
              <option value="45">45 دقيقة</option>
              <option value="60">60 دقيقة</option>
            </select>
            <button type="button" class="sn-st-btn-add" onclick="window.SN.studyAdd()">${ic('plus')} <span>إضافة</span></button>
          </div>
        </div>

        ${
          pendingHw.length || pendingLecs.length
            ? `<div class="sn-st-suggestions">
                <div class="sn-st-sug-lbl">${ic('layers')} <span>اقتراحات تلقائية من دروسك وواجباتك المتبقية (اضغط للإضافة):</span></div>
                <div class="sn-st-sug-chips">
                  ${pendingHw
                    .slice(0, 3)
                    .map(
                      (h) =>
                        `<button type="button" class="sn-st-sug-chip is-hw" onclick="window.SN.studyQuickAddReal('${jsArg('حل واجب: ' + h.title)}','urgent',35,'واجب')">+ واجب: ${esc(h.title)}</button>`
                    )
                    .join('')}
                  ${pendingLecs
                    .slice(0, 3)
                    .map(
                      (l) =>
                        `<button type="button" class="sn-st-sug-chip is-lec" onclick="window.SN.studyQuickAddReal('${jsArg('مذاكرة محاضرة: ' + l.title)}','normal',45,'محاضرة')">+ درس: ${esc(l.title)}</button>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }

        <div class="sn-st-task-list">
          ${
            tasks.length
              ? tasks
                  .map((x) => {
                    const pr = pLabels[x.priority || 'normal'];
                    const mins = x.mins || 30;
                    const isFocused = studyActiveTaskId === x.id;
                    return `<div class="sn-st-task ${x.done ? 'done' : ''} ${isFocused ? 'is-focused' : ''}">
                      <label class="sn-st-check">
                        <input type="checkbox" ${x.done ? 'checked' : ''} onchange="window.SN.studyToggle('${jsArg(x.id)}')" />
                        <span class="sn-st-box">${x.done ? ic('check') : ''}</span>
                      </label>
                      <div class="sn-st-task-body">
                        <div class="sn-st-task-txt">${esc(x.text)}</div>
                        <div class="sn-st-task-tags">
                          <span class="sn-st-pill ${pr.cls}">${pr.t}</span>
                          <span class="sn-st-pill is-time">${mins} د</span>
                          ${x.tag ? `<span class="sn-st-pill is-tag">${esc(x.tag)}</span>` : ''}
                        </div>
                      </div>
                      <div class="sn-st-task-acts">
                        ${!x.done ? `<button type="button" class="sn-st-focus-btn" onclick="window.SN.studyFocusTask('${jsArg(x.id)}')" title="تشغيل المؤقت لهذه المهمة">${ic('play')}<span>ركّز</span></button>` : ''}
                        <button type="button" class="sn-st-del-btn" onclick="window.SN.studyDel('${jsArg(x.id)}')" aria-label="حذف">${ic('trash')}</button>
                      </div>
                    </div>`;
                  })
                  .join('')
              : `<div class="sn-st-empty">${ic('target')}<span>لا توجد مهام بعد — أضف مهمتك الأولى أو اختر من واجباتك بالأعلى.</span></div>`
          }
        </div>
      </section>
    </div>

    <section class="sn-st-card sn-st-planner-card">
      <div class="sn-st-card-head">
        <div class="sn-st-title">${ic('cal')} <span>مولّد جدول المذاكرة الذكي لليوم</span></div>
        <button type="button" class="sn-st-chat-bridge" onclick="window.SN.go('bank')">${ic('book')} <span>بنك القوانين والمراجعة</span></button>
      </div>
      <div class="sn-st-planner-controls">
        <div class="sn-st-ctrl-group">
          <span>وقتك المتاح اليوم:</span>
          <div class="sn-st-seg">
            ${[2, 3, 4, 5, 6]
              .map(
                (h) =>
                  `<button type="button" class="${studyAvailHours === h ? 'on' : ''}" onclick="window.SN.studySetHours(${h})">${h} ساعات</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="sn-st-ctrl-group">
          <span>توقيت البداية:</span>
          <div class="sn-st-seg">
            <button type="button" class="${studyPeriod === 'morning' ? 'on' : ''}" onclick="window.SN.studySetPeriod('morning')">🌅 صباحًا</button>
            <button type="button" class="${studyPeriod === 'afternoon' ? 'on' : ''}" onclick="window.SN.studySetPeriod('afternoon')">☀️ عصرًا</button>
            <button type="button" class="${studyPeriod === 'evening' ? 'on' : ''}" onclick="window.SN.studySetPeriod('evening')">🌙 مساءً</button>
          </div>
        </div>
        <button type="button" class="sn-st-btn-plan" onclick="window.SN.studyGeneratePlan()">${ic('sparkles')} <span>وزّع وقتي الآن</span></button>
      </div>

      ${
        planBlocks.length
          ? `<div class="sn-st-timeline">
              ${planBlocks
                .map(
                  (b) => `<div class="sn-st-block is-${b.kind}">
                    <div class="sn-st-block-time" dir="ltr">${esc(b.slot)}</div>
                    <div class="sn-st-block-info">
                      <b>${esc(b.title)}</b>
                      <small>${esc(b.detail)} · ${b.mins} دقيقة</small>
                    </div>
                  </div>`
                )
                .join('')}
            </div>`
          : `<div class="sn-st-plan-hint">اختر عدد ساعاتك الفاضية واضغط <b>«وزّع وقتي الآن»</b> ليتم ترتيب مهامك وواجباتك تلقائيًا مع فواصل راحة صحية.</div>`
      }
    </section>
  </div>`;
};

function studyAdd() {
  const v = val('st-new');
  if (!v) return;
  const prRaw = (document.getElementById('st-prio') as HTMLSelectElement | null)?.value;
  const priority: StudyPriority = prRaw === 'urgent' || prRaw === 'review' ? prRaw : 'normal';
  const mins = Math.max(15, Math.min(90, Number((document.getElementById('st-mins') as HTMLSelectElement | null)?.value) || 30));
  const a = studyGet();
  a.unshift({ id: uid('t'), text: v.slice(0, 160), done: false, priority, mins });
  studySet(a);
  drawView();
}
function studyToggle(id: string) {
  const a = studyGet();
  const x = a.find((t) => t.id === id);
  if (x) x.done = !x.done;
  studySet(a);
  drawView();
}
function studyDel(id: string) {
  if (studyActiveTaskId === id) studyActiveTaskId = '';
  studySet(studyGet().filter((t) => t.id !== id));
  drawView();
}

/* ---------- Knowledge Bank (Laws, Summaries, 3D Flashcards & Mistake Notebook) ---------- */
const KC_STATE: {
  kind: 'all' | KnowledgeCardKind | 'mistakes';
  unit: string;
  q: string;
  flipped: Record<string, boolean>;
} = {
  kind: 'all',
  unit: '',
  q: '',
  flipped: {}
};

function kcMasteryKey(): string {
  return `sn_kc_mastery_${S.code || '0'}`;
}

function kcMasteryGet(): Record<string, 'known' | 'review'> {
  try {
    const raw = lsGet(kcMasteryKey());
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function kcMasteryToggle(cardId: string, state: 'known' | 'review') {
  const m = kcMasteryGet();
  if (m[cardId] === state) delete m[cardId];
  else m[cardId] = state;
  lsSet(kcMasteryKey(), JSON.stringify(m));
  drawView();
}

function kcFlip(cardId: string) {
  KC_STATE.flipped[cardId] = !KC_STATE.flipped[cardId];
  const el = document.querySelector<HTMLElement>(`[data-fc-id="${cardId}"]`);
  if (el) el.classList.toggle('is-flipped', !!KC_STATE.flipped[cardId]);
  else drawView();
}

function kcSetFilter(k: 'all' | KnowledgeCardKind | 'mistakes') {
  KC_STATE.kind = k;
  drawView();
}

function kcSetUnit(u: string) {
  KC_STATE.unit = u;
  drawView();
}

function kcSetQuery(q: string) {
  KC_STATE.q = q;
  const host = $('sn-kb-results');
  const s = stu(S.code!);
  if (!host || !s) return;
  host.innerHTML = renderStudentBankResultsHtml(s);
}

interface StudentMistakeEntry {
  examId: string;
  examTitle: string;
  subject: string;
  q: string;
  chosenText: string;
  correctText: string;
  explain: string;
}

function extractStudentMistakes(code: number): StudentMistakeEntry[] {
  const finished = DB.attempts
    .filter((a) => a.studentCode === code && !!a.finishedAt)
    .sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
  const seen = new Set<string>();
  const out: StudentMistakeEntry[] = [];
  for (const a of finished) {
    const ex = DB.exams.find((e) => e.id === a.examId);
    if (!ex || !ex.questions?.length) continue;
    ex.questions.forEach((qu, qi) => {
      const picked = a.answers?.[qi];
      if (picked === qu.answer) return;
      const key = `${ex.id}::${qi}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        examId: ex.id,
        examTitle: ex.title,
        subject: ex.subject || 'الفيزياء',
        q: qu.q,
        chosenText: typeof picked === 'number' && qu.choices[picked] !== undefined ? qu.choices[picked] : 'لم تُجب عن السؤال',
        correctText: qu.choices[qu.answer] ?? '—',
        explain: String(qu.explain || '').trim()
      });
    });
  }
  return out;
}

const kcKindLabel = (k: KnowledgeCardKind) =>
  k === 'flashcard' ? 'كارت مراجعة' : k === 'summary' ? 'ملخص' : 'قانون';

function renderStudentBankResultsHtml(s: StudentItem): string {
  const mastery = kcMasteryGet();
  const cards = (DB.knowledgeCards || []).filter((k) => forGroup(k, s));
  const mistakes = extractStudentMistakes(s.code);
  const q = KC_STATE.q.trim().toLowerCase();

  if (KC_STATE.kind === 'mistakes') {
    const mf = mistakes.filter((m) => !q || `${m.q} ${m.examTitle} ${m.correctText} ${m.explain}`.toLowerCase().includes(q));
    return mf.length
      ? `<div class="sn-kb-mistakes">${mf
          .map(
            (m) => `<article class="card sn-mistake-card">
              <div class="sn-kc-cap"><span>${esc(m.examTitle)}</span><span>·</span><span>${esc(m.subject)}</span></div>
              <h3 class="sn-kc-title">${esc(m.q)}</h3>
              <div class="sn-mistake-rows">
                <div class="sn-mistake-row is-wrong"><span>إجابتك</span><b>${esc(m.chosenText)}</b></div>
                <div class="sn-mistake-row is-right"><span>الإجابة الصحيحة</span><b>${esc(m.correctText)}</b></div>
              </div>
              ${m.explain ? `<div class="sn-mistake-exp">${ic('book')} <span>${esc(m.explain)}</span></div>` : ''}
            </article>`
          )
          .join('')}</div>`
      : `<div class="card">${empty('لا توجد أخطاء مسجلة في امتحاناتك — ممتاز!', 'check')}</div>`;
  }

  const filtered = cards.filter((c) => {
    if (KC_STATE.kind !== 'all' && c.kind !== KC_STATE.kind) return false;
    if (KC_STATE.unit && c.unit !== KC_STATE.unit) return false;
    if (q) {
      const hay = `${c.title} ${c.unit} ${c.formula} ${c.content}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const cardsHtml = filtered.length
    ? `<div class="sn-kb-grid">${filtered
        .map((c) => {
          if (c.kind === 'flashcard') {
            const flipped = !!KC_STATE.flipped[c.id];
            const ms = mastery[c.id] || '';
            return `<div class="sn-fc-scene">
              <div class="sn-fc-card ${flipped ? 'is-flipped' : ''}" data-fc-id="${jsArg(c.id)}">
                <div class="sn-fc-face is-front" onclick="window.SN.kcFlip('${jsArg(c.id)}')">
                  <div class="sn-kc-cap"><span>كارت مراجعة</span><span>·</span><span>${esc(c.unit)}</span>${ms === 'known' ? '<span>· متقن ✓</span>' : ms === 'review' ? '<span>· للمراجعة</span>' : ''}</div>
                  <h3 class="sn-fc-q">${esc(c.title)}</h3>
                  ${c.formula ? `<div class="sn-kc-formula" dir="ltr">${esc(c.formula)}</div>` : ''}
                  <span class="sn-fc-hint">${ic('flip')} اضغط لقلب الكارت ومعرفة الإجابة</span>
                </div>
                <div class="sn-fc-face is-back">
                  <div class="sn-fc-back-head" onclick="window.SN.kcFlip('${jsArg(c.id)}')">
                    <span>الإجابة والتفسير</span>
                    <small>${ic('flip')} قلب</small>
                  </div>
                  <p class="sn-fc-ans" onclick="window.SN.kcFlip('${jsArg(c.id)}')">${esc(c.content)}</p>
                  <div class="sn-fc-actions">
                    <button type="button" class="btn sm ${ms === 'known' ? 'green' : 'out'}" onclick="event.stopPropagation();window.SN.kcMastery('${jsArg(c.id)}','known')">${ic('check')} أتقنته</button>
                    <button type="button" class="btn sm ${ms === 'review' ? 'amber' : 'out'}" onclick="event.stopPropagation();window.SN.kcMastery('${jsArg(c.id)}','review')">${ic('refresh')} أحتاج مراجعة</button>
                  </div>
                </div>
              </div>
            </div>`;
          }
          return `<article class="card sn-kc-card">
            <div class="sn-kc-cap"><span>${kcKindLabel(c.kind)}</span><span>·</span><span>${esc(c.unit)}</span><span>·</span><span>${esc(c.subject)}</span></div>
            <h3 class="sn-kc-title">${esc(c.title)}</h3>
            ${c.formula ? `<div class="sn-kc-formula" dir="ltr">${esc(c.formula)}</div>` : ''}
            <p class="sn-kc-body">${esc(c.content)}</p>
          </article>`;
        })
        .join('')}</div>`
    : `<div class="card">${empty('لا توجد بطاقات مطابقة لبحثك حاليًا', 'book')}</div>`;

  const mistakePreview =
    KC_STATE.kind === 'all' && !KC_STATE.unit && !q && mistakes.length
      ? `<div class="card" style="margin-top:14px">
          <div class="row sp" style="margin-bottom:10px">
            <div class="card-h" style="margin:0">${ic('alertTriangle')} دفتر أخطائك من الامتحانات السابقة (${mistakes.length})</div>
            <button type="button" class="btn out sm" onclick="window.SN.kcSetFilter('mistakes')">مراجعة كل الأخطاء ${ic('chevL')}</button>
          </div>
          ${mistakes
            .slice(0, 3)
            .map(
              (m) => `<div class="list-i"><div class="m"><div class="t">${esc(m.q)}</div><div class="s">${esc(m.examTitle)} · الصحيح: <b>${esc(m.correctText)}</b></div></div></div>`
            )
            .join('')}
        </div>`
      : '';

  return cardsHtml + mistakePreview;
}

VIEWS.student.bank = () => {
  const s = stu(S.code!)!;
  const allCards = (DB.knowledgeCards || []).filter((k) => forGroup(k, s));
  const units = Array.from(new Set(allCards.map((c) => c.unit).filter(Boolean)));
  const fcList = allCards.filter((c) => c.kind === 'flashcard');
  const mastery = kcMasteryGet();
  const knownFc = fcList.filter((c) => mastery[c.id] === 'known').length;
  const mistakes = extractStudentMistakes(s.code);

  const tabs: { id: 'all' | KnowledgeCardKind | 'mistakes'; lbl: string }[] = [
    { id: 'all', lbl: `الكل (${allCards.length})` },
    { id: 'law', lbl: `القوانين (${allCards.filter((c) => c.kind === 'law').length})` },
    { id: 'summary', lbl: `الملخصات (${allCards.filter((c) => c.kind === 'summary').length})` },
    { id: 'flashcard', lbl: `كروت المراجعة (${fcList.length})` },
    { id: 'mistakes', lbl: `دفتر الأخطاء (${mistakes.length})` }
  ];

  return `<div class="sn-kb-hero">
    <div>
      <span class="sn-kb-kicker">${ic('book')} بنك القوانين والمراجعة التفاعلية</span>
      <h1>كل قوانين المنهج، الكروت السريعة، ودفتر أخطائك</h1>
      <p>راجع القوانين الرياضية، اقلب كروت الاختبار الذاتي، وتعلّم من أخطاء امتحاناتك السابقة بتركيز.</p>
    </div>
    <div class="sn-kb-kpis">
      <div class="sn-kb-kpi"><strong class="tabular-nums">${allCards.length}</strong><span>بطاقة علمية</span></div>
      <div class="sn-kb-kpi"><strong class="tabular-nums">${knownFc}/${fcList.length}</strong><span>كارت متقن</span></div>
      <div class="sn-kb-kpi"><strong class="tabular-nums">${mistakes.length}</strong><span>سؤال للمراجعة</span></div>
    </div>
  </div>
  <div class="sn-kb-filters">
    <div class="sn-kb-tabs">
      ${tabs.map((t) => `<button type="button" class="sn-kb-tab ${KC_STATE.kind === t.id ? 'on' : ''}" onclick="window.SN.kcSetFilter('${t.id}')">${esc(t.lbl)}</button>`).join('')}
    </div>
    <div class="sn-kb-inputs">
      ${
        KC_STATE.kind !== 'mistakes'
          ? `<select class="in" onchange="window.SN.kcSetUnit(this.value)">
              <option value="">كل الوحدات والفصول</option>
              ${units.map((u) => `<option value="${esc(u)}" ${KC_STATE.unit === u ? 'selected' : ''}>${esc(u)}</option>`).join('')}
            </select>`
          : ''
      }
      <input class="in" placeholder="ابحث في القوانين أو الأسئلة…" value="${esc(KC_STATE.q)}" oninput="window.SN.kcSetQuery(this.value)">
    </div>
  </div>
  <div id="sn-kb-results">${renderStudentBankResultsHtml(s)}</div>`;
};

VIEWS.staff.bank = () => {
  if (!can('lectures')) return VIEWS.staff.dash();
  const list = scopeLists(DB.knowledgeCards || []).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return `<div class="h1">${ic('book')} بنك القوانين والملخصات وكروت المراجعة <span class="sp"></span><button type="button" class="btn sm" onclick="window.SN.kcForm()">${ic('plus')} بطاقة جديدة</button></div>
  <p class="sub">أضف القوانين والملخصات وكروت المراجعة التفاعلية لتظهر فورًا لطلاب المجموعات المحددة.</p>
  ${
    list.length
      ? `<div class="sn-kb-grid">${list
          .map(
            (c) => `<article class="card sn-kc-card">
              <div class="row sp" style="gap:8px;margin-bottom:6px">
                <div class="sn-kc-cap" style="margin:0"><span>${kcKindLabel(c.kind)}</span><span>·</span><span>${esc(c.unit)}</span><span>·</span><span>${esc(gNames(c.groupIds))}</span></div>
                <div class="row" style="gap:4px">
                  <button type="button" class="btn out sm" onclick="window.SN.kcForm('${jsArg(c.id)}')" aria-label="تعديل">${ic('edit')}</button>
                  <button type="button" class="btn out sm" style="color:var(--red)" onclick="window.SN.kcDel('${jsArg(c.id)}')" aria-label="حذف">${ic('trash')}</button>
                </div>
              </div>
              <h3 class="sn-kc-title">${esc(c.title)}</h3>
              ${c.formula ? `<div class="sn-kc-formula" dir="ltr">${esc(c.formula)}</div>` : ''}
              <p class="sn-kc-body">${esc(c.content)}</p>
            </article>`
          )
          .join('')}</div>`
      : `<div class="card">${empty('لا توجد بطاقات مضافة بعد — أضف أول قانون أو كارت مراجعة', 'book')}</div>`
  }`;
};

function kcForm(id = '') {
  if (!can('lectures')) return;
  const c = id ? DB.knowledgeCards.find((x) => x.id === id) : null;
  const u = staffUser();
  openModal(
    c ? 'تعديل البطاقة العلمية' : 'إضافة قانون / ملخص / كارت مراجعة',
    `<div class="fr">
      <div class="fld"><label>نوع البطاقة</label>
        <select id="kc-k" class="in">
          <option value="law" ${!c || c.kind === 'law' ? 'selected' : ''}>قانون وعلاقة رياضية</option>
          <option value="summary" ${c?.kind === 'summary' ? 'selected' : ''}>ملخص درس وملاحظة هامة</option>
          <option value="flashcard" ${c?.kind === 'flashcard' ? 'selected' : ''}>كارت مراجعة (وجه سؤال / ظهر إجابة)</option>
        </select>
      </div>
      <div class="fld"><label>الفصل / الوحدة</label><input id="kc-u" class="in" placeholder="مثال: التيار الكهربي وقانون أوم" value="${esc(c ? c.unit : '')}"></div>
    </div>
    <div class="fr">
      <div class="fld"><label>العنوان / سؤال الكارت</label><input id="kc-t" class="in" placeholder="مثال: قانون أوم للدائرة المغلقة" value="${esc(c ? c.title : '')}"></div>
      <div class="fld"><label>المادة</label><input id="kc-s" class="in" value="${esc(c ? c.subject : u?.subject || 'الفيزياء')}"></div>
    </div>
    <div class="fld"><label>الصيغة الرياضية (اختياري — يُعرض LTR)</label><input id="kc-f" class="in" dir="ltr" placeholder="I = V_B / (R + r)" value="${esc(c ? c.formula : '')}"></div>
    <div class="fld"><label>الشرح / دلالات الرموز / إجابة الكارت</label><textarea id="kc-c" class="in" placeholder="اكتب الشرح أو الإجابة المختصرة للطالب…">${esc(c ? c.content : '')}</textarea></div>
    <div class="fld"><label>المجموعات المستهدفة (اتركها فارغة لكل المجموعات)</label>${targetGroups(c?.groupIds)}</div>
    <button type="button" class="btn full" onclick="window.SN.kcSave('${jsArg(id)}')">${ic('check')} حفظ البطاقة</button>`,
    true
  );
}

function kcSave(id: string) {
  if (!can('lectures')) return;
  const title = val('kc-t');
  const content = val('kc-c');
  if (!title) return toast('اكتب عنوان البطاقة أو السؤال', 'err');
  if (!content) return toast('اكتب الشرح أو الإجابة', 'err');
  const kRaw = val('kc-k');
  const kind: KnowledgeCardKind = kRaw === 'summary' || kRaw === 'flashcard' ? kRaw : 'law';
  const d = {
    title,
    unit: val('kc-u') || 'عام',
    subject: val('kc-s') || 'الفيزياء',
    kind,
    formula: val('kc-f'),
    content,
    groupIds: checked('tg')
  };
  if (id) {
    const target = DB.knowledgeCards.find((x) => x.id === id);
    if (target) Object.assign(target, d);
  } else {
    DB.knowledgeCards.unshift({
      id: uid('kc'),
      ...d,
      createdBy: S.code || 'owner',
      createdAt: todayISO()
    });
  }
  logAct((id ? 'تعديل بطاقة في بنك القوانين: ' : 'إضافة بطاقة في بنك القوانين: ') + title);
  save();
  closeModal();
  refresh();
  toast('تم حفظ البطاقة في بنك القوانين ✓', 'ok');
}

function kcDel(id: string) {
  if (!can('lectures')) return;
  const target = DB.knowledgeCards.find((x) => x.id === id);
  if (!target) return;
  ask(`حذف «${esc(target.title)}» من بنك القوانين؟`, () => {
    DB.knowledgeCards = DB.knowledgeCards.filter((x) => x.id !== id);
    logAct('حذف بطاقة من بنك القوانين: ' + target.title);
    save();
    refresh();
    toast('تم الحذف', 'ok');
  });
}

/* ---------- Doctor: Timed Polls Management ---------- */
VIEWS.staff.polls = () => {
  if (S.role !== 'owner') return VIEWS.staff.dash();
  const list = [...(DB.polls || [])].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const now = Date.now();
  return `<div class="h1">${ic('barChart')} الاستطلاعات المؤقتة للطلاب <span class="sp"></span><button type="button" class="btn sm" onclick="window.SN.pollForm()">${ic('plus')} استطلاع جديد</button></div>
  <p class="sub">أنشئ استطلاع رأي بمدة زمنية محددة ليظهر فورًا أعلى رئيسية الطلاب مع عداد تنازلي حي.</p>
  ${
    list.length
      ? list
          .map((p) => {
            const active = Date.parse(p.expiresAt) > now;
            const total = Object.keys(p.votes || {}).length;
            return `<section class="card sn-poll-admin-card">
              <div class="row sp" style="margin-bottom:8px;gap:8px;flex-wrap:wrap">
                <div>
                  <div class="sn-kc-cap" style="margin:0 0 4px"><span>${esc(gNames(p.groupIds))}</span><span>·</span><span class="tabular-nums">${total} تصويت</span></div>
                  <h3 style="margin:0;color:var(--ink);font-size:1rem">${esc(p.question)}</h3>
                </div>
                <div class="row" style="gap:6px">
                  ${
                    active
                      ? `<span class="sn-poll-timer tabular-nums" data-poll-countdown data-expires="${esc(p.expiresAt)}">${formatCountdownMs(Date.parse(p.expiresAt) - now)}</span>
                         <button type="button" class="btn out sm" onclick="window.SN.pollClose('${jsArg(p.id)}')">إنهاء الآن</button>`
                      : badge('منتهي', 'gray')
                  }
                  <button type="button" class="btn out sm" style="color:var(--red)" onclick="window.SN.pollDel('${jsArg(p.id)}')" aria-label="حذف الاستطلاع">${ic('trash')}</button>
                </div>
              </div>
              <div class="sn-poll-opts">
                ${p.options
                  .map((o) => {
                    const cnt = Object.values(p.votes || {}).filter((v) => v === o.id).length;
                    const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
                    return `<div class="sn-poll-opt is-readonly">
                      <span class="sn-poll-bar" style="width:${pct}%"></span>
                      <span class="sn-poll-opt-inner">
                        <span>${esc(o.text)}</span>
                        <span class="sn-poll-opt-stat tabular-nums">${pct}% <small>(${cnt})</small></span>
                      </span>
                    </div>`;
                  })
                  .join('')}
              </div>
            </section>`;
          })
          .join('')
      : `<div class="card">${empty('لا توجد استطلاعات بعد — أنشئ أول استطلاع مؤقت', 'barChart')}</div>`
  }`;
};

function pollForm() {
  if (S.role !== 'owner') return;
  openModal(
    'إنشاء استطلاع رأي مؤقت',
    `<div class="fld"><label>سؤال الاستطلاع</label><input id="pl-q" class="in" placeholder="مثال: ما أفضل موعد لمراجعة الفصل الأول المباشرة؟"></div>
    <div class="fld">
      <div class="row sp" style="margin-bottom:6px">
        <label style="margin:0">الخيارات (من 2 إلى 6 خيارات)</label>
        <button type="button" class="btn out sm" onclick="window.SN.pollAddOpt()">${ic('plus')} خيار إضافي</button>
      </div>
      <div id="pl-opts" style="display:grid;gap:8px">
        <input class="in pl-opt-in" placeholder="الخيار 1">
        <input class="in pl-opt-in" placeholder="الخيار 2">
        <input class="in pl-opt-in" placeholder="الخيار 3 (اختياري)">
      </div>
    </div>
    <div class="fld">
      <label>مدة ظهور الاستطلاع</label>
      <select id="pl-hrs" class="in">
        <option value="2">ساعتان (2 ساعة)</option>
        <option value="6">6 ساعات</option>
        <option value="12">12 ساعة</option>
        <option value="24" selected>يوم كامل (24 ساعة)</option>
        <option value="48">يومان (48 ساعة)</option>
        <option value="168">أسبوع كامل (7 أيام)</option>
      </select>
    </div>
    <div class="fld"><label>المجموعات المستهدفة (اتركها فارغة لكل المجموعات)</label>${targetGroups([])}</div>
    <button type="button" class="btn full" onclick="window.SN.pollSave()">${ic('send')} نشر الاستطلاع المؤقت</button>`,
    true
  );
}

function pollAddOpt() {
  const host = $('pl-opts');
  if (!host) return;
  const count = host.querySelectorAll('.pl-opt-in').length;
  if (count >= 6) return toast('الحد الأقصى 6 خيارات', 'err');
  const inp = document.createElement('input');
  inp.className = 'in pl-opt-in';
  inp.placeholder = `الخيار ${count + 1}`;
  host.appendChild(inp);
}

function pollSave() {
  if (S.role !== 'owner') return;
  const question = val('pl-q');
  const opts = Array.from(document.querySelectorAll<HTMLInputElement>('.pl-opt-in'))
    .map((i) => i.value.trim())
    .filter(Boolean)
    .slice(0, 6);
  if (!question) return toast('اكتب سؤال الاستطلاع', 'err');
  if (opts.length < 2) return toast('أدخل خيارين على الأقل', 'err');
  const hours = Math.max(1, Math.min(720, Number(val('pl-hrs')) || 24));
  const now = Date.now();
  const poll: PollItem = {
    id: uid('pl'),
    question,
    options: opts.map((text, idx) => ({ id: 'o' + (idx + 1), text })),
    groupIds: checked('tg'),
    votes: {},
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + hours * 3600000).toISOString(),
    createdBy: S.code || 'owner'
  };
  DB.polls.unshift(poll);
  logAct('نشر استطلاع رأي مؤقت: ' + question);
  save();
  closeModal();
  refresh();
  toast('تم نشر الاستطلاع المؤقت في واجهة الطلاب ✓', 'ok');
}

function pollClose(id: string) {
  if (S.role !== 'owner') return;
  const p = DB.polls.find((x) => x.id === id);
  if (!p) return;
  p.expiresAt = new Date(Date.now() - 1000).toISOString();
  logAct('إنهاء الاستطلاع: ' + p.question);
  save();
  refresh();
  toast('تم إنهاء الاستطلاع', 'ok');
}

function pollDel(id: string) {
  if (S.role !== 'owner') return;
  const p = DB.polls.find((x) => x.id === id);
  if (!p) return;
  ask(`حذف الاستطلاع «${esc(p.question)}»؟`, () => {
    DB.polls = DB.polls.filter((x) => x.id !== id);
    logAct('حذف استطلاع: ' + p.question);
    save();
    refresh();
    toast('تم الحذف', 'ok');
  });
}

function supportView() {
  const w = DB.settings.supportWa;
  const s = stu(S.code!)!;
  const wa = w ? waLink(w, 'مرحبًا، أنا ' + (S.role === 'parent' ? 'ولي أمر ' : '') + s.name + ' (كود ' + s.code + ') وأحتاج مساعدة.') : '';
  const links = (DB.settings.supportLinks || []).filter((x) => safeLinkUrl(x.url));
  const hasWaInLinks = links.some((x) => detectLinkMeta(x.url).kind === 'whatsapp');

  const cardsHtml = links
    .map((item) => {
      const meta = detectLinkMeta(item.url);
      if (!meta.url) return '';
      const title = item.label || meta.platform;
      return `<a class="sn-in-support-card" href="${esc(meta.url)}" target="_blank" rel="noopener noreferrer">
        <span class="sn-in-support-ico" style="color:${meta.color};background:${meta.bg};border-color:${meta.color}40">${ic(meta.icon)}</span>
        <span class="sn-in-support-meta">
          <b>${esc(title)}</b>
          <small>${esc(meta.platform)}</small>
        </span>
      </a>`;
    })
    .filter(Boolean)
    .join('');

  return `<div class="card" style="text-align:center;padding:34px 20px">
    <div style="color:var(--teal)">${ic('headset').replace('class="ic "', 'class="ic" style="width:42px;height:42px"')}</div>
    <h2 style="margin:8px 0;color:var(--ink)">الدعم والتواصل — Super Nova</h2>
    <p class="sub" style="margin:0 0 18px">${esc(DB.settings.supportText)}</p>
    ${cardsHtml ? `<div class="sn-in-support-grid">${cardsHtml}</div>` : ''}
    ${wa && !hasWaInLinks ? `<div style="margin-top:14px"><a class="btn green" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">${ic('whatsapp')} تواصل مع الدعم على واتساب</a></div>` : ''}
    ${wa && hasWaInLinks ? `<div style="margin-top:14px"><a class="btn green" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">${ic('whatsapp')} إرسال رسالة سريعة بكودك على واتساب</a></div>` : ''}
    ${!wa && !cardsHtml ? '<div class="note">لم يضف الدكتور روابط تواصل بعد.</div>' : ''}
    ${S.role === 'student' ? `<div style="margin-top:16px"><button class="btn out sm" onclick="window.SN.go('bank')">${ic('book')} تصفح بنك القوانين والمراجعة</button></div>` : ''}
  </div>`;
}
VIEWS.student.support = VIEWS.parent.support = supportView;

/* =====================================================================
   PARENT PORTAL (Comprehensive Insights, Financial Ledger & Direct Messaging)
   ===================================================================== */
function parentAcademicMonths(s: StudentItem): { ym: string; label: string; paid: boolean; fee: number }[] {
  const g = grp(s.groupId);
  const fee = g?.fee || 0;
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const curYm = `${curY}-${pad(curM)}`;
  const startY = curM >= 9 ? curY : curY - 1;
  const months: string[] = [];
  for (let m = 9; m <= 12; m++) {
    const ym = `${startY}-${pad(m)}`;
    if (ym <= curYm) months.push(ym);
  }
  if (curM < 9) {
    for (let m = 1; m <= curM; m++) {
      months.push(`${curY}-${pad(m)}`);
    }
  }
  Object.keys(s.payments || {}).forEach((ym) => {
    if (/^\d{4}-\d{2}$/.test(ym) && !months.includes(ym)) months.push(ym);
  });
  months.sort();
  return months.map((ym) => {
    const [yy, mm] = ym.split('-').map(Number);
    const label = new Date(yy, (mm || 1) - 1, 1).toLocaleDateString('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
    return { ym, label, paid: !!(s.payments && s.payments[ym]), fee };
  });
}

function parentInsights(s: StudentItem) {
  const st = allStats()[s.code];
  const g = grp(s.groupId);
  const att = attSummary(s.code);
  const alerts: { tone: 'red' | 'orange' | 'teal'; title: string; detail: string }[] = [];
  if (st.overall !== null && st.overall < 60) {
    alerts.push({ tone: 'red', title: 'تنبيه انخفاض المستوى العام', detail: `النسبة العامة حاليًا ${pctTxt(st.overall)} وتحتاج متابعة منتظمة.` });
  }
  if (att.a >= 2) {
    alerts.push({ tone: 'orange', title: 'تنبيه تكرار الغياب', detail: `سُجِّل ${att.a} غياب للطالب — نرجو الحرص على الانتظام.` });
  }
  if (!paidNow(s) && g && g.fee > 0) {
    alerts.push({ tone: 'orange', title: `مصروفات ${monthName()} غير مسددة`, detail: `قيمة اشتراك المجموعة ${g.fee} جنيه.` });
  }

  const lecs = DB.lectures.filter((l) => forGroup(l, s));
  const vpMap = (DB.videoProgress || {})[String(s.code)] || {};
  const watchedLecs = lecs.filter((l) => {
    const vp = vpMap[l.id];
    return vp && (vp.time >= 10 || isLectureCompleted(vp));
  }).length;

  const hws = DB.homework.filter((h) => forGroup(h, s));
  const doneHws = hws.filter((h) => !!subOf(h.id, s.code)).length;

  const ledger = parentAcademicMonths(s);
  const paidCount = ledger.filter((r) => r.paid).length;
  const dueCount = ledger.length - paidCount;

  return {
    alerts,
    lecsTotal: lecs.length,
    watchedLecs,
    hwsTotal: hws.length,
    doneHws,
    ledger,
    paidCount,
    dueCount,
    fee: g?.fee || 0
  };
}

async function sendParentMsg(studentCode: number) {
  if (S.role !== 'parent') return;
  const inp = $('pm-in') as HTMLInputElement | null;
  const text = String(inp?.value || '').trim();
  if (!text) return toast('اكتب رسالتك للدكتور أولًا', 'err');
  const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/parent-messages', {
    method: 'POST',
    body: JSON.stringify({ studentCode, text })
  });
  if (!res.ok || !res.data?.db) {
    toast(res.data?.error || 'تعذر إرسال الرسالة الآن', 'err');
    return;
  }
  setDB(normalize(res.data.db));
  if (inp) inp.value = '';
  drawView();
  toast('تم إرسال رسالتك للدكتور ✓', 'ok');
}

function printParentReport() {
  document.body.classList.add('sn-printing-report');
  const cleanup = () => document.body.classList.remove('sn-printing-report');
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  window.setTimeout(cleanup, 1200);
}

VIEWS.parent.summary = () => {
  const s = stu(S.code!)!;
  const g = grp(s.groupId);
  const r = weekReport(s.code, weekStart(new Date()));
  const st = r.st;
  const lv = r.lv;
  const rg = rankGap(s.code);
  const ins = parentInsights(s);
  const msgs = (DB.parentMessages || [])
    .filter((m) => m.studentCode === s.code)
    .sort((a, b) => (a.at < b.at ? -1 : 1));
  const lecPct = ins.lecsTotal ? Math.round((ins.watchedLecs / ins.lecsTotal) * 100) : 0;
  const hwPct = ins.hwsTotal ? Math.round((ins.doneHws / ins.hwsTotal) * 100) : 0;

  return (
    roleBanner() +
    `<div id="sn-push-optin-host" class="no-print">${renderPushOptInBanner()}</div>` +
    `<div class="quick-dock no-print">
      <button class="quick-tile" onclick="window.SN.go('grades')"><span class="qt-ic">${ic('edit')}</span><div><b>الدرجات والترتيب</b><small>كشف الدرجات الكامل</small></div></button>
      <button class="quick-tile green" onclick="window.SN.go('attendance')"><span class="qt-ic">${ic('check')}</span><div><b>سجل الحضور</b><small>الحضور والتأخير والغياب</small></div></button>
      <button class="quick-tile amber" onclick="window.SN.openHonorRollModal()"><span class="qt-ic">${ic('trophy')}</span><div><b>لوحة الشرف (أول 10)</b><small>${st.rankGrade ? `على ${esc(g?.grade || 'الصف')}: #${st.rankGrade}` : 'المجموعة والصف'}</small></div></button>
      <button class="quick-tile blue" onclick="window.SN.go('notes')"><span class="qt-ic">${ic('bell')}</span><div><b>التنبيهات والتقارير</b><small>رسائل وتقارير الحصص</small></div></button>
    </div>` +
    `<div class="card sn-par-hero"><div class="row sp"><div><div class="h1" style="margin:0 0 2px">${esc(s.name)}</div><div class="sub" style="margin:0">${esc(g ? grpLabel(g) + ' — ' + grpWhen(g) : '')}</div></div>
    <div style="text-align:center"><div class="sub" style="margin:0">مستوى الطالب</div><div class="lvl" style="justify-content:center"><span class="big">${esc(lv.k)}</span></div></div></div><p style="margin-top:10px">${esc(lv.t)}</p></div>` +
    (ins.alerts.length
      ? `<div class="sn-par-alerts">${ins.alerts
          .map(
            (a) => `<div class="sn-par-alert is-${a.tone}">${ic('alertTriangle')}<div><b>${esc(a.title)}</b><span>${esc(a.detail)}</span></div></div>`
          )
          .join('')}</div>`
      : `<div class="note ok" style="margin-bottom:14px">${ic('check')}<span>الحالة العامة مطمئنة — لا توجد إنذارات غياب أو تراجع مستوى حاليًا.</span></div>`) +
    `<div class="g4" style="margin-bottom:14px">${statI('award', 'النسبة العامة', pctTxt(st.overall), lv.k, 'teal')}${statI('trophy', 'ترتيبه في المجموعة', st.rankGrp ? '#' + st.rankGrp + ' من ' + st.nGrp : '—', rg && !rg.top ? 'متبقي ' + rg.gap.toFixed(1) + '% للمركز الأعلى' : 'في صدارة المجموعة', 'yel')}${statI('layers', `ترتيبه على ${g?.grade || 'الصف'}`, st.rankGrade ? '#' + st.rankGrade + ' من ' + st.nGrade : '—', 'جميع المجموعات', '')}${statI('check', 'حضور هذا الأسبوع', r.att.length ? r.pres + ' / ' + r.att.length : '—', 'حصص الأسبوع الحالي', 'green')}</div>` +
    `<div class="card" style="margin-bottom:14px">
      <div class="card-h">${ic('target')} متابعة التزام الطالب بالمنصة</div>
      <div class="g2">
        <div class="sn-par-prog-box">
          <div class="row sp"><b>مشاهدة المحاضرات</b><span class="tabular-nums">${ins.watchedLecs} / ${ins.lecsTotal} (${lecPct}%)</span></div>
          ${bar(lecPct, 'teal')}
        </div>
        <div class="sn-par-prog-box">
          <div class="row sp"><b>تسليم الواجبات</b><span class="tabular-nums">${ins.doneHws} / ${ins.hwsTotal} (${hwPct}%)</span></div>
          ${bar(hwPct, 'green')}
        </div>
      </div>
    </div>` +
    `<div class="g2"><div class="card"><div class="card-h">${ic('qr')} حضور الأسبوع (${fmtDs(r.from)} – ${fmtDs(r.to)})</div>${r.att.length ? r.att.map((a) => `<div class="list-i"><div class="m"><div class="t">${fmtD(a.date)}</div><div class="s">${a.status === 'absent' ? 'لم يحضر' : 'وصل ' + fmtT(a.time)}</div></div>${stBadge(a)}</div>`).join('') : empty('لا توجد حصص هذا الأسبوع', 'qr')}</div>
     <div class="card"><div class="card-h">${ic('edit')} درجات الأسبوع</div>${r.gr.length ? r.gr.map((x) => `<div class="list-i"><div class="m"><div class="t">${esc(x.title)}</div><div class="s">${esc(x.subject || '')}</div></div><b class="tabular-nums">${x.score}/${x.max}</b></div>`).join('') : empty('لا توجد درجات هذا الأسبوع', 'edit')}</div></div>` +
    `<div class="card sn-par-ledger" style="margin-top:14px">
      <div class="row sp" style="margin-bottom:10px;flex-wrap:wrap;gap:8px">
        <div class="card-h" style="margin:0">${ic('wallet')} كشف حساب المصروفات الشهرية</div>
        <div class="sn-par-ledger-totals tabular-nums">
          <span>مدفوع: <b>${ins.paidCount} شهر</b>${ins.fee > 0 ? ` (${ins.paidCount * ins.fee} ج)` : ''}</span>
          <span>·</span>
          <span>متبقي: <b style="color:${ins.dueCount ? 'var(--red)' : 'var(--green)'}">${ins.dueCount} شهر</b>${ins.fee > 0 ? ` (${ins.dueCount * ins.fee} ج)` : ''}</span>
        </div>
      </div>
      <div class="tw"><table><thead><tr><th>الشهر</th><th>القيمة</th><th>الحالة</th></tr></thead><tbody>
        ${ins.ledger
          .map(
            (row) => `<tr><td>${esc(row.label)}</td><td class="tabular-nums">${row.fee > 0 ? row.fee + ' جنيه' : '—'}</td><td>${badge(row.paid ? 'مدفوع ✓' : 'غير مدفوع', row.paid ? 'green' : 'red')}</td></tr>`
          )
          .join('')}
      </tbody></table></div>
    </div>` +
    `<div class="card no-print" style="margin-top:14px">
      <div class="card-h">${ic('chat')} التواصل المباشر مع الدكتور</div>
      <div class="sn-msg-thread">
        ${
          msgs.length
            ? msgs
                .map(
                  (m) => `<div class="sn-msg-bubble ${m.sender === 'parent' ? 'is-me' : 'is-doc'}">
                    <div class="sn-msg-who">${esc(m.sender === 'doctor' ? 'د. ' + m.senderName : 'ولي الأمر')} · <small>${formatAlertTime(m.at)}</small></div>
                    <div class="sn-msg-body">${esc(m.text)}</div>
                  </div>`
                )
                .join('')
            : `<div class="sub" style="margin:6px 0">أرسل استفسارًا أو ملاحظة للدكتور سيد مجدي وستظهر لك إجابته هنا مباشرة.</div>`
        }
      </div>
      <div class="sn-msg-form">
        <input id="pm-in" class="in" placeholder="اكتب رسالتك للدكتور هنا…" onkeydown="if(event.key==='Enter')window.SN.sendParentMsg(${s.code})">
        <button type="button" class="btn sm" onclick="window.SN.sendParentMsg(${s.code})">${ic('send')} إرسال</button>
      </div>
    </div>` +
    `<div class="row no-print" style="margin-top:12px">
      <button class="btn out sm" onclick="window.SN.copyWeek(${s.code})">${ic('copy')} نسخ نص التقرير</button>
      <button class="btn out sm" onclick="window.SN.printParentReport()">${ic('print')} طباعة التقرير</button>
      <button class="btn teal sm" onclick="window.SN.openHonorRollModal()">${ic('trophy')} لوحة الشرف (أول 10)</button>
    </div>`
  );
};

VIEWS.parent.grades = () => {
  const s = stu(S.code!)!;
  const g = grp(s.groupId);
  const l = DB.grades.filter((x) => x.studentCode === s.code).sort((a, b) => (a.date < b.date ? 1 : -1));
  const st = allStats()[s.code];
  return `<div class="h1">${ic('edit')} درجات ${esc(short(s.name))} <span class="sp"></span><button class="btn teal sm" onclick="window.SN.openHonorRollModal()">${ic('trophy')} لوحة الشرف (أول 10)</button></div><div class="g3" style="margin-bottom:14px"><div class="stat"><div class="n">${pctTxt(st.pct)}</div><div class="l">متوسط الدرجات</div></div><div class="stat"><div class="n">${st.rankGrade ? '#' + st.rankGrade + ' من ' + st.nGrade : '—'}</div><div class="l">الترتيب على ${esc(g?.grade || 'الصف')}</div></div><div class="stat"><div class="n">${st.rankGrp ? '#' + st.rankGrp + ' من ' + st.nGrp : '—'}</div><div class="l">الترتيب في المجموعة</div></div></div>${gradeRows(l)}`;
};

VIEWS.parent.attendance = () => {
  const s = stu(S.code!)!;
  const m = attSummary(s.code);
  const st = allStats()[s.code];
  return `<div class="h1">${ic('check')} حضور ${esc(short(s.name))}</div><div class="g4" style="margin-bottom:14px"><div class="stat"><div class="n">${m.p}</div><div class="l">حاضر</div></div><div class="stat"><div class="n">${m.l}</div><div class="l">متأخر</div></div><div class="stat"><div class="n">${m.a}</div><div class="l">غائب</div></div><div class="stat"><div class="n">${pctTxt(st.att)}</div><div class="l">نسبة الحضور</div></div></div><div class="card">${attList(s.code)}</div>`;
};

VIEWS.parent.notes = () => {
  const l = DB.notes.filter((n) => n.studentCode === Number(S.code)).sort((a, b) => (a.at < b.at ? 1 : -1));
  return `<div class="h1">${ic('bell')} التنبيهات والتقارير</div>` + (l.length ? l.map((n) => `<div class="card"><div class="row sp"><div class="card-h" style="margin:0">${ic(n.kind === 'weekly' ? 'file' : n.kind === 'absent' ? 'x' : 'bell')} ${esc(n.title)}</div><span class="sub" style="margin:0">${new Date(n.at).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' })}</span></div><p style="white-space:pre-wrap;margin-top:8px;font-size:.9rem">${esc(n.text)}</p></div>`).join('') : empty('لا توجد تنبيهات', 'bell'));
};

/* =====================================================================
   STAFF PORTAL (Dr. Sayed Magdy & Supervisors)
   ===================================================================== */
const inScopeStudent = (code: number) => myStudents().some((s) => s.code === Number(code));
const sessCounts = (sess: SessionItem) => {
  const st = DB.students.filter((s) => s.groupId === sess.groupId);
  const rs = DB.attendance.filter((a) => a.sessionId === sess.id);
  return { total: st.length, p: rs.filter((a) => a.status === 'present').length, l: rs.filter((a) => a.status === 'late').length, a: rs.filter((a) => a.status === 'absent').length };
};
const newCode6 = () => {
  let c: string;
  do {
    c = String(100000 + Math.floor(Math.random() * 900000));
  } while (DB.sessions.some((s) => s.open && s.code6 === c));
  return c;
};

VIEWS.staff.dash = () => {
  const gs = myGroups();
  const st = myStudents();
  const dn = DAYS[new Date().getDay()];
  const tg = gs.filter((g) => gDays(g).includes(dn));
  const unpaid = st.filter((s) => !paidNow(s)).length;
  const pendingTransfers = can('groups') ? (DB.transferRequests || []).filter((t) => t.status === 'pending').length : 0;
  const unreadMsgs = can('reports') ? (DB.parentMessages || []).filter((m) => m.sender === 'parent' && !m.readByStaff).length : 0;
  const ids = st.map((s) => s.code);
  const recent = DB.attendance
    .filter((a) => ids.includes(a.studentCode) && a.status !== 'absent')
    .sort((a, b) => (a.date + a.time < b.date + b.time ? 1 : -1))
    .slice(0, 6);
  const subs = DB.submissions
    .filter((x) => ids.includes(x.studentCode))
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 4);
  const q: string[] = [];
  if (can('students') || can('register') || can('attendance') || can('fees') || can('grades') || can('reports')) {
    q.push(`<button class="btn" onclick="window.SN.go('scanner')">${ic('barcode')} قارئ الكود الخطي (بيانات الطالب)</button>`);
  }
  if (can('register')) q.push(`<button class="btn out" onclick="window.SN.go('students');setTimeout(()=>window.SN.stuForm(),50)">${ic('plus')} إضافة طالب</button>`);
  if (can('attendance')) q.push(`<button class="btn teal" onclick="window.SN.go('attendance')">${ic('qr')} الحضور و QR</button>`);
  if (can('grades')) q.push(`<button class="btn out" onclick="window.SN.go('grades')">${ic('edit')} رصد درجات</button>`);
  if (can('lectures')) q.push(`<button class="btn out" onclick="window.SN.go('lectures');setTimeout(()=>window.SN.lecForm(),50)">${ic('video')} إضافة محاضرة</button>`);
  if (can('lectures')) q.push(`<button class="btn out" onclick="window.SN.go('bank');setTimeout(()=>window.SN.kcForm(),50)">${ic('book')} بطاقة لقانون/ملخص</button>`);
  if (S.role === 'owner') q.push(`<button class="btn out" onclick="window.SN.go('polls');setTimeout(()=>window.SN.pollForm(),50)">${ic('barChart')} استطلاع مؤقت</button>`);
  if (can('homework')) q.push(`<button class="btn out" onclick="window.SN.go('homework');setTimeout(()=>window.SN.hwAdmForm(),50)">${ic('clip')} إضافة واجب</button>`);
  if (can('exams')) q.push(`<button class="btn out" onclick="window.SN.go('exams');setTimeout(()=>window.SN.examForm(),50)">${ic('file')} إنشاء امتحان</button>`);

  const inboxNotes =
    pendingTransfers || unreadMsgs
      ? `<div class="g2" style="margin-bottom:14px">
          ${
            pendingTransfers
              ? `<div class="note blue" style="margin:0;justify-content:space-between">${ic('swap')}<span>يوجد <b>${pendingTransfers}</b> طلب نقل مجموعة بانتظار المراجعة.</span><button class="btn sm" onclick="window.SN.go('groups')">مراجعة الطلبات</button></div>`
              : ''
          }
          ${
            unreadMsgs
              ? `<div class="note ok" style="margin:0;justify-content:space-between">${ic('chat')}<span>يوجد <b>${unreadMsgs}</b> رسالة جديدة من أولياء الأمور.</span><button class="btn teal sm" onclick="window.SN.go('reports')">الرد الآن</button></div>`
              : ''
          }
        </div>`
      : '';

  return (
    roleBanner() +
    `<div id="sn-push-optin-host">${renderPushOptInBanner()}</div>` +
    `<div id="sn-staff-alerts-host" style="margin-top:12px">${renderStaffExamAlertsBanner(true)}</div>` +
    `<div class="g4" style="margin:14px 0">${statI('users', 'عدد الطلاب', st.length, 'إجمالي المسجلين', 'teal')}${statI('layers', 'المجموعات', gs.length, 'المراحل والمواعيد', 'green')}${statI('wallet', 'مصروفات ' + monthName(), unpaid, 'طلاب لم يسددوا', 'red')}${statI('cal', 'حصص اليوم (' + dn + ')', tg.length, 'مجموعات اليوم', 'yel')}</div>` +
    inboxNotes +
    (q.length ? `<div class="card"><div class="card-h">${ic('sparkles')} إجراءات سريعة</div><div class="row">${q.join('')}</div></div>` : '') +
    `<div class="g2"><div class="card"><div class="card-h">${ic('cal')} حصص اليوم</div>${
      tg.length
        ? tg
            .map((g) => {
              const op = DB.sessions.find((s) => s.open && s.groupId === g.id);
              return `<div class="list-i"><div class="m"><div class="t">${esc(g.name)} — ${esc(g.grade)} ${esc(g.track)}</div><div class="s">${g.time ? fmtT(g.time) + ' · ' : ''}${DB.students.filter((s) => s.groupId === g.id).length} طالب</div></div>${op ? badge('الحصة مفتوحة', 'green') : ''}${can('attendance') ? `<button class="btn sm ${op ? 'out' : ''}" onclick="window.SN.setATGid('${g.id}');window.SN.go('attendance')">${op ? 'عرض' : 'بدء'}</button>` : ''}</div>`;
            })
            .join('')
        : empty('لا توجد مجموعات لها حصة اليوم', 'cal')
    }</div>
     <div class="card"><div class="card-h">${ic('check')} آخر تسجيلات الحضور</div>${recent.length ? recent.map((a) => `<div class="list-i"><div class="m"><div class="t">${esc(short(stu(a.studentCode)?.name || 'طالب محذوف'))}</div><div class="s">${fmtDs(a.date)} ${a.time ? fmtT(a.time) : ''}</div></div>${stBadge(a)}</div>`).join('') : empty('لا يوجد حضور بعد', 'qr')}</div></div>` +
    (subs.length ? `<div class="card" style="margin-top:14px"><div class="card-h">${ic('clip')} آخر تسليمات الواجبات</div>${subs.map((x) => { const h = DB.homework.find((y) => y.id === x.hwId); return `<div class="list-i"><div class="m"><div class="t">${esc(short(stu(x.studentCode)?.name || 'طالب محذوف'))}</div><div class="s">${esc(h ? h.title : '')}</div></div></div>`; }).join('')}</div>` : '')
  );
};

/* ---------- Staff: Linear Student Barcode Reader (Full Student Dossier) ---------- */
const LS_STATE: {
  selectedCode: number | null;
  history: number[];
  camOn: boolean;
  facing: 'environment' | 'user';
  lastRaw: string;
  lastReadAt: number;
  lastError: string;
} = {
  selectedCode: null,
  history: [],
  camOn: false,
  facing: 'environment',
  lastRaw: '',
  lastReadAt: 0,
  lastError: ''
};

let lsStream: MediaStream | null = null;
let lsRAF = 0;

function stopInlineScanner() {
  LS_STATE.camOn = false;
  cancelAnimationFrame(lsRAF);
  if (lsStream) {
    lsStream.getTracks().forEach((t) => t.stop());
    lsStream = null;
  }
  const btn = $('ls-cam-btn');
  if (btn) btn.innerHTML = `${ic('camera')} تشغيل الكاميرا الخطية`;
  const st = $('ls-cam-status');
  if (st) st.textContent = 'الكاميرا متوقفة — يمكنك مسح الكود بجهاز الباركود USB أو تشغيل الكاميرا.';
}

function findStudentByLinearCode(raw: string): StudentItem | null {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return null;
  const m = cleaned.match(/^MSSTD\|(\d+)$/i);
  const direct = (m ? m[1] : cleaned).replace(/\s+/g, '');
  const d = digits(direct);

  const byExact = DB.students.find(
    (s) =>
      String(s.barcodeId || '').trim() === direct ||
      String(s.code) === direct ||
      (d && (String(s.barcodeId || '').trim() === d || String(s.code) === d))
  );
  if (byExact) return byExact;

  // Allow prefix-trimmed numeric barcodes or name fallback on manual submit
  if (d) {
    const noZeros = d.replace(/^0+/, '');
    const byTrim = DB.students.find(
      (s) => String(s.code) === noZeros || String(s.barcodeId || '').replace(/^0+/, '') === noZeros
    );
    if (byTrim) return byTrim;
  }
  return null;
}

function fullStudentDossierHTML(code: number, inlineContext = false): string {
  const s = stu(code);
  if (!s) return empty('لم يتم العثور على الطالب', 'users');
  const g = grp(s.groupId);
  const st = allStats()[code] || { overall: null, pct: null, att: null, rankGrp: 0, nGrp: 0, rankAll: 0, nAll: 0, groupId: s.groupId, code };
  const lv = levelOf(st.overall);
  const m = attSummary(code);
  const r = weekReport(code, weekStart(new Date()));
  const paid = paidNow(s);
  const gr = DB.grades.filter((x) => x.studentCode === code).sort((a, b) => (a.date < b.date ? 1 : -1));
  const atts = DB.attendance.filter((x) => x.studentCode === code).sort((a, b) => ((a.date + a.time) < (b.date + b.time) ? 1 : -1));
  const groupHws = DB.homework.filter((h) => forGroup(h, s)).sort((a, b) => (a.due < b.due ? 1 : -1));
  const subs = DB.submissions.filter((x) => x.studentCode === code);
  const attempts = DB.attempts
    .filter((x) => x.studentCode === code)
    .sort((a, b) => (b.finishedAt || b.startedAt) - (a.finishedAt || a.startedAt));
  const notes = DB.notes.filter((x) => x.studentCode === code).sort((a, b) => (a.at < b.at ? 1 : -1));
  const openSess = DB.sessions.find((x) => x.open && x.groupId === s.groupId && x.date === todayISO());
  const todayAtt = openSess ? DB.attendance.find((x) => x.sessionId === openSess.id && x.studentCode === code) : null;
  const waParent = waLink(s.parentPhone, r.text);
  const waStu = waLink(s.phone, `أهلًا ${short(s.name)} — منصة Super Nova`);
  const payKeys = Object.keys(s.payments || {}).filter((k) => s.payments[k]).sort().reverse();
  const linearVal = String(s.barcodeId || s.code);
  const initialsTxt = esc((s.name.trim()[0] || 'ط'));

  return `
  <div class="sn-dossier">
    <div class="sn-dossier-head">
      <div class="sn-dossier-id">
        <div class="sn-dossier-av">${initialsTxt}</div>
        <div>
          <h3>${esc(s.name)}</h3>
          <div class="row" style="gap:6px;margin-top:6px">
            ${lvBadge(lv)}
            ${badge(paid ? 'مصروفات ' + monthName() + ': مدفوعة' : 'مصروفات ' + monthName() + ': غير مدفوعة', paid ? 'green' : 'red')}
            ${badge(s.active !== false ? 'الحساب مفعّل' : 'الحساب معطّل', s.active !== false ? 'teal' : 'gray')}
            ${todayAtt ? stBadge(todayAtt) : openSess ? badge('حصة مفتوحة الآن — لم يحضر بعد', 'orange') : ''}
          </div>
        </div>
      </div>
      <div class="sn-dossier-barcode">
        ${barcodeBox(linearVal)}
      </div>
    </div>

    <div class="row sn-dossier-actions" style="margin:12px 0">
      ${
        openSess && can('attendance')
          ? `<button class="btn ${todayAtt ? 'out' : 'green'} sm" onclick="window.SN.lsMarkAtt(${s.code})">${ic('check')} ${todayAtt ? 'تحديث حضور اليوم' : 'تسجيل حضور الحصة المفتوحة الآن'}</button>`
          : ''
      }
      ${
        can('fees')
          ? `<button class="btn ${paid ? 'out' : 'teal'} sm" onclick="window.SN.lsToggleFee(${s.code}, ${inlineContext ? 'true' : 'false'})">${ic('wallet')} ${paid ? 'إلغاء دفع ' + monthName() : 'تأكيد دفع ' + monthName()}</button>`
          : ''
      }
      ${waParent ? `<a class="btn green sm" href="${esc(waParent)}" target="_blank" rel="noopener">${ic('whatsapp')} إرسال التقرير لولي الأمر</a>` : ''}
      <button class="btn out sm" onclick="window.SN.copyWeek(${s.code})">${ic('copy')} نسخ التقرير</button>
      ${can('students') ? `<button class="btn out sm" onclick="window.SN.stuForm(${s.code})">${ic('edit')} تعديل البيانات</button>` : ''}
      ${can('students') ? `<button class="btn out sm" onclick="window.SN.newParentCode(${s.code})">${ic('refresh')} كود ولي أمر جديد</button>` : ''}
    </div>

    <div class="g4" style="margin:12px 0">
      ${statI('award', 'النسبة العامة', pctTxt(st.overall), lv.k, 'teal')}
      ${statI('trophy', 'ترتيب المجموعة', st.rankGrp ? '#' + st.rankGrp + ' / ' + st.nGrp : '—', esc(g ? g.name : '—'), 'yel')}
      ${statI('layers', 'الترتيب العام', st.rankAll ? '#' + st.rankAll + ' / ' + st.nAll : '—', 'كل المجموعات', '')}
      ${statI('check', 'الحضور', pctTxt(st.att), `${m.p} حاضر · ${m.l} متأخر · ${m.a} غياب`, 'green')}
    </div>

    <div class="g2" style="margin-bottom:12px">
      <div class="card" style="margin-bottom:0">
        <div class="card-h">${ic('user')} البيانات الأساسية والتواصل</div>
        ${infoLine('كود الطالب', `<span dir="ltr" style="font-family:var(--mono)">${s.code}</span>`)}
        ${infoLine('كود ولي الأمر', `<span dir="ltr" style="font-family:var(--mono)">${s.parentCode}</span>`)}
        ${infoLine('رقم الباركود الخطي', `<span dir="ltr" style="font-family:var(--mono)">${esc(linearVal)}</span>`)}
        ${infoLine('المجموعة', esc(g ? grpLabel(g) : '—'))}
        ${infoLine('الموعد', esc(grpWhen(g)))}
        ${infoLine('هاتف الطالب', s.phone ? `${esc(s.phone)} ${waStu ? `<a class="badge b-green" href="${esc(waStu)}" target="_blank" rel="noopener">واتساب</a>` : ''}` : '—')}
        ${infoLine('هاتف ولي الأمر', esc(s.parentPhone || '—'))}
        ${infoLine('تاريخ التسجيل', s.createdAt ? fmtDs(s.createdAt) : '—')}
        ${s.notes ? infoLine('ملاحظات', esc(s.notes)) : ''}
      </div>

      <div class="card" style="margin-bottom:0">
        <div class="card-h">${ic('wallet')} المصروفات والواجبات</div>
        <div style="margin-bottom:10px">
          <div class="sub" style="margin:0 0 6px">سجل الشهور المسددة (${payKeys.length}):</div>
          <div class="row" style="gap:6px">
            ${payKeys.length ? payKeys.slice(0, 8).map((mk) => badge(mk, 'green')).join('') : badge('لا توجد مدفوعات مسجلة', 'gray')}
          </div>
        </div>
        <div class="card-h" style="margin-top:12px;font-size:.9rem">${ic('clip')} الواجبات (${subs.length} من ${groupHws.length})</div>
        ${
          groupHws.length
            ? groupHws
                .slice(0, 5)
                .map((h) => {
                  const sub = subs.find((x) => x.hwId === h.id);
                  return `<div class="list-i"><div class="m"><div class="t">${esc(h.title)}</div><div class="s">التسليم: ${fmtDs(h.due)}${sub?.note ? ' · ' + esc(sub.note) : ''}</div></div>${sub ? badge(sub.grade ? 'تم (' + sub.grade + ')' : 'تم التسليم', 'green') : badge('لم يُسلّم', h.due < todayISO() ? 'red' : 'orange')}</div>`;
                })
                .join('')
            : empty('لا توجد واجبات لهذه المجموعة', 'clip')
        }
      </div>
    </div>

    <div class="g2">
      <div class="card" style="margin-bottom:0">
        <div class="card-h">${ic('edit')} الدرجات والامتحانات (${gr.length})</div>
        ${gradeRows(gr.slice(0, 10))}
        ${
          attempts.length
            ? `<div class="card-h" style="margin-top:12px;font-size:.9rem">${ic('file')} الامتحانات الإلكترونية (${attempts.length})</div>` +
              attempts
                .slice(0, 6)
                .map((at) => {
                  const ex = DB.exams.find((e) => e.id === at.examId);
                  const pct = at.max ? r0((at.score / at.max) * 100) : 0;
                  const ts = at.finishedAt || at.startedAt;
                  const dt = ts ? iso(new Date(ts)) : '';
                  return `<div class="list-i"><div class="m"><div class="t">${esc(ex ? ex.title : 'امتحان إلكتروني')}</div><div class="s">${dt ? fmtDs(dt) : ''}</div></div><b>${at.score}/${at.max}</b>${badge(pct + '%', pct >= 75 ? 'green' : pct >= 50 ? 'yel' : 'red')}</div>`;
                })
                .join('')
            : ''
        }
      </div>

      <div class="card" style="margin-bottom:0">
        <div class="card-h">${ic('check')} سجل الحضور والانضباط (${atts.length})</div>
        ${
          atts.length
            ? atts
                .slice(0, 8)
                .map(
                  (a) =>
                    `<div class="list-i"><span class="dot" style="background:var(--${a.status === 'absent' ? 'red' : a.status === 'late' ? 'orange' : 'green'})"></span><div class="m"><div class="t">${fmtD(a.date)}</div><div class="s">${a.status === 'absent' ? 'غائب' : (a.time ? fmtT(a.time) : '') + (a.method === 'manual' ? ' · يدوي' : ' · باركود')}</div></div>${stBadge(a)}</div>`
                )
                .join('')
            : empty('لا يوجد سجل حضور بعد', 'barcode')
        }
        ${
          notes.length
            ? `<div class="card-h" style="margin-top:12px;font-size:.9rem">${ic('bell')} آخر التنبيهات (${notes.length})</div>` +
              notes
                .slice(0, 4)
                .map((n) => `<div class="list-i"><div class="m"><div class="t">${esc(n.title)}</div><div class="s">${esc(n.text)}</div></div></div>`)
                .join('')
            : ''
        }
      </div>
    </div>
  </div>`;
}

function renderScannerResultSection() {
  const resEl = $('ls-result');
  const histEl = $('ls-history');
  if (histEl) {
    histEl.innerHTML = LS_STATE.history.length
      ? LS_STATE.history
          .map((c) => {
            const s = stu(c);
            if (!s) return '';
            const active = LS_STATE.selectedCode === c ? 'on' : '';
            return `<button type="button" class="sn-scan-chip ${active}" onclick="window.SN.lsPick(${c})"><b>${esc(short(s.name))}</b><span>${s.code}</span></button>`;
          })
          .join('')
      : '<span class="sub" style="margin:0">ستظهر هنا آخر البطاقات التي تم مسحها في هذه الجلسة.</span>';
  }
  if (!resEl) return;
  if (LS_STATE.lastError) {
    resEl.innerHTML = `<div class="note bad">${ic('x')}<span>${esc(LS_STATE.lastError)}</span></div>`;
    return;
  }
  if (!LS_STATE.selectedCode || !stu(LS_STATE.selectedCode)) {
    resEl.innerHTML = `<div class="card sn-scan-placeholder">${ic('barcode')}<h3>في انتظار قراءة الكود الخطي للطالب</h3><p class="sub">وجّه الكاميرا نحو الكود الخطي على بطاقة الطالب أو استخدم قارئ الباركود USB أو اكتب الكود في الخانة لإظهار جميع بياناته ودرجاته وحضوره ومصروفاته فورًا.</p></div>`;
    return;
  }
  resEl.innerHTML = fullStudentDossierHTML(LS_STATE.selectedCode, true);
}

function lookupLinearStudent(raw: string, fromCamera = false) {
  const txt = String(raw || '').trim();
  if (!txt) return;
  if (fromCamera) {
    const now = Date.now();
    if (txt === LS_STATE.lastRaw && now - LS_STATE.lastReadAt < 1600) return;
    LS_STATE.lastRaw = txt;
    LS_STATE.lastReadAt = now;
  }

  const s = findStudentByLinearCode(txt);
  const inp = $('ls-in') as HTMLInputElement | null;
  if (!fromCamera && inp) {
    inp.value = '';
    inp.focus();
  }

  if (!s) {
    LS_STATE.lastError = `لم يتم العثور على طالب بالكود: ${txt}`;
    if (!fromCamera) toast(LS_STATE.lastError, 'err');
    renderScannerResultSection();
    return;
  }
  if (!inScopeStudent(s.code)) {
    LS_STATE.lastError = `الطالب «${s.name}» خارج مجموعاتك المخصصة.`;
    toast(LS_STATE.lastError, 'err');
    renderScannerResultSection();
    return;
  }

  playScanBeep();
  LS_STATE.lastError = '';
  LS_STATE.selectedCode = s.code;
  LS_STATE.history = [s.code, ...LS_STATE.history.filter((x) => x !== s.code)].slice(0, 8);
  const msgEl = $('ls-cam-status');
  if (msgEl) msgEl.textContent = `تمت قراءة كود الطالب: ${s.name} (${s.code}) — جاهز لقراءة البطاقة التالية…`;
  toast(`تم عرض بيانات: ${short(s.name)}`, 'ok');
  renderScannerResultSection();
}

async function startInlineScanner() {
  const v = $('ls-video') as HTMLVideoElement | null;
  const st = $('ls-cam-status');
  const btn = $('ls-cam-btn');
  if (!v) return;

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (st) st.textContent = 'الكاميرا غير متاحة في هذا المتصفح — استخدم قارئ الباركود USB أو اكتب الكود.';
    return;
  }

  stopInlineScanner();
  if (st) st.textContent = 'جاري تشغيل الكاميرا الخطية…';

  try {
    lsStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: LS_STATE.facing },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    });
  } catch {
    if (st) st.textContent = 'لم يتم السماح بالكاميرا — فعّل الإذن من المتصفح أو استخدم القارئ USB.';
    return;
  }

  if (!$('ls-video')) {
    stopInlineScanner();
    return;
  }

  v.srcObject = lsStream;
  try {
    await v.play();
  } catch {
    /* ignore */
  }

  LS_STATE.camOn = true;
  if (btn) btn.innerHTML = `${ic('x')} إيقاف الكاميرا`;
  if (st) st.textContent = 'القارئ الخطي نشط — ضع الباركود داخل الإطار الأحمر وستظهر البيانات فورًا.';

  const det = createBarcodeDetector();
  const cv = document.createElement('canvas');
  const cx = cv.getContext('2d', { willReadFrequently: true });
  let lastDecode = 0;

  const tick = async () => {
    if (!LS_STATE.camOn || !$('ls-video')) {
      stopInlineScanner();
      return;
    }
    const now = performance.now();
    if (v.readyState >= 2 && now - lastDecode >= 120) {
      lastDecode = now;
      try {
        if (det) {
          const hits = await det.detect(v);
          if (hits.length && hits[0].rawValue) {
            lookupLinearStudent(hits[0].rawValue, true);
          }
        }
        const zxHit = decodeCanvasFrame(v, cv, cx);
        if (zxHit) {
          lookupLinearStudent(zxHit, true);
        }
      } catch {
        /* keep scanning */
      }
    }
    lsRAF = requestAnimationFrame(tick);
  };
  tick();
}

function toggleInlineCamera() {
  if (LS_STATE.camOn) stopInlineScanner();
  else void startInlineScanner();
}

function switchInlineCam() {
  LS_STATE.facing = LS_STATE.facing === 'environment' ? 'user' : 'environment';
  if (LS_STATE.camOn) void startInlineScanner();
}

function lsPick(code: number) {
  LS_STATE.lastError = '';
  LS_STATE.selectedCode = code;
  renderScannerResultSection();
}

function lsMarkAtt(code: number) {
  if (!can('attendance') || !inScopeStudent(code)) return;
  const s = stu(code);
  if (!s) return;
  const sess = DB.sessions.find((x) => x.open && x.groupId === s.groupId && x.date === todayISO());
  if (!sess) return toast('لا توجد حصة مفتوحة لمجموعة هذا الطالب اليوم', 'err');
  const r = markPresent(s, sess, 'scan');
  toast(r.msg, r.ok ? 'ok' : 'err');
  renderScannerResultSection();
}

function lsToggleFee(code: number, inlineContext: boolean) {
  if (!can('fees') || !inScopeStudent(code)) return;
  const s = stu(code);
  if (!s) return;
  const mk = todayISO().slice(0, 7);
  s.payments = s.payments || {};
  if (s.payments[mk]) delete s.payments[mk];
  else s.payments[mk] = true;
  logAct((s.payments[mk] ? 'تأكيد دفع مصروفات ' : 'إلغاء دفع مصروفات ') + s.name);
  save();
  toast(s.payments[mk] ? `تم تأكيد دفع مصروفات ${monthName()}` : `تم إلغاء دفع مصروفات ${monthName()}`, 'ok');
  if (inlineContext) renderScannerResultSection();
  else stuDetails(code);
}

VIEWS.staff.scanner = () => {
  const histHtml = LS_STATE.history.length
    ? LS_STATE.history
        .map((c) => {
          const s = stu(c);
          if (!s) return '';
          return `<button type="button" class="sn-scan-chip ${LS_STATE.selectedCode === c ? 'on' : ''}" onclick="window.SN.lsPick(${c})"><b>${esc(short(s.name))}</b><span>${s.code}</span></button>`;
        })
        .join('')
    : '<span class="sub" style="margin:0">ستظهر هنا آخر البطاقات التي تم مسحها في هذه الجلسة.</span>';

  const resultHtml = LS_STATE.lastError
    ? `<div class="note bad">${ic('x')}<span>${esc(LS_STATE.lastError)}</span></div>`
    : LS_STATE.selectedCode && stu(LS_STATE.selectedCode)
      ? fullStudentDossierHTML(LS_STATE.selectedCode, true)
      : `<div class="card sn-scan-placeholder">${ic('barcode')}<h3>في انتظار قراءة الكود الخطي للطالب</h3><p class="sub">وجّه الكاميرا نحو الكود الخطي على بطاقة الطالب أو استخدم قارئ الباركود USB أو اكتب الكود في الخانة لإظهار جميع بياناته ودرجاته وحضوره ومصروفاته فورًا.</p></div>`;

  return `
  <div class="h1">${ic('barcode')} قارئ الكود الخطي — استعلام فوري عن الطالب</div>
  <div class="sn-scan-console card">
    <div class="sn-scan-grid">
      <div class="sn-scan-input-col">
        <div class="card-h" style="margin-bottom:6px">${ic('barcode')} قارئ الباركود USB / الإدخال السريع <span class="sp"></span><span class="badge b-teal">استعلام فوري</span></div>
        <p class="sub" style="margin:0 0 10px">امسح الباركود الخطي بجهاز الـ USB أو اكتب كود الطالب / رقم الكارت واضغط Enter لعرض كافة بياناته فورًا.</p>
        <div class="row" style="flex-wrap:nowrap;gap:8px">
          <input id="ls-in" class="in" dir="ltr" style="font-family:var(--mono)" autocomplete="off" placeholder="امسح الباركود الخطي أو اكتب كود الطالب…" aria-label="قارئ الكود الخطي للطالب" onkeydown="if(event.key==='Enter'){event.preventDefault();window.SN.lookupLinearStudent(this.value,false);}">
          <button type="button" class="btn" onclick="window.SN.lookupLinearStudent(document.getElementById('ls-in').value,false)">${ic('search')} عرض</button>
        </div>
        <div class="row" style="margin-top:10px">
          <button type="button" id="ls-cam-btn" class="btn teal sm" onclick="window.SN.toggleInlineCamera()">${LS_STATE.camOn ? `${ic('x')} إيقاف الكاميرا` : `${ic('camera')} تشغيل الكاميرا الخطية`}</button>
          <button type="button" class="btn out sm" onclick="window.SN.switchInlineCam()">${ic('refresh')} تبديل الكاميرا</button>
          <button type="button" class="btn gray sm" onclick="window.SN.lsClear()">${ic('trash')} مسح</button>
        </div>
        <div id="ls-cam-status" class="note blue" style="margin-top:10px">جاهز لاستقبال القراءة — ضع المؤشر في الخانة لجهاز الـ USB أو شغّل الكاميرا.</div>
        <div class="sn-scan-hist-wrap">
          <small>آخر القراءات:</small>
          <div id="ls-history" class="sn-scan-hist">${histHtml}</div>
        </div>
      </div>

      <div class="sn-scan-stage-col">
        <div class="sn-scan-stage ${LS_STATE.camOn ? 'is-active' : ''}">
          <video id="ls-video" playsinline muted></video>
          <div class="sn-scan-reticle" aria-hidden="true">
            <span>وجّه الكود الخطي (Barcode) هنا</span>
          </div>
          ${!LS_STATE.camOn ? `<button type="button" class="sn-scan-stage-idle" onclick="window.SN.toggleInlineCamera()">${ic('camera')}<b>اضغط لتشغيل قارئ الكاميرا الخطي</b><small>يدعم Code 128 · Code 39 · EAN · QR</small></button>` : ''}
        </div>
      </div>
    </div>
  </div>
  <div id="ls-result">${resultHtml}</div>`;
};

function lsClear() {
  LS_STATE.selectedCode = null;
  LS_STATE.lastError = '';
  const inp = $('ls-in') as HTMLInputElement | null;
  if (inp) {
    inp.value = '';
    inp.focus();
  }
  renderScannerResultSection();
}

/* ---------- Staff: Students ---------- */
const SF = { q: '', g: '', fee: '' };

VIEWS.staff.students = () => {
  const gs = myGroups();
  return `<div class="h1">${ic('users')} الطلاب <span class="sp"></span><button class="btn teal sm" onclick="window.SN.go('scanner')">${ic('barcode')} قارئ الكود الخطي</button>${can('register') ? `<button class="btn sm" onclick="window.SN.stuForm()">${ic('plus')} طالب جديد</button><button class="btn out sm" onclick="window.SN.importForm()">${ic('upload')} استيراد ملف</button>` : ''}<button class="btn out sm" onclick="window.SN.exportCodes()">${ic('download')} تصدير الأكواد</button></div>
  <div class="row" style="margin-bottom:12px"><div style="flex:2;min-width:170px"><input class="in" placeholder="ابحث بالاسم أو الكود…" value="${esc(SF.q)}" oninput="window.SN.setSF('q',this.value);window.SN.stuTable()" aria-label="بحث"></div>
   <div style="flex:2;min-width:170px"><select class="in" onchange="window.SN.setSF('g',this.value);window.SN.stuTable()">${groupOptions(gs, SF.g, 'كل المجموعات')}</select></div>
   <div style="flex:1;min-width:130px"><select class="in" onchange="window.SN.setSF('fee',this.value);window.SN.stuTable()"><option value="">كل المصروفات</option><option value="1" ${SF.fee === '1' ? 'selected' : ''}>مدفوع</option><option value="0" ${SF.fee === '0' ? 'selected' : ''}>غير مدفوع</option></select></div></div>
  <div id="stu-table">${stuTableHTML()}</div>`;
};

function stuTable() {
  const e = $('stu-table');
  if (e) e.innerHTML = stuTableHTML();
}

const norm = (s: unknown) =>
  toEn(String(s || ''))
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[؟?!.,،؛:()]/g, ' ');

function stuTableHTML() {
  const q = norm(SF.q).trim();
  const sts = allStats();
  const l = myStudents()
    .filter((s) => (!q || norm(s.name).includes(q) || String(s.code).startsWith(q)) && (!SF.g || s.groupId === SF.g) && (SF.fee === '' || (SF.fee === '1') === paidNow(s)))
    .sort((a, b) => a.code - b.code);
  if (!l.length) return empty('لا يوجد طلاب مطابقين', 'users');
  return `<p class="sub">${l.length} طالب</p><div class="tw"><table class="nw"><thead><tr><th>الكود</th><th>الاسم</th><th>المجموعة</th><th>الموعد</th><th>المصروفات</th><th>النسبة</th><th></th></tr></thead><tbody>${l
    .map((s) => {
      const g = grp(s.groupId);
      const p = paidNow(s);
      return `<tr><td><b>${s.code}</b></td><td>${esc(s.name)}</td><td>${esc(g ? g.name + ' · ' + g.grade + ' ' + g.track : '—')}</td><td>${esc(grpWhen(g))}</td>
      <td>${can('fees') ? `<button class="badge ${p ? 'b-green' : 'b-red'}" style="border:0" onclick="window.SN.toggleFee(${s.code})" title="اضغط للتغيير">${p ? 'مدفوع' : 'غير مدفوع'}</button>` : badge(p ? 'مدفوع' : 'غير مدفوع', p ? 'green' : 'red')}</td><td>${pctTxt(sts[s.code].overall)}</td>
      <td style="white-space:nowrap"><button class="btn out sm" onclick="window.SN.stuDetails(${s.code})" aria-label="تفاصيل">${ic('file')}</button> ${can('students') ? `<button class="btn out sm" onclick="window.SN.stuForm(${s.code})" aria-label="تعديل">${ic('edit')}</button> <button class="btn out sm" style="color:var(--red)" onclick="window.SN.delStu(${s.code})" aria-label="حذف">${ic('trash')}</button>` : ''}</td></tr>`;
    })
    .join('')}</tbody></table></div>`;
}

function toggleFee(code: number) {
  if (!can('fees') || !inScopeStudent(code)) return;
  const s = stu(code)!;
  const mk = todayISO().slice(0, 7);
  s.payments = s.payments || {};
  if (s.payments[mk]) delete s.payments[mk];
  else s.payments[mk] = true;
  logAct((s.payments[mk] ? 'تأكيد دفع مصروفات ' : 'إلغاء دفع مصروفات ') + s.name);
  save();
  if (S.tab === 'fees' || S.tab === 'dash') drawView();
  else stuTable();
}

function stuForm(code = 0) {
  if (code ? !can('students') : !can('register')) return;
  const s = code ? stu(code) : null;
  const gs = myGroups();
  if (!gs.length) return toast('أضف مجموعة أولًا من تبويب المجموعات', 'err');
  openModal(
    s ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد',
    `<div class="fld"><label>اسم الطالب بالكامل</label><input id="sf-name" class="in" value="${esc(s ? s.name : '')}"></div>
    <div class="fr"><div class="fld"><label>كود الطالب (أرقام فقط)</label><input id="sf-code" class="in" inputmode="numeric" value="${s ? s.code : genCode(6)}" ${s ? 'disabled' : ''} oninput="this.value=window.SN.digits(this.value)"></div>
     <div class="fld"><label>كود ولي الأمر (أرقام فقط)</label><input id="sf-pc" class="in" inputmode="numeric" value="${s ? s.parentCode : genCode(6)}" oninput="this.value=window.SN.digits(this.value)"></div></div>
    <div class="fld"><label>المجموعة (تحدد المرحلة والموعد)</label><select id="sf-grp" class="in">${groupOptions(gs, s ? s.groupId : SF.g || gs[0].id)}</select></div>
    <div class="fr"><div class="fld"><label>رقم هاتف الطالب</label><input id="sf-ph" class="in" inputmode="tel" value="${esc(s ? s.phone : '')}"></div><div class="fld"><label>رقم ولي الأمر (واتساب)</label><input id="sf-pp" class="in" inputmode="tel" value="${esc(s ? s.parentPhone : '')}"></div></div>
    <div class="fr"><div class="fld"><label>رقم الباركود على الكارت (اختياري)</label><input id="sf-bc" class="in" inputmode="numeric" placeholder="يترك فارغًا لو نفس كود الطالب" value="${esc(s && s.barcodeId ? s.barcodeId : '')}" oninput="this.value=window.SN.digits(this.value)"></div><div class="fld"><label>ملاحظات</label><input id="sf-n" class="in" value="${esc(s ? s.notes : '')}"></div></div>
    ${can('fees') ? `<label class="chk"><input type="checkbox" id="sf-paid" ${s && paidNow(s) ? 'checked' : ''}> دفع مصروفات شهر ${monthName()}</label>` : ''}
    ${s ? `<label class="chk"><input type="checkbox" id="sf-act" ${s.active !== false ? 'checked' : ''}> الحساب مفعّل</label>` : ''}
    <button class="btn full" style="margin-top:8px" onclick="window.SN.saveStu(${s ? s.code : 0})">${s ? 'حفظ التعديلات' : 'حفظ الطالب'}</button>`
  );
}

function saveStu(old: number) {
  const name = val('sf-name');
  const g = val('sf-grp');
  const pc = Number(digits(val('sf-pc')));
  const bc = digits(val('sf-bc'));
  let code = Number(digits(val('sf-code')));
  if (!name || !g) return toast('اكتب الاسم واختر المجموعة', 'err');
  if (!old) {
    if (!can('register')) return;
    if (!code) code = genCode(6);
    if (String(code).length < 4) return toast('الكود لازم يكون 4 أرقام على الأقل', 'err');
    if (codeTaken(code)) return toast('كود الطالب مستخدم بالفعل', 'err');
  } else if (!can('students')) return;
  if (!pc || String(pc).length < 4) return toast('كود ولي الأمر لازم يكون 4 أرقام على الأقل', 'err');
  const s0 = old ? stu(old) : null;
  if ((pc !== (s0 ? s0.parentCode : 0) && codeTaken(pc)) || pc === code) return toast('كود ولي الأمر مستخدم بالفعل', 'err');
  if (bc && DB.students.some((x) => (x.code !== (old || code) && String(x.barcodeId || x.code) === bc) || (String(x.code) === bc && x.code !== (old || code)))) {
    return toast('رقم الباركود مستخدم لطالب آخر', 'err');
  }
  let s: StudentItem;
  if (!old) {
    s = { code, name, groupId: g, phone: '', parentPhone: '', parentCode: pc, payments: {}, notes: '', active: true, createdAt: todayISO() };
    DB.students.push(s);
  } else s = s0!;
  s.name = name;
  s.groupId = g;
  s.parentCode = pc;
  s.barcodeId = bc;
  s.phone = digits(val('sf-ph'));
  s.parentPhone = digits(val('sf-pp'));
  s.notes = val('sf-n');
  const paidEl = $('sf-paid') as HTMLInputElement | null;
  if (paidEl) {
    const mk = todayISO().slice(0, 7);
    s.payments = s.payments || {};
    if (paidEl.checked) s.payments[mk] = true;
    else delete s.payments[mk];
  }
  const actEl = $('sf-act') as HTMLInputElement | null;
  if (actEl) s.active = actEl.checked;
  logAct((old ? 'تعديل بيانات الطالب ' : 'إضافة الطالب ') + name);
  save();
  closeModal();
  refresh();
  if (!old) showCodes(s.code);
  else toast('تم حفظ التعديلات', 'ok');
}

function showCodes(code: number) {
  const s = stu(code)!;
  const g = grp(s.groupId);
  const msg = `تم تسجيل ${s.name} في منصة Super Nova.\nكود الطالب: ${s.code}\nكود ولي الأمر: ${s.parentCode}\nالمجموعة: ${g ? grpLabel(g) + ' — ' + grpWhen(g) : ''}`;
  const wa = waLink(s.parentPhone || s.phone, msg);
  openModal(
    'تم تسجيل الطالب',
    `<p style="margin-bottom:10px"><b>${esc(s.name)}</b> — ${esc(g ? grpLabel(g) : '')}</p>
    <div class="g2"><div class="stat"><div class="n">${s.code}</div><div class="l">كود الطالب</div></div><div class="stat"><div class="n">${s.parentCode}</div><div class="l">كود ولي الأمر</div></div></div>
    <div class="row" style="margin-top:14px"><button class="btn out sm" onclick='window.SN.copyText(${JSON.stringify(msg).replace(/'/g, '&#39;')})'>${ic('copy')} نسخ الرسالة</button>${wa ? `<a class="btn green sm" href="${esc(wa)}" target="_blank" rel="noopener">إرسال لولي الأمر واتساب</a>` : ''}</div>`
  );
}

function stuDetails(code: number) {
  if (!inScopeStudent(code)) return;
  const s = stu(code);
  if (!s) return;
  openModal(esc(s.name) + ' — الملف الشامل', fullStudentDossierHTML(code, false), true);
}

function newParentCode(code: number) {
  ask(
    'سيتم إنشاء كود جديد لولي الأمر وإيقاف الكود القديم. متأكد؟',
    () => {
      stu(code)!.parentCode = genCode(6);
      save();
      stuDetails(code);
    },
    'إنشاء كود جديد'
  );
}

function delStu(code: number) {
  if (!can('students')) return;
  ask(
    `حذف الطالب «${esc(stu(code)!.name)}» نهائيًا مع كل درجاته وحضوره؟`,
    () => {
      logAct('حذف الطالب ' + stu(code)!.name);
      DB.students = DB.students.filter((s) => s.code !== code);
      (['grades', 'attendance', 'submissions', 'attempts', 'notes'] as const).forEach((k) => {
        (DB[k] as { studentCode: number }[]) = (DB[k] as { studentCode: number }[]).filter((x) => x.studentCode !== code);
      });
      save();
      toast('تم الحذف');
      refresh();
    },
    'حذف'
  );
}

/* ---------- CSV Import / Export ---------- */
function splitCsv(line: string, d: string) {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === d) {
      out.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function parseStudentRows(txt: string) {
  const lines = txt.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const f = lines[0];
  const d = f.includes('\t') ? '\t' : (f.match(/;/g) || []).length > (f.match(/,/g) || []).length ? ';' : ',';
  const rows = lines.map((l) => splitCsv(l, d));
  const H: Record<string, RegExp> = { name: /اسم|name/i, code: /كود|code|id/i, group: /مجموع|group/i, parent: /ولي|parent/i, phone: /هاتف|موبايل|phone|mobile/i };
  let map: Record<string, number> = { name: 0, code: 1, group: 2, parent: 3, phone: 4 };
  const head = rows[0].map((x) => x.trim());
  const isHead = head.some((x) => x && !/^\d+$/.test(toEn(x)) && Object.values(H).some((r) => r.test(x)));
  if (isHead) {
    map = {};
    head.forEach((h, i) => {
      for (const k of ['parent', 'phone', 'group', 'code', 'name']) {
        if (H[k].test(h) && map[k] === undefined) {
          map[k] = i;
          break;
        }
      }
    });
    rows.shift();
  }
  return rows
    .map((r) => ({
      name: (r[map.name] || '').trim(),
      code: digits(r[map.code] || ''),
      group: (r[map.group] || '').trim(),
      parent: digits(r[map.parent] || ''),
      phone: digits(r[map.phone] || '')
    }))
    .filter((r) => r.name);
}

function importForm() {
  if (!can('register')) return;
  const gs = myGroups();
  openModal(
    'استيراد طلاب من ملف',
    `<p class="sub" style="margin-top:-4px">ارفع ملف CSV UTF-8 أو الصق البيانات (الاسم، الكود، المجموعة، هاتف ولي الأمر، هاتف الطالب).</p>
    <div class="fld"><label>المجموعة الافتراضية</label><select id="im-g" class="in">${groupOptions(gs, gs[0] && gs[0].id)}</select></div>
    <div class="fld"><input type="file" id="im-f" accept=".csv,.txt,.tsv,text/csv,text/plain" class="in" onchange="window.SN.importFile(this)"></div>
    <div class="fld"><label>أو الصق هنا</label><textarea id="im-t" class="in" rows="6" placeholder="أحمد محمد، 1001، مجموعة A، 01001234567"></textarea></div>
    <button class="btn full" onclick="window.SN.importRun()">استيراد الطلاب</button>`,
    true
  );
}

function importFile(inp: HTMLInputElement) {
  const f = inp.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const t = $('im-t') as HTMLTextAreaElement | null;
    if (t) t.value = String(r.result || '');
  };
  r.readAsText(f, 'utf-8');
}

function importRun() {
  const rows = parseStudentRows(val('im-t'));
  if (!rows.length) return toast('لا توجد بيانات صالحة للاستيراد', 'err');
  const gs = myGroups();
  const def = val('im-g');
  let ok = 0;
  const skip: string[] = [];
  rows.forEach((r) => {
    let code = Number(r.code) || 0;
    if (code && codeTaken(code)) {
      skip.push(r.name + ' (الكود ' + code + ' مستخدم)');
      return;
    }
    if (!code) code = genCode(6);
    const g = gs.find((x) => x.id === r.group || norm(x.name) === norm(r.group)) || grp(def);
    if (!g) {
      skip.push(r.name + ' (بدون مجموعة)');
      return;
    }
    DB.students.push({ code, name: r.name, groupId: g.id, phone: r.phone, parentPhone: r.parent, parentCode: genCode(6), payments: {}, notes: '', active: true, createdAt: todayISO() });
    ok++;
  });
  logAct('استيراد ' + ok + ' طالب');
  save();
  refresh();
  openModal(
    'نتيجة الاستيراد',
    `<div class="note blue">تم استيراد <b>${ok}</b> طالب.${skip.length ? `<br>تم تخطي ${skip.length}:` : ''}</div>${skip.length ? `<ul style="margin:8px 18px;font-size:.88rem">${skip.slice(0, 15).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<div class="row" style="margin-top:12px"><button class="btn" onclick="window.SN.closeModal();window.SN.exportCodes()">${ic('download')} تنزيل ملف الأكواد</button><button class="btn gray" onclick="window.SN.closeModal()">إغلاق</button></div>`
  );
}

function exportCodes() {
  const q = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['كود الطالب', 'الاسم', 'المجموعة', 'الصف', 'النظام', 'الموعد', 'كود ولي الأمر', 'هاتف ولي الأمر']].concat(
    myStudents()
      .sort((a, b) => a.code - b.code)
      .map((s) => {
        const g = grp(s.groupId) || ({} as any);
        return [String(s.code), s.name, g.name, g.grade, g.track, grpWhen(g), String(s.parentCode), s.parentPhone];
      })
  );
  download('supernova-student-codes.csv', rows.map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv');
}

/* ---------- Staff: Groups ---------- */
VIEWS.staff.groups = () => {
  const gs = myGroups();
  const inScopeIds = new Set(gs.map((g) => g.id));
  const reqs = (DB.transferRequests || [])
    .filter((tr) => S.role === 'owner' || inScopeIds.has(tr.fromGroupId) || inScopeIds.has(tr.toGroupId))
    .sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return a.createdAt < b.createdAt ? 1 : -1;
    });
  const pendingReqs = reqs.filter((r) => r.status === 'pending');

  const transferPanel = `<div class="card" style="margin-top:14px">
    <div class="row sp" style="margin-bottom:10px">
      <div class="card-h" style="margin:0">${ic('swap')} طلبات نقل الطلاب بين المجموعات</div>
      ${pendingReqs.length ? badge(pendingReqs.length + ' طلب معلق', 'amber') : badge('لا توجد طلبات معلقة', 'gray')}
    </div>
    ${
      reqs.length
        ? reqs
            .slice(0, 20)
            .map((tr) => {
              const fromName = grp(tr.fromGroupId)?.name || '—';
              const toName = grp(tr.toGroupId)?.name || '—';
              const tone = tr.status === 'approved' ? 'green' : tr.status === 'rejected' ? 'red' : 'amber';
              const lbl = tr.status === 'approved' ? 'تم النقل ✓' : tr.status === 'rejected' ? 'مرفوض' : 'بانتظار القرار';
              return `<div class="list-i" style="align-items:flex-start;flex-wrap:wrap;gap:10px">
                <div class="m" style="min-width:220px">
                  <div class="t">${esc(tr.studentName)} <small class="sub tabular-nums" dir="ltr">(${tr.studentCode})</small> · من <b>${esc(fromName)}</b> إلى <b>${esc(toName)}</b></div>
                  <div class="s">السبب: ${esc(tr.reason)}${tr.staffNote ? ' · رد الإدارة: ' + esc(tr.staffNote) : ''}</div>
                </div>
                <div class="row" style="gap:6px">
                  ${badge(lbl, tone)}
                  ${
                    tr.status === 'pending'
                      ? `<button type="button" class="btn green sm" onclick="window.SN.resolveTransfer('${jsArg(tr.id)}','approved')">${ic('check')} موافقة ونقل</button>
                         <button type="button" class="btn out sm" style="color:var(--red)" onclick="window.SN.transferResolveModal('${jsArg(tr.id)}','rejected')">${ic('x')} رفض</button>`
                      : ''
                  }
                </div>
              </div>`;
            })
            .join('')
        : empty('لا توجد طلبات نقل بين المجموعات حاليًا', 'swap')
    }
  </div>`;

  return (
    `<div class="h1">${ic('layers')} المجموعات والمراحل <span class="sp"></span><button class="btn sm" onclick="window.SN.grpForm()">${ic('plus')} مجموعة جديدة</button></div>` +
    (gs.length
      ? `<div class="g2">${gs
          .map((g) => {
            const n = DB.students.filter((s) => s.groupId === g.id).length;
            return `<div class="card"><div class="row sp"><div class="card-h" style="margin:0">${esc(g.name)}</div><div class="row">${badge(g.grade, 'blue')}${badge(g.track, g.track === 'أزهري' ? 'amber' : 'teal')}</div></div>
            <div class="list-i"><div class="m"><div class="t">${ic('clock')} ${esc(grpWhen(g))}</div><div class="s">${n} طالب${g.fee > 0 ? ' · المصروفات ' + g.fee + ' جنيه شهريًا' : ''}</div></div></div>
            <div class="row"><button class="btn out sm" onclick="window.SN.grpForm('${g.id}')">${ic('edit')} تعديل</button><button class="btn out sm" style="color:var(--red)" onclick="window.SN.delGrp('${g.id}')">${ic('trash')} حذف</button></div></div>`;
          })
          .join('')}</div>`
      : `<div class="card">${empty('لا توجد مجموعات — أضف أول مجموعة', 'layers')}</div>`) +
    transferPanel
  );
};

function transferResolveModal(requestId: string, status: 'approved' | 'rejected') {
  const tr = (DB.transferRequests || []).find((x) => x.id === requestId);
  if (!tr) return;
  openModal(
    status === 'approved' ? 'تأكيد الموافقة على النقل' : 'رفض طلب النقل',
    `<p style="margin-top:0">الطالب: <b>${esc(tr.studentName)}</b> — من <b>${esc(grp(tr.fromGroupId)?.name || '—')}</b> إلى <b>${esc(grp(tr.toGroupId)?.name || '—')}</b></p>
    <div class="fld"><label>ملاحظة للطالب وولي الأمر (اختياري)</label><input id="tr-note" class="in" placeholder="${status === 'rejected' ? 'اكتب سبب الرفض ليظهر للطالب…' : 'مثال: تم نقلك بنجاح — التزم بالمواعيد الجديدة'}"></div>
    <button type="button" class="btn full ${status === 'rejected' ? 'red' : 'green'}" onclick="window.SN.resolveTransfer('${jsArg(requestId)}','${status}',document.getElementById('tr-note').value)">${status === 'approved' ? 'تأكيد النقل' : 'تأكيد الرفض'}</button>`
  );
}

async function resolveTransfer(requestId: string, status: 'approved' | 'rejected', staffNote = '') {
  if (!can('groups')) return;
  const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/transfers/resolve', {
    method: 'POST',
    body: JSON.stringify({ id: requestId, requestId, status, staffNote: String(staffNote || '').trim() })
  });
  if (!res.ok || !res.data?.db) {
    toast(res.data?.error || 'تعذر تنفيذ القرار', 'err');
    return;
  }
  setDB(normalize(res.data.db));
  clearStatsCache();
  closeModal();
  refresh();
  toast(status === 'approved' ? 'تمت الموافقة ونقل الطالب للمجموعة الجديدة ✓' : 'تم رفض طلب النقل', 'ok');
}

function grpForm(id = '') {
  const g = id ? grp(id) : null;
  openModal(
    g ? 'تعديل المجموعة' : 'مجموعة جديدة',
    `<div class="fld"><label>اسم المجموعة</label><input id="gf-n" class="in" placeholder="مثال: مجموعة A" value="${esc(g ? g.name : '')}"></div>
    <div class="fr"><div class="fld"><label>المرحلة الدراسية</label><select id="gf-g" class="in">${STAGES.map((x) => `<option ${g && g.grade === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
     <div class="fld"><label>نوع التعليم</label><select id="gf-t" class="in">${TRACKS.map((x) => `<option ${g && g.track === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
    <div class="fld"><label>أيام الحصص</label><div class="chips">${ALLDAYS.map((d) => `<label class="chipc"><input type="checkbox" name="gd" value="${d}" ${g && gDays(g).includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div></div>
    <div class="fr"><div class="fld"><label>الساعة</label><input id="gf-h" type="time" class="in" value="${g ? g.time : ''}"></div>
    <div class="fld"><label>المصروفات الشهرية (جنيه)</label><input id="gf-f" class="in" inputmode="numeric" value="${g && g.fee ? g.fee : ''}" oninput="this.value=window.SN.digits(this.value)"></div></div>
    <button class="btn full" onclick="window.SN.saveGrp('${id}')">حفظ</button>`
  );
}

function saveGrp(id: string) {
  const name = val('gf-n');
  const days = checked('gd');
  if (!name) return toast('اكتب اسم المجموعة', 'err');
  if (!days.length) return toast('اختر يوم واحد على الأقل', 'err');
  const d = { name, grade: val('gf-g'), track: val('gf-t'), days: ALLDAYS.filter((x) => days.includes(x)), time: val('gf-h'), fee: Number(digits(val('gf-f'))) || 0 };
  if (id) Object.assign(grp(id)!, d);
  else {
    const g = { id: uid('g'), ...d };
    DB.groups.push(g);
    const u = staffUser();
    if (u && u.role !== 'owner' && u.groups && u.groups.length) u.groups.push(g.id);
  }
  logAct((id ? 'تعديل المجموعة ' : 'إنشاء المجموعة ') + name);
  save();
  closeModal();
  refresh();
  toast('تم الحفظ', 'ok');
}

function delGrp(id: string) {
  const n = DB.students.filter((s) => s.groupId === id).length;
  if (n) return toast(`يوجد ${n} طالب في هذه المجموعة — انقلهم أولًا`, 'err');
  ask(
    'حذف المجموعة؟',
    () => {
      DB.groups = DB.groups.filter((g) => g.id !== id);
      save();
      refresh();
    },
    'حذف'
  );
}

/* ---------- Staff: Attendance & QR ---------- */
const AT = { gid: '', date: todayISO() };

function sessCard(s: SessionItem) {
  const g = grp(s.groupId);
  const c = sessCounts(s);
  const old = s.date !== todayISO();
  return `<div class="card"><div class="row sp" style="align-items:flex-start"><div style="flex:1;min-width:200px"><div class="card-h" style="margin-bottom:4px">${esc(g ? g.name + ' — ' + g.grade + ' ' + g.track : '')}</div>
   <div class="sub" style="margin:0 0 8px">${old ? badge('حصة قديمة — أغلقها', 'orange') : '<span class="live">الحصة مفتوحة</span>'} · بدأت ${fmtT(s.start)} (${fmtDs(s.date)})</div>
   <div>كود الحصة (للإدخال اليدوي): <span class="code6">${s.code6}</span></div>
   <div class="g4" style="margin-top:10px"><div class="stat"><div class="n">${c.p}</div><div class="l">حاضر</div></div><div class="stat"><div class="n">${c.l}</div><div class="l">متأخر</div></div><div class="stat"><div class="n">${c.a}</div><div class="l">غائب</div></div><div class="stat"><div class="n">${Math.max(0, c.total - c.p - c.l - c.a)}</div><div class="l">لم يسجّل</div></div></div></div>
   <div style="text-align:center">${qrBox('MSATT|' + s.id + '|' + s.token)}<div style="margin-top:6px"><button class="btn out sm" onclick="window.SN.bigQR('${s.id}')">${ic('expand')} عرض كبير</button></div></div></div>
   <div class="row" style="margin-top:12px"><button class="btn out sm" onclick="window.SN.refresh()">${ic('refresh')} تحديث</button><button class="btn red sm" onclick="window.SN.closeSession('${s.id}')">${ic('check')} إغلاق الحصة وتسجيل الغياب تلقائيًا</button></div></div>`;
}

VIEWS.staff.attendance = () => {
  const gs = myGroups();
  const dn = DAYS[new Date().getDay()];
  if (!AT.gid || !gs.some((g) => g.id === AT.gid)) AT.gid = (gs.find((g) => gDays(g).includes(dn)) || gs[0] || {}).id || '';
  const open = DB.sessions.filter((s) => s.open && gs.some((g) => g.id === s.groupId));
  return `<div class="h1">${ic('qr')} الحضور والغياب <span class="sp"></span><button class="btn teal sm" onclick="window.SN.staffScan()">${ic('camera')} مسح بطاقة طالب (كاميرا)</button></div>
  <div class="bc-box"><div class="card-h" style="margin:0 0 6px">${ic('barcode')} قارئ الباركود USB <span class="sp"></span><span class="badge b-green">جاهز لاستقبال القراءة</span></div><p class="sub" style="margin:0 0 8px">اضغط الخانة ثم امسح كارت الطالب بالقارئ (يجب أن تكون الحصة مفتوحة).</p><input id="bc-in" class="in" autocomplete="off" placeholder="امسح كارت الطالب هنا" aria-label="استقبال باركود الطالب" onkeydown="if(event.key==='Enter'){event.preventDefault();window.SN.barcodeScan(this.value);}"><div id="bc-last" class="sub" style="margin:8px 0 0"></div></div>
  <div class="card"><div class="card-h">${ic('qr')} بدء حصة جديدة <span class="sp"></span><span class="sub" style="margin:0">يظهر QR للطلاب لمسحه وتسجيل الحضور تلقائيًا</span></div><div class="row" style="align-items:flex-end"><div class="fld" style="flex:2;min-width:180px;margin:0"><label>المجموعة</label><select id="as-g" class="in" onchange="window.SN.setATGid(this.value);document.getElementById('as-t').value=(window.SN.grp(this.value)||{}).time||''">${groupOptions(gs, AT.gid)}</select></div>
   <div class="fld" style="margin:0"><label>بداية الحصة</label><input id="as-t" type="time" class="in" value="${(grp(AT.gid) || {}).time || ''}"></div><button class="btn" onclick="window.SN.startSession()">${ic('qr')} بدء الحصة</button></div></div>
  ${open.map(sessCard).join('')}
  <div class="card"><div class="card-h">${ic('edit')} تسجيل يدوي / مراجعة يوم</div><div class="row" style="margin-bottom:10px"><div style="flex:2;min-width:170px"><select class="in" onchange="window.SN.setATGid(this.value);window.SN.attDay()">${groupOptions(gs, AT.gid)}</select></div><div><input type="date" class="in" value="${AT.date}" onchange="window.SN.setATDate(this.value);window.SN.attDay()"></div></div><div id="att-day">${attDayHTML()}</div></div>`;
};

function barcodeScan(raw: string) {
  const v = String(raw || '').trim().replace(/^MSSTD\|/, '');
  const inp = $('bc-in') as HTMLInputElement | null;
  const el = $('bc-last');
  const say = (m: string, ok: boolean) => {
    if (el) {
      el.style.color = ok ? 'var(--green)' : 'var(--red)';
      el.style.fontWeight = '700';
      el.textContent = m;
    }
    toast(m, ok ? 'ok' : 'err');
  };
  if (inp) inp.value = '';
  if (!v) return;
  const s = DB.students.find((x) => String(x.barcodeId || x.code) === v || (!x.barcodeId && String(x.code) === v) || String(x.code) === v);
  if (!s) return say('الكارت غير مسجل: ' + v, false);
  if (!inScopeStudent(s.code)) return say('الطالب خارج مجموعاتك: ' + short(s.name), false);
  const sess = DB.sessions.find((x) => x.open && x.groupId === s.groupId && x.date === todayISO());
  if (!sess) return say('لا توجد حصة مفتوحة لمجموعة ' + short(s.name), false);
  const r = markPresent(s, sess, 'scan');
  if (r.ok) {
    drawView();
    const i = $('bc-in') as HTMLInputElement | null;
    const e2 = $('bc-last');
    if (e2) {
      e2.style.color = 'var(--green)';
      e2.style.fontWeight = '700';
      e2.textContent = r.msg;
    }
    if (i) i.focus();
    toast(r.msg, 'ok');
  } else say(r.msg, false);
}

function startSession() {
  if (!can('attendance')) return;
  const gid = val('as-g');
  const t = val('as-t');
  if (!gid) return toast('اختر المجموعة', 'err');
  if (!t) return toast('حدد وقت بداية الحصة', 'err');
  if (DB.sessions.some((s) => s.open && s.groupId === gid)) return toast('توجد حصة مفتوحة بالفعل لنفس المجموعة', 'err');
  DB.sessions.push({ id: uid('se'), groupId: gid, date: todayISO(), start: t, token: uid('k'), code6: newCode6(), open: true, createdBy: S.code, createdAt: new Date().toISOString() });
  AT.gid = gid;
  AT.date = todayISO();
  logAct('بدء حصة ' + ((grp(gid) || {}).name || ''));
  save();
  refresh();
  toast('بدأت الحصة — اعرض الـ QR للطلاب', 'ok');
}

function bigQR(id: string) {
  const s = DB.sessions.find((x) => x.id === id);
  if (!s) return;
  const g = grp(s.groupId);
  openModal(
    esc(g ? g.name : 'الحصة'),
    `<div style="text-align:center"><div class="qrbox" style="width:min(86vw,440px)">${QR.svg('MSATT|' + s.id + '|' + s.token).replace('<svg ', '<svg style="width:100%;height:auto" ')}</div><p style="margin-top:10px">أو اكتب الكود: <span class="code6">${s.code6}</span></p></div>`,
    true
  );
}

function closeSession(id: string) {
  const s = DB.sessions.find((x) => x.id === id);
  if (!s) return;
  const c = sessCounts(s);
  const miss = Math.max(0, c.total - c.p - c.l - c.a);
  ask(
    `إغلاق الحصة؟ ${miss ? `سيتم تسجيل غياب لـ ${miss} طالب لم يمسحوا الـ QR وإبلاغ أولياء أمورهم.` : 'الجميع سجّل حضوره.'}`,
    () => {
      DB.students
        .filter((st) => st.groupId === s.groupId)
        .forEach((st) => {
          if (DB.attendance.some((a) => a.sessionId === s.id && a.studentCode === st.code)) return;
          DB.attendance.push({ id: uid('a'), studentCode: st.code, groupId: s.groupId, date: s.date, status: 'absent', time: '', lateMin: 0, method: 'auto', sessionId: s.id });
          notify(st.code, 'absent', 'تنبيه غياب', `غاب ${st.name} عن حصة ${fmtD(s.date)} (${grpLabel(grp(s.groupId))}).`);
        });
      s.open = false;
      logAct('إغلاق حصة ' + ((grp(s.groupId) || {}).name || ''));
      save();
      refresh();
      toast('تم إغلاق الحصة وتسجيل الغياب', 'ok');
    },
    'إغلاق الحصة'
  );
}

function showAttResult(r: { ok: boolean; msg: string }) {
  openModal(
    r.ok ? 'تم تسجيل الحضور' : 'تعذّر التسجيل',
    `<div style="text-align:center;padding:8px 0"><div style="font-size:2.6rem;color:var(--${r.ok ? 'green' : 'red'})">${ic(r.ok ? 'check' : 'x')}</div><p style="font-weight:700;color:var(--ink);margin:6px 0 14px">${esc(r.msg)}</p><button class="btn" onclick="window.SN.closeModal()">تمام</button></div>`
  );
  if (r.ok) refresh();
}

function staffScan() {
  if (!can('attendance')) return;
  openScanner(
    'مسح بطاقة الطالب',
    (raw) => {
      const m = String(raw).match(/^MSSTD\|(\d+)$/);
      const v = m ? m[1] : digits(raw);
      const s = v
        ? DB.students.find((x) => String(x.barcodeId || x.code) === v || String(x.code) === v)
        : undefined;
      if (!s || !inScopeStudent(s.code)) return showAttResult({ ok: false, msg: 'الطالب غير موجود أو خارج مجموعاتك' });
      const sess = DB.sessions.find((x) => x.open && x.groupId === s.groupId && x.date === todayISO());
      if (!sess) return showAttResult({ ok: false, msg: 'لا توجد حصة مفتوحة لمجموعة ' + short(s.name) });
      showAttResult(markPresent(s, sess, 'scan'));
    },
    'وجّه الكاميرا نحو الكود الخطي (الباركود) لبطاقة الطالب، أو اكتب كود الطالب.'
  );
}

function attDay() {
  const e = $('att-day');
  if (e) e.innerHTML = attDayHTML();
}

function attDayHTML() {
  const st = DB.students.filter((s) => s.groupId === AT.gid).sort((a, b) => a.code - b.code);
  if (!st.length) return empty('لا يوجد طلاب في المجموعة', 'users');
  return `<div class="tw"><table><thead><tr><th>الطالب</th><th>الحالة</th><th>تسجيل</th></tr></thead><tbody>${st
    .map((s) => {
      const a = DB.attendance.find((x) => x.studentCode === s.code && x.groupId === AT.gid && x.date === AT.date);
      return `<tr><td>${esc(s.name)}<div class="s sub" style="margin:0">${s.code}</div></td><td>${a ? stBadge(a) + (a.time ? ` <small class="sub">${fmtT(a.time)}</small>` : '') : badge('لم يُسجّل', 'gray')}</td>
      <td style="white-space:nowrap"><button class="btn green sm" onclick="window.SN.setAtt(${s.code},'present')">حاضر</button> <button class="btn yel sm" onclick="window.SN.attLate(${s.code})">متأخر</button> <button class="btn red sm" onclick="window.SN.setAtt(${s.code},'absent')">غائب</button> ${a ? `<button class="btn gray sm" onclick="window.SN.setAtt(${s.code},'clear')" aria-label="مسح">${ic('x')}</button>` : ''}</td></tr>`;
    })
    .join('')}</tbody></table></div>`;
}

function attLate(code: number) {
  openModal(
    'تسجيل تأخير',
    `<div class="fld"><label>التأخير بالدقائق</label><input id="late-m" class="in" inputmode="numeric" value="15" oninput="this.value=window.SN.digits(this.value)"></div><button class="btn full" onclick="window.SN.setAtt(${code},'late',Number(window.SN.digits(document.getElementById('late-m').value))||0);window.SN.closeModal()">حفظ</button>`
  );
}

function setAtt(code: number, status: 'present' | 'late' | 'absent' | 'clear', lateMin = 0) {
  if (!can('attendance') || !inScopeStudent(code)) return;
  const s = stu(code)!;
  const g = grp(AT.gid)!;
  const i = DB.attendance.findIndex((x) => x.studentCode === code && x.groupId === AT.gid && x.date === AT.date);
  const prev = i >= 0 ? DB.attendance[i] : null;
  if (status === 'clear') {
    if (i >= 0) DB.attendance.splice(i, 1);
  } else {
    const sess = DB.sessions.find((x) => x.groupId === AT.gid && x.date === AT.date);
    const start = (sess && sess.start) || g.time || '16:00';
    let time = '';
    let lm = 0;
    if (status !== 'absent') {
      lm = status === 'late' ? lateMin || 0 : 0;
      const [hh, mm] = start.split(':').map(Number);
      const t = new Date();
      t.setHours(hh, mm + lm, 0, 0);
      time = hm(t);
    }
    const rec: AttendanceItem = { id: prev ? prev.id : uid('a'), studentCode: code, groupId: AT.gid, date: AT.date, status, time, lateMin: lm, method: 'manual', sessionId: sess ? sess.id : null };
    if (prev) Object.assign(prev, rec);
    else DB.attendance.push(rec);
    if (status === 'absent' && (!prev || prev.status !== 'absent')) notify(code, 'absent', 'تنبيه غياب', `غاب ${s.name} عن حصة ${fmtD(AT.date)} (${grpLabel(g)}).`);
  }
  logAct('تسجيل ' + ({ present: 'حضور', late: 'تأخير', absent: 'غياب', clear: 'مسح حالة' })[status] + ' للطالب ' + s.name);
  save();
  attDay();
}

/* ---------- Staff: Grades ---------- */
const GR = { gid: '', title: '', subject: '', max: '100', date: todayISO() };
function grSync() {
  GR.title = val('gr-t');
  GR.subject = val('gr-s');
  GR.max = val('gr-m') || '100';
  GR.date = val('gr-d') || todayISO();
  const g = $('gr-g') as HTMLSelectElement | null;
  if (g) GR.gid = g.value;
}

VIEWS.staff.grades = () => {
  const gs = myGroups();
  const u = staffUser()!;
  if (!GR.gid || !gs.some((g) => g.id === GR.gid)) GR.gid = (gs[0] || {}).id || '';
  if (!GR.subject) GR.subject = u.subject || 'الفيزياء';
  const st = DB.students.filter((s) => s.groupId === GR.gid).sort((a, b) => a.code - b.code);
  const ids = myStudents().map((s) => s.code);
  const recent = DB.grades
    .filter((g) => ids.includes(g.studentCode) && (!GR.gid || stu(g.studentCode)?.groupId === GR.gid))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 25);

  return `<div class="h1">${ic('edit')} رصد الدرجات</div>
  <div class="card"><div class="fr"><div class="fld"><label>المجموعة</label><select id="gr-g" class="in" onchange="window.SN.grSync();window.SN.refresh()">${groupOptions(gs, GR.gid)}</select></div><div class="fld"><label>عنوان الاختبار / الدرجة</label><input id="gr-t" class="in" placeholder="مثال: اختبار الباب الثاني" value="${esc(GR.title)}"></div></div>
   <div class="g3"><div class="fld"><label>المادة</label><input id="gr-s" class="in" value="${esc(GR.subject)}"></div><div class="fld"><label>الدرجة النهائية</label><input id="gr-m" class="in" inputmode="decimal" value="${esc(GR.max)}"></div><div class="fld"><label>التاريخ</label><input id="gr-d" type="date" class="in" value="${GR.date}"></div></div>
   ${
     st.length
       ? `<div class="tw"><table><thead><tr><th>الطالب</th><th style="width:140px">الدرجة</th></tr></thead><tbody>${st.map((s) => `<tr><td>${esc(s.name)}<div class="sub" style="margin:0">${s.code}</div></td><td><input class="in gr-in" data-c="${s.code}" inputmode="decimal" placeholder="—" style="padding:6px 10px"></td></tr>`).join('')}</tbody></table></div><button class="btn full" style="margin-top:12px" onclick="window.SN.saveGrades()">${ic('check')} حفظ الدرجات</button>`
       : empty('لا يوجد طلاب في المجموعة', 'users')
   }</div>
  <div class="card"><div class="card-h">${ic('award')} آخر الدرجات المسجلة</div>${
    recent.length
      ? `<div class="tw"><table><thead><tr><th>الطالب</th><th>الاختبار</th><th>التاريخ</th><th>الدرجة</th><th></th></tr></thead><tbody>${recent.map((g) => `<tr><td>${esc(short(stu(g.studentCode)?.name || 'طالب محذوف'))}</td><td>${esc(g.title)}</td><td>${fmtDs(g.date)}</td><td><b>${g.score}</b>/${g.max}</td><td style="white-space:nowrap"><button class="btn out sm" onclick="window.SN.gradeEdit('${jsArg(g.id)}')">${ic('edit')}</button> <button class="btn out sm" style="color:var(--red)" onclick="window.SN.gradeDel('${jsArg(g.id)}')">${ic('trash')}</button></td></tr>`).join('')}</tbody></table></div>`
      : empty('لا توجد درجات', 'edit')
  }</div>`;
};

function saveGrades() {
  if (!can('grades')) return;
  grSync();
  const max = Number(toEn(GR.max).replace(',', '.'));
  if (!GR.title) return toast('اكتب عنوان الاختبار', 'err');
  if (!(max > 0)) return toast('الدرجة النهائية لازم تكون أكبر من صفر', 'err');
  let n = 0;
  let bad = 0;
  document.querySelectorAll<HTMLInputElement>('.gr-in').forEach((i) => {
    const raw = toEn(i.value).replace(',', '.').trim();
    if (raw === '') return;
    const sc = Number(raw);
    if (isNaN(sc) || sc < 0 || sc > max) {
      bad++;
      i.style.borderColor = 'var(--red)';
      return;
    }
    const code = Number(i.dataset.c);
    const ex = DB.grades.find((g) => g.studentCode === code && g.title === GR.title && g.date === GR.date && g.source === 'manual');
    if (ex) {
      ex.score = sc;
      ex.max = max;
      ex.subject = GR.subject;
    } else {
      DB.grades.push({ id: uid('g'), studentCode: code, title: GR.title, subject: GR.subject, score: sc, max, date: GR.date, source: 'manual' });
      const stuObj = stu(code);
      if (stuObj) notify(code, 'grade', 'درجة جديدة', `حصل ${stuObj.name} على ${sc} من ${max} في «${GR.title}».`);
    }
    n++;
  });
  if (bad) return toast(`يوجد ${bad} درجة غير صحيحة`, 'err');
  if (!n) return toast('اكتب درجة واحدة على الأقل', 'err');
  logAct('رصد ' + n + ' درجة: ' + GR.title);
  save();
  GR.title = '';
  refresh();
  toast(`تم حفظ ${n} درجة`, 'ok');
}

function gradeEdit(id: string) {
  const g = DB.grades.find((x) => x.id === id);
  if (!g) return;
  openModal(
    'تعديل درجة',
    `<div class="fld"><label>العنوان</label><input id="ge-t" class="in" value="${esc(g.title)}"></div><div class="fr"><div class="fld"><label>الدرجة</label><input id="ge-s" class="in" inputmode="decimal" value="${g.score}"></div><div class="fld"><label>من</label><input id="ge-m" class="in" inputmode="decimal" value="${g.max}"></div></div><button class="btn full" onclick="window.SN.gradeSave('${id}')">حفظ</button>`
  );
}

function gradeSave(id: string) {
  const g = DB.grades.find((x) => x.id === id);
  if (!g) return;
  const sc = Number(toEn(val('ge-s')));
  const mx = Number(toEn(val('ge-m')));
  if (isNaN(sc) || !(mx > 0) || sc < 0 || sc > mx) return toast('الدرجة غير صحيحة', 'err');
  g.title = val('ge-t') || g.title;
  g.score = sc;
  g.max = mx;
  save();
  closeModal();
  refresh();
}

function gradeDel(id: string) {
  ask(
    'حذف الدرجة؟',
    () => {
      DB.grades = DB.grades.filter((g) => g.id !== id);
      save();
      refresh();
    },
    'حذف'
  );
}

/* ---------- Question Builder ---------- */
let QN = 0;
function qBlock(q?: QuestionItem) {
  const n = ++QN;
  const item: QuestionItem = q || { q: '', choices: ['', '', '', ''], answer: 0, points: 1, level: 'level1', explain: '' };
  const lvl: QuestionLevel = item.level === 'level2' || item.level === 'legend' ? item.level : 'level1';
  const ch = [...item.choices];
  while (ch.length < 4) ch.push('');
  return `<div class="qblock"><div class="row sp"><b>سؤال</b><button class="btn out sm" style="color:var(--red)" onclick="this.closest('.qblock').remove()" aria-label="حذف السؤال">${ic('trash')}</button></div>
  <textarea class="in q-text" rows="2" placeholder="نص السؤال">${esc(item.q)}</textarea>
  ${ch.map((c, i) => `<div class="qopt"><input type="radio" name="qr${n}" ${item.answer === i ? 'checked' : ''} aria-label="الإجابة الصحيحة"><input class="in q-ch" placeholder="الاختيار ${i + 1}" value="${esc(c)}"></div>`).join('')}
  <div class="sn-q-meta">
    <div class="row" style="gap:6px">
      <span class="sub" style="margin:0">المستوى</span>
      <select class="in q-lvl" style="width:auto;min-width:130px;padding:6px 10px">
        <option value="level1" ${lvl === 'level1' ? 'selected' : ''}>Level 1 (أساسي)</option>
        <option value="level2" ${lvl === 'level2' ? 'selected' : ''}>Level 2 (متوسط)</option>
        <option value="legend" ${lvl === 'legend' ? 'selected' : ''}>Legend (متقدم)</option>
      </select>
    </div>
    <div class="row" style="gap:6px">
      <span class="sub" style="margin:0">الدرجة</span>
      <input class="in q-pts" style="width:74px" inputmode="numeric" value="${item.points || 1}">
    </div>
  </div>
  <input class="in q-exp" style="margin-top:8px" placeholder="التغذية الراجعة / شرح مبسط لسبب صحة الإجابة (يظهر فور الحل)..." value="${esc(item.explain || '')}">
  </div>`;
}

const qEditor = (list?: QuestionItem[]) => `<div class="card-h" style="margin-top:6px">الأسئلة <span class="sp"></span><button class="btn out sm" onclick="window.SN.addQ()">${ic('plus')} سؤال</button></div><div id="q-list">${(list || []).map(qBlock).join('')}</div>`;
function addQ() {
  $('q-list')?.insertAdjacentHTML('beforeend', qBlock());
}

function collectQ() {
  const out: QuestionItem[] = [];
  let bad = 0;
  document.querySelectorAll('#q-list .qblock').forEach((b) => {
    const t = (b.querySelector('.q-text') as HTMLTextAreaElement).value.trim();
    const chs = Array.from(b.querySelectorAll<HTMLInputElement>('.q-ch')).map((i) => i.value.trim());
    const ans = Array.from(b.querySelectorAll<HTMLInputElement>('input[type=radio]')).findIndex((r) => r.checked);
    const filled = chs.filter(Boolean).length;
    if (!t && !filled) return;
    if (!t || filled < 2 || ans < 0 || !chs[ans]) {
      bad++;
      return;
    }
    const choices: string[] = [];
    let na = 0;
    chs.forEach((c, i) => {
      if (c) {
        if (i === ans) na = choices.length;
        choices.push(c);
      }
    });
    const rawLvl = (b.querySelector('.q-lvl') as HTMLSelectElement | null)?.value;
    const level: QuestionLevel = rawLvl === 'level2' || rawLvl === 'legend' ? rawLvl : 'level1';
    const explain = ((b.querySelector('.q-exp') as HTMLInputElement | null)?.value || '').trim();
    out.push({
      q: t,
      choices,
      answer: na,
      points: Number(digits((b.querySelector('.q-pts') as HTMLInputElement).value)) || 1,
      level,
      explain
    });
  });
  return { out, bad };
}

function toggleAllTg() {
  const boxes = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="tg"]'));
  if (!boxes.length) return;
  const allOn = boxes.every((b) => b.checked);
  boxes.forEach((b) => {
    b.checked = !allOn;
  });
}

const targetGroups = (sel?: string[]) => {
  const g = myGroups();
  const checks = groupChecks(g, sel && sel.length ? sel : g.length === 1 ? [g[0].id] : [], 'tg');
  return g.length > 1
    ? `<div style="margin-bottom:6px"><button type="button" class="btn out sm" onclick="window.SN.toggleAllTg()">${ic('check')} تحديد / إلغاء كل المجموعات</button></div>` + checks
    : checks;
};
const scopeLists = <T extends { groupIds: string[] }>(arr: T[]): T[] => {
  const ids = myGroups().map((g) => g.id);
  return arr.filter((x) => !x.groupIds.length || x.groupIds.some((i) => ids.includes(i)));
};
const gNames = (ids?: string[]) => (ids && ids.length ? ids.map((i) => (grp(i) || {}).name).filter(Boolean).join('، ') : 'كل المجموعات');

/* ---------- Staff: Lectures ---------- */
function lectureWatchStats(l: LectureItem) {
  const targets = myStudents().filter((s) => s.active !== false && forGroup(l, s));
  const completed: { s: StudentItem; vp: VideoProgressItem }[] = [];
  const watching: { s: StudentItem; vp: VideoProgressItem }[] = [];
  const notStarted: StudentItem[] = [];
  for (const s of targets) {
    const vp = DB.videoProgress?.[String(s.code)]?.[l.id] || null;
    if (isLectureCompleted(vp)) {
      completed.push({ s, vp: vp! });
    } else if (vp && vp.time > 2) {
      watching.push({ s, vp });
    } else {
      notStarted.push(s);
    }
  }
  return { targets, completed, watching, notStarted };
}

function openLecViewsModal(lecId: string) {
  const l = DB.lectures.find((x) => x.id === lecId);
  if (!l) return;
  const st = lectureWatchStats(l);
  const pct = st.targets.length ? Math.round(((st.completed.length + st.watching.length) / st.targets.length) * 100) : 0;
  openModal(
    'تقرير مشاهدة المحاضرة — ' + esc(l.title),
    `<div class="g3" style="margin-bottom:12px">
      <div class="stat"><div class="n" style="color:var(--green)">${st.completed.length}</div><div class="l">أكملوا المحاضرة</div></div>
      <div class="stat"><div class="n" style="color:var(--amber)">${st.watching.length}</div><div class="l">قيد المشاهدة</div></div>
      <div class="stat"><div class="n" style="color:var(--red)">${st.notStarted.length}</div><div class="l">لم يشاهدوا بعد (${pct}% تفاعل)</div></div>
    </div>
    ${
      st.completed.length
        ? `<div class="card"><div class="card-h">${ic('check')} أكملوا الدرس (${st.completed.length})</div>${st.completed
            .map(({ s }) => `<div class="list-i"><div class="m"><div class="t">${esc(s.name)}</div><div class="s">${esc(grp(s.groupId)?.name || '')}</div></div>${badge('مكتمل ✓', 'green')}</div>`)
            .join('')}</div>`
        : ''
    }
    ${
      st.watching.length
        ? `<div class="card"><div class="card-h">${ic('clock')} بدأوا المشاهدة (${st.watching.length})</div>${st.watching
            .map(({ s, vp }) => `<div class="list-i"><div class="m"><div class="t">${esc(s.name)}</div><div class="s">${esc(grp(s.groupId)?.name || '')}</div></div>${badge(`عند ${fmtSec(vp.time)}${vp.duration > 0 ? ' / ' + fmtSec(vp.duration) : ''}`, 'amber')}</div>`)
            .join('')}</div>`
        : ''
    }
    <div class="card"><div class="card-h">${ic('users')} لم يشاهدوا المحاضرة بعد (${st.notStarted.length})</div>${
      st.notStarted.length
        ? st.notStarted
            .map((s) => `<div class="list-i"><div class="m"><div class="t">${esc(s.name)}</div><div class="s">${esc(grp(s.groupId)?.name || '')} · كود ${s.code}</div></div>${badge('لم يبدأ', 'red')}</div>`)
            .join('')
        : '<div class="note ok">ما شاء الله! جميع طلاب المجموعة شاهدوا المحاضرة.</div>'
    }</div>`,
    true
  );
}

VIEWS.staff.lectures = () => {
  const l = scopeLists(DB.lectures).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return (
    `<div class="h1">${ic('video')} المحاضرات والشرح <span class="sp"></span><button class="btn sm" onclick="window.SN.lecForm()">${ic('plus')} محاضرة جديدة</button></div>` +
    (l.length
      ? l
          .map((x) => {
            const normV = normalizeVideoInput(x.videoUrl || '');
            const isYt = !!ytId(normV);
            const isVm = !!vimeoEmbedUrl(normV);
            const isGd = !!gdriveEmbedUrl(normV);
            const isLocal = /^\/api\/videos\//.test(x.videoUrl || '');
            const vidBadge = x.videoUrl
              ? isYt
                ? badge('يوتيوب (غير مُدرج / عام)', 'blue')
                : isVm
                  ? badge('Vimeo (غير مُدرج / عام)', 'blue')
                  : isGd
                    ? badge('Google Drive', 'blue')
                    : isLocal
                      ? badge('فيديو مرفوع', 'blue')
                      : badge('فيديو مدمج', 'blue')
              : '';
            const st = lectureWatchStats(x);
            const chapCount = extractLectureChapters(x).length;
            return `<div class="card"><div class="row sp"><div style="flex:1;min-width:200px"><div style="font-weight:800;color:var(--ink)">${esc(x.title)}</div><div class="sub" style="margin:2px 0 6px">${esc(x.subject || '')} · ${esc(gNames(x.groupIds))}</div><div class="row">${vidBadge}${x.support ? badge('دعم وملاحظات', 'teal') : ''}${chapCount ? badge(chapCount + ' فصل زمني', 'teal') : ''}${(x.questions || []).length ? badge(x.questions.length + ' سؤال', 'amber') : ''}${st.targets.length ? badge(`${st.completed.length + st.watching.length}/${st.targets.length} شاهدوا`, st.completed.length ? 'green' : 'gray') : ''}</div></div>
   <div class="row"><button class="btn out sm" onclick="window.SN.openLecViewsModal('${jsArg(x.id)}')">${ic('users')} المشاهدات</button>${x.videoUrl ? `<button class="btn out sm" onclick="window.SN.vpPreview('${jsArg(x.id)}')">${ic('play')} معاينة</button>` : ''}<button class="btn out sm" onclick="window.SN.lecForm('${jsArg(x.id)}')">${ic('edit')} تعديل</button><button class="btn out sm" style="color:var(--red)" onclick="window.SN.lecDel('${jsArg(x.id)}')">${ic('trash')}</button></div></div></div>`;
          })
          .join('')
      : empty('لا توجد محاضرات — أضف أول محاضرة', 'video'))
  );
};

function vpPreview(lecId: string) {
  const l = DB.lectures.find((x) => x.id === lecId);
  if (!l || !l.videoUrl) return;
  openModal('معاينة المشغل المحمي — ' + esc(l.title), videoHTML(l.videoUrl, l.title, l.id), true);
  initVideoPlayers();
}

function uploadLecVideo(inp: HTMLInputElement) {
  const file = inp.files?.[0];
  if (!file) return;
  const statusEl = $('lf-v-status');
  const urlEl = $('lf-v') as HTMLInputElement | null;
  const saveBtn = $('lf-save-btn') as HTMLButtonElement | null;

  if (file.size > 600 * 1024 * 1024) {
    toast('حجم الفيديو يتجاوز 600 ميجابايت', 'err');
    inp.value = '';
    return;
  }

  if (saveBtn) saveBtn.disabled = true;
  if (statusEl) {
    statusEl.innerHTML = `<div class="sn-vup-prog"><span>جاري رفع الفيديو إلى مشغل المنصة الخاص… <b id="lf-v-pct">0%</b></span><div class="bar"><i id="lf-v-bar" style="width:0%;background:var(--teal)"></i></div></div>`;
  }

  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/lectures/upload-video', true);
  if (authToken) xhr.setRequestHeader('Authorization', 'Bearer ' + authToken);
  xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
  xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

  xhr.upload.onprogress = (ev) => {
    if (!ev.lengthComputable) return;
    const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
    const pctEl = $('lf-v-pct');
    const barEl = $('lf-v-bar');
    if (pctEl) pctEl.textContent = pct + '%';
    if (barEl) (barEl as HTMLElement).style.width = pct + '%';
  };

  xhr.onload = () => {
    if (saveBtn) saveBtn.disabled = false;
    let res: { ok?: boolean; url?: string; error?: string } = {};
    try {
      res = JSON.parse(xhr.responseText || '{}');
    } catch {
      res = {};
    }
    if (xhr.status >= 200 && xhr.status < 300 && res.url) {
      if (urlEl) urlEl.value = res.url;
      if (statusEl) {
        statusEl.innerHTML = `<div class="note ok">${ic('check')}<span>تم رفع الفيديو بنجاح — سيعمل مباشرة داخل مشغل Super Nova الخاص</span></div>`;
      }
      toast('تم رفع فيديو المحاضرة للمنصة بنجاح', 'ok');
    } else {
      if (statusEl) {
        statusEl.innerHTML = `<div class="note red">${esc(res.error || 'تعذر رفع ملف الفيديو')}</div>`;
      }
      toast(res.error || 'تعذر رفع الفيديو', 'err');
    }
  };

  xhr.onerror = () => {
    if (saveBtn) saveBtn.disabled = false;
    if (statusEl) statusEl.innerHTML = '<div class="note red">فشل الاتصال أثناء رفع الفيديو</div>';
    toast('فشل الاتصال أثناء رفع الفيديو', 'err');
  };

  xhr.send(file);
}

function previewLecVideo(raw: string) {
  const box = $('lf-v-yt-preview');
  if (!box) return;
  const clean = normalizeVideoInput(raw);
  if (!clean) {
    box.innerHTML = '';
    return;
  }
  const y = ytId(clean);
  if (y) {
    box.innerHTML = `<div class="sn-yt-preview">
      <div class="sn-yt-thumb-wrap">
        <img src="https://i.ytimg.com/vi/${esc(y)}/hqdefault.jpg" alt="معاينة المحاضرة" />
        <span class="sn-yt-thumb-logo">${snLogoSvg()}</span>
      </div>
      <div>
        <b>${snLogoSvg()} تم ربط رابط اليوتيوب (العادي أو غير المُدرج) بمشغل Super Nova</b>
        <small>يعمل سواء كان الفيديو <b>عامًا (عادي)</b> أو <b>غير مُدرج (Unlisted)</b> داخل مشغل المنصة بشعار Super Nova فقط، مع تفعيل حفظ وقت التوقف تلقائيًا.</small>
      </div>
    </div>`;
    return;
  }
  if (vimeoEmbedUrl(clean)) {
    box.innerHTML = `<div class="note ok" style="margin-top:8px">${ic('check')}<span>تم التعرف على رابط Vimeo (العادي أو غير المُدرج بكود الخصوصية) — سيُعرض محميًا داخل المشغل.</span></div>`;
    return;
  }
  if (gdriveEmbedUrl(clean)) {
    box.innerHTML = `<div class="note ok" style="margin-top:8px">${ic('check')}<span>تم التعرف على رابط Google Drive (عادي أو مشارك بالرابط) — سيُعرض محميًا داخل مشغل Super Nova.</span></div>`;
    return;
  }
  if (loomEmbedUrl(clean) || dailymotionEmbedUrl(clean) || streamableEmbedUrl(clean) || bunnyOrCfEmbedUrl(clean)) {
    box.innerHTML = `<div class="note ok" style="margin-top:8px">${ic('check')}<span>تم التعرف على رابط منصة الفيديو بنجاح — سيُعرض داخل مشغل Super Nova.</span></div>`;
    return;
  }
  if (archiveEmbedUrl(clean)) {
    box.innerHTML = `<div class="note ok" style="margin-top:8px">${ic('check')}<span>تم التعرف على رابط Archive.org (استضافة مجانية مدى الحياة) — سيُعرض داخل مشغل Super Nova.</span></div>`;
    return;
  }
  if (isDirectVideoUrl(clean)) {
    box.innerHTML = `<div class="note ok" style="margin-top:8px">${ic('check')}<span>تم ربط ملف الفيديو المباشر — سيعمل داخل مشغل Super Nova بشعار المنصة وتحكم كامل بالسرعة وحفظ الدقيقة.</span></div>`;
    return;
  }
  box.innerHTML = `<div class="note red" style="margin-top:8px">${ic('x')}<span>هذا الرابط غير مدعوم — يُرجى استخدام رابط يوتيوب (غير مُدرج أو عام)، Vimeo، Google Drive، Loom، أو رابط فيديو MP4 مباشر.</span></div>`;
}

function lecForm(id = '') {
  if (!can('lectures')) return;
  const l = id ? DB.lectures.find((x) => x.id === id) : null;
  const u = staffUser()!;
  const hasInternalVid = !!(l && /^\/api\/videos\//.test(l.videoUrl || ''));
  openModal(
    l ? 'تعديل المحاضرة' : 'محاضرة جديدة',
    `<div class="fr"><div class="fld"><label>اسم المحاضرة</label><input id="lf-t" class="in" value="${esc(l ? l.title : '')}"></div><div class="fld"><label>المادة</label><input id="lf-s" class="in" value="${esc(l ? l.subject : u.subject || 'الفيزياء')}"></div></div>
    <div class="fld"><label>المجموعات</label>${targetGroups(l?.groupIds)}</div>
    <div class="sn-vup-box">
      <div class="sn-vup-head">
        <b>${snLogoSvg()} فيديو المحاضرة — يوتيوب غير مُدرج ومنصات الفيديو</b>
        <label class="btn out sm" style="cursor:pointer">${ic('upload')} أو رفع ملف من جهازك<input type="file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v" hidden onchange="window.SN.uploadLecVideo(this)"></label>
      </div>
      <div class="fld" style="margin:8px 0 0">
        <label>رابط الفيديو (يوتيوب غير مُدرج أو عام / Vimeo / Drive / Loom / MP4 / كود iframe)</label>
        <input id="lf-v" class="in" dir="ltr" placeholder="الصق رابط يوتيوب غير مُدرج أو Vimeo أو Google Drive أو ملف MP4 مباشر..." value="${esc(l ? l.videoUrl : '')}" oninput="window.SN.previewLecVideo(this.value)">
      </div>
      <div class="sub" style="margin:6px 0 0;font-size:.78rem">يدعم المشغل <b>الرابط غير المُدرج (Unlisted)</b> والعام على يوتيوب وVimeo وGoogle Drive وLoom وDailymotion وStreamable وArchive.org وملفات MP4/WebM المباشرة أو الرفع من جهازك.</div>
      <div id="lf-v-status">${hasInternalVid ? `<div class="note ok">${ic('check')}<span>فيديو مرفوع مباشرة داخل مشغل المنصة</span></div>` : ''}</div>
      <div id="lf-v-yt-preview"></div>
    </div>
    <div class="fld"><label>وصف المحاضرة</label><textarea id="lf-d" class="in" rows="2">${esc(l ? l.desc : '')}</textarea></div>
    <div class="fld"><label>الدعم والملاحظات (أو فصول زمنية للفيديو)</label><textarea id="lf-n" class="in" rows="4" placeholder="مثال فصول تلقائية:\n00:00 مقدمة الدرس\n04:30 شرح قانون أوم\n11:20 حل مسألة شاملة">${esc(l ? l.support : '')}</textarea><small class="sub" style="margin:4px 0 0;display:block">فكرة ذكية: أي سطر يبدأ بتوقيت مثل <b>04:30 شرح القانون</b> يتحول تلقائيًا إلى زر قفز سريع للطلاب أسفل الفيديو.</small></div>
    <div class="fld"><label>روابط إضافية (سطر لكل رابط: العنوان | الرابط)</label><textarea id="lf-l" class="in" rows="2" dir="ltr" placeholder="ملف PDF | https://...">${esc(l ? (l.links || []).map((k) => k.title + ' | ' + k.url).join('\n') : '')}</textarea></div>
    ${qEditor(l ? l.questions : [])}
    <button id="lf-save-btn" class="btn full" style="margin-top:12px" onclick="window.SN.lecSave('${jsArg(id)}')">حفظ المحاضرة</button>`,
    true
  );
  if (l?.videoUrl) previewLecVideo(l.videoUrl);
}

function lecSave(id: string) {
  const title = val('lf-t');
  const gids = checked('tg');
  const q = collectQ();
  if (!title) return toast('اكتب اسم المحاضرة', 'err');
  if (!gids.length) return toast('اختر مجموعة واحدة على الأقل', 'err');
  if (q.bad) return toast(`يوجد ${q.bad} سؤال ناقص`, 'err');
  const v = stripMediaToken(normalizeVideoInput(val('lf-v')));
  if (v && !isSupportedLectureVideo(v)) {
    return toast('أدخل رابط فيديو مدعوم (يوتيوب غير مُدرج أو عام، Vimeo، Drive، أو ملف فيديو مباشر)', 'err');
  }
  const links = val('lf-l')
    .split('\n')
    .map((x) => x.split('|'))
    .map((p) => {
      const rawU = (p[1] !== undefined ? p[1] : p[0]).trim();
      const normalizedU = safeLinkUrl(rawU) || safeUrl(normalizeVideoInput(rawU));
      return { title: (p[1] !== undefined ? p[0] : 'رابط').trim(), url: normalizedU };
    })
    .filter((k) => !!k.url);
  const d = { title, subject: val('lf-s'), groupIds: gids, videoUrl: v, desc: val('lf-d'), support: val('lf-n'), links, questions: q.out };
  if (id) {
    const target = DB.lectures.find((x) => x.id === id);
    if (target) Object.assign(target, d);
    else DB.lectures.push({ id: uid('l'), createdBy: S.code || 'owner', createdAt: new Date().toISOString(), ...d });
  } else {
    DB.lectures.push({ id: uid('l'), createdBy: S.code || 'owner', createdAt: new Date().toISOString(), ...d });
  }
  logAct('حفظ محاضرة: ' + title);
  save();
  closeModal();
  refresh();
  toast('تم حفظ المحاضرة', 'ok');
}

function lecDel(id: string) {
  ask('حذف المحاضرة؟', () => {
    DB.lectures = DB.lectures.filter((x) => x.id !== id);
    save();
    refresh();
  }, 'حذف');
}

/* ---------- Staff: Homework ---------- */
VIEWS.staff.homework = () => {
  const l = scopeLists(DB.homework).sort((a, b) => (a.due < b.due ? 1 : -1));
  return (
    `<div class="h1">${ic('clip')} الواجبات <span class="sp"></span><button class="btn sm" onclick="window.SN.hwAdmForm()">${ic('plus')} واجب جديد</button></div>` +
    (l.length
      ? l
          .map((h) => {
            const n = DB.submissions.filter((x) => x.hwId === h.id).length;
            const tot = DB.students.filter((s) => forGroup(h, s)).length;
            return `<div class="card"><div class="row sp"><div style="flex:1;min-width:200px"><div style="font-weight:800;color:var(--ink)">${esc(h.title)}</div><div class="sub" style="margin:2px 0 6px">${esc(h.subject || '')} · ${esc(gNames(h.groupIds))} · آخر موعد ${fmtDs(h.due)}</div><div class="row">${badge(n + ' من ' + tot + ' سلّموا', n === tot && tot ? 'green' : 'gray')}${h.due < todayISO() ? badge('انتهى الموعد', 'orange') : ''}</div></div>
            <div class="row"><button class="btn out sm" onclick="window.SN.hwSubs('${h.id}')">${ic('check')} التسليمات والدرجات</button><button class="btn out sm" onclick="window.SN.hwAdmForm('${h.id}')">${ic('edit')}</button><button class="btn out sm" style="color:var(--red)" onclick="window.SN.hwDel('${h.id}')">${ic('trash')}</button></div></div></div>`;
          })
          .join('')
      : empty('لا توجد واجبات', 'clip'))
  );
};

function hwAdmForm(id = '') {
  if (!can('homework')) return;
  const h = id ? DB.homework.find((x) => x.id === id) : null;
  const u = staffUser()!;
  openModal(
    h ? 'تعديل الواجب' : 'واجب جديد',
    `<div class="fld"><label>عنوان الواجب</label><input id="hf-t" class="in" value="${esc(h ? h.title : '')}"></div>
    <div class="fr"><div class="fld"><label>المادة</label><input id="hf-s" class="in" value="${esc(h ? h.subject : u.subject || 'الفيزياء')}"></div><div class="fld"><label>آخر موعد للتسليم</label><input id="hf-d" type="date" class="in" value="${h ? h.due : iso(addDays(new Date(), 3))}"></div></div>
    <div class="fld"><label>المجموعات</label>${targetGroups(h?.groupIds)}</div>
    <div class="fld"><label>التفاصيل</label><textarea id="hf-n" class="in" rows="3">${esc(h ? h.desc : '')}</textarea></div>
    <div class="fld"><label>رابط (اختياري)</label><input id="hf-l" class="in" dir="ltr" placeholder="https://..." value="${esc(h ? h.link : '')}"></div>
    <button class="btn full" onclick="window.SN.hwAdmSave('${id}')">حفظ الواجب</button>`
  );
}

function hwAdmSave(id: string) {
  const title = val('hf-t');
  const gids = checked('tg');
  if (!title) return toast('اكتب عنوان الواجب', 'err');
  if (!gids.length) return toast('اختر مجموعة واحدة على الأقل', 'err');
  const lk = val('hf-l');
  if (lk && !safeUrl(lk)) return toast('الرابط لازم يبدأ بـ https://', 'err');
  const d = { title, subject: val('hf-s'), due: val('hf-d') || todayISO(), groupIds: gids, desc: val('hf-n'), link: lk };
  if (id) {
    const target = DB.homework.find((x) => x.id === id);
    if (target) Object.assign(target, d);
    else DB.homework.push({ id: uid('h'), createdBy: S.code || 'owner', createdAt: todayISO(), ...d });
  } else {
    DB.homework.push({ id: uid('h'), createdBy: S.code || 'owner', createdAt: todayISO(), ...d });
  }
  logAct('حفظ واجب: ' + title);
  save();
  closeModal();
  refresh();
  toast('تم حفظ الواجب', 'ok');
}

function hwDel(id: string) {
  ask('حذف الواجب وتسليماته؟', () => {
    DB.homework = DB.homework.filter((x) => x.id !== id);
    DB.submissions = DB.submissions.filter((x) => x.hwId !== id);
    save();
    refresh();
  }, 'حذف');
}

function hwSubs(id: string) {
  const h = DB.homework.find((x) => x.id === id);
  if (!h) return;
  const ids = myStudents().map((s) => s.code);
  const st = DB.students.filter((s) => forGroup(h, s) && ids.includes(s.code)).sort((a, b) => a.code - b.code);
  openModal(
    'تسليمات: ' + esc(h.title),
    st.length
      ? `<div class="tw"><table><thead><tr><th>الطالب</th><th>الحالة</th><th>ملاحظته</th><th style="width:90px">الدرجة</th></tr></thead><tbody>${st
          .map((s) => {
            const sb = subOf(id, s.code);
            return `<tr><td>${esc(short(s.name))}</td><td>${sb ? badge('سلّم', 'green') : badge('لم يسلّم', 'red')}</td><td style="font-size:.8rem">${sb ? esc(sb.note || '—') : '—'}</td><td>${sb ? `<input class="in hs-in" data-c="${s.code}" style="padding:5px 8px" value="${esc(sb.grade || '')}">` : '—'}</td></tr>`;
          })
          .join('')}</tbody></table></div><button class="btn full" style="margin-top:12px" onclick="window.SN.hwGrades('${id}')">حفظ الدرجات</button>`
      : empty('لا يوجد طلاب', 'users'),
    true
  );
}

function hwGrades(id: string) {
  document.querySelectorAll<HTMLInputElement>('.hs-in').forEach((i) => {
    const sb = subOf(id, Number(i.dataset.c));
    if (sb) sb.grade = i.value.trim();
  });
  save();
  closeModal();
  toast('تم حفظ الدرجات', 'ok');
}

/* ---------- Staff: Exams ---------- */
VIEWS.staff.exams = () => {
  const l = scopeLists(DB.exams).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return (
    `<div class="h1">${ic('file')} الاختبارات التفاعلية <span class="sp"></span><button class="btn out sm" onclick="window.SN.openExamAlertsModal()">${ic('bell')} تنبيهات الخروج (${(DB.examAlerts || []).length})</button><button class="btn sm" onclick="window.SN.examForm()">${ic('plus')} اختبار جديد</button></div>` +
    `<div id="sn-staff-alerts-host">${renderStaffExamAlertsBanner(false)}</div>` +
    (l.length
      ? l
          .map((e) => {
            const n = DB.attempts.filter((a) => a.examId === e.id && a.finishedAt).length;
            const warns = (DB.examAlerts || []).filter((al) => al.examId === e.id).length;
            return `<div class="card"><div class="row sp" style="align-items:flex-start"><div style="flex:1;min-width:200px"><div style="font-weight:800;color:var(--ink)">${esc(e.title)}</div><div class="sub" style="margin:2px 0 6px">${esc(e.subject || '')} · ${esc(gNames(e.groupIds))}</div><div class="row" style="gap:6px">${badge(e.questions.length + ' سؤال', 'amber')}${badge(e.duration + ' دقيقة', 'blue')}${badge(n + ' سلّموا', 'gray')}${badge(e.open ? 'مفتوح للطلاب' : 'مغلق', e.open ? 'green' : 'red')}${warns ? badge(warns + ' إنذار خروج', 'red') : ''}${examLevelsSummary(e.questions)}</div></div>
            <div class="row"><button class="btn out sm" onclick="window.SN.examResults('${e.id}')">${ic('trophy')} النتائج والترتيب</button><button class="btn out sm" onclick="window.SN.examToggle('${e.id}')">${e.open ? 'إغلاق' : 'فتح'}</button><button class="btn out sm" onclick="window.SN.examForm('${e.id}')">${ic('edit')}</button><button class="btn out sm" style="color:var(--red)" onclick="window.SN.examDel('${e.id}')">${ic('trash')}</button></div></div></div>`;
          })
          .join('')
      : empty('لا توجد اختبارات — أنشئ أول اختبار تفاعلي', 'file'))
  );
};

function examForm(id = '') {
  if (!can('exams')) return;
  const e = id ? DB.exams.find((x) => x.id === id) : null;
  const u = staffUser()!;
  openModal(
    e ? 'تعديل الاختبار' : 'اختبار تفاعلي جديد',
    `<div class="fr"><div class="fld"><label>عنوان الاختبار</label><input id="ef-t" class="in" value="${esc(e ? e.title : '')}"></div><div class="fld"><label>المادة</label><input id="ef-s" class="in" value="${esc(e ? e.subject : u.subject || 'الفيزياء')}"></div></div>
    <div class="fld"><label>المجموعات</label>${targetGroups(e?.groupIds)}</div>
    <div class="fr"><div class="fld"><label>المدة (بالدقائق)</label><input id="ef-d" class="in" inputmode="numeric" value="${e ? e.duration : 15}" oninput="this.value=window.SN.digits(this.value)"></div>
     <div class="fld"><label>إعدادات الاختبار</label>
       <label class="chk"><input type="checkbox" id="ef-o" ${!e || e.open ? 'checked' : ''}> مفتوح للطلاب</label>
       <label class="chk"><input type="checkbox" id="ef-i" ${!e || e.instantFeedback !== false ? 'checked' : ''}> التصحيح الفوري مع التغذية الراجعة</label>
       <label class="chk"><input type="checkbox" id="ef-r" ${!e || e.allowRetake !== false ? 'checked' : ''}> السماح بإعادة الاختبار للطالب</label>
       <label class="chk"><input type="checkbox" id="ef-a" ${!e || e.showAnswers ? 'checked' : ''}> إظهار الإجابات والشرح بعد التسليم</label>
     </div></div>
    ${qEditor(e ? e.questions : [{ q: '', choices: ['', '', '', ''], answer: 0, points: 1, level: 'level1', explain: '' }])}
    <button class="btn full" style="margin-top:12px" onclick="window.SN.examSave('${id}')">حفظ الاختبار</button>`,
    true
  );
}

function examSave(id: string) {
  const title = val('ef-t');
  const gids = checked('tg');
  const q = collectQ();
  const dur = Number(digits(val('ef-d')));
  if (!title) return toast('اكتب عنوان الاختبار', 'err');
  if (!gids.length) return toast('اختر مجموعة واحدة على الأقل', 'err');
  if (!(dur > 0)) return toast('حدد مدة الاختبار', 'err');
  if (q.bad) return toast(`يوجد ${q.bad} سؤال ناقص`, 'err');
  if (!q.out.length) return toast('أضف سؤال واحد على الأقل', 'err');
  const d: Partial<ExamItem> = {
    title,
    subject: val('ef-s'),
    groupIds: gids,
    duration: dur,
    open: ($('ef-o') as HTMLInputElement).checked,
    instantFeedback: ($('ef-i') as HTMLInputElement).checked,
    protect: false,
    allowRetake: ($('ef-r') as HTMLInputElement).checked,
    showAnswers: ($('ef-a') as HTMLInputElement).checked,
    questions: q.out
  };
  if (id) {
    const target = DB.exams.find((x) => x.id === id);
    if (target) Object.assign(target, d);
    else DB.exams.push({ id: uid('e'), createdBy: S.code || 'owner', createdAt: todayISO(), ...(d as Omit<ExamItem, 'id' | 'createdBy' | 'createdAt'>) });
  } else {
    DB.exams.push({ id: uid('e'), createdBy: S.code || 'owner', createdAt: todayISO(), ...(d as Omit<ExamItem, 'id' | 'createdBy' | 'createdAt'>) });
  }
  logAct('حفظ اختبار: ' + title);
  save();
  closeModal();
  refresh();
  toast('تم حفظ الاختبار بنجاح', 'ok');
}

function examToggle(id: string) {
  const e = DB.exams.find((x) => x.id === id);
  if (!e) return;
  e.open = !e.open;
  save();
  refresh();
}

function examDel(id: string) {
  ask('حذف الاختبار ومحاولات الطلاب؟ الدرجات المسجّلة ستبقى في سجل الطلاب.', () => {
    DB.exams = DB.exams.filter((x) => x.id !== id);
    DB.attempts = DB.attempts.filter((a) => a.examId !== id);
    save();
    refresh();
  }, 'حذف');
}

async function examResults(id: string) {
  const e = DB.exams.find((x) => x.id === id);
  if (!e) return;
  const ids = myStudents().map((s) => s.code);
  const st = DB.students.filter((s) => forGroup(e, s) && ids.includes(s.code));
  const lbRes = await apiFetch<{ ok?: boolean; rows?: LeaderboardRow[] }>(`/api/portal/exam-leaderboard/${encodeURIComponent(id)}`);
  const rankedRows = lbRes.ok && lbRes.data?.rows ? lbRes.data.rows : [];
  const rankedCodes = new Set(rankedRows.map((r) => r.studentCode));
  const pendingSt = st.filter((s) => !rankedCodes.has(s.code)).sort((a, b) => a.code - b.code);
  const pcts = rankedRows.map((r) => r.pct);

  openModal(
    'نتائج وترتيب الطلاب — ' + esc(e.title),
    `<div class="g4" style="margin-bottom:12px">
      <div class="stat"><div class="n">${rankedRows.length}/${st.length}</div><div class="l">سلّموا</div></div>
      <div class="stat"><div class="n">${pcts.length ? r0(avg(pcts)!) + '%' : '—'}</div><div class="l">المتوسط</div></div>
      <div class="stat"><div class="n">${pcts.length ? Math.max(...pcts) + '%' : '—'}</div><div class="l">الأعلى</div></div>
      <div class="stat"><div class="n">${pcts.length ? Math.min(...pcts) + '%' : '—'}</div><div class="l">الأقل</div></div>
    </div>
    <p class="sub" style="margin-bottom:8px">الطلاب مرتبون من أعلى درجة للأقل — الدرجات المتطابقة تأخذ نفس الترتيب (مكرر).</p>
    ${
      rankedRows.length
        ? `<div class="tw"><table><thead><tr><th>الترتيب</th><th>الطالب</th><th>الدرجة</th><th>صحيح / خطأ</th><th>الإنذارات</th><th>إعادات</th><th></th></tr></thead><tbody>${rankedRows
            .map(
              (r) => `<tr>
                <td style="white-space:nowrap">${renderRankBadge(r.rank, r.tied)}</td>
                <td><b>${esc(short(r.name))}</b><div class="sub" style="margin:0">${r.studentCode}</div></td>
                <td><b>${r.score}</b> / ${r.max} <small>(${r.pct}%)</small></td>
                <td><span style="color:var(--green);font-weight:700">${r.correctCount}✓</span> / <span style="color:var(--red);font-weight:700">${r.wrongCount}✕</span></td>
                <td style="white-space:nowrap">${r.closedByWarnings ? badge('3/3 · أُغلق تلقائيًا', 'red') : r.leaves ? badge(r.leaves + '/3 إنذار', r.leaves >= 2 ? 'red' : 'orange') : '—'}</td>
                <td>${r.retakes ? badge(r.retakes + '×', 'blue') : '—'}</td>
                <td style="white-space:nowrap"><button class="btn out sm" onclick="window.SN.reviewExam('${id}',${r.studentCode})">الإجابات</button> ${r.pct >= 90 && !r.closedByWarnings ? `<button class="btn sn-btn-gold sm" onclick="window.SN.viewExamCert('${id}',${r.studentCode})">${ic('award')} الشهادة</button> ` : ''}<button class="btn out sm" onclick="window.SN.resetAttempt('${id}',${r.studentCode})">إعادة فتح</button></td>
              </tr>`
            )
            .join('')}</tbody></table></div>`
        : empty('لم يسلّم أي طالب الاختبار بعد', 'award')
    }
    ${
      pendingSt.length
        ? `<div class="card-h" style="margin-top:14px">طلاب لم يُنهوا الاختبار بعد (${pendingSt.length})</div>
           <div class="tw"><table><thead><tr><th>الطالب</th><th>الحالة</th><th>الإنذارات</th><th></th></tr></thead><tbody>${pendingSt
             .map((s) => {
               const a = attemptOf(id, s.code);
               return `<tr><td>${esc(short(s.name))}<div class="sub" style="margin:0">${s.code}</div></td><td>${a ? badge('جاري الحل', 'yel') : badge('لم يدخل', 'gray')}</td><td>${a && a.leaves ? badge(a.leaves + '/3 إنذار', a.leaves >= 2 ? 'red' : 'orange') : '—'}</td><td>${a ? `<button class="btn out sm" onclick="window.SN.resetAttempt('${id}',${s.code})">إعادة فتح</button>` : ''}</td></tr>`;
             })
             .join('')}</tbody></table></div>`
        : ''
    }`,
    true
  );
}

function resetAttempt(eid: string, code: number) {
  ask(
    'سيتم حذف محاولة الطالب ودرجته من هذا الاختبار ليتمكن من دخوله من جديد. متأكد؟',
    () => {
      DB.attempts = DB.attempts.filter((a) => !(a.examId === eid && a.studentCode === code));
      DB.grades = DB.grades.filter((g) => !(g.examId === eid && g.studentCode === code && g.source === 'exam'));
      save();
      void examResults(eid);
    },
    'إعادة فتح'
  );
}

/* ---------- Staff: Fees ---------- */
VIEWS.staff.fees = () => {
  const gs = myGroups();
  const mn = monthName();
  return (
    `<div class="h1">${ic('wallet')} المصروفات والمتأخرون</div><p class="sub">الطلاب الذين لم يسددوا مصروفات شهر ${mn}، مرتبين حسب المجموعة.</p>` +
    (gs
      .map((g) => {
        const all = DB.students.filter((s) => s.groupId === g.id);
        const list = all.filter((s) => !paidNow(s));
        return `<div class="card"><div class="row sp"><div class="card-h" style="margin:0">${esc(g.name)} — ${esc(g.grade)} ${esc(g.track)}</div><div class="row">${badge(list.length + ' غير مسدد', list.length ? 'red' : 'green')}${badge(all.length - list.length + ' مسدد', 'gray')}</div></div>
        <div class="sub" style="margin:4px 0 8px">${esc(grpWhen(g))}${g.fee > 0 ? ' · المصروفات ' + g.fee + ' جنيه' : ''}</div>
        ${
          list.length
            ? `<div class="tw"><table><thead><tr><th>الطالب</th><th>رقم ولي الأمر</th><th>الإجراء</th></tr></thead><tbody>${list
                .map((s) => {
                  const wa = waLink(s.parentPhone, `تذكير من منصة Super Nova: مصروفات شهر ${mn} للطالب/ة ${s.name} لم تُسدد بعد${g.fee > 0 ? ' (المطلوب ' + g.fee + ' جنيه)' : ''}.`);
                  return `<tr><td>${esc(s.name)}<div class="sub" style="margin:0">${s.code}</div></td><td dir="ltr" style="text-align:right">${esc(s.parentPhone || 'غير مسجل')}</td><td style="white-space:nowrap">${can('fees') ? `<button class="btn green sm" onclick="window.SN.toggleFee(${s.code})">تأكيد الدفع</button> ` : ''}${wa ? `<a class="btn out sm" href="${esc(wa)}" target="_blank" rel="noopener">تذكير واتساب</a>` : ''}</td></tr>`;
                })
                .join('')}</tbody></table></div>`
            : all.length
              ? '<div class="note ok">كل طلاب المجموعة سددوا.</div>'
              : '<div class="sub">لا يوجد طلاب في المجموعة.</div>'
        }</div>`;
      })
      .join('') || `<div class="card">${empty('لا توجد مجموعات', 'layers')}</div>`)
  );
};

/* ---------- Staff: Parent Reports ---------- */
const RP = { w: 0, g: '' };
let STAFF_MSG_STU = 0;
const rpWeek = () => addDays(weekStart(new Date()), -7 * RP.w);

function staffPickMsgStudent(code: number) {
  STAFF_MSG_STU = Number(code) || 0;
  drawView();
}

async function sendStaffParentMsg(studentCode: number) {
  if (!can('reports')) return;
  const inp = $('spm-in') as HTMLInputElement | null;
  const text = String(inp?.value || '').trim();
  if (!text) return toast('اكتب الرد لولي الأمر أولًا', 'err');
  const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/parent-messages', {
    method: 'POST',
    body: JSON.stringify({ studentCode, text })
  });
  if (!res.ok || !res.data?.db) {
    toast(res.data?.error || 'تعذر إرسال الرد الآن', 'err');
    return;
  }
  setDB(normalize(res.data.db));
  if (inp) inp.value = '';
  drawNav();
  drawView();
  toast('تم إرسال الرد لبوابة ولي الأمر ✓', 'ok');
}

function renderStaffParentMessagesSection(stList: StudentItem[]): string {
  const scopeIds = new Set(stList.map((s) => s.code));
  const allMsgs = (DB.parentMessages || []).filter((m) => scopeIds.has(m.studentCode));
  const threadCodes = Array.from(new Set(allMsgs.map((m) => m.studentCode)));
  threadCodes.sort((a, b) => {
    const ua = allMsgs.filter((m) => m.studentCode === a && m.sender === 'parent' && !m.readByStaff).length;
    const ub = allMsgs.filter((m) => m.studentCode === b && m.sender === 'parent' && !m.readByStaff).length;
    if (ua !== ub) return ub - ua;
    const la = allMsgs.filter((m) => m.studentCode === a).slice(-1)[0]?.at || '';
    const lb = allMsgs.filter((m) => m.studentCode === b).slice(-1)[0]?.at || '';
    return la < lb ? 1 : -1;
  });
  if (!STAFF_MSG_STU || !scopeIds.has(STAFF_MSG_STU)) {
    STAFF_MSG_STU = threadCodes[0] || stList[0]?.code || 0;
  }
  const activeStu = stu(STAFF_MSG_STU);
  const activeThread = activeStu
    ? allMsgs.filter((m) => m.studentCode === activeStu.code).sort((a, b) => (a.at < b.at ? -1 : 1))
    : [];

  return `<div class="card" style="margin-top:16px">
    <div class="row sp" style="margin-bottom:10px;flex-wrap:wrap;gap:8px">
      <div class="card-h" style="margin:0">${ic('chat')} رسائل أولياء الأمور المباشرة</div>
      ${
        stList.length
          ? `<select class="in" style="width:auto;min-width:210px" onchange="window.SN.staffPickMsgStudent(Number(this.value))">
              ${stList
                .map((s) => {
                  const un = allMsgs.filter((m) => m.studentCode === s.code && m.sender === 'parent' && !m.readByStaff).length;
                  return `<option value="${s.code}" ${s.code === STAFF_MSG_STU ? 'selected' : ''}>${esc(s.name)}${un ? ` (${un} جديد)` : ''}</option>`;
                })
                .join('')}
            </select>`
          : ''
      }
    </div>
    ${
      threadCodes.length
        ? `<div class="sn-msg-chips" style="margin-bottom:10px">${threadCodes
            .map((c) => {
              const sObj = stu(c);
              if (!sObj) return '';
              const un = allMsgs.filter((m) => m.studentCode === c && m.sender === 'parent' && !m.readByStaff).length;
              return `<button type="button" class="sn-kb-tab ${c === STAFF_MSG_STU ? 'on' : ''}" onclick="window.SN.staffPickMsgStudent(${c})">${esc(short(sObj.name))}${un ? ` (${un})` : ''}</button>`;
            })
            .join('')}</div>`
        : ''
    }
    ${
      activeStu
        ? `<div class="sn-msg-thread">
            ${
              activeThread.length
                ? activeThread
                    .map(
                      (m) => `<div class="sn-msg-bubble ${m.sender === 'doctor' ? 'is-me' : 'is-doc'}">
                        <div class="sn-msg-who">${esc(m.sender === 'doctor' ? m.senderName : 'ولي أمر ' + short(activeStu.name))} · <small>${formatAlertTime(m.at)}</small></div>
                        <div class="sn-msg-body">${esc(m.text)}</div>
                      </div>`
                    )
                    .join('')
                : `<div class="sub" style="margin:6px 0">لا توجد رسائل متبادلة مع ولي أمر ${esc(short(activeStu.name))} بعد — يمكنك بدء المحادثة من الأسفل.</div>`
            }
          </div>
          <div class="sn-msg-form">
            <input id="spm-in" class="in" placeholder="اكتب ردًا لولي أمر ${esc(short(activeStu.name))}…" onkeydown="if(event.key==='Enter')window.SN.sendStaffParentMsg(${activeStu.code})">
            <button type="button" class="btn sm" onclick="window.SN.sendStaffParentMsg(${activeStu.code})">${ic('send')} إرسال الرد</button>
          </div>`
        : empty('لا يوجد طلاب في نطاقك للمراسلة', 'users')
    }
  </div>`;
}

VIEWS.staff.reports = () => {
  const gs = myGroups();
  const ws = rpWeek();
  const allScope = myStudents().sort((a, b) => a.code - b.code);
  const st = allScope.filter((s) => !RP.g || s.groupId === RP.g);
  const weeks = [0, 1, 2, 3, 4]
    .map((i) => {
      const w = addDays(weekStart(new Date()), -7 * i);
      return `<option value="${i}" ${RP.w === i ? 'selected' : ''}>${i === 0 ? 'هذا الأسبوع' : 'قبل ' + i + ' أسبوع'} (${fmtDs(iso(w))} – ${fmtDs(iso(addDays(w, 6)))})</option>`;
    })
    .join('');

  return `<div class="h1">${ic('bell')} تقارير أولياء الأمور والرسائل</div>
  <div class="note blue" style="margin-bottom:12px">التقرير الأسبوعي يُولّد <b>تلقائيًا</b> كل جمعة ويظهر في بوابة ولي الأمر.</div>
  <div class="row" style="margin-bottom:12px"><div style="flex:2;min-width:200px"><select class="in" onchange="window.SN.setRP('w',Number(this.value));window.SN.refresh()">${weeks}</select></div><div style="flex:2;min-width:170px"><select class="in" onchange="window.SN.setRP('g',this.value);window.SN.refresh()">${groupOptions(gs, RP.g, 'كل المجموعات')}</select></div>${can('reports') ? `<button class="btn teal sm" onclick="window.SN.issueNow()">${ic('send')} إصدار التقارير الآن</button>` : ''}</div>
  ${
    st.length
      ? `<div class="tw"><table><thead><tr><th>الطالب</th><th>حضور الأسبوع</th><th>درجات الأسبوع</th><th>النسبة العامة</th><th>المستوى</th><th></th></tr></thead><tbody>${st
          .map((s) => {
            const r = weekReport(s.code, ws);
            const wa = waLink(s.parentPhone, r.text);
            return `<tr><td>${esc(short(s.name))}</td><td class="tabular-nums">${r.att.length ? r.pres + ' / ' + r.att.length : '—'}${r.late ? ` <small class="sub">(تأخر ${r.late})</small>` : ''}</td><td class="tabular-nums">${pctTxt(r.wAvg)}</td><td class="tabular-nums">${pctTxt(r.st.overall)}</td><td>${lvBadge(r.lv)}</td>
            <td style="white-space:nowrap"><button class="btn out sm" onclick="window.SN.rpPreview(${s.code})">معاينة</button> ${wa ? `<a class="btn green sm" href="${esc(wa)}" target="_blank" rel="noopener">واتساب</a>` : `<button class="btn gray sm" disabled title="لا يوجد رقم ولي أمر">واتساب</button>`}</td></tr>`;
          })
          .join('')}</tbody></table></div>`
      : empty('لا يوجد طلاب', 'users')
  }` +
  renderStaffParentMessagesSection(allScope);
};

function rpPreview(code: number) {
  openModal('تقرير ' + esc(short(stu(code)!.name)), `<p style="white-space:pre-wrap;font-size:.92rem">${esc(weekReport(code, rpWeek()).text)}</p><div class="row" style="margin-top:12px"><button class="btn out sm" onclick="window.SN.copyText(window.SN._rpText(${code}))">${ic('copy')} نسخ</button></div>`);
}

function issueNow() {
  const n = issueWeek(rpWeek(), true, myStudents());
  logAct('إصدار التقارير الأسبوعية');
  save();
  toast(`تم إصدار ${n} تقرير في بوابة أولياء الأمور`, 'ok');
}

/* ---------- Staff: Team, Activity, Settings ---------- */
VIEWS.staff.team = () => {
  return (
    `<div class="h1">${ic('shield')} الفريق والمشرفون <span class="sp"></span><button class="btn sm" onclick="window.SN.teamForm()">${ic('plus')} إضافة مشرف / دكتور</button></div>
    <p class="sub">لكل عضو كود دخول خاص ومجموعات وصلاحيات محددة.</p>
    <div class="card"><div class="row sp"><div><div class="row"><b style="color:var(--ink)">${esc(DB.owner.name)}</b><span class="pill p-owner">الدكتور — صاحب المنصة</span></div><div class="sub" style="margin:4px 0 0">كامل الصلاحيات · يمكن تعديل الاسم والكود من «الإعدادات»</div></div><div style="text-align:center"><div class="sub" style="margin:0">كود الدخول</div><div class="code6" style="font-size:1.4rem;letter-spacing:3px">${esc(DB.owner.code)}</div></div></div></div>` +
    (DB.staff.length
      ? DB.staff
          .map(
            (m) => `<div class="card"><div class="row sp"><div style="flex:1;min-width:200px"><div class="row"><b style="color:var(--ink)">${esc(m.name)}</b><span class="pill p-${m.role}">${ROLE_TXT[m.role]}</span>${m.subject ? badge(m.subject, 'teal') : ''}</div>
            <div class="sub" style="margin:6px 0">المجموعات: ${esc(gNames(m.groups))}</div><div class="chips">${(m.perms || []).map((p) => `<span class="badge b-gray">${esc(PERMS[p] || p)}</span>`).join('')}</div></div>
            <div style="text-align:center"><div class="sub" style="margin:0">كود الدخول</div><div class="code6" style="font-size:1.4rem;letter-spacing:3px">${esc(m.code)}</div><div class="row" style="justify-content:center;margin-top:6px"><button class="btn out sm" onclick="window.SN.copyText('${esc(m.code)}')" aria-label="نسخ">${ic('copy')}</button><button class="btn out sm" onclick="window.SN.teamForm('${m.id}')" aria-label="تعديل">${ic('edit')}</button><button class="btn out sm" style="color:var(--red)" onclick="window.SN.teamDel('${m.id}')" aria-label="حذف">${ic('trash')}</button></div></div></div></div>`
          )
          .join('')
      : `<div class="card">${empty('لا يوجد أعضاء — أضف أول مشرف', 'shield')}</div>`)
  );
};

function teamRoleDefaults(sel: HTMLSelectElement) {
  const r = sel.value;
  const def = r === 'teacher' ? Object.keys(PERMS) : SUP_DEFAULT;
  document.querySelectorAll<HTMLInputElement>('input[name="tp"]').forEach((c) => (c.checked = def.includes(c.value)));
}

function teamForm(id = '') {
  const m = id ? DB.staff.find((x) => x.id === id) : null;
  openModal(
    m ? 'تعديل العضو' : 'إضافة مشرف / دكتور',
    `<div class="fr"><div class="fld"><label>الاسم</label><input id="tm-n" class="in" value="${esc(m ? m.name : '')}"></div><div class="fld"><label>الدور</label><select id="tm-r" class="in" onchange="window.SN.teamRoleDefaults(this)"><option value="supervisor" ${m && m.role === 'supervisor' ? 'selected' : ''}>مشرف</option><option value="teacher" ${m && m.role === 'teacher' ? 'selected' : ''}>دكتور (مدرس مادة)</option></select></div></div>
    <div class="fr"><div class="fld"><label>المادة</label><input id="tm-s" class="in" value="${esc(m ? m.subject : 'الفيزياء')}"></div><div class="fld"><label>كود الدخول</label><input id="tm-c" class="in" dir="ltr" autocapitalize="off" value="${esc(m ? m.code : genStaffCode())}" oninput="this.value=window.SN.normStaff(this.value)"></div></div>
    <div class="fld"><label>المجموعات المسموح بها (اتركها فارغة لكل المجموعات)</label>${groupChecks(DB.groups, m ? m.groups : [], 'tg')}</div>
    <div class="fld"><label>الصلاحيات</label>${Object.entries(PERMS).map(([k, v]) => `<label class="chk"><input type="checkbox" name="tp" value="${k}" ${(m ? m.perms : SUP_DEFAULT).includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div>
    <button class="btn full" onclick="window.SN.teamSave('${id}')">${m ? 'حفظ' : 'إنشاء العضو وإظهار الكود'}</button>`,
    true
  );
}

function teamSave(id: string) {
  const name = val('tm-n');
  const code = normStaff(val('tm-c'));
  if (!name) return toast('اكتب الاسم', 'err');
  if (code.length < 4) return toast('الكود لازم يكون 4 حروف أو أرقام على الأقل', 'err');
  const m = id ? DB.staff.find((x) => x.id === id) : null;
  if ((!m || !sameCode(m.code, code)) && codeTaken(code)) return toast('الكود ده مستخدم بالفعل', 'err');
  const d = { name, role: val('tm-r') as 'supervisor' | 'teacher', subject: val('tm-s'), code, groups: checked('tg'), perms: checked('tp') };
  if (m) Object.assign(m, d);
  else DB.staff.push({ id: uid('st'), ...d });
  logAct((m ? 'تعديل العضو ' : 'إضافة العضو ') + name);
  save();
  closeModal();
  refresh();
  if (!m) {
    openModal('تم إنشاء العضو', `<div style="text-align:center"><p><b>${esc(name)}</b> — ${ROLE_TXT[d.role]}</p><div class="code6" style="margin:10px 0">${esc(code)}</div><p class="sub">أرسل له هذا الكود للدخول من بوابة «${d.role === 'teacher' ? 'الدكتور' : 'المشرف'}».</p><button class="btn" onclick="window.SN.copyText('${esc(code)}')">${ic('copy')} نسخ الكود</button></div>`);
  } else toast('تم الحفظ', 'ok');
}

function teamDel(id: string) {
  const m = DB.staff.find((x) => x.id === id);
  if (!m) return;
  ask(`حذف «${esc(m.name)}»؟ كوده سيتوقف فورًا.`, () => {
    logAct('حذف العضو ' + m.name);
    DB.staff = DB.staff.filter((x) => x.id !== id);
    save();
    refresh();
  }, 'حذف');
}

VIEWS.staff.activity = () => {
  if (S.role !== 'owner') return '';
  const l = DB.audit.slice(0, 300);
  return (
    `<div class="h1">${ic('activity')} سجل نشاط المشرفين<span class="sp"></span><button type="button" class="btn red sm" onclick="window.SN.clearAudit()" ${l.length ? '' : 'disabled'}>${ic('trash')}<span>حذف سجل المشرفين</span></button></div><p class="sub">تسجيل الدخول والخروج ومدة الجلسة والعمليات الإدارية.</p>` +
    (l.length
      ? `<div class="tw"><table><thead><tr><th>العضو</th><th>النشاط</th><th>التوقيت</th><th>حذف</th></tr></thead><tbody>${l
          .map(
            (a, i) =>
              `<tr><td>${esc(a.staffName)} <span class="pill p-${esc(a.role)}">${esc(ROLE_TXT[a.role] || '')}</span></td><td>${esc(a.action)}</td><td style="white-space:nowrap">${new Date(a.at).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td><button type="button" class="btn out sm" style="color:var(--red)" onclick="window.SN.delAudit(${i})" aria-label="حذف السطر">${ic('trash')}</button></td></tr>`
          )
          .join('')}</tbody></table></div>`
      : `<div class="card">${empty('لا يوجد نشاط مسجل بعد', 'activity')}</div>`)
  );
};

function clearAudit() {
  if (S.role !== 'owner') return;
  if (!DB.audit.length) return toast('السجل فارغ بالفعل', 'err');
  ask('هل أنت متأكد من حذف سجل نشاط المشرفين بالكامل؟', async () => {
    const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/action', {
      method: 'POST',
      body: JSON.stringify({ action: 'clear_audit' })
    });
    if (!res.ok || !res.data?.db) return toast(res.data?.error || 'تعذر حذف السجل', 'err');
    setDB(normalize(res.data.db));
    refresh();
    toast('تم حذف سجل المشرفين', 'ok');
  }, 'حذف السجل');
}

async function delAudit(idx: number) {
  if (S.role !== 'owner') return;
  if (idx < 0 || idx >= DB.audit.length) return;
  const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/action', {
    method: 'POST',
    body: JSON.stringify({ action: 'del_audit', idx })
  });
  if (!res.ok || !res.data?.db) return toast(res.data?.error || 'تعذر الحذف', 'err');
  setDB(normalize(res.data.db));
  refresh();
  toast('تم حذف السجل', 'ok');
}

function collectSettings() {
  const s = DB.settings;
  if (!$('st-bt')) return;
  s.studentBanner.title = val('st-bt') || s.studentBanner.title;
  s.studentBanner.sub = val('st-bs');
  s.teacherBanner.title = val('st-tt') || s.teacherBanner.title;
  s.teacherBanner.sub = val('st-ts');
  s.supportWa = digits(val('st-wa'));
  s.supportText = val('st-wt');
  s.aiEndpoint = '';
  s.grace = Number(digits(val('st-gr'))) || 0;
  if (val('st-on')) DB.owner.name = val('st-on');

  const urlInputs = Array.from(document.querySelectorAll<HTMLInputElement>('[data-lnk-url]'));
  if (urlInputs.length > 0) {
    const updatedLinks: SupportLinkItem[] = [];
    urlInputs.forEach((inp) => {
      const i = inp.getAttribute('data-lnk-url') || '';
      const lblEl = document.querySelector<HTMLInputElement>(`[data-lnk-lbl="${i}"]`);
      const idVal = inp.getAttribute('data-lnk-id') || uid('lnk');
      const cleaned = safeLinkUrl(inp.value);
      if (!cleaned) return;
      const meta = detectLinkMeta(cleaned);
      const label = (lblEl?.value || '').trim() || meta.platform;
      updatedLinks.push({ id: idVal, label, url: cleaned });
    });
    s.supportLinks = updatedLinks;
  }
}

function previewNewLink(rawUrl: string) {
  const box = $('new-lnk-preview');
  if (!box) return;
  const meta = detectLinkMeta(rawUrl);
  if (!meta.url) {
    box.innerHTML = `<span class="sn-lnk-badge is-empty">${ic('globe')}<span>أدخل رابطًا وسيتم التعرف على الأيقونة تلقائيًا</span></span>`;
    return;
  }
  box.innerHTML = `<span class="sn-lnk-badge" style="color:${meta.color};background:${meta.bg};border-color:${meta.color}55">${ic(meta.icon)}<span>تم التعرف: <b>${esc(meta.platform)}</b></span></span>`;
}

function previewLinkRow(idx: number, rawUrl: string) {
  const box = document.getElementById(`lnk-badge-${idx}`);
  if (!box) return;
  const meta = detectLinkMeta(rawUrl);
  if (!meta.url) {
    box.innerHTML = `${ic('globe')}<small>رابط غير مكتمل</small>`;
    box.style.color = '';
    box.style.background = '';
    box.style.borderColor = '';
    return;
  }
  box.innerHTML = `${ic(meta.icon)}<small>${esc(meta.platform)}</small>`;
  box.style.color = meta.color;
  box.style.background = meta.bg;
  box.style.borderColor = `${meta.color}55`;
}

function previewSupportWa(rawWa: string) {
  const out = $('st-wa-preview');
  if (!out) return;
  const link = waLink(rawWa, '');
  out.innerHTML = link
    ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer" class="sn-lnk-wa-pill">${ic('whatsapp')}<span>${esc(link)}</span></a>`
    : '<span class="sub">أدخل رقمًا بكود الدولة لإنشاء رابط التوجيه تلقائيًا</span>';
}

function addSupportLink() {
  if (S.role !== 'owner') return toast('متاح للدكتور فقط', 'err');
  collectSettings();
  const rawUrl = val('new-lnk-url');
  const cleanUrl = safeLinkUrl(rawUrl);
  if (!cleanUrl) return toast('أدخل رابطًا صحيحًا (مثل https://youtube.com/... أو رقم واتساب)', 'err');
  const meta = detectLinkMeta(cleanUrl);
  const label = val('new-lnk-lbl') || meta.platform;
  DB.settings.supportLinks.push({ id: uid('lnk'), label, url: cleanUrl });
  logAct('إضافة رابط تواصل: ' + label);
  save();
  refresh();
  toast(`تمت إضافة الرابط بأيقونة ${meta.platform}`, 'ok');
}

function delSupportLink(idx: number) {
  if (S.role !== 'owner') return toast('متاح للدكتور فقط', 'err');
  collectSettings();
  if (idx < 0 || idx >= DB.settings.supportLinks.length) return;
  const removed = DB.settings.supportLinks[idx];
  DB.settings.supportLinks.splice(idx, 1);
  logAct('حذف رابط تواصل: ' + (removed?.label || ''));
  save();
  refresh();
  toast('تم حذف الرابط', 'ok');
}

function saveSettings() {
  collectSettings();
  logAct('تعديل إعدادات المنصة');
  save();
  refresh();
  toast('تم حفظ الإعدادات', 'ok');
  const n = document.querySelector('.user-mini b');
  if (n) n.textContent = staffUser()!.name;
}

function bannerImg(kind: 'studentBanner' | 'teacherBanner', inp: HTMLInputElement) {
  const f = inp.files?.[0];
  if (!f) return;
  collectSettings();
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const sc = Math.min(1, 1200 / im.width);
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * sc);
      c.height = Math.round(im.height * sc);
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
      DB.settings[kind].img = c.toDataURL('image/jpeg', 0.78);
      save();
      refresh();
      toast('تم رفع صورة البنر', 'ok');
    };
    im.onerror = () => toast('الملف مش صورة صالحة', 'err');
    im.src = String(r.result || '');
  };
  r.readAsDataURL(f);
}

function bannerClear(kind: 'studentBanner' | 'teacherBanner') {
  collectSettings();
  DB.settings[kind].img = '';
  save();
  refresh();
}

function changeOwnerCode() {
  const c = normStaff(val('st-oc'));
  if (c.length < 4) return toast('الكود لازم يكون 4 حروف أو أرقام على الأقل', 'err');
  if (!sameCode(c, DB.owner.code) && codeTaken(c)) return toast('الكود ده مستخدم بالفعل', 'err');
  DB.owner.code = c;
  S.code = c;
  writeSessStore(ROLE_STORE, JSON.stringify({ role: S.role, code: c, loginAt: S.loginAt }));
  logAct('تغيير كود صاحب المنصة');
  save();
  toast('تم تغيير كود الدكتور', 'ok');
  refresh();
}

async function exportProjectZip() {
  if (S.role !== 'owner') return toast('متاح للدكتور مالك المنصة فقط', 'err');
  toast('جاري تجهيز ملف الحزمة (ZIP)…');
  try {
    const r = await fetch('/api/owner/export-zip', {
      headers: { Authorization: 'Bearer ' + authToken }
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      toast(j?.error || 'تعذر تجهيز ملف الـ ZIP', 'err');
      return;
    }
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'supernova-platform.zip';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 800);
    toast('تم تنزيل حزمة المشروع supernova-platform.zip', 'ok');
  } catch {
    toast('تعذر تحميل ملف الـ ZIP', 'err');
  }
}

VIEWS.staff.settings = () => {
  const s = DB.settings;
  const waHref = waLink(s.supportWa, '');
  const links = s.supportLinks || [];
  const linkRows = links
    .map((item, idx) => {
      const meta = detectLinkMeta(item.url);
      return `<div class="sn-lnk-row">
        <span class="sn-lnk-row-badge" id="lnk-badge-${idx}" style="color:${meta.color};background:${meta.bg};border-color:${meta.color}55">${ic(meta.icon)}<small>${esc(meta.platform)}</small></span>
        <input class="in sn-lnk-lbl" data-lnk-lbl="${idx}" placeholder="عنوان الرابط (مثال: قناة اليوتيوب)" value="${esc(item.label)}">
        <input class="in sn-lnk-url" dir="ltr" data-lnk-url="${idx}" data-lnk-id="${esc(item.id)}" placeholder="https://..." value="${esc(item.url)}" oninput="window.SN.previewLinkRow(${idx},this.value)">
        <button type="button" class="btn out sm sn-lnk-del" onclick="window.SN.delSupportLink(${idx})" title="حذف الرابط" aria-label="حذف الرابط">${ic('trash')}</button>
      </div>`;
    })
    .join('');

  const bn = (k: 'studentBanner' | 'teacherBanner', t: string, ti: string, si: string) =>
    `<div class="card"><div class="card-h">${ic('sparkles')} ${t}</div>${bannerHTML('معاينة', s[k].title, s[k].sub, undefined, s[k].img)}<div class="fr" style="margin-top:12px"><div class="fld"><label>العنوان</label><input id="${ti}" class="in" value="${esc(s[k].title)}"></div><div class="fld"><label>النص الفرعي</label><input id="${si}" class="in" value="${esc(s[k].sub)}"></div></div>
    <div class="row"><label class="btn out sm" style="cursor:pointer">${ic('upload')} رفع صورة خلفية<input type="file" accept="image/*" hidden onchange="window.SN.bannerImg('${k}',this)"></label>${s[k].img ? `<button class="btn out sm" onclick="window.SN.bannerClear('${k}')">${ic('trash')} إزالة الصورة</button>` : ''}</div></div>`;
  return `<div class="h1">${ic('sliders')} إعدادات منصة Super Nova <span class="sp"></span><button class="btn sm" onclick="window.SN.saveSettings()">${ic('check')} حفظ الإعدادات</button></div>
  ${bn('studentBanner', 'بنر الطالب (يظهر عند دخول الطالب)', 'st-bt', 'st-bs')}${bn('teacherBanner', 'بنر الدكتور والمشرف', 'st-tt', 'st-ts')}
  <div class="card">
    <div class="card-h">${ic('phone')} الدعم وروابط التواصل والحضور</div>
    <div class="fr">
      <div class="fld">
        <label>رقم واتساب الدعم البشري (بكود الدولة)</label>
        <input id="st-wa" class="in" dir="ltr" inputmode="tel" placeholder="201129787890" value="${esc(s.supportWa)}" oninput="window.SN.previewSupportWa(this.value)">
        <div id="st-wa-preview" style="margin-top:6px">${waHref ? `<a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="sn-lnk-wa-pill">${ic('whatsapp')}<span>${esc(waHref)}</span></a>` : '<span class="sub">أدخل رقمًا بكود الدولة لإنشاء رابط التوجيه تلقائيًا</span>'}</div>
      </div>
      <div class="fld">
        <label>مهلة التأخير (دقائق)</label>
        <input id="st-gr" class="in" inputmode="numeric" value="${s.grace}">
      </div>
    </div>
    <div class="fld"><label>رسالة الدعم الترحيبية</label><input id="st-wt" class="in" value="${esc(s.supportText)}"></div>
    <div class="sn-lnk-section">
      <div class="sn-lnk-head">
        <b>${ic('globe')} روابط التواصل للدكتور (تعرف تلقائي على الأيقونة)</b>
        <small class="sub" style="margin:0">يتم التعرف تلقائيًا على يوتيوب، واتساب، فيسبوك، إنستجرام، تليجرام، تيك توك، X أو أي رابط وتظهر للجميع في نافذة الدعم والتواصل.</small>
      </div>
      <div class="sn-lnk-list">${linkRows || '<div class="note">لا توجد روابط مضافة بعد — أضف أول رابط بالأسفل.</div>'}</div>
      <div class="sn-lnk-add">
        <div class="sn-lnk-add-inputs">
          <input id="new-lnk-lbl" class="in" placeholder="اسم الرابط (مثال: قناة اليوتيوب أو واتساب الدعم)">
          <input id="new-lnk-url" class="in" dir="ltr" placeholder="الصق الرابط هنا (https://youtube.com/... أو رقم واتساب)" oninput="window.SN.previewNewLink(this.value)">
          <button type="button" class="btn sm" onclick="window.SN.addSupportLink()">${ic('plus')} إضافة الرابط</button>
        </div>
        <div id="new-lnk-preview" class="sn-lnk-preview"><span class="sn-lnk-badge is-empty">${ic('globe')}<span>أدخل رابطًا وسيتم التعرف على الأيقونة تلقائيًا</span></span></div>
      </div>
    </div>
  </div>
  <div class="card"><div class="card-h">${ic('shield')} حساب الدكتور (مالك المنصة)</div><div class="fr"><div class="fld"><label>الاسم</label><input id="st-on" class="in" value="${esc(DB.owner.name)}"></div><div class="fld"><label>كود الدخول</label><div class="row" style="flex-wrap:nowrap"><input id="st-oc" class="in" dir="ltr" value="${esc(DB.owner.code)}" oninput="this.value=window.SN.normStaff(this.value)"><button class="btn out" onclick="window.SN.changeOwnerCode()">تغيير</button></div></div></div></div>
  <div class="card"><div class="card-h">${ic('zip')} النشر والنسخ الاحتياطي</div>
   <div class="row"><button class="btn sm" onclick="window.SN.exportProjectZip()">${ic('zip')} تحميل ملف الموقع للنشر (ZIP)</button><button class="btn out sm" onclick="window.SN.exportBackup()">${ic('download')} نسخة احتياطية</button><label class="btn out sm" style="cursor:pointer">${ic('upload')} استرجاع نسخة<input type="file" accept=".json,application/json" hidden onchange="window.SN.importBackup(this)"></label><button class="btn out sm" onclick="window.SN.exportCodes()">${ic('download')} أكواد الطلاب (CSV)</button></div>
   <div class="row" style="margin-top:10px"><button class="btn out sm" onclick="window.SN.loadReal()">${ic('refresh')} إرجاع بيانات الطلاب الأصلية</button><button class="btn out sm" style="color:var(--orange)" onclick="window.SN.loadDemo()">${ic('sparkles')} تحميل بيانات تجريبية</button><button class="btn red sm" onclick="window.SN.clearAll()">${ic('trash')} مسح الكل</button></div></div>`;
};

function exportBackup() {
  download('supernova-backup-' + todayISO() + '.json', JSON.stringify(DB), 'application/json');
}

function importBackup(inp: HTMLInputElement) {
  const f = inp.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(String(r.result).replace(/^\uFEFF/, ''));
      if (!d || !Array.isArray(d.students) || !d.owner) throw new Error('invalid');
      ask(
        'سيتم استبدال كل البيانات الحالية بهذه النسخة. متأكد؟',
        async () => {
          const res = await apiFetch<{ ok?: boolean; error?: string; newToken?: string; db?: PlatformDB }>('/api/portal/action', {
            method: 'POST',
            body: JSON.stringify({ action: 'import_backup', backup: d })
          });
          if (!res.ok || !res.data?.db) return toast(res.data?.error || 'تعذر استرجاع النسخة', 'err');
          setDB(normalize(res.data.db));
          clearStatsCache();
          if (res.data.newToken) {
            S.code = DB.owner.code;
            setSessionAuth(res.data.newToken, { role: S.role, code: S.code, loginAt: S.loginAt });
          }
          refresh();
          toast('تم استرجاع النسخة بنجاح', 'ok');
        },
        'استرجاع'
      );
    } catch {
      toast('الملف ليس نسخة احتياطية صالحة', 'err');
    }
  };
  r.readAsText(f, 'utf-8');
}

function loadReal() {
  ask('إرجاع بيانات الطلاب الأصلية (50 طالب) والمجموعات؟', async () => {
    const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/action', {
      method: 'POST',
      body: JSON.stringify({ action: 'load_real' })
    });
    if (!res.ok || !res.data?.db) return toast(res.data?.error || 'تعذر إرجاع البيانات', 'err');
    setDB(normalize(res.data.db));
    clearStatsCache();
    refresh();
    toast('تم إرجاع بيانات الطلاب الأصلية', 'ok');
  }, 'إرجاع');
}

function loadDemo() {
  ask('تحميل بيانات تجريبية شاملة بالدرجات والحضور والاختبارات للمعاينة؟', async () => {
    const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/action', {
      method: 'POST',
      body: JSON.stringify({ action: 'load_demo' })
    });
    if (!res.ok || !res.data?.db) return toast(res.data?.error || 'تعذر تحميل البيانات التجريبية', 'err');
    setDB(normalize(res.data.db));
    clearStatsCache();
    refresh();
    toast('تم تحميل البيانات التجريبية', 'ok');
  }, 'تحميل');
}

function clearAll() {
  ask('مسح كل الطلاب والمجموعات والدرجات والحضور والامتحانات؟', async () => {
    const res = await apiFetch<{ ok?: boolean; error?: string; db?: PlatformDB }>('/api/portal/action', {
      method: 'POST',
      body: JSON.stringify({ action: 'clear_all' })
    });
    if (!res.ok || !res.data?.db) return toast(res.data?.error || 'تعذر المسح', 'err');
    setDB(normalize(res.data.db));
    clearStatsCache();
    refresh();
    toast('تم المسح', 'ok');
  }, 'امسح الكل');
}

/* ---------- Register Window Callbacks & Boot ---------- */
export function bootSuperNova() {
  window.SN = {
    go,
    logout: () => void logout(false),
    sideExit,
    toggleSide,
    toggleTheme,
    refresh,
    closeModal,
    _runConfirm: () => {
      const f = confirmCb;
      confirmCb = null;
      closeModal();
      if (f) f();
    },
    digits,
    normStaff,
    grp,
    copyText,
    copyWeek: (code: number) => copyText(weekReport(code, weekStart(new Date())).text),
    _rpText: (code: number) => weekReport(code, rpWeek()).text,
    dgAdd,
    dgQuickAdd,
    dgToggle,
    dgDel,
    votePoll,
    pollForm,
    pollAddOpt,
    pollSave,
    pollClose,
    pollDel,
    transferReqModal,
    submitTransferReq,
    transferResolveModal,
    resolveTransfer,
    kcSetFilter,
    kcSetUnit,
    kcSetQuery,
    kcFlip,
    kcMastery: kcMasteryToggle,
    kcForm,
    kcSave,
    kcDel,
    sendParentMsg,
    staffPickMsgStudent,
    sendStaffParentMsg,
    printParentReport,
    vpPreview,
    vpRatio,
    vpSpeed,
    vpQuality,
    vpTogglePlay,
    vpRestart,
    vpToggleHud,
    vpPingHud,
    vpSkip,
    vpMute,
    vpSeek,
    vpScrubStart,
    vpScrubInput,
    vpScrubHover,
    vpScrubLeave,
    vpScrubCommit,
    vpFull,
    vpRetryYtStandard,
    vpJumpChapter,
    toggleStuLectureDone,
    openLecViewsModal,
    selectStuLecture,
    setStuLecFilter,
    setStuLecQuery,
    lecQuiz,
    qzPick,
    startExam,
    openExam,
    eqGo,
    eqNext,
    eqPrev,
    pickAns,
    finishExam,
    viewExamCert,
    downloadExamCert,
    printExamCert,
    retakeExam,
    viewExamRank,
    setExamRankScope,
    setRankScope,
    toggleRankRow,
    openHonorRollModal,
    burstRobin,
    reviewExam,
    hwForm,
    hwSave,
    studyAdd,
    studyToggle,
    studyDel,
    studyTimerPreset,
    studyTimerToggle,
    studyTimerReset,
    studyFocusTask,
    studyQuickAddReal,
    studySetHours,
    studySetPeriod,
    studyGeneratePlan,
    studyClearDone,
    setSF: (k: 'q' | 'g' | 'fee', v: string) => {
      SF[k] = v;
    },
    stuTable,
    toggleFee,
    stuForm,
    saveStu,
    stuDetails,
    newParentCode,
    delStu,
    importForm,
    importFile,
    importRun,
    exportCodes,
    grpForm,
    saveGrp,
    delGrp,
    setATGid: (v: string) => {
      AT.gid = v;
    },
    setATDate: (v: string) => {
      AT.date = v || todayISO();
    },
    lookupLinearStudent,
    toggleInlineCamera,
    switchInlineCam,
    lsPick,
    lsClear,
    lsMarkAtt,
    lsToggleFee,
    barcodeScan,
    startSession,
    bigQR,
    closeSession,
    staffScan,
    attDay,
    attLate,
    setAtt,
    grSync,
    saveGrades,
    gradeEdit,
    gradeSave,
    gradeDel,
    addQ,
    toggleAllTg,
    uploadLecVideo,
    previewLecVideo,
    lecForm,
    lecSave,
    lecDel,
    hwAdmForm,
    hwAdmSave,
    hwDel,
    hwSubs,
    hwGrades,
    examForm,
    examSave,
    examToggle,
    examDel,
    examResults,
    resetAttempt,
    openExamAlertsModal,
    ackExamAlerts,
    openCategoryFeedModal,
    setFeedCat,
    ackFeedEvents,
    enablePhoneNotifications,
    disablePhoneNotifications,
    testPhoneNotification,
    dismissPushOptIn,
    setRP: (k: 'w' | 'g', v: any) => {
      (RP as any)[k] = v;
    },
    rpPreview,
    issueNow,
    teamRoleDefaults,
    teamForm,
    teamSave,
    teamDel,
    clearAudit,
    delAudit,
    saveSettings,
    addSupportLink,
    delSupportLink,
    previewNewLink,
    previewLinkRow,
    previewSupportWa,
    bannerImg,
    bannerClear,
    changeOwnerCode,
    exportBackup,
    exportProjectZip,
    importBackup,
    loadReal,
    loadDemo,
    clearAll
  };

  applyTheme();
  setDB(emptyDB());

  if (authToken) {
    let savedMeta: { loginAt?: number } = {};
    try {
      savedMeta = JSON.parse(readSessStore(ROLE_STORE) || '{}') || {};
    } catch {
      savedMeta = {};
    }
    void apiFetch<{ role?: RoleType; code?: string | number; db?: PlatformDB }>('/api/portal/state').then((res) => {
      if (res.ok && res.data?.role && res.data?.db) {
        setDB(normalize(res.data.db));
        clearStatsCache();
        S = {
          role: res.data.role,
          code: res.data.code ?? null,
          tab: defaultTab(),
          loginAt: savedMeta.loginAt || Date.now()
        };
        S.tab = defaultTab();
        renderShell();
      } else {
        setSessionAuth('');
        setDB(emptyDB());
        renderLogin();
      }
    });
  } else {
    renderLogin();
  }
}
