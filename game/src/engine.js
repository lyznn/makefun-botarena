import { BOT_REGISTRY, botById } from './bots.js';
export { BOT_REGISTRY, botById };

// FNV-1a over strings gives numeric and textual seeds a stable 32-bit state.
function hashSeed(seed) {
  const text = String(seed);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 0x9e3779b9;
}

export function createSeededRandom(seed) {
  let value = typeof seed === 'number' ? (seed >>> 0) || 0x9e3779b9 : hashSeed(seed);
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 0x100000000;
  };
}

export function generateOrderSequence(seed) {
  const random = createSeededRandom(seed);
  return Array.from({ length: 30 }, () => ({ size: 1 + Math.floor(random() * 5), ceiling: 8 + Math.floor(random() * 21) }));
}

export function validateBid(bid, order, capacity) {
  if (bid === null || bid === 'pass') return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'bid must be an integer' };
  if (bid <= 3 * order.size) return { valid: false, reason: 'bid at or below cost' };
  if (bid > order.ceiling) return { valid: false, reason: 'bid above ceiling' };
  if (capacity < order.size) return { valid: false, reason: 'insufficient capacity' };
  return { valid: true, reason: 'valid' };
}

function resolveBot(bot) {
  return typeof bot === 'string' ? botById(bot) : bot;
}

function randomFor(seed, botId, leg, index) {
  return createSeededRandom(`${seed}:${botId}:${leg}:${index}`);
}

export function explainOrderResult(entry) {
  const [seat1, seat2] = entry.seats;
  if (entry.winnerSeat === null) return `No valid bid: Seat 1 ${seat1.reason}; Seat 2 ${seat2.reason}.`;
  if (seat1.valid && seat2.valid && seat1.bid === seat2.bid) return `Tie at ${seat1.bid}; Seat 1 wins by priority.`;
  if (seat1.valid && seat2.valid) return `Lower valid bid wins: ${entry.winner} bid ${entry.seats[entry.winnerSeat - 1].bid}.`;
  const other = entry.winnerSeat === 1 ? seat2 : seat1;
  return `Only valid bid wins; other seat ${other.reason}.`;
}

export function playLeg(bot1, bot2, sequence, leg = 1, options = {}) {
  bot1 = resolveBot(bot1);
  bot2 = resolveBot(bot2);
  let capacities = [24, 24];
  let scores = [0, 0];
  const orders = sequence.map((order, index) => {
    const bots = [bot1, bot2];
    const bids = bots.map((bot, seat) => bot.bid({ order: { ...order }, size: order.size, ceiling: order.ceiling, cost: 3 * order.size, costPerUnit: 3, capacity: capacities[seat], score: scores[seat], index: index + 1, ordersLeft: sequence.length - index, leg, seat: seat + 1, rng: randomFor(options.seed ?? 1, bot.id, leg, index + 1) }));
    const checks = bids.map((bid, seat) => validateBid(bid, order, capacities[seat]));
    let winnerSeat = null;
    if (checks[0].valid && checks[1].valid) winnerSeat = bids[0] <= bids[1] ? 1 : 2;
    else if (checks[0].valid) winnerSeat = 1;
    else if (checks[1].valid) winnerSeat = 2;
    const profit = winnerSeat === null ? 0 : bids[winnerSeat - 1] - 3 * order.size;
    if (winnerSeat !== null) {
      capacities[winnerSeat - 1] -= order.size;
      scores[winnerSeat - 1] += profit;
    }
    const entry = { leg, index: index + 1, size: order.size, ceiling: order.ceiling, cost: 3 * order.size,
      seats: bots.map((bot, seat) => ({ botId: bot.id, botName: bot.name ?? bot.id, bid: bids[seat], ...checks[seat], capacityAfter: capacities[seat], scoreAfter: scores[seat] })),
      winner: winnerSeat === null ? null : bots[winnerSeat - 1].id, winnerSeat, profit, capacityAfter: [...capacities], scoreAfter: [...scores], totalsAfter: { A: 0, B: 0 }, explanation: '' };
    entry.explanation = explainOrderResult(entry);
    return entry;
  });
  return { leg, seat1BotId: bot1.id, seat2BotId: bot2.id, orders, scores: [...scores], capacities: [...capacities] };
}

export function playDuel(botA, botB, seed = 1) {
  botA = resolveBot(botA); botB = resolveBot(botB);
  const sequence = generateOrderSequence(seed);
  const first = playLeg(botA, botB, sequence, 1, { seed });
  const second = playLeg(botB, botA, sequence, 2, { seed });
  const legs = [first, second];
  let scoreA = 0, scoreB = 0;
  for (const entry of first.orders) {
    if (entry.winner === botA.id) scoreA += entry.profit;
    if (entry.winner === botB.id) scoreB += entry.profit;
    entry.totalsAfter = { A: scoreA, B: scoreB };
  }
  for (const entry of second.orders) {
    if (entry.winner === botA.id) scoreA += entry.profit;
    if (entry.winner === botB.id) scoreB += entry.profit;
    entry.totalsAfter = { A: scoreA, B: scoreB };
  }
  const totals = { [botA.id]: scoreA, [botB.id]: scoreB };
  const winnerId = scoreA === scoreB ? null : scoreA > scoreB ? botA.id : botB.id;
  const log = { version: 1, seed, botA: botA.id, botB: botB.id, botAName: botA.name ?? botA.id, botBName: botB.name ?? botB.id, seatPriority: 1, sequence, orders: [...first.orders, ...second.orders], legs, totals, scoreA, scoreB, winner: winnerId, winnerId };
  log.hash = duelLogHash(log);
  return log;
}

export function canonicalDuelLog(log) { const copy = { ...log }; delete copy.hash; return JSON.stringify(copy); }
export function duelLogHash(log) { let hash = 2166136261; for (const char of canonicalDuelLog(log)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); } return `#${(hash >>> 0).toString(16).padStart(8, '0')}`; }
export function exportDuelLogJson(log) { return JSON.stringify(log, null, 2); }
export function importDuelLogJson(text) { let log; try { log = JSON.parse(text); } catch { throw new Error('Invalid duel log JSON'); } if (log?.version !== 1 || log.seed === undefined || !log.botA || !log.botB || !Array.isArray(log.orders) || log.orders.length !== 60 || !Array.isArray(log.sequence) || log.sequence.length !== 30) throw new Error('Invalid duel log shape'); if (log.hash !== duelLogHash(log)) throw new Error('Duel log hash mismatch'); return log; }

export function runLeaderboard(baseSeed = 1) {
  const rows = BOT_REGISTRY.map((bot) => ({ id: bot.id, bot: bot.name, tagline: bot.tagline, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreTotal: 0, marginTotal: 0 }));
  for (let i = 0; i < BOT_REGISTRY.length; i++) for (let j = i + 1; j < BOT_REGISTRY.length; j++) for (let swap = 0; swap < 2; swap++) {
    const a = BOT_REGISTRY[i], b = BOT_REGISTRY[j], log = playDuel(swap ? b : a, swap ? a : b, Number(baseSeed) + i * 31 + j * 7 + swap);
    for (const [row, own, other] of [[rows[i], log.scoreA, log.scoreB], [rows[j], log.scoreB, log.scoreA]]) { row.played++; row.scoreTotal += own; row.marginTotal += own - other; }
    const rowA = rows[i], rowB = rows[j];
    if (log.scoreA === log.scoreB) { rowA.draws++; rowB.draws++; rowA.points++; rowB.points++; }
    else { const winner = log.scoreA > log.scoreB ? rowA : rowB, loser = winner === rowA ? rowB : rowA; winner.wins++; winner.points += 3; loser.losses++; }
  }
  return rows.map((row) => ({ ...row, averageScore: row.scoreTotal / row.played, averageMargin: row.marginTotal / row.played })).sort((a, b) => b.points - a.points || b.averageScore - a.averageScore);
}

export function compareBotVersions(x, y, opponents, baseSeed = 1) {
  x = resolveBot(x); y = resolveBot(y);
  const matches = opponents.map((item, index) => {
    const opponent = resolveBot(item), seed = Number(baseSeed) + index;
    const xLog = playDuel(x, opponent, seed), yLog = playDuel(y, opponent, seed);
    const result = (score, other) => score > other ? 'W' : score < other ? 'L' : 'D';
    return { opponent: opponent.id, opponentName: opponent.name ?? opponent.id, seed, xScore: xLog.scoreA, yScore: yLog.scoreA, opponentScoreVsX: xLog.scoreB, opponentScoreVsY: yLog.scoreB, difference: xLog.scoreA - yLog.scoreA, xResult: result(xLog.scoreA, xLog.scoreB), yResult: result(yLog.scoreA, yLog.scoreB), xLog, yLog };
  });
  const changedOrders = [];
  for (const match of matches) for (let i = 0; i < 60; i++) {
    const a = match.xLog.orders[i], b = match.yLog.orders[i];
    const role = (entry, comparedId) => entry.winner === null ? null : entry.winner === comparedId ? 'compared' : 'opponent';
    const xRole = role(a, x.id), yRole = role(b, y.id);
    const xBid = a.seats.find((seat) => seat.botId === x.id).bid, yBid = b.seats.find((seat) => seat.botId === y.id).bid;
    const xProfit = xRole === 'compared' ? a.profit : 0, yProfit = yRole === 'compared' ? b.profit : 0;
    if (xRole !== yRole || xProfit !== yProfit) changedOrders.push({ opponent: match.opponent, opponentName: match.opponentName, leg: a.leg, index: a.index, size: a.size, ceiling: a.ceiling, cost: a.cost, x: { role: xRole, winner: a.winner, profit: xProfit, bid: xBid }, y: { role: yRole, winner: b.winner, profit: yProfit, bid: yBid } });
  }
  const totals = matches.reduce((sum, match) => ({ x: sum.x + match.xScore, y: sum.y + match.yScore }), { x: 0, y: 0 });
  return { x: x.id, y: y.id, matches, changedOrders, totals: { ...totals, difference: totals.x - totals.y } };
}
