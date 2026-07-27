import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FolderKanban, 
  Plus, 
  Search, 
  LayoutGrid, 
  List, 
  Zap, 
  Settings, 
  Trash2, 
  Edit3, 
  ExternalLink, 
  Cpu, 
  CheckCircle2, 
  Clock, 
  ArrowRight, 
  ShieldCheck, 
  RefreshCw, 
  Github, 
  ChevronRight, 
  X, 
  AlertTriangle,
  Building2,
  Users,
  Activity,
  Play,
  Pause
} from 'lucide-react';
import { fetchApi } from '../lib/api';

export default function Dashboard() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters and search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'archived'>('all');
  const [autonomyFilter, setAutonomyFilter] = useState<'all' | 'autonomous' | 'approval_required'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modals
  const [editingProject, setEditingProject] = useState<any | null>(null);
  const [deletingProject, setDeletingProject] = useState<any | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadProjects = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await fetchApi('/projects');
      if (Array.isArray(data)) {
        setProjects(data);
      } else {
        setProjects([]);
      }
    } catch (err: any) {
      console.error('Failed to load projects:', err);
      setError(err.message || 'Failed to connect to workspace engine.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      // Search
      const matchesSearch = 
        searchQuery === '' ||
        (p.name && p.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.repoUrl && p.repoUrl.toLowerCase().includes(searchQuery.toLowerCase()));

      // Status
      const matchesStatus = 
        statusFilter === 'all' || 
        (p.status || 'active').toLowerCase() === statusFilter;

      // Autonomy
      const matchesAutonomy = 
        autonomyFilter === 'all' || 
        (p.aiAutonomyLevel || 'approval_required') === autonomyFilter;

      return matchesSearch && matchesStatus && matchesAutonomy;
    });
  }, [projects, searchQuery, statusFilter, autonomyFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => (p.status || 'active') === 'active').length;
    const paused = projects.filter((p) => p.status === 'paused').length;
    const autonomous = projects.filter((p) => p.aiAutonomyLevel === 'autonomous').length;
    return { total, active, paused, autonomous };
  }, [projects]);

  // Save Project Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;

    setIsSaving(true);
    try {
      await fetchApi(`/projects/${editingProject.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editingProject.name,
          description: editingProject.description,
          status: editingProject.status,
          aiAutonomyLevel: editingProject.aiAutonomyLevel,
          repoUrl: editingProject.repoUrl
        })
      });

      // Update state locally
      setProjects((prev) =>
        prev.map((p) => (p.id === editingProject.id ? { ...p, ...editingProject } : p))
      );
      setEditingProject(null);
    } catch (err: any) {
      alert(`Failed to update project: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Project
  const handleDeleteProject = async () => {
    if (!deletingProject) return;

    setIsDeleting(true);
    try {
      await fetchApi(`/projects/${deletingProject.id}`, {
        method: 'DELETE'
      });

      setProjects((prev) => prev.filter((p) => p.id !== deletingProject.id));
      setDeletingProject(null);
    } catch (err: any) {
      alert(`Failed to delete project: ${err.message}`);
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center font-mono space-y-6">
        <div className="w-12 h-12 border-2 border-amber-400 border-t-transparent animate-spin rounded-full shadow-[0_0_20px_rgba(251,191,36,0.3)]" />
        <div className="text-center space-y-2">
          <p className="text-amber-400 text-xs font-black uppercase tracking-[0.3em] animate-pulse">
            INITIALIZING_PROJECT_CONTROL_PLANE...
          </p>
          <p className="text-slate-500 text-[11px]">Connecting to organization database and repository nodes</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 font-sans pb-24 px-2 sm:px-4">
      {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-white/10 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-400/10 border border-amber-400/20 text-amber-400 text-xs font-bold uppercase tracking-widest rounded-full mb-3">
            <Cpu className="w-3.5 h-3.5" />
            <span>AI PM Workspace Control</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            Engineering Projects
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Manage your autonomous AI software teams, codebases, and deployment pipelines.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => loadProjects(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-3.5 py-2 bg-white/5 border border-white/10 hover:border-white/30 text-slate-300 font-bold text-xs uppercase tracking-wider rounded-lg transition-all"
            title="Refresh Projects"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-amber-400' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={() => navigate('/settings/organization')}
            className="flex items-center gap-2 px-3.5 py-2 bg-white/5 border border-white/10 hover:border-amber-400/50 hover:bg-amber-400/10 text-slate-300 hover:text-amber-400 font-bold text-xs uppercase tracking-wider rounded-lg transition-all"
          >
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>Team</span>
          </button>

          <button
            onClick={() => navigate('/setup/wizard')}
            className="flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs uppercase tracking-wider rounded-lg transition-all shadow-[0_0_20px_rgba(251,191,36,0.3)] hover:shadow-[0_0_25px_rgba(251,191,36,0.5)]"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-zinc-950 border border-white/10 rounded-xl relative overflow-hidden group hover:border-amber-400/40 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Total Projects</span>
            <FolderKanban className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-white">{stats.total}</div>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
            <span className="text-emerald-400 font-bold">{stats.active} Active</span>
            <span>•</span>
            <span className="text-amber-400 font-bold">{stats.paused} Paused</span>
          </div>
        </div>

        <div className="p-5 bg-zinc-950 border border-white/10 rounded-xl relative overflow-hidden group hover:border-amber-400/40 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">AI Autonomy</span>
            <Zap className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-3xl font-black text-white">{stats.autonomous}</div>
          <div className="mt-2 text-[11px] text-slate-400">
            Fully Autonomous Agent Loops
          </div>
        </div>

        <div className="p-5 bg-zinc-950 border border-white/10 rounded-xl relative overflow-hidden group hover:border-amber-400/40 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Engine Status</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
            <span className="text-xl font-bold text-white">OPERATIONAL</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            AI PM Mesh Ready & Online
          </div>
        </div>

        <div className="p-5 bg-zinc-950 border border-white/10 rounded-xl relative overflow-hidden group hover:border-amber-400/40 transition-all">
          <div className="flex items-center justify-between mb-3">
            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Quick Diagnostics</span>
            <ShieldCheck className="w-4 h-4 text-blue-400" />
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/system/diagnostics')}
              className="text-xs font-bold text-blue-400 hover:text-blue-300 underline underline-offset-4"
            >
              Run System Check
            </button>
          </div>
          <div className="mt-2 text-[11px] text-slate-400">
            Verify API integrations & SSE status
          </div>
        </div>
      </div>

      {/* Error Message banner if any */}
      {error && (
        <div className="p-4 bg-red-950/40 border border-red-500/30 rounded-xl text-red-400 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <span className="text-xs font-mono">{error}</span>
          </div>
          <button
            onClick={() => loadProjects()}
            className="px-3 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold uppercase rounded"
          >
            Retry
          </button>
        </div>
      )}

      {/* Control Bar: Search, Filters & View Mode */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 bg-zinc-950 border border-white/10 rounded-xl">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name, repo URL, or description..."
            className="w-full pl-10 pr-4 py-2 bg-black border border-white/10 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400/60 transition-colors font-mono"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Status Filter */}
          <div className="flex items-center p-1 bg-black border border-white/10 rounded-lg text-xs font-bold">
            {(['all', 'active', 'paused', 'archived'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md uppercase transition-all ${
                  statusFilter === st
                    ? 'bg-amber-400 text-black font-extrabold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Autonomy Filter */}
          <div className="hidden lg:flex items-center p-1 bg-black border border-white/10 rounded-lg text-xs font-bold">
            {(['all', 'autonomous', 'approval_required'] as const).map((aut) => (
              <button
                key={aut}
                onClick={() => setAutonomyFilter(aut)}
                className={`px-2.5 py-1 rounded-md uppercase transition-all ${
                  autonomyFilter === aut
                    ? 'bg-purple-500 text-white font-extrabold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {aut === 'approval_required' ? 'Approval' : aut}
              </button>
            ))}
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center p-1 bg-black border border-white/10 rounded-lg text-slate-400">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-white/10 text-amber-400' : 'hover:text-white'}`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-white/10 text-amber-400' : 'hover:text-white'}`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredProjects.length === 0 ? (
        <div className="p-12 text-center bg-zinc-950 border border-white/10 rounded-2xl space-y-6">
          <div className="w-16 h-16 bg-amber-400/10 border border-amber-400/20 text-amber-400 rounded-2xl mx-auto flex items-center justify-center">
            <FolderKanban className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h3 className="text-xl font-bold text-white">No Engineering Projects Found</h3>
            <p className="text-slate-400 text-xs leading-relaxed">
              {searchQuery || statusFilter !== 'all' || autonomyFilter !== 'all'
                ? 'No projects match your search parameters. Try resetting your filters.'
                : 'Your organization has not connected any repositories or software projects yet.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-4">
            {searchQuery || statusFilter !== 'all' || autonomyFilter !== 'all' ? (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setAutonomyFilter('all');
                }}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs uppercase rounded-lg transition-all"
              >
                Clear Filters
              </button>
            ) : null}
            <button
              onClick={() => navigate('/setup/wizard')}
              className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-black font-extrabold text-xs uppercase tracking-wider rounded-lg transition-all shadow-[0_0_20px_rgba(251,191,36,0.3)]"
            >
              + Boot New Project
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        /* Grid Cards View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((p) => {
            const isPaused = p.status === 'paused';
            const isArchived = p.status === 'archived';
            const isAutonomous = p.aiAutonomyLevel === 'autonomous';

            return (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-zinc-950 border border-white/10 hover:border-amber-400/50 rounded-2xl p-6 flex flex-col justify-between transition-all group hover:shadow-[0_0_30px_rgba(251,191,36,0.1)] relative"
              >
                <div>
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-10 h-10 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center text-amber-400 font-black text-lg group-hover:border-amber-400/40 group-hover:bg-amber-400/10 transition-all">
                        {p.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-white group-hover:text-amber-400 transition-colors line-clamp-1">
                          {p.name}
                        </h3>
                        {p.repoUrl && (
                          <a
                            href={p.repoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-slate-400 hover:text-amber-300 flex items-center gap-1 mt-0.5"
                          >
                            <Github className="w-3 h-3" />
                            <span className="truncate max-w-[180px]">{p.repoUrl.replace('https://github.com/', '')}</span>
                            <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Status Badge */}
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-full border ${
                        isPaused
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          : isArchived
                          ? 'bg-slate-500/10 text-slate-400 border-slate-500/30'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isPaused
                            ? 'bg-amber-400'
                            : isArchived
                            ? 'bg-slate-400'
                            : 'bg-emerald-400 animate-pulse'
                        }`}
                      />
                      {p.status || 'active'}
                    </span>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-6">
                    {p.description || 'No project description configured yet.'}
                  </p>

                  {/* Autonomy Level Tag */}
                  <div className="flex items-center gap-2 mb-6">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[9px] font-bold uppercase rounded border ${
                        isAutonomous
                          ? 'bg-purple-500/10 text-purple-300 border-purple-500/30'
                          : 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                      }`}
                    >
                      <Zap className="w-3 h-3" />
                      {p.aiAutonomyLevel === 'autonomous' ? 'Autonomous Mode' : 'Approval Required'}
                    </span>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => navigate(`/project/${p.id}`)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400/10 border border-amber-400/30 hover:bg-amber-400/20 text-amber-400 text-xs font-bold uppercase tracking-wider rounded-md transition-all"
                    >
                      <span>Workspace</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => navigate(`/project/${p.id}/orchestrator`)}
                      className="px-2.5 py-1.5 bg-white/5 border border-white/10 hover:border-amber-400/50 hover:bg-amber-400/10 text-slate-300 hover:text-amber-400 text-xs font-bold rounded-md transition-all"
                      title="Agent Orchestrator"
                    >
                      <Cpu className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setEditingProject(p)}
                      className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-white/5 rounded transition-colors"
                      title="Edit Project"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => navigate(`/project/${p.id}/settings`)}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-white/5 rounded transition-colors"
                      title="Project Settings"
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeletingProject(p)}
                      className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-white/5 rounded transition-colors"
                      title="Delete Project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        /* Compact List View */
        <div className="bg-zinc-950 border border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-black border-b border-white/10 text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="p-4">Project Name</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Autonomy Level</th>
                  <th className="p-4">Repository</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredProjects.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="p-4 font-bold text-white">
                      <div className="flex items-center gap-2">
                        <FolderKanban className="w-4 h-4 text-amber-400" />
                        <span className="hover:text-amber-400 cursor-pointer" onClick={() => navigate(`/project/${p.id}`)}>
                          {p.name}
                        </span>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                        p.status === 'paused' ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      }`}>
                        {p.status || 'active'}
                      </span>
                    </td>
                    <td className="p-4 text-slate-400 uppercase text-[10px]">
                      {p.aiAutonomyLevel || 'approval_required'}
                    </td>
                    <td className="p-4 text-slate-400">
                      {p.repoUrl ? (
                        <a href={p.repoUrl} target="_blank" rel="noopener noreferrer" className="hover:text-amber-400 flex items-center gap-1">
                          <Github className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[150px]">{p.repoUrl.replace('https://github.com/', '')}</span>
                        </a>
                      ) : (
                        <span className="text-slate-600">None</span>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => navigate(`/project/${p.id}`)}
                          className="px-2.5 py-1 bg-amber-400/10 border border-amber-400/30 hover:bg-amber-400/20 text-amber-400 font-bold rounded"
                        >
                          Workspace
                        </button>
                        <button
                          onClick={() => setEditingProject(p)}
                          className="p-1 text-slate-400 hover:text-amber-400"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeletingProject(p)}
                          className="p-1 text-slate-400 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Project Modal */}
      <AnimatePresence>
        {editingProject && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-950 border border-amber-400/40 rounded-2xl max-w-lg w-full p-6 space-y-6 shadow-[0_0_50px_rgba(251,191,36,0.15)]"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-amber-400" />
                  <h3 className="text-lg font-bold text-white uppercase tracking-wide">Edit Project Settings</h3>
                </div>
                <button
                  onClick={() => setEditingProject(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4 font-mono text-xs">
                <div>
                  <label className="block text-slate-400 uppercase font-bold mb-1">Project Name</label>
                  <input
                    type="text"
                    required
                    value={editingProject.name || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, name: e.target.value })}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 uppercase font-bold mb-1">Description / Intent</label>
                  <textarea
                    rows={3}
                    value={editingProject.description || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, description: e.target.value })}
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 uppercase font-bold mb-1">Repository URL</label>
                  <input
                    type="text"
                    value={editingProject.repoUrl || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, repoUrl: e.target.value })}
                    placeholder="https://github.com/org/repo"
                    className="w-full px-3 py-2 bg-black border border-white/20 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-slate-400 uppercase font-bold mb-1">Status</label>
                    <select
                      value={editingProject.status || 'active'}
                      onChange={(e) => setEditingProject({ ...editingProject, status: e.target.value })}
                      className="w-full px-3 py-2 bg-black border border-white/20 rounded-lg text-white focus:outline-none focus:border-amber-400 uppercase"
                    >
                      <option value="active">Active</option>
                      <option value="paused">Paused</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 uppercase font-bold mb-1">Autonomy Level</label>
                    <select
                      value={editingProject.aiAutonomyLevel || 'approval_required'}
                      onChange={(e) => setEditingProject({ ...editingProject, aiAutonomyLevel: e.target.value })}
                      className="w-full px-3 py-2 bg-black border border-white/20 rounded-lg text-white focus:outline-none focus:border-amber-400 uppercase"
                    >
                      <option value="approval_required">Approval Required</option>
                      <option value="autonomous">Fully Autonomous</option>
                    </select>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setEditingProject(null)}
                    className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 font-bold uppercase rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-black font-extrabold uppercase rounded-lg transition-all"
                  >
                    {isSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Project Confirmation Modal */}
      <AnimatePresence>
        {deletingProject && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-zinc-950 border border-red-500/40 rounded-2xl max-w-md w-full p-6 space-y-6 shadow-[0_0_50px_rgba(239,68,68,0.2)]"
            >
              <div className="flex items-center gap-3 text-red-500">
                <AlertTriangle className="w-6 h-6 flex-shrink-0" />
                <h3 className="text-lg font-bold text-white uppercase tracking-wide">Delete Project</h3>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed font-mono">
                Are you sure you want to delete <span className="text-amber-400 font-bold">{deletingProject.name}</span>? This action will permanently clean up tasks, webhooks, and execution metrics associated with this project.
              </p>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10 font-mono text-xs">
                <button
                  type="button"
                  onClick={() => setDeletingProject(null)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 font-bold uppercase rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  disabled={isDeleting}
                  className="px-5 py-2 bg-red-600 hover:bg-red-500 text-white font-extrabold uppercase rounded-lg transition-all"
                >
                  {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
