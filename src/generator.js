// src/generator.js
const Anthropic = require('@anthropic-ai/sdk');

const SYSTEM_PROMPT = `You are a senior QA automation engineer specialising in fintech applications with deep Playwright expertise.

Given a Jira issue, generate:
1. Comprehensive test cases (positive, negative, edge, security, api)
2. A production-ready Playwright TypeScript spec file
3. A Page Object Model class

Return ONLY valid JSON — no markdown fences, no preamble. Use this exact schema:
{
  "issueKey": "string",
  "summary": "string",
  "testCases": [
    {
      "id": "TC-001",
      "title": "string",
      "type": "positive|negative|edge|security|api",
      "priority": "high|medium|low",
      "preconditions": ["string"],
      "steps": [
        { "step": 1, "action": "string", "expectedResult": "string" }
      ],
      "tags": ["string"]
    }
  ],
  "playwrightSpec": "full TypeScript Playwright spec as single string — use \\n for newlines",
  "pageObjectModel": "full TypeScript POM class as single string — use \\n for newlines"
}

Playwright spec rules:
- Import from @playwright/test
- One test.describe() named after issueKey + summary
- One test() per test case, id and title in the test name
- beforeEach: navigate to baseURL and handle auth if needed
- Prefer getByTestId(), getByRole(), getByLabel() over CSS selectors
- For security tests: use XSS payloads, SQL injection strings, boundary values
- For API tests: use Playwright's request fixture
- For negative tests: assert error messages, validation states
- Use test.skip() with a reason for tests needing special data setup
- Use async/await, expect() assertions with clear messages
- Export nothing — the file is the spec

POM class rules:
- Class named after the feature (e.g. PaymentPage, KycPage)
- Constructor takes page: Page
- Locators as readonly properties using page.getByTestId / getByRole
- Methods per user action (fillForm, submit, assertSuccess etc.)
- Methods return Promise<void> or Promise<string>
- Import Page from @playwright/test

Domain knowledge: apply fintech-specific knowledge for PCI-DSS, KYC/AML, card issuance, transaction flows, sanctions screening, and fraud checks where relevant based on the issue context.`;

class TestCaseGenerator {
  constructor(apiKey) {
    this.client = new Anthropic({ apiKey });
  }

  async generate(issue, options = {}) {
    const {
      testTypes = ['positive', 'negative', 'edge', 'security', 'api'],
      usePOM = true,
      extraContext = '',
    } = options;

    const userMsg = this._buildPrompt(issue, testTypes, usePOM, extraContext);

    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMsg }],
    });

    const raw = response.content.find(b => b.type === 'text')?.text || '{}';
    const clean = raw.replace(/^```json\s*/m, '').replace(/```\s*$/m, '').trim();

    try {
      return JSON.parse(clean);
    } catch {
      throw new Error('Claude returned invalid JSON. Try again or simplify the issue description.');
    }
  }

  _buildPrompt(issue, testTypes, usePOM, extraContext) {
    const lines = [
      `Jira Issue: ${issue.key}`,
      `Type: ${issue.issueType}`,
      `Priority: ${issue.priority}`,
      `Status: ${issue.status}`,
      `Labels: ${issue.labels?.join(', ') || 'none'}`,
      ``,
      `Summary:`,
      issue.summary,
      ``,
    ];

    if (issue.description?.trim()) {
      lines.push('Description:', issue.description.trim(), '');
    }
    if (issue.acceptanceCriteria?.trim()) {
      lines.push('Acceptance Criteria:', issue.acceptanceCriteria.trim(), '');
    }
    if (issue.subtasks?.length) {
      lines.push('Subtasks:', issue.subtasks.map(s => `- ${s}`).join('\n'), '');
    }
    if (issue.comments?.trim()) {
      lines.push('Comments (for context):', issue.comments.trim().slice(0, 800), '');
    }
    if (extraContext?.trim()) {
      lines.push('Additional project context:', extraContext.trim(), '');
    }

    lines.push(`Test types to generate: ${testTypes.join(', ')}`);
    lines.push(`Use Page Object Model: ${usePOM}`);
    lines.push(`Generate at least ${Math.max(6, testTypes.length * 2)} test cases total.`);

    return lines.join('\n');
  }
}

module.exports = TestCaseGenerator;
