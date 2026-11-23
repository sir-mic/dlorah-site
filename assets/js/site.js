/* D'lorah presentation site — interactions, demo parser, tour, and studio. */
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const INSTALL_URL =
    'https://github.com/sir-mic/dlorah-downloads/releases/download/v0.8.0-beta.3/Dlorah-0.8.0-beta.3-setup.exe';
  const BIBLE = window.DLORAH_BIBLE;

  const escapeHTML = (value) =>
    String(value).replace(/[&<>"']/g, (character) => {
      const entities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      };
      return entities[character];
    });

  const prefersReducedMotion = () => reduceMotion.matches;

  /* -----------------------------------------------------------------------
     Clipboard + toast
     ----------------------------------------------------------------------- */
  function legacyCopy(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(textarea);

    if (!copied) throw new Error('Copy command failed');
    return true;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        // Fall through to the selection-based approach for file:// and older browsers.
      }
    }
    return legacyCopy(text);
  }

  const toastElement = $('#toast');
  const toastText = $('#toast-text');
  let toastTimer = 0;

  function showToast(message) {
    if (!toastElement || !toastText) return;
    window.clearTimeout(toastTimer);
    toastText.textContent = message;
    toastElement.classList.add('is-show');
    toastTimer = window.setTimeout(() => {
      toastElement.classList.remove('is-show');
    }, 3000);
  }

  function copyInstallerLink() {
    copyText(INSTALL_URL)
      .then(() => showToast('Installer link copied. Paste it wherever you need it.'))
      .catch(() => showToast('Copy was blocked. Use the download button instead.'));
  }

  /* -----------------------------------------------------------------------
     Dialogs
     ----------------------------------------------------------------------- */
  const dialogs = $$('dialog');

  function updateDialogState() {
    const hasOpenDialog = dialogs.some((dialog) => dialog.open);
    document.body.classList.toggle('has-dialog', hasOpenDialog);
  }

  function openDialog(dialog) {
    if (!dialog || dialog.open) return;
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    updateDialogState();
  }

  function closeDialog(dialog) {
    if (!dialog || !dialog.open) return;
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
    updateDialogState();
  }

  dialogs.forEach((dialog) => {
    dialog.addEventListener('close', updateDialogState);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
  });

  document.addEventListener('click', (event) => {
    const closeButton = event.target.closest('[data-close-dialog]');
    if (!closeButton) return;
    closeDialog(closeButton.closest('dialog'));
  });

  /* -----------------------------------------------------------------------
     Header, menu, progress, active nav
     ----------------------------------------------------------------------- */
  const header = $('#site-header');
  const navToggle = $('#nav-toggle');
  const scrollProgress = $('#scroll-progress');
  const navLinks = $$('.nav a[href^="#"]');
  const navSections = navLinks
    .map((link) => {
      const target = document.getElementById(link.getAttribute('href').slice(1));
      return target ? { link, target } : null;
    })
    .filter(Boolean);

  function setMobileNav(open) {
    document.body.classList.toggle('nav-open', open);
    if (navToggle) {
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
  }

  if (navToggle) {
    navToggle.addEventListener('click', () => {
      setMobileNav(!document.body.classList.contains('nav-open'));
    });
  }

  navLinks.forEach((link) => {
    link.addEventListener('click', () => setMobileNav(false));
  });

  function updateActiveNav() {
    const threshold = (header ? header.offsetHeight : 72) + 80;
    let active = null;

    navSections.forEach(({ link, target }) => {
      if (target.getBoundingClientRect().top <= threshold) active = link;
    });

    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      active = navLinks[navLinks.length - 1] || active;
    }

    navLinks.forEach((link) => {
      link.classList.toggle('is-active', link === active);
    });
  }

  let scrollTicking = false;

  function updateScrollUI() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;

    if (scrollProgress) scrollProgress.style.transform = `scaleX(${progress})`;
    if (header) header.classList.toggle('is-scrolled', scrollTop > 12);
    updateActiveNav();
    scrollTicking = false;
  }

  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(updateScrollUI);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 900) setMobileNav(false);
    onScroll();
  });

  function scrollToSection(id) {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start'
    });
  }

  /* -----------------------------------------------------------------------
     Reveal-on-scroll + hero tilt
     ----------------------------------------------------------------------- */
  const revealElements = $$('[data-reveal]');

  if ('IntersectionObserver' in window && !prefersReducedMotion()) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -7% 0px' }
    );
    revealElements.forEach((element) => revealObserver.observe(element));
  } else {
    revealElements.forEach((element) => element.classList.add('is-visible'));
  }

  const heroStage = $('.hero-stage');
  const heroInner = heroStage ? $('.stage-inner', heroStage) : null;

  if (heroStage && heroInner && !prefersReducedMotion() && window.matchMedia('(hover: hover)').matches) {
    heroStage.addEventListener('pointermove', (event) => {
      const rect = heroStage.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      heroInner.style.transform =
        `perspective(1200px) rotateX(${(-y * 3.2).toFixed(2)}deg) rotateY(${(x * 4.4).toFixed(2)}deg)`;
    });

    heroStage.addEventListener('pointerleave', () => {
      heroInner.style.transform = '';
    });
  }

  /* -----------------------------------------------------------------------
     Live demo — parser
     ----------------------------------------------------------------------- */
  const demoForm = $('#demo-form');
  const demoInput = $('#demo-ref');
  const demoAuto = $('#demo-auto');
  const demoError = $('#demo-error');
  const demoErrorText = $('#demo-error-text');
  const demoPreviewRef = $('#demo-preview-ref');
  const demoPreviewBodyRef = $('#demo-preview-body .preview-ref');
  const demoPreviewText = $('#demo-preview-text');
  const demoDisplay = $('#demo-display');
  const demoLiveRef = $('#demo-live-ref');
  const demoLiveText = $('#demo-live-text');
  const demoLiveMeta = $('#demo-live-meta');
  const demoOutputScreen = $('#demo-output-screen');
  const demoOutputRef = $('#demo-output-ref');
  const demoOutputText = $('#demo-output-text');
  const demoPrev = $('#demo-prev');
  const demoNext = $('#demo-next');
  const demoHistoryList = $('#demo-history-list');
  const demoClearHistory = $('#demo-clear-history');
  const demoSection = $('#demo');

  const demoState = {
    preview: null,
    live: null,
    history: [],
    auto: false
  };

  function normalizeReference(value) {
    return String(value)
      .toLowerCase()
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\./g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const aliasCache = new Map();

  // Exact spellings that resolve to a book. For numbered books the number is
  // combined with every alias of the base book ("jn" -> "1 jn"), while short
  // 2/3-letter inputs for other books are handled by the prefix pass below.
  function aliasesFor(book) {
    if (aliasCache.has(book.id)) return aliasCache.get(book.id);

    const aliases = new Set();
    const add = (value) => {
      const normalized = normalizeReference(value);
      if (normalized) aliases.add(normalized);
    };
    const addPrefixes = (value, into) => {
      for (const word of normalizeReference(value).split(' ')) {
        if (word.length >= 2) into.add(word.slice(0, 2));
        if (word.length >= 3) into.add(word.slice(0, 3));
      }
    };

    add(book.id);
    add(book.name);
    add(book.display);
    for (const alias of book.aliases || []) add(alias);

    const numbered = String(book.name || '').match(/^(\d+)\s+(.+)$/);
    if (!numbered) {
      aliasCache.set(book.id, aliases);
      return aliases;
    }

    const number = numbered[1];
    const primaryName = numbered[2];
    const baseAliases = new Set();

    const addBase = (value) => {
      const normalized = normalizeReference(value);
      if (normalized) baseAliases.add(normalized);
    };

    addBase(primaryName);
    addPrefixes(primaryName, baseAliases);

    for (const alias of book.aliases || []) {
      const normalized = normalizeReference(alias);
      const base = normalized.startsWith(number)
        ? normalized.replace(/^\d+\s*/, '')
        : normalized;
      addBase(base);
      addPrefixes(base, baseAliases);
    }

    const baseBook = BIBLE.books.find(
      (candidate) =>
        !/^\d/.test(candidate.name || '') &&
        normalizeReference(candidate.name) === normalizeReference(primaryName)
    );
    if (baseBook) {
      for (const alias of aliasesFor(baseBook)) baseAliases.add(alias);
    }

    for (const base of baseAliases) {
      if (base.startsWith(number) || base.startsWith(`${number} `)) continue;
      add(`${number} ${base}`);
      add(`${number}${base}`);
    }

    // Accept the number with or without a following space: "1 jn" and "1jn".
    for (const alias of Array.from(aliases)) {
      const numberedAlias = alias.match(/^(\d+)\s*(.+)$/);
      if (numberedAlias) {
        add(`${numberedAlias[1]} ${numberedAlias[2]}`);
        add(`${numberedAlias[1]}${numberedAlias[2]}`);
      }
    }

    aliasCache.set(book.id, aliases);
    return aliases;
  }

  function findBook(input) {
    if (!BIBLE || !Array.isArray(BIBLE.books)) return null;
    const normalized = normalizeReference(input);
    if (!normalized) return null;

    for (const book of BIBLE.books) {
      if (aliasesFor(book).has(normalized)) return book;
    }

    if (normalized.length >= 2) {
      for (const book of BIBLE.books) {
        for (const alias of aliasesFor(book)) {
          if (alias.startsWith(normalized)) return book;
        }
      }
    }

    return null;
  }

  function createDemoResult(book, chapter, start, end, chapterOnly = false) {
    const key = `${book.id}.${chapter}`;
    const verses = BIBLE && BIBLE.chapters ? BIBLE.chapters[key] : null;
    if (!Array.isArray(verses)) {
      return {
        ok: false,
        error: `${book.display} ${chapter} is not in this demo sample. Try John 3, Psalm 23, or Romans 8.`
      };
    }

    if (start < 1 || start > verses.length) {
      return {
        ok: false,
        error: `${book.display} ${chapter} has ${verses.length} verses in this sample. Try verse 1–${verses.length}.`
      };
    }

    const safeEnd = Math.min(Math.max(end, start), verses.length);
    const label = book.display || book.name;
    const passage = verses.slice(start - 1, safeEnd).map((text, index) => ({
      number: start + index,
      text
    }));

    const fullChapter = start === 1 && safeEnd === verses.length;
    let ref;
    if (chapterOnly && fullChapter) {
      ref = `${label} ${chapter}`;
    } else if (start === safeEnd) {
      ref = `${label} ${chapter}:${start}`;
    } else {
      ref = `${label} ${chapter}:${start}\u2013${safeEnd}`;
    }

    return {
      ok: true,
      book,
      bookId: book.id,
      bookLabel: label,
      chapter,
      verseStart: start,
      verseEnd: safeEnd,
      chapterOnly,
      chapterLength: verses.length,
      fullChapter,
      verses: passage,
      text: passage.map((verse) => verse.text).join(' '),
      ref
    };
  }

  function parseDemoReference(input) {
    if (!BIBLE || !Array.isArray(BIBLE.books) || !BIBLE.chapters) {
      return {
        ok: false,
        error: 'The demo text did not load. Open the site from its folder and refresh the page.'
      };
    }

    if (!input || !String(input).trim()) {
      return { ok: false, error: 'Enter a reference, for example John 3:16 or Juan 3:16.' };
    }

    const cleaned = String(input)
      .trim()
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\s*:\s*/g, ':')
      .replace(/\s*-\s*/g, '-');

    let bookPart = '';
    let rest = '';

    const numbered = cleaned.match(/^(\d+)\s+(.+)$/);
    if (numbered) {
      const after = numbered[2];
      const chapterMatch = after.match(/^(.+?)\s+(\d+)(?::(\d+)(?:-(\d+))?)?$/);
      if (chapterMatch) {
        bookPart = `${numbered[1]} ${chapterMatch[1]}`;
        rest =
          chapterMatch[2] +
          (chapterMatch[3] ? `:${chapterMatch[3]}` : '') +
          (chapterMatch[4] ? `-${chapterMatch[4]}` : '');
      } else {
        bookPart = `${numbered[1]} ${after}`;
      }
    } else {
      const chapterMatch = cleaned.match(/^(.+?)\s+(\d+)(?::(\d+)(?:-(\d+))?)?$/);
      if (chapterMatch) {
        bookPart = chapterMatch[1];
        rest =
          chapterMatch[2] +
          (chapterMatch[3] ? `:${chapterMatch[3]}` : '') +
          (chapterMatch[4] ? `-${chapterMatch[4]}` : '');
      } else {
        bookPart = cleaned;
      }
    }

    const book = findBook(bookPart);
    if (!book) {
      return {
        ok: false,
        error: `Unknown book “${bookPart.trim()}”. Try an English or Tagalog name, such as John or Juan.`
      };
    }

    if (!rest) {
      return { ok: false, error: `Add a chapter after ${book.display || book.name}, for example ${book.display || book.name} 3.` };
    }

    const chapterVerse = rest.match(/^(\d+)(?::(\d+)(?:-(\d+))?)?$/);
    if (!chapterVerse) {
      return {
        ok: false,
        error: 'That reference is not quite right. Try John 3:16, John 3:16-18, or Juan 3:16.'
      };
    }

    const chapter = Number.parseInt(chapterVerse[1], 10);
    const verseStart = chapterVerse[2] ? Number.parseInt(chapterVerse[2], 10) : undefined;
    const verseEnd = chapterVerse[3] ? Number.parseInt(chapterVerse[3], 10) : undefined;

    if (chapter < 1) return { ok: false, error: 'Chapter must be 1 or greater.' };
    if (verseStart !== undefined && verseStart < 1) {
      return { ok: false, error: 'Verse must be 1 or greater.' };
    }
    if (verseStart !== undefined && verseEnd !== undefined && verseEnd < verseStart) {
      return { ok: false, error: 'The end verse must come after the start verse.' };
    }

    if (verseStart === undefined) {
      const key = `${book.id}.${chapter}`;
      const verses = BIBLE.chapters[key];
      if (!Array.isArray(verses)) {
        return createDemoResult(book, chapter, 1, 1, true);
      }
      const end = Math.min(6, verses.length);
      return createDemoResult(book, chapter, 1, end, true);
    }

    return createDemoResult(book, chapter, verseStart, verseEnd || verseStart, false);
  }

  function clearDemoError() {
    if (demoError) demoError.hidden = true;
    if (demoInput) demoInput.removeAttribute('aria-invalid');
  }

  function showDemoError(message) {
    if (!demoError || !demoErrorText) return;
    demoErrorText.textContent = message;
    demoError.hidden = false;
    if (demoInput) demoInput.setAttribute('aria-invalid', 'true');
  }

  function flash(element) {
    if (!element || prefersReducedMotion()) return;
    element.classList.remove('is-updating');
    void element.offsetWidth;
    element.classList.add('is-updating');
    window.setTimeout(() => element.classList.remove('is-updating'), 650);
  }

  function renderDemoPreview(result) {
    if (!result || !result.ok) return;
    if (demoPreviewRef) demoPreviewRef.textContent = result.ref;
    if (demoPreviewBodyRef) demoPreviewBodyRef.textContent = result.ref;
    if (demoPreviewText) demoPreviewText.textContent = result.text;
    flash($('#demo-preview-card'));
  }

  function renderDemoLive(result, animate = true) {
    if (!result || !result.ok) return;

    if (demoLiveRef) demoLiveRef.textContent = result.ref;
    if (demoLiveText) demoLiveText.textContent = result.text;
    if (demoLiveMeta) {
      const count = result.verseEnd - result.verseStart + 1;
      demoLiveMeta.textContent = `KJV \u00b7 ${count} ${count === 1 ? 'verse' : 'verses'}`;
    }
    if (demoOutputRef) demoOutputRef.textContent = result.ref;
    if (demoOutputText) {
      demoOutputText.textContent = result.text;
      demoOutputText.dataset.long = result.text.length > 240 ? 'true' : 'false';
    }

    if (animate) {
      flash($('#demo-live-card'));
      flash(demoOutputScreen);
    }
  }

  function renderHistory() {
    if (!demoHistoryList) return;

    if (!demoState.history.length) {
      demoHistoryList.innerHTML =
        '<div class="history-empty">No verses yet. Parse one and press Display to add it here.</div>';
      return;
    }

    demoHistoryList.innerHTML = demoState.history
      .map((result) => {
        const isLive = demoState.live && demoState.live.ref === result.ref;
        return [
          '<div class="history-item"',
          isLive ? ' aria-current="true"' : '',
          '>',
          isLive ? '<span class="live-dot" aria-hidden="true"></span>' : '',
          `<button class="select" type="button" data-history-select="${escapeHTML(result.ref)}">${escapeHTML(result.ref)}</button>`,
          `<button class="remove" type="button" data-history-remove="${escapeHTML(result.ref)}" aria-label="Remove ${escapeHTML(result.ref)} from verse history">`,
          '<svg class="icon" aria-hidden="true"><use href="#i-x" /></svg>',
          '</button>',
          '</div>'
        ].join('');
      })
      .join('');
  }

  function addToHistory(result) {
    if (!result || !result.ok) return;
    demoState.history = demoState.history.filter((item) => item.ref !== result.ref);
    demoState.history.unshift(result);
    demoState.history = demoState.history.slice(0, 12);
    renderHistory();
  }

  function updateDemoNavigation() {
    const live = demoState.live;
    if (!demoPrev || !demoNext) return;

    if (!live || !live.ok) {
      demoPrev.disabled = true;
      demoNext.disabled = true;
      return;
    }

    demoPrev.disabled = live.verseStart <= 1;
    demoNext.disabled = live.verseEnd >= live.chapterLength;
  }

  function displayDemoResult(result) {
    if (!result || !result.ok) return;
    clearDemoError();
    demoState.live = result;
    renderDemoLive(result, true);
    addToHistory(result);
    updateDemoNavigation();
    if (demoInput) demoInput.value = result.ref;
  }

  function parseAndPreview(options = {}) {
    const result = parseDemoReference(demoInput ? demoInput.value : '');
    if (!result.ok) {
      showDemoError(result.error);
      return null;
    }

    clearDemoError();
    demoState.preview = result;
    renderDemoPreview(result);

    if (options.display || demoState.auto) displayDemoResult(result);
    return result;
  }

  function tryDemoReference(reference, shouldDisplay = false) {
    if (!demoInput) return;
    demoInput.value = reference;
    scrollToSection('demo');
    window.setTimeout(() => {
      parseAndPreview({ display: shouldDisplay });
      demoInput.focus({ preventScroll: true });
    }, prefersReducedMotion() ? 0 : 350);
  }

  function stepDemo(direction) {
    const live = demoState.live;
    if (!live || !live.ok) return;

    const target =
      direction < 0 ? live.verseStart - 1 : live.verseEnd + 1;

    if (target < 1 || target > live.chapterLength) return;

    const result = createDemoResult(live.book, live.chapter, target, target, false);
    if (!result.ok) {
      showDemoError(result.error);
      return;
    }

    clearDemoError();
    demoState.preview = result;
    renderDemoPreview(result);
    displayDemoResult(result);
  }

  function setAutoDisplay(enabled) {
    demoState.auto = Boolean(enabled);
    if (demoAuto) demoAuto.setAttribute('aria-checked', String(demoState.auto));
    showToast(
      demoState.auto
        ? 'Auto-display on. A parsed reference goes straight to the output.'
        : 'Auto-display off. Preview first, then display when you are ready.'
    );
  }

  if (demoForm) {
    demoForm.addEventListener('submit', (event) => {
      event.preventDefault();
      parseAndPreview({ display: demoState.auto });
    });
  }

  if (demoInput) {
    demoInput.addEventListener('input', () => {
      clearDemoError();
      if (demoInput.hasAttribute('aria-invalid')) demoInput.removeAttribute('aria-invalid');
    });
  }

  if (demoDisplay) {
    demoDisplay.addEventListener('click', () => {
      if (demoInput && demoInput.value.trim()) {
        parseAndPreview({ display: true });
      } else if (demoState.preview && demoState.preview.ok) {
        displayDemoResult(demoState.preview);
      } else {
        showDemoError('Enter a reference first, for example John 3:16.');
      }
    });
  }

  if (demoAuto) {
    demoAuto.addEventListener('click', () => setAutoDisplay(!demoState.auto));
  }

  $$('.demo-chips [data-demo-ref]').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (!demoInput) return;
      demoInput.value = chip.dataset.demoRef;
      parseAndPreview({ display: demoState.auto });
    });
  });

  if (demoPrev) demoPrev.addEventListener('click', () => stepDemo(-1));
  if (demoNext) demoNext.addEventListener('click', () => stepDemo(1));

  if (demoHistoryList) {
    demoHistoryList.addEventListener('click', (event) => {
      const removeButton = event.target.closest('[data-history-remove]');
      if (removeButton) {
        const ref = removeButton.dataset.historyRemove;
        demoState.history = demoState.history.filter((item) => item.ref !== ref);
        renderHistory();
        return;
      }

      const selectButton = event.target.closest('[data-history-select]');
      if (!selectButton) return;

      const result = demoState.history.find((item) => item.ref === selectButton.dataset.historySelect);
      if (!result) return;

      if (demoInput) demoInput.value = result.ref;
      demoState.preview = result;
      renderDemoPreview(result);
      displayDemoResult(result);
    });
  }

  if (demoClearHistory) {
    demoClearHistory.addEventListener('click', () => {
      demoState.history = [];
      renderHistory();
      showToast('Verse history cleared.');
    });
  }

  // Seed the cards with the same passage that is visible in the initial markup.
  const initialDemo = parseDemoReference('Psalm 23:1-3');
  if (initialDemo.ok) {
    demoState.preview = initialDemo;
    demoState.live = initialDemo;
    renderDemoPreview(initialDemo);
    renderDemoLive(initialDemo, false);
    updateDemoNavigation();
  }
  renderHistory();

  /* -----------------------------------------------------------------------
     Product tour + guided tour + lightbox
     ----------------------------------------------------------------------- */
  const TOUR_STEPS = [
    {
      label: 'Live Control',
      title: 'Search, preview, send.',
      description:
        'The home base for the person serving. Type a reference, choose a version, check the wording, then display it. The verse list keeps everything you have shown, ready to reuse.',
      points: [
        'English or Tagalog book names, chapter-only references, and verse ranges.',
        'Preview first; the output changes only when you press Display.',
        'Auto-display, keep-on-top, compact control, and help live here.'
      ],
      image: 'assets/screenshots/02_live_control.png',
      alt: 'D’lorah Live Control showing reference search, preview, Bible version picker, and verse list.',
      caption:
        'Search, preview, and the current live verse share one screen. Local versions load instantly.',
      ratio: '16 / 10'
    },
    {
      label: 'Output Window',
      title: 'A clean screen for the room.',
      description:
        'The output opens in its own window for the projector or second display. It is just the verse, the reference, and the theme — no control panels in the congregation’s view.',
      points: [
        'A separate 16:9 output window that can move to any display.',
        'Themes control typeface, colors, background, alignment, and placement.',
        'The control window stays private while the output stays live.'
      ],
      image: 'assets/screenshots/06_output_window.png',
      alt: 'D’lorah output window displaying Psalm 23:1–3 in a full-screen 16:9 layout.',
      caption: 'A separate, borderless output window for the projector or second display.',
      ratio: '16 / 9'
    },
    {
      label: 'Canvas Editor',
      title: 'Build a look once, reuse it.',
      description:
        'The Canvas Editor gives you a 1920×1080 stage, draggable layers, and per-element properties. Save a theme and it is ready for the next service instead of being rebuilt.',
      points: [
        'Work on a true 1920×1080 stage with layers and element properties.',
        'Per-element fonts, colors, alignment, and background images.',
        'Save, update, or duplicate a theme without touching the live flow.'
      ],
      image: 'assets/screenshots/07_canvas_editor.png',
      alt: 'Canvas Editor showing a 1920×1080 theme stage, layers panel, and element properties.',
      caption:
        'The Canvas Editor works on a 1920×1080 stage with draggable layers and per-element properties.',
      ratio: '16 / 10'
    },
    {
      label: 'Bible Library',
      title: 'Know what you are showing.',
      description:
        'The library lists every supported translation with its language, publisher, license, and storage status. Offline Bibles are marked clearly, and imported versions are listed alongside them.',
      points: [
        'Four Bibles bundled for offline use, including English and Tagalog.',
        'Bundled Bibles work without a connection.',
        'Copyright and import details are shown in plain language.'
      ],
      image: 'assets/screenshots/10_bible_library.png',
      alt: 'Bible Library listing translations with language, publisher, license, and status.',
      caption:
        'Each translation lists its language, publisher, license, and whether it is bundled or imported.',
      ratio: '16 / 10'
    },
    {
      label: 'Settings',
      title: 'Make the app fit the room.',
      description:
        'Settings brings together the layout choice, display behavior, keyboard shortcuts, and local storage. Change a default without hunting through menus during a service.',
      points: [
        'Choose separate-window, integrated, or compact layouts.',
        'Review and change every default keyboard shortcut.',
        'See where Bibles, themes, and the verse list are stored locally.'
      ],
      image: 'assets/screenshots/13_settings_top.png',
      alt: 'Settings screen with layout, display, hotkey, and data storage options.',
      caption: 'Layout, display, hotkeys, and storage live in one settings screen.',
      ratio: '16 / 10'
    },
    {
      label: 'Integrated View',
      title: 'One window, one laptop.',
      description:
        'When there is no second screen, Integrated View keeps the control, the output preview, and the verse list together. The same workflow with fewer windows to manage.',
      points: [
        'Control and output in a single window.',
        'Useful for a laptop-only rehearsal or a small setup.',
        'Switch layouts without learning a different workflow.'
      ],
      image: 'assets/screenshots/17_integrated_view.png',
      alt: 'Integrated View showing control, output, and verse list in one window.',
      caption: 'Integrated View keeps control and output in one window for single-screen setups.',
      ratio: '16 / 10'
    },
    {
      label: 'Compact Control',
      title: 'Small window, same flow.',
      description:
        'Compact Control trims the interface down for a crowded desk. Search, preview, display, and move between verses without giving up the essentials.',
      points: [
        'A small, always-on-top control window.',
        'Keeps the reference field, preview, and display action close together.',
        'Open or close it with its own shortcut in the desktop app.'
      ],
      image: 'assets/screenshots/19_compact_control.png',
      alt: 'Compact Control window with reference search and display actions.',
      caption: 'Compact Control is the same workflow in a smaller, always-on-top window.',
      ratio: '3 / 4'
    }
  ];

  const tourTabs = $$('.tour-tab');
  const tourPanel = $('#tour-panel');
  const tourImage = $('#tour-image');
  const tourBadge = $('#tour-badge');
  const tourCaption = $('#tour-caption');
  const tourKicker = $('#tour-kicker');
  const tourTitle = $('#tour-title');
  const tourDescription = $('#tour-description');
  const tourPoints = $('#tour-points');
  const tourBar = $('#tour-bar');
  const tourCount = $('#tour-count');
  const tourPrev = $('#tour-prev');
  const tourNext = $('#tour-next');
  const shotRatio = $('.shot-ratio');
  const tourExpand = $('#tour-expand');

  const guidedDialog = $('#guided-dialog');
  const guidedImage = $('#guided-image');
  const guidedKicker = $('#guided-kicker');
  const guidedTitle = $('#guided-title');
  const guidedDescription = $('#guided-description');
  const guidedPoints = $('#guided-points');
  const guidedBar = $('#guided-bar');
  const guidedCount = $('#guided-count');
  const guidedPrev = $('#guided-prev');
  const guidedNext = $('#guided-next');
  const openGuidedButton = $('#open-guided');
  const guidedShot = $('.guided-shot');

  const lightboxDialog = $('#lightbox-dialog');
  const lightboxImage = $('#lightbox-image');
  const lightboxCaption = $('#lightbox-caption');

  let tourIndex = 0;

  function renderPoints(container, points) {
    if (!container) return;
    container.innerHTML = points.map((point) => `<li>${escapeHTML(point)}</li>`).join('');
  }

  function setProgress(element, index) {
    if (!element) return;
    const percentage = `${((index + 1) / TOUR_STEPS.length) * 100}%`;
    element.style.setProperty('--progress', percentage);
  }

  function renderTour(index, animate = true) {
    const step = TOUR_STEPS[index];
    if (!step) return;

    tourIndex = index;

    tourTabs.forEach((tab, tabIndex) => {
      const selected = tabIndex === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });

    if (tourPanel) tourPanel.setAttribute('aria-labelledby', `tour-tab-${index}`);
    if (tourImage) {
      tourImage.src = step.image;
      tourImage.alt = step.alt;
    }
    if (tourBadge) {
      tourBadge.innerHTML =
        (index === 0 ? '<span class="live-dot" aria-hidden="true"></span> ' : '') +
        escapeHTML(step.label);
    }
    if (tourCaption) tourCaption.textContent = step.caption;
    if (tourKicker) tourKicker.textContent = `${String(index + 1).padStart(2, '0')} \u00b7 ${step.label}`;
    if (tourTitle) tourTitle.textContent = step.title;
    if (tourDescription) tourDescription.textContent = step.description;
    renderPoints(tourPoints, step.points);
    setProgress(tourBar, index);
    if (tourCount) tourCount.textContent = `${index + 1} / ${TOUR_STEPS.length}`;
    if (shotRatio) shotRatio.style.setProperty('--shot-ratio', step.ratio);
    if (tourPanel && animate && !prefersReducedMotion()) {
      tourPanel.classList.remove('is-animating');
      void tourPanel.offsetWidth;
      tourPanel.classList.add('is-animating');
      window.setTimeout(() => tourPanel.classList.remove('is-animating'), 480);
    }
  }

  function renderGuided(index) {
    const step = TOUR_STEPS[index];
    if (!step) return;

    if (guidedImage) {
      guidedImage.src = step.image;
      guidedImage.alt = step.alt;
    }
    if (guidedShot) guidedShot.style.setProperty('--guided-ratio', step.ratio);
    if (guidedKicker) guidedKicker.textContent = `${String(index + 1).padStart(2, '0')} \u00b7 ${step.label}`;
    if (guidedTitle) guidedTitle.textContent = step.title;
    if (guidedDescription) guidedDescription.textContent = step.description;
    renderPoints(guidedPoints, step.points);
    setProgress(guidedBar, index);
    if (guidedCount) guidedCount.textContent = `${index + 1} / ${TOUR_STEPS.length}`;
  }

  function setTourIndex(index, animate = true) {
    const wrapped = ((index % TOUR_STEPS.length) + TOUR_STEPS.length) % TOUR_STEPS.length;
    renderTour(wrapped, animate);
    renderGuided(wrapped);
  }

  tourTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => setTourIndex(index));
    tab.addEventListener('keydown', (event) => {
      const key = event.key;
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
        return;
      }
      event.preventDefault();
      let nextIndex = index;
      if (key === 'ArrowUp' || key === 'ArrowLeft') nextIndex = index - 1;
      if (key === 'ArrowDown' || key === 'ArrowRight') nextIndex = index + 1;
      if (key === 'Home') nextIndex = 0;
      if (key === 'End') nextIndex = TOUR_STEPS.length - 1;
      const wrapped = ((nextIndex % TOUR_STEPS.length) + TOUR_STEPS.length) % TOUR_STEPS.length;
      setTourIndex(wrapped);
      tourTabs[wrapped].focus();
    });
  });

  if (tourPrev) tourPrev.addEventListener('click', () => setTourIndex(tourIndex - 1));
  if (tourNext) tourNext.addEventListener('click', () => setTourIndex(tourIndex + 1));

  function openGuidedTour() {
    setTourIndex(tourIndex, false);
    openDialog(guidedDialog);
    window.setTimeout(() => {
      if (guidedPrev) guidedPrev.focus();
    }, 80);
  }

  if (openGuidedButton) openGuidedButton.addEventListener('click', openGuidedTour);
  if (guidedPrev) guidedPrev.addEventListener('click', () => setTourIndex(tourIndex - 1, false));
  if (guidedNext) guidedNext.addEventListener('click', () => setTourIndex(tourIndex + 1, false));

  if (guidedDialog) {
    guidedDialog.addEventListener('keydown', (event) => {
      if (event.target.matches('input, textarea, select')) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setTourIndex(tourIndex - 1, false);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setTourIndex(tourIndex + 1, false);
      }
    });
  }

  function openLightbox() {
    const step = TOUR_STEPS[tourIndex];
    if (!step) return;
    if (lightboxImage) {
      lightboxImage.src = step.image;
      lightboxImage.alt = step.alt;
    }
    if (lightboxCaption) lightboxCaption.textContent = `${step.label} \u2014 full screenshot`;
    openDialog(lightboxDialog);
  }

  if (tourExpand) tourExpand.addEventListener('click', openLightbox);

  renderTour(0, false);
  renderGuided(0);

  /* -----------------------------------------------------------------------
     Theme studio
     ----------------------------------------------------------------------- */
  const studioScreen = $('#studio-screen');
  const studioName = $('#studio-name');
  const studioFont = $('#studio-font');
  const studioSize = $('#studio-size');
  const studioSizeOutput = $('#studio-size-out');
  const alignmentButtons = $$('.segmented [data-align]');
  const colorSwatches = $$('.swatch[data-theme]');
  const studioRandom = $('#studio-random');
  const studioCopy = $('#studio-copy');

  const THEMES = {
    sanctuary: 'Sanctuary',
    dawn: 'Dawn',
    olive: 'Olive',
    midnight: 'Midnight',
    paper: 'Paper',
    aurora: 'Aurora'
  };

  const studioState = {
    theme: 'sanctuary',
    alignment: 'center'
  };

  function applyStudioTheme(themeKey) {
    if (!studioScreen || !THEMES[themeKey]) return;
    studioState.theme = themeKey;
    Object.keys(THEMES).forEach((key) => studioScreen.classList.remove(`theme-${key}`));
    studioScreen.classList.add(`theme-${themeKey}`);
    if (studioName) studioName.textContent = THEMES[themeKey];
    colorSwatches.forEach((swatch) => {
      swatch.setAttribute('aria-checked', String(swatch.dataset.theme === themeKey));
    });
  }

  function applyStudioTypography() {
    if (!studioScreen) return;

    const size = studioSize ? Number(studioSize.value) : 64;
    const font = studioFont ? studioFont.value : 'Georgia, serif';
    const min = studioSize ? Number(studioSize.min) : 40;
    const max = studioSize ? Number(studioSize.max) : 110;
    const fill = ((size - min) / (max - min)) * 100;

    studioScreen.style.setProperty('--studio-size', String(size));
    studioScreen.style.setProperty('--studio-font', font);
    studioScreen.style.setProperty('--studio-align', studioState.alignment);

    if (studioSizeOutput) studioSizeOutput.textContent = String(size);
    if (studioSize) studioSize.style.setProperty('--fill', `${fill}%`);
  }

  function setStudioAlignment(alignment) {
    studioState.alignment = alignment;
    alignmentButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.align === alignment));
    });
    applyStudioTypography();
  }

  colorSwatches.forEach((swatch) => {
    swatch.addEventListener('click', () => applyStudioTheme(swatch.dataset.theme));
  });

  if (studioFont) {
    studioFont.addEventListener('change', () => {
      applyStudioTypography();
      showToast(`${studioFont.options[studioFont.selectedIndex].text} selected.`);
    });
  }

  if (studioSize) {
    studioSize.addEventListener('input', applyStudioTypography);
  }

  alignmentButtons.forEach((button) => {
    button.addEventListener('click', () => setStudioAlignment(button.dataset.align));
  });

  function randomizeTheme() {
    const themeKeys = Object.keys(THEMES);
    const nextTheme = themeKeys[Math.floor(Math.random() * themeKeys.length)];
    applyStudioTheme(nextTheme);

    if (studioFont && studioFont.options.length > 1) {
      let nextFont = Math.floor(Math.random() * studioFont.options.length);
      if (nextFont === studioFont.selectedIndex) {
        nextFont = (nextFont + 1) % studioFont.options.length;
      }
      studioFont.selectedIndex = nextFont;
    }

    if (studioSize) {
      studioSize.value = String(Math.floor(Math.random() * 47) + 48);
    }

    const alignments = ['left', 'center', 'right'];
    let nextAlignment = alignments[Math.floor(Math.random() * alignments.length)];
    if (nextAlignment === studioState.alignment) {
      nextAlignment = alignments[(alignments.indexOf(nextAlignment) + 1) % alignments.length];
    }

    setStudioAlignment(nextAlignment);
    applyStudioTypography();
    showToast(`${THEMES[nextTheme]} theme, new typeface, size, and alignment.`);
  }

  if (studioRandom) studioRandom.addEventListener('click', randomizeTheme);

  function studioJSON() {
    return {
      name: THEMES[studioState.theme],
      preset: studioState.theme,
      canvas: { width: 1920, height: 1080 },
      fontFamily: studioFont ? studioFont.value : 'Georgia, serif',
      verseSize: studioSize ? Number(studioSize.value) : 64,
      alignment: studioState.alignment,
      reference: 'PSALM 23:1',
      version: 'KING JAMES VERSION',
      note: 'Sketch from the D’lorah website Theme Studio. The desktop Canvas Editor is the real thing.'
    };
  }

  if (studioCopy) {
    studioCopy.addEventListener('click', () => {
      copyText(JSON.stringify(studioJSON(), null, 2))
        .then(() => showToast('Theme JSON copied to the clipboard.'))
        .catch(() => showToast('Copy was blocked. Try again from the desktop app.'));
    });
  }

  applyStudioTheme('sanctuary');
  applyStudioTypography();

  /* -----------------------------------------------------------------------
     Bible library filters
     ----------------------------------------------------------------------- */
  const bibleFilterButtons = $$('[data-bible-filter]');
  const bibleSearch = $('#bible-search');
  const bibleCards = $$('.bible-card');
  const bibleCount = $('#bible-count');
  const bibleEmpty = $('#bible-empty');

  const bibleState = {
    filter: 'all',
    query: ''
  };

  function applyBibleFilters() {
    let visible = 0;
    let offline = 0;

    bibleCards.forEach((card) => {
      const statusMatch =
        bibleState.filter === 'all' ||
        (['local', 'import'].includes(bibleState.filter)
          ? card.dataset.status === bibleState.filter
          : card.dataset.lang === bibleState.filter);
      const searchMatch =
        !bibleState.query || (card.dataset.search || '').toLowerCase().includes(bibleState.query);

      const show = statusMatch && searchMatch;
      card.hidden = !show;
      if (show) {
        visible += 1;
        if (card.dataset.status === 'local') offline += 1;
      }
    });

    if (bibleEmpty) bibleEmpty.hidden = visible !== 0;

    if (bibleCount) {
      if (!visible) {
        bibleCount.textContent = 'No translations match those filters.';
      } else {
        bibleCount.textContent =
          `Showing ${visible} ${visible === 1 ? 'translation' : 'translations'} \u00b7 ` +
          `${offline} available offline`;
      }
    }
  }

  bibleFilterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      bibleState.filter = button.dataset.bibleFilter;
      bibleFilterButtons.forEach((item) => {
        item.setAttribute('aria-pressed', String(item === button));
      });
      applyBibleFilters();
    });
  });

  if (bibleSearch) {
    bibleSearch.addEventListener('input', () => {
      bibleState.query = bibleSearch.value.trim().toLowerCase();
      applyBibleFilters();
    });
  }

  applyBibleFilters();

  /* -----------------------------------------------------------------------
     Shortcut tester
     ----------------------------------------------------------------------- */
  const testerDisplay = $('#tester-display');
  const testerPlaceholder = $('#tester-placeholder');
  const testerKeys = $('#tester-keys');
  const testerResult = $('#tester-result');
  const testerReset = $('#tester-reset');
  const shortcutRows = $$('.shortcut-row');

  const specialKeyLabels = {
    Enter: '\u21b5',
    ArrowLeft: '\u2190',
    ArrowRight: '\u2192',
    ArrowUp: '\u2191',
    ArrowDown: '\u2193',
    Escape: 'Esc',
    Space: 'Space'
  };

  function testerKeyLabel(key) {
    return specialKeyLabels[key] || key;
  }

  function testerKeyName(event) {
    if (event.key === ' ') return 'Space';
    if (event.key === '?') return '?';
    if (event.key === '/') return '/';
    if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
    return event.key;
  }

  function testerCombo(event) {
    const key = testerKeyName(event);
    const keys = [];

    if (event.ctrlKey) keys.push('Ctrl');
    if (event.altKey) keys.push('Alt');
    // A question mark already carries Shift; showing "Shift + ?" would be noisy.
    if (event.shiftKey && key !== '?') keys.push('Shift');
    if (event.metaKey) keys.push('Meta');

    keys.push(key);
    return { combo: keys.join('+'), displayKeys: keys };
  }

  function testerMatch(combo) {
    const exact = shortcutRows.find((row) => row.dataset.keys === combo);
    if (exact) return exact;
    if (/^Ctrl\+[1-9]$/.test(combo)) {
      return shortcutRows.find((row) => row.dataset.keys === 'Ctrl+1') || null;
    }
    return null;
  }

  function setTesterResult(combo, displayKeys, match) {
    shortcutRows.forEach((row) => row.classList.remove('is-hit'));
    if (testerDisplay) testerDisplay.classList.toggle('is-match', Boolean(match));

    if (testerKeys) {
      testerKeys.innerHTML = displayKeys
        .map((key) => `<span class="keycap">${escapeHTML(testerKeyLabel(key))}</span>`)
        .join('');
      testerKeys.hidden = false;
    }
    if (testerPlaceholder) testerPlaceholder.hidden = true;

    const readableCombo = displayKeys.map(testerKeyLabel).join(' + ');

    if (match) {
      match.classList.add('is-hit');
      const actionElement = match.querySelector('.action');
      const action = actionElement ? actionElement.childNodes[0].textContent.trim() : 'Shortcut';
      if (testerResult) {
        testerResult.innerHTML = `<strong class="ok">${escapeHTML(readableCombo)}</strong>${escapeHTML(action)}`;
      }
      window.setTimeout(() => match.classList.remove('is-hit'), 2200);
    } else if (testerResult) {
      testerResult.innerHTML =
        `<strong class="miss">${escapeHTML(readableCombo)}</strong>` +
        'Not one of D’lorah’s default shortcuts. Every binding can be changed in Settings.';
    }
  }

  if (testerDisplay) {
    testerDisplay.addEventListener('focus', () => testerDisplay.classList.add('is-focused'));
    testerDisplay.addEventListener('blur', () => testerDisplay.classList.remove('is-focused'));
    testerDisplay.addEventListener('click', () => testerDisplay.focus());

    testerDisplay.addEventListener('keydown', (event) => {
      if (['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(event.key)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const { combo, displayKeys } = testerCombo(event);
      const match = testerMatch(combo);
      setTesterResult(combo, displayKeys, match);
    });
  }

  if (testerReset) {
    testerReset.addEventListener('click', () => {
      shortcutRows.forEach((row) => row.classList.remove('is-hit'));
      if (testerDisplay) testerDisplay.classList.remove('is-match');
      if (testerKeys) {
        testerKeys.innerHTML = '';
        testerKeys.hidden = true;
      }
      if (testerPlaceholder) testerPlaceholder.hidden = false;
      if (testerResult) {
        testerResult.innerHTML =
          '<strong>Waiting for a key combination</strong>' +
          'The tester listens on this page only. Nothing is sent anywhere.';
      }
    });
  }

  /* -----------------------------------------------------------------------
     Command palette
     ----------------------------------------------------------------------- */
  const paletteDialog = $('#palette-dialog');
  const paletteInput = $('#palette-input');
  const paletteList = $('#palette-list');
  const paletteEmpty = $('#palette-empty');
  const paletteOpeners = $$('[data-open-palette]');

  const COMMANDS = [
    {
      group: 'Jump to',
      label: 'Why D’lorah',
      hint: 'The problem it solves',
      keywords: 'why comparison before after',
      icon: 'i-info',
      run: () => scrollToSection('why')
    },
    {
      group: 'Jump to',
      label: 'Live demo',
      hint: 'Type a reference and display it',
      keywords: 'demo parser try search',
      icon: 'i-search',
      run: () => scrollToSection('demo')
    },
    {
      group: 'Jump to',
      label: 'Product tour',
      hint: 'Seven screens, one workflow',
      keywords: 'screens screenshots tour',
      icon: 'i-layers',
      run: () => scrollToSection('tour')
    },
    {
      group: 'Jump to',
      label: 'Theme Studio',
      hint: 'Try a typeface, size, and palette',
      keywords: 'themes design fonts colors studio',
      icon: 'i-palette',
      run: () => scrollToSection('themes')
    },
    {
      group: 'Jump to',
      label: 'Bible library',
      hint: 'Translations, licenses, and storage',
      keywords: 'bibles translations kjv nkjv tagalog',
      icon: 'i-book',
      run: () => scrollToSection('bibles')
    },
    {
      group: 'Jump to',
      label: 'Details and features',
      hint: 'The small things that matter',
      keywords: 'features bento details local data keyboard',
      icon: 'i-sparkles',
      run: () => scrollToSection('inside')
    },
    {
      group: 'Jump to',
      label: 'Shortcuts',
      hint: 'Defaults and the tester',
      keywords: 'keyboard keys hotkeys tester',
      icon: 'i-keyboard',
      run: () => scrollToSection('shortcuts')
    },
    {
      group: 'Jump to',
      label: 'Trust and local data',
      hint: 'What runs, what leaves your computer',
      keywords: 'trust privacy data local appdata electron',
      icon: 'i-shield',
      run: () => scrollToSection('trust')
    },
    {
      group: 'Jump to',
      label: 'Roadmap',
      hint: 'Honest next steps',
      keywords: 'roadmap planned beta signing',
      icon: 'i-refresh',
      run: () => scrollToSection('roadmap')
    },
    {
      group: 'Jump to',
      label: 'Download',
      hint: 'Installer, portable build, and checksums',
      keywords: 'download installer windows portable beta',
      icon: 'i-download',
      run: () => scrollToSection('download')
    },
    {
      group: 'Try the demo',
      label: 'John 3:16',
      hint: 'English reference',
      keywords: 'john 3 16 demo english',
      icon: 'i-play',
      run: () => tryDemoReference('John 3:16')
    },
    {
      group: 'Try the demo',
      label: 'Juan 3:16',
      hint: 'Tagalog book name',
      keywords: 'juan tagalog filipino demo',
      icon: 'i-globe',
      run: () => tryDemoReference('Juan 3:16')
    },
    {
      group: 'Try the demo',
      label: 'Psalm 23:1–3',
      hint: 'A short passage',
      keywords: 'psalm 23 shepherd demo range',
      icon: 'i-play',
      run: () => tryDemoReference('Psalm 23:1-3')
    },
    {
      group: 'Try the demo',
      label: 'Filipos 4:13',
      hint: 'Another Tagalog reference',
      keywords: 'filipos philippians 4 13 tagalog demo',
      icon: 'i-globe',
      run: () => tryDemoReference('Filipos 4:13')
    },
    {
      group: 'Actions',
      label: 'Open the guided tour',
      hint: 'Walk through all seven screens',
      keywords: 'guided walkthrough screenshots next',
      icon: 'i-expand',
      run: openGuidedTour
    },
    {
      group: 'Actions',
      label: 'Surprise me with a theme',
      hint: 'Randomize the Theme Studio',
      keywords: 'random theme surprise studio shuffle',
      icon: 'i-shuffle',
      run: () => {
        scrollToSection('themes');
        window.setTimeout(randomizeTheme, prefersReducedMotion() ? 0 : 420);
      }
    },
    {
      group: 'Actions',
      label: 'Copy installer link',
      hint: 'Direct link from this site',
      keywords: 'copy link installer download share',
      icon: 'i-copy',
      run: copyInstallerLink
    },
    {
      group: 'Actions',
      label: 'Share feedback',
      hint: 'Compose a bug report for Mike',
      keywords: 'feedback bug report problem mike',
      icon: 'i-command',
      run: openFeedbackDialog
    },
    {
      group: 'Actions',
      label: 'Download beta',
      hint: 'Download the Windows installer',
      keywords: 'download beta installer setup portable windows',
      icon: 'i-download',
      run: () => window.open(INSTALL_URL, '_blank', 'noopener,noreferrer')
    }
  ];

  let paletteResults = [];
  let paletteSelection = 0;

  function filterCommands(query) {
    const needle = query.trim().toLowerCase();
    if (!needle) return COMMANDS.slice();
    return COMMANDS.filter((command) =>
      `${command.label} ${command.hint} ${command.group} ${command.keywords || ''}`
        .toLowerCase()
        .includes(needle)
    );
  }

  function setPaletteSelection(index) {
    if (!paletteResults.length) return;
    paletteSelection = Math.max(0, Math.min(paletteResults.length - 1, index));

    $$('.palette-item', paletteList).forEach((item, itemIndex) => {
      const selected = itemIndex === paletteSelection;
      item.setAttribute('aria-selected', String(selected));
      if (selected) {
        item.scrollIntoView({ block: 'nearest' });
        if (paletteInput) paletteInput.setAttribute('aria-activedescendant', item.id);
      }
    });
  }

  function renderPalette(query = '') {
    if (!paletteList) return;
    paletteResults = filterCommands(query);
    paletteSelection = 0;

    if (!paletteResults.length) {
      paletteList.innerHTML = '';
      if (paletteEmpty) paletteEmpty.hidden = false;
      if (paletteInput) paletteInput.removeAttribute('aria-activedescendant');
      return;
    }

    if (paletteEmpty) paletteEmpty.hidden = true;

    const markup = [];
    let lastGroup = '';

    paletteResults.forEach((command, index) => {
      if (command.group !== lastGroup) {
        markup.push(`<div class="palette-section">${escapeHTML(command.group)}</div>`);
        lastGroup = command.group;
      }
      markup.push(
        [
          `<button class="palette-item" type="button" role="option" id="palette-item-${index}"`,
          ` data-command-index="${index}" aria-selected="${index === 0 ? 'true' : 'false'}">`,
          `<span class="pi-icon"><svg class="icon" aria-hidden="true"><use href="#${command.icon}" /></svg></span>`,
          `<span class="pi-copy"><strong>${escapeHTML(command.label)}</strong>`,
          `<small>${escapeHTML(command.hint)}</small></span>`,
          '</button>'
        ].join('')
      );
    });

    paletteList.innerHTML = markup.join('');
    setPaletteSelection(0);
  }

  function runCommand(command) {
    if (!command) return;
    closeDialog(paletteDialog);
    window.setTimeout(() => command.run(), 70);
  }

  function openPalette() {
    if (!paletteDialog) return;
    if (paletteInput) paletteInput.value = '';
    renderPalette('');
    openDialog(paletteDialog);
    window.setTimeout(() => {
      if (paletteInput) paletteInput.focus();
      setPaletteSelection(0);
    }, 60);
  }

  function togglePalette() {
    if (paletteDialog && paletteDialog.open) {
      closeDialog(paletteDialog);
    } else {
      openPalette();
    }
  }

  paletteOpeners.forEach((button) => button.addEventListener('click', openPalette));

  if (paletteInput) {
    paletteInput.addEventListener('input', () => renderPalette(paletteInput.value));
    paletteInput.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setPaletteSelection(paletteSelection + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setPaletteSelection(paletteSelection - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        setPaletteSelection(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        setPaletteSelection(paletteResults.length - 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        runCommand(paletteResults[paletteSelection]);
      }
    });
  }

  if (paletteList) {
    paletteList.addEventListener('mouseover', (event) => {
      const item = event.target.closest('[data-command-index]');
      if (!item) return;
      setPaletteSelection(Number(item.dataset.commandIndex));
    });

    paletteList.addEventListener('click', (event) => {
      const item = event.target.closest('[data-command-index]');
      if (!item) return;
      runCommand(paletteResults[Number(item.dataset.commandIndex)]);
    });
  }

  /* -----------------------------------------------------------------------
     Feedback
     ----------------------------------------------------------------------- */
  const feedbackDialog = $('#feedback-dialog');
  const feedbackForm = $('#feedback-form');
  const feedbackName = $('#fb-name');
  const feedbackContext = $('#fb-context');
  const feedbackWhat = $('#fb-what');
  const feedbackExpected = $('#fb-expected');
  const feedbackCopy = $('#fb-copy');
  const feedbackOpeners = $$('[data-open-feedback]');

  function openFeedbackDialog() {
    openDialog(feedbackDialog);
    window.setTimeout(() => {
      if (feedbackWhat) feedbackWhat.focus();
    }, 80);
  }

  function composeFeedback() {
    const name = feedbackName ? feedbackName.value.trim() : '';
    const context = feedbackContext ? feedbackContext.value.trim() : '';
    const what = feedbackWhat ? feedbackWhat.value.trim() : '';
    const expected = feedbackExpected ? feedbackExpected.value.trim() : '';

    return [
      'D’lorah beta feedback',
      '',
      `Name: ${name || '(not given)'}`,
      `What I was doing: ${context || '(not given)'}`,
      '',
      `What happened: ${what}`,
      '',
      `What I expected: ${expected || '(not given)'}`,
      '',
      'App: D’lorah 0.8.0-beta.3 (Windows)',
      'Site: D’lorah product presentation'
    ].join('\n');
  }

  function copyFeedback() {
    if (!feedbackWhat) return;
    if (!feedbackWhat.value.trim()) {
      feedbackWhat.setCustomValidity('Please describe what happened.');
      feedbackWhat.reportValidity();
      feedbackWhat.focus();
      return;
    }

    feedbackWhat.setCustomValidity('');
    copyText(composeFeedback())
      .then(() => {
        closeDialog(feedbackDialog);
        showToast('Feedback copied. Paste it wherever you talk to Mike.');
      })
      .catch(() => showToast('Copy was blocked. Select the text and copy it manually.'));
  }

  feedbackOpeners.forEach((button) => button.addEventListener('click', openFeedbackDialog));

  if (feedbackWhat) {
    feedbackWhat.addEventListener('input', () => feedbackWhat.setCustomValidity(''));
  }

  if (feedbackCopy) feedbackCopy.addEventListener('click', copyFeedback);

  if (feedbackForm) {
    feedbackForm.addEventListener('submit', (event) => {
      event.preventDefault();
      copyFeedback();
    });
  }

  $$('[data-copy-link]').forEach((button) => {
    button.addEventListener('click', copyInstallerLink);
  });

  /* -----------------------------------------------------------------------
     Keyboard shortcuts
     ----------------------------------------------------------------------- */
  function hasOpenDialog() {
    return dialogs.some((dialog) => dialog.open);
  }

  function isTypingTarget(target) {
    if (!target) return false;
    return (
      target.matches('input, textarea, select') ||
      target.isContentEditable ||
      Boolean(target.closest('[contenteditable="true"]'))
    );
  }

  document.addEventListener('keydown', (event) => {
    const key = event.key;
    const lowerKey = key.toLowerCase();
    const commandOrControl = event.ctrlKey || event.metaKey;

    // The command palette is available everywhere except behind another modal.
    if (commandOrControl && !event.altKey && lowerKey === 'k') {
      const otherDialogOpen = dialogs.some(
        (dialog) => dialog.open && dialog !== paletteDialog
      );
      if (otherDialogOpen) return;
      event.preventDefault();
      togglePalette();
      return;
    }

    if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
      setMobileNav(false);
      return;
    }

    if (hasOpenDialog()) return;

    if (key === '/') {
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      if (demoInput) {
        demoInput.focus();
        demoInput.select();
      }
      return;
    }

    if (commandOrControl && key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) {
        if (demoInput) {
          parseAndPreview({ display: false });
        }
      } else if (demoInput && demoInput.value.trim()) {
        parseAndPreview({ display: true });
      } else if (demoState.preview && demoState.preview.ok) {
        displayDemoResult(demoState.preview);
      } else {
        showDemoError('Enter a reference first, for example John 3:16.');
      }
      return;
    }

    if (
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)
    ) {
      event.preventDefault();

      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        stepDemo(key === 'ArrowLeft' ? -1 : 1);
      } else if (demoSection) {
        scrollToSection('demo');
      }
    }
  });

  /* -----------------------------------------------------------------------
     Initial paint
     ----------------------------------------------------------------------- */
  updateScrollUI();
  window.addEventListener('load', updateScrollUI);
})();
