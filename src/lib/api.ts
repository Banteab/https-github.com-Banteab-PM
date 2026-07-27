import { auth } from './firebase';

export const API_URL = '/api';

/**
 * Helper to ensure auth is initialized before getting token
 */
async function getAuthToken(): Promise<string | null> {
  // 1. Initial check
  let user = auth.currentUser;
  
  // 2. If no user but persistence exists, wait briefly
  if (!user && localStorage.getItem('auth_persistence') === 'true') {
    user = await new Promise((resolve) => {
      let resolved = false;
      const unsubscribe = auth.onAuthStateChanged((u) => {
        if (u) {
          if (!resolved) {
            resolved = true;
            unsubscribe();
            resolve(u);
          }
        }
      });
      setTimeout(() => {
        if (!resolved) {
          resolved = true;
          unsubscribe();
          resolve(auth.currentUser);
        }
      }, 5000);
    });
  }

  if (user) {
    try {
      return await user.getIdToken();
    } catch (e) {
      console.warn('[API] getIdToken failed, trying force refresh');
      return await user.getIdToken(true).catch(() => null);
    }
  }

  return null;
}

export async function fetchApi(endpoint: string, options: RequestInit = {}) {
  const token = await getAuthToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as any),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const orgId = localStorage.getItem('active_org_id');
  if (orgId) {
    headers['x-org-id'] = orgId;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    console.warn(`[API] 401 Unauthorized for ${endpoint}`);
    
    // ONLY auto-logout if we aren't already on the auth page and it's not a public check
    const isAuthPage = window.location.pathname === '/auth' || window.location.pathname === '/';
    const isMeRequest = endpoint === '/auth/me';

    if (!isAuthPage && !isMeRequest) {
      console.log('[API] Auto-logging out due to 401...');
      localStorage.removeItem('active_org_id');
      window.location.href = '/auth';
    }
  }

  const text = await response.text();
  let data: any = null;
  
  console.log(`[API ${response.status}] ${endpoint} raw text:`, text);
  if (text && text.trim()) {
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.warn(`Response from ${endpoint} was not valid JSON:`, text.substring(0, 100));
    }
  }

  if (!response.ok) {
    const errorMessage = data?.error || data?.message || (data ? JSON.stringify(data) : null) || text || `API Request Failed: ${response.status}`;
    const error = new Error(errorMessage);
    (error as any).status = response.status;
    throw error;
  }

  return data;
}
