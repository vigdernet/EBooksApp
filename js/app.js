/* =========================================================
   Digital Library – app logic (vanilla JS)
   ========================================================= */
(() => {
  'use strict';

  /* ---------------- configuration ---------------- */
  const CONFIG = {
    version: '1.0.1',
    footer: 'Ronny Vigders EBooks App 2026',
    brand: 'ספרייה דיגיטלית',
    heroTitle: 'המקום שבו סיפורים מתעוררים לחיים',
    heroSub: 'בחרו ספר מהמדף, לחצו על הכריכה וצאו למסע.',
    booksDir: 'ebooks/',
    booksApi: 'api/books.php',     // used when the site runs on a PHP server
    booksManifest: 'books.json',   // optional static list (fallback)
    coverExts: ['jpg', 'jpeg', 'png', 'webp'],
  };

  const pdfjsLib = window['pdfjs-dist/build/pdf'];
  if (pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  const PDF_OPTS = {
    cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/standard_fonts/',
  };

  /* ---------------- tiny helpers ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  };
  const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');
  const fmtSize = (b) => !b ? '—' : b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';
  const HEB = /[֐-׿]/;

  /* ---------------- state ---------------- */
  let books = [];
  let current = null;              // book object
  const pdfCache = new Map();      // id -> Promise<PDFDocumentProxy>
  const textCache = new Map();     // id -> Promise<parsed text>
  const metaCache = store.get('lib.meta', {}); // id -> {author, pages}

  /* =========================================================
     1. Load the list of books
     ========================================================= */
  async function loadBooks() {
    // a) PHP endpoint
    try {
      const r = await fetch(CONFIG.booksApi, { cache: 'no-store' });
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
        const data = await r.json();
        if (Array.isArray(data.books)) return data.books;
      }
    } catch { /* not a PHP server */ }

    // b) static manifest
    try {
      const r = await fetch(CONFIG.booksManifest, { cache: 'no-store' });
      if (r.ok) {
        const data = await r.json();
        const list = Array.isArray(data) ? data : data.books;
        if (Array.isArray(list)) return list.map(normalizeManifestEntry);
      }
    } catch { /* no manifest */ }

    // c) server directory listing (Apache/nginx autoindex, python http.server, etc.)
    const r = await fetch(CONFIG.booksDir, { cache: 'no-store' });
    if (!r.ok) throw new Error('listing');
    const html = await r.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const files = $$('a[href]', doc)
      .map((a) => a.getAttribute('href'))
      .filter((h) => h && !h.startsWith('?') && !h.startsWith('/') && !h.includes('://'))
      .map((h) => { try { return decodeURIComponent(h.split('?')[0]); } catch { return h; } });
    return pairFiles(files);
  }

  function normalizeManifestEntry(e) {
    if (typeof e === 'string') e = { file: e };
    const base = (e.file || e.pdf || '').replace(/\.pdf$/i, '');
    return {
      id: base,
      title: e.title || base,
      author: e.author || '',
      pdf: CONFIG.booksDir + (e.pdf || base + '.pdf'),
      cover: CONFIG.booksDir + (e.cover || base + '.jpg'),
      description: e.description || '',
      size: e.size || 0,
    };
  }

  function pairFiles(files) {
    const byBase = {};
    files.forEach((f) => {
      const m = f.match(/^(.*)\.([a-z0-9]+)$/i);
      if (!m) return;
      (byBase[m[1]] ||= {})[m[2].toLowerCase()] = f;
    });
    return Object.entries(byBase)
      .filter(([, ex]) => ex.pdf)
      .map(([base, ex]) => {
        const coverExt = CONFIG.coverExts.find((e) => ex[e]);
        return {
          id: base,
          title: base,
          author: '',
          pdf: CONFIG.booksDir + ex.pdf,
          cover: coverExt ? CONFIG.booksDir + ex[coverExt] : '',
          size: 0,
        };
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'he'));
  }

  /* =========================================================
     2. Home screen
     ========================================================= */
  function renderShelf(filter = '') {
    const shelf = $('#shelf');
    const q = filter.trim().toLowerCase();
    const list = books.filter((b) => !q || b.title.toLowerCase().includes(q) || (authorOf(b) || '').toLowerCase().includes(q));

    shelf.innerHTML = list.map((b, i) => {
      const prog = store.get('lib.pos.' + b.id, null);
      const pct = prog && prog.fraction ? Math.round(prog.fraction * 100) : 0;
      const pages = (metaCache[b.id] || {}).pages;
      return `
      <button class="book" role="listitem" data-id="${esc(b.id)}" style="animation-delay:${i * 60}ms">
        <div class="book-cover">
          ${b.cover ? `<img src="${esc(encPath(b.cover))}" alt="כריכת ${esc(b.title)}" loading="lazy">` : ''}
          ${pct ? `<span class="badge progress">${pct}%</span>` : pages ? `<span class="badge">${pages} עמ׳</span>` : ''}
        </div>
        <h3 class="book-title">${esc(b.title)}</h3>
        <p class="book-author">${esc(authorOf(b) ? 'מאת ' + authorOf(b) : '')}</p>
      </button>`;
    }).join('');

    const empty = $('#shelfEmpty');
    empty.hidden = list.length > 0;
    if (!list.length) empty.textContent = books.length ? 'לא נמצאו ספרים התואמים לחיפוש.' : 'לא נמצאו ספרים בתיקייה ebooks.';
    requestAnimationFrame(updateShelfLayout);
    lazyMeta();
  }

  function updateShelfLayout() {
    const shelf = $('#shelf');
    const overflow = shelf.scrollWidth > shelf.clientWidth + 4;
    shelf.classList.toggle('is-centered', !overflow);
    $('#shelfPrev').hidden = $('#shelfNext').hidden = !overflow;
  }

  const authorOf = (b) => b.author || (metaCache[b.id] || {}).author || '';

  // Read author + page count from each PDF's metadata, lazily (when visible)
  let metaObserver;
  function lazyMeta() {
    metaObserver?.disconnect();
    metaObserver = new IntersectionObserver((entries) => {
      entries.forEach(async (en) => {
        if (!en.isIntersecting) return;
        metaObserver.unobserve(en.target);
        const b = books.find((x) => x.id === en.target.dataset.id);
        if (!b || metaCache[b.id]) return;
        try {
          const pdf = await getPdf(b);
          const meta = await pdf.getMetadata().catch(() => ({}));
          metaCache[b.id] = { pages: pdf.numPages, author: cleanAuthor(meta?.info?.Author) };
          store.set('lib.meta', metaCache);
          const el = en.target;
          $('.book-author', el).textContent = authorOf(b) ? 'מאת ' + authorOf(b) : '';
          if (!$('.badge', el)) $('.book-cover', el).insertAdjacentHTML('beforeend', `<span class="badge">${pdf.numPages} עמ׳</span>`);
        } catch { /* ignore */ }
      });
    }, { rootMargin: '200px' });
    $$('#shelf .book').forEach((el) => metaObserver.observe(el));
  }
  const cleanAuthor = (a) => (a && typeof a === 'string' && !/^(user|admin|microsoft|unknown)/i.test(a.trim())) ? a.trim() : '';

  /* =========================================================
     3. PDF loading + text extraction
     ========================================================= */
  function getPdf(b) {
    if (!pdfjsLib) return Promise.reject(new Error('pdf.js missing'));
    if (!pdfCache.has(b.id)) {
      const p = pdfjsLib.getDocument({ url: encPath(b.pdf), ...PDF_OPTS }).promise;
      p.catch(() => pdfCache.delete(b.id));
      pdfCache.set(b.id, p);
    }
    return pdfCache.get(b.id);
  }

  function getText(b, onProgress) {
    if (!textCache.has(b.id)) {
      const p = getPdf(b).then((pdf) => extractText(pdf, onProgress));
      p.catch(() => textCache.delete(b.id));
      textCache.set(b.id, p);
    }
    return textCache.get(b.id);
  }

  /**
   * Turns the PDF into a list of blocks: {type:'h'|'p'|'toc', text}
   * Works line-by-line using item positions, detects paragraphs, headings,
   * page numbers and running headers/footers.
   */
  async function extractText(pdf, onProgress) {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      pages.push(buildLines(tc.items, vp));
      page.cleanup();
      if (onProgress && (n % 5 === 0 || n === pdf.numPages)) onProgress(n, pdf.numPages);
    }

    // running headers / footers: same text at top/bottom of many pages
    const freq = {};
    pages.forEach((lines) => {
      const edge = [lines[0], lines[lines.length - 1]].filter(Boolean);
      new Set(edge.map((l) => normKey(l.text))).forEach((k) => { freq[k] = (freq[k] || 0) + 1; });
    });
    const minRepeat = Math.max(3, pages.length * 0.3);
    const isRunning = (l) => freq[normKey(l.text)] >= minRepeat;
    const isPageNum = (l) => /^[\s\-–—|.]*\d{1,4}[\s\-–—|.]*$/.test(l.text) || /^(עמוד|page)\s*\d+/i.test(l.text.trim());

    // typical font height (for heading detection)
    const heights = pages.flat().map((l) => l.h).sort((a, b) => a - b);
    const bodyH = heights[Math.floor(heights.length / 2)] || 10;

    const blocks = [];
    let para = null;
    const flush = () => { if (para && para.text.trim()) blocks.push(para); para = null; };

    const bodies = pages.map((lines) =>
      lines.filter((l, i) => !((i === 0 || i === lines.length - 1) && (isPageNum(l) || isRunning(l)))));
    const toc = findToc(bodies);
    const unlinked = new Map((toc ? toc.entries : []).map((e, i) => [matchKey(e), i]));

    bodies.forEach((allLines, pageNo) => {
      const body = toc ? allLines.filter((l) => !toc.lines.has(l)) : allLines;
      if (toc && toc.page === pageNo) {
        // anything printed above the contents title stays before it
        const above = body.filter((l) => l.y > toc.y);
        addLines(above, pageNo);
        flush();
        blocks.push({ type: 'toc', text: toc.title, entries: toc.entries });
        addLines(body.filter((l) => l.y <= toc.y), pageNo);
      } else addLines(body, pageNo);
    });
    flush();

    function addLines(body, pageNo) {
      if (!body.length) return;
      const right = median(body.map((l) => l.x1));
      const left = median(body.map((l) => l.x0));
      const width = Math.max(1, right - left);
      const gaps = [];
      for (let i = 1; i < body.length; i++) gaps.push(body[i - 1].y - body[i].y);
      const lineGap = median(gaps.filter((g) => g > 0)) || bodyH * 1.4;

      let skip = 0; // lines already used by a multi-line chapter title
      body.forEach((l, i) => {
        if (skip) { skip--; return; }
        const rtl = l.rtl;
        // a chapter title that is listed in the table of contents (may span up to 3 lines)
        for (let n = 1; n <= 3 && unlinked.size && i + n <= body.length; n++) {
          const text = body.slice(i, i + n).map((x) => x.text).join(' ');
          const key = matchKey(text);
          if (!unlinked.has(key)) continue;
          flush();
          blocks.push({ type: 'h', text, entry: unlinked.get(key), _page: pageNo });
          unlinked.delete(key);
          skip = n - 1;
          return;
        }
        const isHeading = l.h > bodyH * 1.25 && l.text.length < 80;
        if (isHeading) {
          flush();
          const prev = blocks[blocks.length - 1];
          if (prev && prev.type === 'h' && prev._page === pageNo) prev.text += ' ' + l.text; // multi-line heading
          else blocks.push({ type: 'h', text: l.text, _page: pageNo });
          return;
        }
        const prevL = body[i - 1];
        const bigGap = prevL && (prevL.y - l.y) > lineGap * 1.45;
        const indent = rtl ? (right - l.x1) > width * 0.03 : (l.x0 - left) > width * 0.03;
        const centered = Math.abs((l.x0 + l.x1) / 2 - (left + right) / 2) < width * 0.05 && (l.x1 - l.x0) < width * 0.6;
        if (!para || bigGap || indent || centered || para._ended) flush();
        if (!para) para = { type: 'p', text: '' };
        para.text = joinText(para.text, l.text);
        // a short line ends the paragraph
        const short = rtl ? (l.x0 - left) > width * 0.12 : (right - l.x1) > width * 0.12;
        para._ended = short || centered;
      });
    }

    const all = blocks.map((b) => b.text).join(' ');
    const hebCount = (all.match(/[֐-׿]/g) || []).length;
    const latCount = (all.match(/[A-Za-z]/g) || []).length;
    return {
      blocks: blocks.map(({ type, text, entry, entries }) => ({ type, entry, entries, text: text.replace(/\s+/g, ' ').trim() })),
      dir: hebCount >= latCount ? 'rtl' : 'ltr',
      chars: all.length,
    };
  }

  /**
   * Finds a table of contents: a "תוכן העניינים" / "Contents" title and the
   * entries below it (possibly over several pages).
   * Returns null when the book has none.
   */
  const TOC_TITLE = /^(תו?כן(\s+ה?ע[ינ]{3,7}ם)?|(table\s+of\s+)?contents)$/i;
  const TOC_LEADER = /\s*(?:[._·•]\s?|…\s?){4,}.*$|\s*…{2,}.*$/;
  const TOC_NUMBER = /\s+\d{1,4}$/;
  const matchKey = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

  function findToc(bodies) {
    const limit = Math.min(bodies.length, 20); // contents sit at the start of a book
    for (let page = 0; page < limit; page++) {
      const at = bodies[page].findIndex((l) => TOC_TITLE.test(l.text.replace(/[:\-–—\s]+$/, '')));
      if (at < 0) continue;

      const title = bodies[page][at];
      const after = bodies[page].slice(at + 1);
      const probe = after.length ? after.slice(0, 4) : (bodies[page + 1] || []).slice(0, 4);
      const style = probe.some((l) => TOC_LEADER.test(l.text)) ? 'leader'
        : probe.some((l) => TOC_NUMBER.test(l.text)) ? 'number' : 'plain';
      const rest = style === 'plain' ? after : after.concat(...bodies.slice(page + 1, page + 15));

      const lines = new Set([title]);
      const entries = [];
      const seen = new Set();
      const add = (t) => { const k = matchKey(t); if (k) { entries.push(t.trim()); seen.add(k); } };
      const rowWidth = Math.max(...after.map((l) => l.x1 - l.x0), 1);
      let pending = []; // lines without a page number: wrapped entries or part titles
      let lastNum = 0;

      for (const l of rest) {
        if (seen.has(matchKey(l.text))) break; // the first chapter itself starts here
        if (style === 'plain') {
          if (l.text.length > 70) break;
          add(l.text); lines.add(l);
          continue;
        }
        const num = +(l.text.match(/(\d{1,4})$/) || [])[1] || 0;
        const isEntry = style === 'leader' ? TOC_LEADER.test(l.text) : TOC_NUMBER.test(l.text) && num >= lastNum;
        if (!isEntry) {
          pending.push(l);
          if (pending.length > 2) break;
          continue;
        }
        lastNum = num || lastNum;
        let head = '';
        pending.forEach((p) => {
          if (p.x1 - p.x0 > rowWidth * 0.6) head += p.text + ' '; // wrapped entry
          else { add(head + p.text); head = ''; }                 // part title
        });
        add(head + l.text.replace(style === 'leader' ? TOC_LEADER : TOC_NUMBER, ''));
        pending.concat(l).forEach((x) => lines.add(x));
        pending = [];
      }
      if (entries.length >= (style === 'plain' ? 2 : 1)) return { page, y: title.y, title: title.text, entries, lines };
    }
    return null;
  }

  function buildLines(items, vp) {
    const runs = items
      .filter((it) => it.str && it.str.trim())
      .map((it) => {
        const [a, b, , , x, y] = it.transform;
        const h = Math.hypot(a, b) || it.height || 10;
        return { str: it.str, x, y, w: it.width, h };
      });
    // group by baseline
    runs.sort((p, q) => q.y - p.y || p.x - q.x);
    const lines = [];
    runs.forEach((r) => {
      const line = lines.find((l) => Math.abs(l.y - r.y) < Math.max(2, r.h * 0.45));
      if (line) line.runs.push(r); else lines.push({ y: r.y, runs: [r] });
    });
    return lines
      .sort((p, q) => q.y - p.y)
      .map((l) => {
        const txt = l.runs.map((r) => r.str).join('');
        const rtl = HEB.test(txt);
        l.runs.sort((p, q) => rtl ? (q.x + q.w) - (p.x + p.w) : p.x - q.x);
        let text = '';
        l.runs.forEach((r, i) => {
          if (i) {
            const prev = l.runs[i - 1];
            const gap = rtl ? prev.x - (r.x + r.w) : r.x - (prev.x + prev.w);
            if (gap > r.h * 0.18 && !/\s$/.test(text) && !/^\s/.test(r.str)) text += ' ';
          }
          text += r.str;
        });
        return {
          text: text.replace(/\s+/g, ' ').trim(),
          y: l.y,
          x0: Math.min(...l.runs.map((r) => r.x)),
          x1: Math.max(...l.runs.map((r) => r.x + r.w)),
          h: median(l.runs.map((r) => r.h)),
          rtl,
        };
      })
      .filter((l) => l.text);
  }

  function joinText(a, b) {
    if (!a) return b;
    if (/[-־]$/.test(a) && /^[a-z]/.test(b)) return a.slice(0, -1) + b; // latin hyphenation
    return a + ' ' + b;
  }
  const normKey = (s) => s.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }

  /* =========================================================
     4. Details screen
     ========================================================= */
  async function showDetails(b) {
    current = b;
    $('#dCover').src = b.cover ? encPath(b.cover) : '';
    $('#dCover').alt = 'כריכת ' + b.title;
    $('#dTitle').textContent = b.title;
    setAuthor(b);
    $('#dDownload').href = encPath(b.pdf);
    $('#dDownload').setAttribute('download', b.title + '.pdf');
    selectTab('desc');
    updateDetailsProgress(b);
    updateBookmarkBtn();

    const desc = $('#dDesc');
    if (b.description) { desc.textContent = b.description; desc.classList.remove('muted'); }
    else { desc.textContent = 'טוען תקציר…'; desc.classList.add('muted'); }

    $('#dPages').textContent = (metaCache[b.id] || {}).pages || '—';
    $('#dSize').textContent = fmtSize(b.size);
    if (!b.size) {
      fetch(encPath(b.pdf), { method: 'HEAD' }).then((r) => {
        const len = +r.headers.get('content-length');
        if (len && current === b) { b.size = len; $('#dSize').textContent = fmtSize(len); }
      }).catch(() => {});
    }

    try {
      const pdf = await getPdf(b);
      if (current !== b) return;
      $('#dPages').textContent = pdf.numPages;
      const meta = await pdf.getMetadata().catch(() => ({}));
      metaCache[b.id] = { pages: pdf.numPages, author: cleanAuthor(meta?.info?.Author) };
      store.set('lib.meta', metaCache);
      setAuthor(b);
      if (!b.description) {
        const t = await getText(b);
        if (current !== b) return;
        // skip everything up to and including the table of contents
        const start = t.blocks.findIndex((x) => x.type === 'toc') + 1;
        const paras = t.blocks.slice(start).filter((x) => x.type === 'p' && x.text.length > 60);
        let s = '';
        for (const p of paras) { if (s.length > 700) break; s += (s ? '\n\n' : '') + p.text; }
        desc.textContent = s || 'אין תקציר זמין לספר זה.';
        desc.classList.toggle('muted', !s);
        desc.dir = t.dir;
      }
    } catch (e) {
      console.error(e);
      if (current === b) { desc.textContent = 'לא ניתן היה לטעון את קובץ ה-PDF.'; }
    }
  }

  function setAuthor(b) {
    const a = authorOf(b);
    $('#dAuthor').innerHTML = a ? `מאת <b>${esc(a)}</b>` : '';
  }

  function updateDetailsProgress(b) {
    const pos = store.get('lib.pos.' + b.id, null);
    const pct = pos && pos.fraction ? Math.round(pos.fraction * 100) : 0;
    $('#dProgress').textContent = pct ? `${pct}%` : 'טרם התחלת';
    $('#readBtn').textContent = pct ? `המשך קריאה (${pct}%)` : 'קרא עכשיו';
  }

  function selectTab(name) {
    $$('.tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on);
    });
    $('#tab-desc').hidden = name !== 'desc';
    $('#tab-info').hidden = name !== 'info';
  }

  function updateBookmarkBtn() {
    const marks = store.get('lib.bookmarks', []);
    $('#bookmarkBtn').setAttribute('aria-pressed', current && marks.includes(current.id));
  }

  /* =========================================================
     5. Reader
     ========================================================= */
  const DEFAULT_PREFS = { mode: 'text', font: 'frank', size: 'm', align: 'justify', bg: 'paper' };
  const FONTS = { frank: "'Frank Ruhl Libre', serif", david: "'David Libre', serif", heebo: "'Heebo', sans-serif", assistant: "'Assistant', sans-serif" };
  const SIZES = { s: 16, m: 19, l: 22, xl: 26 };
  const PDF_ZOOM = { s: 0.8, m: 1, l: 1.25, xl: 1.5 };
  let prefs = { ...DEFAULT_PREFS, ...store.get('lib.prefs', {}) };

  const R = {
    el: $('#reader'), viewport: $('#viewport'), flow: $('#flow'), pdfScroll: $('#pdfScroll'),
    slider: $('#pageSlider'), num: $('#pageNum'), loader: $('#loader'),
    page: 0, pages: 1, cols: 1, stride: 0, dir: 'rtl', text: null, headings: [], tocLinks: [],
    pdfObserver: null, rendered: new Set(), book: null,
  };

  async function openReader(b) {
    R.book = b;
    $('#rTitle').textContent = b.title;
    $('#rChapter').textContent = '';
    applyPrefs(false);
    R.loader.hidden = false;
    $('#loaderText').textContent = 'טוען את הספר…';
    try {
      if (prefs.mode === 'pdf') await openPdfMode(b);
      else await openTextMode(b);
    } catch (e) {
      console.error(e);
      $('#loaderText').textContent = 'לא ניתן היה לטעון את הספר.';
      return;
    }
    R.loader.hidden = true;
  }

  /* ---------- text (reflow) mode ---------- */
  async function openTextMode(b) {
    const t = await getText(b, (n, total) => {
      $('#loaderText').textContent = `מכין את הספר… ${Math.round((n / total) * 100)}%`;
    });
    if (R.book !== b) return;
    if (!t.blocks.length) {
      // scanned book without a text layer -> fall back to the original layout
      prefs.mode = 'pdf';
      applyPrefs(false);
      return openPdfMode(b);
    }
    R.text = t;
    R.dir = t.dir;
    R.el.dataset.dir = t.dir;
    R.flow.dir = t.dir;
    let firstPara = true;
    R.flow.innerHTML = t.blocks.map((blk) => {
      if (blk.type === 'toc') {
        firstPara = true;
        const linked = new Set(t.blocks.map((x) => x.entry));
        return `<nav class="toc"><h2>${esc(blk.text)}</h2>${blk.entries.map((e, i) => linked.has(i)
          ? `<button class="toc-link" data-entry="${i}"><span>${esc(e)}</span><i></i><b></b></button>`
          : `<div class="toc-item">${esc(e)}</div>`).join('')}</nav>`;
      }
      if (blk.type === 'h') {
        firstPara = true;
        return `<h2${blk.entry != null ? ` data-chapter="${blk.entry}"` : ''}>${esc(blk.text)}</h2>`;
      }
      const isFirst = firstPara && blk.text.length > 80;   // no drop-cap on short title lines
      const cls = isFirst ? ' class="first"' : '';
      if (blk.text.length > 80) firstPara = false;
      return `<p${cls}>${esc(blk.text)}</p>`;
    }).join('') + '<span class="end-mark"></span>';
    await document.fonts?.ready;
    const pos = store.get('lib.pos.' + b.id, null);
    layout(pos && pos.mode === 'text' ? pos.fraction : pos ? pos.fraction : 0);
  }

  function layout(fraction = null) {
    if (prefs.mode !== 'text' || !R.text) return;
    if (fraction == null) fraction = R.pages > 1 ? R.page / (R.pages - 1) : 0;
    const W = R.viewport.clientWidth;
    const H = R.viewport.clientHeight;
    const gap = Math.round(Math.min(80, Math.max(32, W * 0.06)));
    R.cols = W >= 900 && W / H > 1.15 ? 2 : 1;
    Object.assign(R.flow.style, {
      width: W + 'px',
      columnCount: R.cols,
      columnGap: gap + 'px',
    });
    R.stride = W + gap;

    // measure
    R.flow.classList.add('no-anim');
    R.flow.style.transform = 'none';
    const box = R.flow.getBoundingClientRect();
    const end = $('.end-mark', R.flow).getBoundingClientRect();
    const pageOf = (rect) => {
      const off = R.dir === 'rtl' ? box.right - rect.right : rect.left - box.left;
      return Math.max(0, Math.floor((off + 2) / R.stride));
    };
    R.pages = pageOf(end) + 1;
    R.headings = $$('h2', R.flow).map((h) => ({ page: pageOf(h.getBoundingClientRect()), text: h.textContent }));

    // contents page: number of the page each chapter starts on in the current layout
    R.tocLinks = $$('.toc-link', R.flow).map((el) => {
      const rect = $(`h2[data-chapter="${el.dataset.entry}"]`, R.flow).getBoundingClientRect();
      const off = R.dir === 'rtl' ? box.right - rect.right : rect.left - box.left;
      $('b', el).textContent = Math.floor((off + 2) / (R.stride / R.cols)) + 1;
      return { el, page: pageOf(el.getBoundingClientRect()), target: pageOf(rect) };
    });

    R.slider.max = R.pages;
    goTo(Math.round(fraction * (R.pages - 1)), false);
    void R.flow.offsetWidth;
    R.flow.classList.remove('no-anim');
  }

  function goTo(p, animate = true) {
    R.page = Math.max(0, Math.min(R.pages - 1, p));
    if (!animate) R.flow.classList.add('no-anim');
    const x = R.page * R.stride * (R.dir === 'rtl' ? 1 : -1);
    R.flow.style.transform = `translateX(${x}px)`;
    if (!animate) { void R.flow.offsetWidth; R.flow.classList.remove('no-anim'); }
    R.tocLinks.forEach((l) => { l.el.tabIndex = l.page === R.page ? 0 : -1; });
    updateIndicator();
    savePos();
  }

  // Opens the chapter of the contents entry under the pointer, if there is one.
  // (The page-turn zones cover the sides of the page, so look beneath them too.)
  function followToc(e) {
    const el = e.target.closest('.toc-link')
      || document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest('.toc-link')).find(Boolean);
    const link = el && R.tocLinks.find((l) => l.el === el);
    if (link) goTo(link.target);
    return !!link;
  }

  function updateIndicator() {
    if (prefs.mode === 'text') {
      const first = R.page * R.cols + 1;
      const total = R.pages * R.cols;
      R.num.textContent = R.cols > 1 ? `${first}-${first + 1} / ${total}` : `${first} / ${total}`;
      R.slider.value = R.page + 1;
      const h = [...R.headings].reverse().find((x) => x.page <= R.page);
      $('#rChapter').textContent = h ? h.text : '';
    }
  }

  const next = () => (prefs.mode === 'text' ? goTo(R.page + 1) : scrollPdfBy(1));
  const prev = () => (prefs.mode === 'text' ? goTo(R.page - 1) : scrollPdfBy(-1));

  let saveTimer;
  function savePos() {
    if (!R.book) return;
    clearTimeout(saveTimer);
    const id = R.book.id;
    let fraction = 0;
    if (prefs.mode === 'text') fraction = R.pages > 1 ? R.page / (R.pages - 1) : 0;
    else fraction = R.pdfFraction || 0;
    if (R.pages <= 1 && prefs.mode === 'text') fraction = 0;
    saveTimer = setTimeout(() => store.set('lib.pos.' + id, { mode: prefs.mode, fraction, at: Date.now() }), 250);
  }

  /* ---------- original PDF mode ---------- */
  async function openPdfMode(b) {
    const pdf = await getPdf(b);
    if (R.book !== b) return;
    R.pdf = pdf;
    R.rendered = new Set();
    R.pdfObserver?.disconnect();
    R.pdfScroll.innerHTML = '';
    const first = await pdf.getPage(1);
    const vp1 = first.getViewport({ scale: 1 });
    R.pdfRatio = vp1.height / vp1.width;
    const frag = document.createDocumentFragment();
    for (let n = 1; n <= pdf.numPages; n++) {
      const d = document.createElement('div');
      d.className = 'pdf-page';
      d.dataset.n = n;
      frag.appendChild(d);
    }
    R.pdfScroll.appendChild(frag);
    sizePdfPages();
    R.slider.max = pdf.numPages;
    R.pages = pdf.numPages;

    R.pdfObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) renderPdfPage(+en.target.dataset.n); });
    }, { root: R.pdfScroll, rootMargin: '600px 0px' });
    $$('.pdf-page', R.pdfScroll).forEach((d) => R.pdfObserver.observe(d));

    const pos = store.get('lib.pos.' + b.id, null);
    const f = pos ? pos.fraction : 0;
    requestAnimationFrame(() => {
      R.pdfScroll.scrollTop = f * (R.pdfScroll.scrollHeight - R.pdfScroll.clientHeight);
      onPdfScroll();
    });
  }

  function sizePdfPages() {
    const avail = R.pdfScroll.clientWidth - 24;
    const base = Math.min(avail, 820) * PDF_ZOOM[prefs.size];
    const w = Math.min(base, prefs.size === 'm' || prefs.size === 's' ? avail : avail * 1.6);
    $$('.pdf-page', R.pdfScroll).forEach((d) => {
      d.style.width = w + 'px';
      d.style.height = w * (R.pdfRatio || 1.414) + 'px';
      d.style.maxWidth = 'none';
    });
    R.pdfScroll.style.alignItems = w > avail ? 'flex-start' : 'center';
    const old = R.rendered;
    R.rendered = new Set();
    old.forEach((n) => renderPdfPage(n));
  }

  async function renderPdfPage(n) {
    if (R.rendered.has(n) || !R.pdf) return;
    R.rendered.add(n);
    const holder = $(`.pdf-page[data-n="${n}"]`, R.pdfScroll);
    if (!holder) return;
    const page = await R.pdf.getPage(n);
    const cssW = holder.clientWidth;
    const vp0 = page.getViewport({ scale: 1 });
    const scale = (cssW / vp0.width) * Math.min(window.devicePixelRatio || 1, 2.5);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    holder.style.height = cssW * (vp0.height / vp0.width) + 'px';
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    holder.replaceChildren(canvas);
  }

  function onPdfScroll() {
    const sc = R.pdfScroll;
    const max = sc.scrollHeight - sc.clientHeight;
    R.pdfFraction = max > 0 ? sc.scrollTop / max : 0;
    const mid = sc.scrollTop + sc.clientHeight / 3;
    const pagesEls = $$('.pdf-page', sc);
    let cur = 1;
    for (const d of pagesEls) { if (d.offsetTop <= mid) cur = +d.dataset.n; else break; }
    R.page = cur - 1;
    R.num.textContent = `${cur} / ${R.pages}`;
    R.slider.value = cur;
    savePos();
  }

  function scrollPdfBy(dir) {
    const target = $(`.pdf-page[data-n="${R.page + 1 + dir}"]`, R.pdfScroll);
    if (target) R.pdfScroll.scrollTo({ top: target.offsetTop - 10, behavior: 'smooth' });
  }

  /* ---------- preferences ---------- */
  function applyPrefs(relayout = true) {
    R.el.dataset.bg = prefs.bg;
    R.el.dataset.mode = prefs.mode;
    R.el.style.setProperty('--r-font', FONTS[prefs.font]);
    R.el.style.setProperty('--r-size', fontSizePx() + 'px');
    R.el.style.setProperty('--r-align', prefs.align);
    R.viewport.hidden = prefs.mode !== 'text';
    R.pdfScroll.hidden = prefs.mode !== 'pdf';
    $$('.seg').forEach((seg) => {
      const key = seg.dataset.setting;
      $$('button', seg).forEach((btn) => btn.classList.toggle('is-active', btn.dataset.value === prefs[key]));
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = !$('#reader').hidden ? getComputedStyle(R.el).getPropertyValue('--r-bg').trim() || '#0b1424' : '#0b1424';
    if (relayout) {
      if (prefs.mode === 'text') layout();
      else if (R.pdf) sizePdfPages();
    }
  }
  function fontSizePx() {
    const base = SIZES[prefs.size];
    return window.innerWidth < 500 ? base - 1 : base;
  }

  function setPref(key, value) {
    if (prefs[key] === value) return;
    const fraction = prefs.mode === 'text'
      ? (R.pages > 1 ? R.page / (R.pages - 1) : 0)
      : (R.pdfFraction || 0);
    prefs[key] = value;
    store.set('lib.prefs', prefs);
    if (key === 'mode') {
      store.set('lib.pos.' + R.book.id, { mode: value, fraction });
      applyPrefs(false);
      openReader(R.book);
      return;
    }
    applyPrefs(false);
    if (prefs.mode === 'text') layout(fraction);
    else if (R.pdf) sizePdfPages();
  }

  function toggleSheet(open) {
    const show = open ?? $('#sheet').hidden;
    $('#sheet').hidden = !show;
    $('#sheetScrim').hidden = !show;
    $('#settingsBtn').setAttribute('aria-expanded', show);
  }

  /* =========================================================
     6. Routing (hash based, so the device back button works)
     ========================================================= */
  function route() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const [view, ...rest] = h.split('/');
    const id = rest.join('/');
    const b = books.find((x) => x.id === id);

    $('#details').hidden = true;
    $('#reader').hidden = true;
    toggleSheet(false);

    if (view === 'book' && b) {
      $('#details').hidden = false;
      if (current !== b || $('#dTitle').textContent !== b.title) showDetails(b);
      else { updateDetailsProgress(b); updateBookmarkBtn(); }
      document.title = b.title;
    } else if (view === 'read' && b) {
      $('#reader').hidden = false;
      current = b;
      if (R.book !== b || R.loader.hidden === false) openReader(b);
      else { applyPrefs(true); }
      document.title = b.title;
    } else {
      document.title = CONFIG.brand;
      if (view) history.replaceState(null, '', '#/');
      renderShelf($('#searchInput').value);
    }
    applyPrefs(false);
  }
  const go = (path) => { location.hash = '#/' + path; };

  /* =========================================================
     7. Events
     ========================================================= */
  function bind() {
    $('#shelf').addEventListener('click', (e) => {
      const card = e.target.closest('.book');
      if (card) go('book/' + encodeURIComponent(card.dataset.id));
    });
    $('#searchInput').addEventListener('input', (e) => renderShelf(e.target.value));
    $('#shelfPrev').addEventListener('click', () => $('#shelf').scrollBy({ left: $('#shelf').clientWidth * 0.8 }));
    $('#shelfNext').addEventListener('click', () => $('#shelf').scrollBy({ left: -$('#shelf').clientWidth * 0.8 }));

    $('#detailsBackdrop').addEventListener('click', () => go(''));
    $$('[data-action="home"]').forEach((b) => b.addEventListener('click', () => go('')));
    $$('[data-action="details"]').forEach((b) => b.addEventListener('click', () => go('book/' + encodeURIComponent(R.book.id))));
    $$('.tab').forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));
    $('#readBtn').addEventListener('click', () => go('read/' + encodeURIComponent(current.id)));
    $('#bookmarkBtn').addEventListener('click', () => {
      let marks = store.get('lib.bookmarks', []);
      marks = marks.includes(current.id) ? marks.filter((x) => x !== current.id) : [...marks, current.id];
      store.set('lib.bookmarks', marks);
      updateBookmarkBtn();
    });

    // reader
    $('#turnNext').addEventListener('click', (e) => followToc(e) || next());
    $('#turnPrev').addEventListener('click', (e) => followToc(e) || prev());
    $('#settingsBtn').addEventListener('click', () => toggleSheet());
    $('#sheetScrim').addEventListener('click', () => toggleSheet(false));
    $$('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (btn) setPref(seg.dataset.setting, btn.dataset.value);
    }));
    R.slider.addEventListener('input', () => {
      const p = +R.slider.value - 1;
      if (prefs.mode === 'text') goTo(p, false);
      else { const t = $(`.pdf-page[data-n="${p + 1}"]`, R.pdfScroll); if (t) R.pdfScroll.scrollTop = t.offsetTop - 10; }
    });
    R.pdfScroll.addEventListener('scroll', () => requestAnimationFrame(onPdfScroll), { passive: true });

    // tap centre of page -> toggle immersive mode
    R.viewport.addEventListener('click', (e) => followToc(e) || R.el.classList.toggle('immersive'));

    // swipe
    let sx = 0, sy = 0, st = 0;
    const stage = $('#stage');
    stage.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (prefs.mode !== 'text') return;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3 && Date.now() - st < 800) {
        // RTL book: swipe right -> next page. LTR: swipe left -> next page.
        const forward = R.dir === 'rtl' ? dx > 0 : dx < 0;
        forward ? next() : prev();
      }
    }, { passive: true });

    // keyboard
    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input[type="search"]')) return;
      if ($('#reader').hidden) {
        if (e.key === 'Escape' && !$('#details').hidden) go('');
        return;
      }
      if (e.key === ' ' && e.target.closest('.toc-link')) return; // activates the link
      const rtl = R.dir === 'rtl';
      switch (e.key) {
        case 'ArrowLeft': rtl ? next() : prev(); break;
        case 'ArrowRight': rtl ? prev() : next(); break;
        case 'PageDown': case ' ': if (prefs.mode === 'text') { e.preventDefault(); next(); } break;
        case 'PageUp': if (prefs.mode === 'text') { e.preventDefault(); prev(); } break;
        case 'Home': if (prefs.mode === 'text') goTo(0); break;
        case 'End': if (prefs.mode === 'text') goTo(R.pages - 1); break;
        case 'Escape': $('#sheet').hidden ? go('book/' + encodeURIComponent(R.book.id)) : toggleSheet(false); break;
        default: return;
      }
    });

    // mouse wheel on desktop turns pages in text mode
    let wheelLock = 0;
    R.viewport.addEventListener('wheel', (e) => {
      if (prefs.mode !== 'text') return;
      e.preventDefault();
      const now = Date.now();
      if (now - wheelLock < 350 || Math.abs(e.deltaY) < 8) return;
      wheelLock = now;
      e.deltaY > 0 ? next() : prev();
    }, { passive: false });

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        updateShelfLayout();
        if (!$('#reader').hidden) {
          R.el.style.setProperty('--r-size', fontSizePx() + 'px');
          if (prefs.mode === 'text') layout(); else if (R.pdf) sizePdfPages();
        }
      }, 150);
    });
    window.addEventListener('hashchange', route);
  }

  /* =========================================================
     8. Boot
     ========================================================= */
  async function init() {
    $('#brandName').textContent = CONFIG.brand;
    $('#heroTitle').textContent = CONFIG.heroTitle;
    $('#heroSub').textContent = CONFIG.heroSub;
    $('#footerName').textContent = CONFIG.footer;
    $('#appVersion').textContent = 'v' + CONFIG.version;
    bind();
    try {
      books = await loadBooks();
      $('#bookCount').textContent = books.length === 1 ? 'ספר אחד במדף' : `${books.length} ספרים במדף`;
    } catch (e) {
      console.error(e);
      books = [];
      $('#bookCount').textContent = 'לא ניתן לטעון את רשימת הספרים';
    }
    route();
  }

  init();
})();
