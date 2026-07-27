import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { fetchApi } from '../lib/api';

export type OrgStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_DELETE' | 'DELETED';

interface TenantInfo {
  orgId: string;
  name: string;
  role: string;
  status: OrgStatus;
  plan: string;
  workspaceReady: boolean;
}

interface TenantContextType {
  tenant: TenantInfo | null;
  loading: boolean;
  error: string | null;
  refreshTenant: () => Promise<void>;
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const { activeOrg, user } = useAuth();
  const [tenant, setTenant] = useState<TenantInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTenantDetails = async () => {
    if (!activeOrg || !user) {
      setTenant(null);
      return;
    }

    setLoading(true);
    try {
      // In a real app, this might be /org/settings or similar
      const data = await fetchApi(`/auth/organizations/${activeOrg.id}/context`);
      setTenant({
        orgId: activeOrg.id,
        name: activeOrg.name,
        role: activeOrg.role,
        status: data.status || 'ACTIVE',
        plan: data.plan || 'free',
        workspaceReady: true
      });
      setError(null);
    } catch (err: any) {
      console.warn('Failed to fetch tenant context:', err);
      // Fallback tenant state so UI keeps functioning
      setTenant({
        orgId: activeOrg.id,
        name: activeOrg.name,
        role: activeOrg.role,
        status: 'ACTIVE',
        plan: 'free',
        workspaceReady: true
      });
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTenantDetails();
  }, [activeOrg?.id, user?.id]);

  return (
    <TenantContext.Provider value={{ 
      tenant, 
      loading, 
      error, 
      refreshTenant: fetchTenantDetails 
    }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const context = useContext(TenantContext);
  if (context === undefined) {
    throw new Error('useTenant must be used within a TenantProvider');
  }
  return context;
}
