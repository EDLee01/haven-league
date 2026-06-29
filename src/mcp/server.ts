#!/usr/bin/env node
/**
 * Haven League MCP server — Magi players connect via ~/.magi-next/config.yaml
 *
 * Env:
 *   HAVEN_MATCH_ID  — default match for tools
 *   HAVEN_PLAYER_ID — which seat this Magi agent plays
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema
} from "@modelcontextprotocol/sdk/types.js";
import {
  buyProperty,
  commentatorFeed,
  createMatch,
  drawChance,
  endTurn,
  observeForPlayer,
  passProperty,
  publicView,
  rollDice
} from "../engine/game.js";
import { listMatches, loadMatch, saveMatch, updateMatch } from "../engine/store.js";

const defaultMatchId = () => process.env.HAVEN_MATCH_ID ?? "";
const defaultPlayerId = () => process.env.HAVEN_PLAYER_ID ?? "";

function textResult(obj: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }]
  };
}

const server = new Server(
  { name: "haven-league", version: "0.1.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "league_list_matches",
      description: "List saved Haven League Monopoly matches",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "league_create_match",
      description: "Create a new 4-player match (pilot lineup)",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string" },
          match_id: { type: "string" }
        }
      }
    },
    {
      name: "game_observe",
      description: "Observe match state for your player seat. Read before acting.",
      inputSchema: {
        type: "object",
        properties: {
          match_id: { type: "string" },
          player_id: { type: "string" }
        }
      }
    },
    {
      name: "game_roll",
      description: "Roll dice when it is your turn and no pending decision",
      inputSchema: {
        type: "object",
        properties: {
          match_id: { type: "string" },
          player_id: { type: "string" }
        },
        required: ["player_id"]
      }
    },
    {
      name: "game_buy_property",
      description: "Buy the property you landed on",
      inputSchema: {
        type: "object",
        properties: {
          match_id: { type: "string" },
          player_id: { type: "string" }
        },
        required: ["player_id"]
      }
    },
    {
      name: "game_pass_property",
      description: "Decline to buy the current property",
      inputSchema: {
        type: "object",
        properties: {
          match_id: { type: "string" },
          player_id: { type: "string" }
        },
        required: ["player_id"]
      }
    },
    {
      name: "game_draw_chance",
      description: "Draw a chance card when required",
      inputSchema: {
        type: "object",
        properties: {
          match_id: { type: "string" },
          player_id: { type: "string" }
        },
        required: ["player_id"]
      }
    },
    {
      name: "game_end_turn",
      description: "End your turn after movement is resolved",
      inputSchema: {
        type: "object",
        properties: {
          match_id: { type: "string" },
          player_id: { type: "string" }
        },
        required: ["player_id"]
      }
    },
    {
      name: "commentator_feed",
      description: "Read-only recent events for AI commentary (no game actions)",
      inputSchema: {
        type: "object",
        properties: {
          match_id: { type: "string" },
          limit: { type: "number" }
        }
      }
    },
    {
      name: "spectator_snapshot",
      description: "Full public match snapshot for producers / overlay",
      inputSchema: {
        type: "object",
        properties: { match_id: { type: "string" } }
      }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const args = (request.params.arguments ?? {}) as Record<string, unknown>;
  const matchId = String(args.match_id ?? defaultMatchId());
  const playerId = String(args.player_id ?? defaultPlayerId());

  try {
    switch (request.params.name) {
      case "league_list_matches":
        return textResult({ matches: listMatches() });

      case "league_create_match": {
        const title = String(args.title ?? "Haven League Pilot");
        const id = String(args.match_id ?? `match-${Date.now()}`);
        const game = createMatch({
          matchId: id,
          title,
          players: [
            { id: "lin", name: "Lin", agentLabel: "conservative" },
            { id: "kai", name: "Kai", agentLabel: "trader" },
            { id: "ren", name: "Ren", agentLabel: "builder" },
            { id: "zhi", name: "Zhi", agentLabel: "chaos" }
          ]
        });
        saveMatch(game);
        return textResult({ created: publicView(game) });
      }

      case "game_observe": {
        if (!matchId) throw new Error("match_id required (or set HAVEN_MATCH_ID)");
        if (!playerId) throw new Error("player_id required (or set HAVEN_PLAYER_ID)");
        const game = loadMatch(matchId);
        return textResult(observeForPlayer(game, playerId));
      }

      case "game_roll": {
        if (!matchId || !playerId) throw new Error("match_id and player_id required");
        const game = updateMatch(matchId, (g) => rollDice(g, playerId));
        return textResult(observeForPlayer(game, playerId));
      }

      case "game_buy_property": {
        if (!matchId || !playerId) throw new Error("match_id and player_id required");
        const game = updateMatch(matchId, (g) => buyProperty(g, playerId));
        return textResult(observeForPlayer(game, playerId));
      }

      case "game_pass_property": {
        if (!matchId || !playerId) throw new Error("match_id and player_id required");
        const game = updateMatch(matchId, (g) => passProperty(g, playerId));
        return textResult(observeForPlayer(game, playerId));
      }

      case "game_draw_chance": {
        if (!matchId || !playerId) throw new Error("match_id and player_id required");
        const game = updateMatch(matchId, (g) => drawChance(g, playerId));
        return textResult(observeForPlayer(game, playerId));
      }

      case "game_end_turn": {
        if (!matchId || !playerId) throw new Error("match_id and player_id required");
        const game = updateMatch(matchId, (g) => endTurn(g, playerId));
        return textResult(observeForPlayer(game, playerId));
      }

      case "commentator_feed": {
        if (!matchId) throw new Error("match_id required");
        const game = loadMatch(matchId);
        const limit = typeof args.limit === "number" ? args.limit : 15;
        return textResult({ events: commentatorFeed(game, limit), phase: game.phase });
      }

      case "spectator_snapshot": {
        if (!matchId) throw new Error("match_id required");
        const game = loadMatch(matchId);
        return textResult(publicView(game));
      }

      default:
        throw new Error(`Unknown tool: ${request.params.name}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: JSON.stringify({ error: message }) }], isError: true };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
