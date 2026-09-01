import React from 'react';
import {
  Shield,
  Zap,
  Activity,
  Layers,
  AlertTriangle,
  Lock,
  Cpu,
  ArrowRight,
  Code2,
  FileCode2,
  CheckCircle2
} from 'lucide-react';

export const AboutView: React.FC = () => {
  return (
    <div className="space-y-8 max-w-5xl">
      {/* Hero Title */}
      <div className="bg-zinc-950 brutalist-border p-8 relative overflow-hidden">
        <div className="flex items-center gap-2 mb-3">
          <span className="px-2.5 py-1 text-[10px] font-mono font-black uppercase tracking-[0.2em] bg-[#e0ff00] text-black">
            COLLEGE CYBERSECURITY PROJECT PROTOTYPE
          </span>
          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
            DEFENSE IN DEPTH
          </span>
        </div>
        <h1 className="text-2xl lg:text-4xl font-black uppercase italic tracking-tighter text-white leading-tight">
          AI-Powered Real-Time Detection & Prevention of Voice Cloning Impersonation Attacks
        </h1>
        <div className="text-[#e0ff00] font-mono font-black text-xs uppercase tracking-wider mt-2">
          Project: Voice Impersonation Defender (VID) // Architectural Specification
        </div>
        <p className="text-zinc-300 text-sm mt-4 font-sans leading-relaxed font-medium">
          A realistic cybersecurity demonstration prototype engineered to analyze speech recordings or live microphone streams, detect neural vocoder artifacts and synthetic voice generation, assess multi-signal risk, and guide SOC personnel through actionable mitigation playbooks.
        </p>
      </div>

      {/* Core Workflow: Detect -> Analyze -> Assess Risk -> Verify -> Prevent */}
      <div className="bg-zinc-950 brutalist-border p-6">
        <div className="flex items-center gap-2 mb-4 pb-3 border-b-2 border-zinc-800">
          <Activity className="w-5 h-5 text-[#e0ff00]" />
          <h2 className="text-sm font-mono font-black text-white uppercase tracking-wider">
            CORE DEFENSE PIPELINE: &quot;DETECT → ANALYZE → ASSESS RISK → VERIFY → PREVENT&quot;
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-mono">
          <div className="p-4 bg-zinc-900 brutalist-border text-zinc-300">
            <div className="text-[#e0ff00] font-black uppercase mb-1">01. INGEST & PREPROCESS</div>
            <p className="text-xs text-zinc-400 font-sans font-medium">
              Resample to 16kHz, mono conversion, silence trimming, peak normalization.
            </p>
          </div>

          <div className="p-4 bg-zinc-900 brutalist-border text-zinc-300">
            <div className="text-[#e0ff00] font-black uppercase mb-1">02. DSP TELEMETRY</div>
            <p className="text-xs text-zinc-400 font-sans font-medium">
              STFT Mel-spectrogram, pitch F0 jitter, spectral centroid, ZCR, Wiener entropy.
            </p>
          </div>

          <div className="p-4 bg-zinc-900 brutalist-border text-zinc-300">
            <div className="text-[#e0ff00] font-black uppercase mb-1">03. SYNTHETIC CLASSIFIER</div>
            <p className="text-xs text-zinc-400 font-sans font-medium">
              Neural vocoder phase coherence and unnatural pitch contour artifact scoring.
            </p>
          </div>

          <div className="p-4 bg-zinc-900 brutalist-border text-zinc-300">
            <div className="text-[#e0ff00] font-black uppercase mb-1">04. SPEAKER VERIFICATION</div>
            <p className="text-xs text-zinc-400 font-sans font-medium">
              Acoustic voiceprint similarity comparison against enrolled personnel reference.
            </p>
          </div>

          <div className="p-4 bg-zinc-900 brutalist-border text-zinc-300">
            <div className="text-[#ff4d00] font-black uppercase mb-1">05. RISK & MITIGATION</div>
            <p className="text-xs text-zinc-400 font-sans font-medium">
              Multi-factor risk engine and automated out-of-band mitigation SOP execution.
            </p>
          </div>
        </div>
      </div>

      {/* Cyber Threat Background */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-zinc-950 brutalist-border p-6 space-y-3">
          <div className="flex items-center gap-2 text-white font-black uppercase text-base border-b-2 border-zinc-800 pb-2">
            <AlertTriangle className="w-5 h-5 text-[#ff4d00]" />
            <span>The Threat: Voice Cloning & Vishing</span>
          </div>
          <p className="text-xs text-zinc-300 font-sans leading-relaxed font-medium">
            Modern generative AI models (such as diffusion TTS and zero-shot voice conversion) require as few as 3 seconds of reference audio to synthesize an authentic-sounding clone of an executive, employee, or loved one.
          </p>
          <ul className="text-xs text-zinc-400 space-y-2 font-sans pl-4 list-disc font-medium">
            <li><strong className="text-white">CEO Fraud / Wire Scams:</strong> Impersonating executives to authorize fraudulent wire transfers.</li>
            <li><strong className="text-white">IT Helpdesk MFA Bypass:</strong> Convincing support reps to reset MFA or register unauthorized authentication devices.</li>
            <li><strong className="text-white">Family Emergency Vishing:</strong> Impersonating family members in distress to extort urgent payments.</li>
          </ul>
        </div>

        <div className="bg-zinc-950 brutalist-border p-6 space-y-3">
          <div className="flex items-center gap-2 text-white font-black uppercase text-base border-b-2 border-zinc-800 pb-2">
            <Shield className="w-5 h-5 text-[#e0ff00]" />
            <span>Defense Architecture & Explainability</span>
          </div>
          <p className="text-xs text-zinc-300 font-sans leading-relaxed font-medium">
            Unlike opaque &quot;black box&quot; tools that simply label an audio sample as fake, this system provides <strong>Explainable AI (XAI)</strong> forensics detailing exact acoustic discrepancies:
          </p>
          <ul className="text-xs text-zinc-400 space-y-2 font-sans pl-4 list-disc font-medium">
            <li><strong className="text-white">Micro-Prosody Jitter:</strong> Detects unnatural robotic pitch stability without glottal variance.</li>
            <li><strong className="text-white">Vocoder Phase Inconsistency:</strong> Detects mathematical artifacts left by HiFi-GAN / WaveGrad neural vocoders.</li>
            <li><strong className="text-white">Spectral Roll-off Discontinuities:</strong> Identifies band-limited synthesis artifacts in high frequencies.</li>
          </ul>
        </div>
      </div>

      {/* Model Pluggability Guide */}
      <div className="bg-zinc-950 brutalist-border p-6">
        <div className="flex items-center gap-2 mb-3 pb-3 border-b-2 border-zinc-800">
          <Code2 className="w-5 h-5 text-[#e0ff00]" />
          <h3 className="text-sm font-mono font-black text-white uppercase tracking-wider">
            FUTURE ML MODEL INTEGRATION ARCHITECTURE
          </h3>
        </div>
        <p className="text-xs text-zinc-300 font-sans mb-4 leading-relaxed font-medium">
          The codebase is architected with a decoupled model interface contract. A real trained PyTorch (AASIST / RawNet3 / WavLM) or FastAPI backend can be integrated by simply supplying the standard JSON payload contract:
        </p>

        <div className="bg-zinc-900 p-4 border-2 border-zinc-800 font-mono text-[11px] text-[#e0ff00] overflow-x-auto">
          <pre>{`// Input: Audio PCM Waveform / Features
POST /api/analyze-deepfake
{
  "sample_rate": 16000,
  "audio_bytes": "...", // base64 or multipart
  "duration": 4.5
}

// Output Standard JSON Contract (Expected by UI):
{
  "synthetic_probability": 88,
  "authenticity_score": 12,
  "confidence": 89,
  "indicators": [
    {
      "id": "ind-vocoder-phase",
      "name": "Neural Vocoder Phase Artifacts",
      "detected": true,
      "severity": "high",
      "metric_value": "41/100 coherence"
    }
  ]
}`}</pre>
        </div>
      </div>

      {/* Key Limitations & Disclaimers */}
      <div className="bg-zinc-950 brutalist-border p-6 space-y-3">
        <div className="flex items-center gap-2 text-white font-black uppercase text-base border-b-2 border-zinc-800 pb-2">
          <Lock className="w-5 h-5 text-[#ff4d00]" />
          <span>Important Security Limitations & Ethics</span>
        </div>
        <p className="text-xs text-zinc-300 font-sans leading-relaxed font-medium">
          In adherence to cybersecurity ethics and defense-in-depth principles:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono text-zinc-400">
          <div className="p-4 bg-zinc-900 brutalist-border">
            <strong className="text-white block mb-1 uppercase font-black">1. Detection is Not Infallible Proof</strong>
            AI detection tools can produce false positives on degraded cellular lines and false negatives on advanced zero-shot models.
          </div>
          <div className="p-4 bg-zinc-900 brutalist-border">
            <strong className="text-white block mb-1 uppercase font-black">2. Out-of-Band Verification is Mandatory</strong>
            High-value actions (wire transfers, credential changes) must never rely on biometric voice authentication alone.
          </div>
        </div>
      </div>
    </div>
  );
};
