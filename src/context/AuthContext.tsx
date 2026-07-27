import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth } from '../lib/firebase.js';
import { signInWithCustomToken } from 'firebase/auth';
import { fetchApi } from '../lib/api.js';

interface User {
  id: string;
  githubId: string;
  username: string;
  email: string;
  avatarUrl: string;
  onboarded: boolean;
  orgId?: string;
  role?: string;
}

interface Organization {
  id: string;
  name: string;
  role: string;
}

export type InitStatus = 'LOADING' | 'UNAUTHENTICATED' | 'NO_ORG' | 'READY';

interface AuthContextType {
  user: User | null;
  organizations: Organization[];
  activeOrg: Organization | null;
  status: InitStatus;
  setActiveOrg: (orgId: string) => void;
  refreshUser: () => Promise<void>;
  login: (userData: User, customToken: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrg, setActiveOrgState] = useState<Organization | null>(null);
  const [status, setStatus] = useState<InitStatus>('LOADING');
  const isFirstAuthChange = React.useRef(true);

  const fetchOrgs = async () => {
    try {
      const orgs = await fetchApi('/auth/organizations');
      setOrganizations(orgs);
      
      const storedOrgId = localStorage.getItem('active_org_id');
      const foundOrg = orgs.find((o: Organization) => o.id === storedOrgId) || orgs[0];
      
      if (foundOrg) {
        setActiveOrgState(foundOrg);
        localStorage.setItem('active_org_id', foundOrg.id);
        setStatus('READY');
      } else if (orgs.length === 0) {
        setStatus('NO_ORG');
      } else {
        setStatus('READY');
      }
    } catch (error) {
      console.error('Failed to fetch orgs:', error);
      setStatus('READY');
    }
  };

  const fetchBackendUser = async () => {
    setStatus('LOADING');
    try {
      console.log('[AuthContext] Fetching user profile...');
      const userData = await fetchApi('/auth/me');
      console.log('[AuthContext] User profile received:', userData);
      setUser(userData.user); // The response from /me is { user, organization, context }
      await fetchOrgs();
    } catch (error: any) {
      console.error('[AuthContext] Failed to fetch user:', error);
      setUser(null);
      setStatus('UNAUTHENTICATED');
    }
  };

  const setActiveOrg = (orgId: string) => {
    const org = organizations.find(o => o.id === orgId);
    if (org) {
      setActiveOrgState(org);
      localStorage.setItem('active_org_id', org.id);
      // Reload page to refresh all context with new X-Org-Id header
      window.location.reload();
    }
  };

  useEffect(() => {
    console.log('[AuthContext] Setting up onAuthStateChanged listener');
    const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
      console.log('[AuthContext] onAuthStateChanged fired:', firebaseUser ? `User: ${firebaseUser.uid}` : 'null');
      
      const isFirst = isFirstAuthChange.current;
      isFirstAuthChange.current = false;

      if (firebaseUser) {
        await fetchBackendUser();
      } else {
        // If it's the first check and we think we should be logged in, wait a tiny bit
        if (isFirst && localStorage.getItem('auth_persistence') === 'true') {
          console.log('[AuthContext] No user but persistence found, waiting for re-auth...');
          await new Promise(r => setTimeout(r, 800));
          if (auth.currentUser) {
            console.log('[AuthContext] User appeared after wait!');
            return; 
          }
        }
        
        console.log('[AuthContext] No user found, setting UNAUTHENTICATED');
        setUser(null);
        setStatus('UNAUTHENTICATED');
      }
    });
    return () => unsubscribe();
  }, []);

  const refreshUser = async () => {
    if (auth.currentUser) {
      await fetchBackendUser();
    }
  };

  const login = async (userData: User, customToken: string) => {
    localStorage.setItem('auth_persistence', 'true');
    if (customToken) {
      await signInWithCustomToken(auth, customToken);
    }
  };

  const logout = async () => {
    try {
      await fetchApi('/auth/logout', { method: 'POST' });
    } catch(e) {}
    try {
      await auth.signOut();
      setUser(null);
      localStorage.removeItem('auth_persistence');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      organizations, 
      activeOrg, 
      setActiveOrg, 
      status, 
      refreshUser, 
      login, 
      logout 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
