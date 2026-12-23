// Strategies receive only the public order and the bot's own state.
function legalBid(state, bid) {
  return Number.isInteger(bid) && bid > state.cost && bid <= state.ceiling && state.capacity >= state.size
    ? bid
    : null;
}

export function bidSprintLowVolume(state) {
  const bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.floor(0.52 * state.ceiling)));
  return legalBid(state, bid);
}

export function bidMargeForMargin(state) {
  const bid = Math.floor(0.74 * state.ceiling);
  return bid - state.cost >= 4 ? legalBid(state, bid) : null;
}

export function bidTaktikAdaptive(state) {
  const pace = state.capacity / Math.max(1, state.ordersLeft);
  const fraction = pace < 0.6 ? 0.80 : pace < 1.0 ? 0.68 : 0.56;
  const bid = Math.floor(fraction * state.ceiling);
  return bid - state.cost >= 2 ? legalBid(state, bid) : null;
}

export function bidZufallFixSeededRandom(state) {
  if (state.capacity < state.size || state.ceiling <= state.cost) return null;
  if (state.rng() < 0.15) return null;
  return state.cost + 1 + Math.floor(state.rng() * (state.ceiling - state.cost));
}

export function bidLedgerValuePerCapacity(state) {
  const bid = Math.floor(0.70 * state.ceiling);
  return (bid - state.cost) / state.size >= 2.2 ? legalBid(state, bid) : null;
}

export function bidEndgameCapacityHoarder(state) {
  let bid;
  if (state.ordersLeft > 12) {
    bid = Math.floor(0.82 * state.ceiling);
    if (bid - state.cost < 6) return null;
  } else if (state.ordersLeft > 5) {
    bid = Math.floor(0.66 * state.ceiling);
    if (bid - state.cost < 2) return null;
  } else {
    bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.floor(0.50 * state.ceiling)));
  }
  return legalBid(state, bid);
}

export const BOT_REGISTRY = [
  { id: 'sprint', name: 'Sprint', tagline: 'Low bids, high volume', strategy: 'Bids near the cost floor to win many orders.', bid: bidSprintLowVolume },
  { id: 'marge', name: 'Marge', tagline: 'Margin first', strategy: 'Bids at 74% of ceiling when profit is at least four.', bid: bidMargeForMargin },
  { id: 'taktik', name: 'Taktik', tagline: 'Adaptive pacing', strategy: 'Raises bids when capacity is scarce and spends cheaply when abundant.', bid: bidTaktikAdaptive },
  { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'Seeded surprise', strategy: 'Passes occasionally and otherwise chooses a seeded legal bid.', bid: bidZufallFixSeededRandom },
  { id: 'ledger', name: 'Ledger', tagline: 'Value per capacity', strategy: 'Requires at least 2.2 profit per capacity unit.', bid: bidLedgerValuePerCapacity },
  { id: 'endgame', name: 'Endgame', tagline: 'Late capacity push', strategy: 'Hoard capacity early, then lower bids late.', bid: bidEndgameCapacityHoarder },
];

export function botById(id) {
  return BOT_REGISTRY.find((bot) => bot.id === id) ?? BOT_REGISTRY[0];
}
