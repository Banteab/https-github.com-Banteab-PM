import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router';
import { BackButton } from '../components/BackButton';
import { HomeButton } from '../components/HomeButton';
import { 
  Users, 
  Key, 
  CreditCard, 
  UserPlus, 
  Trash2, 
  Shield, 
  Plus, 
  Lock,
  ArrowLeft,
  Copy,
  Check
} from 'lucide-react';
import { db, auth } from '../lib/firebase';
import { 
  doc, 
  onSnapshot, 
  collection, 
  query, 
  where, 
  getDoc,
  deleteDoc,
  setDoc,
  serverTimestamp
} from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firebaseUtils';

export default function OrganizationSettings() {
  const navigate = useNavigate();
  const [members, setMembers] = useState<any[]>([]);
  const [secrets, setSecrets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'team' | 'secrets' | 'billing'>('team');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [inviteData, setInviteData] = useState({ email: '', role: 'developer' });
  const [secretData, setSecretData] = useState({ service: 'github', keyName: 'access_token', value: '' });
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const unsubAuth = auth.onAuthStateChanged(async (u) => {
      if (u) {
        const uDoc = await getDoc(doc(db, 'users', u.uid));
        if (uDoc.exists()) {
          setOrgId(uDoc.data().orgId);
        }
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!orgId) return;

    // Listen to team members
    const qMembers = query(collection(db, 'users'), where('orgId', '==', orgId));
    const unsubMembers = onSnapshot(qMembers, (snap) => {
      setMembers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (err) => {
      console.warn('[OrganizationSettings] Members snapshot listener notice:', err);
      setLoading(false);
    });

    return () => {
      unsubMembers();
    };
  }, [orgId]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    alert("Simulating member invitation. In production, this would trigger an email or magic link.");
    setInviteData({ email: '', role: 'developer' });
  };

  const handleSetSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    alert("Simulating secure storage of encrypted credential...");
    setSecretData({ ...secretData, value: '' });
  };

  const deleteMember = async (userId: string) => {
    if (userId === auth.currentUser?.uid) {
      alert("You cannot remove yourself from the organization.");
      return;
    }
    if (!confirm('Are you sure you want to remove this member?')) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
    } catch (e: any) {
      handleFirestoreError(e, OperationType.DELETE, `users/${userId}`);
    }
  };

  const deleteSecret = async (secretId: string) => {
    if (!confirm('Permanently redact this credential from the identity mesh?')) return;
    alert("Simulating credential redaction...");
  };

  if (loading) return <div className="p-20 text-center text-slate-500 font-bold uppercase tracking-widest animate-pulse">Synchronizing Org State...</div>;

  return (
    <div className="max-w-6xl mx-auto p-8 font-sans">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <BackButton fallbackPath="/dashboard" />
          <HomeButton label="Back to Home" />
        </div>

        <button
          onClick={() => {
            const url = `${window.location.origin}/auth?org=${orgId || 'demo'}`;
            navigator.clipboard.writeText(url);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2000);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400/10 border border-amber-400/30 hover:bg-amber-400/20 text-amber-400 font-bold text-xs uppercase tracking-wider rounded-lg transition-all"
        >
          {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          <span>{copiedLink ? 'Invite Link Copied' : 'Copy Org Invite Link'}</span>
        </button>
      </div>

      <header className="mb-12">
        <h1 className="text-3xl font-black text-white tracking-tight">Organization Control Plane</h1>
        <p className="text-slate-400 mt-2">Manage your engineering team, roles, credentials, and scaling permissions.</p>
      </header>

      <div className="flex gap-8 mb-12 border-b border-gray-100">
        <TabButton active={activeTab === 'team'} icon={<Users size={18}/>} label="Engineering Team" onClick={() => setActiveTab('team')} />
        <TabButton active={activeTab === 'secrets'} icon={<Lock size={18}/>} label="Credentials & API Keys" onClick={() => setActiveTab('secrets')} />
        <TabButton active={activeTab === 'billing'} icon={<CreditCard size={18}/>} label="Billing & Quota" onClick={() => setActiveTab('billing')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        <div className="lg:col-span-2">
          {activeTab === 'team' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-gray-50 text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                      <th className="px-6 py-4">User</th>
                      <th className="px-6 py-4">Role</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {Array.isArray(members) && members.map(m => (
                      <tr key={m.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-bold text-gray-900">{m.name}</div>
                          <div className="text-xs text-gray-500">{m.email}</div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase">{m.role}</span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button onClick={() => deleteMember(m.id)} className="text-gray-300 hover:text-red-500 transition-colors">
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {activeTab === 'secrets' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.isArray(secrets) && secrets.map((s) => (
                  <div key={s.id} className="p-6 bg-white rounded-2xl border border-gray-100 flex justify-between items-center group">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Lock size={14} className="text-indigo-400" />
                        <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">{s.service}</span>
                      </div>
                      <div className="font-bold text-gray-900">{s.keyName}</div>
                      <div className="text-[10px] text-gray-400 mt-1 uppercase">Last updated: {new Date(s.updatedAt).toLocaleDateString()}</div>
                    </div>
                    <button onClick={() => deleteSecret(s.id)} className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
              {(!Array.isArray(secrets) || secrets.length === 0) && (
                <div className="py-20 text-center border-2 border-dashed border-gray-100 rounded-3xl text-gray-300 font-medium">
                  No encrypted credentials stored.
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'billing' && (
            <div className="p-8 bg-indigo-900 rounded-3xl text-white">
              <h2 className="text-2xl font-bold mb-4">Enterprise Scaling</h2>
              <p className="text-indigo-200 mb-8 max-w-md">Your subscription controls the throughput and priority of your AI development pipelines.</p>
              <button 
                onClick={() => {
                   alert("Redirecting to Stripe Billing Portal Node... (Sandbox Environment)");
                }}
                className="bg-white text-indigo-900 px-6 py-3 rounded-xl font-bold hover:bg-indigo-50 transition-all shadow-lg"
              >
                Go to Billing Portal
              </button>
            </div>
          )}
        </div>

        {/* Sidebar forms */}
        <div className="space-y-8">
           {activeTab === 'team' && (
             <form onSubmit={handleInvite} className="p-6 bg-gray-50 rounded-2xl border border-gray-100 space-y-4">
               <div className="flex items-center gap-2 text-indigo-600 mb-2">
                 <UserPlus size={18} />
                 <h3 className="font-bold">Invite Developer</h3>
               </div>
               <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Email Address</label>
                  <input 
                    type="email" required
                    className="w-full px-4 py-2 text-sm rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    value={inviteData.email}
                    onChange={e => setInviteData({ ...inviteData, email: e.target.value })}
                  />
               </div>
               <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Role</label>
                  <select 
                    className="w-full px-4 py-2 text-sm rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    value={inviteData.role}
                    onChange={e => setInviteData({ ...inviteData, role: e.target.value })}
                  >
                    <option value="developer">Developer</option>
                    <option value="admin">Admin</option>
                    <option value="viewer">Viewer</option>
                  </select>
               </div>
               <button className="w-full bg-indigo-600 text-white py-2 rounded-lg font-bold text-sm hover:bg-indigo-700 transition-all">
                 Generate Invite Link
               </button>
             </form>
           )}

           {activeTab === 'secrets' && (
             <form onSubmit={handleSetSecret} className="p-6 bg-gray-50 rounded-2xl border border-gray-100 space-y-4">
               <div className="flex items-center gap-2 text-indigo-600 mb-2">
                 <Shield size={18} />
                 <h3 className="font-bold">Register Secret</h3>
               </div>
               <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Service</label>
                    <select 
                      className="w-full px-4 py-2 text-sm rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      value={secretData.service}
                      onChange={e => setSecretData({ ...secretData, service: e.target.value })}
                    >
                      <option value="github">GitHub</option>
                      <option value="stripe">Stripe</option>
                      <option value="jira">Jira</option>
                      <option value="telegram">Telegram</option>
                    </select>
                 </div>
                 <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Key Name</label>
                    <input 
                      type="text" required
                      className="w-full px-4 py-2 text-sm rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      value={secretData.keyName}
                      onChange={e => setSecretData({ ...secretData, keyName: e.target.value })}
                    />
                 </div>
               </div>
               <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-2">Value (Encrypted at Rest)</label>
                  <input 
                    type="password" required
                    className="w-full px-4 py-2 text-sm rounded-lg border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    value={secretData.value}
                    onChange={e => setSecretData({ ...secretData, value: e.target.value })}
                  />
               </div>
               <button className="w-full bg-indigo-600 text-white py-2 rounded-lg font-bold text-sm hover:bg-indigo-700 transition-all">
                 Secure Store Credential
               </button>
             </form>
           )}
        </div>
      </div>
    </div>
  );
}

function TabButton({ active, icon, label, onClick }: any) {
  return (
    <button 
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-4 text-sm font-bold transition-all relative ${
        active ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'
      }`}
    >
      {icon}
      {label}
      {active && <motion.div layoutId="settingTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600" />}
    </button>
  );
}
