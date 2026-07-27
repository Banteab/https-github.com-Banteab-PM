/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router';
import AuthPage from './pages/AuthPage';
import LandingPage from './pages/LandingPage';
import Dashboard from './pages/Dashboard';
import TodayView from './pages/TodayView';
import ProjectSettings from './pages/ProjectSettings';
import SystemDashboard from './pages/SystemDashboard';
import Onboarding from './pages/Onboarding';
import OrgManagement from './pages/OrgManagement';
import ProductionValidation from './pages/ProductionValidation';
import OrganisationSettings from './pages/OrganizationSettings';
import ActivationFlow from './pages/ActivationFlow';
import TelegramOnboarding from './pages/TelegramOnboarding';
import RepositorySetup from './pages/RepositorySetup';
import RepositoryAnalysis from './pages/RepositoryAnalysis';
import IntentCollection from './pages/IntentCollection';
import ExecutionPlanning from './pages/ExecutionPlanning';
import AgentOrchestrator from './pages/AgentOrchestrator';
import UnifiedSetupWizard from './pages/UnifiedSetupWizard';
import Layout from './components/Layout';
import { GlobalErrorProvider } from './components/GlobalErrorProvider';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TenantProvider, useTenant } from './context/TenantContext';

function ProfileGuard({ children }: { children: React.ReactNode }) {
  const { user, status } = useAuth();
  const { tenant, loading: tenantLoading } = useTenant();

  if (status === 'LOADING' || tenantLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black font-mono">
        <div className="flex flex-col items-center gap-6">
          <div className="w-12 h-12 border-2 border-amber-400 border-t-transparent animate-spin" />
          <p className="text-amber-400 text-xs font-black uppercase tracking-[0.3em] animate-pulse">INIT_ENGINE...</p>
        </div>
      </div>
    );
  }

  if (status === 'UNAUTHENTICATED') {
    return <Navigate to="/auth" />;
  }
  
  if (status === 'NO_ORG') {
      return <Navigate to="/onboarding" />;
  }

  // Lifecycle check: Suspended orgs
  if (tenant?.status === 'SUSPENDED') {
     // Allow access only to organization settings
     const isSettings = window.location.pathname.includes('/settings/organization');
     if (!isSettings) {
       return (
         <div className="min-h-screen flex items-center justify-center bg-zinc-950 font-mono text-zinc-400 p-8">
           <div className="max-w-md space-y-6 text-center border border-red-900/30 p-12 rounded-2xl bg-black">
              <div className="text-red-500 font-black text-2xl tracking-tighter">ORG_SUSPENDED</div>
              <p className="text-xs uppercase tracking-widest leading-relaxed">
                Access to this workspace has been restricted. 
                Possible reasons: <span className="text-zinc-200">Payment Failure</span>, <span className="text-zinc-200">Policy Violation</span>.
              </p>
              <button 
                onClick={() => window.location.href = '/settings/organization'}
                className="w-full bg-red-950/30 text-red-500 border border-red-900/50 py-3 rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-red-900 hover:text-white transition"
              >
                Resolve in Settings
              </button>
           </div>
         </div>
       );
     }
  }

  return <>{children}</>;
}

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, status } = useAuth();
  
  if (status === 'LOADING') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black font-mono">
        <div className="flex flex-col items-center gap-6">
          <div className="w-12 h-12 border-2 border-amber-400 border-t-transparent animate-spin" />
          <p className="text-amber-400 text-xs font-black uppercase tracking-[0.3em] animate-pulse">AUTH_SYNC...</p>
        </div>
      </div>
    );
  }

  if (status === 'UNAUTHENTICATED') {
    return <Navigate to="/auth" />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <GlobalErrorProvider>
        <AuthProvider>
          <TenantProvider>
            <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/activation" element={<ActivationFlow />} />
            
            {/* ... rest of routes ... */}
            <Route path="/dashboard" element={
              <ProfileGuard>
                <Layout>
                  <Dashboard />
                </Layout>
              </ProfileGuard>
            } />
            <Route path="/project/:id" element={
              <ProfileGuard>
                <Layout>
                  <TodayView />
                </Layout>
              </ProfileGuard>
            } />
            
            <Route path="/project/:id/settings" element={
              <ProfileGuard>
                <Layout>
                  <ProjectSettings />
                </Layout>
              </ProfileGuard>
            } />

            <Route path="/project/:id/orchestrator" element={
              <ProfileGuard>
                <Layout>
                  <AgentOrchestrator />
                </Layout>
              </ProfileGuard>
            } />

            <Route path="/system/diagnostics" element={
              <ProfileGuard>
                <Layout>
                  <SystemDashboard />
                </Layout>
              </ProfileGuard>
            } />

            <Route path="/system/validation" element={
              <ProfileGuard>
                <Layout>
                  <ProductionValidation />
                </Layout>
              </ProfileGuard>
            } />

            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/onboarding/telegram" element={<TelegramOnboarding />} />

            {/* AI Engineering Boot Flow */}
            <Route path="/setup/wizard" element={<PrivateRoute><UnifiedSetupWizard /></PrivateRoute>} />
            <Route path="/setup/repository" element={<PrivateRoute><UnifiedSetupWizard /></PrivateRoute>} />
            <Route path="/setup/analysis/:id" element={<PrivateRoute><RepositoryAnalysis /></PrivateRoute>} />
            <Route path="/setup/intent/:id" element={<PrivateRoute><IntentCollection /></PrivateRoute>} />
            <Route path="/setup/planning/:id" element={<PrivateRoute><ExecutionPlanning /></PrivateRoute>} />
            
            <Route path="/settings/organization" element={
              <ProfileGuard>
                <Layout>
                  <OrganisationSettings />
                </Layout>
              </ProfileGuard>
            } />
          </Routes>
          </TenantProvider>
        </AuthProvider>
      </GlobalErrorProvider>
    </BrowserRouter>
  );
}
