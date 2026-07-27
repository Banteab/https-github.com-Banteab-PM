import axios from 'axios';

export class GitHubService {
  static isConfigured() {
    return !!process.env.GITHUB_CLIENT_ID && !!process.env.GITHUB_CLIENT_SECRET;
  }

  private static get config() {
    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new Error('GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET is missing. Please set them in the Settings menu.');
    }

    return { clientId, clientSecret };
  }

  static getAuthUrl(redirectUri: string, state: string) {
    const { clientId } = this.config;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'read:user user:email repo',
      state: state,
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  static async exchangeCodeForToken(code: string, redirectUri: string) {
    const { clientId, clientSecret } = this.config;
    const response = await axios.post('https://github.com/login/oauth/access_token', {
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
    }, {
      headers: { Accept: 'application/json' }
    });

    if (response.data.error) {
      throw new Error(response.data.error_description || response.data.error);
    }

    return response.data.access_token;
  }

  static async getUserProfile(accessToken: string) {
    const [userRes, emailsRes] = await Promise.all([
      axios.get('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${accessToken}` }
      }),
      axios.get('https://api.github.com/user/emails', {
        headers: { Authorization: `Bearer ${accessToken}` }
      })
    ]);

    const primaryEmail = emailsRes.data.find((e: any) => e.primary && e.verified)?.email || emailsRes.data[0].email;

    return {
      githubId: String(userRes.data.id),
      username: userRes.data.login,
      email: primaryEmail,
      avatarUrl: userRes.data.avatar_url,
      accessToken, // Return token for storage
    };
  }

  static async listRepositories(accessToken: string) {
    if (accessToken === 'sandbox_access_token') {
      return [
        {
          id: 101,
          name: 'plasma-auth-identity',
          full_name: 'sandbox/plasma-auth-identity',
          description: 'Production-ready security gateway, token distribution mesh, and multi-tenant workspace identity manager.',
          language: 'TypeScript',
          visibility: 'public',
          updated_at: new Date(Date.now() - 3600000 * 4).toISOString()
        },
        {
          id: 102,
          name: 'omega-stream-pipelines',
          full_name: 'sandbox/omega-stream-pipelines',
          description: 'High-performance real-time streaming pipeline supporting custom backpressure rules and distributed queue brokers.',
          language: 'Go',
          visibility: 'public',
          updated_at: new Date(Date.now() - 3600000 * 18).toISOString()
        },
        {
          id: 103,
          name: 'titan-query-optimizer',
          full_name: 'sandbox/titan-query-optimizer',
          description: 'Distributed spatial database and custom index compiler with zero-overhead query compilation plans.',
          language: 'TypeScript',
          visibility: 'private',
          updated_at: new Date(Date.now() - 3600000 * 48).toISOString()
        }
      ];
    }

    const response = await axios.get('https://api.github.com/user/repos', {
      headers: { Authorization: `Bearer ${accessToken}` },
      params: { sort: 'updated', per_page: 100 }
    });

    return response.data;
  }
}
