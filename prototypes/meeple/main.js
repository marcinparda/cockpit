// PROTOTYPE (#463): rendering, events and clocks.
const app = document.getElementById('app');
const key = () => (S[S.screen]?.step ? `${S.screen}/${S[S.screen].step}` : S.screen);
let lastKey = '';

function render() {
  const k = S.look + key(), same = k === lastKey, sc = app.querySelector('[data-scroll], main, .b, .c')?.scrollTop;
  app.innerHTML = L[S.look][key()](); lastKey = k;
  app.dataset.look = S.look;
  if (same && sc) { const el = app.querySelector('main, .b, .c'); if (el) el.scrollTop = sc; }
  const slot = document.getElementById('slot');
  if (slot) {
    const last = S.dice.log.at(-1), x = shown(last ?? { y: 1, r: 1, e: 'ship' });
    if (Dice3D.mount(slot)) { if (!S.dice.fresh && !rolling) Dice3D.show(x, S.die, false); Dice3D.size(); }
    else slot.innerHTML = `<div class="flat">${face('yellow', x.y)}${face('red', x.r)}${x.e ? face('event', x.e) : ''}</div>`;
  }
  const i = LOOKS.findIndex(([l]) => l === S.look);
  document.getElementById('lookname').innerHTML = `<small>App ${i + 1} of 3</small>${LOOKS[i][1]}`;
  document.getElementById('diename').innerHTML = `<small>Dice ${S.die} of 3</small>${DIE_STYLES[S.die - 1].name}`;
  // Look C has its own dice picker on the throw screen.
  document.getElementById('diename').parentElement.hidden = S.look === 'c';
  clocks();
}
function clocks() {
  const t = S.timer, q = (s, f) => app.querySelectorAll(s).forEach(f);
  q('[data-total]', (e) => { e.textContent = mmss(t.total[e.dataset.total]); });
  q('[data-turn]', (e) => { e.textContent = mmss(t.turnMs); });
  q('[data-fill]', (e) => { e.style.height = t.limit ? `${Math.min(100, t.turnMs / t.limit / 10)}%` : 0; });
  if (S.screen === 'timer' && t.step === 'play') app.classList.toggle('late', !!t.limit && t.turnMs >= t.limit * 1000); else app.classList.remove('late');
  q('[data-left]', (e) => { e.textContent = S.spy.left > 0 ? mmss(S.spy.left) : "Time's up"; });
  const n = S.nar, tk = track();
  q('[data-pos]', (e) => { e.style.width = `${(n.pos / tk.sec) * 100}%`; });
  q('[data-ring]', (e) => e.style.setProperty('--v', `${(n.pos / tk.sec) * 360}deg`));
  q('[data-clock]', (e) => { e.textContent = n.wait ? `Next one in ${Math.ceil(n.wait)} s` : `${mmss(n.pos * 1000)} of ${mmss(tk.sec * 1000)}`; });
}
let mark = performance.now();
setInterval(() => {
  const now = performance.now(), dt = now - mark; mark = now;
  const t = S.timer, n = S.nar;
  if (S.screen === 'timer' && t.step === 'play' && !t.paused) { t.total[t.active] += dt; t.turnMs += dt; }
  if (S.screen === 'spy' && S.spy.step === 'talk') S.spy.left = Math.max(0, S.spy.left - dt);
  if (S.screen === 'nar' && n.step === 'play' && n.playing) { // playback is only simulated
    if (n.wait) { n.wait = Math.max(0, n.wait - dt / 1000); if (!n.wait) { n.t++; n.pos = 0; render(); } }
    else if ((n.pos += dt / 1000) >= track().sec) { n.pos = track().sec; if (n.auto && game().tracks[n.t + 1]) n.wait = n.gap || 0.1; else { n.playing = false; render(); } }
  }
  clocks();
}, 200);

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled || el.classList.contains('off')) return;
  if (el.dataset.a.startsWith('n') || el.dataset.a === 'back') S.nar.wait = 0;
  if (rolling && el.dataset.a !== 'roll') return;
  if (act[el.dataset.a](el.dataset.v) !== 'skip') render();
});
app.addEventListener('input', (e) => {
  const { in: f, v } = e.target.dataset, x = e.target.value;
  if (f === 'tname') S.timer.players[v].name = x; if (f === 'gname') game().name = x; if (f === 'trname') game().tracks[v].name = x;
});
// A role is visible only while the card is held.
const hold = (on) => (e) => {
  const el = on ? e.target.closest?.('[data-hold]') : app.querySelector('[data-hold].held'); if (!el) return;
  if (e.type.startsWith('key') && ![' ', 'Enter'].includes(e.key)) return;
  if (on) e.preventDefault(); el.classList.toggle('held', on);
  if (on) { S.spy.seen = true; app.querySelector('[data-a=snext]')?.classList.remove('off'); }
};
app.addEventListener('pointerdown', hold(true)); app.addEventListener('keydown', hold(true));
for (const x of ['pointerup', 'pointercancel', 'blur', 'keyup']) addEventListener(x, hold(false));
app.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold]')) e.preventDefault(); });

function change(what, by) {
  if (rolling) return;
  if (what === 'look') S.look = LOOKS[(LOOKS.findIndex(([l]) => l === S.look) + by + 3) % 3][0]; else S.die = ((S.die - 1 + by + 3) % 3) + 1;
  try { history.replaceState(null, '', `#${S.look}${S.die}`); } catch { /* the frame may refuse */ }
  render();
  if (what === 'die' && key() === 'dice/play') act.roll();
}
document.getElementById('bar').addEventListener('click', (e) => { const b = e.target.closest('[data-sw]'); if (b) change(b.dataset.sw, +b.dataset.by); });
addEventListener('keydown', (e) => { if (!/INPUT/.test(e.target.tagName) && /Arrow(Left|Right)/.test(e.key)) change(e.shiftKey ? 'die' : 'look', e.key === 'ArrowLeft' ? -1 : 1); });
function fromHash() { const m = /^#([abc])([123])$/.exec(location.hash); if (m) { S.look = m[1]; S.die = +m[2]; } }
addEventListener('hashchange', () => { fromHash(); render(); });

function start(saved) { if (saved?.timer) S = saved; else fromHash(); render(); document.fonts?.load('40px "Titan One"').then(() => { if (S.die !== 3 || key() !== 'dice/play') return; render(); }); }
window.claude?.hot?.snapshot?.(() => S);
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
