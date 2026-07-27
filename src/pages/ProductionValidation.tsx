import React, { useEffect, useState } from 'react';
import { fetchApi } from '../lib/api';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AlertOctagon, 
  CheckCircle2, 
  Cpu, 
  ExternalLink, 
  FlameKindling, 
  Layers, 
  Play, 
  RefreshCw, 
  ShieldAlert, 
  ShieldCheck, 
  Trophy, 
  Zap 
} from 'lucide-react';

export default function ProductionValidation() {
  const [scoreData, setScoreData] = useState<any>(null);
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningTest, setRunningTest] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [score, res] = await Promise.all([
        fetchApi('/validation/score'),
        fetchApi('/validation/results')
      ]);
      setScoreData(score);
      setResults(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runTest = async (type: string) => {
    setRunningTest(type);
    try {
      await fetchApi(`/validation/${type}`, { method: 'POST' });
      // Poll for update or just wait a bit
      setTimeout(loadData, 2000);
    } catch (e: any) {
      alert(e.message);
    } finally {
      setRunningTest(null);
    }
  };

  if (loading) return <div className="p-8 text-center font-sans">Calculating Readiness...</div>;

  return (
    <div className="min-h-screen bg-neutral-900 text-white p-8 font-sans">
      <header className="mb-12 flex justify-between items-end border-b border-white/10 pb-8">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 mb-2">
            <Cpu size={18} />
            <span className="text-xs font-bold uppercase tracking-[0.2em]">Quality Assurance Pipeline</span>
          </div>
          <h1 className="text-5xl font-black tracking-tighter">Production Readiness</h1>
          <p className="text-neutral-500 mt-4 max-w-xl">
            Automated stress testing, cross-tenant isolation verification, and billing enforcement auditing to ensure enterprise-grade stability.
          </p>
        </div>

        <div className="text-right">
          <div className="inline-flex flex-col items-end gap-2 bg-neutral-800 p-6 rounded-2xl border border-white/5">
             <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">Readiness Score</span>
             <div className="text-6xl font-black text-indigo-400 tabular-nums">
               {Math.round(scoreData?.score || 0)}%
             </div>
             <div className={`text-xs font-bold px-3 py-1 rounded-full ${
               scoreData?.rating === 'Enterprise Ready' ? 'bg-green-500/10 text-green-500' :
               scoreData?.rating === 'Production Ready' ? 'bg-indigo-500/10 text-indigo-500' :
               'bg-yellow-500/10 text-yellow-500'
             }`}>
               {scoreData?.rating || 'Calculating...'}
             </div>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Test Controls */}
        <div className="lg:col-span-1 space-y-4">
          <h2 className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-6 px-1">Validation Suites</h2>
          
          <TestButton 
            icon={<Layers size={20} />} 
            label="Load & Multi-Tenant" 
            desc="Simulate 3 orgs & 60 parallel commits"
            loading={runningTest === 'load'}
            active={runningTest === 'load'}
            onClick={() => runTest('load')}
          />
          
          <TestButton 
            icon={<ShieldAlert size={20} />} 
            label="Billing Enforcement" 
            desc="Verify guardrails for Free plan"
            loading={runningTest === 'billing'}
            active={runningTest === 'billing'}
            onClick={() => runTest('billing')}
          />

          <TestButton 
            icon={<Zap size={20} />} 
            label="AI Benchmark" 
            desc="Validate confidence & accuracy scores"
            loading={runningTest === 'ai'}
            active={runningTest === 'ai'}
            onClick={() => runTest('ai')}
          />

          <TestButton 
            icon={<FlameKindling size={20} />} 
            label="System Resilience" 
            desc="Inject failures & test recovery"
            loading={runningTest === 'resilience'}
            active={runningTest === 'resilience'}
            onClick={() => runTest('resilience')}
          />
          
          <button 
            onClick={loadData}
            className="w-full mt-8 flex items-center justify-center gap-2 text-neutral-500 hover:text-white transition-colors text-xs font-bold uppercase tracking-widest"
          >
            <RefreshCw size={14} />
            Refresh Results
          </button>
        </div>

        {/* Results Matrix */}
        <div className="lg:col-span-3 space-y-6">
           {Array.isArray(results) && results.map((sim) => (
             <motion.div 
               key={sim.id}
               initial={{ opacity: 0, scale: 0.98 }}
               animate={{ opacity: 1, scale: 1 }}
               className="bg-neutral-800/50 rounded-2xl border border-white/5 overflow-hidden group hover:border-indigo-500/30 transition-all"
             >
               <div className="p-6 flex items-start justify-between">
                 <div className="flex items-center gap-4">
                   <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                     sim.status === 'completed' ? 'bg-indigo-500/10 text-indigo-400' : 'bg-neutral-700 text-neutral-400'
                   }`}>
                     {sim.status === 'completed' ? <CheckCircle2 size={24} /> : <div className="animate-spin text-indigo-400"><RefreshCw size={24}/></div>}
                   </div>
                   <div>
                     <h3 className="text-xl font-bold">{sim.testName}</h3>
                     <div className="flex items-center gap-3 mt-1">
                        <span className="text-xs text-neutral-500 font-mono italic">{new Date(sim.startTime).toLocaleString()}</span>
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          sim.status === 'completed' ? 'bg-green-500/20 text-green-400' : 'bg-neutral-700 text-neutral-400'
                        }`}>
                          {sim.status}
                        </span>
                     </div>
                   </div>
                 </div>
                 <div className="text-right">
                    <span className="text-3xl font-black tracking-tight text-white/90">{Math.round(sim.score || 0)}</span>
                    <span className="text-xs text-neutral-500 ml-1">pts</span>
                 </div>
               </div>

               {sim.metrics && (
                 <div className="px-6 py-4 bg-neutral-900/50 border-t border-white/5 grid grid-cols-2 lg:grid-cols-4 gap-6">
                   {Object.entries(JSON.parse(sim.metrics)).map(([k, v]: [string, any]) => (
                     <div key={k}>
                       <p className="text-[10px] font-bold text-neutral-600 uppercase tracking-widest mb-1">{k.replace(/([A-Z])/g, ' $1')}</p>
                       <p className="text-sm font-mono text-neutral-300">
                         {typeof v === 'boolean' ? (v ? 'PASS' : 'FAIL') : 
                          typeof v === 'number' ? v.toFixed(2) : String(v)}
                       </p>
                     </div>
                   ))}
                 </div>
               )}
             </motion.div>
           ))}

           {(!Array.isArray(results) || results.length === 0) && (
             <div className="text-center py-40 border-2 border-dashed border-white/5 rounded-3xl">
                <AlertOctagon size={48} className="mx-auto text-neutral-800 mb-4" />
                <p className="text-neutral-500 font-medium">No production readiness tests have been executed yet.</p>
                <p className="text-neutral-700 text-sm mt-2 font-mono italic">Start with the Load Suite to generate baseline metrics.</p>
             </div>
           )}
        </div>
      </div>
    </div>
  );
}

function TestButton({ icon, label, desc, onClick, loading, active }: any) {
  return (
    <button 
      disabled={loading}
      onClick={onClick}
      className={`w-full p-5 rounded-2xl border text-left transition-all relative overflow-hidden group ${
        active ? 'bg-indigo-600 border-indigo-500' : 'bg-neutral-800 border-white/5 hover:border-white/20'
      }`}
    >
      <div className="flex items-start gap-4">
        <div className={`mt-1 p-2 rounded-lg ${active ? 'bg-white/20 text-white' : 'bg-neutral-700 text-neutral-400 group-hover:text-white transition-colors'}`}>
          {icon}
        </div>
        <div>
          <p className={`font-bold text-sm ${active ? 'text-white' : 'text-neutral-200'}`}>{label}</p>
          <p className={`text-[11px] mt-1 ${active ? 'text-indigo-100' : 'text-neutral-500'}`}>{desc}</p>
        </div>
      </div>
      {loading && (
        <motion.div 
          initial={{ left: '-100%' }}
          animate={{ left: '100%' }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }}
          className="absolute bottom-0 left-0 h-0.5 w-full bg-white/20"
        />
      )}
    </button>
  );
}
