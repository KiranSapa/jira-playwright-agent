#!/usr/bin/env node
// src/agent.js — CLI entry point
// Usage: node src/agent.js PROJ-123 [PROJ-456 ...]
//        node src/agent.js --jql "project=PROJ AND sprint=active AND status='To Do'"

require('dotenv').config();
const JiraClient = require('./jiraClient');
const TestCaseGenerator = require('./generator');
const Writer = require('./writer');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const JIRA_BASE_URL = process.env.JIRA_BASE_URL;
const JIRA_EMAIL = process.env.JIRA_EMAIL;
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN;

function validate() {
  if (!ANTHROPIC_API_KEY) fatal('ANTHROPIC_API_KEY is not set in .env');
}

function fatal(msg) {
  console.error(`\n  ERROR: ${msg}\n`);
  process.exit(1);
}

function log(msg) {
  console.log(`  ${msg}`);
}

async function processIssue(key, jira, generator, writer, options) {
  log(`\n─── ${key} ─────────────────────────────`);

  let issue;
  if (jira) {
    log('Fetching from Jira...');
    issue = await jira.fetchIssue(key);
    log(`  "${issue.summary}"`);
  } else {
    log('No Jira credentials — running in demo mode');
    issue = {
      key,
      summary: `Feature for ${key}`,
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

  log('Generating test cases with Claude...');
  const data = await generator.generate(issue, options);
  log(`  ${data.testCases?.length || 0} test cases generated`);

  log('Writing output files...');
  const files = writer.write(data);
  files.forEach(f => log(`  -> ${f}`));

  if (jira && process.env.POST_COMMENT === 'true') {
    log('Posting summary comment to Jira...');
    const summary = (data.testCases || [])
      .map(tc => `[${tc.id}] ${tc.title} (${tc.type}, ${tc.priority})`)
      .join('\n');
    await jira.postComment(key, `AI-generated test cases:\n\n${summary}\n\nSee full spec in the repository.`);
    log('  Comment posted.');
  }

  return data;
}

async function main() {
  validate();

  const args = process.argv.slice(2);
  if (!args.length) {
    console.log(`
  Usage:
    node src/agent.js PROJ-123
    node src/agent.js PROJ-123 PROJ-456
    node src/agent.js --jql "project=PROJ AND sprint=active"

  Options (set in .env):
    ANTHROPIC_API_KEY   required
    JIRA_BASE_URL       optional (demo mode if absent)
    JIRA_EMAIL          optional
    JIRA_API_TOKEN      optional
    TEST_TYPES          optional  default: positive,negative,edge,security,api
    USE_POM             optional  default: true
    POST_COMMENT        optional  post results as Jira comment (true/false)
`);
    process.exit(0);
  }

  const jira =
    JIRA_BASE_URL && JIRA_EMAIL && JIRA_API_TOKEN
      ? new JiraClient({ baseUrl: JIRA_BASE_URL, email: JIRA_EMAIL, token: JIRA_API_TOKEN })
      : null;

  const generator = new TestCaseGenerator(ANTHROPIC_API_KEY);
  const writer = new Writer('output');

  const options = {
    testTypes: (process.env.TEST_TYPES || 'positive,negative,edge,security,api').split(',').map(s => s.trim()),
    usePOM: process.env.USE_POM !== 'false',
    extraContext: process.env.EXTRA_CONTEXT || '',
  };

  let keys = [];

  if (args[0] === '--jql') {
    if (!jira) fatal('--jql requires Jira credentials in .env');
    const jql = args.slice(1).join(' ');
    log(`Fetching issues with JQL: ${jql}`);
    const issues = await jira.fetchByJQL(jql, 10);
    keys = issues.map(i => i.key);
    log(`Found ${keys.length} issues: ${keys.join(', ')}`);
  } else {
    keys = args.filter(a => /^[A-Z]+-\d+$/i.test(a));
    if (!keys.length) fatal('No valid issue keys found. Format: PROJ-123');
  }

  console.log(`\n  Jira → Playwright Agent`);
  console.log(`  Processing ${keys.length} issue(s)\n`);

  let passed = 0;
  let failed = 0;
  for (const key of keys) {
    try {
      await processIssue(key.toUpperCase(), jira, generator, writer, options);
      passed++;
    } catch (err) {
      console.error(`  FAILED ${key}: ${err.message}`);
      failed++;
    }
  }

  console.log(`\n  Done — ${passed} succeeded, ${failed} failed.\n`);
}

main().catch(err => {
  console.error('\n  Fatal:', err.message);
  process.exit(1);
});
