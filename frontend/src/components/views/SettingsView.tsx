import React, { useState } from 'react';
import { Sliders, Save, Database, Shield, Server, CheckCircle2, RotateCcw } from 'lucide-react';
import { SystemSettings } from '../../types';

interface SettingsViewProps {
  settings: SystemSettings;
  onSaveSettings: (newSettings: SystemSettings) => void;
  onResetDatabase: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onResetDatabase
}) => {
  const [formData, setFormData] = useState<SystemSettings>(settings);
  const [isSaved, setIsSaved] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="border-b-2 border-zinc-800 pb-4">
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2 py-0.5 text-[9px] font-mono font-black uppercase tracking-[0.2em] bg-[#e0ff00] text-black">
            CALIBRATION & POLICY
          </span>
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
            SOC Engine Parameters
          </span>
        </div>
        <h2 className="text-2xl font-black uppercase italic tracking-tighter text-white flex items-center gap-2">
          <span>Engine</span>
          <span className="text-[#e0ff00]">Settings</span>
        </h2>
        <p className="text-xs text-zinc-400 font-medium mt-0.5">
          Calibrate detection thresholds, backend ML model interfaces, and privacy parameters.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Risk Thresholds Card */}
        <div className="bg-zinc-950 brutalist-border p-6">
          <div className="flex items-center gap-2 text-white font-black font-mono text-sm uppercase tracking-wider mb-4 pb-3 border-b-2 border-zinc-800">
            <Sliders className="w-4 h-4 text-[#e0ff00]" />
            <span>RISK ENGINE THRESHOLDS</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-mono">
            <div className="p-4 bg-zinc-900 brutalist-border">
              <label className="text-zinc-200 block font-black uppercase mb-1.5 text-xs">
                High Risk Alert Threshold: <span className="text-[#ff4d00]">{formData.highRiskThreshold}/100</span>
              </label>
              <input
                type="range"
                min="50"
                max="90"
                value={formData.highRiskThreshold}
                onChange={(e) =>
                  setFormData({ ...formData, highRiskThreshold: Number(e.target.value) })
                }
                className="w-full accent-[#ff4d00]"
              />
              <p className="text-xs text-zinc-400 mt-2 font-sans font-medium">
                Scores above this value immediately enforce Out-Of-Band verification and incident escalation.
              </p>
            </div>

            <div className="p-4 bg-zinc-900 brutalist-border">
              <label className="text-zinc-200 block font-black uppercase mb-1.5 text-xs">
                Medium Risk Advisory Threshold: <span className="text-[#e0ff00]">{formData.mediumRiskThreshold}/100</span>
              </label>
              <input
                type="range"
                min="25"
                max="60"
                value={formData.mediumRiskThreshold}
                onChange={(e) =>
                  setFormData({ ...formData, mediumRiskThreshold: Number(e.target.value) })
                }
                className="w-full accent-[#e0ff00]"
              />
              <p className="text-xs text-zinc-400 mt-2 font-sans font-medium">
                Scores above this value prompt secondary context-based identity challenge.
              </p>
            </div>
          </div>
        </div>

        {/* Backend ML Integration Interface */}
        <div className="bg-zinc-950 brutalist-border p-6">
          <div className="flex items-center gap-2 text-white font-black font-mono text-sm uppercase tracking-wider mb-4 pb-3 border-b-2 border-zinc-800">
            <Server className="w-4 h-4 text-[#e0ff00]" />
            <span>EXTERNAL PYTHON / FASTAPI ML BACKEND ENDPOINT</span>
          </div>

          <div className="space-y-4 text-xs font-mono">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="useExternal"
                checked={formData.useExternalModelApi}
                onChange={(e) =>
                  setFormData({ ...formData, useExternalModelApi: e.target.checked })
                }
                className="w-4 h-4 accent-[#e0ff00] bg-zinc-900 border-2 border-zinc-700"
              />
              <label htmlFor="useExternal" className="text-zinc-200 font-bold uppercase cursor-pointer">
                Route inference requests to external PyTorch deepfake detection endpoint
              </label>
            </div>

            <div>
              <label className="text-zinc-400 font-bold uppercase block mb-1">API Endpoint URL</label>
              <input
                type="text"
                placeholder="http://localhost:8000/api/analyze-audio"
                value={formData.externalApiEndpoint}
                onChange={(e) =>
                  setFormData({ ...formData, externalApiEndpoint: e.target.value })
                }
                disabled={!formData.useExternalModelApi}
                className="w-full bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-white disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:border-[#e0ff00]"
              />
              <p className="text-xs text-zinc-400 mt-1 font-sans font-medium">
                When disabled, the system executes client-side Web Audio DSP acoustic analysis.
              </p>
            </div>
          </div>
        </div>

        {/* Privacy & Audio Buffer Handling */}
        <div className="bg-zinc-950 brutalist-border p-6">
          <div className="flex items-center gap-2 text-white font-black font-mono text-sm uppercase tracking-wider mb-4 pb-3 border-b-2 border-zinc-800">
            <Shield className="w-4 h-4 text-[#e0ff00]" />
            <span>PRIVACY & SECURITY BUFFER POLICIES</span>
          </div>

          <div className="space-y-3 text-xs font-mono">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="autoPurge"
                checked={formData.autoPurgeAudioBuffers}
                onChange={(e) =>
                  setFormData({ ...formData, autoPurgeAudioBuffers: e.target.checked })
                }
                className="w-4 h-4 accent-[#e0ff00] bg-zinc-900 border-2 border-zinc-700"
              />
              <label htmlFor="autoPurge" className="text-zinc-200 font-bold uppercase cursor-pointer">
                Auto-purge raw PCM audio buffers from browser memory after feature extraction
              </label>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="noiseGating"
                checked={formData.noiseGatingEnabled}
                onChange={(e) =>
                  setFormData({ ...formData, noiseGatingEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#e0ff00] bg-zinc-900 border-2 border-zinc-700"
              />
              <label htmlFor="noiseGating" className="text-zinc-200 font-bold uppercase cursor-pointer">
                Enable silence trimming & RMS noise gating during preprocessing
              </label>
            </div>
          </div>
        </div>

        {/* Save & Reset Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t-2 border-zinc-800">
          <button
            type="button"
            onClick={() => {
              if (confirm('Reset incident database to default test cases?')) {
                onResetDatabase();
              }
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-zinc-950 hover:bg-zinc-900 text-zinc-300 brutalist-border text-xs font-mono font-bold uppercase transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-zinc-400" />
            <span>Reset Demo Incidents to Defaults</span>
          </button>

          <button
            type="submit"
            className="flex items-center gap-2 px-6 py-2.5 bg-[#e0ff00] hover:bg-white text-black font-black text-xs font-mono uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(224,255,0,0.3)] cursor-pointer"
          >
            {isSaved ? <CheckCircle2 className="w-4 h-4 stroke-[2.5]" /> : <Save className="w-4 h-4 stroke-[2.5]" />}
            <span>{isSaved ? 'SETTINGS SAVED' : 'SAVE CONFIGURATION'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
