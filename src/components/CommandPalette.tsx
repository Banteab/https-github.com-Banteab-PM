import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Zap, GitBranch, Settings, Users, Terminal, Cpu } from 'lucide-react';
import { useNavigate } from 'react-router';

export function CommandPalette({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onClose(); // Toggle
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  const commands = [
    { id: '1', label: 'Projects Dashboard', icon: GitBranch, action: () => navigate('/dashboard') },
    { id: '2', label: 'Create New Project Wizard', icon: Zap, action: () => navigate('/setup/wizard') },
    { id: '3', label: 'System Diagnostics', icon: Terminal, action: () => navigate('/system/diagnostics') },
    { id: '4', label: 'Organization Settings', icon: Settings, action: () => navigate('/settings/organization') },
  ];

  const filtered = commands.filter(c => c.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh] px-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="flex items-center px-4 py-4 border-b border-slate-100">
              <Search className="w-5 h-5 text-slate-400 mr-3" />
              <input 
                autoFocus
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search commands, projects, agents..."
                className="flex-1 bg-transparent border-none outline-none text-slate-900 placeholder:text-slate-400 font-medium"
              />
              <div className="px-2 py-1 bg-slate-100 rounded text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                ESC
              </div>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2">
              <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-3 py-2">Quick Actions</div>
              {filtered.map(cmd => (
                <button 
                  key={cmd.id}
                  onClick={() => { cmd.action(); onClose(); }}
                  className="w-full flex items-center gap-3 px-3 py-3 hover:bg-slate-50 rounded-xl transition-colors group"
                >
                  <div className="p-2 bg-slate-100 rounded-lg group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
                    <cmd.icon size={18} />
                  </div>
                  <span className="font-bold text-slate-700 tracking-tight">{cmd.label}</span>
                </button>
              ))}
            </div>

            <div className="bg-slate-50 px-4 py-3 border-t border-slate-100 flex justify-between items-center text-[10px] font-bold text-slate-400">
              <div className="flex gap-4">
                <span className="flex items-center gap-1"><span className="px-1.5 py-0.5 bg-white border border-slate-200 rounded">↑↓</span> Select</span>
                <span className="flex items-center gap-1"><span className="px-1.5 py-0.5 bg-white border border-slate-200 rounded">ENTER</span> Confirm</span>
              </div>
              <span className="flex items-center gap-1">Autonomous Core Interface v2.0</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
