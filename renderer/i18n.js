// Translations. English and Spanish, auto-detected from the system language.
// HTML uses data-i18n="key" (text), data-i18n-title, data-i18n-placeholder and data-i18n-aria.
window.i18n = (() => {
  const dict = {
    en: {
      'welcome.title': 'Welcome to <span class="brand">PixelCouch</span>',
      'welcome.text': 'Pick the folder where you keep your games and they will all show up here, ready to play.',
      'welcome.pick': 'Choose game folder',
      'welcome.formats': 'Formats: .sfc .smc .fig .swc .bs .zip .jma',
      'nav.sections': 'Sections', 'nav.all': 'All', 'nav.fav': 'Favorites', 'nav.recent': 'Recent', 'nav.settings': 'Settings',
      'mode.label': 'Mode', 'mode.pc': 'PC', 'mode.pad': 'Controller',
      'mode.pcTitle': 'PC mode: mouse and keyboard', 'mode.padTitle': 'Controller mode: big screen, play from the couch',
      'search.placeholder': 'Search games…', 'search.aria': 'Search games',
      'top.rescan': 'Scan the folder again', 'top.covers': 'Download box art', 'top.folder': 'Change game folder', 'top.folderName': 'Folder',
      'hero.aria': 'Continue playing', 'hero.label': 'Continue playing', 'hero.continue': 'Continue', 'hero.restart': 'From the start',
      'hero.leftAt': 'You left off {when}', 'hero.recent': 'Played recently',
      'covers.ask': '{n} games have no box art. Download it automatically?', 'covers.go': 'Download box art', 'covers.hide': 'Hide',
      'covers.searching': 'Looking for box art…', 'covers.index': 'Downloading the box art list…',
      'covers.progress': 'Downloading box art… {done} of {total} ({found} found)',
      'covers.network': 'Could not reach the box art server. Check your internet connection.', 'covers.busy': 'Already looking for box art',
      'covers.done': '🖼️ {found} new covers ({missing} not found)', 'covers.none': 'All your games already have box art',
      'filters.kind': 'Type', 'filters.all': 'All', 'filters.orig': 'Originals', 'filters.hack': 'Hacks',
      'filters.region': 'Region', 'filters.folder': 'Folder', 'filters.any': 'Any', 'filters.clear': 'Clear filters',
      'emu.missing': "Can't find <b>snes9x.exe</b>. Tell me where it is so I can open games.", 'emu.find': 'Find snes9x.exe',
      'view.all': 'All games', 'view.fav': 'Favorites', 'view.recent': 'Recently played',
      'count.games': '{n} games', 'count.game': '1 game', 'count.results': '{n} results for “{q}”', 'count.result': '1 result for “{q}”',
      'grid.aria': 'Games', 'card.fav': 'Favorite (F)', 'card.favAria': 'Mark {t} as favorite', 'card.play': 'Play (Enter)', 'card.playAria': 'Play {t}',
      'empty.noMatch': 'Nothing matches', 'empty.noMatchText': 'Try another word or clear the filters.', 'empty.clearAll': 'Clear search and filters',
      'empty.noFav': 'No favorites yet', 'empty.noFavText': 'Click a game\'s star, press F or the Y button on your controller.',
      'empty.noRecent': "You haven't played anything yet", 'empty.noRecentText': 'Games you open will show up here.',
      'empty.noGames': 'No games found in this folder', 'empty.noGamesText': 'Make sure your ROMs (.sfc, .smc, .zip…) are in the chosen folder or its subfolders.',
      'empty.otherFolder': 'Choose another folder',
      'hint.search': 'search', 'hint.move': 'move', 'hint.play': 'play', 'hint.fav': 'favorite', 'hint.continue': 'continue',
      'hint.back': 'back', 'hint.section': 'section', 'hint.settings': 'settings',
      'settings.title': 'Settings', 'settings.close': 'Close', 'settings.folder': 'Game folder', 'settings.change': 'Change', 'settings.notSet': 'Not set',
      'settings.mode': 'Mode', 'settings.modePc': '🖥️ PC (mouse & keyboard)', 'settings.modePad': '🎮 Controller (big screen)',
      'settings.where': 'Where to play', 'settings.inside': 'Inside PixelCouch', 'settings.classic': 'Classic Snes9x',
      'settings.emu': 'Classic emulator (snes9x.exe)', 'settings.notFound': 'Not found',
      'settings.sounds': 'Interface sounds', 'settings.fullscreen': 'Start games in fullscreen', 'settings.hideMenu': 'Hide the classic Snes9x menu',
      'settings.theme': 'Theme', 'settings.lang': 'Language', 'settings.langAuto': 'Automatic',
      'theme.galaxia': 'Galaxy', 'theme.neon': 'Neon', 'theme.consola': 'Console',
      'player.aria': 'Playing', 'player.back': 'Back to library', 'player.library': 'Library',
      'player.save': 'Save game (F5 = quick)', 'player.load': 'Load game (F8 = quick)', 'player.fs': 'Fullscreen (F11)', 'player.pause': 'Pause',
      'speed.ff': 'Fast forward', 'speed.rw': 'Rewinding',
      'pause.label': 'Paused', 'pause.aria': 'Pause menu', 'pause.resume': 'Resume', 'pause.save': 'Save game', 'pause.load': 'Load game',
      'pause.restart': 'Restart game', 'pause.controls': 'Change controls', 'pause.exit': 'Back to library',
      'keys.keyboard': 'Keyboard', 'keys.pad': 'Controller', 'keys.aria': 'Controls', 'keys.dpad': 'D-pad',
      'keys.ff': '⏩ Fast forward', 'keys.rw': '⏪ Rewind', 'keys.quick': '💾 Quick save / load', 'keys.space': 'Space', 'keys.backspace': 'Backspace',
      'keys.gameButtons': 'Game buttons', 'keys.likePad': 'just like your controller', 'keys.pause': '⏸ Pause', 'keys.hold': 'hold',
      'keys.menus': 'In menus', 'keys.choose': 'choose', 'keys.back': 'back',
      'slots.save': 'Save game', 'slots.load': 'Load game', 'slots.saveTitle': 'Choose where to save', 'slots.loadTitle': 'Choose a save to load',
      'slots.auto': 'Autosave', 'slots.slot': 'Slot {n}', 'slots.empty': 'Empty', 'slots.back': 'Back',
      'launch.label': 'Starting',
      'toast.found': '{n} games found', 'toast.noneFound': 'No games found in that folder',
      'toast.favOn': '★ {t} added to favorites', 'toast.favOff': '{t} removed from favorites',
      'toast.needEmu': 'First tell me where snes9x.exe is', 'toast.emuReady': 'Emulator ready ✔',
      'toast.errNoEmu': "Can't find snes9x.exe. Check Settings.", 'toast.errNoRom': "That file is no longer in the folder. Scan the games again.",
      'toast.errSpawn': 'Snes9x could not start: {m}', 'toast.errGeneric': 'Could not open the game.',
      'toast.modePad': '🎮 Controller mode: use your controller for everything', 'toast.modePc': '🖥️ PC mode: mouse and keyboard',
      'toast.padConnected': '🎮 Controller connected. Press any button to switch to Controller mode',
      'toast.slow': 'The game is taking too long to start. Try Classic Snes9x mode (Settings).', 'toast.openFail': 'Could not open the game: {m}',
      'toast.imported': '💾 Imported your save from classic Snes9x',
      'toast.saved': '💾 Saved to slot {n}', 'toast.saveFail': 'Could not save the game', 'toast.saveNow': "This game can't be saved right now",
      'toast.slotEmpty': 'That slot is empty', 'toast.autoLoaded': '⏪ Autosave loaded', 'toast.slotLoaded': '⏪ Slot {n} loaded', 'toast.loadFail': 'Could not load the game',
      'toast.restarted': 'Game restarted',
      'time.now': 'just now', 'time.min': '{n} min ago', 'time.hour': '{n} h ago', 'time.yesterday': 'yesterday', 'time.days': '{n} days ago',
    },
    es: {
      'welcome.title': 'Bienvenido a <span class="brand">PixelCouch</span>',
      'welcome.text': 'Elige la carpeta donde guardas tus juegos y los verás todos aquí, listos para jugar.',
      'welcome.pick': 'Elegir carpeta de juegos',
      'welcome.formats': 'Formatos: .sfc .smc .fig .swc .bs .zip .jma',
      'nav.sections': 'Secciones', 'nav.all': 'Todos', 'nav.fav': 'Favoritos', 'nav.recent': 'Recientes', 'nav.settings': 'Ajustes',
      'mode.label': 'Modo', 'mode.pc': 'PC', 'mode.pad': 'Mando',
      'mode.pcTitle': 'Modo PC: ratón y teclado', 'mode.padTitle': 'Modo Mando: pantalla grande para jugar desde el sofá',
      'search.placeholder': 'Buscar juego…', 'search.aria': 'Buscar juego',
      'top.rescan': 'Volver a buscar ROMs en la carpeta', 'top.covers': 'Descargar portadas', 'top.folder': 'Cambiar carpeta de juegos', 'top.folderName': 'Carpeta',
      'hero.aria': 'Seguir jugando', 'hero.label': 'Seguir jugando', 'hero.continue': 'Continuar', 'hero.restart': 'Desde el inicio',
      'hero.leftAt': 'Lo dejaste {when}', 'hero.recent': 'Jugado recientemente',
      'covers.ask': '{n} juegos no tienen portada. ¿Las descargo automáticamente?', 'covers.go': 'Descargar portadas', 'covers.hide': 'Ocultar',
      'covers.searching': 'Buscando portadas…', 'covers.index': 'Descargando la lista de portadas…',
      'covers.progress': 'Descargando portadas… {done} de {total} ({found} encontradas)',
      'covers.network': 'No pude conectar con el servidor de portadas. Revisa tu internet.', 'covers.busy': 'Ya estoy buscando portadas',
      'covers.done': '🖼️ {found} portadas nuevas ({missing} sin encontrar)', 'covers.none': 'Todos tus juegos ya tienen portada',
      'filters.kind': 'Tipo', 'filters.all': 'Todos', 'filters.orig': 'Originales', 'filters.hack': 'Hacks',
      'filters.region': 'Región', 'filters.folder': 'Carpeta', 'filters.any': 'Todas', 'filters.clear': 'Quitar filtros',
      'emu.missing': 'No encuentro <b>snes9x.exe</b>. Indícame dónde está para poder abrir los juegos.', 'emu.find': 'Buscar snes9x.exe',
      'view.all': 'Todos los juegos', 'view.fav': 'Favoritos', 'view.recent': 'Jugados recientemente',
      'count.games': '{n} juegos', 'count.game': '1 juego', 'count.results': '{n} resultados para “{q}”', 'count.result': '1 resultado para “{q}”',
      'grid.aria': 'Juegos', 'card.fav': 'Favorito (F)', 'card.favAria': 'Marcar {t} como favorito', 'card.play': 'Jugar (Enter)', 'card.playAria': 'Jugar {t}',
      'empty.noMatch': 'Nada coincide', 'empty.noMatchText': 'Prueba con otra palabra o quita los filtros.', 'empty.clearAll': 'Borrar búsqueda y filtros',
      'empty.noFav': 'Aún no tienes favoritos', 'empty.noFavText': 'Pulsa la estrella de un juego, la tecla F o el botón Y del mando.',
      'empty.noRecent': 'Todavía no has jugado nada', 'empty.noRecentText': 'Los juegos que abras aparecerán aquí.',
      'empty.noGames': 'No encontré juegos en esta carpeta', 'empty.noGamesText': 'Asegúrate de que tus ROMs (.sfc, .smc, .zip…) estén en la carpeta elegida o en sus subcarpetas.',
      'empty.otherFolder': 'Elegir otra carpeta',
      'hint.search': 'buscar', 'hint.move': 'moverse', 'hint.play': 'jugar', 'hint.fav': 'favorito', 'hint.continue': 'continuar',
      'hint.back': 'atrás', 'hint.section': 'sección', 'hint.settings': 'ajustes',
      'settings.title': 'Ajustes', 'settings.close': 'Cerrar', 'settings.folder': 'Carpeta de juegos', 'settings.change': 'Cambiar', 'settings.notSet': 'Sin elegir',
      'settings.mode': 'Modo', 'settings.modePc': '🖥️ PC (ratón y teclado)', 'settings.modePad': '🎮 Mando (pantalla grande)',
      'settings.where': 'Dónde jugar', 'settings.inside': 'Dentro de PixelCouch', 'settings.classic': 'Snes9x clásico',
      'settings.emu': 'Emulador clásico (snes9x.exe)', 'settings.notFound': 'No encontrado',
      'settings.sounds': 'Sonidos de la interfaz', 'settings.fullscreen': 'Empezar los juegos en pantalla completa', 'settings.hideMenu': 'Ocultar el menú de Snes9x clásico',
      'settings.theme': 'Tema', 'settings.lang': 'Idioma', 'settings.langAuto': 'Automático',
      'theme.galaxia': 'Galaxia', 'theme.neon': 'Neón', 'theme.consola': 'Consola',
      'player.aria': 'Jugando', 'player.back': 'Volver a la biblioteca', 'player.library': 'Biblioteca',
      'player.save': 'Guardar partida (F5 = rápido)', 'player.load': 'Cargar partida (F8 = rápido)', 'player.fs': 'Pantalla completa (F11)', 'player.pause': 'Pausa',
      'speed.ff': 'Avance rápido', 'speed.rw': 'Rebobinando',
      'pause.label': 'Pausa', 'pause.aria': 'Menú de pausa', 'pause.resume': 'Continuar', 'pause.save': 'Guardar partida', 'pause.load': 'Cargar partida',
      'pause.restart': 'Reiniciar juego', 'pause.controls': 'Cambiar controles', 'pause.exit': 'Salir a la biblioteca',
      'keys.keyboard': 'Teclado', 'keys.pad': 'Mando', 'keys.aria': 'Controles', 'keys.dpad': 'Cruceta',
      'keys.ff': '⏩ Avance rápido', 'keys.rw': '⏪ Rebobinar', 'keys.quick': '💾 Rápido guardar / cargar', 'keys.space': 'Espacio', 'keys.backspace': 'Retroceso',
      'keys.gameButtons': 'Botones del juego', 'keys.likePad': 'como en tu mando', 'keys.pause': '⏸ Pausa', 'keys.hold': 'mantener',
      'keys.menus': 'En los menús', 'keys.choose': 'elegir', 'keys.back': 'volver',
      'slots.save': 'Guardar partida', 'slots.load': 'Cargar partida', 'slots.saveTitle': 'Elige dónde guardar', 'slots.loadTitle': 'Elige qué partida cargar',
      'slots.auto': 'Autoguardado', 'slots.slot': 'Ranura {n}', 'slots.empty': 'Vacía', 'slots.back': 'Volver',
      'launch.label': 'Iniciando',
      'toast.found': '{n} juegos encontrados', 'toast.noneFound': 'No encontré juegos en esa carpeta',
      'toast.favOn': '★ {t} añadido a favoritos', 'toast.favOff': '{t} quitado de favoritos',
      'toast.needEmu': 'Primero indícame dónde está snes9x.exe', 'toast.emuReady': 'Emulador listo ✔',
      'toast.errNoEmu': 'No encuentro snes9x.exe. Revísalo en Ajustes.', 'toast.errNoRom': 'Ese archivo ya no está en la carpeta. Vuelve a buscar los juegos.',
      'toast.errSpawn': 'Snes9x no pudo abrirse: {m}', 'toast.errGeneric': 'No se pudo abrir el juego.',
      'toast.modePad': '🎮 Modo Mando: usa tu mando para todo', 'toast.modePc': '🖥️ Modo PC: ratón y teclado',
      'toast.padConnected': '🎮 Mando conectado. Pulsa cualquier botón para pasar al Modo Mando',
      'toast.slow': 'El juego tarda demasiado en arrancar. Prueba en modo Snes9x clásico (Ajustes).', 'toast.openFail': 'No se pudo abrir el juego: {m}',
      'toast.imported': '💾 Importé tu partida del Snes9x clásico',
      'toast.saved': '💾 Guardado en la ranura {n}', 'toast.saveFail': 'No se pudo guardar la partida', 'toast.saveNow': 'Este juego no permite guardar ahora mismo',
      'toast.slotEmpty': 'Esa ranura está vacía', 'toast.autoLoaded': '⏪ Autoguardado cargado', 'toast.slotLoaded': '⏪ Ranura {n} cargada', 'toast.loadFail': 'No se pudo cargar la partida',
      'toast.restarted': 'Juego reiniciado',
      'time.now': 'hace un momento', 'time.min': 'hace {n} min', 'time.hour': 'hace {n} h', 'time.yesterday': 'ayer', 'time.days': 'hace {n} días',
    },
  };

  let lang = 'en';
  const detect = () => ((navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en');

  function t(key, vars = {}) {
    const s = dict[lang][key] ?? dict.en[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
  }

  // Keys whose values contain trusted markup from this file only.
  const HTML_KEYS = new Set(['welcome.title', 'emu.missing']);

  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (HTML_KEYS.has(key)) el.innerHTML = t(key); else el.textContent = t(key);
    });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    root.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  }

  return {
    t,
    apply,
    set(pref) { lang = pref === 'es' || pref === 'en' ? pref : detect(); apply(); },
    get lang() { return lang; },
    locale: () => (lang === 'es' ? 'es' : 'en'),
  };
})();
