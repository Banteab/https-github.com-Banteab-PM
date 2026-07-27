import React, { useState } from 'react';
import { motion } from 'motion/react';
import { useParams, useNavigate } from 'react-router';
import { fetchApi } from '../lib/api';
import { ArrowRight, Loader2 } from 'lucide-react';

const SUGGESTIONS = [
    "Add Stripe billing",
    "Stabilize production",
    "Prepare for scale",
    "Improve architecture",
    "Build mobile app",
    "Reduce technical debt"
];

export default function IntentCollection() {
    const { id: projectId } = useParams();
    const navigate = useNavigate();
    const [intent, setIntent] = useState('');
    const [status, setStatus] = useState<'idle' | 'submitting'>('idle');

    const handleSubmit = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!intent.trim() || status === 'submitting') return;

        setStatus('submitting');
        try {
            await fetchApi(`/projects/${projectId}/intent`, {
                method: 'POST',
                body: JSON.stringify({ intent })
            });
            
            navigate(`/setup/planning/${projectId}`);
        } catch (err) {
            console.error('Failed to submit intent:', err);
            setStatus('idle');
        }
    };

    return (
        <div className="min-h-screen bg-black text-slate-200 font-sans flex flex-col items-center justify-center p-6 sm:p-12">
            <div className="max-w-3xl w-full">
                <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-8"
                >
                    <h1 className="text-3xl md:text-5xl font-bold text-white tracking-tight leading-tight text-center mb-12">
                        What would you like to do?
                    </h1>

                    <form onSubmit={handleSubmit} className="space-y-8 relative">
                        <textarea 
                            autoFocus
                            value={intent}
                            onChange={(e) => setIntent(e.target.value)}
                            placeholder="Describe what you want the engineering team to accomplish."
                            className="w-full bg-[#111] border border-white/20 p-6 md:p-8 rounded-2xl min-h-[200px] text-lg text-white focus:outline-none focus:border-white/50 transition-colors resize-none placeholder:text-slate-600 shadow-xl"
                        />

                        <div className="flex flex-wrap gap-3 justify-center">
                            {SUGGESTIONS.map((s, i) => (
                                <button 
                                    key={i}
                                    type="button"
                                    onClick={() => setIntent(s)}
                                    className="text-sm bg-white/5 text-slate-300 px-4 py-2 hover:bg-white/10 hover:text-white transition-colors border border-white/10 rounded-full"
                                >
                                    {s}
                                </button>
                            ))}
                        </div>

                        <div className="flex justify-center pt-8">
                            <button 
                                disabled={!intent.trim() || status === 'submitting'}
                                className="group flex items-center justify-center gap-3 bg-white text-black px-8 py-4 rounded-md font-medium text-lg hover:bg-gray-100 transition-all disabled:opacity-50"
                            >
                                {status === 'submitting' ? (
                                    <>
                                        <Loader2 size={20} className="animate-spin" />
                                        Generating...
                                    </>
                                ) : (
                                    <>
                                        Generate Execution Plan
                                        <ArrowRight size={20} />
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </motion.div>
            </div>
        </div>
    );
}
