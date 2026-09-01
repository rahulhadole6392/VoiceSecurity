import React from 'react';
import { DeepfakeDetectionResult } from '../../types';
import { ShieldCheck, ShieldAlert, Cpu, AlertCircle, Sparkles } from 'lucide-react';

interface DeepfakeDetectionCardProps {
  result: DeepfakeDetectionResult;
}

export const DeepfakeDetectionCard: React.FC<DeepfakeDetectionCardProps> = ({ result }) => {
  const isHighProb = result.syntheticProbability >= 65;
  const isMedProb = result.syntheticProbability >= 35 && result.syntheticProbability < 65;

  const colorClass = isHighProb
    ? 'text-[#ff4d00] border-[#ff4d00] bg-zinc-900 shadow-[0_0_15px_rgba(255,77,0,0.2)]'
    : isMedProb
    ? 'text-[#e0ff00] border-[#e0ff00] bg-zinc-900 shadow-[0_0_15px_rgba(224,255,0,0.2)]'
    : 'text-emerald-400 border-emerald-400 bg-zinc-900';

  return (
    <div className="bg-zinc-950 brutalist-border p-6 flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#e0ff00]" />
            <h3 className="font-black font-mono text-xs uppercase tracking-wider text-white">
              STAGE 03 // DEEPFAKE SYNTHETIC CLASSIFIER
            </h3>
          </div>
          <span className="px-2 py-0.5 text-[9px] font-mono font-black uppercase bg-zinc-900 text-zinc-300 border border-zinc-700">
            {result.mode === 'DEMO_PRESET' ? 'DEMO DATA' : 'DSP PROTOTYPE'}
          </span>
        </div>

        {/* Probability Gauge Box */}
        <div className={`p-4 brutalist-border ${colorClass} mb-4`}>
          <div className="flex items-end justify-between mb-2">
            <div>
              <span className="text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400">
                Synthetic Probability
              </span>
              <div className="text-4xl font-black font-mono tracking-tight text-white">
                {result.syntheticProbability}%
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-mono font-bold uppercase text-zinc-400">Authenticity Score</span>
              <div className="text-xl font-mono font-black text-white">
                {result.authenticityScore}%
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-3 w-full bg-zinc-950 overflow-hidden p-0.5 border border-zinc-800">
            <div
              className={`h-full transition-all duration-500 ${
                isHighProb ? 'bg-[#ff4d00]' : isMedProb ? 'bg-[#e0ff00]' : 'bg-emerald-400'
              }`}
              style={{ width: `${result.syntheticProbability}%` }}
            />
          </div>

          <div className="flex justify-between items-center mt-2.5 text-[10px] font-mono font-bold uppercase text-zinc-400">
            <span>Confidence: {result.confidence}%</span>
            <span>Inference: {result.modelInfo.inferenceTimeMs}ms</span>
          </div>
        </div>

        {/* Anomaly Flags List */}
        <div className="space-y-2 mb-3">
          <div className="text-[10px] font-mono font-black text-zinc-400 uppercase tracking-widest">
            Detected Neural Artifacts ({result.anomalyFlags.length})
          </div>
          {result.anomalyFlags.length > 0 ? (
            result.anomalyFlags.map((flag, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2.5 text-xs bg-zinc-900 border border-zinc-800 p-2.5 text-zinc-200 font-mono"
              >
                <ShieldAlert className="w-4 h-4 text-[#ff4d00] flex-shrink-0 mt-0.5" />
                <span className="leading-tight font-medium">{flag}</span>
              </div>
            ))
          ) : (
            <div className="flex items-center gap-2 text-xs bg-zinc-900 border border-zinc-800 p-2.5 text-emerald-400 font-mono font-bold uppercase">
              <ShieldCheck className="w-4 h-4 flex-shrink-0" />
              <span>No synthetic neural vocoder anomalies detected</span>
            </div>
          )}
        </div>
      </div>

      {/* Model Transparency Disclaimer */}
      <div className="mt-3 pt-3 border-t border-zinc-800 text-[10px] font-mono text-zinc-400 flex items-start gap-2">
        <AlertCircle className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0 mt-0.5" />
        <span>{result.modelInfo.disclaimer}</span>
      </div>
    </div>
  );
};
