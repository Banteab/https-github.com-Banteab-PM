import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../lib/api';
import { Github, Play, Cpu } from 'lucide-react';

const LandingPage: React.FC = () => {
  const [authError, setAuthError] = useState<string | React.ReactNode>("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const navigate = useNavigate();
  const { login, user, status } = useAuth();

  useEffect(() => {
    if (status === 'READY' && user) {
      navigate('/dashboard');
    }
  }, [status, user, navigate]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.origin.endsWith('.run.app') && !event.origin.includes('localhost')) return;
      
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        const { userId, customToken, onboarded, ...profile } = event.data;
        login({ id: userId, ...profile, onboarded }, customToken).then(() => {
          navigate('/dashboard');
        });
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [login, navigate]);

  const handleGitHubSignIn = async () => {
    setIsAuthenticating(true);
    setAuthError("");
    
    try {
      const url = '/api/auth/github/login';
      const width = 600;
      const height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;

      const authWindow = window.open(
        url,
        'github_oauth',
        `width=${width},height=${height},left=${left},top=${top}`
      );

      if (!authWindow) {
        setAuthError('Sign-in popup was blocked. Please allow popups.');
      }
    } catch (error: any) {
      console.error("Auth Error:", error);
      setAuthError(error.message);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleSandboxSignIn = async () => {
    setIsAuthenticating(true);
    setAuthError("");
    try {
      const data = await fetchApi('/auth/sandbox/login');
      await login(
        { 
          id: data.userId, 
          username: data.username, 
          email: data.email, 
          avatarUrl: data.avatarUrl, 
          onboarded: data.onboarded,
          githubId: 'sandbox_github'
        }, 
        data.customToken
      );
      navigate('/dashboard');
    } catch (error: any) {
      console.error("Sandbox login failed:", error);
      setAuthError("Failed to start Sandbox: " + error.message);
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-slate-200 flex flex-col font-sans selection:bg-amber-500/30">
      <main className="flex-grow flex flex-col items-center justify-center px-6">
        <div className="max-w-2xl w-full text-center py-24">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-8 text-white leading-tight">
              Connect your repo.<br />
              Tell the AI what you want to build.<br />
              Your engineering execution system is <span className="text-slate-400">generated automatically</span>.
            </h1>
            
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 mt-12 w-full max-w-lg mx-auto">
              <button
                onClick={handleGitHubSignIn}
                disabled={isAuthenticating}
                className="w-full sm:w-auto flex items-center justify-center gap-3 bg-white text-black px-8 py-4 rounded-lg font-medium text-base hover:bg-gray-100 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <Github size={20} />
                Continue with GitHub
              </button>

              <button
                onClick={handleSandboxSignIn}
                disabled={isAuthenticating}
                className="w-full sm:w-auto flex items-center justify-center gap-3 bg-zinc-900 border border-zinc-800 text-amber-400 px-8 py-4 rounded-lg font-medium text-base hover:bg-zinc-800 hover:border-zinc-750 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <Cpu size={20} className="animate-pulse" />
                Launch Sandbox Mode
              </button>
            </div>

            {authError && (
              <motion.p 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-red-400 text-sm mt-8 max-w-sm mx-auto bg-red-400/10 px-4 py-2 rounded-md border border-red-400/20"
              >
                {authError}
              </motion.p>
            )}
          </motion.div>
        </div>
      </main>
    </div>
  );
};

export default LandingPage;
