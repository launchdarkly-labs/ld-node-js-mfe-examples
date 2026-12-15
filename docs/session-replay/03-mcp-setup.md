# 03: LaunchDarkly MCP server setup

This demo uses two LaunchDarkly MCP servers:

| | Hosted MCP server | Local MCP server |
|---|---|---|
| Reference | [LaunchDarkly hosted MCP server](https://launchdarkly.com/docs/home/getting-started/mcp-hosted?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) | [launchdarkly/mcp-server](https://github.com/launchdarkly/mcp-server) ([docs](https://launchdarkly.com/docs/home/getting-started/mcp-local?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples)) |
| Package / endpoint | `https://mcp.launchdarkly.com/mcp` | `@launchdarkly/mcp-server` on npm (v0.7.2) |
| Authentication | OAuth as your LaunchDarkly member | API access token (`--api-key`) |
| Flags, AI Configs, experiments, metrics, audit log | Yes | Yes (30 tools) |
| Sessions, errors, traces, logs | Yes | No |
| Instances | Commercial | Commercial, [Federal](https://launchdarkly.com/docs/home/infrastructure/federal?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) and [EU](https://launchdarkly.com/docs/home/infrastructure/eu?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) |
| Read-only option | `?writes=none` | `--scope read` |

Session replay queries in [04-mcp-querying.md](./04-mcp-querying.md) and [05-mcp-query-generation.md](./05-mcp-query-generation.md) require the hosted server. The local server handles the flag side of the demo: reading the targeting that produces each session pattern, checking the audit log for flag changes, and, with write scope, changing targeting between traffic runs. LaunchDarkly recommends the hosted server where it is available ([overview](https://launchdarkly.com/docs/home/getting-started/mcp?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples)).

## Project configuration

`.mcp.json` at the repository root. Claude Code reads this file automatically.

```json
{
  "mcpServers": {
    "launchdarkly": {
      "type": "http",
      "url": "https://mcp.launchdarkly.com/mcp?toolsets=flags,observability&writes=none"
    },
    "launchdarkly-local": {
      "command": "npx",
      "args": ["-y", "--package", "@launchdarkly/mcp-server", "--", "mcp", "start", "--api-key", "${LD_API_TOKEN}", "--scope", "read"]
    }
  }
}
```

- Both servers are read-only. To change flags from the client, remove `writes=none` (hosted) or `--scope read` (local).
- `${LD_API_TOKEN}` is expanded from the shell environment. The token is not stored in the repository.
- Claude Code asks for approval of each project server on first use. Decline a server to disable it.

## Hosted server

### Claude Code

1. Start Claude Code in the repository: `claude`.
2. Approve the `launchdarkly` server.
3. Run `/mcp`, select `launchdarkly`, then select **Authenticate**. Complete the OAuth flow in the browser.

To add the server for all projects:

```bash
claude mcp add --transport http launchdarkly "https://mcp.launchdarkly.com/mcp?toolsets=flags,observability&writes=none"
```

### Cursor

`.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "launchdarkly": { "url": "https://mcp.launchdarkly.com/mcp?toolsets=flags,observability&writes=none" }
  }
}
```

Then open **Settings > Cursor Settings > Tools & Integrations > MCP Tools** and click **Connect**.

### VS Code with GitHub Copilot

The repository includes [`.vscode/mcp.json`](../../.vscode/mcp.json) with both servers. The local server's API token is requested through an `inputs` prompt and stored by VS Code, so it is never written to the file.

1. Open `.vscode/mcp.json` and click **Start** above `launchdarkly`, or run **MCP: List Servers** from the Command Palette.
2. Approve the authentication request and complete the OAuth sign-in in the browser.
3. Optional: start `launchdarkly-local` and paste an API access token when prompted.
4. Open Copilot Chat, switch to **Agent** mode, and enable the LaunchDarkly tools from the tools icon.

If tools don't appear, run **MCP: List Servers**, select the server and choose **Show Output**.

VS Code needs the plain URL `https://mcp.launchdarkly.com/mcp`, without `?toolsets=` or `writes=`. With a query string, the URL no longer matches the resource the server reports, VS Code skips LaunchDarkly's sign-in server, and sign-in fails with `Registration to https://mcp.launchdarkly.com/register failed: 404 page not found`. To keep the session read-only in VS Code, turn off the write tools in the Copilot Chat tools picker.

### Observability tools

The hosted server's tool list changes over time. List the tools in your client to confirm what your account has. The session-related tools at the time of writing:

| Tool | Purpose |
|---|---|
| `find-o11y-project` | Find the project that holds this app's observability data |
| `get-keys` | List searchable keys and values. Run this before you filter, because unknown keys are dropped without an error. |
| `search-aggregations` | Counts, top-N and trends, for example `productType: sessions` with `groupBy` |
| `search-sessions` | List sessions that match a query in [Sessions search syntax](https://launchdarkly.com/docs/home/observability/search?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) |
| `get-session-details` | Metadata and links for one session |
| `search-timeline-events` | Clicks, track events and navigation for one session |
| `get-session-event-chunks` | Raw replay event chunks |
| `search-flag-evaluations` | Flag evaluations, for one session or project-wide |
| `search-error-groups`, `get-error-group` | [Errors](https://launchdarkly.com/docs/home/observability/errors?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) and their linked sessions |
| `search-traces`, `get-trace` | [Traces](https://launchdarkly.com/docs/home/observability/traces?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples), including backend spans linked by `traceparent` |
| `search-logs`, `search-log-patterns` | [Logs](https://launchdarkly.com/docs/home/observability/logs?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) |
| `query-funnel` | Step-by-step drop-off |
| `load-skill` | Loads LaunchDarkly guidance, such as the observability `querying-patterns` skill (the full filter grammar) |

## Local server ([launchdarkly/mcp-server](https://github.com/launchdarkly/mcp-server))

### Requirements

- An [API access token](https://launchdarkly.com/docs/home/account/api?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples). A Reader role is enough with `--scope read`.
- Node.js 22.23.4, 24.22.1, 26.12.1 or later. Earlier Node.js releases accept certificate authorities that the repository README flags as compromised.

```bash
export LD_API_TOKEN=api-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

### Command-line options

From `mcp start --help` in the repository:

| Option | Default | Purpose |
|---|---|---|
| `--api-key` | | API access token |
| `--server-url` | `https://app.launchdarkly.com` | `https://app.launchdarkly.us` (Federal) or `https://app.eu.launchdarkly.com` (EU) |
| `--scope` | all | `read` or `write`. Repeatable. Mounts only tools with that scope. |
| `--tool` | all | Mount only the named tools |
| `--transport` | `stdio` | `stdio` or `sse` |
| `--port` | `2718` | Port for the SSE transport |
| `--host` | `127.0.0.1` | Bind address for SSE. A non-loopback host requires `--auth-token`. |
| `--auth-token` | | Bearer token that SSE clients must send (16 characters minimum) |
| `--log-level` | `info` | Server log level |

### Cursor, Claude Desktop and other stdio clients

```json
{
  "mcpServers": {
    "LaunchDarkly": {
      "command": "npx",
      "args": ["-y", "--package", "@launchdarkly/mcp-server", "--", "mcp", "start", "--api-key", "api-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", "--scope", "read"]
    }
  }
}
```

Cursor does not expand environment variables in `mcp.json`. The repository README links a wrapper-script workaround ([issue #26](https://github.com/launchdarkly/mcp-server/issues/26#issuecomment-3064419507)).

### Tools

Tool names as registered in `src/mcp-server/tools/` in v0.7.2:

| Area | Read (`--scope read`) | Write (`--scope write`) |
|---|---|---|
| Feature flags | `list-feature-flags`, `get-feature-flag`, `get-flag-status-across-environments` | `create-feature-flag`, `update-feature-flag`, `delete-feature-flag` |
| AI Configs | `list-ai-configs`, `get-ai-config`, `get-ai-config-targeting`, `get-ai-config-variation` | `create-ai-config`, `update-ai-config`, `delete-ai-config`, `update-ai-config-targeting`, `create-ai-config-variation`, `update-ai-config-variation`, `delete-ai-config-variation` |
| Experiments | `list-experiments`, `list-experiments-any-environment`, `get-experiment` | `create-experiment`, `update-experiment`, `create-experiment-iteration` (deprecated) |
| Metrics | `list-metrics`, `get-metric` | `create-metric`, `update-metric` |
| Audit log | `get-audit-log-entries` | |
| Environments | `get-environments` | |
| Code references | `get-code-references` | |

## Data handling

MCP tool results are sent to the AI client's model provider. Results can include session details, context attributes and error messages. This app sends redacted contexts and masks PII in replays. For customer demos, use a sandbox project. See [Data sharing and prompt injection](https://launchdarkly.com/docs/home/getting-started/mcp-hosted?utm_source=github&utm_medium=sample_repo&utm_campaign=devrel&utm_term=growth&utm_content=ld_node_js_mfe_examples) in the hosted server docs.
