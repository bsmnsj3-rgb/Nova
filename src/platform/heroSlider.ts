import { HERO_ART, ic, snLogoSvg } from './icons';
import { DEF_SUPPORT_LINKS, detectLinkMeta, digits, esc, toEn, waLink, type SupportLinkItem } from './store';

export type LoginRoleTab = 'doctor' | 'supervisor' | 'parent' | 'student';

interface FloatingPiece {
  art: keyof typeof HERO_ART;
  x: number;
  y: number;
  w: number;
  rot: number;
  mirror: boolean;
  layer: 'fruit' | 'corner';
}

interface SlideSpec {
  id: string;
  tabLabel: string;
  word: string;
  bg: string;
  role: LoginRoleTab;
  roleIcon: string;
  loginTitle: string;
  loginHint: string;
  inputPlaceholder: string;
  helpNote: string;
  img: string;
  imgAlt: string;
  captionTitle: string;
  captionSub: string;
  subjectBox: { x: number; y: number; w: number; h: number; variant?: 'doctor' | 'banner' | 'supervisor' | 'parent' };
  pieces: FloatingPiece[];
}

/* Order: د. سيد مجدي -> المشرف -> ولي الأمر -> الطلاب */
const SLIDES: SlideSpec[] = [
  {
    id: 'doctor',
    tabLabel: 'د. سيد مجدي',
    word: 'DR. SAYED MAGDY',
    bg: '#1B2D45',
    role: 'doctor',
    roleIcon: 'atom',
    loginTitle: 'دخول الدكتور المالك',
    loginHint: 'إدارة المنصة بالكامل',
    inputPlaceholder: 'أدخل كود الدكتور',
    helpNote: 'كود سري مخصص لصاحب المنصة والمدرسين لإدارة المجموعات والامتحانات والنتائج.',
    img: '/assets/aistudio/1795213412731_62ca5747.jpg',
    imgAlt: 'د. سيد مجدي مؤسس منصة Super Nova للفيزياء',
    captionTitle: 'د. سيد مجدي',
    captionSub: 'مؤسس المنصة · فيزياء الثانوية العامة',
    subjectBox: { x: 540, y: 120, w: 360, h: 465, variant: 'doctor' },
    pieces: [
      { art: 'coil', x: 390, y: 145, w: 116, rot: -8, mirror: false, layer: 'fruit' },
      { art: 'atom', x: 958, y: 205, w: 124, rot: 12, mirror: false, layer: 'fruit' },
      { art: 'wave', x: 300, y: 446, w: 122, rot: 14, mirror: false, layer: 'fruit' },
      { art: 'prism', x: 1215, y: 428, w: 128, rot: -14, mirror: false, layer: 'fruit' },
      { art: 'novaBurst', x: 944, y: 528, w: 112, rot: -12, mirror: false, layer: 'fruit' },
      { art: 'atom', x: -10, y: 560, w: 235, rot: 0, mirror: false, layer: 'corner' },
      { art: 'coil', x: 1278, y: 32, w: 186, rot: 12, mirror: false, layer: 'corner' }
    ]
  },
  {
    id: 'supervisor',
    tabLabel: 'المشرف',
    word: 'SUPERNOVA',
    bg: '#7D4E24',
    role: 'supervisor',
    roleIcon: 'shield',
    loginTitle: 'دخول المشرف والإدارة',
    loginHint: 'الحضور بالـ QR والمصروفات والتقارير',
    inputPlaceholder: 'أدخل كود المشرف',
    helpNote: 'يتم استلام كود المشرف من د. سيد مجدي عبر تبويب الفريق والصلاحيات.',
    img: '/assets/aistudio/1795309941731_7c8e1ba4.jpg',
    imgAlt: 'مشرف منصة Super Nova يتابع التقارير على اللابتوب',
    captionTitle: 'بوابة المشرف — Super Nova',
    captionSub: 'متابعة الحضور بالـ QR، المصروفات، وتقارير أولياء الأمور',
    subjectBox: { x: 540, y: 120, w: 360, h: 465, variant: 'supervisor' },
    pieces: [
      { art: 'qrChip', x: 386, y: 152, w: 114, rot: -6, mirror: false, layer: 'fruit' },
      { art: 'cap', x: 954, y: 204, w: 116, rot: 16, mirror: false, layer: 'fruit' },
      { art: 'shieldCheck', x: 302, y: 440, w: 120, rot: -10, mirror: false, layer: 'fruit' },
      { art: 'chart', x: 1208, y: 428, w: 120, rot: 14, mirror: false, layer: 'fruit' },
      { art: 'atom', x: 948, y: 530, w: 116, rot: -14, mirror: false, layer: 'fruit' },
      { art: 'qrChip', x: -12, y: 550, w: 225, rot: 0, mirror: false, layer: 'corner' },
      { art: 'novaBurst', x: 1278, y: 35, w: 190, rot: 18, mirror: false, layer: 'corner' }
    ]
  },
  {
    id: 'parents',
    tabLabel: 'ولي الأمر',
    word: 'PARENTS',
    bg: '#23594A',
    role: 'parent',
    roleIcon: 'users',
    loginTitle: 'دخول ولي الأمر',
    loginHint: 'متابعة أسبوعية للحضور والدرجات',
    inputPlaceholder: 'أدخل كود ولي الأمر',
    helpNote: 'كود رقمي مخصص لمتابعة مستوى الطالب وحضوره وتقاريره الأسبوعية من الإدارة.',
    img: '/assets/aistudio/1795310041160_a1b7dd09.jpg',
    imgAlt: 'ولي أمر فخور مع نجله الطبيب — بوابة ولي الأمر في منصة Super Nova',
    captionTitle: 'بوابة ولي الأمر',
    captionSub: 'متابعة أسبوعية للحضور والدرجات والترتيب',
    subjectBox: { x: 460, y: 142, w: 520, h: 385, variant: 'parent' },
    pieces: [
      { art: 'chart', x: 386, y: 155, w: 114, rot: -10, mirror: false, layer: 'fruit' },
      { art: 'shieldCheck', x: 954, y: 210, w: 114, rot: 8, mirror: false, layer: 'fruit' },
      { art: 'qrChip', x: 304, y: 438, w: 116, rot: 10, mirror: false, layer: 'fruit' },
      { art: 'chart', x: 1205, y: 430, w: 124, rot: -18, mirror: true, layer: 'fruit' },
      { art: 'novaBurst', x: 946, y: 535, w: 110, rot: 14, mirror: false, layer: 'fruit' },
      { art: 'chart', x: -12, y: 560, w: 235, rot: 0, mirror: false, layer: 'corner' },
      { art: 'shieldCheck', x: 1280, y: 30, w: 190, rot: 10, mirror: false, layer: 'corner' }
    ]
  },
  {
    id: 'students',
    tabLabel: 'الطلاب',
    word: 'STUDENTS',
    bg: '#1D4E6B',
    role: 'student',
    roleIcon: 'cap',
    loginTitle: 'دخول الطالب',
    loginHint: 'المحاضرات · الامتحانات · الحضور',
    inputPlaceholder: 'أدخل كود الطالب (أرقام فقط)',
    helpNote: 'كود رقمي تحصل عليه من إدارة المنصة للدخول إلى المحاضرات والامتحانات والباركود.',
    img: '/assets/aistudio/0059ffce5_generated_c81efbf2_1b7c32f0.png',
    imgAlt: 'طلاب منصة Super Nova يذاكرون بتركيز',
    captionTitle: 'بوابة الطالب — Super Nova',
    captionSub: 'المحاضرات · الامتحانات · الترتيب · بنك القوانين',
    subjectBox: { x: 540, y: 120, w: 360, h: 465 },
    pieces: [
      { art: 'atom', x: 386, y: 155, w: 112, rot: 0, mirror: false, layer: 'fruit' },
      { art: 'prism', x: 950, y: 205, w: 118, rot: 12, mirror: false, layer: 'fruit' },
      { art: 'wave', x: 300, y: 440, w: 124, rot: -8, mirror: false, layer: 'fruit' },
      { art: 'cap', x: 1210, y: 425, w: 118, rot: 15, mirror: false, layer: 'fruit' },
      { art: 'novaBurst', x: 954, y: 530, w: 108, rot: 25, mirror: false, layer: 'fruit' },
      { art: 'atom', x: -18, y: 560, w: 235, rot: 0, mirror: false, layer: 'corner' },
      { art: 'prism', x: 1278, y: 36, w: 195, rot: -15, mirror: false, layer: 'corner' }
    ]
  }
];

const SHADOWS: [number, number, number, number][] = [
  [345, 595, 160, 22],
  [720, 622, 310, 28],
  [1290, 585, 150, 20],
  [1040, 648, 145, 20]
];

const COVER_TABLE: [number, number][] = [
  [0, 0],
  [0.031, 0.006],
  [0.134, 0.012],
  [0.206, 0.023],
  [0.278, 0.047],
  [0.34, 0.07],
  [0.412, 0.105],
  [0.485, 0.158],
  [0.546, 0.246],
  [0.583, 0.55],
  [0.62, 0.825],
  [0.69, 0.9],
  [0.79, 0.94],
  [0.85, 0.956],
  [0.93, 0.975],
  [1, 1]
];

function coverAt(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  for (let i = 0; i < COVER_TABLE.length - 1; i++) {
    const [t0, c0] = COVER_TABLE[i];
    const [t1, c1] = COVER_TABLE[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / (t1 - t0);
      const s = 3 * k * k - 2 * k * k * k;
      return c0 + (c1 - c0) * s;
    }
  }
  return 1;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutQuad = (k: number) => 1 - (1 - k) * (1 - k);
const normStaffHero = (v: string) => toEn(v).replace(/[^A-Za-z0-9]/g, '').slice(0, 12);

export interface HeroController {
  destroy: () => void;
  goTo: (index: number) => void;
  setModalPaused: (paused: boolean) => void;
}

export function mountSuperNovaHero(
  container: HTMLElement,
  onSubmitLogin: (role: LoginRoleTab, code: string, fail: (msg: string) => void) => Promise<void> | void
): HeroController {
  let current = 0;
  let animating = false;
  let modalPaused = false;
  let inputFocused = false;
  let supportVisible = false;
  let lastInteraction = 0;
  let rafId = 0;
  let autoplayId = 0;
  let failsafeId = 0;
  let uVal = 1;
  let destroyed = false;

  let supportInfo: { supportWa: string; supportText: string; supportLinks: SupportLinkItem[] } = {
    supportWa: '201129787890',
    supportText: 'يسعدنا استقبال استفساراتك في منصة Super Nova',
    supportLinks: DEF_SUPPORT_LINKS()
  };

  const renderSupportCardsHtml = () => {
    const waHref = supportInfo.supportWa
      ? waLink(supportInfo.supportWa, 'مرحبًا، أحتاج مساعدة بخصوص منصة Super Nova.')
      : '';
    const cards = supportInfo.supportLinks
      .map((item) => {
        const meta = detectLinkMeta(item.url);
        if (!meta.url) return '';
        const title = item.label || meta.platform;
        return `
          <a class="sn-demo-card sn-support-card" href="${esc(meta.url)}" target="_blank" rel="noopener noreferrer">
            <div class="sn-demo-card-top">
              <span class="sn-support-ico" style="color:${meta.color};background:${meta.bg};border-color:${meta.color}44">${ic(meta.icon)}</span>
              <div>
                <b>${esc(title)}</b>
                <small>${esc(meta.platform)}</small>
              </div>
            </div>
            <div class="sn-demo-card-bot">
              <span class="sn-demo-act-pri">فتح الرابط ${ic('chevL')}</span>
            </div>
          </a>`;
      })
      .filter(Boolean)
      .join('');

    const waMissingInLinks = waHref && !supportInfo.supportLinks.some((x) => detectLinkMeta(x.url).kind === 'whatsapp');
    const waFallback = waMissingInLinks
      ? `
          <a class="sn-demo-card sn-support-card" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">
            <div class="sn-demo-card-top">
              <span class="sn-support-ico" style="color:#16A34A;background:rgba(22,163,74,0.15);border-color:#16A34A44">${ic('whatsapp')}</span>
              <div>
                <b>تواصل واتساب مباشر</b>
                <small>واتساب الدعم البشري</small>
              </div>
            </div>
            <div class="sn-demo-card-bot">
              <span class="sn-demo-act-pri">فتح المحادثة ${ic('chevL')}</span>
            </div>
          </a>`
      : '';

    return cards + waFallback || `<p class="sn-help-desc">يمكن للإدارة إضافة روابط التواصل من الإعدادات.</p>`;
  };

  const renderHeaderQuickLinksHtml = () => {
    return supportInfo.supportLinks
      .slice(0, 4)
      .map((item) => {
        const meta = detectLinkMeta(item.url);
        if (!meta.url) return '';
        const title = item.label || meta.platform;
        return `<a class="sn-quick-social" href="${esc(meta.url)}" target="_blank" rel="noopener noreferrer" title="${esc(title)}" aria-label="${esc(title)}" style="--lnk-c:${meta.color}">${ic(meta.icon)}</a>`;
      })
      .join('');
  };

  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobileLayout = () => window.innerWidth <= 820 || window.innerHeight > window.innerWidth;
  const rand = (min: number, max: number) => min + Math.random() * (max - min);

  container.innerHTML = `
    <div class="sn-stage" id="sn-stage">
      ${SLIDES.map((s, idx) => {
        const isNum = s.role === 'student' || s.role === 'parent';
        return `
        <section class="sn-slide ${idx === 0 ? 'is-active' : ''}" data-slide="${idx}" style="background:${s.bg}" aria-hidden="${idx !== 0}">
          <div class="sn-frame">
            <div class="sn-layer" data-layer="word">
              <div class="sn-word ${s.role === 'doctor' ? 'is-electric' : ''}" data-word="${esc(s.word)}">${esc(s.word)}</div>
            </div>
            <div class="sn-layer" data-layer="shadow">
              ${SHADOWS.map(
                ([cx, cy, w, h]) =>
                  `<div class="sn-shadow-ellipse" style="left:calc(${cx} * var(--u));top:calc(${cy} * var(--u));width:calc(${w} * var(--u));height:calc(${h} * var(--u));"></div>`
              ).join('')}
            </div>
            <div class="sn-layer" data-layer="bottle">
              <div class="sn-subject-wrap ${s.subjectBox.variant ? `is-${s.subjectBox.variant}` : ''}"
                   style="left:calc(${s.subjectBox.x} * var(--u));top:calc(${s.subjectBox.y} * var(--u));width:calc(${s.subjectBox.w} * var(--u));height:calc(${s.subjectBox.h} * var(--u));">
                <img src="${esc(s.img)}" alt="${esc(s.imgAlt)}" referrerpolicy="no-referrer" />
                <div class="sn-subject-caption">
                  <strong class="${s.role === 'doctor' ? 'is-electric-name' : ''}">${esc(s.captionTitle)}</strong>
                  <span>${esc(s.captionSub)}</span>
                </div>
              </div>
            </div>
            <div class="sn-layer" data-layer="fruit">
              ${s.pieces
                .filter((p) => p.layer === 'fruit')
                .map(
                  (p) => `
                  <div class="sn-piece-outer ${p.mirror ? 'is-mirror' : ''}"
                       style="left:calc(${p.x} * var(--u));top:calc(${p.y} * var(--u));width:calc(${p.w} * var(--u));height:calc(${p.w} * var(--u));">
                    <div class="sn-piece-inner" style="--rot:${p.rot}deg;--bob-dur:${rand(3.2, 5.0).toFixed(2)}s;--bob-del:${(-rand(0, 4)).toFixed(2)}s;">
                      ${HERO_ART[p.art]}
                    </div>
                  </div>`
                )
                .join('')}
            </div>
            <div class="sn-layer sn-corner-layer" data-layer="corner">
              ${s.pieces
                .filter((p) => p.layer === 'corner')
                .map(
                  (p) => `
                  <div class="sn-piece-outer ${p.mirror ? 'is-mirror' : ''}"
                       style="left:calc(${p.x} * var(--u));top:calc(${p.y} * var(--u));width:calc(${p.w} * var(--u));height:calc(${p.w} * var(--u));">
                    <div class="sn-piece-inner" style="--rot:${p.rot}deg;--bob-dur:${rand(3.2, 5.0).toFixed(2)}s;--bob-del:${(-rand(0, 4)).toFixed(2)}s;">
                      ${HERO_ART[p.art]}
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div class="sn-layer-login" data-layer="login">
            <div class="sn-slide-login" data-login-role="${s.role}">
              <div class="sn-login-head">
                <div class="sn-login-title-row">
                  <div class="sn-login-ico">${ic(s.roleIcon)}</div>
                  <b>${esc(s.loginTitle)}</b>
                </div>
                <p class="sn-login-desc">${esc(s.loginHint)}</p>
              </div>
              <form class="sn-login-form" data-login-form="${idx}" novalidate>
                <div class="sn-login-field">
                  <input
                    id="sn-code-${idx}"
                    class="sn-login-input"
                    data-login-input="${idx}"
                    type="password"
                    ${isNum ? 'inputmode="numeric" pattern="[0-9]*"' : 'autocapitalize="off" autocorrect="off" spellcheck="false"'}
                    autocomplete="off"
                    maxlength="12"
                    placeholder="${esc(s.inputPlaceholder)}"
                    aria-label="${esc(s.loginTitle)}"
                  />
                  <button type="button" class="sn-login-eye" data-login-eye="${idx}" aria-label="إظهار الكود" aria-pressed="false" title="إظهار / إخفاء الكود">
                    ${ic('eye')}
                  </button>
                </div>
                <button type="submit" class="sn-login-submit" data-login-btn="${idx}">
                  <span>دخول</span>
                  ${ic('chevL')}
                </button>
              </form>
              <div class="sn-login-err hidden" data-login-err="${idx}" role="alert"></div>
            </div>
          </div>
        </section>`;
      }).join('')}
    </div>

    <div class="sn-ui" id="sn-ui">
      <header class="sn-header">
        <a href="#top" class="sn-logo sn-ui-reveal sn-anim-hide" id="sn-ui-logo" aria-label="Super Nova">
          ${snLogoSvg()}
          <span>Super Nova</span>
        </a>

        <div class="sn-tabs-wrap sn-ui-reveal sn-anim-hide" id="sn-ui-tabs">
          <nav class="sn-tabs" id="sn-tabs" aria-label="أقسام المنصة">
            ${SLIDES.map(
              (s, i) =>
                `<button class="sn-tab ${s.role === 'doctor' ? 'is-doctor-tab' : ''}" data-tab="${i}" aria-current="${i === 0 ? 'true' : 'false'}">${ic(s.roleIcon)}<span>${esc(s.tabLabel)}</span></button>`
            ).join('')}
            <div class="sn-underline" id="sn-underline"></div>
          </nav>
        </div>

        <div class="sn-account sn-ui-reveal sn-anim-hide" id="sn-ui-account">
          <div class="sn-header-links" id="sn-header-links">${renderHeaderQuickLinksHtml()}</div>
          <button type="button" class="sn-account-pill" id="sn-support-open" aria-expanded="false">${ic('headset')}<span>الدعم والتواصل</span></button>
        </div>
      </header>

      <div class="sn-demo-modal-ov hidden" id="sn-support-modal" role="dialog" aria-modal="true" aria-label="الدعم والتواصل">
        <div class="sn-demo-modal">
          <div class="sn-demo-modal-h">
            <div>
              <b>الدعم والتواصل — د. سيد مجدي</b>
              <span id="sn-support-sub">${esc(supportInfo.supportText)}</span>
            </div>
            <button type="button" class="sn-demo-modal-x" id="sn-support-close" aria-label="إغلاق">${ic('x')}</button>
          </div>
          <div class="sn-demo-grid" id="sn-support-grid">
            ${renderSupportCardsHtml()}
          </div>
        </div>
      </div>
    </div>

    <div class="sn-intro-curtain" id="sn-intro-curtain" aria-hidden="true">
      <div class="sn-intro-core">
        <div class="sn-intro-ring"></div>
        <div class="sn-intro-logo">${snLogoSvg()}</div>
        <div class="sn-intro-brand">Super Nova</div>
        <div class="sn-intro-sub">د. سيد مجدي · منصة الفيزياء</div>
      </div>
    </div>
  `;

  const stage = container.querySelector('#sn-stage') as HTMLElement;
  const slideEls = Array.from(container.querySelectorAll('.sn-slide')) as HTMLElement[];
  const tabEls = Array.from(container.querySelectorAll('.sn-tab')) as HTMLButtonElement[];
  const underlineEl = container.querySelector('#sn-underline') as HTMLElement;

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  function measureInkWidth(word: string, letterSpacingEm: number): number {
    if (!measureCtx) return word.length * 60;
    measureCtx.font = '700 100px "Poppins", "Cairo", sans-serif';
    const m = measureCtx.measureText(word);
    const base = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || m.width);
    const extra = Math.max(0, word.length - 1) * (100 * letterSpacingEm);
    return base + extra;
  }

  function layoutWords() {
    const mobile = isMobileLayout();
    const vw = window.innerWidth;
    const maxW = mobile ? Math.min(1440, vw / uVal) * 0.92 : 1330;
    const fitTarget = mobile ? Math.min(1440, vw / uVal) * 0.92 : 1400;

    slideEls.forEach((sl) => {
      const wordEl = sl.querySelector('.sn-word') as HTMLElement | null;
      if (!wordEl) return;
      const txt = wordEl.dataset.word || '';
      const w445Default = measureInkWidth(txt, 0.005) * 4.45;
      let F = 445;
      let ls = '0.005em';
      if (w445Default > maxW) {
        ls = '-0.035em';
        const w100Tight = measureInkWidth(txt, -0.035);
        F = Math.min(445, (fitTarget / Math.max(1, w100Tight)) * 100);
      }
      const baseline = 372 + (0.698 * F) / 2;
      const top = baseline - 0.85 * F;
      wordEl.style.fontSize = `calc(${F.toFixed(2)} * var(--u))`;
      wordEl.style.letterSpacing = ls;
      wordEl.style.top = `calc(${top.toFixed(2)} * var(--u))`;
    });
  }

  function updateUnderline(instant = false) {
    const activeTab = tabEls[current];
    if (!activeTab || !underlineEl) return;
    if (instant) {
      const prev = underlineEl.style.transition;
      underlineEl.style.transition = 'none';
      underlineEl.style.width = activeTab.offsetWidth + 'px';
      underlineEl.style.transform = `translateX(${activeTab.offsetLeft}px)`;
      void underlineEl.offsetWidth;
      underlineEl.style.transition = prev;
    } else {
      underlineEl.style.width = activeTab.offsetWidth + 'px';
      underlineEl.style.transform = `translateX(${activeTab.offsetLeft}px)`;
    }
    tabEls.forEach((t, i) => t.setAttribute('aria-current', i === current ? 'true' : 'false'));
  }

  function updateScale() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mobile = isMobileLayout();
    let fy = 0;

    if (mobile) {
      const topSafe = 104;
      const bottomSafe = 180;
      const availH = Math.max(180, vh - topSafe - bottomSafe);
      uVal = Math.min(vw / 560, availH / 520);
      const midY = topSafe + availH / 2;
      fy = midY - vh / 2 - (352 - 450) * uVal;
    } else {
      const topSafe = 86;
      const bottomSafe = 134;
      const availH = Math.max(240, vh - topSafe - bottomSafe);
      uVal = Math.min(vw / 1440, availH / 640, vh / 900);
      const midY = topSafe + availH / 2;
      fy = midY - vh / 2 - (352 - 450) * uVal;
    }

    document.documentElement.style.setProperty('--u', `${uVal}px`);
    document.documentElement.style.setProperty('--fy', `${fy.toFixed(2)}px`);
    layoutWords();
    updateUnderline(true);
  }

  const getLayer = (slideEl: HTMLElement, name: string) =>
    slideEl.querySelector(`[data-layer="${name}"]`) as HTMLElement;

  const PARALLAX: Record<string, number> = {
    word: 0.4,
    shadow: 0.3,
    bottle: 0.15,
    fruit: 0.55,
    corner: 0.75,
    login: 0.25
  };

  function clearSlideTransforms(slideEl: HTMLElement) {
    slideEl.style.clipPath = '';
    Object.keys(PARALLAX).forEach((l) => {
      const el = getLayer(slideEl, l);
      if (el) el.style.transform = '';
    });
  }

  function showSlideError(idx: number, msg: string) {
    const errEl = container.querySelector(`[data-login-err="${idx}"]`) as HTMLElement | null;
    if (!errEl) return;
    if (msg) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    } else {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  }

  async function submitSlide(idx: number) {
    const spec = SLIDES[idx];
    const inputEl = container.querySelector(`[data-login-input="${idx}"]`) as HTMLInputElement | null;
    const btnEl = container.querySelector(`[data-login-btn="${idx}"]`) as HTMLButtonElement | null;
    if (!spec || !inputEl) return;
    noteInteraction();
    showSlideError(idx, '');

    const isNum = spec.role === 'student' || spec.role === 'parent';
    const cleaned = isNum ? digits(inputEl.value) : normStaffHero(inputEl.value);
    inputEl.value = cleaned;
    if (!cleaned) {
      showSlideError(idx, isNum ? 'اكتب كود الدخول (أرقام فقط).' : 'اكتب كود الدخول بشكل صحيح.');
      inputEl.focus();
      return;
    }

    if (btnEl) {
      btnEl.disabled = true;
      const span = btnEl.querySelector('span');
      if (span) span.textContent = 'جاري التحقق…';
    }

    try {
      await onSubmitLogin(spec.role, cleaned, (msg) => {
        showSlideError(idx, msg);
        inputEl.focus();
      });
    } finally {
      if (!destroyed && btnEl && document.contains(btnEl)) {
        btnEl.disabled = false;
        const span = btnEl.querySelector('span');
        if (span) span.textContent = 'دخول';
      }
    }
  }

  function goTo(targetIdx: number, explicitDir?: 1 | -1) {
    const nextIdx = ((targetIdx % SLIDES.length) + SLIDES.length) % SLIDES.length;
    if (nextIdx === current || animating) return;

    const dir: 1 | -1 = explicitDir ?? (nextIdx > current ? 1 : -1);
    const prevIdx = current;
    const slideA = slideEls[prevIdx];
    const slideB = slideEls[nextIdx];

    if (document.activeElement && (document.activeElement as HTMLElement).closest('.sn-slide-login')) {
      (document.activeElement as HTMLElement).blur();
    }

    current = nextIdx;
    document.body.style.background = SLIDES[current].bg;
    updateUnderline(reducedMotion());

    if (reducedMotion()) {
      slideEls.forEach((el, i) => {
        el.classList.remove('is-active', 'is-under');
        clearSlideTransforms(el);
        el.setAttribute('aria-hidden', i !== current ? 'true' : 'false');
        if (i === current) el.classList.add('is-active');
      });
      return;
    }

    animating = true;
    const frameW = Math.max(window.innerWidth, 1440 * uVal);

    slideEls.forEach((el, i) => {
      el.classList.remove('is-active', 'is-under');
      clearSlideTransforms(el);
      if (i !== prevIdx && i !== nextIdx) el.setAttribute('aria-hidden', 'true');
    });

    slideA.classList.add('is-active');
    slideA.setAttribute('aria-hidden', 'false');
    slideB.classList.add('is-under');
    slideB.setAttribute('aria-hidden', 'false');

    Object.entries(PARALLAX).forEach(([layer, factor]) => {
      const el = getLayer(slideB, layer);
      if (el) el.style.transform = `translateX(${dir * factor * frameW}px)`;
    });

    const t0 = performance.now();
    const wipeDur = 970;
    const bEndT = 0.92;

    function tick(now: number) {
      if (destroyed) return;
      const t = (now - t0) / wipeDur;
      const c = coverAt(Math.min(1, t));

      if (t <= 1) {
        slideA.style.clipPath = dir === 1 ? `inset(0 ${c * 100}% 0 0)` : `inset(0 0 0 ${c * 100}%)`;
        const drift = -dir * c * 0.14 * frameW;
        Object.keys(PARALLAX).forEach((l) => {
          const el = getLayer(slideA, l);
          if (el) el.style.transform = `translateX(${drift}px)`;
        });
      } else {
        slideA.style.clipPath = dir === 1 ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)';
      }

      const k = easeOutQuad(clamp01((t - 0.5) / 0.42));
      Object.entries(PARALLAX).forEach(([layer, factor]) => {
        const el = getLayer(slideB, layer);
        if (el) el.style.transform = `translateX(${dir * (1 - k) * factor * frameW}px)`;
      });

      if (t < 1 || t < bEndT) {
        rafId = requestAnimationFrame(tick);
      } else {
        slideA.classList.remove('is-active');
        slideA.setAttribute('aria-hidden', 'true');
        clearSlideTransforms(slideA);
        slideB.classList.remove('is-under');
        slideB.classList.add('is-active');
        clearSlideTransforms(slideB);
        animating = false;
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  function runOpeningSequence() {
    const uiReveals = [
      { sel: '#sn-ui-logo', delay: 250 },
      { sel: '#sn-ui-tabs', delay: 330 },
      { sel: '#sn-ui-account', delay: 410 }
    ];
    const introCurtain = container.querySelector('#sn-intro-curtain') as HTMLElement | null;

    const finishAll = () => {
      uiReveals.forEach(({ sel }) => {
        const el = container.querySelector(sel);
        if (el) el.classList.remove('sn-anim-hide');
      });
      if (introCurtain) introCurtain.remove();
      clearSlideTransforms(slideEls[0]);
    };

    if (reducedMotion()) {
      finishAll();
      return;
    }

    if (introCurtain) {
      window.setTimeout(() => {
        if (!destroyed) introCurtain.classList.add('is-leaving');
      }, 420);
      window.setTimeout(() => {
        if (!destroyed) introCurtain.remove();
      }, 980);
    }

    const frameW = Math.max(window.innerWidth, 1440 * uVal);
    const s0 = slideEls[0];

    Object.entries(PARALLAX).forEach(([layer, factor]) => {
      const el = getLayer(s0, layer);
      if (!el) return;
      el.style.transition = 'none';
      el.style.transform = `translateX(${factor * frameW}px)`;
      void el.offsetWidth;
      el.style.transition = 'transform 900ms cubic-bezier(0.22, 0.8, 0.3, 1)';
      el.style.transform = 'translateX(0px)';
    });

    setTimeout(() => {
      if (!destroyed && !animating) {
        Object.keys(PARALLAX).forEach((l) => {
          const el = getLayer(s0, l);
          if (el) {
            el.style.transition = '';
            el.style.transform = '';
          }
        });
      }
    }, 950);

    uiReveals.forEach(({ sel, delay }) => {
      setTimeout(() => {
        if (destroyed) return;
        const el = container.querySelector(sel);
        if (el) el.classList.remove('sn-anim-hide');
      }, delay);
    });

    failsafeId = window.setTimeout(finishAll, 3000);
  }

  function noteInteraction() {
    lastInteraction = Date.now();
  }

  const onResize = () => updateScale();
  window.addEventListener('resize', onResize);

  tabEls.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      noteInteraction();
      goTo(idx);
    });
  });

  const supportModal = container.querySelector('#sn-support-modal') as HTMLElement | null;
  const supportBtn = container.querySelector('#sn-support-open') as HTMLButtonElement | null;

  function setSupportModal(open: boolean) {
    supportVisible = open;
    modalPaused = open;
    if (supportModal) supportModal.classList.toggle('hidden', !open);
    if (supportBtn) supportBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    noteInteraction();
  }

  supportBtn?.addEventListener('click', () => {
    setSupportModal(!supportVisible);
  });

  container.querySelector('#sn-support-close')?.addEventListener('click', () => {
    setSupportModal(false);
  });

  supportModal?.addEventListener('click', (e) => {
    if (e.target === supportModal) setSupportModal(false);
  });

  void fetch('/api/public/support')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (destroyed || !data || typeof data !== 'object') return;
      supportInfo = {
        supportWa: typeof data.supportWa === 'string' ? data.supportWa : supportInfo.supportWa,
        supportText: typeof data.supportText === 'string' && data.supportText.trim() ? data.supportText : supportInfo.supportText,
        supportLinks: Array.isArray(data.supportLinks) ? data.supportLinks : supportInfo.supportLinks
      };
      const hdr = container.querySelector('#sn-header-links');
      const grid = container.querySelector('#sn-support-grid');
      const sub = container.querySelector('#sn-support-sub');
      if (hdr) hdr.innerHTML = renderHeaderQuickLinksHtml();
      if (grid) grid.innerHTML = renderSupportCardsHtml();
      if (sub) sub.textContent = supportInfo.supportText;
    })
    .catch(() => {
      /* fallback defaults remain active */
    });

  SLIDES.forEach((s, idx) => {
    const form = container.querySelector(`[data-login-form="${idx}"]`) as HTMLFormElement | null;
    const input = container.querySelector(`[data-login-input="${idx}"]`) as HTMLInputElement | null;
    const eyeBtn = container.querySelector(`[data-login-eye="${idx}"]`) as HTMLButtonElement | null;
    const isNum = s.role === 'student' || s.role === 'parent';

    if (input) {
      input.addEventListener('focus', () => {
        inputFocused = true;
        noteInteraction();
      });
      input.addEventListener('blur', () => {
        inputFocused = false;
        noteInteraction();
      });
      input.addEventListener('input', () => {
        noteInteraction();
        const raw = input.value;
        const cleaned = isNum ? digits(raw) : normStaffHero(raw);
        input.value = cleaned;
        if (!isNum && /[ء-ي]/.test(raw)) {
          showSlideError(idx, 'حوّل لوحة المفاتيح للإنجليزية لكتابة الحروف.');
        } else {
          showSlideError(idx, '');
        }
      });
    }

    if (eyeBtn && input) {
      eyeBtn.addEventListener('click', () => {
        noteInteraction();
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        eyeBtn.innerHTML = ic(show ? 'eyeOff' : 'eye');
        eyeBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
        eyeBtn.setAttribute('aria-label', show ? 'إخفاء الكود' : 'إظهار الكود');
        input.focus();
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        void submitSlide(idx);
      });
    }
  });

  const onKey = (e: KeyboardEvent) => {
    if (supportVisible && e.key === 'Escape') {
      setSupportModal(false);
      return;
    }
    if (modalPaused || inputFocused) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowLeft') {
      noteInteraction();
      goTo(current - 1, -1);
    } else if (e.key === 'ArrowRight') {
      noteInteraction();
      goTo(current + 1, 1);
    }
  };
  window.addEventListener('keydown', onKey);

  let downX = 0;
  let downY = 0;
  let tracking = false;

  const onPointerDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a, input, form, .sn-slide-login')) return;
    downX = e.clientX;
    downY = e.clientY;
    tracking = true;
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!tracking) return;
    tracking = false;
    const dx = e.clientX - downX;
    const dy = e.clientY - downY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      noteInteraction();
      if (dx < 0) goTo(current + 1, 1);
      else goTo(current - 1, -1);
    }
  };

  stage.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  autoplayId = window.setInterval(() => {
    if (destroyed || modalPaused || inputFocused || animating || document.hidden) return;
    const activeInput = container.querySelector(`[data-login-input="${current}"]`) as HTMLInputElement | null;
    if (activeInput && activeInput.value.trim().length > 0) return;
    if (Date.now() - lastInteraction < 30000) return;
    goTo(current + 1, 1);
  }, 2600);

  document.body.classList.add('sn-hero-mode');
  document.body.style.background = SLIDES[0].bg;
  updateScale();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (destroyed) return;
      updateScale();
      runOpeningSequence();
    });
  } else {
    runOpeningSequence();
  }

  return {
    goTo: (idx: number) => goTo(idx),
    setModalPaused: (p: boolean) => {
      modalPaused = p;
      if (!p) noteInteraction();
    },
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      clearInterval(autoplayId);
      clearTimeout(failsafeId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
      stage.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.body.classList.remove('sn-hero-mode');
      document.body.style.background = '';
    }
  };
}
