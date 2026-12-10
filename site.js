/* Site script: reveal on scroll, screen lightbox, email copy, strips, header state. */

/* ── появление блоков ───────────────────────────────────────────────── */
// при захвате макета в фигму ничего не прокручивается, поэтому показываем все сразу
if (location.hash.includes('figmacapture')) {
  document.querySelectorAll('.rv, .stg').forEach((el) => el.classList.add('in'));
} else {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.rv, .stg').forEach((el) => io.observe(el));
}

const icon = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"` +
  ` stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

const ARROW_LEFT  = 'M15 5l-7 7 7 7';
const ARROW_RIGHT = 'M9 5l7 7-7 7';
const CROSS       = 'M6 6l12 12M18 6 6 18';

// подписи для кнопок и скринридера — у английской версии свои
const EN = document.documentElement.lang === 'en';
const L = EN
  ? { prev: 'Previous screen', next: 'Next screen', close: 'Close', copied: 'Address copied ✓' }
  : { prev: 'Предыдущий экран', next: 'Следующий экран', close: 'Закрыть', copied: 'Адрес скопирован ✓' };

/* ── увеличение экранов ─────────────────────────────────────────────── */
// Кабинеты и схемы в кейсах на десктопе сжаты до нечитаемых подписей.
// Клик открывает экран на весь вьюпорт; внутри одной карточки — листание.
const zoomables = Array.from(document.querySelectorAll('.fig img, .shot img'));
if (zoomables.length) {
  const lb = document.createElement('div');
  lb.className = 'lb';
  lb.hidden = true;
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.innerHTML =
    `<img class="lb__img" alt="">` +
    `<p class="lb__count"></p>` +
    `<p class="lb__cap"></p>` +
    `<button type="button" class="lb__btn lb__close" aria-label="${L.close}">${icon(CROSS)}</button>` +
    `<button type="button" class="lb__btn lb__prev" aria-label="${L.prev}">${icon(ARROW_LEFT)}</button>` +
    `<button type="button" class="lb__btn lb__next" aria-label="${L.next}">${icon(ARROW_RIGHT)}</button>`;
  document.body.append(lb);
  const big = lb.querySelector('.lb__img');
  const cap = lb.querySelector('.lb__cap');
  const count = lb.querySelector('.lb__count');
  const [closeBtn, prevBtn, nextBtn] = lb.querySelectorAll('button');
  let group = [], idx = 0, opener = null;

  const show = () => {
    const img = group[idx];
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    const fc = img.closest('figure')?.querySelector('figcaption');
    cap.textContent = img.alt || (fc ? fc.textContent.trim() : '');
    prevBtn.hidden = nextBtn.hidden = group.length < 2;
    count.textContent = group.length > 1 ? `${idx + 1} / ${group.length}` : '';
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx === group.length - 1;
  };
  const open = (img) => {
    group = Array.from(img.closest('figure').querySelectorAll('img'));
    idx = group.indexOf(img);
    opener = img;
    show();
    lb.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    requestAnimationFrame(() => lb.classList.add('is-open'));
    closeBtn.focus();
  };
  const close = () => {
    lb.classList.remove('is-open');
    lb.hidden = true;
    document.documentElement.style.overflow = '';
    opener?.closest('[tabindex]')?.focus();
  };
  const step = (d) => { idx = Math.max(0, Math.min(group.length - 1, idx + d)); show(); };

  zoomables.forEach((img) => img.classList.add('zoomable'));
  // Лента захватывает указатель ради протяжки мышью, и клик достается ей, а не
  // картинке. Поэтому экран под курсором ищем по координатам. Протяжку карусель
  // гасит сама в фазе захвата, сюда доходит только настоящий клик.
  document.addEventListener('click', (e) => {
    // клик внутри окна просмотра его закрывает — не открываем заново то, что под ним
    if (!lb.hidden || lb.contains(e.target)) return;
    const img = e.target.closest?.('.zoomable') ||
      document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.classList?.contains('zoomable'));
    if (img) open(img);
  });
  // keyboard: focus a screen strip and press Enter to open the screen in the middle
  document.addEventListener('keydown', (e) => {
    const track = document.activeElement;
    if (e.key !== 'Enter' || !lb.hidden || !track?.classList.contains('w-strip')) return;
    const mid = track.getBoundingClientRect().left + track.clientWidth / 2;
    const imgs = Array.from(track.querySelectorAll('.zoomable'));
    const img = imgs.sort((a, b) => {
      const da = Math.abs(a.getBoundingClientRect().left + a.offsetWidth / 2 - mid);
      const db = Math.abs(b.getBoundingClientRect().left + b.offsetWidth / 2 - mid);
      return da - db;
    })[0];
    if (img) { e.preventDefault(); open(img); }
  });
  closeBtn.addEventListener('click', close);
  big.addEventListener('click', close);
  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
}

/* ── копирование почты ──────────────────────────────────────────────── */
// mailto на десктопе часто открывает не тот клиент или ничего. Кнопка копирует
// адрес и показывает подтверждение; если буфер недоступен — обычный mailto.
// Toast at the bottom of the screen: copy confirmation on phones and the fallback
// where the clipboard is blocked (in-app browsers) — then the address itself is shown.
let toast, toastTimer;
const hideToast = () => { if (toast) { toast.remove(); toast = null; } };
const showToast = (text, fallback) => {
  hideToast();
  clearTimeout(toastTimer);
  toast = document.createElement('div');
  toast.className = 'w-toast' + (fallback ? ' w-toast--fallback' : '');
  toast.setAttribute('role', 'status');
  toast.textContent = text;
  document.body.append(toast);
  if (!fallback) toastTimer = setTimeout(hideToast, 2000);
};
document.addEventListener('click', (e) => {
  if (toast && toast.classList.contains('w-toast--fallback') && !toast.contains(e.target) && !e.target.closest('[data-copy]')) hideToast();
});
const narrow = matchMedia('(max-width: 640px)');

document.querySelectorAll('[data-copy]').forEach((a) => {
  const label = a.querySelector('[data-copy-label]') || a;
  const text = label.textContent;
  // in text-link rows the label stays put and the confirmation shows as a tip next to it
  const tipMode = !!a.closest('.w-links');
  const live = document.createElement('span');
  live.className = 'visually-hidden';
  live.setAttribute('aria-live', 'polite');
  a.append(live);
  let timer;
  const done = () => {
    live.textContent = L.copied;
    if (tipMode && narrow.matches) showToast(L.copied);
    else if (tipMode) a.dataset.tip = L.copied;
    else label.textContent = L.copied;
    a.classList.add('is-copied');
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!tipMode) label.textContent = text;
      live.textContent = '';
      a.classList.remove('is-copied');
    }, 2000);
  };
  const fail = () => {
    if (!tipMode) { location.href = a.href; return; }
    showToast(a.dataset.copy, true);
    live.textContent = a.dataset.copy;
  };
  a.addEventListener('click', (e) => {
    e.preventDefault();
    if (!navigator.clipboard) { fail(); return; }
    navigator.clipboard.writeText(a.dataset.copy).then(done).catch(fail);
  });
});

// v5: screen strips scroll sideways when they overflow — make them reachable by keyboard
document.querySelectorAll('.w-strip').forEach((s) => {
  s.tabIndex = 0;
  s.setAttribute('role', 'region');
  const cap = s.closest('figure')?.querySelector('figcaption')?.textContent.trim();
  if (cap) s.setAttribute('aria-label', cap);
});

// v5.1: "1 / N" counter under screen strips that scroll sideways
document.querySelectorAll('.w-strip, .w-case .w-stage').forEach((s) => {
  const imgs = s.querySelectorAll('img');
  if (imgs.length < 2) return;
  const c = document.createElement('span');
  c.className = 'w-count';
  c.setAttribute('aria-hidden', 'true');
  s.after(c);
  const update = () => {
    c.hidden = s.scrollWidth <= s.clientWidth + 2;
    const mid = s.scrollLeft + s.clientWidth / 2;
    let i = 0;
    imgs.forEach((im, k) => { if (im.offsetLeft <= mid) i = k; });
    c.textContent = `${i + 1} / ${imgs.length}`;
  };
  s.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  addEventListener('load', update);
  update();
});

// v5.6: header — the current section is highlighted. On the homepage it follows scrolling;
// on case pages "Cases" is always the current section.
{
  const links = [...document.querySelectorAll('.nav__links a')];
  const mark = (a) => links.forEach((l) => l.classList.toggle('is-active', l === a));
  if (document.querySelector('main.k')) {
    mark(links.find((l) => l.getAttribute('href').endsWith('#cases')));
  } else {
    const pairs = links.map((l) => [l, document.querySelector(l.getAttribute('href'))]).filter(([, s]) => s);
    const spy = () => {
      const y = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 64) + 24;
      let cur = null;
      pairs.forEach(([l, sec]) => { if (sec.getBoundingClientRect().top <= y) cur = l; });
      // at the very bottom the last section is current even if its top never reaches the header
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) cur = pairs[pairs.length - 1][0];
      mark(cur);
    };
    addEventListener('scroll', spy, { passive: true });
    addEventListener('resize', spy);
    spy();
  }
}

// v5.6: a screen that failed to load leaves a quiet placeholder instead of a broken icon
document.querySelectorAll('.w-strip img, .w-stage img, .fig__img img, img.fig__img').forEach((img) => {
  const broken = () => {
    const ph = document.createElement('span');
    ph.className = 'w-broken';
    ph.textContent = EN ? 'Image failed to load' : 'Экран не загрузился';
    img.replaceWith(ph);
  };
  img.addEventListener('error', broken, { once: true });
});
