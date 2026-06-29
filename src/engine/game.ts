import { randomInt } from "node:crypto";
import {
  BOARD_SIZE,
  GO_BONUS,
  STARTING_CASH,
  buildBoard,
  type GameEvent,
  type GameState,
  type Player,
  type PropertyTile
} from "./types.js";

export interface Ownership {
  [propertyId: string]: string;
}

export interface GameRuntime extends GameState {
  ownership: Ownership;
}

function nowIso(): string {
  return new Date().toISOString();
}

function pushEvent(game: GameRuntime, type: string, detail: string, playerId?: string, payload?: Record<string, unknown>): void {
  game.events.push({ at: nowIso(), type, playerId, detail, payload });
  if (game.events.length > 500) game.events.shift();
  game.updatedAt = nowIso();
}

export function createMatch(input: {
  matchId: string;
  title: string;
  players: Array<{ id: string; name: string; agentLabel?: string }>;
}): GameRuntime {
  const players: Player[] = input.players.map((p) => ({
    id: p.id,
    name: p.name,
    agentLabel: p.agentLabel,
    cash: STARTING_CASH,
    position: 0,
    bankrupt: false
  }));

  const game: GameRuntime = {
    matchId: input.matchId,
    title: input.title,
    phase: players.length >= 2 ? "running" : "waiting",
    board: buildBoard(),
    players,
    currentPlayerIndex: 0,
    turnNumber: 1,
    pending: { type: "none" },
    ownership: {},
    events: [],
    createdAt: nowIso(),
    updatedAt: nowIso()
  };

  pushEvent(game, "match_created", `Match ${input.title} started with ${players.length} players`);
  return game;
}

function currentPlayer(game: GameRuntime): Player {
  return game.players[game.currentPlayerIndex];
}

function alivePlayers(game: GameRuntime): Player[] {
  return game.players.filter((p) => !p.bankrupt);
}

function checkWinner(game: GameRuntime): void {
  const alive = alivePlayers(game);
  if (alive.length <= 1 && game.phase === "running") {
    game.phase = "finished";
    game.winnerId = alive[0]?.id;
    pushEvent(game, "match_finished", `Winner: ${alive[0]?.name ?? "none"}`, game.winnerId);
  }
}

function ownerOf(game: GameRuntime, propertyId: string): Player | undefined {
  const ownerId = game.ownership[propertyId];
  return game.players.find((p) => p.id === ownerId);
}

function pay(game: GameRuntime, from: Player, to: Player | null, amount: number, reason: string): void {
  from.cash -= amount;
  if (to) to.cash += amount;
  pushEvent(game, "payment", `${from.name} paid ${amount} (${reason})`, from.id, {
    to: to?.id,
    amount,
    reason
  });
  if (from.cash < 0) {
    from.bankrupt = true;
    pushEvent(game, "bankrupt", `${from.name} is bankrupt`, from.id);
    checkWinner(game);
  }
}

function resolveLanding(game: GameRuntime, player: Player): void {
  const tile = game.board[player.position];
  if (tile.kind === "go" && player.position === 0) {
    player.cash += GO_BONUS;
    pushEvent(game, "pass_go", `${player.name} collects ${GO_BONUS}`, player.id);
    game.pending = { type: "none" };
    return;
  }
  if (tile.kind === "tax" && tile.taxAmount) {
    pay(game, player, null, tile.taxAmount, tile.name);
    game.pending = { type: "none" };
    return;
  }
  if (tile.kind === "chance") {
    game.pending = { type: "draw_chance" };
    return;
  }
  if (tile.kind === "property" && tile.property) {
    const prop = tile.property;
    const owner = ownerOf(game, prop.id);
    if (!owner) {
      game.pending = { type: "buy_or_pass", property: prop };
      return;
    }
    if (owner.id !== player.id) {
      pay(game, player, owner, prop.rent, `rent for ${prop.name}`);
    }
    game.pending = { type: "none" };
    return;
  }
  game.pending = { type: "none" };
}

export function rollDice(game: GameRuntime, playerId: string): GameRuntime {
  if (game.phase !== "running") throw new Error("Match not running");
  if (game.pending.type !== "none") throw new Error(`Resolve pending ${game.pending.type} first`);
  const player = currentPlayer(game);
  if (player.id !== playerId) throw new Error(`Not ${playerId}'s turn (current: ${player.id})`);
  if (player.bankrupt) throw new Error("Current player is bankrupt");

  const d1 = randomInt(1, 7);
  const d2 = randomInt(1, 7);
  const total = d1 + d2;
  game.lastRoll = { dice: [d1, d2], total };

  const oldPos = player.position;
  player.position = (player.position + total) % BOARD_SIZE;
  if (player.position < oldPos && oldPos !== 0) {
    player.cash += GO_BONUS;
    pushEvent(game, "pass_go", `${player.name} passes GO (+${GO_BONUS})`, player.id);
  }

  pushEvent(game, "roll", `${player.name} rolled ${d1}+${d2}=${total} → ${game.board[player.position].name}`, player.id, {
    dice: [d1, d2],
    total,
    tile: game.board[player.position].name
  });

  resolveLanding(game, player);
  return game;
}

export function buyProperty(game: GameRuntime, playerId: string): GameRuntime {
  if (game.pending.type !== "buy_or_pass") throw new Error("Nothing to buy");
  const player = currentPlayer(game);
  if (player.id !== playerId) throw new Error(`Not ${playerId}'s turn`);
  const prop = game.pending.property;
  if (player.cash < prop.price) throw new Error("Insufficient cash");
  player.cash -= prop.price;
  game.ownership[prop.id] = player.id;
  pushEvent(game, "buy", `${player.name} bought ${prop.name} for ${prop.price}`, player.id, {
    propertyId: prop.id
  });
  game.pending = { type: "none" };
  return game;
}

export function passProperty(game: GameRuntime, playerId: string): GameRuntime {
  if (game.pending.type !== "buy_or_pass") throw new Error("Nothing to pass");
  const player = currentPlayer(game);
  if (player.id !== playerId) throw new Error(`Not ${playerId}'s turn`);
  pushEvent(game, "pass_buy", `${player.name} passed on ${game.pending.property.name}`, player.id);
  game.pending = { type: "none" };
  return game;
}

export function drawChance(game: GameRuntime, playerId: string): GameRuntime {
  if (game.pending.type !== "draw_chance") throw new Error("No chance card pending");
  const player = currentPlayer(game);
  if (player.id !== playerId) throw new Error(`Not ${playerId}'s turn`);

  const cards: Array<
    | { text: string; cash: number }
    | { text: string; moveToGo: true }
  > = [
    { text: "Bank error in your favor", cash: 50 },
    { text: "Pay hospital fees", cash: -50 },
    { text: "Advance to GO", moveToGo: true },
    { text: "Street repairs", cash: -25 }
  ];
  const card = cards[randomInt(0, cards.length)]!;
  if ("moveToGo" in card) {
    player.position = 0;
    player.cash += GO_BONUS;
    pushEvent(game, "chance", `${player.name}: ${card.text}`, player.id);
  } else if (card.cash > 0) {
    player.cash += card.cash;
    pushEvent(game, "chance", `${player.name}: ${card.text} (+${card.cash})`, player.id);
  } else {
    pay(game, player, null, -card.cash, card.text);
  }
  game.pending = { type: "none" };
  return game;
}

export function endTurn(game: GameRuntime, playerId: string): GameRuntime {
  if (game.phase !== "running") throw new Error("Match not running");
  if (game.pending.type !== "none") throw new Error(`Resolve pending ${game.pending.type} before end_turn`);
  const player = currentPlayer(game);
  if (player.id !== playerId) throw new Error(`Not ${playerId}'s turn`);

  pushEvent(game, "end_turn", `${player.name} ended turn`, player.id);

  let next = game.currentPlayerIndex;
  do {
    next = (next + 1) % game.players.length;
    if (next === game.currentPlayerIndex) break;
  } while (game.players[next]?.bankrupt);

  game.currentPlayerIndex = next;
  game.turnNumber += 1;
  game.lastRoll = undefined;
  checkWinner(game);
  return game;
}

export function publicView(game: GameRuntime): GameState & { ownership: Ownership } {
  const { ownership, ...rest } = game;
  return { ...rest, ownership: { ...ownership } };
}

export function observeForPlayer(game: GameRuntime, playerId: string): Record<string, unknown> {
  const you = game.players.find((p) => p.id === playerId);
  const current = currentPlayer(game);
  return {
    matchId: game.matchId,
    title: game.title,
    phase: game.phase,
    turnNumber: game.turnNumber,
    you,
    currentPlayer: { id: current.id, name: current.name },
    isYourTurn: current.id === playerId && !you?.bankrupt,
    pending: game.pending,
    lastRoll: game.lastRoll,
    board: game.board.map((t) => ({
      index: t.index,
      name: t.name,
      kind: t.kind,
      property: t.property
        ? {
            ...t.property,
            ownerId: game.ownership[t.property.id] ?? null
          }
        : undefined
    })),
    players: game.players.map((p) => ({
      id: p.id,
      name: p.name,
      cash: p.cash,
      position: p.position,
      bankrupt: p.bankrupt,
      tile: game.board[p.position]?.name
    })),
    recentEvents: game.events.slice(-8),
    allowedActions: allowedActions(game, playerId)
  };
}

export function allowedActions(game: GameRuntime, playerId: string): string[] {
  if (game.phase !== "running") return ["observe"];
  const current = currentPlayer(game);
  if (current.id !== playerId || current.bankrupt) return ["observe"];
  const actions = ["observe"];
  if (game.pending.type === "buy_or_pass") {
    actions.push("buy_property", "pass_property");
    return actions;
  }
  if (game.pending.type === "draw_chance") {
    actions.push("draw_chance");
    return actions;
  }
  if (game.pending.type === "none") {
    if (!game.lastRoll) actions.push("roll");
    else actions.push("end_turn");
  }
  return actions;
}

export function commentatorFeed(game: GameRuntime, limit = 15): GameEvent[] {
  return game.events.slice(-limit);
}

export function totalAssets(game: GameRuntime, playerId: string): number {
  const player = game.players.find((p) => p.id === playerId);
  if (!player) return 0;
  let assets = player.cash;
  for (const [propId, ownerId] of Object.entries(game.ownership)) {
    if (ownerId === playerId) {
      const tile = game.board.find((t) => t.property?.id === propId);
      if (tile?.property) assets += tile.property.price;
    }
  }
  return assets;
}

export type { PropertyTile, GameEvent };
