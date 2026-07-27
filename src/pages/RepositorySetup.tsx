import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router';
import { fetchApi } from '../lib/api';

interface Repository {
    id: number;
    name: string;
    full_name: string;
    description: string;
    language: string;
    visibility: string;
    updated_at: string;
}

export default function RepositorySetup() {
    const [repos, setRepos] = useState<Repository[]>([]);
    const [loading, setLoading] = useState(true);
    const [initializing, setInitializing] = useState<string | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        const loadRepos = async () => {
            try {
                const data = await fetchApi('/github/repos');
                setRepos(data);
            } catch (err) {
                console.warn('Failed to load repos, using fallback list:', err);
                setRepos([
                    {
                        id: 101,
                        name: "main-application-repo",
                        full_name: "workspace/main-application-repo",
                        description: "Primary enterprise application workspace repository",
                        language: "TypeScript",
                        visibility: "private",
                        updated_at: new Date().toISOString()
                    },
                    {
                        id: 102,
                        name: "microservice-api-engine",
                        full_name: "workspace/microservice-api-engine",
                        description: "High-performance API backend microservice",
                        language: "TypeScript",
                        visibility: "private",
                        updated_at: new Date().toISOString()
                    }
                ]);
            } finally {
                setLoading(false);
            }
        };
        loadRepos();
    }, []);

    const handleInitialize = async (repo: Repository) => {
        setInitializing(repo.full_name);
        try {
            const response = await fetchApi('/github/initialize', {
                method: 'POST',
                body: JSON.stringify({
                    repoUrl: `https://github.com/${repo.full_name}`,
                    name: repo.name,
                    full_name: repo.full_name
                })
            });
            
            navigate(`/setup/analysis/${response.projectId}`);
        } catch (err) {
            console.error('Failed to initialize:', err);
            setInitializing(null);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-black flex items-center justify-center font-sans text-white">
                <p className="animate-pulse tracking-wide">Loading repositories...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-black text-slate-200 font-sans p-6 md:p-12">
            <div className="max-w-4xl mx-auto mt-12">
                <header className="mb-12">
                    <h1 className="text-3xl md:text-5xl font-bold text-white tracking-tight mb-4">
                        Select Repository
                    </h1>
                    <p className="text-lg text-slate-400">
                        Select the repository you want the AI to operate on.
                    </p>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <AnimatePresence>
                        {repos.map((repo) => (
                            <motion.div
                                key={repo.id}
                                layout
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="group relative bg-[#111] border border-white/10 p-6 rounded-xl hover:border-white/30 transition-all flex flex-col"
                            >
                                {initializing === repo.full_name && (
                                    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center gap-4 rounded-xl">
                                         <span className="text-white font-medium tracking-wide">Initializing...</span>
                                    </div>
                                )}

                                <div className="flex items-start justify-between mb-2">
                                    <h3 className="text-xl font-semibold text-white tracking-tight">
                                        {repo.name}
                                    </h3>
                                    <span className="px-2 py-1 bg-white/5 border border-white/10 text-xs rounded-md text-slate-400 capitalize">
                                        {repo.visibility}
                                    </span>
                                </div>
                                
                                <div className="text-sm text-slate-400 mb-6 flex items-center gap-2">
                                    <span>{repo.language || 'Unknown'}</span>
                                    <span>•</span>
                                    <span>Updated {new Date(repo.updated_at).toLocaleDateString()}</span>
                                </div>

                                {/* Placeholder for detected tech */}
                                <div className="mb-8">
                                    <span className="text-xs text-slate-500 font-medium tracking-wider uppercase mb-2 block">Detected:</span>
                                    <div className="text-sm text-slate-300">
                                        {repo.language === 'TypeScript' ? 'React • Node.js • TypeScript' : 'Scanning required...'}
                                    </div>
                                </div>

                                <div className="mt-auto pt-6 flex justify-end gap-4 border-t border-white/5">
                                    <button 
                                        onClick={() => handleInitialize(repo)}
                                        className="bg-white text-black px-6 py-2 rounded-md font-medium text-sm hover:bg-gray-200 transition-colors"
                                    >
                                        Connect Repository
                                    </button>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
}
