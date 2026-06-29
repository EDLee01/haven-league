import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { GameRuntime } from "./game.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const MATCHES_DIR = process.env.HAVEN_LEAGUE_DATA ?? path.join(ROOT, "data", "matches");

const memory = new Map<string, GameRuntime>();

export function ensureDataDir(): void {
  mkdirSync(MATCHES_DIR, { recursive: true });
}

function matchPath(matchId: string): string {
  return path.join(MATCHES_DIR, `${matchId}.json`);
}

export function saveMatch(game: GameRuntime): void {
  ensureDataDir();
  memory.set(game.matchId, game);
  writeFileSync(matchPath(game.matchId), JSON.stringify(game, null, 2), "utf-8");
}

export function loadMatch(matchId: string): GameRuntime {
  const cached = memory.get(matchId);
  if (cached) return cached;
  const file = matchPath(matchId);
  if (!existsSync(file)) throw new Error(`Match not found: ${matchId}`);
  const game = JSON.parse(readFileSync(file, "utf-8")) as GameRuntime;
  memory.set(matchId, game);
  return game;
}

export function listMatches(): Array<{ matchId: string; title: string; phase: string; updatedAt: string }> {
  ensureDataDir();
  const files = readdirSync(MATCHES_DIR).filter((f) => f.endsWith(".json"));
  return files.map((f) => {
    const game = JSON.parse(readFileSync(path.join(MATCHES_DIR, f), "utf-8")) as GameRuntime;
    return {
      matchId: game.matchId,
      title: game.title,
      phase: game.phase,
      updatedAt: game.updatedAt
    };
  });
}

export function updateMatch(matchId: string, fn: (game: GameRuntime) => GameRuntime): GameRuntime {
  const game = loadMatch(matchId);
  const next = fn(game);
  saveMatch(next);
  return next;
}
