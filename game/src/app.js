import { playDuel, runLeaderboard, compareBotVersions, BOT_REGISTRY, botById } from './engine.js';
import { escapeHtml, botOptions, renderLeaderboard, renderVersionComparison, renderDeveloper } from './panels.js';

const app = document.querySelector('#app');
const state = {
  screen: 'arena',
  arena: { a: 'sprint', b: 'taktik', seed: 7, log: null, step: 12, playing: false, speed: 700, timer: null },
  replay: { a: 'sprint', b: 'taktik', seed: 7, log: null, step: 18, imported: false },
  lbSeed: 7, lbRows: null,
  verX: 'taktik', verY: 'endgame', verOpponents: ['sprint', 'marge', 'ledger'], verSeed: 7, verResult: null,
  devNotice: null, devJson: '',
};

state.arena.log = playDuel(state.arena.a, state.arena.b, state.arena.seed);
state.replay.log = state.arena.log;
state.lbRows = runLeaderboard(7);
state.verResult = compareBotVersions(state.verX, state.verY, state.verOpponents, state.verSeed);

const ctx = {
  state,
  rerender: render,
  currentLog: () => state.arena.log,
  loadReplayLog(log) {
    state.replay = { a: log.botA, b: log.botB, seed: log.seed, log, step: 1, imported: true };
    state.screen = 'replay';
    render();
  },
};

function clearPlayback() {
  if (state.arena.timer !== null) clearInterval(state.arena.timer);
  state.arena.timer = null;
  state.arena.playing = false;
}

function currentEntry(log, step) {
  return step > 0 ? log.orders[Math.min(step, 60) - 1] : null;
}

function seatOf(entry, botId) {
  return entry?.seats.find((seat) => seat.botId === botId) ?? null;
}

function bidChipHtml(seatEntry) {
  if (!seatEntry) return '<span class="bid-chip pass">SEALED</span>';
  if (!seatEntry.valid) {
    const label = seatEntry.reason === 'pass' ? 'PASS' : `BID ${escapeHtml(seatEntry.bid)} invalid: ${escapeHtml(seatEntry.reason)}`;
    return `<span class="bid-chip ${seatEntry.reason === 'pass' ? 'pass' : 'invalid'}">${label}</span>`;
  }
  return `<span class="bid-chip">BID ${seatEntry.bid}</span>`;
}

function botCardHtml(log, entry, botId, sideClass, label) {
  const bot = botById(botId);
  const seatIndex = entry ? entry.seats.findIndex((seat) => seat.botId === botId) : (log.legs[0].seat1BotId === botId ? 0 : 1);
  const seatEntry = seatOf(entry, botId);
  const capacity = seatEntry?.capacityAfter ?? 24;
  const legScore = seatEntry?.scoreAfter ?? 0;
  const runningScore = entry?.totalsAfter[botId === log.botA ? 'A' : 'B'] ?? 0;
  const winner = entry?.winner === botId;
  return `<section class="bot-card ${sideClass}${winner ? ' winner' : ''}">
    <div><span class="seat-chip">${escapeHtml(label)} · Seat ${seatIndex + 1}</span></div>
    <div class="bot-name">${escapeHtml(bot.name)}</div><div class="bot-tag">${escapeHtml(bot.tagline)}</div>
    <div class="big-score">${runningScore}</div>
    <div class="cap-bar"><i style="width:${capacity / 24 * 100}%"></i></div>
    <div class="cap-meta"><span>Capacity ${capacity}/24</span><span>Leg score ${legScore}</span></div>
    <div style="margin-top:10px">${bidChipHtml(seatEntry)}</div>
  </section>`;
}

function orderCardHtml(entry) {
  if (!entry) return '<section class="card order-card"><div class="order-kicker">Next delivery</div><div class="order-size">Ready</div><div class="order-ceiling">Step forward to reveal the first order</div></section>';
  const winnerName = entry.winner ? escapeHtml(botById(entry.winner).name) : 'Unclaimed';
  return `<section class="card order-card"><div class="order-kicker">Order ${entry.index} of 30 · Leg ${entry.leg}</div>
    <div class="order-size">Size ${entry.size}</div><div class="order-ceiling">Ceiling ${entry.ceiling} pts · Cost ${entry.cost} pts</div>
    <p>${winnerName}${entry.winner ? ` wins +${entry.profit} pts` : ''}</p></section>`;
}

function revealedEntry(log, step, upcoming = false) {
  if (step > 0) return currentEntry(log, step);
  return upcoming ? log.orders[0] : null;
}

function stripHtml(log, legNumber, step) {
  const first = legNumber === 1 ? log.botA : log.botB;
  const firstName = escapeHtml(botById(first).name);
  const entries = log.orders.slice((legNumber - 1) * 30, legNumber * 30);
  return `<div class="strip-wrap"><div class="strip-label">Leg ${legNumber} — ${firstName} in Seat 1${legNumber === 2 ? ' (seats swapped)' : ''}</div><div class="strip">${entries.map((entry, index) => {
    const absolute = (legNumber - 1) * 30 + index + 1;
    const shown = absolute <= step;
    const kind = !shown ? '' : entry.winner === log.botA ? ' won-a' : entry.winner === log.botB ? ' won-b' : ' unclaimed';
    const current = step > 0 && absolute === step ? ' current' : '';
    return `<span class="cell${kind}${current}" title="Order ${entry.index}: size ${entry.size}, ceiling ${entry.ceiling}"></span>`;
  }).join('')}</div></div>`;
}

function wireSelect(id, target, key) {
  document.querySelector(`#${id}`).addEventListener('change', (event) => { target[key] = event.target.value; });
}

function arenaControls(arena) {
  return `<div class="controls"><label class="field">Bot A<select id="arena-a">${botOptions(arena.a)}</select></label>
    <label class="field">Bot B<select id="arena-b">${botOptions(arena.b)}</select></label>
    <label class="field">Seed<input id="arena-seed" type="number" value="${arena.seed}"></label>
    <button class="btn btn-primary" id="arena-new">New duel</button>
    <label class="field">Speed<select id="arena-speed"><option value="1200">Slow</option><option value="700">Normal</option><option value="300">Fast</option></select></label></div>`;
}

function renderArena(view) {
  const arena = state.arena;
  const log = arena.log;
  const entry = revealedEntry(log, arena.step, true);
  view.innerHTML = `${arenaControls(arena)}
    <div class="seed-banner"><div><div class="seed-label">Seed</div><div class="seed-value">${escapeHtml(log.seed)}</div></div><div><div class="seed-label">Log hash</div><div class="hash-value">${escapeHtml(log.hash)}</div></div><div class="muted">${escapeHtml(log.botAName)} vs ${escapeHtml(log.botBName)}</div></div>
    <div class="progress-line">${arena.step === 0 ? 'Ready — press Play or Step forward' : `Leg ${entry.leg} · Order ${entry.index}/30 · ${arena.step}/60 revealed · Seat 1: ${escapeHtml(entry.seats[0].botName)} · Seat 2: ${escapeHtml(entry.seats[1].botName)}`}</div>
    <div class="duel-grid">${botCardHtml(log, arena.step ? entry : null, log.botA, 'amber', 'Bot A')}${orderCardHtml(entry)}${botCardHtml(log, arena.step ? entry : null, log.botB, 'teal', 'Bot B')}</div>
    <div class="explain">${arena.step ? escapeHtml(entry.explanation) : 'Ready for the first sealed bids.'}</div>
    <div class="transport"><button class="btn btn-ghost" id="arena-restart" ${arena.step === 0 ? 'disabled' : ''}>Restart</button><button class="btn" id="arena-back" ${arena.step === 0 ? 'disabled' : ''}>Step back</button><button class="btn btn-primary" id="arena-play">${arena.playing ? 'Pause' : 'Play'}</button><button class="btn" id="arena-forward" ${arena.step === 60 ? 'disabled' : ''}>Step forward</button><button class="btn btn-ghost" id="arena-finish" ${arena.step === 60 ? 'disabled' : ''}>Finish</button></div>
    ${stripHtml(log, 1, arena.step)}${stripHtml(log, 2, arena.step)}
    ${arena.step === 60 ? `<div class="result-banner">${log.winnerId ? `${escapeHtml(botById(log.winnerId).name)} wins the duel` : 'Draw'} ${log.scoreA}–${log.scoreB}</div>` : ''}`;
  wireSelect('arena-a', arena, 'a'); wireSelect('arena-b', arena, 'b');
  document.querySelector('#arena-seed').addEventListener('change', (event) => { arena.seed = Number(event.target.value); });
  document.querySelector('#arena-speed').value = String(arena.speed);
  document.querySelector('#arena-speed').addEventListener('change', (event) => { arena.speed = Number(event.target.value); if (arena.playing) startPlayback(); });
  document.querySelector('#arena-new').onclick = () => { clearPlayback(); if (arena.a === arena.b) arena.b = BOT_REGISTRY[(BOT_REGISTRY.findIndex((bot) => bot.id === arena.a) + 1) % BOT_REGISTRY.length].id; arena.log = playDuel(arena.a, arena.b, arena.seed); arena.step = 0; render(); };
  document.querySelector('#arena-restart').onclick = () => { clearPlayback(); arena.step = 0; render(); };
  document.querySelector('#arena-back').onclick = () => { clearPlayback(); arena.step = Math.max(0, arena.step - 1); render(); };
  document.querySelector('#arena-forward').onclick = () => { clearPlayback(); arena.step = Math.min(60, arena.step + 1); render(); };
  document.querySelector('#arena-finish').onclick = () => { clearPlayback(); arena.step = 60; render(); };
  document.querySelector('#arena-play').onclick = () => arena.playing ? clearPlaybackAndRender() : startPlayback();
}

function clearPlaybackAndRender() { clearPlayback(); render(); }

function startPlayback() {
  clearPlayback();
  if (state.arena.step >= 60) return;
  state.arena.playing = true;
  render();
  state.arena.timer = setInterval(() => {
    state.arena.step = Math.min(60, state.arena.step + 1);
    if (state.arena.step >= 60) clearPlayback();
    render();
  }, state.arena.speed);
}

function renderReplay(view) {
  const replay = state.replay;
  const log = replay.log;
  const entry = currentEntry(log, Math.max(1, Math.min(60, replay.step)));
  view.innerHTML = `<div class="controls"><label class="field">Bot A<select id="replay-a">${botOptions(replay.a)}</select></label>
    <label class="field">Bot B<select id="replay-b">${botOptions(replay.b)}</select></label><label class="field">Seed<input id="replay-seed" type="number" value="${replay.seed}"></label>
    <button class="btn btn-primary" id="replay-load">Load replay</button></div>
    ${replay.imported ? '<p class="notice ok">Showing imported duel log (hash verified).</p>' : ''}
    <div class="seed-banner huge"><div><div class="seed-label">Seed</div><div class="seed-value">${escapeHtml(log.seed)}</div></div><div><div class="seed-label">Log hash</div><div class="hash-value">${escapeHtml(log.hash)}</div></div><div class="muted">${escapeHtml(log.botAName)} vs ${escapeHtml(log.botBName)}</div></div>
    <div class="progress-line">Leg ${entry.leg} · Order ${entry.index}/30 · step ${replay.step}/60</div>
    <div class="duel-grid">${botCardHtml(log, entry, log.botA, 'amber', 'Bot A')}${orderCardHtml(entry)}${botCardHtml(log, entry, log.botB, 'teal', 'Bot B')}</div>
    <div class="explain">Why: ${escapeHtml(entry.explanation)}</div>
    <div class="transport"><button class="btn" id="replay-back" ${replay.step <= 1 ? 'disabled' : ''}>Step back</button><input id="replay-slider" type="range" min="1" max="60" value="${replay.step}" aria-label="Replay step"><button class="btn" id="replay-forward" ${replay.step >= 60 ? 'disabled' : ''}>Step forward</button></div>
    <div class="order-list">${log.orders.map((item, index) => { const a = seatOf(item, log.botA), b = seatOf(item, log.botB); return `<button class="row${index + 1 === replay.step ? ' active' : ''}" data-step="${index + 1}"><span>L${item.leg} #${item.index} size ${item.size} ceiling ${item.ceiling} — ${item.winner ? escapeHtml(botById(item.winner).name) : 'Unclaimed'} (+${item.profit})</span><span>A ${a.bid ?? 'PASS'} · B ${b.bid ?? 'PASS'}</span></button>`; }).join('')}</div>`;
  wireSelect('replay-a', replay, 'a'); wireSelect('replay-b', replay, 'b');
  document.querySelector('#replay-seed').onchange = (event) => { replay.seed = Number(event.target.value); };
  document.querySelector('#replay-load').onclick = () => { if (replay.a === replay.b) replay.b = BOT_REGISTRY[(BOT_REGISTRY.findIndex((bot) => bot.id === replay.a) + 1) % BOT_REGISTRY.length].id; replay.log = playDuel(replay.a, replay.b, replay.seed); replay.step = 1; replay.imported = false; render(); };
  document.querySelector('#replay-back').onclick = () => { replay.step = Math.max(1, replay.step - 1); render(); };
  document.querySelector('#replay-forward').onclick = () => { replay.step = Math.min(60, replay.step + 1); render(); };
  document.querySelector('#replay-slider').oninput = (event) => { replay.step = Number(event.target.value); render(); };
  document.querySelectorAll('[data-step]').forEach((button) => button.addEventListener('click', () => { replay.step = Number(button.dataset.step); render(); }));
  const orderList = document.querySelector('.order-list');
  const activeRow = orderList?.querySelector('.row.active');
  if (orderList && activeRow) {
    const activeTop = activeRow.offsetTop - orderList.offsetTop;
    orderList.scrollTop = Math.max(0, activeTop - orderList.clientHeight / 2);
  }
}

function render() {
  if (!app) return;
  app.innerHTML = `<header class="topbar"><div><h1 class="brand">BOT<span>ARENA</span></h1><div class="brand-sub">Replayable sealed-bid delivery duels</div></div><div class="rules-chip">30 orders · 2 legs, seats swapped · 24 capacity · cost 3/unit · Seat 1 wins ties</div></header>
    <nav class="tabs">${[['arena', 'Arena'], ['replay', 'Replay'], ['leaderboard', 'Leaderboard'], ['version', 'Version comparison'], ['developer', 'Developer']].map(([id, label]) => `<button class="tab${state.screen === id ? ' active' : ''}" data-screen="${id}">${label}</button>`).join('')}</nav>
    <main id="view"></main><footer class="foot">Deterministic engine: same seed + same bots = same duel log and hash. Runs fully offline.</footer>`;
  document.querySelectorAll('[data-screen]').forEach((button) => button.addEventListener('click', () => { clearPlayback(); state.screen = button.dataset.screen; render(); }));
  const view = document.querySelector('#view');
  if (state.screen === 'arena') renderArena(view);
  else if (state.screen === 'replay') renderReplay(view);
  else if (state.screen === 'leaderboard') renderLeaderboard(view, ctx);
  else if (state.screen === 'version') renderVersionComparison(view, ctx);
  else renderDeveloper(view, ctx);
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const requestedScreen = shot || params.get('screen');
if (requestedScreen && ['arena', 'replay', 'leaderboard', 'version', 'developer'].includes(requestedScreen)) {
  state.screen = requestedScreen;
  if (shot) {
    const seed = Number(params.get('seed') ?? 7);
    state.arena.seed = seed; state.replay.seed = seed; state.lbSeed = seed; state.verSeed = seed;
    state.arena.log = playDuel(state.arena.a, state.arena.b, seed);
    state.replay.log = state.arena.log;
    state.lbRows = runLeaderboard(seed);
    state.verResult = compareBotVersions(state.verX, state.verY, state.verOpponents, seed);
    state.arena.step = 38; state.replay.step = 18;
  }
}
render();
if (shot) window.__shotReady = true;
