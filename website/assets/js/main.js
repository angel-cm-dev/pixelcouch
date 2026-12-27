// PixelCouch website: language switch, GitHub stats, starfield, scroll reveals and small interactions.
(() => {
  'use strict';
  document.documentElement.classList.remove('no-js');
  const REPO = 'angel-cm-dev/pixelcouch';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // ---------- Language (English is in the HTML; Spanish lives here) ----------
  const ES = {
    "alt.game-page": "Ficha de un juego con sus partidas, retos y notas",
    "u1.k": "Actualizaciones",
    "u1.t": "Las versiones nuevas llegan a tu sofá.",
    "u1.d": "PixelCouch te avisa cuando hay una versión nueva, te muestra qué trae y la instala por ti.",
    "u1.1": "Ahora, más tarde o saltarla: tú eliges",
    "u1.2": "Sigue jugando mientras se descarga",
    "u1.3": "Primero guarda tu partida, y todo se queda como está",
    "alt.u1": "Ventana de actualización con el sofá, la tele y la descarga",
    "v1.1": "Entra directo a la partida que quieras",
    "v1.2": "Ábrela con la tecla I, con Select o con clic derecho",
    "v1.k": "Ficha del juego",
    "v1.t": "Todo sobre un juego, en un solo lugar.",
    "v1.d": "Tiempo jugado, partidas con su imagen, retos, notas, fotos y videos.",
    "alt.controller-mode": "El diseño nuevo en modo mando",
    "v2.1": "Los juegos van parejos, también en pantallas de 120 Hz",
    "v2.2": "Sin lentitud con muchos enemigos en los juegos hechos sobre Super Mario World",
    "v2.3": "Teclas sin cruzar: A es A, X es X, Z es B y S es Y",
    "v2.k": "Diseño nuevo",
    "v2.t": "Más limpio de ver, más fluido al jugar.",
    "v2.d": "La biblioteca, la pausa, los ajustes y los seis temas se dibujaron de nuevo.",
    "s.game-page": "Ficha del juego",
    "alt.today": "Juegos sugeridos con el motivo de cada uno",
    "p1.1": "Qué seguir y qué dejaste a medias",
    "p1.2": "Juegos que nunca abriste",
    "p1.3": "Una guía de tres pasos para el primer día",
    "p1.k": "Para jugar hoy",
    "p1.t": "Dile cuánto tiempo tienes.",
    "p1.d": "Un ratito, una hora o toda la tarde. PixelCouch mira tu biblioteca y te sugiere hasta seis juegos.",
    "alt.challenges": "Retos de un juego con el mejor tiempo de cada uno",
    "p2.1": "Con o sin rebobinar y cámara lenta",
    "p2.2": "Guarda claves, pistas y mapas en las notas de cada juego",
    "p2.3": "Léelas en la pausa, sin salir del juego",
    "p2.k": "Retos y notas",
    "p2.t": "Mejora tu propio tiempo.",
    "p2.d": "Crea un reto desde cualquier punto de un juego y termínalo con F4. Tu partida normal no cambia.",
    "more.title": "Juega a tu manera.",
    "frame.alt": "Un juego dentro de un marco",
    "frame.label": "Marco",
    "frame.tv": "TV de madera",
    "frame.arcade": "Arcade",
    "alt.timeline": "Línea de tiempo de un juego con la imagen de cada momento",
    "n1.1": "Deshaz con F3 un guardado o una carga por error",
    "n1.2": "8 ranuras por juego y autoguardado al salir",
    "n1.3": "Mantén un botón para rebobinar",
    "n1.k": "Línea de tiempo",
    "n1.t": "Vuelve a cualquier momento.",
    "n1.d": "PixelCouch guarda un momento cada pocos minutos mientras juegas. Elige la imagen que reconozcas y sigue desde ahí.",
    "n2.1": "Cámara lenta y cuadro por cuadro para las partes difíciles",
    "n2.2": "Botones combinados: una tecla hace todo el movimiento",
    "n2.3": "Ventana pequeña siempre visible",
    "n2.k": "Imagen y velocidad",
    "n2.t": "Cada juego, a tu manera.",
    "n2.d": "Ajusta volumen, velocidad, color y marco para todos los juegos o solo para uno.",
    "alt.stats": "Estadísticas con tiempo por semana y juegos más jugados",
    "n3.1": "Filtros por género, año, jugadores y estado",
    "n3.2": "Varias carpetas que se actualizan solas",
    "n3.3": "Encuentra archivos repetidos y dañados",
    "n3.k": "Biblioteca",
    "n3.t": "Tu colección, en orden.",
    "n3.d": "Marca juegos como pendientes, jugando o terminados, ponles estrellas y mira en qué se fueron tus horas.",
    "alt.profiles": "Elegir quién juega",
    "n4.1": "Copia diaria en tu carpeta de OneDrive, Google Drive o Dropbox",
    "n4.2": "Modo niños con juegos permitidos, tiempo diario y PIN",
    "n4.3": "Letra más grande y alto contraste",
    "n4.k": "Perfiles y copias",
    "n4.t": "Una PC, las partidas de todos.",
    "n4.d": "Cada persona tiene sus partidas, favoritos y colecciones. Nadie borra lo de nadie.",
    "f1.t": "Toda tu colección",
    "f1.d": "Elige tus carpetas y aparece cada juego con su título limpio, incluso los archivos sin extensión.",
    "f2.t": "Carátulas automáticas",
    "f2.d": "Un clic busca y descarga las carátulas. Los hacks usan la del juego original.",
    "f3.t": "Tus partidas de antes sirven",
    "f3.d": "Las partidas clásicas de Snes9x se importan la primera vez que abres cada juego.",
    "f4.t": "Fotos y videos",
    "f4.d": "F9 toma una foto y F10 graba un video con sonido. Todo queda en una galería.",
    "f5.t": "Juega con un amigo (beta)",
    "f5.d": "Envía un código y jueguen juntos por internet. Tu amigo no necesita tener el juego.",
    "f6.t": "Logros (beta)",
    "f6.d": "Conecta tu cuenta de RetroAchievements y gánalos mientras juegas.",
    "f7.t": "Traducciones y hacks",
    "f7.d": "Aplica parches IPS, UPS y BPS a una copia. El archivo original nunca cambia.",
    "f8.t": "Trucos por juego",
    "f8.d": "Guarda una lista de códigos por juego y actívalos cuando quieras.",
    "f9.t": "Todo con el mando",
    "f9.d": "Pulsa cualquier botón y toda la app se convierte en un menú para pantalla grande.",
    "key.Space": "Espacio",
    "key.Backspace": "Retroceso",
    "k.F2": "Cámara lenta",
    "k.F3": "Deshacer guardar o cargar",
    "k.F4": "Terminar un reto",
    "k.F5": "Guardado y carga rápida",
    "k.F6": "Ventana pequeña",
    "k.F7": "Cuadro por cuadro",
    "k.F9": "Foto",
    "k.F10": "Video con sonido",
    "k.Space": "Avance rápido (mantener)",
    "k.Backspace": "Rebobinar (mantener)",
    "k.Esc": "Menú de pausa",
    "k.F11": "Pantalla completa",
    "th.galaxia": "Galaxia",
    "th.neon": "Neón",
    "th.arcade": "Arcade",
    "th.portatil": "Portátil",
    "th.medianoche": "Medianoche",
    "th.consola": "Consola",
    "m0": "Carátulas",
    "m1": "Línea de tiempo",
    "m2": "Rebobinar",
    "m3": "Cámara lenta",
    "m4": "Perfiles",
    "m5": "Modo mando",
    "m6": "Estadísticas",
    "m7": "Marcos",
    "m8": "Copias automáticas",
    "m9": "Código abierto",
    "q1": "¿PixelCouch incluye juegos?",
    "a1": "No. PixelCouch no incluye juegos ni los descarga. Usa copias de juegos que tengas.",
    "q2": "¿Funcionan mis partidas de Snes9x?",
    "a2": "Sí. La primera vez que abres un juego, PixelCouch importa la partida .srm clásica.",
    "q3": "¿Necesita internet?",
    "a3": "Para jugar, no. Se conecta para carátulas, información de los juegos, logros, jugar en línea y buscar versiones nuevas.",
    "q4": "Windows dice que no reconoce el instalador.",
    "a4": "El instalador aún no está firmado. Pulsa «Más información» y luego «Ejecutar de todas formas». Todo el código está en GitHub.",
    "q5": "Ya tengo una versión anterior. ¿Pierdo algo?",
    "a5": "No. Instala la nueva encima. Tus partidas y ajustes se quedan donde están.",
    "q6": "¿Es un proyecto oficial de Snes9x?",
    "a6": "No. Es una interfaz independiente. El mérito de la emulación es del equipo de Snes9x.",
    "s.controller-mode": "Modo mando",
    "s.menu": "Clic derecho",
    "s.list": "Vista de lista",
    "s.pause-menu": "Menú de pausa",
    "s.save-slots": "Ranuras",
    "s.settings": "Tema claro",
    "nav.new": "Novedades",
    "nav.features": "Funciones",
    "nav.screens": "Capturas",
    "nav.faq": "Preguntas",
    "hero.pill": "Mira las novedades",
    "hero.title1": "Tu biblioteca de SNES,",
    "hero.title2": "lista para el sofá.",
    "hero.lead": "PixelCouch convierte una carpeta de juegos en una biblioteca que da gusto abrir: carátulas, partidas a las que puedes volver y un menú hecho para tu mando. Con el motor de Snes9x.",
    "hero.download": "Descargar para Windows",
    "hero.github": "Ver en GitHub",
    "hero.meta": "Gratis y de código abierto · Windows 10 y 11 · unos 95 MB",
    "alt.library": "Biblioteca de PixelCouch con carátulas y el panel de seguir jugando",
    "new.title": "Lo nuevo de la 1.9",
    "feat.title": "Y todo lo que rodea al juego.",
    "shots.title": "Míralo por dentro.",
    "shots.note": "Las capturas usan la biblioteca de demostración con juegos ficticios. PixelCouch no incluye juegos.",
    "couch.title": "Toma un mando. No hace falta más.",
    "couch.l1": "Mandos Xbox, PlayStation, 8BitDo y USB genéricos",
    "couch.l2": "Select + Start abre el menú de pausa",
    "couch.l3": "Mantén RT o LT para avanzar o rebobinar",
    "couch.l4": "Cambia cualquier botón, para dos jugadores y por juego",
    "couch.l5": "Vibración que sigue golpes y explosiones",
    "keys.title": "O quédate en el teclado.",
    "themes.title": "Seis temas. Prueba uno en esta página.",
    "stat.slots": "ranuras por juego",
    "stat.themes": "temas",
    "stat.langs": "idiomas",
    "stat.trackers": "rastreadores o anuncios",
    "faq.title": "Buenas preguntas.",
    "final.title": "¿Listo para jugar?",
    "final.text": "Descarga PixelCouch gratis o dale una estrella en GitHub para que más gente lo encuentre.",
    "final.star": "Estrella en GitHub",
    "footer.changes": "Cambios",
    "footer.issues": "Reportar un problema",
    "footer.legal": "SNES y Super Nintendo son marcas de Nintendo. PixelCouch no está afiliado a Nintendo ni al equipo de Snes9x.",
    "skip": "Ir al contenido",
    "close": "Cerrar",
    "shots.zoom": "Ampliar captura",
    "alt.pad": "Qué hace cada botón del mando",
    "themes.label": "Temas",
    "title": "PixelCouch — el lanzador de Snes9x para el sofá",
    "desc": "PixelCouch convierte tu carpeta de SNES en una biblioteca preciosa: carátulas, línea de tiempo de partidas, rebobinado, perfiles y modo mando. Gratis y de código abierto.",
  };
  const EN = { title: document.title, desc: $('meta[name="description"]').content };
  // Where each text goes: the element itself, its alternative text or its label.
  const TEXTS = [['i18n', 'textContent'], ['i18nAlt', 'alt'], ['i18nLabel', 'ariaLabel']];
  const attr = (k) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}]`;
  const each = (fn) => TEXTS.forEach(([k, prop]) => $$(attr(k)).forEach((el) => fn(el, prop, el.dataset[k])));
  each((el, prop, key) => { EN[key + '|' + prop] = el[prop]; });

  let lang = 'en';
  function setLang(next) {
    lang = next;
    document.documentElement.lang = lang;
    each((el, prop, key) => { const v = lang === 'es' ? ES[key] : EN[key + '|' + prop]; if (v !== undefined) el[prop] = v; });
    document.title = lang === 'es' ? ES.title : EN.title;
    $('meta[name="description"]').content = lang === 'es' ? ES.desc : EN.desc;
    $$('[data-src-es]').forEach((img) => { const src = img.dataset[lang === 'es' ? 'srcEs' : 'srcEn']; if (img.getAttribute('src') !== src) img.src = src; });
    $('#lang').textContent = lang === 'es' ? 'EN' : 'ES';
    showTab($('.tab.active'));
  }

  // ---------- Screenshots ----------
  const showcase = $('#showcase-img');
  const tabs = $$('.tab');
  function showTab(tab) {
    tabs.forEach((el) => { el.classList.toggle('active', el === tab); el.setAttribute('aria-pressed', String(el === tab)); });
    showcase.alt = tab.textContent;
    const src = `assets/img/shots/${tab.dataset.shot}.${lang}.webp`;
    if (showcase.getAttribute('src') === src) return;
    showcase.classList.add('swap');
    const next = new Image();
    next.onload = next.onerror = () => { if (!tab.classList.contains('active')) return; showcase.src = src; requestAnimationFrame(() => showcase.classList.remove('swap')); };
    next.src = src;
  }
  tabs.forEach((el) => el.addEventListener('click', () => showTab(el)));

  // ---------- Frames and themes to try ----------
  const press = (list, on) => list.forEach((b) => b.setAttribute('aria-pressed', String(b === on)));
  const frames = $$('[data-frame]');
  frames.forEach((b) => b.addEventListener('click', () => { press(frames, b); $('#frame-img').src = `assets/img/shots/frame-${b.dataset.frame}.webp`; }));
  const themes = $$('[data-set-theme]');
  themes.forEach((b) => b.addEventListener('click', () => {
    press(themes, b);
    document.documentElement.dataset.theme = b.dataset.setTheme;
    starColor = getComputedStyle(document.documentElement).getPropertyValue('--star').trim();
    if (reduceMotion) draw();
  }));

  const initial = store.get('lang') || ((navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en');
  if (initial === 'es') setLang('es');
  $('#lang').addEventListener('click', () => { setLang(lang === 'es' ? 'en' : 'es'); store.set('lang', lang); });

  // ---------- GitHub: stars and latest version (cached for 1 hour) ----------
  async function github() {
    const cached = store.get('gh');
    if (cached && Date.now() - cached.t < 3600e3) return cached;
    const get = (url) => fetch(url, { headers: { Accept: 'application/vnd.github+json' } }).then((r) => (r.ok ? r.json() : null));
    const [repo, rel] = await Promise.all([get(`https://api.github.com/repos/${REPO}`), get(`https://api.github.com/repos/${REPO}/releases/latest`)]);
    const data = { t: Date.now(), stars: repo ? repo.stargazers_count : null, version: rel ? rel.tag_name : null };
    if (repo) store.set('gh', data);
    return data;
  }
  github().then(({ stars, version }) => {
    if (typeof stars === 'number' && stars > 0) $$('[data-stars]').forEach((el) => { el.textContent = `★ ${stars >= 1000 ? (stars / 1000).toFixed(1) + 'k' : stars}`; });
    if (version) $$('[data-version]').forEach((el) => { el.textContent = version; });
  }).catch(() => {});

  // ---------- Navigation background on scroll ----------
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ---------- Scroll reveal + counters ----------
  const counters = new Set($$('[data-count]'));
  function countUp(el) {
    const target = Number(el.dataset.count);
    if (reduceMotion || target === 0) { el.textContent = target; return; }
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / 1200);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      $$('[data-count]', e.target).concat(counters.has(e.target) ? [e.target] : []).forEach((c) => {
        if (counters.delete(c)) countUp(c);
      });
      io.unobserve(e.target);
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach((el) => io.observe(el));

  // ---------- Feature cards: cursor spotlight ----------
  $$('.feature').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  // ---------- Hero screenshot: 3D tilt ----------
  const tilt = $('#tilt');
  const win = tilt && $('.window', tilt);
  if (win && !reduceMotion && matchMedia('(pointer: fine)').matches) {
    tilt.addEventListener('pointermove', (e) => {
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      win.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 10}deg)`;
    });
    tilt.addEventListener('pointerleave', () => { win.style.transform = ''; });
  }

  // ---------- Enlarged screenshot ----------
  const lb = $('#lightbox');
  $('#zoom').addEventListener('click', () => { const img = $('img', lb); img.src = showcase.src; img.alt = showcase.alt; lb.showModal(); });
  lb.addEventListener('click', () => lb.close());

  // ---------- Footer year ----------
  $('#year').textContent = new Date().getFullYear();

  // ---------- Pixel starfield ----------
  const canvas = $('#stars');
  const ctx = canvas.getContext('2d');
  let w, h, stars;
  let starColor = '255,255,255';
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.width = innerWidth * dpr;
    h = canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + 'px';
    canvas.style.height = innerHeight + 'px';
    stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 7000) }, () => ({
      x: Math.random() * w, y: Math.random() * h, z: Math.random() * 0.8 + 0.2,
      s: (Math.random() < 0.15 ? 3 : Math.random() < 0.5 ? 2 : 1) * dpr, t: Math.random() * 6.28,
    }));
  }
  resize();
  addEventListener('resize', () => { resize(); if (reduceMotion) draw(); });
  let lastScroll = scrollY;
  function draw() {
    const dy = (scrollY - lastScroll) * 0.25;
    lastScroll = scrollY;
    ctx.clearRect(0, 0, w, h);
    for (const st of stars) {
      st.t += 0.02;
      st.y -= 0.15 * st.z + dy * st.z; // drift up, with parallax when scrolling
      if (st.y < -4) { st.y = h + 4; st.x = Math.random() * w; }
      if (st.y > h + 4) { st.y = -4; st.x = Math.random() * w; }
      ctx.fillStyle = `rgba(${starColor},${(0.25 + Math.sin(st.t) * 0.2) * st.z + 0.1})`;
      ctx.fillRect(st.x | 0, st.y | 0, st.s, st.s);
    }
    if (!reduceMotion && !document.hidden) requestAnimationFrame(draw);
  }
  if (reduceMotion) draw(); else { requestAnimationFrame(draw); document.addEventListener('visibilitychange', () => { if (!document.hidden) requestAnimationFrame(draw); }); }
})();
