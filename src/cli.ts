#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { createMatch, publicView, commentatorFeed } from "./engine/game.js";
import { listMatches, loadMatch, saveMatch } from "./engine/store.js";

const [, , command, ...rest] = process.argv;

async function main() {
  switch (command) {
    case "new-match": {
      const title = rest.join(" ") || "Haven League Pilot";
      const matchId = `match-${randomUUID().slice(0, 8)}`;
      const game = createMatch({
        matchId,
        title,
        players: [
          { id: "lin", name: "Lin", agentLabel: "conservative" },
          { id: "kai", name: "Kai", agentLabel: "trader" },
          { id: "ren", name: "Ren", agentLabel: "builder" },
          { id: "zhi", name: "Zhi", agentLabel: "chaos" }
        ]
      });
      saveMatch(game);
      console.log(JSON.stringify({ matchId, title, players: game.players.map((p) => p.id) }, null, 2));
      console.error("\nExport for Magi agents:");
      console.error(`  export HAVEN_MATCH_ID=${matchId}`);
      break;
    }
    case "list": {
      console.log(JSON.stringify(listMatches(), null, 2));
      break;
    }
    case "spectate": {
      const matchId = rest[0] ?? process.env.HAVEN_MATCH_ID;
      if (!matchId) throw new Error("Usage: haven-league spectate <match_id>");
      const game = loadMatch(matchId);
      console.log(JSON.stringify(publicView(game), null, 2));
      console.error("\n--- commentator feed ---");
      for (const e of commentatorFeed(game, 10)) {
        console.error(`[${e.type}] ${e.detail}`);
      }
      break;
    }
    case "mcp":
      await import("./mcp/server.js");
      break;
    default:
      console.log(`Haven League CLI

Commands:
  new-match [title]     Create a 4-player match
  list                  List matches
  spectate <match_id>   Print snapshot + events
  mcp                   Start MCP server (stdio)

MCP env: HAVEN_MATCH_ID, HAVEN_PLAYER_ID
`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
