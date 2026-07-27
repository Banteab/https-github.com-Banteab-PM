export class JiraAdapter {
  private url: string;
  private email: string;
  private token: string;
  private projectKey: string;

  constructor(url: string, email: string, token: string, projectKey: string) {
    this.url = url.endsWith('/') ? url.slice(0, -1) : url;
    this.email = email;
    this.token = token;
    this.projectKey = projectKey;
  }

  private getAuthHeader() {
    const auth = Buffer.from(`${this.email}:${this.token}`).toString('base64');
    return `Basic ${auth}`;
  }

  async createTicket(summary: string, description: string) {
    const response = await fetch(`${this.url}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        'Authorization': this.getAuthHeader(),
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        fields: {
          project: { key: this.projectKey },
          summary,
          description: {
            type: 'doc',
            version: 1,
            content: [{
              type: 'paragraph',
              content: [{ type: 'text', text: description }]
            }]
          },
          issuetype: { name: 'Task' }
        }
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Jira API Error: ${JSON.stringify(error)}`);
    }

    return await response.json();
  }

  async updateStatus(issueId: string, transitionId: string) {
    const response = await fetch(`${this.url}/rest/api/3/issue/${issueId}/transitions`, {
      method: 'POST',
      headers: {
        'Authorization': this.getAuthHeader(),
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ transition: { id: transitionId } })
    });

    if (!response.ok) {
      throw new Error(`Jira API Error: ${response.statusText}`);
    }

    return true;
  }

  async addComment(issueId: string, comment: string) {
    const response = await fetch(`${this.url}/rest/api/3/issue/${issueId}/comment`, {
      method: 'POST',
      headers: {
        'Authorization': this.getAuthHeader(),
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        body: {
          type: 'doc',
          version: 1,
          content: [{
            type: 'paragraph',
            content: [{ type: 'text', text: comment }]
          }]
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Jira API Error: ${response.statusText}`);
    }

    return await response.json();
  }
}
