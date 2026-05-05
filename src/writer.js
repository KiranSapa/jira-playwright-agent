// src/writer.js
const fs = require('fs');
const path = require('path');

class Writer {
  constructor(outputDir = 'output') {
    this.outputDir = path.resolve(outputDir);
    this.testsDir = path.resolve('tests');
    fs.mkdirSync(this.outputDir, { recursive: true });
    fs.mkdirSync(this.testsDir, { recursive: true });
  }

  write(data) {
    const key = data.issueKey || 'UNKNOWN';
    const slug = key.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const written = [];

    // 1. JSON manifest
    const jsonPath = path.join(this.outputDir, `${slug}-testcases.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2));
    written.push(jsonPath);

    // 2. Playwright spec
    if (data.playwrightSpec) {
      const specPath = path.join(this.testsDir, `${slug}.spec.ts`);
      fs.writeFileSync(specPath, data.playwrightSpec);
      written.push(specPath);
    }

    // 3. Page Object Model
    if (data.pageObjectModel) {
      const pomDir = path.join(this.testsDir, 'pages');
      fs.mkdirSync(pomDir, { recursive: true });
      const pomPath = path.join(pomDir, `${slug}.page.ts`);
      fs.writeFileSync(pomPath, data.pageObjectModel);
      written.push(pomPath);
    }

    // 4. Human-readable markdown summary
    const mdPath = path.join(this.outputDir, `${slug}-summary.md`);
    fs.writeFileSync(mdPath, this._toMarkdown(data));
    written.push(mdPath);

    return written;
  }

  _toMarkdown(data) {
    const tcs = data.testCases || [];
    const lines = [
      `# Test cases: ${data.issueKey}`,
      ``,
      `**Summary:** ${data.summary}`,
      `**Total:** ${tcs.length} test cases`,
      ``,
      `| ID | Title | Type | Priority |`,
      `|----|-------|------|----------|`,
      ...tcs.map(tc => `| ${tc.id} | ${tc.title} | ${tc.type} | ${tc.priority} |`),
      ``,
    ];

    for (const tc of tcs) {
      lines.push(`## ${tc.id} — ${tc.title}`);
      lines.push(`**Type:** ${tc.type} | **Priority:** ${tc.priority}`);
      if (tc.tags?.length) lines.push(`**Tags:** ${tc.tags.join(', ')}`);
      lines.push('');
      if (tc.preconditions?.length) {
        lines.push('**Preconditions:**');
        tc.preconditions.forEach(p => lines.push(`- ${p}`));
        lines.push('');
      }
      lines.push('**Steps:**');
      lines.push('');
      lines.push('| # | Action | Expected result |');
      lines.push('|---|--------|-----------------|');
      (tc.steps || []).forEach(s =>
        lines.push(`| ${s.step} | ${s.action} | ${s.expectedResult} |`)
      );
      lines.push('');
    }

    return lines.join('\n');
  }
}

module.exports = Writer;
