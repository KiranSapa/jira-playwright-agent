// src/server.js — Express server that serves the UI and proxies API calls
require('dotenv').config();
const express = require('express');
const path = require('path');
const JiraClient = require('./jiraClient');
const TestCaseGenerator = require('./generator');
const Writer = require('./writer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── Health check ─────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    jira: !!(process.env.JIRA_BASE_URL && process.env.JIRA_EMAIL && process.env.JIRA_API_TOKEN),
    claude: !!process.env.ANTHROPIC_API_KEY,
  });
});

// ─── Generate test cases ───────────────────────────────────
app.post('/api/generate', async (req, res) => {
  const {
    issueKey,
    testTypes = ['positive', 'negative', 'edge', 'security', 'api'],
    usePOM = true,
    extraContext = '',
    jiraUrl,
    jiraEmail,
    jiraToken,
  } = req.body;

  if (!issueKey || !/^[A-Z]+-\d+$/i.test(issueKey)) {
    return res.status(400).json({ error: 'Invalid issue key format (e.g. PROJ-123)' });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not configured on server' });
  }

  try {
    // Resolve Jira creds: prefer request body, fall back to env
    const resolvedUrl = jiraUrl || process.env.JIRA_BASE_URL;
    const resolvedEmail = jiraEmail || process.env.JIRA_EMAIL;
    const resolvedToken = jiraToken || process.env.JIRA_API_TOKEN;

    let issue;
    if (resolvedUrl && resolvedEmail && resolvedToken) {
      const jira = new JiraClient({
        baseUrl: resolvedUrl,
        email: resolvedEmail,
        token: resolvedToken,
      });
      issue = await jira.fetchIssue(issueKey.toUpperCase());
    } else {
      // Demo mode — Claude infers context from key
      issue = {
        key: issueKey.toUpperCase(),
        summary: `Feature ticket ${issueKey.toUpperCase()}`,
        description: '',
        acceptanceCriteria: '',
        issueType: 'Story',
        priority: 'Medium',
        labels: [],
        status: 'To Do',
        subtasks: [],
        comments: '',
      };
    }

    const generator = new TestCaseGenerator(apiKey);
    const data = await generator.generate(issue, { testTypes, usePOM, extraContext });

    // Save files server-side too
    const writer = new Writer('output');
    writer.write(data);

    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n  Jira Playwright Agent UI`);
  console.log(`  Running at http://localhost:${PORT}\n`);
});
