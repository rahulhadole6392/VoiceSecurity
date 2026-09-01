import React from 'react';
import { RiskAssessmentResult, DetectionIndicator } from '../../types';
import {
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileText,
  CheckCircle,
  AlertCircle,
  ChevronRight
} from 'lucide-react';

interface ExplainableAISecurityCardProps {
  result: RiskAssessmentResult;
  indicators: DetectionIndicator[];
}

export const ExplainableAISecurityCard: React.FC<ExplainableAISecurityCardProps> = ({
  result,
  indicators
}) => {
  const { recommendedAction } = result;
  const isHigh = result.overallRisk === 'HIGH';
  const isMed = result.overallRisk === 'MEDIUM';

  const actionBg = isHigh
    ? 'bg-zinc-900 border-[#ff4d00] text-white shadow-[0_0_15px_rgba(255,77,0,0.2)]'
    : isMed
    ? 'bg-zinc-900 border-[#e0ff00] text-white shadow-[0_0_15px_rgba(224,255,0,0.2)]'
    : 'bg-zinc-900 border-emerald-500/40 text-emerald-200';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left Box: Explainable AI Forensic Breakdown */}
      <div className="bg-zinc-950 brutalist-border p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#e0ff00]" />
              <h3 className="font-mono font-black text-xs text-white uppercase tracking-wider">
                EXPLAINABLE AI // AUDIT TELEMETRY
              </h3>
            </div>
            <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 bg-zinc-900 text-zinc-300 border border-zinc-700">
              AUDIT TRAIL
            </span>
          </div>

          <div className="space-y-3 mb-4">
            {indicators.map((ind) => (
              <div
                key={ind.id}
                className={`p-3.5 brutalist-border text-xs font-mono transition-all ${
                  ind.detected
                    ? ind.severity === 'high'
                      ? 'bg-zinc-900 border-[#ff4d00] text-zinc-200 shadow-[0_0_10px_rgba(255,77,0,0.15)]'
                      : 'bg-zinc-900 border-[#e0ff00] text-zinc-200 shadow-[0_0_10px_rgba(224,255,0,0.15)]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    {ind.detected ? (
                      <AlertTriangle
                        className={`w-4 h-4 ${
                          ind.severity === 'high' ? 'text-[#ff4d00]' : 'text-[#e0ff00]'
                        }`}
                      />
                    ) : (
                      <CheckCircle className="w-4 h-4 text-emerald-400" />
                    )}
                    <span className="font-black text-white uppercase text-xs">{ind.name}</span>
                  </div>
                  <span
                    className={`text-[9px] px-2 py-0.5 font-black uppercase ${
                      ind.detected
                        ? ind.severity === 'high'
                          ? 'bg-[#ff4d00] text-black'
                          : 'bg-[#e0ff00] text-black'
                        : 'bg-emerald-400 text-black'
                    }`}
                  >
                    {ind.detected ? `${ind.severity} Severity` : 'Nominal'}
                  </span>
                </div>
                <p className="text-xs text-zinc-300 font-sans leading-normal font-medium mt-1">
                  {ind.description}
                </p>
                <div className="mt-2.5 pt-2 border-t border-zinc-800 flex items-center justify-between text-[10px] text-zinc-400">
                  <span>Measured: <strong className="text-white font-mono">{ind.metricValue}</strong></span>
                  <span>Baseline: {ind.normalThreshold}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Ethical / Cyber Notice */}
        <div className="p-3.5 bg-zinc-900 border-2 border-zinc-800 text-xs font-mono text-zinc-400 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#e0ff00] flex-shrink-0 mt-0.5" />
          <span>
            <strong className="text-white">Cybersecurity Notice:</strong> Acoustic risk metrics are statistical indicators. High-risk requests must be verified via independent out-of-band communication protocols.
          </span>
        </div>
      </div>

      {/* Right Box: SOC Incident Response & Security Protocol */}
      <div className="bg-zinc-950 brutalist-border p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#e0ff00]" />
              <h3 className="font-mono font-black text-xs text-white uppercase tracking-wider">
                RECOMMENDED MITIGATION PROTOCOL
              </h3>
            </div>
            <span
              className={`text-[9px] font-mono font-black px-2 py-0.5 uppercase ${
                isHigh
                  ? 'bg-[#ff4d00] text-black'
                  : isMed
                  ? 'bg-[#e0ff00] text-black'
                  : 'bg-emerald-400 text-black'
              }`}
            >
              LEVEL: {recommendedAction.level}
            </span>
          </div>

          {/* Primary Directive Banner */}
          <div className={`p-4 brutalist-border ${actionBg} mb-4`}>
            <div className="text-[10px] font-mono uppercase font-black tracking-widest mb-1.5 flex items-center gap-2">
              {isHigh ? <ShieldAlert className="w-4 h-4 text-[#ff4d00]" /> : <ShieldCheck className="w-4 h-4 text-emerald-400" />}
              <span className="text-zinc-300">PRIMARY DEFENSE DIRECTIVE</span>
            </div>
            <div className="text-sm font-black uppercase text-white leading-snug">
              {recommendedAction.primaryAction}
            </div>

            {recommendedAction.urgentWarning && (
              <div className="mt-2.5 pt-2 border-t border-zinc-800 text-xs font-mono font-bold text-[#ff4d00]">
                {recommendedAction.urgentWarning}
              </div>
            )}
          </div>

          {/* Step-by-Step Response Protocol */}
          <div className="space-y-2 mb-4">
            <div className="text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400">
              Standard Operating Procedure (SOP) Checklist
            </div>
            {recommendedAction.detailedProtocol.map((step, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 p-3 bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 font-sans font-medium"
              >
                <ChevronRight className="w-4 h-4 text-[#e0ff00] flex-shrink-0 mt-0.5 stroke-[2.5]" />
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>

        {/* SOC Action Simulator */}
        <div className="pt-3 border-t-2 border-zinc-800 flex items-center justify-between text-xs font-mono">
          <span className="text-zinc-400 uppercase font-bold text-[11px]">SOC Response Engine:</span>
          <span className="text-[#e0ff00] font-black uppercase">Automated Playbook Triggered</span>
        </div>
      </div>
    </div>
  );
};
