import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { motion } from 'motion/react';
import { ArrowRight, Github, AlertTriangle, Terminal } from 'lucide-react';

export default function AuthPage() {
  const navigate = useNavigate();
  const { login, status, user } = useAuth();
  const [error, setError] = useState<React.ReactNode>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (status === 'READY' || status === 'NO_ORG') {
      navigate('/setup/wizard');
    }
  }, [status, user, navigate]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!event.origin.endsWith('.run.app') && !event.origin.includes('localhost')) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        const { userId, customToken, onboarded, ...profile } = event.data;
        login({ id: userId, ...profile, onboarded }, customToken);
        // We no longer navigate here, we let the useEffect above handle it when status flips to READY
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [login, navigate]);

  const handleGithubLogin = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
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
        setError('Popup blocked. Please enable popups for this site.');
      }
    } catch (err: any) {
      console.error("Auth Error:", err);
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-black p-6 font-mono selection:bg-amber-500/30 relative overflow-hidden">
      {/* Scanline Effect */}
      <div className="fixed inset-0 pointer-events-none z-50 opacity-[0.03] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
      
      {/* Grid Background */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(251,191,36,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(251,191,36,0.03)_1px,transparent_1px)] bg-[size:50px_50px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_80%)] pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-white/[0.02] p-10 rounded-none border border-white/10 backdrop-blur-xl shadow-2xl relative z-10"
      >
        <div className="absolute -top-px -left-px w-20 h-px bg-amber-400/50" />
        <div className="absolute -top-px -left-px w-px h-20 bg-amber-400/50" />
        <div className="absolute -bottom-px -right-px w-20 h-px bg-amber-400/50" />
        <div className="absolute -bottom-px -right-px w-px h-20 bg-amber-400/50" />

        <div className="flex flex-col items-center mb-10 text-center">
          <div className="w-16 h-16 bg-amber-400 rounded-none flex items-center justify-center mb-6 shadow-2xl shadow-amber-400/20 border border-amber-500">
            <Terminal className="w-8 h-8 text-black" />
          </div>
          <h2 className="text-3xl font-black text-white tracking-tighter uppercase leading-none">Init_Session</h2>
          <p className="text-slate-500 font-mono text-xs lowercase mt-4 leading-relaxed tracking-wider">{'>'} auth_required: secure_node_access</p>
        </div>
        
        {error && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-amber-400/10 text-amber-400 p-4 rounded-none mb-6 text-[10px] font-mono border border-amber-400/20 flex items-center gap-2 lowercase"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            [ERR]: {error}
          </motion.div>
        )}

        <div className="space-y-6">
          <div className="text-center space-y-4">
            <p className="text-slate-400 text-xs lowercase leading-relaxed">
              this system relies on github for identity. click the link below to initialize your neural connection.
            </p>
            
            <button 
              onClick={handleGithubLogin}
              disabled={loading}
              className="w-full bg-amber-400 hover:bg-white text-black font-black py-5 px-6 rounded-none transition-all shadow-2xl shadow-amber-400/10 flex items-center justify-center gap-4 group border-2 border-amber-400 uppercase text-lg"
            >
              {loading ? 'SYNCHRONIZING...' : (
                <>
                  <Github className="w-6 h-6" />
                  Connect with GitHub
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/5 text-center">
          <p className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] mb-4">Secured by Github OAuth // AES-256</p>
          <div className="flex justify-center gap-4 opacity-20">
            <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
            <div className="w-2 h-2 bg-white rounded-full animate-pulse delay-75" />
            <div className="w-2 h-2 bg-white rounded-full animate-pulse delay-150" />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
