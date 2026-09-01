import React from 'react';
import {
  X,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Clock,
  User,
  Cpu,
  Download,
  Printer,
  ChevronRight,
  Bookmark
} from 'lucide-react';
import { VoiceAnalysisRecord } from '../../types';
import { WaveformVisualizer } from '../audio/WaveformVisualizer';
import { MelSpectrogramVisualizer } from '../audio/MelSpectrogramVisualizer';
import { AcousticFeaturesPanel } from '../analysis/AcousticFeaturesPanel';

interface IncidentDetailsModalProps {
  incident: VoiceAnalysisRecord | null;
  onClose: () => void;
}

export const IncidentDetailsModal: React.FC<IncidentDetailsModalProps> = ({ incident, onClose }) => {
  if (!incident) return null;

  const isHigh = incident.riskResult.overallRisk === 'HIGH';
  const isMed = incident.riskResult.overallRisk === 'MEDIUM';

  const downloadJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(incident, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${incident.id}_forensic_report.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 overflow-y-auto">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-zinc-950 brutalist-border flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        {/* Header Bar */}
        <div className="p-6 border-b-2 border-zinc-800 flex items-center justify-between bg-zinc-950">
          <div className="flex items-center gap-4">
            <div
              className={`p-3 border-2 ${
                isHigh
                  ? 'bg-[#ff4d00] text-black border-[#ff4d00] shadow-[0_0_15px_rgba(255,77,0,0.4)]'
                  : isMed
                  ? 'bg-[#e0ff00] text-black border-[#e0ff00] shadow-[0_0_15px_rgba(224,255,0,0.4)]'
                  : 'bg-emerald-400 text-black border-emerald-400'
              }`}
            >
              {isHigh ? (
                <ShieldAlert className="w-6 h-6 stroke-[2.5]" />
              ) : isMed ? (
                <AlertTriangle className="w-6 h-6 stroke-[2.5]" />
              ) : (
                <ShieldCheck className="w-6 h-6 stroke-[2.5]" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-black uppercase italic tracking-tight text-white">
                  SOC Forensics: <span className="text-[#e0ff00]">{incident.id}</span>
                </h2>
                <span
                  className={`text-[10px] font-mono font-black px-2.5 py-1 uppercase ${
                    isHigh
                      ? 'bg-[#ff4d00] text-black'
                      : isMed
                      ? 'bg-[#e0ff00] text-black'
                      : 'bg-emerald-400 text-black'
                  }`}
                >
                  {incident.riskResult.overallRisk} RISK ({incident.riskResult.riskScore}/100)
                </span>
              </div>
              <p className="text-xs font-mono text-zinc-400 mt-1">
                Timestamp: {new Date(incident.timestamp).toLocaleString()} • Target: {incident.targetIdentityClaimed || 'Unspecified'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={downloadJSON}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 hover:bg-[#e0ff00] text-white hover:text-black border-2 border-zinc-700 text-xs font-mono font-black uppercase tracking-wider transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Export JSON</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 bg-zinc-900 hover:bg-[#ff4d00] text-zinc-400 hover:text-black border-2 border-zinc-700 transition-all cursor-pointer"
            >
              <X className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-zinc-950">
          {/* Executive Summary */}
          <div className="bg-zinc-900 brutalist-border p-4">
            <div className="text-[10px] font-mono font-black text-[#e0ff00] uppercase tracking-wider mb-1">
              Executive Incident Summary
            </div>
            <p className="text-xs text-zinc-200 leading-relaxed font-sans font-medium">
              {incident.riskResult.summaryExplanation}
            </p>
          </div>

          {/* Forensic Acoustic Evidence Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
            <div className="bg-zinc-900 p-4 brutalist-border">
              <div className="text-zinc-400 font-bold uppercase text-[10px]">Synthetic Voice Prob</div>
              <div className="text-2xl font-black text-[#ff4d00] mt-1">
                {incident.deepfakeResult.syntheticProbability}%
              </div>
              <div className="text-zinc-500 text-[10px] mt-0.5 uppercase font-bold">
                Confidence: {incident.deepfakeResult.confidence}%
              </div>
            </div>

            <div className="bg-zinc-900 p-4 brutalist-border">
              <div className="text-zinc-400 font-bold uppercase text-[10px]">Speaker Voiceprint Match</div>
              <div className="text-2xl font-black text-white mt-1">
                {incident.speakerResult.speakerMatchScore}%
              </div>
              <div className="text-zinc-500 text-[10px] mt-0.5 uppercase font-bold">
                Status: {incident.speakerResult.verificationStatus}
              </div>
            </div>

            <div className="bg-zinc-900 p-4 brutalist-border">
              <div className="text-zinc-400 font-bold uppercase text-[10px]">Acoustic Jitter & Formant</div>
              <div className="text-2xl font-black text-[#e0ff00] mt-1">
                {incident.features.spectralCentroid} Hz
              </div>
              <div className="text-zinc-500 text-[10px] mt-0.5 uppercase font-bold">
                F0: {incident.features.pitchF0.mean} Hz ({(incident.features.pitchF0.jitter * 100).toFixed(2)}% jitter)
              </div>
            </div>
          </div>

          {/* Visualizers */}
          <div className="space-y-4">
            <WaveformVisualizer
              waveform={incident.features.waveform}
              duration={incident.audioMetadata.duration}
            />
            <MelSpectrogramVisualizer
              melSpectrogram={incident.features.melSpectrogram}
              duration={incident.audioMetadata.duration}
              sampleRate={incident.audioMetadata.sampleRate}
            />
          </div>

          {/* Extracted Telemetry */}
          <AcousticFeaturesPanel features={incident.features} />

          {/* Explainable AI Key Factors */}
          <div className="bg-zinc-900 brutalist-border p-4">
            <div className="text-xs font-mono font-black uppercase text-white tracking-wider mb-3 pb-2 border-b border-zinc-800">
              Explainable Forensic Key Indicators
            </div>
            <div className="space-y-2">
              {incident.riskResult.explainableKeyFactors.map((factor, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-xs font-mono text-zinc-300 bg-zinc-950 p-2.5 border border-zinc-800"
                >
                  <ChevronRight className="w-4 h-4 text-[#e0ff00] flex-shrink-0 mt-0.5 stroke-[2.5]" />
                  <span>{factor}</span>
                </div>
              ))}
            </div>
          </div>

          {/* SOC Recommended Action */}
          <div className="bg-zinc-900 brutalist-border p-4">
            <div className="text-xs font-mono font-black uppercase text-[#e0ff00] tracking-wider mb-2">
              Enforced Security Action Protocol
            </div>
            <div className="text-sm font-black uppercase text-white mb-2">
              {incident.riskResult.recommendedAction.primaryAction}
            </div>
            <div className="space-y-1.5">
              {incident.riskResult.recommendedAction.detailedProtocol.map((step, idx) => (
                <div key={idx} className="text-xs text-zinc-400 font-sans pl-3 border-l-2 border-[#e0ff00] font-medium">
                  {step}
                </div>
              ))}
            </div>
          </div>

          {/* Incident Notes & Tags */}
          {incident.notes && (
            <div className="bg-zinc-900 p-4 brutalist-border text-xs font-mono">
              <span className="text-zinc-400 font-black uppercase text-[10px] block mb-1">Analyst Case Notes:</span>
              <p className="text-zinc-200 font-sans font-medium">{incident.notes}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t-2 border-zinc-800 bg-zinc-950 flex items-center justify-between text-xs font-mono text-zinc-400">
          <span className="font-bold uppercase text-[10px] tracking-wider">Security Operations Center • Voice Impersonation Defender</span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-zinc-900 hover:bg-[#e0ff00] text-white hover:text-black border border-zinc-700 font-black uppercase tracking-wider text-xs transition-all cursor-pointer"
          >
            Close Report
          </button>
        </div>
      </div>
    </div>
  );
};
