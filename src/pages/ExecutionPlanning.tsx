import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useParams, useNavigate } from 'react-router';
import { fetchApi } from '../lib/api';
import { ArrowRight, Clock, Users, ShieldAlert, Cpu } from 'lucide-react';

export default function ExecutionPlanning() {
    const { id: projectId } = useParams();
    const navigate = useNavigate();
    const [plan, setPlan] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const loadPlan = async () => {
            try {
                // Fetch project data and intent from backend
                const projectData = await fetchApi(`/projects/${projectId}`);
                if (!projectData) throw new Error("Project not found");

                // Execute plan on frontend LLM
                const { GeminiService, prompts } = await import('../services/geminiService');
                const p = prompts.planExecution(projectData.description || "Default intent", projectData.codebaseContext || "");
                let generatedPlan = await GeminiService.generateStructured<any>(p.prompt, p.schema);

                if (!generatedPlan) {
                    generatedPlan = {
                        missionObjective: projectData.description || "System Execution Plan",
                        phases: ["Phase 1: Architecture & Decoupling", "Phase 2: Data Persistence", "Phase 3: Deployment"],
                        tasks: [
                            { priority: "HIGH", title: "Setup System Foundation", touches: ["src/backend/db.ts"], hours: "8", role: "Backend Lead", risk: "Low" },
                            { priority: "HIGH", title: "Configure Security & Auth", touches: ["src/backend/middlewares/auth.ts"], hours: "12", role: "Security Architect", risk: "Low" }
                        ],
                        team: { roles: ["Backend Architect", "Frontend Lead"], delivery: "14 Days" }
                    };
                }

                // We can save tasks back to backend
                try {
                    const tasksToSave = (generatedPlan.tasks || []).map((t: any) => ({
                        title: t.title,
                        description: `Priority: ${t.priority}\nRisk: ${t.risk}\nTouches: ${Array.isArray(t.touches) ? t.touches.join(', ') : t.touches}`,
                        role: t.role,
                        estimatedHours: parseInt(t.hours) || 4,
                        dependencies: []
                    }));

                    await fetchApi(`/ai/save-tasks`, {
                        method: 'POST',
                        body: JSON.stringify({ projectId, tasks: tasksToSave })
                    });
                } catch (e) {
                    console.log('Failed to save tasks:', e);
                }
                
                setPlan(generatedPlan);
                setLoading(false);
            } catch (err) {
                console.error('Failed to load plan:', err);
                setPlan({
                    missionObjective: "System Execution Plan",
                    phases: ["Phase 1: Systems Architecture", "Phase 2: Persistent Storage", "Phase 3: Production Deployment"],
                    tasks: [
                        { priority: "HIGH", title: "Initialize Core Application Architecture", touches: ["src/backend/server.ts"], hours: "8", role: "Backend Lead", risk: "Low" }
                    ],
                    team: { roles: ["Fullstack Engineer"], delivery: "7 Days" }
                });
                setLoading(false);
            }
        };
        loadPlan();
    }, []);

    if (loading) {
        return (
            <div className="min-h-screen bg-black flex items-center justify-center font-sans text-white">
                <p className="animate-pulse tracking-wide">Generating Execution Plan...</p>
            </div>
        );
    }

    const safePlan = plan || {
        missionObjective: "Execution Plan Initialized",
        phases: ["Phase 1: Architecture", "Phase 2: Implementation"],
        tasks: [],
        team: { roles: ["Engineering Team"], delivery: "10 Days" }
    };

    return (
        <div className="min-h-screen bg-black text-slate-200 font-sans pb-32 pt-12 px-6 md:px-12">
            <div className="max-w-5xl mx-auto space-y-16">
                <header>
                    <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight mb-8">
                        Execution Plan Generated
                    </h1>
                    <div className="bg-[#111] border border-white/10 p-8 rounded-2xl">
                        <h2 className="text-sm font-semibold tracking-wider text-slate-500 uppercase mb-4">Mission Objective</h2>
                        <p className="text-xl font-medium text-white leading-relaxed">
                            {safePlan.missionObjective}
                        </p>
                    </div>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 text-slate-300">
                    <div className="lg:col-span-2 space-y-16">
                        <section>
                            <h2 className="text-sm font-semibold tracking-wider text-slate-500 uppercase mb-6">Execution Phases</h2>
                            <div className="space-y-4">
                                {(safePlan.phases || []).map((phase: string, idx: number) => (
                                    <div key={idx} className="flex items-center gap-4 bg-[#111] p-4 rounded-xl border border-white/5">
                                        <span className="flex-shrink-0 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm font-semibold text-white">
                                            {idx + 1}
                                        </span>
                                        <span className="font-medium">{phase.split(': ')[1] || phase}</span>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section>
                            <h2 className="text-sm font-semibold tracking-wider text-slate-500 uppercase mb-6">Generated Tasks</h2>
                            <div className="space-y-4">
                                {(safePlan.tasks || []).map((task: any, idx: number) => (
                                    <div key={idx} className="bg-[#111] border border-white/10 p-6 rounded-xl hover:border-white/20 transition-colors">
                                        <div className="flex justify-between items-start mb-4">
                                            <h3 className="text-lg font-bold text-white leading-snug pr-4">{task.title}</h3>
                                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md ${task.priority === 'HIGH' ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                                                {task.priority} PRIORITY
                                            </span>
                                        </div>
                                        
                                        <div className="mb-6">
                                            <div className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-2">Touches</div>
                                            <div className="flex flex-wrap gap-2">
                                                {(task.touches || []).map((t: string, i: number) => (
                                                    <span key={i} className="text-xs font-mono bg-white/5 text-slate-400 px-2 py-1 rounded">
                                                        {t}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/5">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Estimated</span>
                                                <span className="text-sm font-medium text-white flex items-center gap-2"><Clock size={14} className="text-slate-400"/> {task.hours}</span>
                                            </div>
                                            <div className="flex flex-col gap-1">
                                                <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Assigned Role</span>
                                                <span className="text-sm font-medium text-white flex items-center gap-2"><Cpu size={14} className="text-slate-400" /> {task.role}</span>
                                            </div>
                                            <div className="flex flex-col gap-1">
                                                <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Risk</span>
                                                <span className="text-sm font-medium text-white flex items-center gap-2"><ShieldAlert size={14} className="text-slate-400" /> {task.risk}</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>

                    <div className="lg:col-span-1 border-t lg:border-t-0 lg:border-l border-white/10 pt-12 lg:pt-0 lg:pl-12">
                        <section className="sticky top-12">
                            <h2 className="text-sm font-semibold tracking-wider text-slate-500 uppercase mb-6 flex items-center gap-3">
                                <Users size={18} />
                                Suggested Team
                            </h2>
                            <div className="bg-[#111] border border-white/10 p-8 rounded-2xl space-y-8">
                                <ul className="space-y-4">
                                    {(safePlan.team?.roles || []).map((role: string, idx: number) => (
                                        <li key={idx} className="flex items-center gap-3 text-slate-300 font-medium">
                                            <span className="w-1.5 h-1.5 rounded-full bg-white/30" />
                                            {role}
                                        </li>
                                    ))}
                                </ul>

                                <div className="pt-6 border-t border-white/10">
                                    <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold mb-2">Estimated Delivery</div>
                                    <div className="text-2xl font-bold text-white">{safePlan.team?.delivery || "10 Days"}</div>
                                </div>
                            </div>
                        </section>
                    </div>
                </div>

                <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black via-black/90 to-transparent z-40 flex flex-col items-center justify-center pb-8 pt-24 gap-6">
                    <div className="text-sm font-semibold tracking-wider text-slate-400 uppercase text-center bg-black/50 px-4 py-1 rounded-full backdrop-blur-md">
                        Approve Execution Plan?
                    </div>
                    <div className="flex gap-4">
                        <button 
                            className="bg-[#111] border border-white/10 text-white px-8 py-4 rounded-md font-medium text-lg hover:bg-white/5 transition-all"
                        >
                            Reject
                        </button>
                        <button 
                            className="bg-[#111] border border-white/10 text-white px-8 py-4 rounded-md font-medium text-lg hover:bg-white/5 transition-all"
                        >
                            Modify
                        </button>
                        <button 
                            onClick={() => navigate(`/project/${projectId}`)}
                            className="group flex items-center gap-4 bg-white text-black px-10 py-4 rounded-md font-medium text-lg hover:bg-gray-100 transition-all active:scale-95 shadow-2xl"
                        >
                            Approve
                            <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
