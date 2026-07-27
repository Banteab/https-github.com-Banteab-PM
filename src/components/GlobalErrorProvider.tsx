import React, { createContext, useContext, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, X, RefreshCw, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';

interface GlobalError {
  message: string;
  code?: string;
  details?: string;
}

interface ErrorContextType {
  setError: (error: GlobalError | null) => void;
}

const ErrorContext = createContext<ErrorContextType | undefined>(undefined);

export function GlobalErrorProvider({ children }: { children: React.ReactNode }) {
  const [error, setErrorState] = useState<GlobalError | null>(null);
  const navigate = useNavigate();

  const setError = useCallback((err: GlobalError | null) => {
    setErrorState(err);
  }, []);

  const handleResolution = () => {
    if (error?.code === 'AUTH_STALE_CONTEXT') {
      localStorage.clear();
      navigate('/onboarding');
    }
    setErrorState(null);
  };

  return (
    <ErrorContext.Provider value={{ setError }}>
      {children}
      <AnimatePresence>
        {error && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/60 backdrop-blur-xl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white rounded-[2.5rem] p-10 max-w-lg w-full shadow-2xl border border-red-100 text-center"
            >
              <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6 shrink-0">
                <AlertTriangle className="w-10 h-10" />
              </div>
              
              <h2 className="text-2xl font-bold text-slate-900 mb-2">System Integrity Alert</h2>
              <p className="text-slate-600 font-medium leading-relaxed mb-6">
                {error.message}
                {error.details && <span className="block text-slate-400 text-sm mt-1">{error.details}</span>}
              </p>

              <div className="flex gap-4">
                <button 
                  onClick={handleResolution}
                  className="flex-1 bg-slate-900 text-white font-bold py-4 rounded-2xl hover:bg-slate-800 transition-all flex items-center justify-center gap-2"
                >
                  {error.code === 'AUTH_STALE_CONTEXT' ? (
                    <>
                      <LogOut className="w-5 h-5 text-red-400" />
                      Reset Session
                    </>
                  ) : (
                    <>
                      <X className="w-5 h-5" />
                      Dismiss
                    </>
                  )}
                </button>
                <button 
                  onClick={() => window.location.reload()}
                  className="flex-1 bg-slate-50 text-slate-600 font-bold py-4 rounded-2xl hover:bg-slate-100 transition-all border border-slate-200 flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-5 h-5" />
                  Reload
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ErrorContext.Provider>
  );
}

export const useGlobalError = () => {
  const context = useContext(ErrorContext);
  if (!context) throw new Error('useGlobalError must be used within GlobalErrorProvider');
  return context;
};
