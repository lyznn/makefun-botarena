import assert from 'node:assert/strict';
import {
  BOT_REGISTRY,
  canonicalDuelLog,
  compareBotVersions,
  createSeededRandom,
  exportDuelLogJson,
  generateOrderSequence,
  importDuelLogJson,
  playDuel,
  playLeg,
  runLeaderboard,
  validateBid,
} from './game/src/engine.js';
import { bidZufallFixSeededRandom } from './game/src/bots.js';

function pass(message) {
  console.log(`PASS ${message}`);
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function assertOrdersValid(sequence) {
  for (const order of sequence) {
    assert(Number.isInteger(order.size) && order.size >= 1 && order.size <= 5);
    assert(Number.isInteger(order.ceiling) && order.ceiling >= 8 && order.ceiling <= 28);
  }
}

function verifyDuelRules(log) {
  assert.equal(log.orders.length, 60);
  const earned = { A: 0, B: 0 };
  const seatBots = [log.botA, log.botB];

  for (const leg of log.legs) {
    const legScores = [0, 0];
    for (const entry of leg.orders) {
      const validSeats = entry.seats.filter((seat) => seat.valid);
      for (const seat of validSeats) {
        assert(Number.isInteger(seat.bid));
        assert(seat.bid > entry.cost);
        assert(seat.bid <= entry.ceiling);
      }

      let expectedSeat = null;
      if (validSeats.length === 1) expectedSeat = entry.seats.indexOf(validSeats[0]) + 1;
      if (validSeats.length === 2) expectedSeat = entry.seats[0].bid <= entry.seats[1].bid ? 1 : 2;
      assert.equal(entry.winnerSeat, expectedSeat);

      if (expectedSeat === null) {
        assert.equal(entry.winner, null);
        assert.equal(entry.profit, 0);
      } else {
        const winner = entry.seats[expectedSeat - 1];
        assert.equal(entry.winner, winner.botId);
        assert.equal(entry.profit, winner.bid - entry.cost);
        legScores[expectedSeat - 1] += entry.profit;
      }

      for (let seatIndex = 0; seatIndex < 2; seatIndex++) {
        const before = entry.index === 1 ? 24 : leg.orders[entry.index - 2].capacityAfter[seatIndex];
        const after = entry.capacityAfter[seatIndex];
        assert(after >= 0);
        assert.equal(after, before - (expectedSeat === seatIndex + 1 ? entry.size : 0));
      }
      assert.deepEqual(entry.scoreAfter, legScores);
    }
    assert.deepEqual(leg.scores, legScores);
  }

  for (const entry of log.orders) {
    if (entry.winner === log.botA) earned.A += entry.profit;
    if (entry.winner === log.botB) earned.B += entry.profit;
  }
  assert.equal(log.scoreA, earned.A);
  assert.equal(log.scoreB, earned.B);
  assert.equal(log.winnerId, log.scoreA === log.scoreB ? null : log.scoreA > log.scoreB ? log.botA : log.botB);
  assert.deepEqual(log.orders.at(-1).totalsAfter, { A: log.scoreA, B: log.scoreB });
}

// 1. Order sequence bounds and reproducibility.
for (const seed of [1, 7, 42, 99, 2026]) {
  const sequence = generateOrderSequence(seed);
  assert.equal(sequence.length, 30);
  assertOrdersValid(sequence);
  assert.deepEqual(sequence, generateOrderSequence(seed));
}
assert.notDeepEqual(generateOrderSequence(7), generateOrderSequence(8));
pass('orders: bounds and deterministic sequences');

// 2. Complete log determinism, including seeded Zufall-fix.
const sprintLog = playDuel('sprint', 'taktik', 7);
const sprintAgain = playDuel('sprint', 'taktik', 7);
assert.equal(canonicalDuelLog(sprintLog), canonicalDuelLog(sprintAgain));
assert.equal(sprintLog.hash, sprintAgain.hash);
assert.deepEqual(sprintLog, sprintAgain);
assert.deepEqual(playDuel('zufall-fix', 'taktik', 13), playDuel('zufall-fix', 'taktik', 13));
assert.notEqual(sprintLog.hash, playDuel('sprint', 'taktik', 8).hash);
pass('determinism: logs and seeded random bots');

// 3. Rules across every ordered bot pair and multiple seeds.
for (const a of BOT_REGISTRY) for (const b of BOT_REGISTRY) for (const seed of [3, 11]) verifyDuelRules(playDuel(a.id, b.id, seed));
pass('rules: bids, winners, profits, capacity, scores, totals');

// 4. Seat swap, reset, and shared sequence.
assert.equal(sprintLog.legs[0].seat1BotId, sprintLog.botA);
assert.equal(sprintLog.legs[0].seat2BotId, sprintLog.botB);
assert.equal(sprintLog.legs[1].seat1BotId, sprintLog.botB);
assert.equal(sprintLog.legs[1].seat2BotId, sprintLog.botA);
for (let i = 0; i < 30; i++) {
  const first = sprintLog.orders[i], second = sprintLog.orders[i + 30];
  assert.equal(first.size, second.size);
  assert.equal(first.ceiling, second.ceiling);
  if (i === 0) for (const entry of [first, second]) assert(entry.capacityAfter.every((capacity, seat) => capacity === 24 - (entry.winnerSeat === seat + 1 ? entry.size : 0)));
}
pass('seat swap: seats, fresh capacity, shared orders');

// 5. Custom strategy stubs exercise ties and edge conditions.
const tieA = { id: 'tie-a', name: 'Tie A', bid: () => 10 };
const tieB = { id: 'tie-b', name: 'Tie B', bid: () => 10 };
const tied = playDuel(tieA, tieB, 1);
const validTies = tied.orders.filter((entry) => entry.seats.every((seat) => seat.valid));
assert(validTies.length > 0);
assert(validTies.every((entry) => entry.winnerSeat === 1 && entry.explanation.includes('Seat 1')));
const passBot = { id: 'passer', bid: () => null };
const costBot = { id: 'cost', bid: (state) => state.cost };
const highBot = { id: 'high', bid: (state) => state.ceiling + 1 };
const fractionalBot = { id: 'fractional', bid: () => 4.5 };
const fiveOrders = Array.from({ length: 30 }, () => ({ size: 5, ceiling: 28 }));
const capacityBot = { id: 'capacity', bid: (state) => state.cost + 1 };
assert(playLeg(costBot, passBot, [{ size: 1, ceiling: 8 }]).orders[0].seats[0].reason.includes('cost'));
assert(playLeg(highBot, passBot, [{ size: 1, ceiling: 8 }]).orders[0].seats[0].reason.includes('ceiling'));
assert(playLeg(fractionalBot, passBot, [{ size: 1, ceiling: 8 }]).orders[0].seats[0].reason.includes('integer'));
const capacityLeg = playLeg(capacityBot, passBot, fiveOrders);
assert(capacityLeg.orders.slice(5).every((entry) => entry.seats[0].reason.includes('capacity')));
const unclaimed = playDuel(passBot, passBot, 4);
assert(unclaimed.orders.every((entry) => entry.winner === null && entry.profit === 0));
assert.equal(unclaimed.winnerId, null);
pass('stub bots: tie priority, invalid bids, capacity, passes');

// 6. Public bid validator cases.
const order = { size: 2, ceiling: 12 };
assert.equal(validateBid('pass', order, 2).reason, 'pass');
assert.equal(validateBid(null, order, 2).reason, 'pass');
assert.equal(validateBid(4.5, order, 2).valid, false);
assert.equal(validateBid(6, order, 2).valid, false);
assert.equal(validateBid(13, order, 2).valid, false);
assert.equal(validateBid(7, order, 1).valid, false);
assert.equal(validateBid(7, order, 2).valid, true);
pass('validateBid: pass, malformed, bounds, capacity, valid');

// 7. Round-robin leaderboard accounting and sorting.
const leaderboard = runLeaderboard(7);
assert.equal(leaderboard.length, 6);
for (const row of leaderboard) {
  assert.equal(row.played, 10);
  assert.equal(row.wins + row.draws + row.losses, row.played);
  assert.equal(row.points, 3 * row.wins + row.draws);
  assert(Number.isFinite(row.averageScore) && row.averageScore > 0);
}
assert.equal(sum(leaderboard.map((row) => row.wins)), sum(leaderboard.map((row) => row.losses)));
for (let i = 1; i < leaderboard.length; i++) {
  assert(leaderboard[i - 1].points >= leaderboard[i].points);
  if (leaderboard[i - 1].points === leaderboard[i].points) assert(leaderboard[i - 1].averageScore >= leaderboard[i].averageScore);
}
pass('leaderboard: round-robin records, points, ordering');

// 8. Version comparisons reuse seeds and report genuine changed outcomes.
const comparison = compareBotVersions('taktik', 'endgame', ['sprint', 'marge', 'ledger'], 7);
assert.equal(comparison.matches.length, 3);
for (const match of comparison.matches) {
  assert.equal(playDuel('taktik', match.opponent, match.seed).scoreA, match.xScore);
  assert.equal(playDuel('endgame', match.opponent, match.seed).scoreA, match.yScore);
}
assert.equal(comparison.totals.x, sum(comparison.matches.map((match) => match.xScore)));
assert.equal(comparison.totals.y, sum(comparison.matches.map((match) => match.yScore)));
assert.equal(comparison.totals.difference, comparison.totals.x - comparison.totals.y);
assert(comparison.changedOrders.length > 0 && comparison.changedOrders.length <= 180);
for (const change of comparison.changedOrders) assert(change.x.role !== change.y.role || change.x.profit !== change.y.profit);
pass('version comparison: shared seeds, totals, changed orders');

// 9. JSON import round-trip and tamper checks.
const json = exportDuelLogJson(sprintLog);
const imported = importDuelLogJson(json);
assert.equal(imported.hash, sprintLog.hash);
assert.deepEqual(imported, sprintLog);
const tampered = JSON.parse(json);
tampered.scoreA++;
assert.throws(() => importDuelLogJson(JSON.stringify(tampered)), /hash mismatch/);
assert.throws(() => importDuelLogJson('not json'), /JSON/);
const truncated = JSON.parse(json);
truncated.orders.pop();
assert.throws(() => importDuelLogJson(JSON.stringify(truncated)), /shape/);
pass('export/import: round-trip, hash tamper, malformed inputs');

// 10. Every registered bot remains legal across representative states.
assert(BOT_REGISTRY.length >= 4);
assert.equal(new Set(BOT_REGISTRY.map((bot) => bot.id)).size, BOT_REGISTRY.length);
for (const bot of BOT_REGISTRY) for (const size of [1, 2, 3, 4, 5]) for (const ceiling of [8, 12, 16, 20, 24, 28]) for (const capacity of [0, 3, 24]) for (const ordersLeft of [1, 15, 30]) {
  const state = { order: { size, ceiling }, size, ceiling, cost: size * 3, costPerUnit: 3, capacity, score: 0, index: 1, ordersLeft, leg: 1, seat: 1, rng: createSeededRandom('grid') };
  const bid = bot.bid(state);
  assert(bid === null || validateBid(bid, state.order, capacity).valid, `${bot.id} returned invalid bid ${bid}`);
}
const randomState = (seed) => ({ size: 2, ceiling: 24, cost: 6, capacity: 24, ordersLeft: 20, rng: createSeededRandom(seed) });
assert.deepEqual(Array.from({ length: 20 }, () => bidZufallFixSeededRandom(randomState('same'))), Array.from({ length: 20 }, () => bidZufallFixSeededRandom(randomState('same'))));
const alphaSequence = Array.from({ length: 10 }, createSeededRandom('alpha'));
const betaSequence = Array.from({ length: 10 }, createSeededRandom('beta'));
assert.notDeepEqual(alphaSequence, betaSequence);
pass('bots: registry, legal state grid, seeded Zufall-fix');
