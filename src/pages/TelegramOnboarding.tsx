import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';
import { 
  MessageSquare, 
  Send, 
  CheckCircle2, 
  ArrowRight, 
  ExternalLink,
  Bot,
  Zap
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';

const TelegramOnboarding: React.FC = () => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const navigate = useNavigate();

  const handleConnectTelegram = () => {
    setIsConnecting(true);
    // In a real app, this would open the Telegram Bot URL
    // e.g., window.open(`https://t.me/aiscale_bot?start=auth_token`, '_blank');
    
    // Simulating connection successful after a delay
    setTimeout(async () => {
      setIsConnecting(false);
      setIsConnected(true);
      
      // Update user profile indicating they are fully onboarded
      try {
        const user = auth.currentUser;
        if (user) {
          await updateDoc(doc(db, 'users', user.uid), {
            onboarded: true,
            updatedAt: serverTimestamp()
          });
        }
      } catch (err) {
        console.error("Failed to update onboarding status", err);
      }
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-black text-slate-300 flex flex-col font-mono selection:bg-amber-500/30">
      <div className="absolute top-0 left-0 w-full h-[500px] bg-gradient-to-b from-amber-500/5 to-transparent pointer-events-none" />
 
      <main className="flex-grow flex items-center justify-center p-6 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-amber-500/5 via-transparent to-transparent">
        <div className="max-w-xl w-full">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <div className="w-20 h-20 bg-amber-400 rounded-lg flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-amber-400/20">
              <MessageSquare size={40} className="text-black" />
            </div>

            <h1 className="text-4xl font-black mb-4 tracking-tighter text-white uppercase leading-none">Execution_Layer</h1>
            <p className="text-sm text-slate-500 mb-12 lowercase leading-relaxed">
              {'>'} connect your communication channel. <br />stop writing tickets, just talk to the mesh.
            </p>

            <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-10 mb-12 text-left space-y-8 backdrop-blur-xl">
              <div className="flex gap-5">
                <div className="w-10 h-10 rounded bg-amber-400 flex items-center justify-center text-black font-black shrink-0">1</div>
                <div>
                  <h3 className="font-bold text-white mb-1 uppercase text-sm tracking-tight">Add @AIscale_Bot</h3>
                  <p className="text-[10px] text-slate-600 leading-relaxed font-black uppercase tracking-widest">autonomous_comms_agent</p>
                </div>
              </div>
              <div className="flex gap-5">
                <div className="w-10 h-10 rounded bg-amber-400 flex items-center justify-center text-black font-black shrink-0">2</div>
                <div>
                  <h3 className="font-bold text-white mb-1 uppercase text-sm tracking-tight">Identify</h3>
                  <p className="text-[10px] text-slate-600 leading-relaxed font-black uppercase tracking-widest">handshake_protocol_l7</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center gap-4">
              {!isConnected ? (
                <button
                  onClick={handleConnectTelegram}
                  disabled={isConnecting}
                  className="group relative flex items-center justify-center gap-3 bg-amber-400 text-black px-12 py-6 rounded-none font-black text-xl hover:bg-white transition-all shadow-2xl shadow-amber-400/10 active:scale-95 disabled:opacity-50 border-2 border-amber-400 w-full"
                >
                  <Send size={24} />
                  {isConnecting ? 'HANDSHAKING...' : 'SYNC_TELEGRAM'}
                  <ExternalLink size={20} className="opacity-50 group-hover:translate-x-1 transition-transform" />
                </button>
              ) : (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-8 w-full"
                >
                  <div className="bg-amber-400/10 border border-amber-400/20 p-8 rounded-2xl flex items-center gap-5 text-left">
                    <CheckCircle2 className="text-amber-400" size={32} />
                    <div>
                      <h4 className="font-bold text-amber-400 uppercase tracking-tight">Sync_Synchronized</h4>
                      <p className="text-[10px] text-slate-600 font-black uppercase tracking-widest">Protocol_Active</p>
                    </div>
                  </div>

                  <button
                    onClick={() => navigate('/dashboard')}
                    className="w-full flex items-center justify-center gap-3 bg-white text-black px-12 py-6 rounded-none font-black text-xl hover:bg-amber-400 transition-all active:scale-95 shadow-2xl border-2 border-white"
                  >
                    COMMAND_CENTER
                    <ArrowRight size={24} className="opacity-50" />
                  </button>
                </motion.div>
              )}
              
              {!isConnected && (
                <button 
                  onClick={() => navigate('/dashboard')}
                  className="text-[10px] font-black text-slate-600 uppercase tracking-[0.4em] hover:text-amber-400 transition-colors py-6"
                >
                  [SKIP_INITIALIZATION]
                </button>
              )}
            </div>
          </motion.div>

          {/* Infrastructure status */}
          <div className="mt-28 grid grid-cols-2 gap-6">
             <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                <Bot size={24} className="text-amber-400" />
                <p className="text-[10px] uppercase font-black text-slate-600 tracking-[0.2em]">Agent_Link</p>
                <p className="text-[11px] text-slate-500 lowercase leading-relaxed">{'>'} scanning repo for targets...</p>
             </div>
             <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                <Zap size={24} className="text-amber-400" />
                <p className="text-[10px] uppercase font-black text-slate-600 tracking-[0.2em]">V_Mesh</p>
                <p className="text-[11px] text-slate-500 lowercase leading-relaxed">ready_to_deploy &lt;30s</p>
             </div>
          </div>
        </div>
      </main>

      <footer className="p-10 text-center text-[10px] font-black text-slate-800 uppercase tracking-[0.5em]">
        AISCALE_SYSTEMS_OPERATIONAL // MXXVI
      </footer>
    </div>
  );
};

export default TelegramOnboarding;
