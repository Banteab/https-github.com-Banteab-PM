import React, { useState, useEffect } from 'react';
import { fetchApi } from '../lib/api';
import { Github, Loader2, Check } from 'lucide-react';

export function GithubRepoSelector({ projectId, orgId, currentRepoUrl, onLinked }: { projectId: string, orgId: string, currentRepoUrl: string, onLinked: () => void }) {
  const [repos, setRepos] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [linking, setLinking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchRepos = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchApi(`/github/repos?workspaceId=${orgId}`);
      if (Array.isArray(data)) {
        setRepos(data);
        setIsOpen(true);
      } else {
        throw new Error('Could not fetch repos. Ensure GitHub App is installed for your organization.');
      }
    } catch (e: any) {
      setError(e.message || 'Failed to fetch repositories.');
    } finally {
      setLoading(false);
    }
  };

  const handleLink = async (repoFullName: string) => {
    setLinking(repoFullName);
    try {
      await fetchApi(`/github/link-repo`, {
        method: 'POST',
        body: JSON.stringify({ projectId, repoFullName })
      });
      setIsOpen(false);
      onLinked();
    } catch (e: any) {
      alert(`Failed to link repository: ${e.message}`);
    } finally {
      setLinking(null);
    }
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 mb-6">
      <div className="flex items-center justify-between">
        <div className="flex gap-3">
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center border shadow-sm">
            <Github className="w-5 h-5 text-slate-800" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 text-sm">Automated GitHub Pipeline</h4>
            <p className="text-xs text-slate-500 mt-1">
              {currentRepoUrl ? `Connected to: ${currentRepoUrl}` : 'Select a repository to begin the automated setup.'}
            </p>
          </div>
        </div>
        <button 
          type="button"
          disabled={loading}
          className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2.5 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
          onClick={isOpen ? () => setIsOpen(false) : fetchRepos}
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          {isOpen ? 'Close' : 'Select Repository'}
        </button>
      </div>

      {error && (
        <div className="mt-4 text-xs text-red-600 bg-red-50 p-3 rounded-lg border border-red-100">
          {error}
        </div>
      )}

      {isOpen && repos.length > 0 && (
        <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden bg-white max-h-64 overflow-y-auto shadow-sm">
          {repos.map(repo => (
            <div key={repo.id} className="flex items-center justify-between p-3 border-b border-slate-100 hover:bg-slate-50 last:border-0 transition-colors">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <Github className="w-4 h-4 text-slate-400" />
                {repo.fullName}
                {repo.private && <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border">Private</span>}
              </div>
              <button
                type="button"
                onClick={() => handleLink(repo.fullName)}
                disabled={!!linking || currentRepoUrl === repo.url}
                className="text-xs font-bold px-3 py-1.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 disabled:bg-slate-50 disabled:text-slate-400 transition-colors"
              >
                {linking === repo.fullName ? 'Linking...' : currentRepoUrl === repo.url ? 'Connected' : 'Link & Sync'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
