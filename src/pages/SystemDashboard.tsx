import React, { useEffect, useState } from 'react';
import { fetchApi } from '../lib/api';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Activity, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Database, 
  FileText, 
  RefreshCw, 
  Search, 
  ShieldCheck, 
  Zap 
} from 'lucide-react';

export default function SystemDashboard() {
  const [health, setHealth] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'activity' | 'insights'>('overview');

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const [h, l, a] = await Promise.all([
        fetchApi('/system/health'),
        fetchApi('/system/logs'),
        fetchApi('/system/ai-audit')
      ]);
      setHealth(h);
      setLogs(l);
      setAudit(a);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleReplay = async (log: any) => {
    try {
      let jobId = null;
      if (log.payload) {
        const p = JSON.parse(log.payload);
        jobId = p.jobId;
      }
      
      if (!jobId) {
        alert("No job ID found for this event. Only queue events can be replayed.");
        return;
      }

      const res = await fetchApi('/system/replay', {
        method: 'POST',
        body: JSON.stringify({ jobId })
      });

      if (res.success) {
        alert("Replay initiated!");
        loadData();
      } else {
        throw new Error(res.error);
      }
    } catch (e: any) {
      alert("Replay failed: " + e.message);
    }
  };

  const getStatusColor = (status: string) => {
    const s = (status || '').toUpperCase();
    switch (s) {
      case 'SUCCESS':
      case 'HEALTHY':
      case 'OK':
        return 'text-green-500';
      case 'FAILURE':
      case 'UNHEALTHY':
      case 'ERROR':
        return 'text-red-500';
      case 'RETRY':
      case 'DEGRADED':
      case 'PROCESSING':
        return 'text-yellow-500';
      default:
        return 'text-gray-500';
    }
  };

  if (loading) return <div className="flex items-center justify-center h-screen font-sans">Loading Diagnostics...</div>;

  return (
    <div className="min-h-screen bg-gray-50 font-sans p-8">
      <header className="mb-8 flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight flex items-center gap-3">
            <Zap className="text-indigo-600" />
            Autonomous Execution Engine
          </h1>
          <p className="text-gray-500 mt-2">Production Reliability & AI Audit System</p>
        </div>
        <button 
          onClick={loadData}
          className="flex items-center gap-2 bg-white border border-gray-200 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
        >
          <RefreshCw size={18} />
          Refresh
        </button>
      </header>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-8">
        {(['overview', 'activity', 'insights'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-6 py-4 font-bold text-sm tracking-widest uppercase transition-all relative ${
              activeTab === tab ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            {tab === 'activity' ? 'Activity Stream' : tab === 'insights' ? 'Activity Insights' : 'Overview'}
            {activeTab === tab && (
              <motion.div 
                layoutId="activeTab"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600"
              />
            )}
          </button>
        ))}
      </div>

      <main>
        <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <motion.div 
              key="overview"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
            >
              {/* Health Cards */}
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <Activity className="text-indigo-600" />
                  <span className={`text-xs font-bold px-2 py-1 rounded bg-green-100 ${getStatusColor('OK')}`}>UP</span>
                </div>
                <h3 className="text-gray-500 text-sm font-medium">System Status</h3>
                <p className="text-2xl font-bold mt-1 text-gray-900">HEALTHY</p>
                <div className="mt-4 pt-4 border-t border-gray-50 flex flex-col gap-2">
                    {Array.isArray(health?.health) && health.health.map((h: any) => (
                      <div key={h.serviceName} className="flex justify-between text-xs">
                        <span className="text-gray-500">{h.serviceName}</span>
                        <span className={getStatusColor(h.status)}>{(h.status || '').toUpperCase()}</span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <Database className="text-indigo-600" />
                </div>
                <h3 className="text-gray-500 text-sm font-medium">Processing Queue</h3>
                <div className="mt-2 space-y-2">
                  {Array.isArray(health?.queueStats) && health.queueStats.map((s: any) => (
                    <div key={s.status} className="flex justify-between text-xs">
                      <span className="text-gray-600 capitalize">{s.status}</span>
                      <span className="font-bold text-indigo-600">{s.count}</span>
                    </div>
                  ))}
                  {health?.queueStats?.length === 0 && <p className="text-xs text-gray-400">No active jobs</p>}
                </div>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <ShieldCheck className="text-indigo-600" />
                </div>
                <h3 className="text-gray-500 text-sm font-medium">AI Success Rate</h3>
                <div className="mt-2 space-y-2">
                   {Array.isArray(health?.aiSuccessRate) && health.aiSuccessRate.map((s: any) => (
                    <div key={s.status} className="flex justify-between text-xs">
                      <span className="text-gray-600 capitalize">{s.status}</span>
                      <span className="font-bold text-indigo-600">{s.count}</span>
                    </div>
                  ))}
                  {health?.aiSuccessRate?.length === 0 && <p className="text-xs text-gray-400">No AI operations yet</p>}
                </div>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <Clock className="text-indigo-600" />
                </div>
                <h3 className="text-gray-500 text-sm font-medium">Last Event</h3>
                <p className="text-lg font-bold mt-1 text-gray-900">
                  {logs[0] ? new Date(logs[0].createdAt).toLocaleTimeString() : 'N/A'}
                </p>
                <p className="text-xs text-gray-400 mt-1 truncate">
                  {logs[0]?.eventType || 'No recent activity'}
                </p>
              </div>

              {/* Large Stats Card (Simulated) */}
              <div className="md:col-span-2 lg:col-span-4 bg-white p-6 rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <h3 className="text-gray-900 font-bold mb-6">Recent System Activity</h3>
                <div className="overflow-x-auto">
                   <table className="w-full text-left">
                     <thead>
                       <tr className="text-xs font-bold text-gray-400 uppercase tracking-widest border-b border-gray-100">
                         <th className="pb-4">Timestamp</th>
                         <th className="pb-4">Context</th>
                         <th className="pb-4">Event</th>
                         <th className="pb-4">Status</th>
                         <th className="pb-4">Details</th>
                       </tr>
                     </thead>
                     <tbody className="divide-y divide-gray-50">
                       {Array.isArray(logs) && logs.slice(0, 10).map((log) => (
                         <tr key={log.id} className="text-sm">
                           <td className="py-4 text-gray-500 font-mono text-xs">{new Date(log.createdAt).toLocaleString()}</td>
                           <td className="py-4 font-mono text-xs text-gray-400 truncate max-w-[150px]">{log.commitSha || 'system'}</td>
                           <td className="py-4 font-bold text-gray-700">{log.eventType}</td>
                           <td className="py-4 border-l-4 pl-4 border-indigo-500">
                             <div className="flex items-center gap-2">
                               {log.status === 'SUCCESS' ? <CheckCircle className="text-green-500" size={14}/> : <AlertTriangle className="text-red-500" size={14}/>}
                               <span className={`font-medium ${getStatusColor(log.status)}`}>{log.status}</span>
                             </div>
                           </td>
                           <td className="py-4 font-mono text-xs text-gray-400 truncate max-w-[200px]">{log.payload || log.error || '-'}</td>
                         </tr>
                       ))}
                     </tbody>
                   </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'activity' && (
            <motion.div 
              key="activity"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden"
            >
              <div className="p-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
                <div className="flex items-center gap-2 bg-white border border-gray-200 px-3 py-1.5 rounded-lg w-64 shadow-sm">
                  <Search size={16} className="text-gray-400" />
                  <input type="text" placeholder="Search trace ID..." className="bg-transparent border-none outline-none text-sm w-full" />
                </div>
              </div>
              <div className="overflow-x-auto">
                 <table className="w-full text-left">
                   <thead>
                     <tr className="text-xs font-bold text-gray-400 uppercase tracking-widest bg-gray-50 text-center">
                        <th className="p-4 w-12"><FileText size={16} /></th>
                        <th className="p-4 text-left">Event Trace</th>
                        <th className="p-4 text-left">Type</th>
                        <th className="p-4 text-left">Status</th>
                        <th className="p-4 text-left">Result/Error</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-gray-50">
                     {Array.isArray(logs) && logs.map((log) => (
                       <tr key={log.id} className="hover:bg-gray-50 transition-colors group">
                          <td className="p-4 text-gray-300 group-hover:text-indigo-400">
                            {log.status === 'SUCCESS' ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                          </td>
                          <td className="p-4">
                            <p className="text-sm font-bold text-gray-900">{new Date(log.createdAt).toLocaleString()}</p>
                            <p className="text-xs text-gray-400 font-mono mt-0.5">{log.id}</p>
                          </td>
                          <td className="p-4">
                            <span className="px-2 py-1 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase tracking-wider">
                              {log.eventType}
                            </span>
                          </td>
                          <td className="p-4">
                            <span className={`text-xs font-bold ${getStatusColor(log.status)}`}>{log.status}</span>
                          </td>
                          <td className="p-4 font-mono text-[11px] text-gray-500 max-w-lg break-words">
                            <div className="flex justify-between items-start gap-4">
                              <span>{log.error || log.payload}</span>
                              {log.status === 'FAILURE' && log.eventType === 'QUEUE' && (
                                <button 
                                  onClick={() => handleReplay(log)}
                                  className="flex-shrink-0 flex items-center gap-1 text-[10px] font-bold bg-gray-100 text-gray-700 px-2 py-1 rounded hover:bg-indigo-600 hover:text-white transition-colors"
                                >
                                  <RefreshCw size={10} />
                                  REPLAY
                                </button>
                              )}
                            </div>
                          </td>
                       </tr>
                     ))}
                   </tbody>
                 </table>
              </div>
            </motion.div>
          )}

          {activeTab === 'insights' && (
            <motion.div 
              key="insights"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              {Array.isArray(audit) && audit.map((entry) => (
                <div key={entry.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                  <div className="bg-gray-900 p-4 flex justify-between items-center text-white">
                    <div className="flex items-center gap-3">
                      <Zap className="text-yellow-400" size={20} />
                      <span className="font-bold">AI Decision Analysis</span>
                      <span className="text-xs opacity-50 font-mono">/ {entry.id}</span>
                    </div>
                    <div className="flex items-center gap-2">
                       <span className="text-xs opacity-70">{new Date(entry.createdAt).toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 p-6">
                    <div>
                      <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Input Context</h4>
                      <pre className="bg-gray-50 p-4 rounded-lg text-[11px] font-mono whitespace-pre-wrap max-h-48 overflow-y-auto">
                        {entry.inputData}
                      </pre>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">AI Reasoning</h4>
                      <div className="bg-indigo-50 p-4 rounded-lg">
                        <p className="text-sm font-medium text-indigo-900 border-l-4 border-indigo-300 pl-3 italic mb-4">
                          "{entry.reasoning}"
                        </p>
                        <div className="flex items-center justify-between">
                           <span className="text-xs text-indigo-600 font-bold uppercase">Confidence Score</span>
                           <span className={`font-mono font-bold ${entry.confidence > 0.8 ? 'text-green-500' : 'text-yellow-500'}`}>
                             {(entry.confidence * 100).toFixed(1)}%
                           </span>
                        </div>
                        <div className="w-full bg-indigo-200 h-1 mt-2 rounded-full overflow-hidden">
                           <motion.div 
                             initial={{ width: 0 }}
                             animate={{ width: `${entry.confidence * 100}%` }}
                             className="h-full bg-indigo-600"
                           />
                        </div>
                      </div>
                    </div>
                    <div>
                       <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Structured Match</h4>
                       <pre className="bg-green-50 p-4 rounded-lg text-[11px] font-mono text-green-800 whitespace-pre-wrap">
                        {entry.matchResult}
                      </pre>
                    </div>
                  </div>
                </div>
              ))}
              {(!Array.isArray(audit) || audit.length === 0) && (
                <div className="text-center py-20 bg-white rounded-xl border border-dashed border-gray-300">
                  <Zap className="mx-auto text-gray-200 mb-4" size={48} />
                  <p className="text-gray-400">No AI audit data found. Start matching commits to see logic traces.</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
