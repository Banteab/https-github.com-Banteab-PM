import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Github, CheckCircle2, Bot, ArrowRight, Zap, Code2, Clock, GitPullRequest } from 'lucide-react';
import { useNavigate } from 'react-router';
import { auth, db } from '../lib/firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

export default function ActivationFlow() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'repo' | 'analyzing' | 'approval' | 'done'>('repo');
  const [generatedTask, setGeneratedTask] = useState<any>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const saved = localStorage.getItem('command_demo_task');
    if (saved) {
      setGeneratedTask(JSON.parse(saved));
    } else {
      // Fallback
      setGeneratedTask({
        title: "Fix iOS Safari Apple Pay checkout infinite loop",
        files: ["src/checkout/applePay.ts", "src/hooks/useCheckoutProcessing.ts"],
        assignee: "frontend-lead",
        estimate: "2 hours",
        confidence: 96,
        type: "bug"
      });
    }
  }, []);

  const handleConnectRepo = () => {
    setStep('analyzing');
    // Simulate analyzing codebase
    let p = 0;
    const interval = setInterval(() => {
      p += Math.random() * 20;
      if (p >= 100) {
        setProgress(100);
        clearInterval(interval);
        setTimeout(() => {
          setStep('approval');
        }, 800);
      } else {
        setProgress(p);
      }
    }, 400);
  };

  const handleApprove = async () => {
    // Generate a project and save to DB 
    try {
      const user = auth.currentUser;
      if (!user) {
        navigate('/auth');
        return;
      }
      
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      let orgId = userSnap.exists() ? userSnap.data()?.orgId : null;
      if (!orgId) {
        orgId = `org_${Math.random().toString(36).substring(2, 11)}`;
        await setDoc(userRef, {
          name: user.displayName || 'Developer',
          email: user.email,
          role: 'admin',
          orgId,
          createdAt: serverTimestamp()
        }, { merge: true });
      }

      const projectId = `proj_${Math.random().toString(36).substring(2, 11)}`;
      await setDoc(doc(db, 'projects', projectId), {
        id: projectId,
        name: 'acme-checkout-system',
        repoUrl: 'https://github.com/acme/checkout',
        orgId,
        status: 'active',
        createdAt: serverTimestamp()
      });

      const taskId = `task_${Math.random().toString(36).substring(2, 11)}`;
      await setDoc(doc(db, 'projects', projectId, 'tasks', taskId), {
        id: taskId,
        title: generatedTask.title,
        description: `Generated from Command.ai demo flow.\n\nAffected files:\n${generatedTask.files.join('\n')}`,
        status: 'todo',
        priority: 'high',
        type: generatedTask.type,
        timeEstimateRange: generatedTask.estimate,
        assignees: [generatedTask.assignee],
        orgId,
        projectId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        syncedToGithub: true
      });

      setStep('done');
      setTimeout(() => {
        navigate(`/dashboard`);
      }, 2000);
    } catch (e) {
      console.error(e);
      // Fallback
      setStep('done');
      setTimeout(() => {
        navigate(`/dashboard`);
      }, 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FAFAFA] font-sans flex items-center justify-center p-6">
      <div className="w-full max-w-xl">
        <AnimatePresence mode="wait">
          {step === 'repo' && (
            <motion.div 
              key="repo"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-[#0A0A0A] border border-white/10 p-8 rounded-3xl text-center space-y-8 shadow-2xl relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#F27D26]/0 via-[#F27D26] to-[#F27D26]/0"></div>
              <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-2xl mx-auto flex items-center justify-center">
                <Github className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-3xl font-bold tracking-tighter mb-2">Connect Repository</h2>
                <p className="text-white/50 text-sm">We need read access to your codebase to finalize the AI task structure and verify file paths before execution.</p>
              </div>

              <div className="text-left border border-white/10 rounded-xl p-4 bg-white/[0.02]">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-2 h-2 rounded-full bg-[#F27D26]"></div>
                  <span className="font-mono text-xs uppercase tracking-widest text-[#F27D26]">Execution Layer Paused</span>
                </div>
                <p className="text-sm font-mono text-white/40">Task deployment pending. Waiting for runtime repository context...</p>
              </div>

              <button 
                onClick={handleConnectRepo}
                className="w-full bg-white text-black py-4 rounded-xl font-bold hover:bg-white/90 transition-transform active:scale-95 flex items-center justify-center gap-2 uppercase tracking-widest text-sm"
              >
                Install System Infrastructure (GitHub App)
              </button>
            </motion.div>
          )}

          {step === 'analyzing' && (
            <motion.div 
              key="analyzing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-[#0A0A0A] border border-white/10 p-10 rounded-3xl text-center space-y-8 shadow-2xl"
            >
              <div className="w-20 h-20 bg-[#F27D26]/10 rounded-full mx-auto flex items-center justify-center relative">
                <Code2 className="w-8 h-8 text-[#F27D26] absolute z-10" />
                <div className="absolute inset-0 border border-[#F27D26] rounded-full animate-ping opacity-50"></div>
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tighter mb-2">Analyzing Codebase</h2>
                <div className="font-mono text-xs text-[#F27D26] uppercase tracking-widest">{Math.round(progress)}% Complete</div>
              </div>
              <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                <motion.div 
                  className="h-full bg-[#F27D26]"
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                />
              </div>
              <div className="font-mono text-[10px] text-white/40 uppercase tracking-widest text-left space-y-2">
                <div className={progress > 20 ? "text-white/80" : ""}>&gt; Reading main branch structure...</div>
                <div className={progress > 50 ? "text-white/80" : ""}>&gt; Locating checkout flow logic... {generatedTask?.files[0]}</div>
                <div className={progress > 80 ? "text-white/80" : ""}>&gt; Validating assignee permissions...</div>
              </div>
            </motion.div>
          )}

          {step === 'approval' && generatedTask && (
            <motion.div 
              key="approval"
              initial={{ opacity: 0, scale: 1.05 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-[#0A0A0A] border border-[#F27D26]/30 p-8 rounded-3xl shadow-2xl relative overflow-hidden"
            >
               <div className="absolute top-0 right-0 p-4">
                  <div className="bg-[#F27D26]/20 text-[#F27D26] text-[10px] font-mono px-2 py-1 rounded uppercase tracking-widest border border-[#F27D26]/30">Ready to sync</div>
               </div>
               <div className="mb-8">
                 <div className="flex items-center gap-2 mb-2">
                   <Zap className="w-5 h-5 text-[#F27D26]" />
                   <h2 className="text-2xl font-bold tracking-tighter">System Ready</h2>
                 </div>
                 <p className="text-white/50 text-sm">Execution plan has been formalized. Ready for native GitHub deployment.</p>
               </div>

               <div className="bg-[#111] border border-white/10 rounded-xl p-6 space-y-6 mb-8">
                  <div>
                    <div className="text-xs font-mono text-white/40 uppercase tracking-widest mb-2">Title</div>
                    <h3 className="font-medium text-xl">{generatedTask.title}</h3>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <div className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-2 flex items-center gap-1"><Code2 className="w-3 h-3"/> Files</div>
                      <div className="space-y-1">
                        {generatedTask.files.map((f: string) => (
                           <div key={f} className="text-xs font-mono bg-white/5 px-2 py-1.5 rounded truncate text-white/80 border border-white/5">{f}</div>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-4">
                      <div>
                         <div className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-1">Assign To</div>
                         <div className="text-sm">@{generatedTask.assignee}</div>
                      </div>
                      <div>
                         <div className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-1 flex items-center gap-1"><Clock className="w-3 h-3"/> Estimate</div>
                         <div className="text-sm">{generatedTask.estimate}</div>
                      </div>
                    </div>
                  </div>
               </div>

               <button 
                onClick={handleApprove}
                className="w-full bg-[#F27D26] text-black py-4 rounded-xl font-bold hover:bg-[#F27D26]/90 transition-transform active:scale-95 flex items-center justify-center gap-2 uppercase tracking-widest text-sm shadow-[0_0_30px_rgba(242,125,38,0.2)]"
              >
                <GitPullRequest className="w-4 h-4" />
                Deploy into Execution Layer
              </button>
              <button className="w-full text-center mt-4 text-xs font-mono text-white/30 uppercase tracking-widest hover:text-white/60 transition-colors">
                Modify Execution Plan
              </button>
            </motion.div>
          )}

          {step === 'done' && (
            <motion.div 
               key="done"
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               className="text-center space-y-6"
            >
              <div className="w-20 h-20 bg-[#F27D26]/20 rounded-full mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-[#F27D26]" />
              </div>
              <h2 className="text-4xl font-bold tracking-tighter">Execution Layer Active.</h2>
              <p className="text-white/50 font-mono text-sm uppercase tracking-widest">Opening system perspective...</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
