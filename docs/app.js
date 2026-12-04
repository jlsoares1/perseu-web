/* Perseu Counterintelligence: comportamento da página.
   Idioma PT/EN, relógios da rede, dossiês em <dialog> com rota por hash e o globo em canvas. */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  /* ───────── Idioma ───────── */
  var lang = 'pt';
  var langListeners = [];
  var tNodes = $$('[data-en]').map(function (el) {
    return { el: el, pt: el.innerHTML, en: el.getAttribute('data-en') };
  });
  var aNodes = $$('[data-en-aria]').map(function (el) {
    return { el: el, pt: el.getAttribute('aria-label'), en: el.getAttribute('data-en-aria') };
  });
  var altNodes = $$('[data-en-alt]').map(function (el) {
    return { el: el, pt: el.getAttribute('alt'), en: el.getAttribute('data-en-alt') };
  });
  var langBtns = $$('.lang button');

  function textFor(el) {
    for (var i = 0; i < tNodes.length; i++) if (tNodes[i].el === el) return tNodes[i][lang];
    return el.innerHTML;
  }

  function setLang(next, persist) {
    next = next === 'en' ? 'en' : 'pt';
    if (next !== lang) {
      lang = next;
      root.lang = lang === 'en' ? 'en' : 'pt-BR';
      tNodes.forEach(function (n) { n.el.innerHTML = n[lang]; });
      aNodes.forEach(function (n) { n.el.setAttribute('aria-label', n[lang]); });
      altNodes.forEach(function (n) { n.el.setAttribute('alt', n[lang]); });
      langListeners.forEach(function (fn) { fn(lang); });
    }
    langBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    });
    if (persist) {
      try { localStorage.setItem('perseu-lang', lang); } catch (e) { /* armazenamento indisponível */ }
    }
  }

  langBtns.forEach(function (b) {
    b.addEventListener('click', function () { setLang(b.getAttribute('data-lang'), true); });
  });

  /* ───────── Relógios ───────── */
  var fmts = {};
  function clock(tz, d) {
    try {
      if (!fmts[tz]) fmts[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      return fmts[tz].format(d);
    } catch (e) { return '--:--'; }
  }
  function offset(tz, d) {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(d);
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === 'timeZoneName') {
          var v = parts[i].value.replace('GMT', '');
          return 'UTC' + (v ? v.replace('-', '−') : '+0');
        }
      }
    } catch (e) { /* sem suporte a shortOffset */ }
    return '';
  }
  var timeEls = $$('[data-tz]');
  var offEls = $$('[data-off]');
  function tick() {
    var d = new Date();
    timeEls.forEach(function (el) { el.textContent = clock(el.getAttribute('data-tz'), d); });
    offEls.forEach(function (el) { el.textContent = offset(el.getAttribute('data-off'), d); });
    setTimeout(tick, 60000 - (d.getTime() % 60000) + 40);
  }
  tick();

  /* ───────── Cabeçalho e menu ───────── */
  var hdr = $('.hdr');
  function onScroll() { hdr.classList.toggle('is-stuck', (window.scrollY || root.scrollTop) > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var menu = $('#menu');
  var menuBtn = $('.menu-btn');
  var menuOpen = false;
  function setMenu(open) {
    menuOpen = open;
    menu.hidden = !open;
    root.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.textContent = open ? (lang === 'en' ? 'Close' : 'Fechar') : 'Menu';
  }
  menuBtn.addEventListener('click', function () { setMenu(!menuOpen); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menuOpen) { setMenu(false); menuBtn.focus(); }
  });
  if (window.matchMedia) {
    var wide = window.matchMedia('(min-width: 1081px)');
    var onWide = function () { if (wide.matches && menuOpen) setMenu(false); };
    if (wide.addEventListener) wide.addEventListener('change', onWide); else if (wide.addListener) wide.addListener(onWide);
  }
  langListeners.push(function () { if (menuOpen) setMenu(true); });

  /* Seção ativa na navegação */
  var navLinks = $$('.nav a');
  var navById = {};
  navLinks.forEach(function (a) { navById[a.getAttribute('href').slice(1)] = a; });
  if ('IntersectionObserver' in window) {
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
        if (navById[en.target.id]) navById[en.target.id].setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main > section[id]').forEach(function (s) { navIO.observe(s); });
  }

  /* ───────── Imagens da marca: troca por desenho local se não carregarem ───────── */
  $$('img').forEach(function (img) {
    var fb = img.nextElementSibling;
    if (!fb || !fb.hasAttribute('hidden')) return;
    function fail() { img.hidden = true; fb.hidden = false; }
    img.addEventListener('error', fail);
    if (img.complete && !img.naturalWidth && img.getAttribute('loading') !== 'lazy') fail();
  });

  /* ───────── Dossiês ───────── */
  var dlg = $('#dossie');
  var docs = $$('.doc', dlg);
  var order = docs.map(function (d) { return d.getAttribute('data-case'); });
  var titles = {
    blaze: { pt: 'Blaze', en: 'Blaze' },
    apec: { pt: 'APEC / Unoeste', en: 'APEC / Unoeste' },
    executivo: { pt: 'Executivo de multinacional', en: 'Multinational executive' },
    dtm: { pt: 'DTM Garage', en: 'DTM Garage' },
    zero: { pt: 'O Caso Zero', en: 'Case Zero' }
  };
  var pagerPrev = $('.pager--prev', dlg);
  var pagerNext = $('.pager--next', dlg);
  var scroller = $('.dossie__scroll', dlg);
  var closeBtn = $('.dossie__close', dlg);
  var current = null;

  function caseFromHash(h) {
    var m = /^#caso-([a-z]+)$/.exec(h || '');
    return m && titles[m[1]] ? m[1] : null;
  }
  function paintPager() {
    if (!current) return;
    var i = order.indexOf(current);
    var p = order[(i + order.length - 1) % order.length];
    var n = order[(i + 1) % order.length];
    pagerPrev.setAttribute('href', '#caso-' + p);
    pagerNext.setAttribute('href', '#caso-' + n);
    $('b', pagerPrev).textContent = titles[p][lang];
    $('b', pagerNext).textContent = titles[n][lang];
  }
  function openCase(k) {
    var wasOpen = dlg.open;
    current = k;
    docs.forEach(function (d) { d.hidden = d.getAttribute('data-case') !== k; });
    paintPager();
    if (!wasOpen) {
      if (menuOpen) setMenu(false);
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    }
    scroller.scrollTop = 0;
    if (wasOpen) closeBtn.focus();
  }
  function route() {
    var k = caseFromHash(location.hash);
    if (k) openCase(k);
    else if (dlg.open) dlg.close();
  }
  window.addEventListener('hashchange', route);
  langListeners.push(paintPager);

  // O mesmo hash clicado duas vezes não dispara hashchange: abre direto.
  doc.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    var k = caseFromHash(href);
    if (k) {
      if (location.hash === href) { e.preventDefault(); openCase(k); }
      return;
    }
    // Links comuns dentro do dossiê: fecha o papel antes de rolar a página.
    if (dlg.open && dlg.contains(a)) {
      e.preventDefault();
      dlg.close();
      if (href.length > 1) location.hash = href;
    }
  });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', function () {
    current = null;
    if (caseFromHash(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* visualização sem histórico */ }
    }
  });

  /* ───────── Copiar e-mail ───────── */
  var copyBtn = $('#copy-mail');
  var mailEl = $('#mail');
  if (copyBtn && mailEl) {
    var copyLabel = $('span', copyBtn);
    var copyTimer = 0;
    var live = doc.createElement('span');
    live.className = 'sr-only';
    live.setAttribute('role', 'status');
    copyBtn.parentNode.appendChild(live);

    var said = function (ok) {
      var msg = ok ? (lang === 'en' ? 'Copied' : 'Copiado') : (lang === 'en' ? 'Selected. Press Ctrl+C' : 'Selecionado. Use Ctrl+C');
      copyLabel.textContent = msg;
      live.textContent = msg;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(function () { copyLabel.innerHTML = textFor(copyLabel); live.textContent = ''; }, 2400);
    };
    var selectMail = function () {
      var ok = false;
      try {
        var r = doc.createRange();
        r.selectNodeContents(mailEl);
        var s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
        ok = doc.execCommand && doc.execCommand('copy');
      } catch (e) { ok = false; }
      said(!!ok);
    };
    copyBtn.addEventListener('click', function () {
      var txt = mailEl.textContent.trim();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { said(true); }, selectMail);
      } else selectMail();
    });
  }

  /* ───────── Detalhes dos cartões ───────── */
  $$('.file').forEach(function (f) {
    f.addEventListener('pointermove', function (e) {
      var r = f.getBoundingClientRect();
      f.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      f.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
  if (!reduce && 'IntersectionObserver' in window) {
    var wipeIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-wipe');
        wipeIO.unobserve(en.target);
      });
    }, { threshold: 0.6 });
    $$('main .redact').forEach(function (r) { wipeIO.observe(r); });
  }

  /* ───────── Globo da rede ───────── */
  (function () {
    var box = $('.globe');
    var cv = $('#globe');
    if (!box || !cv) return;
    var ctx = cv.getContext ? cv.getContext('2d') : null;
    if (!ctx) { box.classList.add('is-static'); return; }

    var D = Math.PI / 180, TAU = Math.PI * 2;
    var HOME = -19 * D, SWAY = 10 * D;
    var cT = Math.cos(17 * D), sT = Math.sin(17 * D);

    /* Contornos simplificados (lon,lat). A terra vira uma malha de pontos. */
    var LAND = [
      // América do Norte e Central
      '-168.1,65.6 -164,66.6 -162,67 -166.5,68.4 -162.5,69.9 -156.6,71.3 -150,70.5 -141,69.7 -135,69.4 -128.5,70.3 -124,69.6 -115,68.3 -108,67.8 -101,67.9 -96,68.3 -95,71.9 -90,68.8 -85,69.6 -81.6,68 -85,66.2 -87.6,64.4 -90.7,63.3 -94,61.1 -94.2,58.8 -92.3,57 -87.6,56 -82.3,55.2 -82.2,53 -80.6,51.3 -79,52 -78.5,54.5 -77.8,55.3 -78.1,58.5 -78.5,60.7 -77.9,62.4 -74,62.3 -71,61.2 -70,60 -68.4,58.1 -65.5,59.5 -64.4,60.4 -61.7,56.5 -60.2,55.4 -57,53.7 -55.6,52.3 -57.1,51.4 -61.8,50.2 -66.4,50.2 -68.2,49 -64.4,48.8 -65.3,47.9 -64.9,47 -64,46.2 -60.5,47 -59.8,46 -61,45.3 -63.6,44.6 -65.6,43.4 -66.1,43.8 -66,45.1 -67,44.7 -69,44 -70.2,43.6 -70.8,42.3 -70,41.7 -71.5,41.4 -73.8,40.6 -74.1,39.5 -75.1,38.6 -76,37 -75.5,35.2 -76.6,34.6 -78,33.9 -79.9,32.7 -81.1,31.9 -81.4,30.3 -80.6,28.4 -80,26.7 -80.1,25.7 -80.9,25.1 -81.8,26.1 -82.8,27.8 -82.8,29.1 -84.2,30.1 -85.4,29.7 -87.2,30.4 -88.5,30.3 -89.3,29.1 -91.5,29.5 -93.8,29.7 -94.8,29.3 -97.2,27.7 -97.2,25.9 -97.8,22.2 -96.1,19.2 -94.4,18.2 -92,18.6 -90.5,19.9 -90,21.1 -87,21.6 -87,20.5 -87.7,18.5 -88.2,17.5 -88.7,15.9 -86,15.9 -83.2,15 -83.7,12 -83.6,10.9 -82.9,9.9 -82.1,9.2 -79.9,9.4 -78,9.4 -77.3,8.6 -77.9,7.2 -79.5,8.9 -80.4,7.3 -81.7,7.6 -82.4,8.3 -82.9,8 -83.6,8.5 -85.1,9.6 -85.8,10.2 -85.7,11 -87,12.5 -87.6,13.1 -89,13.3 -91,13.9 -92.5,14.6 -94.8,16.2 -96.5,15.7 -99.9,16.8 -101.6,17.6 -104.3,19 -105.7,20.4 -105.3,21.5 -106.4,23.2 -109.4,25.6 -110.9,27.9 -112.8,30 -114.6,31.7 -114.8,31 -113,28.8 -111.3,26 -110.3,24.2 -109.9,22.9 -112.2,24.7 -114,26.8 -115,27.8 -114.2,28.6 -115.8,30.4 -116.6,31.8 -117.2,32.7 -118.4,33.9 -120.5,34.5 -121.9,36.6 -122.5,37.8 -124.4,40.4 -124.1,43 -124,46.2 -124.7,48.4 -128.4,50.8 -127.6,51.5 -130.3,54.3 -131.5,55.5 -136.5,58.2 -139.7,59.5 -145.7,60.5 -148.5,59.9 -151.8,59.2 -154,58.2 -156.5,57 -163,54.8 -160,56 -157.5,58.7 -162.2,58.6 -162.5,60 -165.4,62.7 -161,64.6 -165.4,64.5',
      // Groenlândia
      '-73,78.2 -60,82 -35,83.5 -20,81.5 -18,76 -21.5,70.5 -27,68.5 -36,65.8 -41.5,62.8 -44,59.9 -48.5,61 -51.5,64 -53.5,67 -54,70 -56.5,73.5 -60,75.8 -68,76',
      // América do Sul
      '-77.3,8.6 -75.5,10.5 -74.8,11.1 -72.9,11.6 -71.7,12.4 -71.2,11.2 -70,12.1 -68,10.6 -66.9,10.6 -64.2,10.5 -61.9,10.7 -60.8,9.2 -60,8.5 -58.2,6.8 -55.2,5.9 -52.3,4.9 -51.5,4.4 -50,1.7 -50.8,0 -48.4,-0.3 -47.3,-0.6 -44.3,-2.5 -41.8,-2.9 -40.5,-2.8 -38.5,-3.7 -35.5,-5.2 -34.9,-8 -35.7,-9.7 -37,-10.9 -38.5,-13 -39,-14.8 -39.2,-17.7 -40.3,-20.3 -41,-22 -42,-22.9 -43.2,-23 -44.6,-23.3 -46.3,-24 -48.5,-25.5 -48.5,-27.6 -50.2,-30 -52.1,-32.2 -53.4,-33.7 -54.9,-35 -56.2,-34.9 -58.4,-34.5 -57.2,-36.2 -57.5,-38 -62.3,-38.8 -62.2,-41 -65,-41.5 -63.6,-42.5 -65,-43.3 -67.5,-45.9 -65.9,-47.8 -67.7,-49.3 -69.2,-51.6 -68.4,-52.3 -68,-53.3 -65.1,-54.7 -67.3,-56 -71.5,-54.5 -74.5,-52.5 -75.5,-50 -75,-47 -74,-43 -73.4,-39.8 -73.1,-36.8 -71.6,-33 -71.3,-29.9 -70.4,-23.6 -70.2,-20.2 -70.3,-18.5 -71.3,-17.6 -72,-17 -76.3,-13.8 -77.1,-12 -78.6,-9.1 -79.6,-7.3 -81.1,-5.8 -81.3,-4.7 -80.5,-3.5 -80,-2.6 -81,-2.2 -80.7,-1 -80.1,0.1 -79.7,1 -78.8,1.8 -77.1,3.9 -77.5,5.5 -77.9,7.2',
      // África
      '-5.9,35.8 -2.2,35.1 1,36.5 3,36.9 7,37 10,37.3 11,37 10.6,35.5 10.2,34 10,33.6 11,33.2 13.2,32.9 15.2,32.4 15.6,31.5 17.5,30.9 19,30.3 20,31 20,32.4 21.5,32.9 23.2,32.5 25,31.6 27.3,31.3 29,30.9 30.3,31.4 32.3,31.2 32.5,30 32.7,29.5 33.8,27.5 35.5,24 36.9,22 37.3,19 38.6,18 39.4,15.5 41.2,14.6 43.2,12.5 43.3,11.5 44.5,10.5 47,11.2 49,11.4 51.2,11.8 50.8,10 49.8,8 48,5 46,2.5 43.5,0.5 42,-1.5 40.2,-2.8 39.3,-4.7 38.9,-6.5 39.5,-8 39.6,-10.5 40.6,-11 40.6,-15 39,-16.6 37,-17.8 35,-20 35.4,-22.5 35.5,-24 33,-25.5 32.8,-26.5 32.5,-28.5 31,-30 30,-31.3 28,-32.9 26.5,-33.8 25.6,-34 22.5,-34.2 20,-34.8 18.4,-34.2 18.3,-32.5 18,-31.5 17,-29.5 16.4,-28.6 15,-26.5 14.5,-22.5 13.2,-20 11.8,-17.5 12.3,-15 13.5,-12.5 13.2,-9 12.3,-6 11.8,-4.5 9.5,-2.5 8.9,-0.7 9.6,1.5 9.6,3.9 8.6,4.6 7,4.4 5.9,4.3 4.5,6.3 2.5,6.3 1,6 -2,4.8 -3.5,5.1 -5,5.1 -7.6,4.4 -9,5 -10.8,6.5 -12.5,7.7 -13.3,9 -14.7,10.8 -16.7,12.5 -17.5,14.7 -16.5,16 -16.3,19 -17,21 -16,23.7 -14.5,26 -13,27.8 -11.3,28.6 -10,29.5 -9.7,30.6 -9.6,31.5 -8.6,33.3 -6.8,34',
      // Eurásia (longitudes acima de 180 fecham a Chukotka)
      '-9,37 -8.8,38.4 -9.4,38.7 -9.3,39.4 -8.8,40.2 -8.7,41.2 -8.9,42.1 -9.2,43.1 -8,43.7 -5.8,43.6 -3.8,43.5 -1.8,43.4 -1.2,44.6 -1.2,46 -2.2,47.2 -4.5,47.8 -4.7,48.4 -3,48.8 -1.6,48.6 -1.9,49.7 -1.2,49.4 0.2,49.5 1.5,50.2 1.6,50.9 2.5,51.1 3.5,51.4 4.2,52.2 4.8,53 6.9,53.5 8.6,53.7 8.9,54.3 8.6,55 8.1,56.5 8.6,57.1 10.6,57.7 10.3,56.5 9.7,55.3 10,54.5 11,54 12.5,54.4 14.2,53.9 16.5,54.5 18.5,54.8 19,54.3 20,54.9 21,55.4 21,56 21.4,57.5 22.5,57.7 24,57 24.4,58.4 23.4,59.2 26,59.5 28,59.7 30,60 28.5,60.5 25,60.2 22.9,59.8 21.3,60.6 21.4,62.5 21.5,63.2 24.5,64.8 25.4,65.5 24.1,65.8 22,65.5 21.3,64.5 19,63.2 17.3,62.3 17.2,60.7 18.9,60 18.5,59.2 16.7,58 16.5,56.8 15.6,56.2 14.3,55.5 13.2,55.4 12.6,56 11.9,57.6 11.2,59 10.6,59.9 10,59 8,58.1 5.6,58.8 5,60.4 5,61.5 5.2,62.2 7,63 10,64 11.5,65 12.8,66.5 14.5,67.8 16,68.8 18.5,69.8 21,70.2 25.8,71.1 28.5,71 31,70.4 33.5,69.4 36,69 41,67.2 40.5,66.3 38,66.2 33,66.7 34.5,65 37.5,63.9 40.5,64.6 40,65.5 42.5,66.5 44.2,66.5 43.5,68.5 46,68 46,66.8 49,67.9 53,68.5 58,68.9 60.5,69.7 64,69 68.5,68.3 67,69.6 67,71.5 70,73 72.8,72.8 72.6,70 73.5,68.5 74,71 75,72.5 78,72.3 80.5,73.5 87,75 95,76.2 104.3,77.7 107,76.7 113,76 113.5,73.8 119,73 125,73.5 127,72.8 131,71 137,71.5 140,72.7 150,71.6 160,70.5 162,69.6 170,70 176,69.8 180,68.9 185,67.5 190.3,66.1 187,64.4 181,65.5 177.5,64.7 179.3,62.3 175,61.8 172,60.5 170.3,59.9 166,59.8 163.5,59 163.2,57.8 162.9,56.2 161.8,54.8 160,53.2 158.5,52.9 156.7,51 156.3,52.5 155.6,55 155.7,57 157,58 159.8,59.5 164.5,62.5 160.5,62 150.8,59.5 143.2,59.4 138.2,56.5 135.3,54.7 140.7,53.2 141.4,52.2 140.8,51.5 140.3,49 138.5,46.5 136,44.5 132.9,42.8 131.9,43.1 130.8,42.6 129.8,41.8 127.6,39.8 127.5,39.2 128.9,37.8 129.4,36 129.1,35.1 126.4,34.8 126.6,36 126.6,37.5 125.7,38 125.2,38.7 124.4,40.1 121.6,38.9 122.2,40.7 121.1,40.9 119.6,39.9 117.7,39 119,37.3 120.8,37.8 122.1,37.5 120.4,36.1 119.2,34.7 120.9,33 121.9,31.2 121,30.3 121.9,29.9 120.8,28 119.6,26 118.1,24.5 116.7,23.3 114.2,22.3 110.4,21.2 110.2,20.3 109.1,21.5 106.8,20.8 105.7,18.7 107.6,16.5 108.2,16.1 109.2,13.8 109.2,11.9 107.1,10.3 104.8,8.6 105.1,10 103.5,10.6 102.5,12.2 100.5,13.5 99.9,12.6 99.2,10.5 99.3,9.1 100.6,7.2 102.2,6.2 103.3,3.8 104,1.4 102.2,2.2 101.4,3 100.3,5.4 98.3,7.9 98.6,9.9 98.2,14.1 97.6,16.5 96.2,16.8 95,15.8 94.2,16 92.9,20.1 91.8,22.3 90,22 88.5,21.7 87,21.5 85.8,19.8 83.3,17.7 82.2,16.9 81.1,16.2 80.3,13.1 79.8,11.9 79.9,10.3 79.3,9.3 77.5,8.1 76.2,9.9 74.8,12.9 73.8,15.5 72.8,19 72.7,21.2 72.2,21.8 71,20.7 69,22.2 68.6,23.3 67,24.8 62.3,25.1 60.6,25.3 57.8,25.6 56.3,27.2 54.9,26.6 50.8,28.9 48.5,30 48,29.4 50.1,26.4 51.2,26.1 51.6,25.3 50.8,24.7 54.4,24.5 55.3,25.3 56.3,26.2 56.4,25.1 58.6,23.6 59.8,22.5 58.7,20.4 57.7,19.7 54.1,17 49.1,14.5 45,12.8 43.5,12.7 42.9,14.8 42.5,16.9 39.2,21.5 38,24.1 36.4,26.2 35.7,27.3 34.6,28 35,29.5 34.3,27.8 32.6,29.9 32.3,31.2 33.8,31.1 34.4,31.5 34.8,32.1 35,32.8 35.5,33.9 35.8,34.4 35.8,35.5 36.2,36.6 34.6,36.8 32.8,36 30.7,36.9 29.1,36.6 28.3,36.8 27.4,37 26.3,38.3 26.7,39.3 26.2,40 25.9,40.8 24.4,40.9 23.9,40 22.9,40.6 23,39.3 24,38 24,37.6 22.8,37.5 23.2,36.4 22.5,36.4 21.7,36.8 21.7,38.2 20.7,39 20.2,39.5 19.5,40.5 19.4,41.3 19.1,42.1 18.1,42.6 16.4,43.5 15.2,44.1 14.4,45.3 13.8,44.9 13.8,45.6 12.3,45.4 12.3,44.4 13.5,43.6 14.2,42.5 16.2,41.9 16.9,41.1 18,40.6 18.4,39.8 17.2,40.5 17.1,39.1 16.6,38.4 15.7,37.9 15.8,38.6 16,39.4 14.8,40.6 14.2,40.8 13.6,41.2 12.2,41.8 10.5,42.9 10.3,43.5 9.8,44.1 8.9,44.4 7.3,43.7 5.9,43.1 5.3,43.3 3.9,43.5 3,42.7 2.2,41.4 1.2,41.1 -0.3,39.5 0.2,38.8 -0.5,38.3 -1,37.6 -2.4,36.8 -4.4,36.7 -5.4,36.1 -6.3,36.5 -7,37.2 -7.9,37',
      // Ilhas
      '-5.7,50.1 -3.5,50.3 -1,50.7 1.3,51.1 0.8,51.5 1.7,52.7 0.2,52.9 0,53.6 -1.2,54.6 -1.6,55.5 -3,56 -2,57.2 -1.8,57.6 -4.1,57.6 -3.1,58.6 -5,58.6 -5.8,57.5 -6.2,56.6 -5.6,55.4 -4.8,55.6 -5,54.7 -3.4,54.9 -3.6,54.4 -3,53.9 -3.1,53.4 -4.6,53.3 -4.4,52.8 -4.1,52.3 -5.3,51.9 -4.2,51.6 -3,51.4 -4.2,51.2',
      '-9.8,51.5 -8.3,51.8 -6.3,52.2 -6,53.3 -5.5,54.3 -6,55.2 -7.4,55.3 -8.6,54.6 -10,54.2 -9.9,53.4 -9.4,52.6 -10.4,52.1',
      '-24.3,65.5 -22.5,66.4 -18,66.2 -16,66.5 -14.6,66 -13.6,65 -15,64.3 -18.8,63.4 -22.5,63.8 -22,64.8 -24,64.9',
      '12.4,38 15.6,38.3 15.3,36.7 12.6,37.5',
      '8.2,41.2 9.7,41.1 9.7,39.2 8.4,38.9 8.3,40.5',
      '8.6,42.9 9.5,43 9.5,41.5 8.8,41.5',
      '23.5,35.6 26.3,35.3 26.2,35 23.6,35.2',
      '32.3,35 34.6,35.7 34,34.9 32.7,34.6',
      '49.3,-12 50.5,-15.5 49.5,-18 47.5,-24.8 45,-25.5 43.6,-23 44,-20 44.3,-16.2 46.5,-15.5 48,-13.5',
      '-84.9,21.9 -82,23.2 -80,23.1 -77,21.6 -74.2,20.2 -77.5,19.9 -78.5,21 -81.5,22 -83.5,22.2',
      '-74.4,18.6 -73,19.9 -70,19.8 -68.4,18.6 -70.5,18.2 -71.7,17.8 -73.5,18.2',
      '-59.3,47.6 -57.5,50.5 -55.5,51.5 -53,48.5 -52.8,47 -55.5,46.9',
      '-88,73.5 -80,73.8 -72,71.8 -67,69.5 -61.5,66.7 -64,63 -66,61.9 -72,63.5 -78,64.5 -73,66.5 -77,69.5 -85,70 -89,71.5',
      '-118,71 -110,73 -102,71 -106,68.7 -115,68.8',
      '-90,76.5 -80,76.5 -62,82 -70,83 -88,81.5 -91,78',
      '11,79.5 20,80.5 27,80 21,78.3 17,76.6 13,78',
      '51.5,71.5 55.5,73.3 60,76 68.5,76.9 62,74.5 57.5,71.2 53.5,70.8',
      '129.7,33.2 130.5,31.2 131.6,31.4 132,33 135.8,33.5 136.9,34.4 138.8,34.7 140,35.1 140.9,35.7 141,38.3 142,39.6 141.4,41.4 140,40.6 139.8,39 138.5,37.4 137.3,37.5 136,36 135.5,35.6 132.5,35.5 131,34.4 130.9,33.9',
      '140.3,41.5 141.5,43 141.6,45.4 145.3,44.3 145.6,43.3 143.2,42 141,42.5',
      '142,54.3 143.2,52.5 143.2,49.5 143.5,46.8 142.2,46 142,49 141.7,52',
      '121,25.3 122,25 120.8,22 120.1,23.5',
      '79.8,9.7 81.8,7.5 80.6,5.9 79.7,8',
      '120.5,18.5 122.3,18.3 122,16.2 124,13.5 123.8,12.8 121,13.7 120,16',
      '122,7.2 125.5,9.8 126.5,7 125.3,5.6 123.8,7.6',
      '95.3,5.6 97.5,5.2 100.4,2.2 103.5,-1 106,-3.3 105.8,-5.9 104.5,-5.8 102,-3.8 100.3,-1 98.6,1.7',
      '105.2,-6.8 106.8,-6 108.6,-6.7 110.9,-6.4 112.6,-6.9 114.5,-7.8 114.4,-8.7 108,-7.8',
      '109,1.5 111,1.8 113,3.2 115.5,5 117,7 119.2,5.2 117.8,1.2 116.5,-2.5 116,-4 114.5,-4 111.5,-3.4 110.2,-3 109,-0.5',
      '119.5,1 125,1.5 123,-1 123.3,-5.3 119.5,-5.5 119,-2.5',
      '131,-0.8 134,-0.8 136,-2.2 141,-2.6 145.8,-5 147.8,-6.3 150.5,-10.3 147,-9.5 144,-7.7 141,-9.2 138,-8.3 137.8,-5.5 135,-4.3 133,-4 132,-2.8',
      '114.2,-21.8 116.8,-20.6 119.5,-20 122.2,-18 123.5,-17 125.5,-14.3 127.8,-14.5 129.5,-15 130.8,-12.4 132.5,-11.5 135.5,-12.1 136.9,-12.3 135.6,-14.8 137.5,-16 139.5,-17.5 140.8,-17.5 141.6,-13 142.5,-10.8 143.5,-14.2 145.3,-15 146.3,-18.9 148.8,-20.3 150.8,-23.2 153,-25.5 153.6,-28.5 152.5,-32.5 151,-34.3 150,-37.2 147,-38.8 146.3,-39.1 144.6,-38.3 141,-38.2 139.6,-36.5 138,-35.6 137.6,-33 135.9,-34.8 134.2,-33 131,-31.6 128.9,-31.8 126,-32.3 123.6,-33.9 120,-33.9 118,-35 115.2,-34.3 115.7,-31.9 114.6,-28.8 113.3,-25.9 113.5,-24.5',
      '144.7,-40.8 148.2,-40.9 148,-43.2 146,-43.6 145.2,-42.2',
      '172.7,-34.5 174.3,-35.3 175.6,-36.7 178.5,-37.7 177,-39.5 176.9,-40.5 174.9,-41.4 174.9,-39.9 173.8,-39.2 174.7,-38 174.5,-36.5',
      '172.8,-40.6 174.2,-41.7 172.8,-43.6 171.2,-44.5 170.7,-45.9 168.4,-46.6 166.5,-45.9 168.3,-44.1 171,-42.4'
    ];
    var WATER = [
      // Mar Negro
      '27.7,42.6 28.6,43.6 28.7,44.4 30.2,45.6 30.8,46.5 32.6,46.1 32.6,45.4 33.5,44.5 35.4,44.9 36.6,45.3 37.6,44.7 39.7,43.5 41.6,41.7 39.7,41 36.3,41.3 35.1,42 32,41.8 29.3,41.2 28.1,41.9',
      // Mar Cáspio
      '47.3,45.2 49,46.5 52.8,46.7 53.2,45.3 51.2,44.6 50.4,44.3 52.5,42.6 54.5,41.6 52.9,41 53.4,39.5 53.8,37.4 51.5,36.7 49.2,37.5 48.9,38.6 49.8,40.4 48.6,41.8 47.5,43 46.9,44.4'
    ];

    function prep(list) {
      return list.map(function (s) {
        var a = s.trim().split(/\s+/), p = [], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i, q, x, y;
        for (i = 0; i < a.length; i++) {
          q = a[i].split(','); x = +q[0]; y = +q[1];
          p.push(x, y);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
        return { p: p, x0: x0, x1: x1, y0: y0, y1: y1 };
      });
    }
    function inside(set, x, y) {
      var k, s, p, n, i, j, c;
      for (k = 0; k < set.length; k++) {
        s = set[k];
        if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) continue;
        p = s.p; n = p.length; c = false;
        for (i = 0, j = n - 2; i < n; j = i, i += 2) {
          if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
        }
        if (c) return true;
      }
      return false;
    }
    LAND = prep(LAND);
    WATER = prep(WATER);
    function isLand(lon, lat) {
      if (lat < -70.5) return true;
      var hit = inside(LAND, lon, lat) || (lon < -160 && inside(LAND, lon + 360, lat));
      return hit && !inside(WATER, lon, lat);
    }
    function vec(lon, lat) {
      var a = lon * D, b = lat * D, c = Math.cos(b);
      return [c * Math.sin(a), Math.sin(b), c * Math.cos(a)];
    }
    function flat(list) {
      var o = new Float32Array(list.length * 3), i;
      for (i = 0; i < list.length; i++) { o[i * 3] = list[i][0]; o[i * 3 + 1] = list[i][1]; o[i * 3 + 2] = list[i][2]; }
      return o;
    }

    /* Malha de pontos sobre a terra */
    var dots = (function () {
      var out = [], STEP = 1.6, row = 0, lat, n, k, lon;
      for (lat = -78; lat <= 83.01; lat += STEP, row++) {
        n = Math.round(360 * Math.cos(lat * D) / STEP);
        for (k = 0; k < n; k++) {
          lon = -180 + (k + (row % 2 ? 0.5 : 0)) * 360 / n;
          if (isLand(lon, lat)) out.push(vec(lon, lat));
        }
      }
      return flat(out);
    })();
    var nDots = dots.length / 3;
    var buckets = [new Float32Array(nDots * 2), new Float32Array(nDots * 2), new Float32Array(nDots * 2), new Float32Array(nDots * 2)];
    var counts = [0, 0, 0, 0];
    var B_ALPHA = [0.2, 0.38, 0.6, 0.86];
    var B_SIZE = [0.55, 0.72, 0.88, 1];

    /* Meridianos e paralelos */
    var grat = (function () {
      var lines = [], m, q, a;
      for (m = -180; m < 180; m += 30) { a = []; for (q = -84; q <= 84; q += 4) a.push(vec(m, q)); lines.push(flat(a)); }
      for (q = -60; q <= 60; q += 30) { a = []; for (m = -180; m <= 180; m += 4) a.push(vec(m, q)); lines.push(flat(a)); }
      return lines;
    })();

    /* Rede: coordenação em São Paulo, conexões em Miami, Londres e Israel */
    var NODES = [
      { k: 'sp', lon: -46.63, lat: -23.55, hub: true, dx: 16, dy: 6, side: 1 },
      { k: 'mia', lon: -80.19, lat: 25.76, dx: 14, dy: -12, side: 1 },
      { k: 'lon', lon: -0.13, lat: 51.51, dx: 14, dy: -12, side: -1 },
      { k: 'isr', lon: 34.9, lat: 31.7, dx: 14, dy: 16, side: 1 }
    ];
    var LABELS = {
      pt: { sp: 'São Paulo · Coordenação', mia: 'Miami', lon: 'Londres', isr: 'Israel' },
      en: { sp: 'São Paulo · Coordination', mia: 'Miami', lon: 'London', isr: 'Israel' }
    };
    NODES.forEach(function (n) { n.v = vec(n.lon, n.lat); });
    var ARCS = NODES.slice(1).map(function (n, idx) {
      var a = NODES[0].v, b = n.v;
      var om = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]), so = Math.sin(om);
      var lift = 0.1 + 0.22 * om / Math.PI, N = 72, pts = new Float32Array((N + 1) * 3), s, t, ka, kb, r;
      for (s = 0; s <= N; s++) {
        t = s / N; ka = Math.sin((1 - t) * om) / so; kb = Math.sin(t * om) / so; r = 1 + lift * Math.sin(Math.PI * t);
        pts[s * 3] = (a[0] * ka + b[0] * kb) * r;
        pts[s * 3 + 1] = (a[1] * ka + b[1] * kb) * r;
        pts[s * 3 + 2] = (a[2] * ka + b[2] * kb) * r;
      }
      return { pts: pts, n: N, idx: idx };
    });

    /* Estado */
    // Se o script chegou tarde e o globo estático já está na tela, o canvas assume no mesmo quadro, sem refazer a entrada.
    var late = false;
    try {
      var paints = window.performance.getEntriesByType('paint');
      late = paints.length > 0 && window.performance.now() - paints[0].startTime > 280;
    } catch (e) { late = false; }
    var p0 = reduce || late ? 1 : 0;
    var dpr = 1, size = 0, R = 0, cx = 0, cy = 0;
    var cL = 1, sL = 0, px = 0, py = 0, pz = 0;
    var user = 0, vel = 0, dragging = false, lastX = 0, lastMoveT = 0, idleAt = 0;
    var running = false, raf = 0, tStart = 0, lastNow = 0, lastT = 0, lastP = p0;

    function proj(x, y, z) {
      var x1 = x * cL - z * sL, z1 = x * sL + z * cL;
      px = cx + R * x1;
      py = cy - R * (y * cT - z1 * sT);
      pz = y * sT + z1 * cT;
    }
    function trace(pts) {
      var pen = false, i;
      for (i = 0; i < pts.length; i += 3) {
        proj(pts[i], pts[i + 1], pts[i + 2]);
        if (pz > 0) {
          if (pen) ctx.lineTo(px, py); else { ctx.moveTo(px, py); pen = true; }
        } else pen = false;
      }
    }
    function arcPoint(a, s) {
      var i = Math.min(a.n - 1, Math.floor(s)), f = s - i, o = i * 3, q = a.pts;
      proj(q[o] + (q[o + 3] - q[o]) * f, q[o + 1] + (q[o + 4] - q[o + 1]) * f, q[o + 2] + (q[o + 5] - q[o + 2]) * f);
    }
    function arcVisible() {
      return pz >= 0 || ((px - cx) * (px - cx) + (py - cy) * (py - cy)) > R * R;
    }
    function arcPath(a, s0, s1) {
      var pen = false, s = s0, done = false;
      ctx.beginPath();
      while (!done) {
        arcPoint(a, s);
        if (arcVisible()) {
          if (pen) ctx.lineTo(px, py); else { ctx.moveTo(px, py); pen = true; }
        } else pen = false;
        if (s >= s1) done = true; else s = Math.min(s1, Math.floor(s) + 1);
      }
    }
    function disc(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }

    function render(t, p) {
      if (!size) return;
      lastT = t; lastP = p;
      var lam = HOME + user + (reduce ? 0 : SWAY * Math.sin(t / 4.2));
      var g, i, k, o, b, r, x, y, n, buf, u, fade, show, txt, w, h, bx, by, fs, a0, a1, ang, major, r0;
      var unit = Math.max(0.8, Math.min(1.15, size / 560));
      cL = Math.cos(lam); sL = Math.sin(lam);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';

      // Halo e esfera
      g = ctx.createRadialGradient(cx, cy, R * 0.95, cx, cy, R * 1.29);
      g.addColorStop(0, 'rgba(198,166,111,.17)'); g.addColorStop(1, 'rgba(198,166,111,0)');
      ctx.fillStyle = g; disc(cx, cy, R * 1.29); ctx.fill();
      g = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.05, cx, cy, R * 1.02);
      g.addColorStop(0, '#192A33'); g.addColorStop(0.55, '#0C151A'); g.addColorStop(1, '#070B0E');
      ctx.fillStyle = g; disc(cx, cy, R); ctx.fill();

      // Meridianos e paralelos
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(236,231,220,.055)';
      ctx.beginPath();
      for (i = 0; i < grat.length; i++) trace(grat[i]);
      ctx.stroke();

      // Terra em pontos, com quatro faixas de profundidade
      counts[0] = counts[1] = counts[2] = counts[3] = 0;
      for (i = 0, o = 0; i < nDots; i++, o += 3) {
        proj(dots[o], dots[o + 1], dots[o + 2]);
        if (pz <= 0.02) continue;
        b = pz < 0.2 ? 0 : pz < 0.44 ? 1 : pz < 0.7 ? 2 : 3;
        buf = buckets[b]; k = counts[b] * 2;
        buf[k] = px; buf[k + 1] = py; counts[b]++;
      }
      show = clamp01(p / 0.42);
      show = show * show * (3 - 2 * show);
      r0 = Math.max(0.8, R * 0.0056);
      for (b = 0; b < 4; b++) {
        buf = buckets[b]; n = counts[b] * 2; r = r0 * B_SIZE[b];
        ctx.fillStyle = 'rgba(206,211,205,' + (B_ALPHA[b] * show).toFixed(3) + ')';
        ctx.beginPath();
        for (k = 0; k < n; k += 2) { x = buf[k]; y = buf[k + 1]; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
        ctx.fill();
      }

      // Sombra da borda e aro
      g = ctx.createRadialGradient(cx, cy, R * 0.58, cx, cy, R);
      g.addColorStop(0, 'rgba(5,8,10,0)'); g.addColorStop(1, 'rgba(5,8,10,.64)');
      ctx.fillStyle = g; disc(cx, cy, R); ctx.fill();
      ctx.strokeStyle = 'rgba(198,166,111,.55)'; ctx.lineWidth = 1; disc(cx, cy, R); ctx.stroke();

      // Arcos da rede
      for (i = 0; i < ARCS.length; i++) {
        a0 = clamp01((p - 0.24 - i * 0.1) / 0.5);
        if (a0 <= 0) continue;
        a1 = a0 * ARCS[i].n;
        arcPath(ARCS[i], 0, a1);
        ctx.strokeStyle = 'rgba(198,166,111,.15)'; ctx.lineWidth = 5 * unit; ctx.stroke();
        arcPath(ARCS[i], 0, a1);
        ctx.strokeStyle = 'rgba(214,184,128,.92)'; ctx.lineWidth = 1.15; ctx.stroke();
        if (!reduce && a0 >= 1) {
          u = ((t * 0.3 + i * 0.37) % 1.45);
          if (u < 1) {
            arcPath(ARCS[i], Math.max(0, u - 0.1) * ARCS[i].n, u * ARCS[i].n);
            ctx.strokeStyle = 'rgba(244,228,190,.95)'; ctx.lineWidth = 1.9; ctx.stroke();
            arcPoint(ARCS[i], u * ARCS[i].n);
            if (arcVisible()) {
              ctx.fillStyle = 'rgba(232,210,162,.22)'; disc(px, py, 5.5 * unit); ctx.fill();
              ctx.fillStyle = '#F6E9C8'; disc(px, py, 1.9 * unit); ctx.fill();
            }
          }
        }
      }

      // Pontos da rede e legendas
      fs = Math.max(9.5, Math.min(11.5, size * 0.0185));
      ctx.font = '500 ' + fs.toFixed(1) + 'px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '1.3px';
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      for (i = 0; i < NODES.length; i++) {
        n = NODES[i];
        show = n.hub ? clamp01((p - 0.12) / 0.16) : clamp01((p - 0.66 - i * 0.07) / 0.14);
        if (show <= 0) continue;
        proj(n.v[0], n.v[1], n.v[2]);
        if (pz <= 0.03) continue;
        fade = Math.min(1, pz / 0.22) * show;
        x = px; y = py;
        ctx.globalAlpha = fade;
        if (n.hub) {
          ctx.lineWidth = 1;
          if (reduce) {
            ctx.strokeStyle = 'rgba(198,166,111,.5)'; disc(x, y, 11 * unit); ctx.stroke();
          } else {
            for (k = 0; k < 2; k++) {
              u = (t * 0.42 + k * 0.5) % 1;
              ctx.strokeStyle = 'rgba(198,166,111,' + ((1 - u) * 0.6).toFixed(3) + ')';
              disc(x, y, (5 + u * 17) * unit); ctx.stroke();
            }
          }
          ctx.fillStyle = 'rgba(198,166,111,.24)'; disc(x, y, 8 * unit); ctx.fill();
          ctx.fillStyle = '#E8D2A2'; disc(x, y, 3.7 * unit); ctx.fill();
        } else {
          ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(198,166,111,.85)'; disc(x, y, 6.5 * unit); ctx.stroke();
          ctx.fillStyle = '#ECE7DC'; disc(x, y, 2.5 * unit); ctx.fill();
        }
        txt = LABELS[lang][n.k].toUpperCase();
        w = ctx.measureText(txt).width + 12; h = fs + 9;
        if (n.hub && x + n.dx + w > size - 2) {
          // Globo pequeno: fica só o nome da cidade
          txt = txt.split(' · ')[0];
          w = ctx.measureText(txt).width + 12;
        }
        bx = n.side > 0 ? x + n.dx : x - n.dx - w;
        if (bx + w > size - 2) bx = x - n.dx - w;
        if (bx < 2) bx = x + n.dx;
        by = Math.max(2, Math.min(size - h - 2, y + n.dy - h / 2));
        ctx.fillStyle = 'rgba(6,9,11,.74)'; ctx.fillRect(bx, by, w, h);
        ctx.fillStyle = n.hub ? '#E8D2A2' : '#ECE7DC';
        ctx.fillText(txt, bx + 6, by + h / 2 + 0.5);
        ctx.globalAlpha = 1;
      }
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      // Aro graduado
      ang = reduce ? 0 : t * 0.012;
      ctx.lineCap = 'butt'; ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(236,231,220,.1)'; disc(cx, cy, R * 1.105); ctx.stroke();
      for (major = 0; major < 2; major++) {
        ctx.strokeStyle = major ? 'rgba(198,166,111,.6)' : 'rgba(236,231,220,.2)';
        ctx.beginPath();
        for (k = 0; k < 360; k += 5) {
          if ((k % 30 === 0) !== !!major) continue;
          a0 = k * D + ang; r = R * 1.125; a1 = r + R * (major ? 0.045 : 0.018);
          ctx.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
          ctx.lineTo(cx + Math.cos(a0) * a1, cy + Math.sin(a0) * a1);
        }
        ctx.stroke();
      }
    }

    function resize() {
      var w = box.clientWidth;
      if (!w) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      size = w; R = size * 0.385; cx = cy = size / 2;
      cv.width = cv.height = Math.round(size * dpr);
      box.classList.remove('is-static');
      render(lastT, lastP);
    }

    function wrap(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
    function frame(now) {
      raf = 0;
      if (!tStart) { tStart = now; lastNow = now; }
      var dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      if (!dragging) {
        if (Math.abs(vel) > 0.001) { user += vel * dt; vel *= Math.pow(0.04, dt); } else vel = 0;
        if (!vel && now - idleAt > 2600 && user) {
          user = wrap(user);
          user -= user * Math.min(1, dt * 1.5);
          if (Math.abs(user) < 0.0005) user = 0;
        }
      }
      var t = (now - tStart) / 1000;
      render(t, clamp01(p0 + t / 2.6));
      if (running) raf = requestAnimationFrame(frame);
    }
    function start() { if (reduce || running) return; running = true; raf = requestAnimationFrame(frame); }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    cv.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      dragging = true; lastX = e.clientX; lastMoveT = performance.now(); vel = 0;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* sem captura */ }
    });
    cv.addEventListener('pointermove', function (e) {
      if (!dragging || !R) return;
      var now = performance.now(), d = -(e.clientX - lastX) / R, dtm = Math.max(0.008, (now - lastMoveT) / 1000);
      lastX = e.clientX; lastMoveT = now;
      user += d;
      vel = Math.max(-6, Math.min(6, vel * 0.5 + (d / dtm) * 0.5));
      if (!running) render(lastT, lastP);
    });
    function release() {
      if (!dragging) return;
      dragging = false; idleAt = performance.now();
      if (idleAt - lastMoveT > 120) vel = 0;
    }
    cv.addEventListener('pointerup', release);
    cv.addEventListener('pointercancel', release);

    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(box); else window.addEventListener('resize', resize);
    resize();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (es[es.length - 1].isIntersecting) start(); else stop();
      }, { rootMargin: '80px' }).observe(box);
    } else start();
    langListeners.push(function () { if (!running) render(lastT, lastP); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { if (!running) render(lastT, lastP); });
  })();

  /* ───────── Início ───────── */
  var initial = 'pt';
  var stored = null;
  try { stored = localStorage.getItem('perseu-lang'); } catch (e) { stored = null; }
  if (stored === 'pt' || stored === 'en') initial = stored;
  else if (navigator.language && !/^pt\b/i.test(navigator.language)) initial = 'en';
  setLang(initial, false);
  route();
})();
