// src/jiraClient.js
const axios = require('axios');

class JiraClient {
  constructor({ baseUrl, email, token }) {
    this.client = axios.create({
      baseURL: baseUrl,
      auth: { username: email, password: token },
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });
  }

  async fetchIssue(issueKey) {
    try {
      const { data } = await this.client.get(`/rest/api/3/issue/${issueKey}`, {
        params: {
          fields: 'summary,description,issuetype,priority,labels,status,assignee,reporter,customfield_10016,comment,subtasks',
        },
      });
      return this._normalise(data);
    } catch (err) {
      const status = err.response?.status;
      if (status === 404) throw new Error(`Issue ${issueKey} not found in Jira.`);
      if (status === 401) throw new Error('Jira authentication failed. Check your email and API token.');
      if (status === 403) throw new Error(`No permission to access ${issueKey}.`);
      throw new Error(`Jira API error: ${err.message}`);
    }
  }

  async fetchByJQL(jql, maxResults = 20) {
    const { data } = await this.client.get('/rest/api/3/search', {
      params: { jql, maxResults, fields: 'summary,issuetype,priority,labels,status' },
    });
    return data.issues.map(i => ({ key: i.key, ...i.fields }));
  }

  async postComment(issueKey, bodyText) {
    await this.client.post(`/rest/api/3/issue/${issueKey}/comment`, {
      body: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: bodyText }],
          },
        ],
      },
    });
  }

  _normalise(data) {
    const f = data.fields;
    return {
      key: data.key,
      summary: f.summary || '',
      description: this._extractText(f.description),
      acceptanceCriteria: this._extractText(f.customfield_10016),
      issueType: f.issuetype?.name || 'Story',
      priority: f.priority?.name || 'Medium',
      labels: f.labels || [],
      status: f.status?.name || '',
      assignee: f.assignee?.displayName || 'Unassigned',
      reporter: f.reporter?.displayName || '',
      comments: (f.comment?.comments || []).map(c => this._extractText(c.body)).join('\n---\n'),
      subtasks: (f.subtasks || []).map(s => s.fields?.summary).filter(Boolean),
    };
  }

  // Flatten Atlassian Document Format (ADF) to plain text
  _extractText(node) {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (node.type === 'text') return node.text || '';
    if (node.type === 'hardBreak') return '\n';
    if (node.type === 'mention') return `@${node.attrs?.text || ''}`;
    if (node.content) {
      const children = node.content.map(c => this._extractText(c)).join('');
      if (['paragraph', 'listItem', 'heading'].includes(node.type)) return children + '\n';
      if (node.type === 'bulletList' || node.type === 'orderedList') return children;
      return children;
    }
    return '';
  }
}

module.exports = JiraClient;
