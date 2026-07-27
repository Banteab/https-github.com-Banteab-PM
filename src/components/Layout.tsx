import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useParams, useLocation } from 'react-router';
import { 
  LayoutDashboard, 
  Settings, 
  LogOut, 
  Activity, 
  CheckSquare, 
  Zap, 
  ShieldCheck, 
  Terminal,
  Layers,
  ChevronRight,
  User,
  Globe,
  Command,
  ChevronDown,
  Building2,
  Cpu,
  ArrowLeft,
  Users
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { CommandPalette } from './CommandPalette';
import { BackButton } from './BackButton';
import { HomeButton } from './HomeButton';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../lib/api';

function ProjectBreadcrumb({ projectId }: { projectId: string }) {
  const [projectName, setProjectName] = useState<string | null>(null);

  useEffect(() => {
    async function fetchName() {
      try {
        const data = await fetchApi(`/projects/${projectId}`);
        setProjectName(data.name);
      } catch (err) {
        setProjectName('Project');
      }
    }
    fetchName();
  }, [projectId]);

  if (!projectName) return <span className="text-slate-900 font-bold tracking-tight animate-pulse space-x-1">Loading...</span>;

  return <span className="text-slate-500 font-bold tracking-tight capitalize">{projectName}</span>;
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const params = useParams();
  const location = useLocation();
  const projectId = params.id;
  const { user, logout, organizations, activeOrg, setActiveOrg } = useAuth();
  
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isOrgDropdownOpen, setIsOrgDropdownOpen] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  const navItems = [
    { to: "/dashboard", label: "Projects Dashboard", icon: LayoutDashboard, type: 'global', end: true },
    { to: "/setup/wizard", label: "+ New Project Wizard", icon: Zap, type: 'global', end: false },
    { to: "/settings/organization", label: "Organization", icon: ShieldCheck, type: 'global', end: false },
  ];

  const projectItems = projectId ? [
    { to: `/project/${projectId}`, label: "Execution Workspace", icon: LayoutDashboard, end: true },
    { to: `/project/${projectId}/orchestrator`, label: "Agent Orchestration Core", icon: Cpu, end: false },
    { to: `/project/${projectId}/settings`, label: "Settings", icon: Settings, end: false },
  ] : [];

  const systemItems = [
    { to: "/system/diagnostics", label: "Engine Logs", icon: Terminal, end: false },
    { to: "/system/validation", label: "Agent Readiness", icon: ShieldCheck, end: false },
  ];

  return (
    <div className="flex h-screen bg-black overflow-hidden font-mono relative">
      {/* Scanline Effect */}
      <div className="fixed inset-0 pointer-events-none z-50 opacity-[0.03] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
      
      {/* Sidebar */}
      <aside className="w-64 bg-black border-r border-white/10 flex flex-col z-20">
        <div className="p-6 border-b border-white/5">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 bg-amber-400 rounded-none flex items-center justify-center shadow-lg shadow-amber-400/20 border border-amber-500">
              <Terminal className="w-5 h-5 text-black" />
            </div>
            <span className="font-bold text-white tracking-tighter text-lg uppercase">AIscale // MESH</span>
          </div>

          <div className="relative">
            <button
              onClick={() => setIsOrgDropdownOpen(!isOrgDropdownOpen)}
              className="flex items-center justify-between w-full p-3 bg-white/[0.03] border border-white/10 hover:border-amber-400/50 transition-all group"
            >
              <div className="flex items-center gap-2 overflow-hidden">
                <Building2 className="w-4 h-4 text-amber-400" />
                <div className="text-left overflow-hidden">
                  <p className="text-[10px] font-bold text-white truncate uppercase tracking-widest">{activeOrg?.name || 'Select Org'}</p>
                  <p className="text-[8px] text-slate-500 font-bold uppercase">{activeOrg?.role || 'Guest'}</p>
                </div>
              </div>
              <ChevronDown className={`w-3 h-3 text-slate-500 transition-transform ${isOrgDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {isOrgDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute top-full left-0 w-full mt-1 bg-neutral-900 border border-white/10 shadow-2xl z-50 overflow-hidden"
                >
                  {organizations.map((org) => (
                    <button
                      key={org.id}
                      onClick={() => {
                        setActiveOrg(org.id);
                        setIsOrgDropdownOpen(false);
                      }}
                      className={`w-full p-3 text-left hover:bg-white/5 transition-colors border-b border-white/5 last:border-0 flex items-center justify-between ${org.id === activeOrg?.id ? 'bg-amber-400/5' : ''}`}
                    >
                      <div className="overflow-hidden">
                        <p className={`text-[10px] font-bold uppercase tracking-widest truncate ${org.id === activeOrg?.id ? 'text-amber-400' : 'text-slate-300'}`}>
                          {org.name}
                        </p>
                        <p className="text-[8px] text-slate-500 font-bold uppercase">{org.role}</p>
                      </div>
                      {org.id === activeOrg?.id && <div className="w-1 h-1 bg-amber-400" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-8 overflow-y-auto pt-8">
          <div>
            <p className="px-3 mb-2 text-[10px] font-black text-slate-600 uppercase tracking-[0.2em]">0x01_CTRL</p>
            <div className="space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => 
                    `flex items-center gap-3 px-3 py-2 text-xs font-bold transition-all ${isActive ? 'text-amber-400 bg-amber-400/5' : 'text-slate-500 hover:text-white hover:bg-white/5'}`
                  }
                >
                  <item.icon className={`w-4 h-4 ${location.pathname === item.to ? 'text-amber-400' : ''}`} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>

          {projectId && (
            <div>
              <p className="px-3 mb-2 text-[10px] font-black text-slate-600 uppercase tracking-[0.2em]">0x02_NODE</p>
              <div className="space-y-1">
                {projectItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => 
                      `flex items-center gap-3 px-3 py-2 text-xs font-bold transition-all ${isActive ? 'text-amber-400 bg-amber-400/5' : 'text-slate-500 hover:text-white hover:bg-white/5'}`
                    }
                  >
                    <item.icon className="w-4 h-4" />
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-white/5">
          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-3 py-2 text-xs font-bold text-slate-600 hover:text-amber-400 transition-colors rounded-none group"
          >
            <LogOut className="w-4 h-4" />
            [TERMINATE_SESSION]
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Grid Background */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(251,191,36,0.01)_1px,transparent_1px),linear-gradient(90deg,rgba(251,191,36,0.01)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />

        {/* Top Header */}
        <header className="h-16 bg-black border-b border-white/10 flex items-center justify-between px-6 sm:px-8 z-10">
          <div className="flex items-center gap-2">
            <BackButton />
            <HomeButton label="Home" showLabel={false} className="sm:inline-flex" />

            <div className="h-4 w-px bg-white/10 hidden sm:block" />

            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              <Globe className="w-3.5 h-3.5 text-slate-400" />
              <NavLink to="/dashboard" end className="hover:text-amber-400 transition-colors">MESH_ROOT</NavLink>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              <span className="text-white font-bold">
                {projectId ? (
                  <ProjectBreadcrumb projectId={projectId} />
                ) : (
                  location.pathname === '/' ? 'LOCAL_NODE' : location.pathname.split('/').pop()?.toUpperCase().replace('-', '_')
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button 
              onClick={() => navigate('/setup/wizard')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-amber-400/10 border border-amber-400/30 hover:bg-amber-400/20 text-amber-400 text-xs font-bold uppercase tracking-wider rounded-md transition-all shadow-sm"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>+ Wizard</span>
            </button>

            <button 
              onClick={() => navigate('/settings/organization')}
              className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 bg-white/5 border border-white/10 hover:border-white/30 text-slate-300 text-xs font-bold uppercase tracking-wider rounded-md transition-all"
            >
              <Users className="w-3.5 h-3.5 text-amber-400" />
              <span>Team</span>
            </button>

            <button 
              onClick={() => setIsPaletteOpen(true)}
              className="hidden md:flex items-center gap-3 px-3.5 py-1.5 bg-white/[0.03] border border-white/10 rounded-md text-[10px] text-slate-400 font-bold transition-all hover:border-amber-400/50"
            >
              <Command className="w-3.5 h-3.5" />
              <span>QUERY_MESH</span>
              <span className="bg-white/10 px-1 rounded text-[9px] opacity-60">^K</span>
            </button>

            <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-500/10 rounded-md border border-blue-500/20">
              <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
              <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest leading-none">AIscale // Operational</span>
            </div>
          </div>
        </header>

        {/* Content View with Page Transitions */}
        <main className="flex-1 overflow-y-auto p-8 scroll-smooth relative">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="max-w-7xl mx-auto h-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CommandPalette isOpen={isPaletteOpen} onClose={() => setIsPaletteOpen(false)} />
    </div>
  );
}
