import React from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Activity,
  Radio,
  Clock,
  ArrowRight,
  TrendingUp,
  FileText,
  Layers,
  ChevronRight,
  Mic
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from 'recharts';
import { VoiceAnalysisRecord } from '../../types';

interface DashboardViewProps {
  incidents: VoiceAnalysisRecord[];
  onOpenAnalyzer: () => void;
  onOpenLiveDetection: () => void;
  onViewIncident: (incident: VoiceAnalysisRecord) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  incidents,
  onOpenAnalyzer,
  onOpenLiveDetection,
  onViewIncident
}) => {
  const totalAnalyses = incidents.length;
  const highRiskCount = incidents.filter((i) => i.riskResult.overallRisk === 'HIGH').length;
  const mediumRiskCount = incidents.filter((i) => i.riskResult.overallRisk === 'MEDIUM').length;
  const lowRiskCount = incidents.filter((i) => i.riskResult.overallRisk === 'LOW').length;
  const avgRiskScore =
    totalAnalyses > 0
      ? Math.round(incidents.reduce((sum, i) => sum + i.riskResult.riskScore, 0) / totalAnalyses)
      : 0;

  // Chart data from recent incidents
  const timelineData = incidents
    .slice(0, 8)
    .reverse()
    .map((inc) => ({
      name: new Date(inc.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      risk: inc.riskResult.riskScore,
      synthetic: inc.deepfakeResult.syntheticProbability,
      title: inc.audioMetadata.filename
    }));

  const riskDistribution = [
    { name: 'Low Risk (Benign)', count: lowRiskCount, color: '#e0ff00' },
    { name: 'Medium (Advisory)', count: mediumRiskCount, color: '#f59e0b' },
    { name: 'High Risk (Alert)', count: highRiskCount, color: '#ff4d00' }
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner: Real-Time Voice Security Hub with Artistic Flair */}
      <div className="bg-zinc-950 brutalist-border p-6 md:p-8 relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 text-[10px] font-mono font-black uppercase tracking-[0.2em] bg-[#e0ff00] text-black flex items-center gap-1.5 shadow-[0_0_10px_rgba(224,255,0,0.4)]">
                <span className="w-1.5 h-1.5 rounded-full bg-black animate-ping"></span>
                SOC ACTIVE MONITORING
              </span>
              <span className="text-[10px] font-mono font-bold tracking-widest text-zinc-500 uppercase">
                Acoustic Forensic Engine
              </span>
            </div>
            
            <h1 className="text-3xl lg:text-5xl font-black uppercase italic tracking-tighter text-white leading-none">
              VOICE IMPERSONATION <br />
              <span className="neon-text">DEFENSE HUB</span>
            </h1>

            <p className="text-zinc-400 text-xs md:text-sm max-w-2xl font-medium tracking-tight">
              Real-time deepfake acoustic classifier, multi-attribute biometric voiceprint verification, and automated out-of-band threat intervention protocols.
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
            <button
              onClick={onOpenAnalyzer}
              className="flex items-center gap-2 px-5 py-3 bg-[#e0ff00] hover:bg-white text-black font-black uppercase text-xs tracking-wider transition-all shadow-[0_0_15px_rgba(224,255,0,0.25)] cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>Analyze Audio File</span>
            </button>
            <button
              onClick={onOpenLiveDetection}
              className="flex items-center gap-2 px-5 py-3 bg-zinc-900 hover:bg-zinc-800 text-white font-black uppercase text-xs tracking-wider brutalist-border hover:border-[#e0ff00] transition-all cursor-pointer"
            >
              <Radio className="w-4 h-4 text-[#e0ff00]" />
              <span>Live Mic Monitor</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards Row - Artistic Flair Brutalist Blocks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 01 Total Analyses */}
        <div className="bg-zinc-950 brutalist-border p-5 flex flex-col justify-between group hover:border-[#e0ff00] transition-all">
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black font-mono text-[#e0ff00]">01</span>
            <div className="w-2.5 h-2.5 rounded-full bg-[#e0ff00] shadow-[0_0_8px_#e0ff00]"></div>
          </div>
          <div className="mt-4">
            <div className="text-[10px] font-bold font-mono uppercase tracking-[0.2em] text-zinc-500 mb-1">
              Total Scans
            </div>
            <div className="text-3xl font-black tracking-tight text-white">
              {totalAnalyses}
            </div>
            <div className="text-[10px] font-mono text-zinc-400 mt-1 uppercase">
              100% Telemetry Logged
            </div>
          </div>
        </div>

        {/* 02 Suspicious Flagged */}
        <div className="bg-zinc-950 brutalist-border p-5 flex flex-col justify-between group hover:border-amber-400 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black font-mono text-amber-400">02</span>
            <div className="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
          </div>
          <div className="mt-4">
            <div className="text-[10px] font-bold font-mono uppercase tracking-[0.2em] text-zinc-500 mb-1">
              Suspicious Flagged
            </div>
            <div className="text-3xl font-black tracking-tight text-amber-400">
              {mediumRiskCount + highRiskCount}
            </div>
            <div className="text-[10px] font-mono text-zinc-400 mt-1 uppercase">
              {mediumRiskCount} Advisory / {highRiskCount} Alert
            </div>
          </div>
        </div>

        {/* 03 High Risk Attacks */}
        <div className="bg-[#ff4d00] text-black brutalist-border p-5 flex flex-col justify-between shadow-[0_0_15px_rgba(255,77,0,0.2)]">
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black font-mono text-black">03</span>
            <AlertTriangle className="w-5 h-5 text-black" />
          </div>
          <div className="mt-4">
            <div className="text-[10px] font-black font-mono uppercase tracking-[0.2em] text-black/75 mb-1">
              Critical Attacks
            </div>
            <div className="text-3xl font-black tracking-tight text-black">
              {highRiskCount}
            </div>
            <div className="text-[10px] font-mono font-bold text-black/80 mt-1 uppercase">
              Intervention Enforced
            </div>
          </div>
        </div>

        {/* 04 Average Risk Score */}
        <div className="bg-zinc-950 brutalist-border p-5 flex flex-col justify-between group hover:border-zinc-500 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-3xl font-black font-mono text-zinc-400">04</span>
            <Activity className="w-4 h-4 text-zinc-500" />
          </div>
          <div className="mt-4">
            <div className="text-[10px] font-bold font-mono uppercase tracking-[0.2em] text-zinc-500 mb-1">
              Mean Risk Index
            </div>
            <div className="text-3xl font-black tracking-tight text-white">
              {avgRiskScore}<span className="text-sm font-mono text-zinc-500">/100</span>
            </div>
            <div className="text-[10px] font-mono text-zinc-400 mt-1 uppercase">
              Calibrated Benchmark
            </div>
          </div>
        </div>
      </div>

      {/* Main Charts Row with Brutalist Styling */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Risk Timeline Trend */}
        <div className="lg:col-span-2 bg-zinc-950 brutalist-border p-6">
          <div className="flex items-center justify-between mb-4 border-b-2 border-zinc-800 pb-3">
            <div className="flex items-center gap-2.5">
              <TrendingUp className="w-4 h-4 text-[#e0ff00]" />
              <h3 className="font-mono font-black text-xs uppercase tracking-wider text-white">
                THREAT & SYNTHETIC PROBABILITY EVOLUTION
              </h3>
            </div>
            <span className="text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest">
              Live Stream Feed
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRisk" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ff4d00" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#ff4d00" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorSynthetic" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e0ff00" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#e0ff00" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" stroke="#52525b" fontSize={10} tickLine={false} />
                <YAxis domain={[0, 100]} stroke="#52525b" fontSize={10} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0a0a0a',
                    borderColor: '#27272a',
                    borderRadius: '0px',
                    fontSize: '11px',
                    fontFamily: 'JetBrains Mono',
                    color: '#ffffff',
                    borderWidth: '2px'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="risk"
                  stroke="#ff4d00"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorRisk)"
                  name="Risk Score"
                />
                <Area
                  type="monotone"
                  dataKey="synthetic"
                  stroke="#e0ff00"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorSynthetic)"
                  name="Synthetic %"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-center gap-8 mt-3 text-xs font-mono font-bold uppercase tracking-wider text-zinc-400 border-t-2 border-zinc-800 pt-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-[#ff4d00]"></span>
              <span>Composite Threat Level</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-[#e0ff00]"></span>
              <span>Synthetic Voice Probability</span>
            </div>
          </div>
        </div>

        {/* Right Col: Threat Classification Distribution */}
        <div className="bg-zinc-950 brutalist-border p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 border-b-2 border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#e0ff00]" />
                <h3 className="font-mono font-black text-xs uppercase tracking-wider text-white">
                  SEVERITY DISTRIBUTION
                </h3>
              </div>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskDistribution} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <XAxis type="number" stroke="#52525b" fontSize={10} />
                  <YAxis type="category" dataKey="name" stroke="#a1a1aa" fontSize={10} width={115} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a0a0a',
                      borderColor: '#27272a',
                      borderWidth: '2px',
                      borderRadius: '0px',
                      fontSize: '11px',
                      fontFamily: 'JetBrains Mono'
                    }}
                  />
                  <Bar dataKey="count">
                    {riskDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-3.5 brutalist-border bg-zinc-900/60 mt-4 text-[11px] font-mono text-zinc-400">
            <div className="text-[#e0ff00] font-black uppercase tracking-wider mb-1">
              Active Defense Policy:
            </div>
            High-risk events trigger mandatory Out-Of-Band supervisor confirmation and financial transaction hold.
          </div>
        </div>
      </div>

      {/* Recent Incidents Table with Brutalist Precision */}
      <div className="bg-zinc-950 brutalist-border p-6">
        <div className="flex items-center justify-between mb-4 border-b-2 border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#e0ff00]" />
            <h3 className="font-mono font-black text-xs uppercase tracking-wider text-white">
              RECENT FORENSIC INCIDENTS
            </h3>
          </div>
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500">
            {incidents.length} Records Persisted
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b-2 border-zinc-800 text-zinc-400 uppercase text-[10px] tracking-wider">
                <th className="pb-3 pl-2 font-bold">INCIDENT ID</th>
                <th className="pb-3 font-bold">TIMESTAMP</th>
                <th className="pb-3 font-bold">AUDIO SAMPLE</th>
                <th className="pb-3 font-bold">CLAIMED IDENTITY</th>
                <th className="pb-3 font-bold">THREAT LEVEL</th>
                <th className="pb-3 font-bold">SYNTHETIC %</th>
                <th className="pb-3 font-bold">STATUS</th>
                <th className="pb-3 pr-2 text-right font-bold">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900 text-zinc-300">
              {incidents.slice(0, 5).map((inc) => {
                const isHigh = inc.riskResult.overallRisk === 'HIGH';
                const isMed = inc.riskResult.overallRisk === 'MEDIUM';

                return (
                  <tr key={inc.id} className="hover:bg-zinc-900/60 transition-all">
                    <td className="py-3 pl-2 font-black text-white">{inc.id}</td>
                    <td className="py-3 text-zinc-400">
                      {new Date(inc.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </td>
                    <td className="py-3 max-w-[180px] truncate text-zinc-200 font-sans font-medium">
                      {inc.audioMetadata.filename}
                    </td>
                    <td className="py-3 text-zinc-400">
                      {inc.targetIdentityClaimed || 'General Public'}
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                          isHigh
                            ? 'bg-[#ff4d00] text-black'
                            : isMed
                            ? 'bg-amber-400 text-black'
                            : 'bg-[#e0ff00] text-black'
                        }`}
                      >
                        {inc.riskResult.overallRisk} ({inc.riskResult.riskScore})
                      </span>
                    </td>
                    <td className="py-3 font-bold text-white">
                      {inc.deepfakeResult.syntheticProbability}%
                    </td>
                    <td className="py-3">
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 bg-zinc-900 text-zinc-400 brutalist-border">
                        {inc.status}
                      </span>
                    </td>
                    <td className="py-3 pr-2 text-right">
                      <button
                        onClick={() => onViewIncident(inc)}
                        className="inline-flex items-center gap-1 text-[#e0ff00] hover:text-white font-bold uppercase text-[10px] tracking-wider transition-all cursor-pointer"
                      >
                        <span>Audit</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
