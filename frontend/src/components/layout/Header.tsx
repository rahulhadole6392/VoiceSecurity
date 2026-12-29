import React, { useState, useEffect } from 'react';
import {
  Shield,
  Radio,
  Clock,
  Sparkles,
  AlertTriangle,
  Volume2,
  Smartphone,
  Cpu
} from 'lucide-react';
import { DEMO_PRESET_CASES, DemoPresetCase } from '../../services/demoPresets';
import { BackendApiClient } from '../../services/apiClient';

interface HeaderProps {
  activeTab?: string;
  monitoringStatus?: 'NORMAL' | 'ELEVATED' | 'HIGH_ALERT';
  isMicActive?: boolean;
  highRiskCount?: number;
  sseConnected?: boolean;
  healthRefreshKey?: number;
  onOpenPhoneTap?: () => void;
  onSelectPreset?: (preset: DemoPresetCase) => void;
  onLoadPresetCase?: (preset: DemoPresetCase) => void;
  onNavigateIncidents?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  monitoringStatus,
  isMicActive = false,
  highRiskCount = 0,
  sseConnected = false,
  healthRefreshKey = 0,
  onOpenPhoneTap,
  onSelectPreset,
  onLoadPresetCase,
  onNavigateIncidents
}) => {
  const [timeStr, setTimeStr] = useState<string>('');
  const [showPresetMenu, setShowPresetMenu] = useState(false);
  const [engineHealth, setEngineHealth] = useState<{
    model1Ecapa: boolean;
    model2Rf: boolean;
    online: boolean;
  }>({ model1Ecapa: false, model2Rf: false, online: false });

  useEffect(() => {
    let active = true;
    const pollHealth = async () => {
      const h = await BackendApiClient.checkHealth();
      if (!active) return;
      if (h && h.models) {
        setEngineHealth({
          model1Ecapa: !!h.models.model1_ecapa,
          model2Rf: !!h.models.model2_rf,
          online: true
        });
      } else {
        setEngineHealth({ model1Ecapa: false, model2Rf: false, online: false });
      }
    };
    pollHealth();
    const id = window.setInterval(pollHealth, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [healthRefreshKey]);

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

        {/* Live Engine Telemetry Pills */}
        <div className="hidden lg:flex items-center gap-1.5">
          <div
            className={`flex items-center gap-1.5 px-2 py-1 brutalist-border text-[10px] font-mono font-black uppercase tracking-wider ${
              engineHealth.model1Ecapa
                ? 'bg-emerald-950/60 border-emerald-500/70 text-emerald-300'
                : 'bg-amber-950/40 border-amber-500/60 text-amber-300'
            }`}
            title={engineHealth.model1Ecapa ? 'ECAPA-TDNN loaded in RAM' : 'ECAPA-TDNN loading or offline'}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                engineHealth.model1Ecapa ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span>ECAPA-TDNN</span>
          </div>

          <div
            className={`flex items-center gap-1.5 px-2 py-1 brutalist-border text-[10px] font-mono font-black uppercase tracking-wider ${
              engineHealth.model2Rf
                ? 'bg-emerald-950/60 border-emerald-500/70 text-emerald-300'
                : 'bg-amber-950/40 border-amber-500/60 text-amber-300'
            }`}
            title={engineHealth.model2Rf ? 'Trained 400-Tree Random Forest active' : 'Model 2 RF untrained — heuristic fallback active'}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                engineHealth.model2Rf ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span>{engineHealth.model2Rf ? 'RF-400' : 'HEURISTIC'}</span>
          </div>

          <div className="flex items-center gap-1 px-2 py-1 brutalist-border bg-zinc-950 border-zinc-700 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-300">
            <Cpu className="w-3 h-3 text-[#38BDF8]" />
            <span>LOCAL CPU</span>
          </div>
        </div>
      </div>

      {/* Right: Actions & Clock */}
      <div className="flex items-center gap-3">
        {/* Phone Tap QR Button */}
        {onOpenPhoneTap && (
          <button
            onClick={onOpenPhoneTap}
            className="flex items-center gap-2 px-3 py-1.5 brutalist-border bg-[#0F172A] hover:bg-[#38BDF8] border-[#38BDF8]/70 text-white hover:text-[#04101C] transition-all text-xs font-black uppercase tracking-wider cursor-pointer"
            title="Open Mobile Phone-Tap QR Code & SSE Status"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                sseConnected
                  ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                  : 'bg-amber-400'
              }`}
            />
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Phone Tap</span>
          </button>
        )}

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
