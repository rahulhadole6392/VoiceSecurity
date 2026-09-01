import React, { useState, useEffect } from 'react';
import {
  Shield,
  Radio,
  Clock,
  Sparkles,
  AlertTriangle,
  Volume2
} from 'lucide-react';
import { DEMO_PRESET_CASES, DemoPresetCase } from '../../services/demoPresets';

interface HeaderProps {
  activeTab?: string;
  monitoringStatus?: 'NORMAL' | 'ELEVATED' | 'HIGH_ALERT';
  isMicActive?: boolean;
  highRiskCount?: number;
  onSelectPreset?: (preset: DemoPresetCase) => void;
  onLoadPresetCase?: (preset: DemoPresetCase) => void;
  onNavigateIncidents?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  monitoringStatus,
  isMicActive = false,
  highRiskCount = 0,
  onSelectPreset,
  onLoadPresetCase,
  onNavigateIncidents
}) => {
  const [timeStr, setTimeStr] = useState<string>('');
  const [showPresetMenu, setShowPresetMenu] = useState(false);

  const handlePresetSelect = (preset: DemoPresetCase) => {
    if (onSelectPreset) onSelectPreset(preset);
    if (onLoadPresetCase) onLoadPresetCase(preset);
    setShowPresetMenu(false);
  };

  useEffect(() => {
    const updateTime = () => {
      const d = new Date();
      setTimeStr(
        `${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} UTC${
          d.getTimezoneOffset() <= 0 ? '+' : '-'
        }${Math.abs(Math.floor(d.getTimezoneOffset() / 60))}`
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const derivedStatus = monitoringStatus || (highRiskCount > 0 ? 'HIGH_ALERT' : 'NORMAL');

  const getStatusBadge = () => {
    switch (derivedStatus) {
      case 'HIGH_ALERT':
        return (
          <div className="flex items-center gap-2 px-3 py-1 brutalist-border bg-zinc-900 border-[#ff4d00] text-[#ff4d00] text-xs font-black uppercase tracking-wider shadow-[0_0_12px_rgba(255,77,0,0.3)]">
            <span className="w-2 h-2 rounded-full bg-[#ff4d00] shadow-[0_0_8px_#ff4d00] animate-ping"></span>
            <span>THREAT: HIGH ALERT ({highRiskCount})</span>
          </div>
        );
      case 'ELEVATED':
        return (
          <div className="flex items-center gap-2 px-3 py-1 brutalist-border bg-zinc-900 border-[#ff4d00]/70 text-[#ff4d00] text-xs font-black uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-[#ff4d00]"></span>
            <span>THREAT: ELEVATED</span>
          </div>
        );
      case 'NORMAL':
      default:
        return (
          <div className="flex items-center gap-2 px-3 py-1 brutalist-border bg-zinc-900 border-[#e0ff00] text-[#e0ff00] text-xs font-black uppercase tracking-wider shadow-[0_0_12px_rgba(224,255,0,0.2)]">
            <span className="w-2 h-2 rounded-full bg-[#e0ff00] shadow-[0_0_8px_#e0ff00]"></span>
            <span>SOC: SENTINEL ONLINE</span>
          </div>
        );
    }
  };

  return (
    <header className="h-16 bg-[#0a0a0a] border-b-2 border-zinc-800 px-6 flex items-center justify-between z-20 select-none">
      {/* Left: Status Badges */}
      <div className="flex items-center gap-3">
        {getStatusBadge()}

        <div className="hidden md:flex items-center gap-2 px-3 py-1 brutalist-border bg-zinc-950 text-xs font-mono font-bold tracking-wider text-zinc-400">
          <Radio className={`w-3.5 h-3.5 ${isMicActive ? 'text-[#ff4d00] animate-pulse' : 'text-zinc-600'}`} />
          <span className="uppercase text-[11px]">MIC: {isMicActive ? 'RECORDING' : 'STANDBY'}</span>
        </div>

        <div className="hidden xl:flex items-center gap-2 px-3 py-1 brutalist-border bg-zinc-950 text-xs font-mono font-bold tracking-wider text-zinc-500">
          <Shield className="w-3.5 h-3.5 text-[#e0ff00]" />
          <span className="uppercase text-[11px]">DEFENSE PROTOCOL: ACTIVE</span>
        </div>
      </div>

      {/* Right: Actions & Clock */}
      <div className="flex items-center gap-3">
        {/* Preset Showcase Button */}
        <div className="relative">
          <button
            onClick={() => setShowPresetMenu(!showPresetMenu)}
            className="flex items-center gap-2 px-3.5 py-1.5 brutalist-border bg-zinc-900 hover:bg-[#e0ff00] text-white hover:text-black transition-all text-xs font-black uppercase tracking-wider group cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#e0ff00] group-hover:text-black transition-colors" />
            <span>Load Demo Cases</span>
          </button>

          {showPresetMenu && (
            <div
              className="absolute right-0 mt-2 w-84 bg-[#0a0a0a] brutalist-border border-2 border-zinc-700 shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2"
              onMouseLeave={() => setShowPresetMenu(false)}
            >
              <div className="p-2 border-b-2 border-zinc-800 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500 flex items-center justify-between">
                <span>Select Calibrated Attack Case</span>
                <span className="text-[#e0ff00] font-mono">LAB TEST</span>
              </div>
              <div className="space-y-1.5 mt-2">
                {DEMO_PRESET_CASES.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset)}
                    className="w-full text-left p-2.5 brutalist-border bg-zinc-950 hover:bg-zinc-900 border-zinc-800 hover:border-[#e0ff00] transition-all flex items-start gap-3 group cursor-pointer"
                  >
                    <div
                      className={`w-2.5 h-2.5 rounded-full mt-1 flex-shrink-0 ${
                        preset.simulatedRiskLevel === 'HIGH'
                          ? 'bg-[#ff4d00] shadow-[0_0_8px_#ff4d00]'
                          : preset.simulatedRiskLevel === 'MEDIUM'
                          ? 'bg-amber-400'
                          : 'bg-[#e0ff00] shadow-[0_0_8px_#e0ff00]'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-black uppercase tracking-wider text-white group-hover:text-[#e0ff00] flex items-center justify-between">
                        <span className="truncate">{preset.scenarioName}</span>
                        <span
                          className={`text-[9px] font-mono px-1 py-0.2 uppercase font-bold ${
                            preset.simulatedRiskLevel === 'HIGH'
                              ? 'text-[#ff4d00]'
                              : 'text-zinc-500'
                          }`}
                        >
                          {preset.simulatedRiskLevel}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 line-clamp-1 mt-0.5 font-sans">
                        {preset.description}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live Clock */}
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 brutalist-border bg-zinc-950 text-zinc-300 font-mono text-xs font-bold tracking-wider">
          <Clock className="w-3.5 h-3.5 text-[#e0ff00]" />
          <span>{timeStr || '12:00:00 UTC'}</span>
        </div>
      </div>
    </header>
  );
};
