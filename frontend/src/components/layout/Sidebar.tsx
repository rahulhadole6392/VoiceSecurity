import React from 'react';
import {
  LayoutDashboard,
  Mic2,
  Activity,
  ShieldAlert,
  Users,
  Info,
  Sliders,
  Shield,
  Radio,
  Lock
} from 'lucide-react';

export type ActiveView =
  | 'dashboard'
  | 'analyzer'
  | 'live-detection'
  | 'incidents'
  | 'speakers'
  | 'about'
  | 'settings';

interface SidebarProps {
  activeView?: ActiveView;
  setActiveView?: (view: ActiveView) => void;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  incidentCount: number;
  highRiskCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  setActiveView,
  activeTab,
  setActiveTab,
  incidentCount,
  highRiskCount
}) => {
  const currentView = (activeTab || activeView || 'dashboard') as ActiveView;
  const setView = (view: ActiveView) => {
    if (setActiveTab) {
      setActiveTab(view);
    }
    if (setActiveView) {
      setActiveView(view);
    }
  };
  const navItems = [
    {
      id: 'dashboard' as ActiveView,
      label: 'SOC Dashboard',
      icon: LayoutDashboard,
      code: '01',
      badge: undefined
    },
    {
      id: 'analyzer' as ActiveView,
      label: 'Voice Analyzer',
      icon: Mic2,
      code: '02',
      badge: 'Core DSP'
    },
    {
      id: 'live-detection' as ActiveView,
      label: 'Live Stream Monitor',
      icon: Radio,
      code: '03',
      badge: 'Live'
    },
    {
      id: 'incidents' as ActiveView,
      label: 'Detection History',
      icon: ShieldAlert,
      code: '04',
      badge: highRiskCount > 0 ? `${highRiskCount} Alert` : `${incidentCount}`
    },
    {
      id: 'speakers' as ActiveView,
      label: 'Speaker Profiles',
      icon: Users,
      code: '05',
      badge: undefined
    },
    {
      id: 'about' as ActiveView,
      label: 'Cybersecurity Guide',
      icon: Info,
      code: '06',
      badge: undefined
    },
    {
      id: 'settings' as ActiveView,
      label: 'System & ML Config',
      icon: Sliders,
      code: '07',
      badge: undefined
    }
  ];

  return (
    <aside className="w-72 bg-[#0a0a0a] border-r-2 border-zinc-800 flex flex-col h-screen select-none flex-shrink-0 z-30">
      {/* Brand Header */}
      <div className="p-5 border-b-2 border-zinc-800 bg-zinc-950/60">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 brutalist-border bg-zinc-900 flex items-center justify-center text-[#e0ff00] shadow-[0_0_12px_rgba(224,255,0,0.25)]">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-black text-lg tracking-tighter uppercase italic text-white flex items-center gap-1.5">
              VOICE<span className="text-[#e0ff00]">.DEF</span>
              <span className="text-[9px] font-mono font-bold tracking-widest px-1.5 py-0.5 bg-[#e0ff00] text-black uppercase">
                SOC
              </span>
            </h1>
            <p className="text-[10px] text-zinc-500 font-mono tracking-widest uppercase font-semibold">
              Deepfake Defense Hub
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
        <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.25em] text-zinc-500 flex items-center justify-between">
          <span>Navigation</span>
          <span className="text-[9px] font-mono text-zinc-600">PROT_V1.4</span>
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider transition-all ${
                isActive
                  ? 'bg-zinc-900 text-white border-2 border-[#e0ff00] shadow-[0_0_15px_rgba(224,255,0,0.15)]'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60 border-2 border-transparent'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`text-[10px] font-black font-mono ${isActive ? 'text-[#e0ff00]' : 'text-zinc-600'}`}>
                  {item.code}
                </span>
                <Icon className={`w-4 h-4 ${isActive ? 'text-[#e0ff00]' : 'text-zinc-400'}`} />
                <span className="tracking-normal normal-case font-semibold text-xs">{item.label}</span>
              </div>
              {item.badge ? (
                <span
                  className={`text-[9px] font-mono px-2 py-0.5 font-bold uppercase tracking-wider ${
                    item.badge.includes('Alert')
                      ? 'bg-[#ff4d00] text-black font-black'
                      : isActive
                      ? 'bg-[#e0ff00] text-black font-black'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {item.badge}
                </span>
              ) : (
                isActive && <div className="w-1.5 h-1.5 rounded-full bg-[#e0ff00] shadow-[0_0_8px_#e0ff00]"></div>
              )}
            </button>
          );
        })}
      </nav>

      {/* Artistic Flair Mood / Philosophy Box */}
      <div className="p-3.5 m-3 brutalist-border bg-zinc-900/60 backdrop-blur-sm transform -rotate-1">
        <div className="text-[9px] uppercase font-bold tracking-[0.2em] text-zinc-500 mb-1 flex items-center justify-between">
          <span>DEFENSE DOCTRINE</span>
          <Activity className="w-3 h-3 text-[#ff4d00]" />
        </div>
        <div className="font-serif-italic text-sm text-[#ff4d00] leading-snug">
          "Zero trust in spectral signatures. Real-time acoustic truth."
        </div>
      </div>

      {/* Footer Privacy & Status */}
      <div className="p-3.5 border-t-2 border-zinc-800 bg-[#0a0a0a]">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
          <span className="flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-[#e0ff00]" />
            <span className="text-zinc-400">Local DSP Isolated</span>
          </span>
          <span className="font-mono text-[#e0ff00] font-bold">ACTIVE</span>
        </div>
      </div>
    </aside>
  );
};
