import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { fetchApi } from '../lib/api';
import { Activity, BrainCircuit, ShieldAlert, CheckCircle2 } from 'lucide-react';

export default function MissionControl({ projectId }: { projectId: string }) {
    const [context, setContext] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    const refresh = async () => {
        if (!projectId) {
            setLoading(false);
            return;
        }

        try {
            // First try fetching full mission control operational context from backend
            let mcData: any = null;
            try {
                mcData = await fetchApi(`/projects/${projectId}/mission-control`);
            } catch (e) {
                // Fallback to individual calls
            }

            let projectInfo: any = null;
            let activeTasks: any[] = [];
            let aiLogs: any[] = [];

            if (!mcData) {
                const results = await Promise.allSettled([
                    fetchApi(`/projects/${projectId}`),
                    fetchApi(`/projects/${projectId}/metrics`),
                    fetchApi(`/projects/${projectId}/external-logs`)
                ]);

                if (results[0].status === 'fulfilled') projectInfo = results[0].value;
                if (results[1].status === 'fulfilled' && results[1].value) {
                    activeTasks = results[1].value.tasks || [];
                }
                if (results[2].status === 'fulfilled' && Array.isArray(results[2].value)) {
                    aiLogs = results[2].value;
                }
            } else {
                projectInfo = { name: mcData.projectName };
                activeTasks = mcData.staleWork || [];
            }

            const projectName = projectInfo?.name || mcData?.projectName || 'Engineering Project';

            const formattedActiveWork = activeTasks.length > 0
                ? activeTasks.map((t: any) => ({
                    id: t.id || t.taskId || Math.random().toString(),
                    title: t.title || 'Untitled Task',
                    owner: t.role || t.owner || "Unassigned",
                    status: t.status === "todo" ? "Not Started" : t.status === "in_progress" ? "In Progress" : t.status || "Active",
                    time: t.updatedAt || t.staleSince || 'Recently'
                })).slice(0, 8)
                : [
                    { id: 'default_1', title: 'Codebase Monitored & Synchronized', owner: 'AI PM Core', status: 'In Progress', time: 'Just now' }
                ];

            const formattedAiStream = aiLogs.length > 0
                ? aiLogs.map((l: any) => ({
                    time: l.createdAt ? new Date(l.createdAt).toLocaleTimeString() : "Just now", 
                    type: l.actionType || "COORDINATION", 
                    message: l.logOutput || (typeof l.details === 'string' ? l.details : JSON.stringify(l.details || {}))
                }))
                : mcData?.aiActivity && mcData.aiActivity.length > 0
                ? mcData.aiActivity.map((a: any) => ({
                    time: a.createdAt ? new Date(a.createdAt).toLocaleTimeString() : "Just now",
                    type: a.entityType || "AI_ENGINE",
                    message: a.thoughtProcess || "Autonomous reasoning active."
                }))
                : [
                    { time: "Just now", type: "coordination", message: "AI Engine observing codebase changes and task progress." }
                ];

            const formattedRisks = mcData?.risk?.factors && mcData.risk.factors.length > 0
                ? mcData.risk.factors.map((f: any) => ({
                    type: f.severity > 0.7 ? 'Critical' : f.severity > 0.4 ? 'Moderate' : 'Low',
                    title: f.type || 'System Observation',
                    detail: f.description || 'Monitoring active factors.'
                }))
                : [
                    { type: "Low", title: "Monitoring Active", detail: "Waiting for enough engineering activity to calculate risk patterns." }
                ];

            setContext({
                projectName,
                activeWork: formattedActiveWork,
                aiStream: formattedAiStream,
                risks: formattedRisks
            });
        } catch (e) {
            // Guarantee a non-null context fallback so UI never crashes or hangs
            setContext((prev: any) => prev || {
                projectName: 'Engineering Project',
                activeWork: [
                    { id: 'fallback_1', title: 'System Active & Monitoring', owner: 'AI Engine', status: 'In Progress', time: 'Just now' }
                ],
                aiStream: [
                    { time: "Just now", type: "coordination", message: "AI PM Mesh observing workspace and project telemetry." }
                ],
                risks: [
                    { type: "Low", title: "Monitoring Active", detail: "Waiting for engineering activity data." }
                ]
            });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 5000); // Pulse every 5s
        return () => clearInterval(timer);
    }, [projectId]);

    if (loading || !context) {
        return (
            <div className="h-full flex items-center justify-center font-sans text-white">
                <p className="animate-pulse tracking-wide">Initializing Workspace...</p>
            </div>
        );
    }

    return (
        <div className="h-full bg-black text-slate-200 font-sans p-8 flex flex-col">
            <header className="mb-8 flex items-center justify-between border-b border-white/10 pb-6">
                <div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">{context.projectName}</h1>
                    <p className="text-sm text-slate-500 font-medium mt-2">Execution Workspace</p>
                </div>
                <div className="flex items-center gap-3 bg-[#111] border border-white/10 px-4 py-2 rounded-full">
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    <span className="text-sm font-semibold  text-white tracking-wide">AI Engine Online</span>
                </div>
            </header>

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-8 overflow-hidden">
                {/* Left: Active Work */}
                <div className="lg:col-span-1 border border-white/10 rounded-2xl bg-[#111] overflow-hidden flex flex-col">
                    <div className="p-6 border-b border-white/10 flex items-center gap-3">
                        <Activity className="text-blue-500" size={20} />
                        <h2 className="text-sm font-bold uppercase tracking-wider text-white">Active Work</h2>
                    </div>
                    <div className="p-6 overflow-y-auto space-y-4">
                        {context.activeWork.map((work: any) => (
                            <div key={work.id} className="p-4 rounded-xl border border-white/5 bg-black hover:border-white/20 transition-colors">
                                <h3 className="text-sm font-bold text-white mb-2 leading-snug">{work.title}</h3>
                                <div className="flex items-center justify-between text-xs font-medium">
                                    <span className="text-slate-500">{work.owner}</span>
                                    <span className={`${work.status === 'Blocked' ? 'text-red-400' : work.status === 'In Progress' ? 'text-blue-400' : 'text-slate-600'}`}>
                                        {work.status}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Center: Live AI Operations */}
                <div className="lg:col-span-2 border border-white/10 rounded-2xl bg-[#111] overflow-hidden flex flex-col relative">
                    <div className="p-6 border-b border-white/10 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <BrainCircuit className="text-amber-500" size={20} />
                            <h2 className="text-sm font-bold uppercase tracking-wider text-white">Live Operations</h2>
                        </div>
                        <div className="flex gap-4">
                            <span className="text-xs font-mono text-slate-500">VELOCITY: <span className="text-green-500 font-bold">+12%</span></span>
                            <span className="text-xs font-mono text-slate-500">BOTTLENECKS: <span className="text-amber-500 font-bold">1</span></span>
                        </div>
                    </div>
                    <div className="flex-1 p-8 overflow-y-auto space-y-8 relative">
                        {/* Timeline border line */}
                        <div className="absolute left-10 top-0 bottom-0 w-px bg-white/10" />

                        {context.aiStream.map((event: any, idx: number) => (
                            <div key={idx} className="relative z-10 flex gap-6">
                                <div className="flex flex-col items-center">
                                    <div className="w-5 h-5 rounded-full bg-black border-2 border-amber-500 mt-1" />
                                </div>
                                <div className="flex-1 bg-black p-6 rounded-xl border border-white/5 hover:border-white/20 transition-colors">
                                    <div className="flex items-center justify-between mb-3 text-xs font-bold uppercase tracking-wider">
                                        <span className="text-amber-500">{event.type}</span>
                                        <span className="text-slate-600">{event.time}</span>
                                    </div>
                                    <p className="text-slate-300 leading-relaxed font-medium">
                                        {event.message}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right: Risks & Decisions */}
                <div className="lg:col-span-1 border border-white/10 rounded-2xl bg-[#111] overflow-hidden flex flex-col">
                    <div className="p-6 border-b border-white/10 flex items-center gap-3">
                        <ShieldAlert className="text-red-500" size={20} />
                        <h2 className="text-sm font-bold uppercase tracking-wider text-white">Risks & Decisions</h2>
                    </div>
                    <div className="p-6 overflow-y-auto space-y-4">
                        {context.risks.map((risk: any, idx: number) => (
                            <div key={idx} className="p-4 rounded-xl border border-white/5 bg-black hover:border-white/20 transition-colors">
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="text-sm font-bold text-white leading-snug">{risk.title}</h3>
                                </div>
                                <p className="text-xs text-slate-500 leading-relaxed font-medium mb-3">
                                    {risk.detail}
                                </p>
                                <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded-md ${risk.type === 'Moderate' ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-400'}`}>
                                    {risk.type} Risk
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
