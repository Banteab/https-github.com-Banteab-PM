import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { BackButton } from '../components/BackButton';
import { HomeButton } from '../components/HomeButton';
import { 
  fetchApi 
} from '../lib/api';
import { 
  Layers, 
  Cpu, 
  Play, 
  ShieldCheck, 
  CheckSquare, 
  RefreshCw, 
  Database, 
  Send, 
  Terminal, 
  Clock, 
  AlertTriangle,
  UserCheck,
  ChevronRight,
  HelpCircle,
  Activity,
  ArrowLeft
} from 'lucide-react';

export default function AgentOrchestrator() {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  
  const [activeDag, setActiveDag] = useState<any>(null);
  const [pendingGates, setPendingGates] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [newPrompt, setNewPrompt] = useState('');
  const [newTitle, setNewTitle] = useState('');
  
  const [loading, setLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [gateNotes, setGateNotes] = useState<{ [key: string]: string }>({});
  const [tab, setTab] = useState<'dag' | 'agents' | 'bus' | 'memories'>('dag');

  // Load telemetry data from endpoint
  const loadData = async () => {
    if (!projectId) return;
    try {
      const [dagResult, agentsResult, msgsResult] = await Promise.allSettled([
        fetchApi(`/ai/aoc/active-dag?projectId=${projectId}`),
        fetchApi(`/ai/aoc/agents?projectId=${projectId}`),
        fetchApi(`/ai/aoc/messages?projectId=${projectId}`)
      ]);

      if (dagResult.status === 'fulfilled' && dagResult.value) {
        setActiveDag(dagResult.value.activeDag || null);
        setPendingGates(dagResult.value.pendingGates || []);
      }

      if (agentsResult.status === 'fulfilled' && agentsResult.value) {
        setAgents(agentsResult.value.agents || []);
      }

      if (msgsResult.status === 'fulfilled' && msgsResult.value) {
        setMessages(msgsResult.value.messages || []);
      }
    } catch (e) {
      console.warn('Transient error loading AOC telemetry data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Live polling for reactive execution states updates
    const timer = setInterval(loadData, 3000);
    return () => clearInterval(timer);
  }, [projectId]);

  const handleGenerateDag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrompt || !newTitle) return;
    setIsGenerating(true);
    try {
      await fetchApi('/ai/aoc/generate-dag', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          title: newTitle,
          prompt: newPrompt
        })
      });
      setNewPrompt('');
      setNewTitle('');
      await loadData();
    } catch (err) {
      console.error('Failed to generate DAG run', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleResolveGate = async (gateId: string, status: 'APPROVED' | 'REJECTED') => {
    const note = gateNotes[gateId] || '';
    try {
      await fetchApi('/ai/aoc/decide-gate', {
        method: 'POST',
        body: JSON.stringify({
          gateId,
          status,
          note
        })
      });
      setGateNotes(prev => ({ ...prev, [gateId]: '' }));
      await loadData();
    } catch (err) {
      console.error('Failed to resolve gate', err);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-24 text-white font-mono gap-4">
        <Activity className="animate-spin text-amber-400 w-8 h-8" />
        <p className="text-xs tracking-widest text-slate-500 uppercase animate-pulse">CONNECTING_AO_CORE_TELEMETRY...</p>
      </div>
    );
  }

  // Pre-seed mock/default memories for rich visualization
  const projectMemories = [
    { key: "DB_CONNECTIONS_POOL", content: "Limit target connections pool size to 10 limits for sqlite scalability." },
    { key: "CORS_POLICY_COMPLIANCE", content: "Only accept explicit credentials on developer origins." },
    { key: "TOKEN_TTL_PRESET", content: "Token validity threshold strictly locked at 3600 seconds." }
  ];

  return (
    <div className="space-y-12 pb-24 font-mono text-slate-300">
      {/* Structural Header */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <BackButton />
          <HomeButton label="Back to Home" />
        </div>
        <h1 className="text-3xl font-black text-white tracking-widest uppercase mb-1">
          Agent Orchestration Core
        </h1>
        <p className="text-[10px] uppercase text-slate-500 tracking-wide">
          Enterprise Multi-Agent Control Grid // System Brain Level 2
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        
        {/* Left Control and Generator Panel */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-[#0e0e0e] border border-white/10 p-6">
            <h2 className="text-xs font-black text-amber-500 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Play className="w-4 h-4" /> Trigger New Execution
            </h2>
            <form onSubmit={handleGenerateDag} className="space-y-4">
              <div>
                <label className="block text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-2">Workflow Title</label>
                <input 
                  type="text" 
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="e.g. Implement Payment API"
                  className="w-full bg-black border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-[8px] font-bold text-slate-500 uppercase tracking-wider mb-2">Prompt Objective</label>
                <textarea 
                  value={newPrompt}
                  onChange={e => setNewPrompt(e.target.value)}
                  placeholder="e.g. Add payment ledger records, integrate SQLite queries with secure transactions and RBAC authorization."
                  className="w-full bg-black border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono h-24 resize-none"
                  required
                />
              </div>
              <button 
                type="submit" 
                disabled={isGenerating}
                className="w-full bg-amber-400 hover:bg-amber-500 disabled:bg-slate-800 text-black font-bold uppercase text-[9px] tracking-widest py-3 transition-colors"
                id="btn-generate-dag"
              >
                {isGenerating ? 'GENERATING_GRAPH...' : '[CREATE_DAG_PIPELINE]'}
              </button>
            </form>
          </div>

          <div className="bg-[#0e0e0e] border border-white/10 p-6">
            <h2 className="text-xs font-black text-white uppercase tracking-widest mb-4 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-400" /> Human Gate Approvals
            </h2>
            {pendingGates.length === 0 ? (
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">No human gates currently requesting attention.</p>
            ) : (
              <div className="space-y-4">
                {pendingGates.map((gate) => (
                  <div key={gate.id} className="border border-white/10 p-4 bg-black/50 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-bold bg-amber-400/10 text-amber-400 px-2 py-0.5 border border-amber-400/20 uppercase">
                        {gate.gateType}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-300 font-bold uppercase leading-relaxed">
                      Approval requested to release DAG execution for: <span className="text-white">{(gate.requestedPayload as any).title || 'New Workflow'}</span>
                    </p>
                    <input 
                      type="text" 
                      value={gateNotes[gate.id] || ''}
                      onChange={e => setGateNotes(prev => ({ ...prev, [gate.id]: e.target.value }))}
                      placeholder="Add compliance context notes..."
                      className="w-full bg-black border border-white/10 px-2 py-1 text-[10px] font-mono text-white focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2 text-[8px] font-bold uppercase">
                      <button 
                        onClick={() => handleResolveGate(gate.id, 'APPROVED')}
                        className="py-2 border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500 hover:text-black text-blue-500 transition-all font-mono"
                      >
                        Approve execution
                      </button>
                      <button 
                        onClick={() => handleResolveGate(gate.id, 'REJECTED')}
                        className="py-2 border border-red-500/30 bg-red-500/10 hover:bg-red-500 hover:text-black text-red-500 transition-all font-mono"
                      >
                        Reject execution
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Observability and Diagnostics Panel */}
        <div className="lg:col-span-3 space-y-6">
          <div className="flex border-b border-white/10 gap-2 text-[10px] font-bold uppercase tracking-widest">
            <button 
              onClick={() => setTab('dag')}
              className={`px-4 py-3 border-b-2 transition-all ${tab === 'dag' ? 'border-amber-400 text-white bg-white/[0.02]' : 'border-transparent text-slate-500 hover:text-white'}`}
            >
              Dag Run View
            </button>
            <button 
              onClick={() => setTab('agents')}
              className={`px-4 py-3 border-b-2 transition-all ${tab === 'agents' ? 'border-amber-400 text-white bg-white/[0.02]' : 'border-transparent text-slate-500 hover:text-white'}`}
            >
              Agent Lifecycles
            </button>
            <button 
              onClick={() => setTab('bus')}
              className={`px-4 py-3 border-b-2 transition-all ${tab === 'bus' ? 'border-amber-400 text-white bg-white/[0.02]' : 'border-transparent text-slate-500 hover:text-white'}`}
            >
              Structured Bus Logger
            </button>
            <button 
              onClick={() => setTab('memories')}
              className={`px-4 py-3 border-b-2 transition-all ${tab === 'memories' ? 'border-amber-400 text-white bg-white/[0.02]' : 'border-transparent text-slate-500 hover:text-white'}`}
            >
              Knowledge Database
            </button>
          </div>

          <AnimatePresence mode="wait">
            {tab === 'dag' && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="space-y-6"
              >
                {!activeDag ? (
                  <div className="border border-white/5 bg-[#080808] p-12 text-center rounded-none font-mono">
                    <Terminal className="mx-auto w-8 h-8 text-slate-600 mb-4 animate-pulse" />
                    <p className="text-xs uppercase tracking-widest text-slate-400 font-bold mb-2">No Active Workflow Graph Initiated</p>
                    <p className="text-[10px] uppercase text-slate-600">Submit a prompt goal on the left to synthesize the Directed Acyclic Graph.</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="bg-[#0a0a0a] border border-white/5 p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div>
                        <span className="text-[8px] font-bold text-slate-500 tracking-widest uppercase">Active DAG Run</span>
                        <h3 className="text-base font-bold text-white uppercase tracking-tight">{activeDag.run.title}</h3>
                        <p className="text-[9px] text-slate-400 mt-1 uppercase">ID: {activeDag.run.id}</p>
                      </div>
                      <div className="flex items-center gap-4 text-[9px] font-bold uppercase">
                        <div>
                          <span className="text-slate-500 mr-2">Status:</span>
                          <span className={`px-2 py-1 rounded-sm ${activeDag.run.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : activeDag.run.status === 'RUNNING' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'}`}>
                            {activeDag.run.status}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 mr-2">Budget Guardrails:</span>
                          <span className="text-amber-400 font-mono">${activeDag.run.cumulativeCost.toFixed(3)} / ${activeDag.run.costLimit.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h4 className="text-[10px] text-slate-500 uppercase tracking-[0.2em] font-black">GRAPH_FLOW_STAGES</h4>
                      <div className="grid grid-cols-1 gap-3">
                        {activeDag.nodes.map((node: any, idx: number) => (
                          <div 
                            key={node.id} 
                            className={`border transition-all p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${node.status === 'COMPLETED' ? 'bg-[#040c06]/50 border-emerald-950 text-slate-300' : node.status === 'RUNNING' ? 'bg-[#030610]/50 border-blue-900/50 text-white shadow-[0_0_15px_rgba(59,130,246,0.05)]' : node.status === 'FAILED' ? 'bg-[#150404]/50 border-red-950 text-red-100' : 'bg-black/20 border-white/5'}`}
                          >
                            <div className="flex gap-4 items-center">
                              <span className="w-8 h-8 flex-shrink-0 flex items-center justify-center font-bold text-xs bg-white/5 text-slate-400 border border-white/10">
                                {idx + 1}
                              </span>
                              <div>
                                <h5 className="text-xs font-bold uppercase tracking-tight flex items-center gap-2">
                                  {node.title} 
                                  <span className="text-[8px] bg-slate-800 text-slate-400 font-mono px-1.5 py-0.5 border border-slate-700/50 uppercase">
                                    {node.agentType} Agent
                                  </span>
                                </h5>
                                <p className="text-[10px] text-slate-500 mt-1 uppercase max-w-xl">{node.payload.instruction}</p>
                                {node.dependencies && node.dependencies.length > 0 && (
                                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                    <span className="text-[8px] text-slate-600 uppercase font-black">Requires:</span>
                                    {node.dependencies.map((depId: string, i: number) => {
                                      const matchedNode = activeDag.nodes.find((n: any) => n.id === depId);
                                      return (
                                        <span key={i} className="text-[8px] font-bold text-slate-400 bg-white/5 px-1 py-0.5 font-mono">
                                          {matchedNode ? matchedNode.title.split(' ')[0] : 'Node'}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              {node.status === 'FAILED' && (
                                <div className="text-[9px] font-bold text-red-500 uppercase flex items-center gap-1.5 bg-red-950/20 border border-red-900/50 px-2 py-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> Self-Healing Active
                                </div>
                              )}
                              <span className={`text-[9px] font-bold uppercase tracking-widest px-3 py-1.5 border ${node.status === 'COMPLETED' ? 'bg-emerald-950/20 text-emerald-400 border-emerald-900/40' : node.status === 'RUNNING' ? 'bg-blue-950/20 text-blue-400 border-blue-900/40 animate-pulse' : node.status === 'FAILED' ? 'bg-red-950/25 text-red-400 border-red-900/40' : 'bg-black text-slate-600 border-white/5'}`}>
                                {node.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {tab === 'agents' && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {agents.length === 0 ? (
                    <div className="col-span-2 border border-white/5 bg-[#080808] p-12 text-center rounded-none font-mono">
                      <p className="text-xs uppercase tracking-widest text-slate-500">No agents synchronized. Boot state idle.</p>
                    </div>
                  ) : (
                    agents.map((agent) => (
                      <div key={agent.id} className="border border-white/10 bg-[#070707] p-5 space-y-4">
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-none bg-amber-400/10 border border-amber-400/20 flex items-center justify-center">
                              <Cpu className="w-4 h-4 text-amber-500" />
                            </div>
                            <div>
                              <h4 className="text-xs font-bold text-white uppercase tracking-tight">{agent.agentType} Agent</h4>
                              <p className="text-[8px] text-slate-500 font-mono">ID: {agent.agentId}</p>
                            </div>
                          </div>
                          <span className={`text-[8px] font-bold uppercase px-2 py-0.5 border ${agent.status === 'EXECUTING' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20 animate-pulse' : agent.status === 'RECOVERING' ? 'bg-red-500/10 text-red-400 border-red-500/20' : 'bg-slate-900 text-slate-500 border-white/5'}`}>
                            {agent.status}
                          </span>
                        </div>

                        {agent.lastMessage && (
                          <div className="bg-black border border-white/5 p-3 rounded-none">
                            <span className="text-[8px] block text-slate-600 uppercase font-black mb-1">Status Message</span>
                            <p className="text-[10px] text-zinc-300 font-mono leading-relaxed">{agent.lastMessage}</p>
                          </div>
                        )}

                        <div className="space-y-1">
                          <span className="text-[8px] block text-slate-600 uppercase font-black mb-1">Execution Streams</span>
                          {agent.systemLogs && agent.systemLogs.length > 0 ? (
                            <div className="space-y-1.5 h-24 overflow-y-auto pr-2 bg-black/40 p-2 font-mono text-[9px] text-slate-400">
                              {agent.systemLogs.map((log: any, i: number) => (
                                <div key={i} className="flex gap-2 items-start border-l border-white/10 pl-2 leading-relaxed">
                                  <span className="text-slate-600">[{log.timestamp.slice(11, 19)}]</span>
                                  <span className="text-white font-bold">{log.state}</span>
                                  <span>{log.message}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[9px] text-slate-600 uppercase">Harness output silent.</p>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}

            {tab === 'bus' && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="space-y-4"
              >
                <div className="bg-black/40 border border-white/10 p-6 space-y-4">
                  <div className="flex justify-between items-center border-b border-white/5 pb-4">
                    <div>
                      <h4 className="text-xs font-bold text-white uppercase">Structured Message Stream</h4>
                      <p className="text-[8px] text-slate-500 uppercase mt-0.5">Automated communications ledger. Free-text chats are forbidden.</p>
                    </div>
                    <span className="text-[8px] bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 font-bold uppercase">Bus active</span>
                  </div>

                  {messages.length === 0 ? (
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest text-center py-12">No communication cycles dispatched.</p>
                  ) : (
                    <div className="space-y-4 h-96 overflow-y-auto pr-2">
                      {messages.map((msg) => (
                        <div key={msg.id} className="border border-white/5 bg-[#050505] p-4 flex flex-col md:flex-row justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-[9px] font-bold uppercase">
                              <span className="text-amber-400">{msg.sender}</span>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                              <span className="text-blue-400">{msg.receiver}</span>
                              <span className="text-slate-600 font-mono">[{msg.msgType}]</span>
                            </div>
                            <div className="bg-black p-3 font-mono text-[10px] text-slate-300 max-w-xl">
                              <span className="text-[8px] block text-slate-600 uppercase font-black mb-1">Payload JSON</span>
                              <pre className="overflow-x-auto">{JSON.stringify(msg.payload, null, 2)}</pre>
                            </div>
                          </div>
                          <div className="text-[9px] text-slate-500 font-mono text-right flex flex-col justify-between">
                            <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                            <span className="text-[8px] text-slate-600 font-mono">ID: {msg.id.slice(0, 8)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {tab === 'memories' && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="space-y-6"
              >
                <div className="bg-[#090909] border border-white/10 p-6 space-y-4">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Tenant Level Shared Memory Store</h4>
                  <p className="text-[9px] text-slate-500 uppercase leading-relaxed">
                    Persistent insights cache. Separating system design patterns, design rules, past failures, and corrective compilation paths per workspace tenant context.
                  </p>
                  
                  <div className="grid grid-cols-1 gap-3">
                    {projectMemories.map((mem) => (
                      <div key={mem.key} className="bg-black border border-white/5 p-4 flex justify-between items-center">
                        <div>
                          <span className="text-[8px] bg-slate-800 text-slate-400 font-bold px-1.5 py-0.5 uppercase tracking-wide">
                            {mem.key}
                          </span>
                          <p className="text-[10px] text-zinc-300 font-mono mt-2 leading-relaxed">{mem.content}</p>
                        </div>
                        <Database className="w-5 h-5 text-slate-600 flex-shrink-0" />
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
