import React from 'react';
import { RiskAssessmentResult } from '../../types';
import { ShieldAlert, ShieldCheck, AlertTriangle, Scale, ArrowRight } from 'lucide-react';

interface RiskAssessmentCardProps {
  result: RiskAssessmentResult;
}

export const RiskAssessmentCard: React.FC<RiskAssessmentCardProps> = ({ result }) => {
  const isHigh = result.overallRisk === 'HIGH';
  const isMed = result.overallRisk === 'MEDIUM';

  const badgeConfig = isHigh
    ? {
        bg: 'bg-[#ff4d00] text-black border-[#ff4d00]',
        bar: 'bg-[#ff4d00]',
        border: 'border-[#ff4d00]',
        title: 'HIGH RISK ALERT // MALICIOUS CLONE',
        icon: ShieldAlert,
        glow: 'shadow-[0_0_20px_rgba(255,77,0,0.25)]'
      }
    : isMed
    ? {
        bg: 'bg-[#e0ff00] text-black border-[#e0ff00]',
        bar: 'bg-[#e0ff00]',
        border: 'border-[#e0ff00]',
        title: 'MEDIUM RISK ADVISORY // SUSPICIOUS',
        icon: AlertTriangle,
        glow: 'shadow-[0_0_20px_rgba(224,255,0,0.2)]'
      }
    : {
        bg: 'bg-emerald-400 text-black border-emerald-400',
        bar: 'bg-emerald-400',
        border: 'border-emerald-500/40',
        title: 'LOW RISK // AUTHENTIC BIOMETRIC',
        icon: ShieldCheck,
        glow: ''
      };

  const Icon = badgeConfig.icon;

  return (
    <div className={`bg-zinc-950 brutalist-border ${badgeConfig.border} p-6 ${badgeConfig.glow}`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b-2 border-zinc-800">
        <div className="flex items-center gap-3">
          <div className={`p-3 brutalist-border ${badgeConfig.bg}`}>
            <Icon className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <div className="text-[10px] font-mono font-black uppercase tracking-[0.2em] text-zinc-400">
              STAGE 05 // COMPOSITE THREAT ASSESSMENT
            </div>
            <h2 className="text-2xl font-black uppercase italic tracking-tighter text-white flex items-center gap-2.5">
              <span>{badgeConfig.title}</span>
              <span className="text-xs font-mono font-black uppercase px-2 py-0.5 bg-zinc-900 border border-zinc-700 text-[#e0ff00]">
                SCORE: {result.riskScore}/100
              </span>
            </h2>
          </div>
        </div>

        {/* Breakdown Equation */}
        <div className="bg-zinc-900 brutalist-border px-4 py-2.5 flex items-center gap-4 text-xs font-mono">
          <div className="flex items-center gap-1.5 text-zinc-400 font-bold uppercase">
            <Scale className="w-3.5 h-3.5 text-[#e0ff00]" />
            <span>FUSION MODEL:</span>
          </div>
          <div className="flex items-center gap-3 text-zinc-300 font-bold">
            <span>SYNTH: <strong className="text-[#ff4d00]">{result.calculationBreakdown.syntheticWeight}pt</strong> (55%)</span>
            <span className="text-zinc-600">+</span>
            <span>MISMATCH: <strong className="text-[#e0ff00]">{result.calculationBreakdown.speakerMismatchWeight}pt</strong> (25%)</span>
            <span className="text-zinc-600">+</span>
            <span>ANOMALIES: <strong className="text-white">{result.calculationBreakdown.anomalyWeight}pt</strong> (20%)</span>
          </div>
        </div>
      </div>

      {/* Summary Narrative */}
      <div className="mt-4 text-sm text-zinc-200 leading-relaxed font-sans font-medium">
        {result.summaryExplanation}
      </div>

      {/* Risk Level Bar */}
      <div className="mt-4">
        <div className="flex justify-between text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400 mb-1.5">
          <span>0 (Authentic)</span>
          <span>40 (Medium Threshold)</span>
          <span>70 (High Alert Threshold)</span>
          <span>100 (Synthetic Clone)</span>
        </div>
        <div className="h-3.5 w-full bg-zinc-900 overflow-hidden p-0.5 border-2 border-zinc-800">
          <div
            className={`h-full transition-all duration-700 ${badgeConfig.bar}`}
            style={{ width: `${result.riskScore}%` }}
          />
        </div>
      </div>
    </div>
  );
};
