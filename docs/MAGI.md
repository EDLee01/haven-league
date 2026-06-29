# Magi integration

Haven League exposes a **stdio MCP server**. Magi is the player brain; this repo is the rules engine.

## 1. Install

```bash
cd /path/to/haven-league
npm install
```

## 2. Create a match

```bash
npm run new-match -- "Season 1 · Pilot"
# note matchId from output
export HAVEN_MATCH_ID=match-xxxxxxxx
```

## 3. Configure Magi

Add to `~/.magi-next/config.yaml` (see `config/magi.config.snippet.yaml`):

```yaml
mcp:
  servers:
    haven-league:
      command: npx
      args: ["tsx", "/ABS/PATH/haven-league/src/mcp/server.ts"]
      env:
        HAVEN_MATCH_ID: "match-xxxxxxxx"
        HAVEN_PLAYER_ID: "lin"
```

Install player agent (optional):

```bash
cp agents/haven-player.md ~/.magi-next/agents/
cp agents/haven-commentator.md ~/.magi-next/agents/
```

## 4. Play one turn

```bash
magi
# /mcp connect haven-league
# /mcp tools haven-league
```

Prompt:

```
You are Lin in Haven League. Observe the match and take your turn if allowed.
```

## 5. Four agents = four configs

Run four Magi sessions (or daemon jobs), each with different `HAVEN_PLAYER_ID`: `lin`, `kai`, `ren`, `zhi`.

Same `HAVEN_MATCH_ID`. Host script coming in `scripts/run-round.mjs`.

## 6. Commentator

Separate Magi session with `haven-commentator` agent. MCP env **without** `HAVEN_PLAYER_ID`; only call read tools.

## Tool list

| Tool | Player | Commentator |
|------|--------|-------------|
| game_observe | ✓ | |
| game_roll / buy / pass / chance / end_turn | ✓ | |
| commentator_feed | | ✓ |
| spectator_snapshot | ✓ | ✓ |
| league_list_matches | ✓ | ✓ |
| league_create_match | host | host |

## Related

- Pixel spectator (future): [agent-worlds-magi](https://github.com/...) Haven map overlay
- Magi product: separate repo, `magi` CLI
