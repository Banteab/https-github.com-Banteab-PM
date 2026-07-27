export class GithubAdapter {
  private token: string;
  private owner: string;
  private repo: string;

  constructor(token: string, repoUrl: string) {
    this.token = token;
    // Extract owner and repo from URL like https://github.com/owner/repo
    const parts = repoUrl.replace('https://github.com/', '').split('/');
    this.owner = parts[0];
    this.repo = parts[1];
  }

  async createIssue(title: string, body: string) {
    const response = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}/issues`, {
      method: 'POST',
      headers: {
        'Authorization': `token ${this.token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AI-PM-System'
      },
      body: JSON.stringify({ title, body })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`GitHub API Error: ${JSON.stringify(error)}`);
    }

    return await response.json();
  }

  async updateIssue(issueNumber: number, state: 'open' | 'closed') {
    const response = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}/issues/${issueNumber}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `token ${this.token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AI-PM-System'
      },
      body: JSON.stringify({ state })
    });

    if (!response.ok) {
      throw new Error(`GitHub API Error: ${response.statusText}`);
    }

    return await response.json();
  }
  
  async getIssue(issueNumber: number) {
    const response = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}/issues/${issueNumber}`, {
      method: 'GET',
      headers: {
        'Authorization': `token ${this.token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AI-PM-System'
      }
    });

    if (!response.ok) {
      throw new Error(`GitHub API Error: ${response.statusText}`);
    }

    return await response.json();
  }

  async listIssues(state: 'open' | 'closed' | 'all' = 'all') {
    const response = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}/issues?state=${state}`, {
      method: 'GET',
      headers: {
        'Authorization': `token ${this.token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AI-PM-System'
      }
    });

    if (!response.ok) {
      throw new Error(`GitHub API Error: ${response.statusText}`);
    }

    return await response.json();
  }

  async commentOnIssue(issueNumber: number, body: string) {
    const response = await fetch(`https://api.github.com/repos/${this.owner}/${this.repo}/issues/${issueNumber}/comments`, {
      method: 'POST',
      headers: {
        'Authorization': `token ${this.token}`,
        'Content-Type': 'application/json',
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AI-PM-System'
      },
      body: JSON.stringify({ body })
    });

    if (!response.ok) {
      throw new Error(`GitHub API Error: ${response.statusText}`);
    }

    return await response.json();
  }
}
