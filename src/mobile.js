// mobile.js: makes the hallway work on phones and tablets.
//
// Two separate questions, because they don't always go together:
//   isTouch   "is the main pointer a FINGER?"  -> joystick + tap buttons
//             (a laptop with a mouse says no; a phone or iPad says yes)
//   isNarrow  "is the screen too small for text BESIDE the art?"
//             -> the info panel becomes a card at the top instead
//             (a phone says yes; a desktop window dragged very narrow says yes too)
//
// Everything here is ADDED on top of your page: it creates its own buttons
// and its own <style> block, so your index.html design is left alone. On a
// desktop with a mouse, nothing here shows up at all.

// matchMedia asks the browser the same questions a CSS @media rule asks.
// "pointer: coarse" = the main way of pointing is imprecise (a fingertip).
export const isTouch = window.matchMedia('(pointer: coarse)').matches;

const NARROW_WIDTH = 700;   // narrower than this (px): use the card layout
const SHORT_HEIGHT = 500;   // shorter than this (a phone turned sideways): card layout too
export function isNarrow() {
  return window.innerWidth < NARROW_WIDTH || window.innerHeight < SHORT_HEIGHT;
}

// The joystick's current push. main.js reads these every frame:
//   forward  1 = pushed fully up,    -1 = fully down
//   right    1 = pushed fully right, -1 = fully left
export const joystick = { forward: 0, right: 0 };

// ---------- 1. THE VIEWPORT TAG ----------
// Without it, phones pretend to be a 980px-wide computer screen and shrink
// the whole page to fit, so all the text is tiny. index.html should have this
// line in its <head>; if it doesn't, we add it here so phones still work.
function addViewportTag() {
  if (document.querySelector('meta[name="viewport"]')) return;
  const meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  document.head.append(meta);
}

// ---------- 2. THE STYLES ----------
// "body.touch" rules apply only on finger devices, "body.narrow" only on
// small screens. env(safe-area-inset-bottom) is the strip at the bottom of an
// iPhone where the home bar lives: we keep buttons above it.
const CSS = `
  /* Stop the browser from scrolling or zooming the page when you drag on the
     3D view: we want those drags to turn your head instead. */
  body.touch canvas { touch-action: none; }
  body.touch { overscroll-behavior: none; -webkit-user-select: none; user-select: none;
               -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }

  /* The keyboard hints ("Press E...") make no sense without a keyboard. */
  body.touch #info .hint { display: none; }

  /* ---- Timeline: fits the screen and scrolls sideways with your finger ---- */
  body.touch #timeline, body.narrow #timeline {
    max-width: calc(100vw - 16px);
    box-sizing: border-box;
    overflow-x: auto;
    touch-action: pan-x;              /* a sideways swipe scrolls it */
    scrollbar-width: none;            /* hide the scrollbar (Firefox) */
    bottom: calc(8px + env(safe-area-inset-bottom));
  }
  body.touch #timeline::-webkit-scrollbar, body.narrow #timeline::-webkit-scrollbar { display: none; }
  /* The joining line: the old one is drawn once across the bar, so it would
     stop at the screen edge when the bar scrolls. Instead each stop draws its
     own piece of line, so the line scrolls along with the stops. */
  body.touch #timeline::before, body.narrow #timeline::before { display: none; }
  body.touch #timeline .stop, body.narrow #timeline .stop { flex: 0 0 auto; width: 56px; }
  body.touch #timeline .stop::before, body.narrow #timeline .stop::before {
    content: ''; position: absolute; left: 0; right: 0; top: 6px; height: 2px;
    background: rgba(255, 255, 255, 0.35);
  }
  body.touch #timeline .stop:first-child::before, body.narrow #timeline .stop:first-child::before { left: 50%; }
  body.touch #timeline .stop:last-child::before, body.narrow #timeline .stop:last-child::before { right: 50%; }
  body.touch #timeline .dot, body.narrow #timeline .dot { position: relative; z-index: 1; } /* dots sit ON the line */

  /* ---- Info panel as a card at the top (small screens) ----
     !important beats the sizes main.js would otherwise write straight onto
     the columns (inline styles normally win over a stylesheet). */
  body.narrow #info {
    inset: auto;
    top: calc(56px + env(safe-area-inset-top)); left: 8px; right: 8px;
    max-height: 45vh;
    overflow-y: auto;                 /* a long description scrolls inside the card */
    padding: 12px 14px;
    background: rgba(20, 18, 16, 0.8);
    border-radius: 10px;
    pointer-events: auto;             /* the card can be tapped and scrolled */
  }
  body.narrow #info.docked .box, body.narrow #info.docked .header { background: none; padding: 0; }
  body.narrow #info-left, body.narrow #info-right {
    position: static !important; width: auto !important; max-height: none !important;
    gap: 10px;
  }
  body.narrow #info-right { margin-top: 10px; }
  body.narrow #info h2 { font-size: 22px; margin-bottom: 4px; }
  body.narrow #info .meta { font-size: 13px; }
  body.narrow #info .box { padding: 0; background: none; }
  body.narrow #info-desc-box { max-height: none !important; overflow: visible; font-size: 15px; }
  /* Folded (the start): only the name and dates, so the art stays visible.
     Tap the card to unfold the "Did you know?" and the description. */
  body.narrow #info:not(.expanded) #info-fact-box,
  body.narrow #info:not(.expanded) #info-right { display: none !important; }
  #info .more { display: none; }
  body.narrow #info .more { display: block; margin-top: 6px; color: #f3c969; font-size: 13px; }

  /* ---- The joystick (bottom-left) ---- */
  #joystick {
    position: fixed; left: 20px; bottom: calc(76px + env(safe-area-inset-bottom));
    width: 112px; height: 112px; border-radius: 50%;
    background: rgba(0, 0, 0, 0.3); border: 2px solid rgba(255, 255, 255, 0.45);
    touch-action: none; display: none; z-index: 5;
  }
  #joystick-knob {
    position: absolute; left: 50%; top: 50%;
    width: 48px; height: 48px; margin: -24px 0 0 -24px; border-radius: 50%;
    background: rgba(255, 255, 255, 0.75);
    pointer-events: none;
  }

  /* ---- Tap buttons (bottom-right): instead of the F and E keys ---- */
  #touch-actions {
    position: fixed; right: 16px; bottom: calc(80px + env(safe-area-inset-bottom));
    display: flex; flex-direction: column; align-items: flex-end; gap: 10px;
    z-index: 5;
  }
  #touch-actions button {
    display: none;
    padding: 11px 16px; border: none; border-radius: 22px;
    background: rgba(20, 18, 16, 0.78); color: white;
    font: 700 15px 'Inter', sans-serif;
    touch-action: manipulation;       /* no double-tap zoom delay */
  }
  #touch-actions button.gold { background: #f3c969; color: #1d1a16; }

  /* While inspecting on a small screen, the hint goes to the bottom so it
     doesn't sit on top of the info card. */
  body.narrow #inspect-hint {
    top: auto; bottom: calc(132px + env(safe-area-inset-bottom)); /* above the Done button */
    max-width: calc(100vw - 48px); box-sizing: border-box;
    font-size: 13px; text-align: center;
  }

  /* ---- A phone turned SIDEWAYS: very little height ----
     The card moves to the top-right as a column, and the tap buttons sit in
     a row underneath it, so nothing covers the joystick (bottom-left). */
  @media (max-height: 499px) {
    body.narrow #info {
      top: calc(12px + env(safe-area-inset-top)); left: auto;
      right: calc(8px + env(safe-area-inset-right));
      width: 42vw; max-height: calc(100vh - 170px); /* stops above the buttons */
    }
    #touch-actions { flex-direction: row; bottom: calc(72px + env(safe-area-inset-bottom)); }
    body.narrow #inspect-hint { bottom: calc(80px + env(safe-area-inset-bottom)); }
    #joystick { bottom: calc(68px + env(safe-area-inset-bottom)); width: 100px; height: 100px; }
  }
`;

// ---------- 3. SETTING IT ALL UP ----------
// main.js calls this once, and passes in what the buttons should do.
let buttons = {};
let lastArt = null;

export function setupMobile({ controls, onInspect, onMuseum, onDone }) {
  addViewportTag();
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  // Keep body.narrow up to date when the phone is turned or the window resized.
  const checkSize = () => document.body.classList.toggle('narrow', isNarrow());
  checkSize();
  window.addEventListener('resize', checkSize);

  // Timeline: keep the current era scrolled into view. A MutationObserver
  // watches the page and calls us whenever timeline.js changes a "class"
  // (it does that when it lights up the era you've walked into).
  const bar = document.getElementById('timeline');
  new MutationObserver(() => {
    const current = bar.querySelector('.stop.current');
    if (!current || bar.scrollWidth <= bar.clientWidth) return; // fits: nothing to scroll
    bar.scrollTo({ left: current.offsetLeft - (bar.clientWidth - current.offsetWidth) / 2, behavior: 'smooth' });
  }).observe(bar, { subtree: true, attributes: true, attributeFilter: ['class'] });

  // Info card: a "Tap for more" line, and tapping the card folds/unfolds it.
  const info = document.getElementById('info');
  const more = document.createElement('p');
  more.className = 'more';
  info.querySelector('.header').append(more);
  const setMoreText = () => (more.textContent = info.classList.contains('expanded') ? 'Tap to fold ▴' : 'Tap for more ▾');
  setMoreText();
  info.addEventListener('click', (e) => {
    if (!isNarrow() || e.target.closest('a')) return; // the material link still opens normally
    info.classList.toggle('expanded');
    info.scrollTop = 0;
    setMoreText();
  });
  buttons.resetCard = () => { info.classList.remove('expanded'); setMoreText(); };

  if (!isTouch) return; // a mouse and keyboard: no joystick or tap buttons needed
  document.body.classList.add('touch');

  // iPhones ignore "user-scalable=no" and zoom the page on a pinch anyway.
  // Cancelling Safari's own "gesturestart" event stops that.
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  rewriteStartScreen();
  buildJoystick(controls);

  // The tap buttons.
  const box = document.createElement('div');
  box.id = 'touch-actions';
  const makeButton = (text, onTap, gold = false) => {
    const button = document.createElement('button');
    button.textContent = text;
    if (gold) button.className = 'gold';
    button.addEventListener('click', (e) => { e.stopPropagation(); onTap(); });
    box.append(button);
    return button;
  };
  buttons.inspect = makeButton('Inspect in 3D', onInspect, true);
  buttons.museum = makeButton('Museum page', onMuseum);
  buttons.done = makeButton('Done', onDone, true);
  document.body.append(box);
}

// main.js calls this every frame with what you're looking at, so the right
// buttons show. We only touch the page when something actually changed.
let shown = '';
export function updateMobile({ art, canInspect, inspecting }) {
  if (art !== lastArt) {           // a new artwork: start with its card folded
    lastArt = art;
    if (!inspecting) buttons.resetCard?.();
  }
  if (!isTouch) return;
  const state = `${!!art}|${canInspect}|${inspecting}`;
  if (state === shown) return;
  shown = state;
  buttons.inspect.style.display = art && canInspect && !inspecting ? 'block' : 'none';
  buttons.museum.style.display = art && !inspecting ? 'block' : 'none';
  buttons.done.style.display = inspecting ? 'block' : 'none';
}

// The start screen's lines talk about keys; on a phone, describe touches instead.
// Only the instruction lines change: your title and styling stay the same.
function rewriteStartScreen() {
  const start = document.getElementById('start');
  start.querySelectorAll('p').forEach((p) => p.remove());
  const lines = [
    ['Tap', ' to start'],
    ['Joystick', ' (bottom left) to walk'],
    ['Drag', ' to look around'],
    ['Timeline', ' to jump between dynasties'],
    ['', 'Look at an artwork to see its details'],
    ['Tap the card', ' for the full description'],
  ];
  for (const [bold, rest] of lines) {
    const p = document.createElement('p');
    if (bold) {
      const b = document.createElement('b');
      b.textContent = bold;
      p.append(b);
    }
    p.append(rest);
    start.append(p);
  }
  document.getElementById('inspect-hint').textContent =
    'Drag to turn · Pinch to zoom · Two fingers to slide';
}

// ---------- 4. THE JOYSTICK ----------
// Put your thumb on the circle and push: the knob follows your thumb (but
// can't leave the circle), and how far you push sets how fast you walk.
const KNOB_RANGE = 40; // px the knob can move from the middle

function buildJoystick(controls) {
  const base = document.createElement('div');
  base.id = 'joystick';
  const knob = document.createElement('div');
  knob.id = 'joystick-knob';
  base.append(knob);
  document.body.append(base);

  let fingerId = null; // which finger is on the joystick (phones track each finger by id)

  const move = (e) => {
    const rect = base.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);  // how far from the middle
    let dy = e.clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    if (distance > KNOB_RANGE) {          // keep the knob inside the circle
      dx *= KNOB_RANGE / distance;
      dy *= KNOB_RANGE / distance;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    joystick.right = dx / KNOB_RANGE;
    joystick.forward = -dy / KNOB_RANGE;  // screen y grows DOWNWARDS, so flip it
  };
  const release = (e) => {
    if (e.pointerId !== fingerId) return;
    fingerId = null;
    joystick.forward = joystick.right = 0;
    knob.style.transform = '';
  };

  base.addEventListener('pointerdown', (e) => {
    if (fingerId !== null) return;
    fingerId = e.pointerId;
    base.setPointerCapture(e.pointerId); // keep following this finger even if it slides off
    move(e);
  });
  base.addEventListener('pointermove', (e) => { if (e.pointerId === fingerId) move(e); });
  base.addEventListener('pointerup', release);
  base.addEventListener('pointercancel', release);

  // Show the joystick only while walking (not on the start screen or while inspecting).
  controls.addEventListener('lock', () => (base.style.display = 'block'));
  controls.addEventListener('unlock', () => {
    base.style.display = 'none';
    fingerId = null;
    joystick.forward = joystick.right = 0;
    knob.style.transform = '';
  });
}
