import React from 'react';
import { AudioFeatures } from '../../types';
import { Activity, Gauge, Zap, Waves, Cpu, CheckCircle2, AlertTriangle } from 'lucide-react';

interface AcousticFeaturesPanelProps {
  features: AudioFeatures;
}

export const AcousticFeaturesPanel: React.FC<AcousticFeaturesPanelProps> = ({ features }) => {
  const cards = [
    {
      label: 'Spectral Centroid',
      value: `${features.spectralCentroid} Hz`,
      sub: 'Vocal tract balance',
      normal: '1200 - 2400 Hz',
      isAnomaly: features.spectralCentroid > 2700 || features.spectralCentroid < 900,
      icon: Gauge
    },
    {
      label: 'Spectral Bandwidth',
      value: `${features.spectralBandwidth} Hz`,
      sub: 'Formant dispersion',
      normal: '800 - 1800 Hz',
      isAnomaly: features.spectralBandwidth > 2200,
      icon: Waves
    },
    {
      label: 'Pitch (F0) & Jitter',
      value: features.pitchF0.isVoiced ? `${features.pitchF0.mean} Hz` : 'Unvoiced',
      sub: `Jitter: ${(features.pitchF0.jitter * 100).toFixed(2)}%`,
      normal: '0.8% - 3.5% jitter',
      isAnomaly: features.pitchF0.isVoiced && (features.pitchF0.jitter < 0.005 || features.pitchF0.jitter > 0.045),
      icon: Activity
    },
    {
      label: 'Zero-Crossing Rate (ZCR)',
      value: `${(features.zeroCrossingRate * 100).toFixed(1)}%`,
      sub: 'Phoneme transitions',
      normal: '4.0% - 14.0%',
      isAnomaly: features.zeroCrossingRate > 0.16 || features.zeroCrossingRate < 0.02,
      icon: Zap
    },
    {
      label: 'Phase Coherence',
      value: `${features.phaseConsistencyScore}/100`,
      sub: 'Vocoder phase check',
      normal: '> 70 coherence',
      isAnomaly: features.phaseConsistencyScore < 60,
      icon: Cpu
    },
    {
      label: 'Spectral Flatness',
      value: `${features.spectralFlatness}`,
      sub: 'Wiener tonality',
      normal: '0.04 - 0.35',
      isAnomaly: features.spectralFlatness < 0.02 || features.spectralFlatness > 0.45,
      icon: Activity
    }
  ];

  return (
    <div className="bg-zinc-950 brutalist-border p-5">
      <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
        <div className="flex items-center gap-2 text-xs font-mono font-black text-white uppercase tracking-wider">
          <Cpu className="w-4 h-4 text-[#e0ff00]" />
          <span>STAGE 02 // EXTRACTED ACOUSTIC DSP TELEMETRY</span>
        </div>
        <span className="text-[10px] font-mono font-black uppercase text-zinc-400">
          16kHz Resampled Frame
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <div
              key={i}
              className={`p-3 brutalist-border transition-all ${
                c.isAnomaly
                  ? 'bg-zinc-900 border-[#ff4d00] text-white shadow-[0_0_10px_rgba(255,77,0,0.15)]'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-200'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono font-black uppercase mb-1 text-zinc-400">
                <span className="truncate">{c.label}</span>
                <Icon className={`w-3.5 h-3.5 ${c.isAnomaly ? 'text-[#ff4d00]' : 'text-zinc-500'}`} />
              </div>
              <div className="font-mono font-black text-sm text-white">{c.value}</div>
              <div className="text-[10px] text-zinc-400 truncate mt-0.5 font-medium">{c.sub}</div>
              <div className="mt-2.5 pt-1.5 border-t border-zinc-800 flex items-center justify-between text-[9px] font-mono font-black uppercase">
                <span className="text-zinc-500">{c.normal}</span>
                {c.isAnomaly ? (
                  <span className="text-[#ff4d00] flex items-center gap-0.5">
                    <AlertTriangle className="w-2.5 h-2.5" /> FLAG
                  </span>
                ) : (
                  <span className="text-emerald-400 flex items-center gap-0.5">
                    <CheckCircle2 className="w-2.5 h-2.5" /> NOMINAL
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
