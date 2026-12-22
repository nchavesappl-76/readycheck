# ReadyCheck: Definition of Ready for Jira, with a Rovo coach and MCP tools

ReadyCheck stops half-written tickets from entering a sprint. It checks every Jira issue against your team's
**Definition of Ready** (clear summary, real description, acceptance criteria, estimate, owner, epic link,
no "TBD" placeholders, no open "is blocked by" links), shows the result right on the issue, and gives you an AI coach in Rovo that finds
the unready issues in a backlog and helps fix them.

## What's inside
| Piece | Forge module | What it does |
|---|---|---|
| Issue panel | `jira:issuePanel` (UI Kit) | Ready / Not ready lozenge, score bar, each check with a one-line fix, "Post checklist as comment" |
| Project settings | `jira:projectSettingsPage` | Project admins switch checks on/off, set min description words, choose issue types to skip |
| ReadyCheck Coach | `rovo:agent` | Checks an issue, scans a backlog worst-first, drafts Given/When/Then acceptance criteria and adds them **only after you approve** |
| 5 actions | `action` | `get-issue-readiness`, `find-unready-issues`, `post-readiness-comment`, `add-acceptance-criteria`, `get-readiness-rules` |
| Ready gate | `jira:workflowValidator` | Blocks a transition (e.g. To Do → In Progress) while the issue fails the project's checks; fails open if ReadyCheck errors |
| MCP server | `rovo:mcp` | Exposes the same 5 tools to customer-built Rovo agents and external MCP clients |

All Jira calls from the panel, settings page, Rovo agent and MCP tools run **as the current user** (`api.asUser()`), so ReadyCheck never shows or changes anything the
user couldn't already see or edit. Settings live in Forge KVS storage. Nothing leaves Atlassian: no external
egress, no third-party LLM (Rovo does the writing).

## Run it
```bash
npm install
npm install -g @forge/cli
forge login                 # Atlassian email + API token
forge register readycheck   # gives the app its own id
forge deploy
forge install --product jira --demo-site   # or --site yoursite.atlassian.net
```
Optional demo data: `JIRA_SITE=... JIRA_EMAIL=... JIRA_API_TOKEN=... PROJECT_KEY=APP npm run seed`

## Tests
```bash
npm test        # unit tests for the readiness rules and ADF helpers
npm run smoke   # bundles the backend with Jira + storage mocked and calls every Rovo/MCP handler
```

## Layout
```
manifest.yml            modules, actions, agent prompt, scopes
src/readiness.js        pure Definition-of-Ready rules (unit-tested)
src/adf.js              Atlassian Document Format helpers
src/jira.js             Jira REST v3 calls (asUser; the workflow gate reads as the app)
src/config.js           per-project settings in Forge KVS
src/service.js          shared logic for UI, actions and MCP
src/index.js            resolver + action handlers
src/frontend/*.jsx      UI Kit issue panel and settings page
scripts/seed-demo.mjs   creates demo issues for a recording
```

License: MIT.
