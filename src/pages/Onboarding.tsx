import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../lib/api';
import { 
  Building2, 
  Github, 
  Terminal, 
  Loader2, 
  CheckCircle2,
  AlertTriangle,
  ChevronRight, 
  Zap, 
  ShieldCheck
} from 'lucide-react';

const Onboarding: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState(1);
  const { user, status, refreshUser } = useAuth();
  const authLoading = status === 'LOADING';
  const [error, setError] = useState("");
  const [pollingError, setPollingError] = useState("");
  const navigate = useNavigate();

  // Step 1: Workspace State
  const [workspaceName, setWorkspaceName] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false);

  // Step 2: GitHub State
  const [isConnectingGithub, setIsConnectingGithub] = useState(false);
  const [isPollingGithub, setIsPollingGithub] = useState(false);
  const [customAppSlug, setCustomAppSlug] = useState("");

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'GITHUB_INSTALL_SUCCESS') {
        const { workspaceId: wId } = event.data;
        if (wId) {
          setWorkspaceId(wId);
          setStep(2);
          setIsPollingGithub(true);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    const githubInstalled = searchParams.get('github_installed') === 'true';
    const workspaceIdFromUrl = searchParams.get('workspaceId');

    if (githubInstalled && workspaceIdFromUrl) {
      setWorkspaceId(workspaceIdFromUrl);
      setStep(2);
      setIsPollingGithub(true);
    } else if (user) {
      setWorkspaceName(`Workspace`);
    }
  }, [user, searchParams]);

  useEffect(() => {
    if (!isPollingGithub || !workspaceId) return;

    let interval: any;
    let attempts = 0;
    
    interval = setInterval(async () => {
       attempts++;
       if (attempts > 30) { // 1 minute timeout
         setPollingError("Polling timeout. Please try refreshing the page.");
         setIsPollingGithub(false);
         clearInterval(interval);
         return;
       }

       try {
         console.log(`[Onboarding] Polling status for ${workspaceId}...`);
         const data = await fetchApi(`/github/setup/status/${workspaceId}`);
         console.log(`[Onboarding] Polling result:`, data);
         if (data.status === 'active') {
           setIsPollingGithub(false);
           setStep(3);
         }
       } catch (err: any) {
         console.error('Polling error:', err);
         if (err.message.includes('Authentication')) {
            // Keep waiting, auth might be initializing
         } else {
            setPollingError(err.message || "Failed to check installation status");
            setIsPollingGithub(false);
            clearInterval(interval);
         }
       }
    }, 2000);

    return () => clearInterval(interval);
  }, [isPollingGithub, workspaceId]);

  const handleCreateWorkspace = async () => {
    if (!workspaceName.trim()) {
      setError("Please enter a workspace name");
      return;
    }

    setIsCreatingWorkspace(true);
    setError("");

    try {
      const data = await fetchApi('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: workspaceName })
      });
      
      setWorkspaceId(data.id);
      
      // Success - Move to Step 2
      setStep(2);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred");
    } finally {
      setIsCreatingWorkspace(false);
    }
  };

  const handleConnectGithub = () => {
    const appSlug = customAppSlug || (import.meta as any).env.VITE_GITHUB_APP_SLUG || 'aiscale-cluster';
    setIsConnectingGithub(true);
    const setupUrl = `https://github.com/apps/${appSlug}/installations/new?state=${workspaceId}`;
    
    const newWindow = window.open(setupUrl, "_blank", "noopener,noreferrer");
    
    if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
      // Popup blocked fallback
      setError("Popup blocked. Please allow popups to continue linking GitHub.");
      setIsConnectingGithub(false);
    }
  };

  const handleCompleteOnboarding = async () => {
    try {
      await fetchApi('/auth/onboard', { method: 'POST' });
      await refreshUser();
      navigate('/dashboard');
    } catch (err: any) {
      console.error("Failed to complete onboarding:", err);
      setError("Failed to finalize setup. Please try again.");
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center font-mono">
        <div className="w-12 h-12 border-2 border-amber-400 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-amber-400 font-bold uppercase tracking-widest text-[10px]">// mounting_system...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-slate-300 flex flex-col font-mono selection:bg-amber-500/30 relative">
      {/* Scanline Effect */}
      <div className="fixed inset-0 pointer-events-none z-50 opacity-[0.03] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
      
      <div className="absolute top-0 left-0 w-full h-[500px] bg-gradient-to-b from-amber-500/5 to-transparent pointer-events-none" />
      <div className="absolute inset-0 bg-[linear-gradient(rgba(251,191,36,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(251,191,36,0.02)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_80%)] pointer-events-none" />
      
      <header className="p-6 border-b border-white/10 bg-black/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-400 rounded-none flex items-center justify-center shadow-[0_0_20px_rgba(251,191,36,0.1)] border border-amber-500/50">
              <Terminal size={18} className="text-black" />
            </div>
            <span className="font-mono font-bold text-lg text-white uppercase tracking-tighter">AIscale // NODE_AUTH</span>
          </div>
          <div className="flex items-center gap-6 text-[10px] font-mono font-black uppercase tracking-[0.2em] text-slate-600">
            <span className={step === 1 ? "text-amber-400" : "text-slate-800"}>01_WORKSPACE</span>
            <div className="w-8 h-px bg-white/5" />
            <span className={step === 2 ? "text-amber-400" : "text-slate-800"}>02_INTELLIGENCE</span>
            <div className="w-8 h-px bg-white/5" />
            <span className="text-slate-800">03_DONE</span>
          </div>
        </div>
      </header>

      <main className="flex-grow flex items-center justify-center p-6 relative">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-md w-full bg-white/[0.02] p-10 rounded-3xl border border-white/10 backdrop-blur-xl"
            >
              <div className="mb-10">
                <h1 className="text-3xl font-black mb-2 tracking-tight text-white uppercase">Initialize</h1>
                <p className="text-slate-500 font-mono text-sm lowercase leading-relaxed">{'>'} configure your autonomous engineering cluster.</p>
              </div>

              <div className="space-y-8">
                <div className="space-y-3">
                  <label className="text-[10px] font-mono font-black text-amber-400 uppercase tracking-widest pl-1">ORG_IDENTITY</label>
                  <div className="relative group">
                    <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-amber-400 transition-colors" size={20} />
                    <input
                      type="text"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      placeholder="e.g. core-services"
                      className="w-full bg-white/[0.03] border border-white/10 rounded-xl py-5 pl-12 pr-4 focus:outline-none focus:border-amber-400 transition-all font-mono text-lg text-white"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-amber-400 text-xs bg-amber-400/5 px-4 py-3 rounded-xl border border-amber-400/20 font-mono lowercase">[ERROR]: {error}</p>
                )}

                <button
                  onClick={handleCreateWorkspace}
                  disabled={isCreatingWorkspace}
                  className="w-full bg-amber-400 text-black py-5 rounded-none font-mono font-bold flex items-center justify-center gap-3 hover:bg-white transition-all active:scale-95 disabled:opacity-50 text-xl border-2 border-amber-400"
                >
                  {isCreatingWorkspace ? (
                    <Loader2 size={24} className="animate-spin" />
                  ) : (
                    <>
                      READY_FOR_SYNC
                      <ChevronRight size={20} />
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl w-full"
            >
              <div className="bg-white/[0.02] p-12 rounded-3xl border border-white/10 backdrop-blur-xl text-center">
                {isPollingGithub ? (
                  <div className="py-12">
                    <Loader2 size={48} className="animate-spin text-amber-400 mx-auto mb-6" />
                    <h1 className="text-3xl font-black mb-2 tracking-tight text-white uppercase">Waiting_for_GitHub</h1>
                    <p className="text-slate-500 font-mono text-sm">Please do not close this window...</p>
                  </div>
                ) : pollingError ? (
                  <div className="py-12">
                    <AlertTriangle size={48} className="text-amber-400 mx-auto mb-6" />
                    <h1 className="text-3xl font-black mb-2 tracking-tight text-white uppercase">Link_Failed</h1>
                    <p className="text-amber-400 font-mono text-xs mb-6 uppercase border border-amber-400/20 bg-amber-400/5 p-4 rounded-xl">{pollingError}</p>
                    <button
                      onClick={() => {
                        setPollingError("");
                        setIsPollingGithub(true);
                        setStep(2);
                      }}
                      className="bg-amber-400 text-black px-8 py-3 rounded-none font-mono font-bold hover:bg-white transition-all uppercase"
                    >
                      Retry_Polling
                    </button>
                    <button
                      onClick={() => {
                        setPollingError("");
                        setIsPollingGithub(false);
                      }}
                      className="ml-4 text-slate-500 font-mono text-xs uppercase hover:text-white transition-colors underline underline-offset-4"
                    >
                      Back_to_Install
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="w-20 h-20 bg-amber-400/10 border border-amber-400/20 rounded-3xl flex items-center justify-center mx-auto mb-10 shadow-inner">
                      <Github size={40} className="text-amber-400" />
                    </div>
                    <h1 className="text-4xl font-black mb-4 tracking-tighter text-white uppercase">Link_Codebase</h1>
                    <p className="text-lg text-slate-500 mb-8 font-mono lowercase leading-relaxed">install our github app to map architecture and <br />bootstrap contributor intelligence.</p>
                    
                    <div className="mb-8 max-w-sm mx-auto space-y-3">
                      <label className="text-[10px] font-mono font-black text-amber-400 uppercase tracking-widest block text-left pl-1">GITHUB_APP_SLUG</label>
                      <input
                        type="text"
                        value={customAppSlug}
                        onChange={(e) => setCustomAppSlug(e.target.value)}
                        placeholder="your-app-slug (from GitHub Settings)"
                        className="w-full bg-white/[0.03] border border-white/10 rounded-xl py-3 px-4 focus:outline-none focus:border-amber-400 transition-all font-mono text-sm text-white"
                      />
                      <div className="text-[10px] text-slate-600 text-left pl-1 space-y-3 font-mono uppercase">
                        <div>
                          <p className="text-amber-400/50 italic">{"//"} HOW TO GET THE SLUG:</p>
                          <p>1. SETTINGS {">"} DEVELOPER SETTINGS {">"} GITHUB APPS</p>
                          <p>2. COPY SLUG FROM THE 'PUBLIC LINK' FIELD</p>
                        </div>

                        <div className="pt-2 border-t border-white/5 space-y-1">
                          <p className="text-amber-400/50 italic">{"//"} REQUIRED PERMISSIONS (FOR 'PUSH' EVENT):</p>
                          <p>1. REPOSITORY PERMISSIONS {">"} CONTENTS: READ-ONLY</p>
                          <p>2. REPOSITORY PERMISSIONS {">"} ISSUES: READ {"&"} WRITE</p>
                          <p className="text-[9px] pt-1 italic text-slate-500">{"//"} NOW 'PUSH' WILL APPEAR IN WEBHOOK EVENTS</p>
                        </div>
                        
                        <div className="pt-2 border-t border-white/5">
                          <p className="text-amber-400/50 italic">{"//"} REQUIRED URLS:</p>
                          <p className="normal-case text-slate-400 select-all p-2 bg-black/40 rounded border border-white/5 mt-1">
                            {window.location.origin}/api/github/setup/callback
                          </p>
                          <p className="text-[9px] mt-1 italic">PASTE INTO "CALLBACK URL" {"&"} "SETUP URL"</p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-12 text-left">
                      <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-3">
                        <ShieldCheck className="text-amber-400" size={28} />
                        <h3 className="font-mono font-bold text-white uppercase text-xs">AES_SECURE</h3>
                        <p className="text-[10px] text-slate-500 font-mono lowercase leading-relaxed">restricted app scopes with fine-grained identity control.</p>
                      </div>
                      <div className="p-6 rounded-2xl bg-white/[0.03] border border-white/5 space-y-3">
                        <Zap className="text-amber-400" size={28} />
                        <h3 className="font-mono font-bold text-white uppercase text-xs">MESH_SYNC</h3>
                        <p className="text-[10px] text-slate-500 font-mono lowercase leading-relaxed">instant file-tree scanning and ownership resolution.</p>
                      </div>
                    </div>

                    <button
                      onClick={handleConnectGithub}
                      disabled={isConnectingGithub}
                      className="group flex items-center gap-4 bg-amber-400 text-black px-12 py-6 rounded-none font-mono font-bold text-xl hover:bg-white transition-all shadow-[0_0_40px_rgba(251,191,36,0.1)] active:scale-95 disabled:opacity-50 mx-auto border-2 border-amber-400"
                    >
                      <Github size={24} />
                      {isConnectingGithub ? 'LINKING...' : 'INSTALL_GITHUB_APP'}
                      <ChevronRight size={24} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="max-w-md w-full bg-white/[0.02] p-10 rounded-3xl border border-white/10 backdrop-blur-xl text-center"
            >
              <CheckCircle2 size={64} className="text-amber-400 mx-auto mb-6" />
              <h1 className="text-3xl font-black mb-2 tracking-tight text-white uppercase">Sync_Complete</h1>
              <p className="text-slate-500 font-mono text-sm lowercase leading-relaxed mb-8">{'>'} your cluster is now autonomous.</p>
              
              {error && (
                <p className="text-amber-400 text-xs bg-amber-400/5 px-4 py-3 rounded-xl border border-amber-400/20 font-mono lowercase mb-4">[ERROR]: {error}</p>
              )}

              <button
                onClick={handleCompleteOnboarding}
                className="w-full bg-white text-black py-5 rounded-none font-mono font-bold hover:bg-amber-400 transition-all text-xl"
              >
                ACCESS_DASHBOARD
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="p-8 text-center">
        <p className="text-[10px] font-mono font-black text-slate-800 uppercase tracking-[0.4em]">
          SECURITY_TYPE: ENCRYPTED // SOC2_COMPLIANT // ZERO_TRUST
        </p>
      </footer>
    </div>
  );
};

export default Onboarding;
