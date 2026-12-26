// PROTOTYPE (#463): state, made-up data and actions shared by the three looks. Nothing is saved.
const LOOKS = [['a', 'Cockpit'], ['b', 'Box lids'], ['c', 'On the table']];
const COLORS = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#65a30d'];
const NAMES = ['Ola', 'Kuba', 'Zosia', 'Tomek', 'Ewa', 'Janek', 'Marta', 'Piotr'];
const WORDS = { Miejsca: ['Lotnisko', 'Latarnia morska', 'Biblioteka'], Jedzenie: ['Pierogi', 'Żurek', 'Naleśniki'], Zawody: ['Strażak', 'Piekarz', 'Kapitan statku'], Zwierzęta: ['Jeż', 'Wiewiórka', 'Żubr'] };
const seedLog = [[3, 4, 'ship'], [6, 2, 'blue'], [5, 1, 'ship'], [2, 2, 'yellow'], [4, 5, 'ship'], [1, 6, 'ship'], [3, 5, 'green'], [6, 4, 'ship'], [2, 3, 'blue'], [5, 3, 'ship'], [4, 2, 'yellow'], [6, 6, 'ship'], [1, 4, 'ship'], [2, 5, 'green'], [6, 3, 'ship'], [4, 4, 'blue'], [1, 2, 'ship'], [5, 5, 'ship'], [3, 3, 'yellow']];
const tr = (name, sec) => ({ name, sec });
const fresh = () => ({
  look: 'c', die: 1, screen: 'home', sound: true,
  timer: { step: 'setup', players: NAMES.slice(0, 4).map((name, i) => ({ name, color: COLORS[i] })), start: 0, limit: 60, active: 0, total: [], turns: [], turnMs: 0, paused: false, undo: [] },
  dice: { step: 'setup', game: 'catan', ck: true, fair: true, log: seedLog.map(([y, r, e]) => ({ y, r, e })) },
  spy: { step: 'setup', n: 5, spies: 1, hint: false, limit: 5, cats: Object.keys(WORDS), who: 0, seen: false, roles: [], word: '', cat: '', first: 1, left: 0 },
  nar: { step: 'list', g: 0, t: 0, pos: 0, playing: false, auto: true, gap: 5, games: [
    { name: 'Village at midnight', saved: true, tracks: [tr('Everyone falls asleep', 14), tr('The wolves wake up', 22), tr('The seer looks at one card', 18), tr('The healer chooses', 12), tr('The village wakes up', 16), tr('Time to vote', 11)] },
    { name: 'The silent lighthouse', saved: false, tracks: [tr('Prologue: the storm', 48), tr('The keeper is missing', 35), tr('Someone at the door', 27), tr('Epilogue', 41)] },
    { name: 'Dinner with a dragon', saved: true, tracks: [tr('Guests take their seats', 19), tr('First course', 24), tr('The dragon is angry', 13)] },
  ] },
});
let S = fresh(), rolling = false;

const I = (d, f) => `<svg viewBox="0 0 24 24" class="i" aria-hidden="true" ${f ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
const ic = {
  back: I('<path d="M19 12H5M12 19l-7-7 7-7"/>'), home: I('<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>'), gear: I('<circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M4.9 19.1l2.2-2.2M16.9 7.1l2.2-2.2"/>'),
  timer: I('<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>'), dice: I('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.5h.01M12 12h.01M15.5 15.5h.01"/>'),
  spy: I('<path d="M3 11h18M6 11l2-7h8l2 7"/><circle cx="7.5" cy="16" r="3"/><circle cx="16.5" cy="16" r="3"/><path d="M10.5 16h3"/>'), nar: I('<path d="M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>'),
  play: I('<path d="M7 4l13 8-13 8z"/>', 1), pause: I('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', 1), undo: I('<path d="M3 5v5h5M3.5 10a9 9 0 111 6"/>'), skip: I('<path d="M5 4l10 8-10 8zM19 5v14"/>'), prev: I('<path d="M19 4L9 12l10 8zM5 5v14"/>'), stop: I('<rect x="5" y="5" width="14" height="14" rx="2"/>'),
  up: I('<path d="M12 19V5M6 11l6-6 6 6"/>'), down: I('<path d="M12 5v14M6 13l6 6 6-6"/>'), minus: I('<path d="M5 12h14"/>'), plus: I('<path d="M12 5v14M5 12h14"/>'), bin: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>'), upload: I('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'), saved: I('<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'), get: I('<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>'), edit: I('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'),
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mmss = (ms) => { const s = Math.floor(Math.max(0, ms) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const sumOf = (x) => x.y + x.r;
const counts = () => { const c = Array(13).fill(0); S.dice.log.forEach((x) => c[sumOf(x)]++); return c; };
const EV = { ship: 'Ship', yellow: 'Yellow gate', blue: 'Blue gate', green: 'Green gate' };
const maxSpies = () => Math.ceil(S.spy.n / 2) - 1;
const hasEvent = () => S.dice.game === 'catan' && S.dice.ck;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const d6 = () => 1 + Math.floor(Math.random() * 6);
const shown = (x) => (hasEvent() ? { ...x, e: x.e || 'ship' } : { y: x.y, r: x.r });

function pushUndo() { const t = S.timer; t.undo.push(JSON.stringify([t.active, t.total, t.turns, t.turnMs])); }
function nextPlayer() { const t = S.timer; t.active = (t.active + 1) % t.players.length; t.turnMs = 0; }

const act = {
  go: (v) => { S.screen = v; S.nar.playing = false; if (v === 'timer' && S.timer.step === 'play') S.timer.paused = true; },
  // Leaves a helper's step for its setup; from the setup back home.
  back: () => {
    const h = S[S.screen]; S.nar.playing = false;
    if (S.screen === 'nar' && S.nar.step !== 'list') S.nar.step = S.nar.step === 'edit' ? 'manage' : 'list';
    else if (h && S.screen !== 'nar' && h.step !== 'setup') h.step = 'setup'; else S.screen = 'home';
  },
  sound: () => { S.sound = !S.sound; },
  // Turn timer
  tcount: (v) => { const p = S.timer.players, n = Math.min(8, Math.max(2, p.length + +v)); while (p.length < n) p.push({ name: NAMES[p.length], color: COLORS[p.length] }); p.length = n; S.timer.start = Math.min(S.timer.start, n - 1); },
  tstart: (v) => { S.timer.start = +v; },
  tcolor: (v) => { const p = S.timer.players[v]; p.color = COLORS[(COLORS.indexOf(p.color) + 1) % 8]; },
  tup: (v) => { const p = S.timer.players, i = +v; if (!i) return; [p[i - 1], p[i]] = [p[i], p[i - 1]]; const s = S.timer.start; S.timer.start = s === i ? i - 1 : s === i - 1 ? i : s; },
  tlimit: (v) => { S.timer.limit = Math.max(0, Math.min(600, S.timer.limit + +v)); },
  tplay: () => { const t = S.timer, n = t.players.length; Object.assign(t, { step: 'play', active: t.start, total: Array(n).fill(0), turns: Array(n).fill(0), turnMs: 0, paused: false, undo: [] }); },
  tap: () => { const t = S.timer; if (t.paused) return; pushUndo(); t.turns[t.active]++; nextPlayer(); },
  tpause: () => { S.timer.paused = !S.timer.paused; },
  tundo: () => { const t = S.timer, u = t.undo.pop(); if (u) [t.active, t.total, t.turns, t.turnMs] = JSON.parse(u); },
  tskip: () => { pushUndo(); nextPlayer(); },
  tend: () => { // very short games get sample times, so the summary has something to show
    const t = S.timer; t.turns[t.active]++; if (t.total.reduce((a, b) => a + b, 0) < 60000) { t.total = t.players.map((_, i) => [512, 738, 401, 655, 580, 333, 690, 470][i] * 1000); t.turns = t.players.map((_, i) => [14, 13, 14, 13, 13, 14, 13, 13][i]); } t.step = 'end';
  },
  // Dice
  dgame: (v) => { S.dice.game = v; }, dck: () => { S.dice.ck = !S.dice.ck; }, dfair: () => { S.dice.fair = !S.dice.fair; },
  dstyle: (v) => { S.die = +v; }, // shows the last roll in the new style; it is not a roll
  dplay: () => { S.dice.step = 'play'; }, dclear: () => { S.dice.log = []; },
  roll: () => {
    if (rolling) return 'skip';
    const x = { y: d6(), r: d6(), e: pick(EVENT_FACES) }; rolling = true; document.body.classList.add('rolling');
    Dice3D.show(shown(x), S.die, true, () => { rolling = false; document.body.classList.remove('rolling'); S.dice.log.push(x); S.dice.fresh = true; render(); S.dice.fresh = false; });
    return 'skip';
  },
  // Spy
  sn: (v) => { S.spy.n = Math.max(3, S.spy.n + +v); S.spy.spies = Math.min(S.spy.spies, maxSpies()); },
  sspies: (v) => { S.spy.spies = Math.min(maxSpies(), Math.max(1, S.spy.spies + +v)); },
  shint: () => { S.spy.hint = !S.spy.hint; }, slimit: (v) => { S.spy.limit = Math.max(0, S.spy.limit + +v); },
  scat: (v) => { const c = S.spy.cats; if (c.includes(v)) { if (c.length > 1) S.spy.cats = c.filter((x) => x !== v); } else c.push(v); },
  sdeal: () => {
    const p = S.spy; p.cat = pick(p.cats); p.word = pick(WORDS[p.cat]); p.roles = Array(p.n).fill(false);
    for (let k = 0; k < p.spies;) { const i = Math.floor(Math.random() * p.n); if (!p.roles[i]) { p.roles[i] = true; k++; } }
    Object.assign(p, { step: 'pass', who: 0, seen: false, first: 1 + Math.floor(Math.random() * p.n), left: p.limit * 60000 });
  },
  sready: () => { S.spy.step = 'role'; S.spy.seen = false; },
  snext: () => { const p = S.spy; if (p.who + 1 < p.n) { p.who++; p.step = 'pass'; } else p.step = 'talk'; },
  sreveal: () => { S.spy.step = 'reveal'; },
  // Narrator
  nopen: (v) => { Object.assign(S.nar, { g: +v, t: 0, pos: 0, step: 'play', playing: false }); },
  nmanage: (v) => { S.nar.g = +v; S.nar.step = 'manage'; },
  nplay: () => { S.nar.playing = !S.nar.playing; },
  nt: (v) => { Object.assign(S.nar, { t: Math.max(0, Math.min(game().tracks.length - 1, +v)), pos: 0, playing: true }); },
  nagain: () => { S.nar.pos = 0; S.nar.playing = true; },
  nauto: () => { S.nar.auto = !S.nar.auto; }, ngap: (v) => { S.nar.gap = Math.max(0, S.nar.gap + +v); },
  nup: (v) => { const t = game().tracks, i = +v; if (i) [t[i - 1], t[i]] = [t[i], t[i - 1]]; },
  ndel: (v) => { if (game().tracks.length > 1) game().tracks.splice(+v, 1); },
  nadd: () => { game().tracks.push(tr(`New recording ${game().tracks.length + 1}`, 20)); },
  nget: (v) => { S.nar.games[v].saved = true; },
  nnew: () => { S.nar.games.push({ name: 'New game', saved: false, tracks: [tr('New recording 1', 20)] }); S.nar.g = S.nar.games.length - 1; S.nar.step = 'manage'; },
};
const game = () => S.nar.games[S.nar.g];
const track = () => game().tracks[S.nar.t];

// ---- Pieces the looks reuse; each look lays them out and styles them its own way ----
const btn = (a, label, cls = '', v = '') => `<button class="btn ${cls}" data-a="${a}" data-v="${v}">${label}</button>`;
const icon = (a, i, label, v = '', off) => `<button class="ib" data-a="${a}" data-v="${v}" aria-label="${esc(label)}" ${off ? 'disabled' : ''}>${ic[i]}</button>`;
const step = (label, a, val, by = 1, note = '') => `<div class="row"><span>${label}${note && `<small>${note}</small>`}</span><span class="step">${icon(a, 'minus', `Less: ${label}`, -by)}<b>${val}</b>${icon(a, 'plus', `More: ${label}`, by)}</span></div>`;
const toggle = (label, a, on, note = '') => `<button class="row tog" role="switch" aria-checked="${on}" data-a="${a}"><span>${label}${note && `<small>${note}</small>`}</span><i></i></button>`;
const seg = (a, opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`;
const form = {
  timer: () => { const t = S.timer; return step('Players', 'tcount', t.players.length) + `<ul class="people">${t.players.map((p, i) => `<li><button class="sw1" style="background:${p.color}" data-a="tcolor" data-v="${i}" aria-label="Change colour of ${esc(p.name)}"></button><input id="tn${i}" data-in="tname" data-v="${i}" value="${esc(p.name)}" aria-label="Name of player ${i + 1}"><button class="first" aria-pressed="${t.start === i}" data-a="tstart" data-v="${i}">${t.start === i ? 'Starts' : 'Start'}</button>${icon('tup', 'up', `Move ${p.name} up`, i, !i)}</li>`).join('')}</ul>` + step('Limit per turn', 'tlimit', t.limit ? mmss(t.limit * 1000) : 'Off', 15, 'Rings once, the clock goes on'); },
  dice: () => { const d = S.dice; return seg('dgame', [['catan', 'Catan'], ['other', 'Two dice']], d.game) + (d.game === 'catan' ? toggle('Cities & Knights', 'dck', d.ck, 'Adds the event die') : '') + toggle('Fair dice', 'dfair', d.fair, d.fair ? 'Rolls keep close to the odds' : 'Pure luck'); },
  spy: () => { const p = S.spy; return step('Players', 'sn', p.n) + step('Spies', 'sspies', p.spies, 1, `Up to ${maxSpies()} with ${p.n} players`) + `<div class="row wrap"><span>Words</span><span class="chips">${Object.keys(WORDS).map((c) => `<button data-a="scat" data-v="${c}" aria-pressed="${p.cats.includes(c)}">${c}</button>`).join('')}</span></div>` + toggle('Hint for spies', 'shint', p.hint, "Shows the word's category") + step('Discussion', 'slimit', p.limit ? `${p.limit} min` : 'Off'); },
  settings: () => toggle('Sound', 'sound', S.sound, 'Rings and dice') + '<div class="row"><span>Version</span><b>c2d3646</b></div>',
  manage: () => `<label class="field">Game<input id="gname" data-in="gname" value="${esc(game().name)}"></label><ul class="tracks">${game().tracks.map((t, i) => `<li><input id="tr${i}" data-in="trname" data-v="${i}" value="${esc(t.name)}" aria-label="Name of recording ${i + 1}"><span class="len">${mmss(t.sec * 1000)}</span>${icon('nup', 'up', `Move ${t.name} up`, i, !i)}${icon('ndel', 'bin', `Delete ${t.name}`, i)}</li>`).join('')}</ul>` + btn('nadd', `${ic.upload} Upload recordings`, 'ghost'),
};
const face = (k, v) => `<img class="face" alt="" src="${faceURL(k, v, S.die)}">`;
const diceSlot = () => '<div id="slot"></div>';
const stylePicker = () => `<div class="pick" role="group" aria-label="Dice look">${DIE_STYLES.map((d) => `<button data-a="dstyle" data-v="${d.id}" aria-pressed="${d.id === S.die}"><span class="mini${d.id}"><img alt="" src="${faceURL('yellow', 5, d.id)}"></span>${d.name}</button>`).join('')}</div>`;
const bars = () => { const c = counts(), m = Math.max(1, ...c), last = S.dice.log.at(-1); return `<div class="bars">${[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `<div class="${n === 7 ? 'seven' : ''} ${last && sumOf(last) === n ? 'now' : ''}"><em>${c[n] || ''}</em><i style="height:${(c[n] / m) * 100}%"></i><b>${n}</b></div>`).join('')}</div>`; };
const said = (x) => `Yellow ${x.y}, red ${x.r}${hasEvent() ? `, ${EV[x.e].toLowerCase()}` : ''}`;
const isSpy = () => S.spy.roles[S.spy.who];
const secret = () => (isSpy() ? `<strong>You are the spy</strong>${S.spy.hint ? `<span>Category: ${S.spy.cat}</span>` : '<span>Find out the word without giving yourself away</span>'}` : `<span>The word is</span><strong>${S.spy.word}</strong>`);
const spyList = () => S.spy.roles.map((r, i) => (r ? i + 1 : 0)).filter(Boolean);
