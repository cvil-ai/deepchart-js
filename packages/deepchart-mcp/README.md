# `@cvil/deepchart-mcp`

Local stdio MCP server for **DeepChart by CVIL** (`ai.cvil/deepchart`). Use this when your coding agent (Claude Code, Cursor, Codex, Windsurf) needs to extract calibrated numerical data from **local chart image files** on disk.

For zero-install remote usage (URLs & base64), connect directly to the hosted Streamable HTTP server instead:
```bash
claude mcp add --transport http deepchart https://mcp.cvil.ai/mcp
```

## Local stdio Setup (Keyless — 20 Charts/Day)

```json
{
  "mcpServers": {
    "deepchart": {
      "command": "npx",
      "args": ["-y", "@cvil/deepchart-mcp"]
    }
  }
}
```

Set `DEEPCHART_API_KEY` (1,000 free images/month via `https://cvil.ai/auth.md`) for higher limits.
