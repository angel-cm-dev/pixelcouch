// Lector de mandos (Gamepad API, distribución "estándar" tipo Xbox).
// Convierte botones y la palanca izquierda en acciones con repetición al mantener.
window.pad = (() => {
  const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 };
  const REPEAT_DELAY = 380;
  const REPEAT_RATE = 110;
  const handlers = new Set();
  const held = new Map(); // nombre → { since, last }
  let running = false;

  const pressed = (gp, i) => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5);

  function readState() {
    const state = {};
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    for (const gp of pads) {
      for (const [name, i] of Object.entries(B)) if (pressed(gp, i)) state[name] = true;
      const [x = 0, y = 0] = gp.axes;
      if (y < -0.55) state.UP = true;
      if (y > 0.55) state.DOWN = true;
      if (x < -0.55) state.LEFT = true;
      if (x > 0.55) state.RIGHT = true;
    }
    return { state, connected: pads.length > 0 };
  }

  function emit(type, name, state) {
    for (const h of handlers) h({ type, name, state });
  }

  function loop(now) {
    const { state, connected } = readState();
    const names = new Set([...Object.keys(state), ...held.keys()]);
    for (const name of names) {
      const isDown = !!state[name];
      const info = held.get(name);
      if (isDown && !info) {
        held.set(name, { since: now, last: now });
        emit('press', name, state);
      } else if (isDown && info) {
        const dir = ['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(name);
        if (dir && now - info.since > REPEAT_DELAY && now - info.last > REPEAT_RATE) {
          info.last = now;
          emit('repeat', name, state);
        }
      } else if (!isDown && info) {
        held.delete(name);
        emit('release', name, state);
      }
    }
    if (connected || held.size) requestAnimationFrame(loop);
    else running = false;
  }

  function start() {
    if (running) return;
    running = true;
    requestAnimationFrame(loop);
  }

  window.addEventListener('gamepadconnected', (e) => {
    start();
    for (const h of handlers) h({ type: 'connected', name: e.gamepad.id, state: {} });
  });
  window.addEventListener('gamepaddisconnected', () => {
    for (const h of handlers) h({ type: 'disconnected', name: '', state: {} });
  });
  // Algunos mandos ya estaban conectados al abrir la app.
  setTimeout(() => { if (navigator.getGamepads && [...navigator.getGamepads()].some(Boolean)) start(); }, 500);

  return {
    on(fn) { handlers.add(fn); return () => handlers.delete(fn); },
    isHeld: (name) => held.has(name),
  };
})();
