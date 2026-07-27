import React, { useEffect, useState } from 'react';
import { fetchApi } from '../lib/api';
import { RefreshCw, CheckCircle, Clock, Zap, AlertTriangle, Plus, Server, Github } from 'lucide-react';
import { motion } from 'motion/react';

export function WorkspaceStatus({ projectId }: { projectId: string }) {
  const [progress, setProgress] = useState<any>(null);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadData = async () => {
    try {
      const progRes = await fetchApi(`/github/sync-progress/${projectId}`);
      const statRes = await fetchApi(`/github/workspace-status/${projectId}`);
      setProgress(progRes);
      setStatus(statRes);
    } catch (e) {
      console.error('Failed to load workspace status', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000); // Polling for fast UX
    return () => clearInterval(interval);
  }, [projectId]);

  const handleGenerateSampleTask = async () => {
    setGenerating(true);
    try {
      await fetchApi(`/projects/${projectId}/sample-task`, { method: 'POST' });
      alert('Sample task generated successfully! Check your Task Board.');
    } catch (e: any) {
      alert(`Failed to generate task: ${e.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleRetry = async () => {
    try {
      await fetchApi(`/github/retry-sync`, { 
        method: 'POST',
        body: JSON.stringify({ projectId })
      });
      loadData();
    } catch (e) {
      alert('Failed to retry sync');
    }
  };

  if (loading && !progress) return null;
  if (!progress || progress.status === 'UNCONNECTED') return null;

  return (
    <div className="bg-white border rounded-xl shadow-sm p-6 space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Server className="w-5 h-5 text-indigo-500" />
            Workspace Connectivity
          </h3>
          <p className="text-sm text-slate-500 mt-1">
            Status: <span className="font-semibold text-slate-800">{progress.status}</span>
          </p>
        </div>
        {(progress.status === 'PARTIAL_READY' || progress.status === 'READY') && (
          <button
            onClick={handleGenerateSampleTask}
            disabled={generating}
            className="flex items-center gap-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold py-2 px-4 rounded-lg transition-colors text-sm"
          >
            {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <SparklesIcon />}
            {generating ? 'Generating...' : 'Generate Sample Task'}
          </button>
        )}
      </div>

      {progress.status === 'FAILED' && (
        <div className="bg-red-50 text-red-700 p-4 rounded-lg flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-sm">Sync Failed</p>
            {status?.errors?.map((err: string, i: number) => (
              <p key={i} className="text-xs mt-1">{err}</p>
            ))}
            <button onClick={handleRetry} className="mt-3 text-xs bg-red-100 px-3 py-1.5 rounded font-bold hover:bg-red-200">
              RETRY SYNC
            </button>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      <div className="space-y-4">
        <div className="flex justify-between items-center text-xs font-semibold text-slate-500">
          <span>{Math.round(progress.progressPercentage)}% Synced</span>
          {progress.status === 'SYNCING' && <span className="text-blue-500 animate-pulse">Syncing...</span>}
        </div>
        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden flex">
          <motion.div 
            initial={{ width: 0 }}
            animate={{ width: `${progress.progressPercentage}%` }}
            className={`h-full ${progress.status === 'FAILED' ? 'bg-red-500' : 'bg-blue-500'} transition-all duration-500`} 
          />
        </div>

        {/* Stages */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
          <StageItem name="Webhook Connected" status={progress.stages.webhook} />
          <StageItem name="Commits Synced" status={progress.stages.commits} />
          <StageItem name="Repo Tree Built" status={progress.stages.repoTree} />
          <StageItem name="Intelligence Ready" status={progress.stages.intelligence} />
        </div>
      </div>

      {/* Status Stats */}
      <div className="pt-4 border-t grid grid-cols-3 gap-6 text-sm">
        <div>
          <p className="text-slate-400 font-medium text-xs mb-1">Queue Jobs</p>
          <p className="font-bold text-slate-800">{status?.activeJobs || 0}</p>
        </div>
        <div>
          <p className="text-slate-400 font-medium text-xs mb-1">AI Events</p>
          <p className="font-bold text-slate-800">{status?.aiActivityCount || 0}</p>
        </div>
        <div>
          <p className="text-slate-400 font-medium text-xs mb-1">Last Sync</p>
          <p className="font-bold text-slate-800 truncate">
            {status?.lastSync ? new Date(status.lastSync).toLocaleTimeString() : 'N/A'}
          </p>
        </div>
      </div>

    </div>
  );
}

function StageItem({ name, status }: { name: string, status: 'complete' | 'pending' }) {
  const isComplete = status === 'complete';
  return (
    <div className={`flex items-center gap-2 text-sm ${isComplete ? 'text-slate-800 font-medium' : 'text-slate-400'}`}>
      {isComplete ? (
        <CheckCircle className="w-4 h-4 text-green-500" />
      ) : (
        <Clock className="w-4 h-4 text-slate-300" />
      )}
      {name}
    </div>
  );
}

function SparklesIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
    </svg>
  );
}
