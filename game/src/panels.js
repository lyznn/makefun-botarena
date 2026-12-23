import {
  BOT_REGISTRY,
  compareBotVersions,
  exportDuelLogJson,
  importDuelLogJson,
  runLeaderboard,
} from './engine.js';

export function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function botOptions(selectedId) {
  return BOT_REGISTRY.map((bot) => `<option value="${escapeHtml(bot.id)}"${bot.id === selectedId ? ' selected' : ''}>${escapeHtml(bot.name)} — ${escapeHtml(bot.tagline)}</option>`).join('');
}

function botById(id) {
  return BOT_REGISTRY.find((bot) => bot.id === id) ?? BOT_REGISTRY[0];
}

function numberField(id, label, value) {
  return `<label class="field">${escapeHtml(label)}<input id="${id}" type="number" value="${escapeHtml(value)}"></label>`;
}

function bindNumber(inputId, stateKey, ctx, invalidate) {
  document.querySelector(`#${inputId}`).addEventListener('change', (event) => {
    ctx.state[stateKey] = Number(event.target.value);
    if (invalidate) invalidate();
  });
}

export function renderLeaderboard(root, ctx) {
  if (ctx.state.lbSeed === undefined) ctx.state.lbSeed = 7;
  if (ctx.state.lbRows === null || ctx.state.lbRows === undefined) ctx.state.lbRows = runLeaderboard(ctx.state.lbSeed);
  const rows = ctx.state.lbRows;
  root.innerHTML = `
    <section class="card">
      <div class="controls">
        ${numberField('lb-seed', 'Base seed', ctx.state.lbSeed)}
        <button class="btn btn-primary" id="lb-run">Run round-robin</button>
      </div>
      <p class="muted">Every ordered pair plays in both seat orders. Each match is a full two-leg duel on derived seeds. League points: win 3, draw 1, loss 0.</p>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Rank</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League points</th><th>Avg score</th><th>Avg margin</th></tr></thead>
        <tbody>${rows.map((row, index) => `<tr${index === 0 ? ' class="rank-1"' : ''}>
          <td class="num">${index + 1}</td>
          <td><strong>${escapeHtml(row.bot)}</strong><br><span class="muted">${escapeHtml(row.tagline)}</span></td>
          <td class="num">${row.played}</td><td class="num">${row.wins}</td><td class="num">${row.draws}</td><td class="num">${row.losses}</td>
          <td class="num">${row.points}</td><td class="num">${row.averageScore.toFixed(1)}</td>
          <td class="num ${row.averageMargin >= 0 ? 'pos' : 'neg'}">${row.averageMargin >= 0 ? '+' : ''}${row.averageMargin.toFixed(1)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
      <div class="grid-3">${BOT_REGISTRY.map((bot) => `<div class="muted"><strong>${escapeHtml(bot.name)}</strong> · ${escapeHtml(bot.strategy)}</div>`).join('')}</div>
    </section>`;
  bindNumber('lb-seed', 'lbSeed', ctx);
  root.querySelector('#lb-run').addEventListener('click', () => {
    ctx.state.lbSeed = Number(root.querySelector('#lb-seed').value);
    ctx.state.lbRows = runLeaderboard(ctx.state.lbSeed);
    ctx.rerender();
  });
}

function resultText(role) {
  return role === 'compared' ? 'won it' : role === 'opponent' ? 'opponent won' : 'unclaimed';
}

export function renderVersionComparison(root, ctx) {
  ctx.state.verX ??= 'taktik';
  ctx.state.verY ??= 'endgame';
  ctx.state.verOpponents ??= ['sprint', 'marge', 'ledger'];
  ctx.state.verSeed ??= 7;
  const optionSelect = (id, label, selected) => `<label class="field">${label}<select id="${id}">${botOptions(selected)}</select></label>`;
  root.innerHTML = `<section class="card">
    <div class="controls">${optionSelect('ver-x', 'Version X', ctx.state.verX)}${optionSelect('ver-y', 'Version Y', ctx.state.verY)}
      ${ctx.state.verOpponents.map((id, index) => optionSelect(`ver-opp-${index}`, `Opponent ${index + 1}`, id)).join('')}
      ${numberField('ver-seed', 'Base seed', ctx.state.verSeed)}<button class="btn btn-primary" id="ver-run">Run comparison</button>
    </div>
    <p class="muted">X and Y face the same three opponents on the same seeds, with the compared bot always in the A slot.</p>
    ${ctx.state.verX === ctx.state.verY ? '<div class="notice err">Choose two different bots to compare.</div>' : ''}
    <div id="ver-results"></div>
  </section>`;
  const invalidate = () => { ctx.state.verResult = null; };
  for (const [id, key] of [['ver-x', 'verX'], ['ver-y', 'verY']]) root.querySelector(`#${id}`).addEventListener('change', (event) => { ctx.state[key] = event.target.value; invalidate(); ctx.rerender(); });
  ctx.state.verOpponents.forEach((_, index) => root.querySelector(`#ver-opp-${index}`).addEventListener('change', (event) => { ctx.state.verOpponents[index] = event.target.value; invalidate(); ctx.rerender(); }));
  bindNumber('ver-seed', 'verSeed', ctx, invalidate);
  const run = () => {
    if (ctx.state.verX === ctx.state.verY) return;
    ctx.state.verResult = compareBotVersions(ctx.state.verX, ctx.state.verY, ctx.state.verOpponents, ctx.state.verSeed);
    ctx.rerender();
  };
  root.querySelector('#ver-run').addEventListener('click', run);
  if (!ctx.state.verResult && ctx.state.verX !== ctx.state.verY) ctx.state.verResult = compareBotVersions(ctx.state.verX, ctx.state.verY, ctx.state.verOpponents, ctx.state.verSeed);
  const result = ctx.state.verResult;
  if (!result) return;
  const changed = result.changedOrders;
  root.querySelector('#ver-results').innerHTML = `<div class="grid-3">
    <div class="stat"><b>${result.totals.x}</b><span>X total</span></div><div class="stat"><b>${result.totals.y}</b><span>Y total</span></div>
    <div class="stat"><b class="${result.totals.difference >= 0 ? 'pos' : 'neg'}">${result.totals.difference >= 0 ? '+' : ''}${result.totals.difference}</b><span>Difference</span></div></div>
    <div class="table-wrap"><table class="data"><thead><tr><th>Opponent</th><th>Seed</th><th>X score</th><th>X result</th><th>Y score</th><th>Y result</th><th>Difference</th></tr></thead><tbody>
      ${result.matches.map((match) => `<tr><td>${escapeHtml(match.opponentName)}</td><td class="num">${match.seed}</td><td class="num">${match.xScore}</td><td>${match.xResult}</td><td class="num">${match.yScore}</td><td>${match.yResult}</td><td class="num ${match.difference >= 0 ? 'pos' : 'neg'}">${match.difference >= 0 ? '+' : ''}${match.difference}</td></tr>`).join('')}
    </tbody></table></div><h3>Changed orders (${changed.length} of 180)</h3>
    <div class="changed-list">${changed.slice(0, 60).map((item) => `<div class="change-row">vs ${escapeHtml(item.opponentName)} · Leg ${item.leg} · Order ${item.index} · size ${item.size} ceiling ${item.ceiling} — X: ${resultText(item.x.role)} (bid ${escapeHtml(item.x.bid)}; profit ${item.x.profit}) → Y: ${resultText(item.y.role)} (bid ${escapeHtml(item.y.bid)}; profit ${item.y.profit})</div>`).join('')}${changed.length > 60 ? `<div class="muted">+${changed.length - 60} more</div>` : ''}</div>`;
}

const stateFields = [
  ['order.size', 'Order capacity units (1–5).'], ['order.ceiling', 'Maximum bid for this order.'],
  ['size', 'Convenience copy of order.size.'], ['ceiling', 'Convenience copy of order.ceiling.'],
  ['cost', 'Cost floor: 3 × size.'], ['costPerUnit', 'Fixed cost per capacity unit (3).'],
  ['capacity', 'Your remaining capacity this leg.'], ['score', 'Your score so far this leg.'],
  ['index', 'Order number, from 1 to 30.'], ['ordersLeft', 'Orders remaining, including this one.'],
  ['leg', 'Current leg, 1 or 2.'], ['seat', 'Current seat, 1 or 2.'], ['rng', 'Seeded random function for deterministic choices.'],
];

export function renderDeveloper(root, ctx) {
  ctx.state.devJson ??= '';
  root.innerHTML = `<div class="dev-grid">
    <section class="card"><h2>Bot interface</h2><p>A bot is a JavaScript <code>bid(state)</code> function. Return an integer bid or <code>null</code> to pass.</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>Field</th><th>Meaning</th></tr></thead><tbody>${stateFields.map(([field, meaning]) => `<tr><td class="num">${escapeHtml(field)}</td><td>${escapeHtml(meaning)}</td></tr>`).join('')}</tbody></table></div>
      <p><strong>Bid rules</strong></p><ul><li>Bid is an integer greater than cost (3 × size), at most ceiling, and capacity must cover size.</li><li>Lowest valid bid wins; equal bids go to Seat 1. Winner earns bid minus cost and spends size capacity.</li></ul>
      <pre class="code">export function bidMyBot(state) {
  if (state.capacity &lt; state.size) return null;
  const bid = Math.floor(state.ceiling * 0.65);
  return bid &gt; state.cost ? bid : null;
}</pre>
      <p><strong>Add a bot</strong>: add its function in <code>game/src/bots.js</code>, then add <code>{id, name, tagline, strategy, bid}</code> to <code>BOT_REGISTRY</code>. It appears in every select and the leaderboard.</p>
      <p class="muted">Use <code>state.rng</code>, never Math.random. The same seed and bots produce the same log and hash.</p>
    </section>
    <section class="card"><h2>Duel log JSON</h2><div class="controls">
      <button class="btn btn-primary" id="dev-export">Export current duel</button><button class="btn btn-ghost" id="dev-copy">Copy JSON</button>
      <label class="field">Import JSON file<input id="dev-file" type="file" accept="application/json,.json"></label>
      <button class="btn" id="dev-import">Import into Replay</button></div>
      ${ctx.state.devNotice ? `<p class="notice ${ctx.state.devNotice.kind === 'ok' ? 'ok' : 'err'}">${escapeHtml(ctx.state.devNotice.text)}</p>` : ''}
      <textarea class="json-box" id="dev-json" aria-label="Duel log JSON">${escapeHtml(ctx.state.devJson)}</textarea>
      <p class="muted">Import verifies the log hash; tampered logs are rejected.</p>
    </section>
  </div>`;
  const textarea = root.querySelector('#dev-json');
  textarea.addEventListener('input', () => { ctx.state.devJson = textarea.value; });
  root.querySelector('#dev-export').addEventListener('click', () => {
    const log = ctx.currentLog();
    const json = exportDuelLogJson(log);
    ctx.state.devJson = json;
    textarea.value = json;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `botarena-duel-seed${log.seed}.json`;
    link.click();
    URL.revokeObjectURL(url);
  });
  root.querySelector('#dev-copy').addEventListener('click', async () => {
    textarea.focus();
    textarea.select();
    try { await navigator.clipboard.writeText(textarea.value); }
    catch { document.execCommand('copy'); }
  });
  root.querySelector('#dev-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (file) { ctx.state.devJson = await file.text(); textarea.value = ctx.state.devJson; }
  });
  root.querySelector('#dev-import').addEventListener('click', () => {
    try {
      const log = importDuelLogJson(textarea.value);
      ctx.state.devJson = textarea.value;
      ctx.state.devNotice = { kind: 'ok', text: `Imported seed ${log.seed}, hash ${log.hash} verified — loaded in Replay.` };
      ctx.loadReplayLog(log);
    } catch (error) {
      ctx.state.devNotice = { kind: 'err', text: error instanceof Error ? error.message : String(error) };
      ctx.rerender();
    }
  });
}
