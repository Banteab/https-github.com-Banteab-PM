import { Sparkles, ArrowLeft } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firebaseUtils';
import { db } from '../lib/firebase';
import { fetchApi } from '../lib/api';
import { GithubRepoSelector } from '../components/GithubRepoSelector';
import { BackButton } from '../components/BackButton';
import { HomeButton } from '../components/HomeButton';

export default function ProjectSettings() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [activeJobs, setActiveJobs] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    githubAccessToken: '',
    repoUrl: '',
    jiraUrl: '',
    jiraEmail: '',
    jiraToken: '',
    jiraProjectKey: '',
    telegramBotToken: '',
    telegramChatId: '',
    aiAutonomyLevel: 'approval_required'
  });

  useEffect(() => {
    loadProject();
    loadLogs();
  }, [id]);

  useEffect(() => {
    let interval: any;
    const hasActiveJobs = activeJobs.some(j => j.status === 'processing' || j.status === 'pending' || j.status === 'locked');
    if (acting || hasActiveJobs) {
      interval = setInterval(loadActiveJobs, 3000);
    } else {
      loadActiveJobs();
    }
    return () => clearInterval(interval);
  }, [id, acting, activeJobs.length]);

  const loadActiveJobs = async () => {
    try {
      const jobs = await fetchApi(`/projects/${id}/active-jobs`);
      setActiveJobs(jobs || []);
    } catch (e) {
      console.error('Failed to load active jobs:', e);
    }
  };

  const loadLogs = async () => {
    try {
      const data = await fetchApi(`/projects/${id}/external-logs`);
      setLogs(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const loadProject = async () => {
    try {
      const p = await fetchApi(`/projects/${id}`);
      if (p) {
        setProject(p);
        setFormData({
          githubAccessToken: p.githubAccessToken || '',
          repoUrl: p.repoUrl || '',
          jiraUrl: p.jiraUrl || '',
          jiraEmail: p.jiraEmail || '',
          jiraToken: p.jiraToken || '',
          jiraProjectKey: p.jiraProjectKey || '',
          telegramBotToken: p.telegramBotToken || '',
          telegramChatId: p.telegramChatId || '',
          aiAutonomyLevel: p.aiAutonomyLevel || 'approval_required'
        });
      }
    } catch (e: any) {
      console.warn('Backend project fetch failed, trying Firestore fallback...', e);
      if (id) {
        try {
          const snap = await getDoc(doc(db, 'projects', id));
          if (snap.exists()) {
            const data = snap.data();
            setProject({ id: snap.id, ...data });
            
            // Trigger sync to backend
            fetchApi('/projects/sync', {
              method: 'POST',
              body: JSON.stringify({ 
                projects: [{ id: snap.id, ...data }],
                orgName: data.organizationName || 'Default Org'
              })
            }).catch(console.error);

            setFormData({
              githubAccessToken: data.githubAccessToken || '',
              repoUrl: data.repoUrl || '',
              jiraUrl: data.jiraUrl || '',
              jiraEmail: data.jiraEmail || '',
              jiraToken: data.jiraToken || '',
              jiraProjectKey: data.jiraProjectKey || '',
              telegramBotToken: data.telegramBotToken || '',
              telegramChatId: data.telegramChatId || '',
              aiAutonomyLevel: data.aiAutonomyLevel || 'approval_required'
            });
          }
        } catch (fsError) {
          console.error('Firestore fallback failed:', fsError);
        }
      }
    }
    setLoading(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await fetchApi(`/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(formData)
      });
      
      // Keep Firebase in sync so tokens aren't lost if the local SQLite DB rebuilds
      if (id) {
        try {
          await updateDoc(doc(db, 'projects', id), {
            githubAccessToken: formData.githubAccessToken,
            repoUrl: formData.repoUrl,
            telegramBotToken: formData.telegramBotToken,
            telegramChatId: formData.telegramChatId,
            aiAutonomyLevel: formData.aiAutonomyLevel
          });
        } catch (fsError: any) {
          handleFirestoreError(fsError, OperationType.UPDATE, `projects/${id}`);
        }
      }

      alert('Settings saved successfully');
      loadProject();
    } catch (e: any) {
      alert(e.message);
    }
    setSaving(false);
  };

  const handleTestConnection = async (type: string) => {
    try {
      const res = await fetchApi(`/projects/${id}/test-connection`, { method: 'POST' });
      if (res.success) {
        alert(`${type} connection test completed. Check the log table below.`);
        loadLogs();
      }
    } catch (e: any) {
      alert(`Test Failed: ${e.message}`);
    }
  };

  if (loading) return <div className="p-12 text-center text-gray-500 italic">Loading settings...</div>;
  if (!project) return <div className="p-12 text-center text-gray-500">Project not found.</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-10 pb-20">
      <div>
        <div className="flex items-center gap-2 mb-4">
          <BackButton />
          <HomeButton label="Back to Home" />
        </div>
        <h2 className="text-3xl font-bold tracking-tight">Project Integrations</h2>
        <p className="text-gray-500 mt-1">Connect your AI PM system to real-world development tools.</p>
      </div>

      <form onSubmit={handleSave} className="space-y-8">
        
        {/* Core Settings */}
        <section className="bg-white p-6 rounded-2xl border shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"/></svg>
            </div>
            <h3 className="text-xl font-bold">AI Behavior Controls</h3>
          </div>
          <div className="space-y-3">
            <label className="block text-sm font-bold text-slate-900">Agent Autonomy Level</label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { id: 'full_auto', label: 'Full Automation', desc: 'AI executes decisions immediately without asking.' },
                { id: 'approval_required', label: 'Requires Approval', desc: 'AI proposes decisions. You must click "Accept".' },
                { id: 'read_only', label: 'Read-only', desc: 'AI only analyzes code but does not propose changes.' }
              ].map(level => (
                <div 
                  key={level.id}
                  onClick={() => setFormData({...formData, aiAutonomyLevel: level.id})}
                  className={`cursor-pointer p-4 rounded-xl border-2 transition-all ${
                    formData.aiAutonomyLevel === level.id 
                      ? 'border-indigo-600 bg-indigo-50' 
                      : 'border-slate-100 hover:border-indigo-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-sm font-bold ${formData.aiAutonomyLevel === level.id ? 'text-indigo-900' : 'text-slate-700'}`}>
                      {level.label}
                    </span>
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${formData.aiAutonomyLevel === level.id ? 'border-indigo-600' : 'border-slate-300'}`}>
                      {formData.aiAutonomyLevel === level.id && <div className="w-2 h-2 rounded-full bg-indigo-600" />}
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500">{level.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* GitHub */}
        <section className="bg-white p-6 rounded-2xl border shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-gray-900 flex items-center justify-center text-white">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>
            </div>
            <h3 className="text-xl font-bold">GitHub Integration</h3>
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              <button 
                type="button"
                disabled={!!acting}
                onClick={async () => {
                  setActing('generating_backlog');
                  try {
                    const { GeminiService, prompts } = await import('../services/geminiService');
                    const { RepoScannerModule } = await import('../services/repoScannerModule');
                    const orgId = project.orgId || 'demo';
                    
                    if (formData.aiAutonomyLevel === 'read_only') {
                      alert("AI is in read-only mode!");
                      setActing(null);
                      return;
                    }

                    // 1. Scan repo
                    const codebaseContextText = await RepoScannerModule.scan(id, orgId, project.repoUrl ? 'github' : 'local');
                    
                    // 2. Generate Backlog
                    const { schema, prompt } = {
                      prompt: `Given this codebase analysis, generate a structured backlog of 5-10 technical tasks.\nInclude explainable assignment reasoning, confidence scores for scope, and time estimation ranges.\n\nCodebase:\n${codebaseContextText}`,
                      schema: {
                        type: 'ARRAY',
                        items: {
                          type: 'OBJECT',
                          properties: {
                            title: { type: 'STRING' },
                            description: { type: 'STRING' },
                            priority: { type: 'STRING', enum: ['low', 'medium', 'high'] },
                            timeEstimateRange: { type: 'STRING', enum: ['<1h', '1-3h', '3-6h', '1-2d', '3-5d', '>1w'] },
                            assigneeRole: { type: 'STRING' },
                            assignmentReasoning: { type: 'STRING', description: 'Why this role/person should do this task (e.g. they own this module).' },
                            confidenceScores: {
                              type: 'OBJECT',
                              properties: {
                                scope: { type: 'INTEGER', description: '0-100 score for scope accuracy' },
                                risk: { type: 'INTEGER', description: '0-100 score for perceived risk' }
                              }
                            },
                            affectedFiles: {
                              type: 'ARRAY',
                              items: { type: 'STRING' }
                            }
                          },
                          required: ['title', 'description', 'priority', 'timeEstimateRange', 'assignmentReasoning']
                        }
                      }
                    };
                    const tasksResult = await GeminiService.generateStructured<any[]>(prompt, schema as any);
                    
                    // 3. Save tasks to backend or firestore
                    const { addDoc, collection, serverTimestamp } = await import('firebase/firestore');
                    for (const task of tasksResult) {
                      await addDoc(collection(db, 'projects', id!, 'tasks'), {
                        title: task.title,
                        description: task.description,
                        priority: task.priority,
                        status: formData.aiAutonomyLevel === 'full_auto' ? 'todo' : 'pending_approval',
                        orgId: orgId, // CRITICAL: Board filters by this
                        timeEstimateRange: task.timeEstimateRange || '1-3h',
                        assignmentReasoning: task.assignmentReasoning || '',
                        confidenceScores: task.confidenceScores || { scope: 80, risk: 20 },
                        affectedFiles: task.affectedFiles || [],
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp()
                      });
                    }

                    alert(`Successfully scanned codebase and automatically generated ${tasksResult.length} tasks!`);
                  } catch (e: any) {
                    alert(`Fail: ${e.message}`);
                  }
                  setActing(null);
                }}
                className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
                  acting === 'generating_backlog' ? 'bg-purple-600 text-white animate-pulse' : 'bg-purple-50 text-purple-700 hover:bg-purple-600 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3"/> {acting === 'generating_backlog' ? 'Analyzing...' : 'Generate Backlog'}
              </button>
              <button 
                type="button"
                disabled={!!acting}
                onClick={async () => {
                  if (!formData.githubAccessToken || !formData.repoUrl) {
                    alert("Please save your Repo URL and Access Token first.");
                    return;
                  }
                  setActing('syncing_github');
                  try {
                    const res = await fetchApi(`/github/sync-issues`, { 
                      method: 'POST',
                      body: JSON.stringify({ projectId: id })
                    });
                    if (res.success) {
                      // Save synced issues to Firestore so they appearing on board
                      const { addDoc, collection, serverTimestamp, query, where, getDocs } = await import('firebase/firestore');
                      const tasksRef = collection(db, 'projects', id!, 'tasks');
                      const orgId = project.orgId || 'demo';
                      
                      let newCount = 0;
                      for (const issue of (res.issues || [])) {
                        // Check if already in Firestore to avoid duplicates
                        const q = query(tasksRef, where('githubIssueId', '==', issue.githubIssueId));
                        const snap = await getDocs(q);
                        
                        if (snap.empty) {
                          await addDoc(tasksRef, {
                            ...issue,
                            orgId,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp()
                          });
                          newCount++;
                        }
                      }
                      
                      alert(`Successfully synced ${res.syncedCount} issues. ${newCount} new tasks added to board.`);
                    }
                  } catch (e: any) {
                    alert(`Sync Failed: ${e.message}`);
                  }
                  setActing(null);
                }}
                className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition ${
                  acting === 'syncing_github' ? 'bg-emerald-600 text-white animate-pulse' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                }`}
              >
                {acting === 'syncing_github' ? 'Syncing...' : 'Sync GitHub Issues'}
              </button>
              <button 
                type="button"
                disabled={!!acting || activeJobs.some(j => j.type === 'SCAN_REPOSITORY')}
                onClick={async () => {
                  setActing('scanning_repo');
                  try {
                    const res = await fetchApi(`/projects/${id}/scan-repository`, { method: 'POST' });
                    if (res.success) {
                      alert('Scan and analysis job enqueued! Distributed workers are now processing your repository.');
                      loadActiveJobs();
                    }
                  } catch (e: any) {
                    console.error('Scan Error:', e);
                    alert(`Scan Failed: ${e.message}`);
                  }
                  setActing(null);
                }}
                className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition flex items-center gap-2 ${
                  (acting === 'scanning_repo' || activeJobs.some(j => j.type === 'SCAN_REPOSITORY')) 
                    ? 'bg-indigo-600 text-white animate-pulse' 
                    : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white'
                }`}
              >
                <div className="flex flex-col items-start leading-tight">
                  <span>{ (acting === 'scanning_repo' || activeJobs.some(j => j.type === 'SCAN_REPOSITORY')) ? 'Worker Active' : 'Scan Repo & Analyze'}</span>
                  {(activeJobs.some(j => j.type === 'SCAN_REPOSITORY')) && (
                    <span className="text-[8px] opacity-70">
                      {activeJobs.find(j => j.type === 'SCAN_REPOSITORY')?.status.toUpperCase()}...
                    </span>
                  )}
                </div>
              </button>
              <button 
                type="button"
                onClick={() => handleTestConnection('GitHub')}
                className="text-[10px] font-black uppercase tracking-widest bg-gray-100 px-3 py-1.5 rounded-lg hover:bg-black hover:text-white transition"
              >
                Test Integration
              </button>
            </div>
          </div>
          
          <GithubRepoSelector 
            projectId={id as string} 
            orgId={project?.orgId}
            currentRepoUrl={formData.repoUrl} 
            onLinked={loadProject} 
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-1">Repo URL</label>
              <input 
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-black outline-none"
                placeholder="https://github.com/owner/repo"
                value={formData.repoUrl}
                onChange={e => setFormData({...formData, repoUrl: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-1">Personal Access Token</label>
              <input 
                type="password"
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-black outline-none"
                placeholder="ghp_..."
                value={formData.githubAccessToken}
                onChange={e => setFormData({...formData, githubAccessToken: e.target.value})}
              />
            </div>
          </div>
        </section>

        {/* Jira */}
        <section className="bg-white p-6 rounded-2xl border shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-black text-xs">J</div>
            <h3 className="text-xl font-bold">Jira Integration</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-1">Instance URL</label>
              <input 
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="https://your-company.atlassian.net"
                value={formData.jiraUrl}
                onChange={e => setFormData({...formData, jiraUrl: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-1">Project Key</label>
              <input 
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                placeholder="PROJ"
                value={formData.jiraProjectKey}
                onChange={e => setFormData({...formData, jiraProjectKey: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-1">Jira Email</label>
              <input 
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                value={formData.jiraEmail}
                onChange={e => setFormData({...formData, jiraEmail: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-1">API Token</label>
              <input 
                type="password"
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                value={formData.jiraToken}
                onChange={e => setFormData({...formData, jiraToken: e.target.value})}
              />
            </div>
          </div>
        </section>

        {/* Telegram */}
        <section className="bg-white p-6 rounded-2xl border shadow-sm space-y-4">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-lg bg-sky-500 flex items-center justify-center text-white">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221l-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.446 1.394c-.14.14-.294.275-.544.275l.194-2.85 5.177-4.676c.225-.224-.048-.344-.34-.148l-6.406 4.02-2.766-.867c-.6-.192-.613-.6.126-.884l10.82-4.17c.502-.18.943.125.793.853z"/></svg>
            </div>
            <h3 className="text-xl font-bold">Telegram Bot Integration</h3>
            <button 
              type="button"
              onClick={() => handleTestConnection('Telegram')}
              className="ml-auto text-[10px] font-black uppercase tracking-widest bg-sky-50 text-sky-600 px-3 py-1.5 rounded-lg hover:bg-sky-500 hover:text-white transition"
            >
              Test Integration
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-gray-400 mb-1">Bot Token</label>
              <input 
                type="password"
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                value={formData.telegramBotToken}
                onChange={e => setFormData({...formData, telegramBotToken: e.target.value})}
              />
            </div>
            <div>
              <div className="flex justify-between items-end mb-1">
                <label className="block text-xs font-black uppercase tracking-widest text-gray-400">Chat ID</label>
                <a 
                  href="https://t.me/userinfobot" 
                  target="_blank" 
                  rel="noreferrer"
                  className="text-[10px] text-sky-600 hover:underline font-bold"
                >
                  Find my ID @userinfobot
                </a>
              </div>
              <input 
                className="w-full bg-gray-50 border border-gray-100 rounded-lg p-3 text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                placeholder="-100..."
                value={formData.telegramChatId}
                onChange={e => setFormData({...formData, telegramChatId: e.target.value})}
              />
              <p className="mt-1 text-[10px] text-gray-400">Can be a User ID or a Group Chat ID (starting with -100).</p>
            </div>
          </div>
        </section>

        <div className="flex justify-end gap-3 pt-4">
          <button 
            type="submit" 
            disabled={saving}
            className="bg-black text-white px-8 py-3 rounded-xl font-bold hover:bg-gray-800 transition disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save All Settings'}
          </button>
        </div>
      </form>

      <section className="space-y-4 mt-12 py-12">
        <div className="flex justify-between items-end">
          <h3 className="text-xl font-bold">External Execution Logs</h3>
          <button onClick={loadLogs} className="text-xs font-bold text-indigo-600 hover:underline">Refresh Logs</button>
        </div>
        <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 border-b text-[10px] font-black uppercase tracking-widest text-gray-400">
              <tr>
                <th className="px-6 py-4">System</th>
                <th className="px-6 py-4">Action</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Response</th>
                <th className="px-6 py-4">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(!Array.isArray(logs) || logs.length === 0) ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-400 italic">No external actions logged yet.</td>
                </tr>
              ) : (
                logs.map((log: any) => (
                  <tr key={log.id}>
                    <td className="px-6 py-4 font-bold uppercase tracking-tight">{log.targetSystem}</td>
                    <td className="px-6 py-4">{log.actionType}</td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${log.status === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {log.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 max-w-[200px] truncate font-mono text-[10px] opacity-60">{log.externalResponse}</td>
                    <td className="px-6 py-4 text-gray-400 text-xs">{new Date(log.createdAt).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
