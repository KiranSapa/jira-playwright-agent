# Jira → Playwright Agent

AI-powered QA agent that reads Jira tickets and generates:
- Structured test cases (happy path, negative, edge, security, API)
- Ready-to-run Playwright TypeScript spec files
- Page Object Model classes

Powered by Claude (`claude-sonnet-4-20250514`).

---

## Quick start

### 1. Install dependencies

```bash
npm install
npx playwright install --with-deps chromium
```

### 2. Configure

```bash
cp .env.example .env
```

Edit `.env`:

```
ANTHROPIC_API_KEY=your_key_here

# Optional — skip for demo mode
JIRA_BASE_URL=https://your-org.atlassian.net
JIRA_EMAIL=you@company.com
JIRA_API_TOKEN=your_atlassian_token
```

Get your Atlassian API token at: https://id.atlassian.com/manage-profile/security/api-tokens

---

## Usage

### Web UI (recommended)

```bash
npm run ui
```

Open http://localhost:3000 — enter a Jira issue key and click Generate.

### CLI — single issue

```bash
node src/agent.js PROJ-123
```

### CLI — multiple issues

```bash
node src/agent.js PROJ-123 PROJ-456 PROJ-789
```

### CLI — entire sprint via JQL (requires Jira credentials)

```bash
node src/agent.js --jql "project=PROJ AND sprint=active AND status='To Do'"
```

---

## Output

For each issue, the agent writes:

| File | Location | Description |
|------|----------|-------------|
| `<key>-testcases.json` | `output/` | Full structured test case manifest |
| `<key>-summary.md` | `output/` | Human-readable markdown table |
| `<key>.spec.ts` | `tests/` | Playwright spec file |
| `<key>.page.ts` | `tests/pages/` | Page Object Model class |

---

## Running generated specs

```bash
# Run all generated specs
npm run test:run

# Run a specific spec
npx playwright test tests/proj-123.spec.ts

# View HTML report
npm run test:report
```

---

## Configuration options

| `.env` variable | Default | Description |
|----------------|---------|-------------|
| `ANTHROPIC_API_KEY` | — | **Required** |
| `JIRA_BASE_URL` | — | Jira instance URL |
| `JIRA_EMAIL` | — | Your Atlassian email |
| `JIRA_API_TOKEN` | — | Atlassian API token |
| `TEST_TYPES` | `positive,negative,edge,security,api` | Comma-separated test types |
| `USE_POM` | `true` | Generate Page Object Model class |
| `POST_COMMENT` | `false` | Post test summary as Jira comment |
| `EXTRA_CONTEXT` | — | Extra domain context for Claude |
| `PORT` | `3000` | Web UI server port |

---

## Project structure

```
jira-playwright-agent/
├── src/
│   ├── agent.js          # CLI entry point
│   ├── server.js         # Express web server
│   ├── jiraClient.js     # Jira REST API client
│   ├── generator.js      # Claude AI test generator
│   └── writer.js         # File output handler
├── public/
│   └── index.html        # Web UI
├── tests/                # Generated Playwright specs (git-ignored)
│   └── pages/            # Generated POM classes
├── output/               # Generated JSON + markdown (git-ignored)
├── playwright.config.ts
├── .env.example
└── package.json
```

---

## Demo mode

Without Jira credentials, the agent runs in **demo mode**: Claude infers realistic feature context from the issue key pattern. Keys like `PAY-`, `KYC-`, `CARD-`, `TXN-` trigger fintech-specific domain knowledge (PCI-DSS, AML, card issuance, etc.).

---

## Tech stack

- **Claude** (`claude-sonnet-4-20250514`) — test case generation
- **Playwright** — test execution
- **Express** — web UI server
- **Axios** — Jira API client

---

## License

MIT
