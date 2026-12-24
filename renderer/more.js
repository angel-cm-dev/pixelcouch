// More pages of the panel: card of a game, patches, pictures and clips, saves shared with the TV,
// achievements, playing with a friend and updates.
window.more = (() => {
  'use strict';
  const E = window.extras;
  const T = E.T;
  let x = null; // same tools as extras.js, plus player
  const back = (p) => { p.row('back', T('Volver', 'Back'), null, E.goBack); p.end(); };

  // ---------- Words ----------
  const GENRE = { Action: 'Acción', Sports: 'Deportes', 'Role-playing (RPG)': 'Rol (RPG)', Platform: 'Plataformas', Strategy: 'Estrategia', Racing: 'Carreras', Board: 'Tablero', Puzzle: 'Puzles', Shooter: 'Disparos', Fighting: 'Peleas', Adventure: 'Aventura', "Beat'em Up": 'Yo contra el barrio', Simulation: 'Simulación', Gambling: 'Apuestas', "Shoot'em Up": 'Naves', 'Sports with Animals': 'Deportes con animales', Educational: 'Educativo', 'Hunting and Fishing': 'Caza y pesca', Compilation: 'Recopilación', Various: 'Varios', Adult: 'Adultos', Quiz: 'Preguntas', Card: 'Cartas', 'Casual Game': 'Casual', 'Lightgun Shooter': 'Pistola', 'Music / Dancing': 'Música' };
  const genre = (g) => (window.i18n.lang === 'es' ? GENRE[g] || g : g);
  function playTime(s) {
    if (s < 60) return T('menos de 1 min', 'under 1 min');
    const m = Math.floor(s / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
  }

  // ---------- Card of a game ----------
  let onInfo = '';
  async function info(g, onBack) {
    const leave = onBack || (() => E.game(g));
    const p = E.page(T('Ficha del juego', 'About this game'), g.title, () => { onInfo = ''; leave(); });
    onInfo = g.id;
    const box = document.createElement('div');
    box.className = 'about';
    const src = x.coverSrc(g);
    if (src) { const i = document.createElement('img'); i.alt = ''; i.src = src; box.append(i); }
    const dl = document.createElement('dl');
    box.append(dl);
    p.add(box);
    const text = p.note('');
    text.hidden = true;
    const fact = (k, v) => { if (!v) return; const a = document.createElement('dt'); a.textContent = k; const b = document.createElement('dd'); b.textContent = v; dl.append(a, b); };
    const s = x.state.stats?.[g.id];
    fact(T('Jugado', 'Played'), s ? `${playTime(s.time)} · ${T(s.plays === 1 ? '1 vez' : `${s.plays} veces`, s.plays === 1 ? 'once' : `${s.plays} times`)}` : T('Todavía no', 'Not yet'));
    fact(T('Última vez', 'Last time'), s?.last ? x.timeAgo(s.last) : '');
    if (!E.kidsOn()) {
      p.row('text', T('Cambiar nombre', 'Change name'), null, () => rename(g, leave));
      p.row('image', T('Cambiar carátula', 'Change box art'), null, async () => { if (await cover(g)) info(x.gameById(g.id) || g, leave); });
      if (g.ownCover) p.row('restart', T('Volver a la carátula de antes', 'Use the previous box art'), null, async () => { await x.api.clearCover(g.id); await x.reload(); info(x.gameById(g.id) || g, leave); });
      p.row('patch', T('Aplicar un parche', 'Apply a patch'), 'IPS, UPS, BPS', () => patch(g));
    }
    back(p);
    const facts = (await x.api.infoAll([{ id: g.id, title: g.realTitle || g.title }]))?.[g.id];
    if (onInfo !== g.id || !facts) return;
    fact(T('Año', 'Year'), facts.year);
    fact(T('Género', 'Genre'), facts.genre && genre(facts.genre));
    fact(T('Jugadores', 'Players'), facts.players && (facts.players === '1' ? '1' : T(`1 a ${facts.players}`, `1 to ${facts.players}`)));
    fact(T('Creado por', 'Made by'), facts.maker);
    const d = await x.api.infoText(g.realTitle || g.title, window.i18n.lang);
    if (onInfo !== g.id || !d) return;
    text.hidden = false;
    text.textContent = `${d.text} (Wikipedia, CC BY-SA)`;
  }
  async function cover(g) {
    const r = await x.api.pickCover(g.id);
    if (!r) return false;
    if (!r.ok) { x.toast(T('Esa imagen no sirve o es muy grande', 'That image cannot be used or is too big'), 'error'); return false; }
    await x.reload();
    return true;
  }
  function rename(g, leave) {
    const input = E.ask(T('Cambiar nombre', 'Change name'), g.title, { max: 90, onBack: () => info(g, leave) }, async (name) => {
      const titles = { ...(x.state.config.titles || {}) };
      if (name && name !== g.realTitle) titles[g.id] = name; else delete titles[g.id];
      await x.setConfig({ titles });
      await x.reload();
      info(x.gameById(g.id) || g, leave);
    });
    input.value = g.title;
    input.select();
  }

  // ---------- Patches ----------
  const PATCH_ERROR = () => ({
    'other-game': T('Ese parche es para otra versión del juego', 'That patch is for another version of the game'),
    'not-a-patch': T('Ese archivo no es un parche', 'That file is not a patch'),
    damaged: T('El parche está dañado', 'The patch is damaged'),
    zip: T('No hay un juego dentro del .zip', 'There is no game inside the .zip'),
    'no-rom': T('No se encontró el juego', 'The game was not found'),
  });
  async function patch(g, file) {
    const r = await x.api.patchGame(g.path, file);
    if (!r) return;
    if (!r.ok) { x.toast(PATCH_ERROR()[r.reason] || PATCH_ERROR().damaged, 'error'); return; }
    x.toast(T(`Listo: se creó «${r.file}». El original quedó igual.`, `Done: “${r.file}” was created. The original is unchanged.`));
    E.close();
    await x.reload();
  }
  /** A patch was dropped on the window: which game is it for? */
  function patchFor(file) {
    const p = E.page(T('Aplicar un parche', 'Apply a patch'), T('¿Para qué juego es?', 'Which game is it for?'), E.close);
    p.note(T('Se crea una copia con el parche. El juego original no cambia.', 'A patched copy is created. The original game does not change.'));
    const first = x.state.visible[x.state.selected];
    for (const g of [first, ...x.state.games.filter((o) => o !== first)].filter(Boolean)) p.row(null, g.title, g.region, () => patch(g, file));
    back(p);
  }

  // ---------- Pictures and clips ----------
  async function gallery(focus) {
    const list = await x.api.mediaList();
    const p = E.page(T('Mis capturas', 'My captures'), T('Fotos y videos', 'Pictures and clips'), E.close, focus);
    E.wide();
    p.note(list.length ? T('Elige una para abrirla. Supr la manda a la papelera de Windows.', 'Choose one to open it. Del sends it to the Windows recycle bin.') : T('Aún no hay nada. Mientras juegas: F9 toma una foto y F10 graba un video.', 'Nothing here yet. While playing: F9 takes a picture and F10 records a clip.'));
    const grid = document.createElement('div');
    grid.className = 'media-grid';
    for (const m of list) {
      const b = document.createElement('button');
      const src = `app://media/${m.kind}/${encodeURIComponent(m.name)}`;
      const v = document.createElement(m.kind === 'video' ? 'video' : 'img');
      if (m.kind === 'video') { v.muted = true; v.preload = 'metadata'; } else { v.alt = ''; v.loading = 'lazy'; }
      v.src = src;
      const name = document.createElement('small');
      name.textContent = (m.kind === 'video' ? '▶ ' : '') + m.name.replace(/\.\w+$/, '');
      b.append(v, name);
      b.title = m.name;
      b.addEventListener('click', () => { x.sfx.play('select'); x.api.mediaOpen(m.kind, m.name); });
      const drop = async (e) => { e.preventDefault(); await x.api.mediaTrash(m.kind, m.name); x.toast(T('Enviado a la papelera de Windows', 'Sent to the Windows recycle bin')); gallery(); };
      b.addEventListener('contextmenu', drop);
      b.addEventListener('keydown', (e) => { if (e.key === 'Delete') { e.stopPropagation(); drop(e); } });
      grid.append(b);
    }
    if (list.length) p.add(grid);
    p.row('folder', T('Abrir la carpeta de fotos', 'Open the pictures folder'), null, () => x.api.mediaFolder('shot'));
    p.row('folder', T('Abrir la carpeta de videos', 'Open the clips folder'), null, () => x.api.mediaFolder('video'));
    back(p);
  }

  // ---------- Same saves on the TV ----------
  const SYNC_ERROR = () => ({
    code: T('El código no es correcto. Mira el que sale ahora en la TV.', 'The code is not right. Check the one on the TV now.'),
    address: T('Escribe la dirección y los 6 números como salen en la TV', 'Type the address and the 6 digits as shown on the TV'),
    old: T('Primero actualiza PixelCouch en la TV', 'Update PixelCouch on the TV first'),
    busy: T('La TV está jugando. Se intentará después.', 'The TV is playing. It will try again later.'),
    away: T('No se encontró la TV. Abre PixelCouch ahí y usa el mismo Wi-Fi.', 'The TV was not found. Open PixelCouch there and use the same Wi-Fi.'),
    tv: T('La TV no pudo terminar', 'The TV could not finish'),
  });
  async function tv(focus) {
    const s = await x.api.syncState();
    const p = E.page(T('Partidas', 'Saves'), T('Las mismas en PC y TV', 'The same on PC and TV'), E.close, focus);
    p.note(T('Empieza en la PC y sigue en la TV, o al revés. Gana la partida más nueva y la reemplazada va a la papelera.', 'Start on the PC and go on with the TV, or the other way round. The newest save wins and the replaced one goes to the trash.'));
    if (x.state.config.profile) { p.note(T('La TV comparte las partidas del primer perfil. Cambia a ese perfil para usarla.', 'The TV shares the saves of the first profile. Switch to it to use this.')); back(p); return; }
    if (s.on) {
      p.note(`${T('TV', 'TV')} ${s.address} · ${s.last ? x.timeAgo(s.last) : T('todavía sin usar', 'not used yet')}`);
      p.row('sync', T('Igualar ahora', 'Match now'), null, async () => { await syncNow(true); tv('now'); }, 'now');
      p.row('trash', T('Desconectar la TV', 'Disconnect the TV'), null, async () => { await x.api.syncOff(); tv(); });
    } else {
      p.note(T('En la TV abre PixelCouch → Ajustes → Compartir partidas con la PC. Escribe aquí lo que sale.', 'On the TV open PixelCouch → Settings → Share saves with the PC. Type here what it shows.'));
      p.row('plus', T('Conectar la TV', 'Connect the TV'), null, () => E.ask(T('Conectar la TV', 'Connect the TV'), T('Dirección (ejemplo 192.168.1.20:8080)', 'Address (for example 192.168.1.20:8080)'), { max: 40, onBack: () => tv() }, (address) => {
        E.ask(T('Conectar la TV', 'Connect the TV'), T('Código de 6 números', '6-digit code'), { max: 6, onBack: () => tv() }, async (code) => {
          const r = await x.api.syncPair(address, code);
          x.toast(r.ok ? T(`Listo: ${r.got} traídas y ${r.sent} enviadas`, `Done: ${r.got} received and ${r.sent} sent`) : SYNC_ERROR()[r.reason], r.ok ? '' : 'error');
          if (r.ok) x.saved();
          tv();
        });
      }));
    }
    back(p);
  }
  /** Quiet unless the player asked for it. */
  async function syncNow(loud = false, playing = '') {
    const r = await x.api.syncRun(playing);
    if (loud) x.toast(r.ok ? (r.got + r.sent ? T(`${r.got} traídas y ${r.sent} enviadas`, `${r.got} received and ${r.sent} sent`) : T('Ya estaban iguales', 'They already matched')) : SYNC_ERROR()[r.reason] || SYNC_ERROR().away, r.ok ? '' : 'error');
    if (r.ok && r.got) x.saved();
    return r;
  }

  // ---------- Achievements ----------
  async function goals(onBack) {
    const s = await x.api.retroState();
    const p = E.page(T('Logros', 'Achievements'), s.user || 'RetroAchievements', onBack || E.close);
    if (!s.user) {
      p.note(T('RetroAchievements.org es un sitio gratuito con logros para juegos clásicos. Entra con tu cuenta y se ganan al jugar. Tu contraseña se usa una vez y no se guarda.', 'RetroAchievements.org is a free site with achievements for classic games. Sign in and win them as you play. Your password is used once and not kept.'));
      p.row('trophy', T('Entrar con mi cuenta', 'Sign in'), null, () => E.ask('RetroAchievements', T('Tu usuario', 'Your user name'), { max: 60, onBack: () => goals(onBack) }, (user) => {
        E.ask('RetroAchievements', T('Tu contraseña', 'Your password'), { max: 200, secret: 'text', onBack: () => goals(onBack) }, async (password) => {
          const r = await x.api.retroLogin(user, password);
          x.toast(r.ok ? T(`Hola, ${r.user}`, `Hello, ${r.user}`) : r.reason === 'login' ? T('El usuario o la contraseña no son correctos', 'The user name or password is not right') : T('No se pudo entrar. Revisa tu internet.', 'Could not sign in. Check your internet.'), r.ok ? '' : 'error');
          if (r.ok) x.player.loadGoals();
          goals(onBack);
        });
      }));
      back(p);
      return;
    }
    const g = x.player.goals();
    if (g) {
      const won = g.list.filter((a) => a.won).length;
      p.note(g.list.length ? T(`${won} de ${g.list.length} conseguidos en este juego`, `${won} of ${g.list.length} won in this game`) : g.error ? T('No se pudieron cargar. Revisa tu internet.', 'They could not be loaded. Check your internet.') : T('Esta versión del juego no tiene logros en el sitio.', 'The site has no achievements for this version of the game.'));
      const steps = x.player.goalSteps();
      for (const a of [...g.list].sort((m, n) => Number(m.won) - Number(n.won))) {
        const b = p.row(a.won ? 'check' : 'trophy', a.title, steps[a.id] && !a.won ? steps[a.id].join(' / ') : a.points, () => {});
        const d = document.createElement('small');
        d.textContent = a.text;
        b.querySelector('span').append(d);
        b.classList.add('goal');
        b.classList.toggle('won', a.won);
      }
    } else p.note(T('Los logros aparecen al abrir un juego: pausa → Más → Logros.', 'Achievements show up inside a game: pause → More → Achievements.'));
    p.row('trash', T('Salir de mi cuenta', 'Sign out'), null, async () => { await x.api.retroLogout(); x.player.loadGoals(); goals(onBack); });
    back(p);
  }

  // ---------- Playing with a friend ----------
  const NET_ERROR = () => T('Ese código no sirve. Copia el texto completo, empieza con PC1-.', 'That code does not work. Copy the whole text, it starts with PC1-.');
  const NET_NOTE = () => T('El código lleva la dirección de internet de tu casa: dáselo solo a tu amigo.', 'The code contains the internet address of your home: give it only to your friend.');
  const FAILED = () => T('No se pudo conectar. Algunas redes no dejan unir dos PC directamente.', 'Could not connect. Some networks do not let two PCs join directly.');
  function codeBox(p, code) {
    const input = document.createElement('input');
    input.className = 'code-box';
    input.readOnly = true;
    input.value = code;
    input.setAttribute('aria-label', T('Código', 'Code'));
    p.add(input);
    p.row('copy', T('Copiar el código', 'Copy the code'), null, async () => { try { await navigator.clipboard.writeText(code); } catch { input.select(); document.execCommand('copy'); } x.toast(T('Copiado', 'Copied')); }, 'copy');
  }
  /** From the pause menu of a game. */
  async function invite(onBack) {
    if (window.netplay.role === 'host' && window.netplay.live) {
      const p = E.page(T('En línea', 'Online'), T('Tu amigo está jugando', 'Your friend is playing'), onBack);
      p.row('trash', T('Terminar', 'End'), null, () => { window.netplay.stop(); x.player.friendLeft(); onBack(); });
      back(p);
      return;
    }
    const wait = E.page(T('En línea', 'Online'), T('Preparando…', 'Getting ready…'), () => { window.netplay.stop(); onBack(); });
    back(wait);
    let code;
    try {
      code = await window.netplay.host(await x.player.live(), (what, data) => {
        if (what === 'buttons') x.player.friendButtons(data);
        else if (what === 'joined') { x.toast(T('Tu amigo ya está: es el jugador 2', 'Your friend is here: they are player 2')); E.close(); x.player.resume(); } else { x.player.friendLeft(); x.toast(what === 'failed' ? FAILED() : T('Tu amigo salió', 'Your friend left'), 'error'); }
      });
    } catch (err) { console.warn('online', err); window.netplay.stop(); x.toast(FAILED(), 'error'); onBack(); return; }
    const p = E.page(T('En línea · paso 1 de 2', 'Online · step 1 of 2'), T('Envía este código a tu amigo', 'Send this code to your friend'), () => { window.netplay.stop(); onBack(); }, 'copy');
    p.note(T('Tu amigo abre PixelCouch → Ajustes → Jugar en línea y lo pega. No necesita tener el juego.', 'Your friend opens PixelCouch → Settings → Play online and pastes it. They do not need the game.'));
    codeBox(p, code);
    p.note(NET_NOTE());
    p.row('next', T('Ya lo envié: escribir su respuesta', 'Sent: enter their answer'), null, () => E.ask(T('En línea · paso 2 de 2', 'Online · step 2 of 2'), T('Pega la respuesta de tu amigo', 'Paste the answer from your friend'), { max: 20000, onBack: () => { window.netplay.stop(); onBack(); } }, async (answer) => {
      try { await window.netplay.accept(answer); x.toast(T('Conectando…', 'Connecting…')); } catch { x.toast(NET_ERROR(), 'error'); }
    }));
    back(p);
  }
  /** From the settings: play in the game of a friend. */
  function join() {
    const home = () => { window.netplay.stop(); E.close(); };
    E.ask(T('Jugar en línea', 'Play online'), T('Pega el código que te envió tu amigo', 'Paste the code your friend sent you'), { max: 20000, onBack: home }, async (text) => {
      let code;
      try {
        code = await window.netplay.join(text, (what, data) => {
          if (what === 'media') guest.show(data);
          else if (what === 'joined') { E.close(); guest.start(); } else { guest.end(); x.toast(what === 'failed' ? FAILED() : T('Terminó la partida en línea', 'The online game ended'), 'error'); }
        });
      } catch { x.toast(NET_ERROR(), 'error'); return; }
      const p = E.page(T('Jugar en línea', 'Play online'), T('Envía esta respuesta a tu amigo', 'Send this answer to your friend'), home, 'copy');
      codeBox(p, code);
      p.note(T('En cuanto la pegue, el juego aparece aquí solo.', 'As soon as they paste it, the game shows up here.'));
      p.note(NET_NOTE());
      back(p);
    });
    E.addNote(T('Para invitar tú: abre un juego, pausa → Más → Jugar con un amigo.', 'To invite someone: open a game, pause → More → Play with a friend.'));
  }
  const guest = (() => {
    const box = document.querySelector('#guest');
    const video = box.querySelector('video');
    const PK = window.pixelKeys;
    const keys = new Set();
    let timer = null;
    let last = '';
    let sentAt = 0;
    const isOpen = () => !box.hidden;
    function tick() {
      const me = PK.clean(x.state.config.keys)[0];
      const gp = [...(navigator.getGamepads?.() || [])].find(Boolean);
      const labels = new Set(gp ? PK.pressed(gp) : []);
      const ids = PK.BUTTONS.filter((b, i) => (me.key[i] && keys.has(me.key[i].code)) || me.pad[i].some((l) => labels.has(l))).map((b) => b.id);
      const text = ids.join();
      if (text === last && performance.now() - sentAt < 250) return; // repeated now and then, in case one was lost
      last = text;
      sentAt = performance.now();
      window.netplay.press(ids);
    }
    function key(e) {
      if (!isOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keydown') { if (e.key === 'Escape') { leave(); return; } if (e.key === 'F11') { x.api.toggleFullscreen(); return; } keys.add(e.keyCode); } else keys.delete(e.keyCode);
      tick();
    }
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    window.addEventListener('blur', () => keys.clear());
    const leave = () => { window.netplay.stop(); end(); };
    function end() { clearInterval(timer); keys.clear(); video.srcObject = null; if (isOpen()) { box.hidden = true; window.music.here(true); } }
    box.querySelector('button').addEventListener('click', leave);
    return {
      isOpen, end,
      show(stream) { video.srcObject = stream; },
      start() { box.hidden = false; document.activeElement?.blur(); window.music.here(false); video.play().catch(() => {}); clearInterval(timer); timer = setInterval(tick, 8); },
    };
  })();

  // ---------- More options while playing ----------
  function inGame(g) {
    const again = () => inGame(g);
    const p = E.page(T('Más', 'More'), g.title, E.close);
    const act = (icon, name, key, run) => p.row(icon, name, key, () => { E.close(); x.player.resume(); run(); });
    if (x.player.canUndo()) act('undo', x.player.canUndo() === 'load' ? T('Deshacer la carga', 'Undo the load') : T('Deshacer el guardado', 'Undo the save'), 'F3', () => x.player.undo());
    p.row('flag', T('Retos', 'Challenges'), null, () => window.plus.runs(g, again));
    p.row('clock', T('Línea de tiempo', 'Timeline'), null, () => window.desk.timeline(g, again));
    act('clock', T('Cámara lenta', 'Slow motion'), 'F2', () => x.player.slow());
    act('step', T('Cuadro por cuadro', 'Frame by frame'), 'F7', () => x.player.step());
    act('mini', T('Ventana pequeña', 'Small window'), 'F6', () => x.player.mini());
    if (!E.kidsOn()) p.row('bars', T('Imagen, sonido y velocidad', 'Picture, sound and speed'), null, () => window.desk.playPage(g, again));
    if (!E.kidsOn()) p.row('bolt', T('Botones combinados', 'Combined buttons'), window.desk.macros(g.id).length || null, () => window.desk.macroList(g, again));
    p.row('image', T('Tomar una foto', 'Take a picture'), 'F9', () => x.player.shot());
    p.row('video', x.player.recording() ? T('Terminar el video', 'End the clip') : T('Grabar un video', 'Record a clip'), 'F10', () => { E.close(); x.player.resume(); x.player.clip(); });
    if (!E.kidsOn()) {
      p.row('stack', T('Fotos y videos', 'Pictures and clips'), null, () => gallery());
      p.row('trophy', T('Logros', 'Achievements'), null, () => goals(again));
      p.row('kids', T('Jugar con un amigo', 'Play with a friend'), window.netplay.live ? '●' : null, () => invite(again));
    }
    back(p);
  }

  // ---------- Updates ----------
  async function update() {
    const r = await x.api.checkUpdate();
    if (r.next) return; // the banner shows it
    x.toast(r.error ? T('No se pudo revisar. Prueba más tarde.', 'Could not check. Try later.') : T(`Tienes la última versión (${r.version})`, `You have the latest version (${r.version})`), r.error ? 'error' : '');
  }

  return { init(tools) { x = tools; }, info, cover, rename, patchFor, gallery, tv, syncNow, goals, invite, join, inGame, update, playTime, genre, guestOpen: () => guest.isOpen() };
})();
