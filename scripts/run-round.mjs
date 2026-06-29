#!/usr/bin/env node
/**
 * One round-robin step: ask Magi (headless) for each alive player's turn.
 * Requires: magi on PATH, haven-league MCP in ~/.magi-next/config.yaml
 *
 * Usage:
 *   HAVEN_MATCH_ID=match-xxx node scripts/run-round.mjs
 */

import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const matchId = process.env.HAVEN_MATCH_ID;
if (!matchId) {
  console.error("Set HAVEN_MATCH_ID");
  process.exit(1);
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const matchFile = path.join(ROOT, "data", "matches", `${matchId}.json`);
if (!existsSync(matchFile)) {
  console.error(`Match not found: ${matchFile}`);
  process.exit(1);
}

const game = JSON.parse(readFileSync(matchFile, "utf-8"));
const order = game.players.filter((p) => !p.bankrupt).map((p) => p.id);
const current = game.players[game.currentPlayerIndex];
if (!current || current.bankrupt) {
  console.log("No active player");
  process.exit(0);
}

const playerId = current.id;
const prompt = `Haven League match ${matchId}. You are player ${playerId}. Connect to haven-league MCP, call game_observe, then take exactly one legal turn sequence (roll, resolve buy/chance, end_turn). Stop when turn ends.`;

console.log(`→ Magi turn for ${playerId}...`);

const result = spawnSync("magi", ["-p", prompt], {
  env: {
    ...process.env,
    HAVEN_MATCH_ID: matchId,
    HAVEN_PLAYER_ID: playerId
  },
  stdio: "inherit",
  encoding: "utf-8"
});

process.exit(result.status ?? 1);
