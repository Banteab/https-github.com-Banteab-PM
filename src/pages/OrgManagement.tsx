import React, { useEffect, useState } from 'react';
import { fetchApi } from '../lib/api';
import { motion } from 'motion/react';
import { 
  BarChart3, 
  CreditCard, 
  Globe, 
  Layers, 
  ShieldCheck, 
  UserPlus, 
  Zap 
} from 'lucide-react';

export default function OrganizationDashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const res = await fetchApi('/saas/details');
      setData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePlanUpgrade = async (plan: string) => {
    try {
      await fetchApi('/saas/plan', {
        method: 'POST',
        body: JSON.stringify({ plan })
      });
      alert(`Plan updated to ${plan}!`);
      loadData();
    } catch (e: any) {
      alert(e.message);
    }
  };

  if (loading) return <div className="p-8 text-center">Loading Organization context...</div>;

  const usageMap = data.usage.reduce((acc: any, curr: any) => {
    acc[curr.metricName] = curr.value;
    return acc;
  }, {});

  const plans = [
    { name: 'free', price: '$0', features: ['100 Commits/mo', '50 AI Matches', '2 Projects'] },
    { name: 'pro', price: '$49', features: ['5000 Commits/mo', '2000 AI Matches', '20 Projects'] },
    { name: 'enterprise', price: 'Custom', features: ['Unlimited Commits', 'Custom AI Models', 'Priority Support'] }
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-8 font-sans">
      <header className="mb-12 flex justify-between items-start">
        <div>
          <h1 className="text-4xl font-bold text-gray-900 tracking-tight">{data.org.name}</h1>
          <div className="flex items-center gap-4 mt-2 text-gray-500">
            <span className="flex items-center gap-1"><Globe size={14}/> global-region-1</span>
            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 text-xs font-bold uppercase">{data.org.plan} Plan</span>
          </div>
        </div>
        <button className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-indigo-100 flex items-center gap-2 hover:bg-indigo-700 transition-all">
          <UserPlus size={18} />
          Invite Team Member
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Usage Stats */}
        <div className="lg:col-span-2 space-y-8">
          <section className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
              <BarChart3 className="text-indigo-600" />
              Usage Summary
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <UsageCard 
                label="GitHub Commits" 
                value={usageMap.commits_processed || 0} 
                limit={data.limits.commits} 
                icon={<Zap size={20} />}
              />
              <UsageCard 
                label="Smart Matches" 
                value={usageMap.ai_calls || 0} 
                limit={data.limits.aiCalls} 
                icon={<ShieldCheck size={20} />}
              />
              <UsageCard 
                label="Task Updates" 
                value={usageMap.tasks_updated || 0} 
                limit={null} 
                icon={<Layers size={20} />}
              />
            </div>
          </section>

          {/* Plan Selection */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map(p => (
              <div 
                key={p.name}
                className={`p-6 rounded-2xl border-2 transition-all cursor-pointer ${
                  data.org.plan === p.name 
                    ? 'border-indigo-600 bg-white ring-4 ring-indigo-50' 
                    : 'border-gray-100 bg-white hover:border-indigo-200'
                }`}
                onClick={() => handlePlanUpgrade(p.name)}
              >
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-lg font-bold capitalize">{p.name}</h3>
                  {data.org.plan === p.name && <span className="text-[10px] font-bold bg-indigo-600 text-white px-2 py-0.5 rounded">ACTIVE</span>}
                </div>
                <div className="text-3xl font-black mb-6">
                  {p.price}<span className="text-sm font-normal text-gray-400">/mo</span>
                </div>
                <ul className="space-y-3 mb-8">
                  {p.features.map(f => (
                    <li key={f} className="text-sm text-gray-500 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button 
                  className={`w-full py-2 rounded-lg font-bold text-sm transition-all ${
                    data.org.plan === p.name 
                      ? 'bg-indigo-50 text-indigo-600 cursor-default' 
                      : 'bg-white border border-gray-200 text-gray-700 hover:bg-indigo-600 hover:text-white'
                  }`}
                >
                  {data.org.plan === p.name ? 'Current Plan' : 'Select Plan'}
                </button>
              </div>
            ))}
          </section>
        </div>

        {/* Sidebar */}
        <div className="space-y-8">
           <section className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
             <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
               <CreditCard size={18} className="text-indigo-600" />
               Billing & Payments
             </h3>
             <p className="text-sm text-gray-500 mb-6">Your next billing cycle starts on May 1st, 2026.</p>
             <button className="w-full text-indigo-600 border border-indigo-100 py-3 rounded-xl font-bold hover:bg-indigo-50 transition-all text-sm">
               Manage Payment Methods
             </button>
           </section>

           <section className="bg-indigo-900 p-6 rounded-2xl text-white">
             <h3 className="font-bold mb-2">Need Enterprise?</h3>
             <p className="text-sm text-indigo-200 mb-6">Contact our sales team for custom throughput and dedicated AI infrastructure.</p>
             <button className="w-full bg-white text-indigo-900 py-3 rounded-xl font-bold hover:bg-indigo-50 transition-all text-sm">
               Talk to Sales
             </button>
           </section>
        </div>
      </div>
    </div>
  );
}

function UsageCard({ label, value, limit, icon }: { label: string, value: number, limit: number | null, icon: React.ReactNode }) {
  const percentage = limit && limit !== Infinity ? (value / limit) * 100 : 0;
  
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-gray-500">
          {icon}
          <span className="text-xs font-bold uppercase tracking-wider">{label}</span>
        </div>
        <span className="text-sm font-bold text-gray-900">
          {value}{limit && limit !== Infinity && ` / ${limit}`}
        </span>
      </div>
      {limit && limit !== Infinity && (
        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
          <motion.div 
             initial={{ width: 0 }}
             animate={{ width: `${Math.min(percentage, 100)}%` }}
             className={`h-full ${percentage > 90 ? 'bg-red-500' : 'bg-indigo-600'}`}
          />
        </div>
      )}
    </div>
  );
}
