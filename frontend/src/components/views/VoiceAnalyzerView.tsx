import React, { useState, useRef, useEffect } from 'react';
import {
  UploadCloud,
  Mic,
  Square,
  Play,
  Pause,
  Trash2,
  Cpu,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileAudio,
  BookmarkPlus,
  Radio,
  RefreshCw,
  Sliders
} from 'lucide-react';
import {
  AudioMetadata,
  AudioFeatures,
  DeepfakeDetectionResult,
  SpeakerVerificationResult,
  RiskAssessmentResult,
  VoiceAnalysisRecord,
  EnrolledSpeaker
} from '../../types';
import { AudioPreprocessor } from '../../services/audioPreprocessor';
import { FeatureExtractor } from '../../services/featureExtractor';
import { DeepfakeDetector } from '../../services/deepfakeDetector';
import { SpeakerVerificationService } from '../../services/speakerVerification';
import { RiskEngine } from '../../services/riskEngine';
import { DEMO_PRESET_CASES, DemoPresetCase, generateSyntheticAudioBuffer } from '../../services/demoPresets';
import { BackendApiClient } from '../../services/apiClient';
import { audioBufferToWavBlob } from '../../services/wavEncoder';
import { WaveformVisualizer } from '../audio/WaveformVisualizer';
import { MelSpectrogramVisualizer } from '../audio/MelSpectrogramVisualizer';
import { AcousticFeaturesPanel } from '../analysis/AcousticFeaturesPanel';
import { DeepfakeDetectionCard } from '../analysis/DeepfakeDetectionCard';
import { SpeakerVerificationCard } from '../analysis/SpeakerVerificationCard';
import { RiskAssessmentCard } from '../analysis/RiskAssessmentCard';
import { ExplainableAISecurityCard } from '../analysis/ExplainableAISecurityCard';

interface VoiceAnalyzerViewProps {
  onSaveIncident: (record: VoiceAnalysisRecord) => void;
  enrolledSpeakers: EnrolledSpeaker[];
  initialPreset?: DemoPresetCase | null;
  onClearInitialPreset?: () => void;
  externalRecord?: VoiceAnalysisRecord | null;
  onClearExternalRecord?: () => void;
}

type OrgPolicy = 'bank' | 'enterprise' | 'consumer';

const ORG_POLICY_OPTIONS: { id: OrgPolicy; label: string }[] = [
  { id: 'bank', label: 'Bank / Wire Desk' },
  { id: 'enterprise', label: 'Enterprise CFO' },
  { id: 'consumer', label: 'Consumer Shield' }
];

const CONTEXT_FLAG_OPTIONS: { id: string; label: string }[] = [
  { id: 'unknown_caller', label: 'Unknown Caller' },
  { id: 'urgent_money_otp', label: 'Urgent Money / OTP' },
  { id: 'odd_hour', label: 'Odd-Hour / High-Value' }
];

export const VoiceAnalyzerView: React.FC<VoiceAnalyzerViewProps> = ({
  onSaveIncident,
  enrolledSpeakers,
  initialPreset,
  onClearInitialPreset,
  externalRecord,
  onClearExternalRecord
}) => {
  // File & Recording States
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [audioMetadata, setAudioMetadata] = useState<AudioMetadata | null>(null);
  
  // Microphone Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordDuration, setRecordDuration] = useState(0);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<number | null>(null);

  // Analysis Pipeline States
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState<string>('');
  const [features, setFeatures] = useState<AudioFeatures | null>(null);
  const [deepfakeResult, setDeepfakeResult] = useState<DeepfakeDetectionResult | null>(null);
  const [speakerResult, setSpeakerResult] = useState<SpeakerVerificationResult | null>(null);
  const [riskResult, setRiskResult] = useState<RiskAssessmentResult | null>(null);
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(
    enrolledSpeakers[0]?.id || 'spk-ceo-01'
  );

  // Demo Preset Flag & Org/Context Controls
  const [activePreset, setActivePreset] = useState<DemoPresetCase | null>(null);
  const [orgProfile, setOrgProfile] = useState<OrgPolicy>('enterprise');
  const [contextFlags, setContextFlags] = useState<string[]>([]);
  const [lastResultIsDemo, setLastResultIsDemo] = useState<boolean>(true);
  const [isSaved, setIsSaved] = useState(false);
  const [customNotes, setCustomNotes] = useState('');
  const [claimedIdentity, setClaimedIdentity] = useState('David Sterling (CEO)');

  const toggleContextFlag = (flagId: string) => {
    setContextFlags((prev) =>
      prev.includes(flagId) ? prev.filter((f) => f !== flagId) : [...prev, flagId]
    );
  };

  // Drag & Drop Highlight
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Handle Preset Load from parent
  useEffect(() => {
    if (initialPreset) {
      loadPresetCase(initialPreset);
      if (onClearInitialPreset) onClearInitialPreset();
    }
  }, [initialPreset]);

  // Handle Live Phone-Tap record inspection pushed via SSE
  useEffect(() => {
    if (externalRecord) {
      setActivePreset(null);
      setAudioBuffer(null);
      setAudioFile(null);
      setAudioMetadata(externalRecord.audioMetadata);
      setFeatures(externalRecord.features);
      setDeepfakeResult(externalRecord.deepfakeResult);
      setSpeakerResult(externalRecord.speakerResult);
      setRiskResult(externalRecord.riskResult);
      setClaimedIdentity(externalRecord.targetIdentityClaimed || 'Unclaimed');
      setLastResultIsDemo(!!externalRecord.isDemoData);
      setIsSaved(true);
      if (onClearExternalRecord) onClearExternalRecord();
    }
  }, [externalRecord]);

  // Clean up recording on unmount
  useEffect(() => {
    return () => {
      stopRecordingCleanup();
    };
  }, []);

  const stopRecordingCleanup = () => {
    if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
    }
  };

  /**
   * Handle Audio File Upload
   */
  const handleFileUpload = async (file: File) => {
    resetAnalysis();
    setActivePreset(null);
    setAudioFile(file);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const decodedBuffer = await AudioPreprocessor.decodeAudioFile(arrayBuffer);
      setAudioBuffer(decodedBuffer);

      setAudioMetadata({
        filename: file.name,
        duration: decodedBuffer.duration,
        sampleRate: decodedBuffer.sampleRate,
        channels: decodedBuffer.numberOfChannels,
        fileSize: file.size,
        format: file.name.split('.').pop() || 'audio',
        timestamp: Date.now()
      });
    } catch (err) {
      console.error('Failed to decode audio file:', err);
      alert('Could not decode audio file. Please ensure it is a valid WAV, MP3, or M4A file.');
    }
  };

  /**
   * Microphone Recording Controls
   */
  const startRecording = async () => {
    resetAnalysis();
    setActivePreset(null);
    setAudioFile(null);
    setAudioBuffer(null);
    setAudioMetadata(null);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false }
      });
      setMicStream(stream);

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const arrayBuffer = await blob.arrayBuffer();
        try {
          const decoded = await AudioPreprocessor.decodeAudioFile(arrayBuffer);
          setAudioBuffer(decoded);
          setAudioMetadata({
            filename: `mic_capture_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.webm`,
            duration: decoded.duration,
            sampleRate: decoded.sampleRate,
            channels: decoded.numberOfChannels,
            fileSize: blob.size,
            format: 'webm',
            timestamp: Date.now()
          });
        } catch (e) {
          console.error('Failed to decode recorded audio', e);
        }
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start(100);
      setIsRecording(true);
      setRecordDuration(0);

      const startTime = Date.now();
      recordIntervalRef.current = window.setInterval(() => {
        setRecordDuration((Date.now() - startTime) / 1000);
      }, 100);
    } catch (err) {
      console.error('Microphone permission error:', err);
      alert('Microphone access was denied or is not supported in this browser context.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    }
  };

  /**
   * Load Demo Attack Preset Case
   */
  const loadPresetCase = async (preset: DemoPresetCase) => {
    resetAnalysis();
    setActivePreset(preset);
    setClaimedIdentity(preset.targetIdentity);
    if (preset.referenceSpeakerId) {
      setSelectedSpeakerId(preset.referenceSpeakerId);
    }

    // Synthesize in-memory Web Audio buffer matching preset duration & harmonics
    const syntheticBuffer = await generateSyntheticAudioBuffer(preset.category, preset.audioDuration);
    setAudioBuffer(syntheticBuffer);

    setAudioMetadata({
      filename: `${preset.id}_${preset.category.toLowerCase()}_sample.wav`,
      duration: preset.audioDuration,
      sampleRate: 16000,
      channels: 1,
      fileSize: Math.round(preset.audioDuration * 16000 * 2),
      format: 'wav',
      timestamp: Date.now()
    });
  };

  /**
   * Run Complete Voice Impersonation Defense Pipeline via Backend POST /api/analyze
   */
  const runVoiceAnalysis = async () => {
    if (!audioBuffer) return;

    setIsAnalyzing(true);
    setIsSaved(false);

    try {
      setAnalysisStep('1/5 Preparing audio & encoding WAV payload for Backend API...');
      const wavBlob = audioFile || audioBufferToWavBlob(audioBuffer);
      const filename = audioMetadata?.filename || `voice_sample_${Date.now()}.wav`;

      setAnalysisStep('2/5 Uploading to Backend POST /api/analyze & initiating DSP feature extraction...');
      
      try {
        const backendResult = await BackendApiClient.analyzeAudio(
          wavBlob,
          filename,
          selectedSpeakerId,
          claimedIdentity,
          orgProfile,
          contextFlags
        );

        setAnalysisStep('3/5 Processing Backend DSP Features & Spectrogram Matrix...');
        await new Promise((r) => setTimeout(r, 150));
        setFeatures(backendResult.features);

        setAnalysisStep('4/5 Receiving Deepfake Classifier & Speaker Verification Telemetry...');
        await new Promise((r) => setTimeout(r, 150));
        setDeepfakeResult(backendResult.deepfakeResult);
        setSpeakerResult(backendResult.speakerResult);

        setAnalysisStep('5/5 Finalizing Composite Cyber Risk Score & Defense Protocol...');
        await new Promise((r) => setTimeout(r, 150));
        setRiskResult(backendResult.riskResult);
        setLastResultIsDemo(!!backendResult.isDemoData);
      } catch (backendErr: any) {
        console.warn('Backend API call failed, falling back to local browser DSP engine:', backendErr);
        
        // Local fallback if backend is momentarily booting
        setAnalysisStep('Executing Local DSP Fallback Pipeline: Preprocessing 16kHz...');
        const preprocessed = await AudioPreprocessor.preprocess(audioBuffer, {
          trimSilence: true,
          normalize: true
        });

        setAnalysisStep('Extracting Spectrogram, Pitch Jitter, Phase Dispersion...');
        const extractedFeatures = FeatureExtractor.extractFeatures(preprocessed);
        setFeatures(extractedFeatures);

        const detector = DeepfakeDetector.getInstance();
        const deepfakeRes = await detector.analyzeAudio(
          extractedFeatures,
          preprocessed.duration,
          !!activePreset,
          activePreset?.category
        );
        setDeepfakeResult(deepfakeRes);

        const speakerVerifier = SpeakerVerificationService.getInstance();
        const speakerRes = await speakerVerifier.verifySpeaker(
          extractedFeatures,
          selectedSpeakerId,
          activePreset ? activePreset.speakerMatchScore : undefined
        );
        setSpeakerResult(speakerRes);

        const riskEng = RiskEngine.getInstance();
        const riskRes = riskEng.evaluateRisk(deepfakeRes, speakerRes);
        setRiskResult(riskRes);
        setLastResultIsDemo(true);
      }
    } catch (err) {
      console.error('Analysis pipeline failure:', err);
      alert('Error during audio analysis pipeline execution.');
    } finally {
      setIsAnalyzing(false);
      setAnalysisStep('');
    }
  };

  const resetAnalysis = () => {
    setFeatures(null);
    setDeepfakeResult(null);
    setSpeakerResult(null);
    setRiskResult(null);
    setIsSaved(false);
  };

  const handleSaveIncident = () => {
    if (!audioMetadata || !features || !deepfakeResult || !speakerResult || !riskResult) return;

    const record: VoiceAnalysisRecord = {
      id: `INC-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: Date.now(),
      audioMetadata,
      features,
      deepfakeResult,
      speakerResult,
      riskResult,
      isDemoData: !!activePreset,
      status: riskResult.overallRisk === 'HIGH' ? 'ESCALATED' : riskResult.overallRisk === 'MEDIUM' ? 'UNDER_INVESTIGATION' : 'RESOLVED',
      targetIdentityClaimed: claimedIdentity,
      notes: customNotes || (activePreset ? activePreset.description : 'Voice analysis logged from manual inspection.'),
      tags: activePreset ? activePreset.tags : [riskResult.overallRisk, 'Manual Analysis', 'Acoustic DSP']
    };

    onSaveIncident(record);
    setIsSaved(true);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[9px] font-mono font-black uppercase tracking-[0.2em] bg-[#e0ff00] text-black">
              DSP PIPELINE
            </span>
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
              Stage 01-05 Execution
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase italic tracking-tighter text-white flex items-center gap-2">
            <span>Voice Impersonation</span>
            <span className="text-[#e0ff00]">Analyzer</span>
          </h2>
          <p className="text-xs text-zinc-400 font-medium mt-0.5">
            Full Pipeline: Preprocessing → DSP Extraction → Neural Deepfake Classifier → Biometric Matching → Composite Threat
          </p>
        </div>

        {/* Preset Selector Dropdown */}
        <div className="flex items-center gap-3 bg-zinc-950 brutalist-border px-3 py-2">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">Quick Test Case:</span>
          <select
            onChange={(e) => {
              const preset = DEMO_PRESET_CASES.find((p) => p.id === e.target.value);
              if (preset) loadPresetCase(preset);
            }}
            value={activePreset?.id || ''}
            className="bg-zinc-900 border border-zinc-700 text-xs font-mono font-bold uppercase text-white px-3 py-1 focus:outline-none focus:border-[#e0ff00]"
          >
            <option value="">-- Choose Demo Attack Case --</option>
            {DEMO_PRESET_CASES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Input Selection Grid: Upload File vs Record Microphone */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Box A: Upload Audio File */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              handleFileUpload(e.dataTransfer.files[0]);
            }
          }}
          className={`brutalist-border p-6 transition-all flex flex-col items-center justify-center text-center ${
            isDragging
              ? 'border-[#e0ff00] bg-zinc-900'
              : 'border-zinc-800 bg-zinc-950 hover:border-zinc-600'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/wav,audio/mp3,audio/mpeg,audio/m4a,audio/ogg,audio/webm"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFileUpload(e.target.files[0]);
              }
            }}
          />
          <div className="w-12 h-12 brutalist-border bg-zinc-900 flex items-center justify-center text-[#e0ff00] mb-3 shadow-[0_0_12px_rgba(224,255,0,0.2)]">
            <UploadCloud className="w-6 h-6" />
          </div>
          <div className="text-sm font-black uppercase tracking-wider text-white mb-1">
            Upload Audio Recording
          </div>
          <p className="text-xs text-zinc-400 max-w-xs mb-4 font-sans font-medium">
            Drag & drop voice audio here or browse from your device. Supports WAV, MP3, M4A, OGG.
          </p>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 bg-zinc-900 hover:bg-[#e0ff00] text-white hover:text-black font-black uppercase text-xs tracking-wider brutalist-border transition-all cursor-pointer"
          >
            Browse Audio File
          </button>
        </div>

        {/* Box B: Microphone Live Recorder */}
        <div className="brutalist-border bg-zinc-950 p-6 flex flex-col items-center justify-center text-center">
          <div
            className={`w-12 h-12 brutalist-border flex items-center justify-center mb-3 transition-all ${
              isRecording
                ? 'bg-[#ff4d00] border-[#ff4d00] text-black shadow-[0_0_15px_rgba(255,77,0,0.4)] animate-pulse'
                : 'bg-zinc-900 text-zinc-300'
            }`}
          >
            <Mic className="w-6 h-6" />
          </div>
          <div className="text-sm font-black uppercase tracking-wider text-white mb-1">
            {isRecording ? 'Recording Live Microphone...' : 'Record Voice via Microphone'}
          </div>
          <p className="text-xs text-zinc-400 max-w-xs mb-3 font-sans font-medium">
            Capture live speech directly from your microphone to test real-time DSP feature extraction.
          </p>

          <div className="flex items-center gap-3">
            {!isRecording ? (
              <button
                onClick={startRecording}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#ff4d00] hover:bg-white text-black font-black text-xs uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(255,77,0,0.3)] cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Start Recording</span>
              </button>
            ) : (
              <button
                onClick={stopRecording}
                className="flex items-center gap-2 px-5 py-2.5 bg-zinc-900 hover:bg-black text-[#ff4d00] border-2 border-[#ff4d00] text-xs font-mono font-black uppercase tracking-wider transition-all animate-pulse cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop ({recordDuration.toFixed(1)}s)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Selected Audio Metadata & Target Reference Configuration */}
      {audioMetadata && (
        <div className="bg-zinc-950 brutalist-border p-6 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b-2 border-zinc-800">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 brutalist-border bg-zinc-900 flex items-center justify-center text-[#e0ff00] flex-shrink-0">
                <FileAudio className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <span>{audioMetadata.filename}</span>
                  {activePreset && (
                    <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 bg-[#ff4d00] text-black">
                      PRESET TEST CASE
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-zinc-400 flex items-center gap-3 mt-1">
                  <span>Duration: {audioMetadata.duration.toFixed(2)}s</span>
                  <span>•</span>
                  <span>Sample Rate: {audioMetadata.sampleRate} Hz</span>
                  <span>•</span>
                  <span>Channels: {audioMetadata.channels}</span>
                  <span>•</span>
                  <span>Size: {(audioMetadata.fileSize / 1024).toFixed(1)} KB</span>
                </div>
              </div>
            </div>

            {/* Target Identity Reference Selection */}
            <div className="flex items-center gap-3 bg-zinc-900 px-3 py-2 brutalist-border text-xs font-mono">
              <span className="text-zinc-400 font-bold uppercase tracking-wider text-[11px]">Claimed Speaker:</span>
              <select
                value={selectedSpeakerId}
                onChange={(e) => setSelectedSpeakerId(e.target.value)}
                className="bg-zinc-950 border border-zinc-700 font-bold text-white px-2.5 py-1 focus:outline-none focus:border-[#e0ff00]"
              >
                {enrolledSpeakers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Org Policy + Call-Context Controls */}
          <div className="mt-4 p-3.5 bg-zinc-900 border border-zinc-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400 mr-1 flex items-center gap-1">
                <Sliders className="w-3 h-3 text-[#e0ff00]" />
                Org Policy:
              </span>
              {ORG_POLICY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOrgProfile(opt.id)}
                  className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                    orgProfile === opt.id
                      ? 'bg-[#e0ff00] text-black border-[#e0ff00]'
                      : 'bg-zinc-950 text-zinc-300 border-zinc-700 hover:border-[#e0ff00]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400 mr-1">
                Call Context:
              </span>
              {CONTEXT_FLAG_OPTIONS.map((flag) => {
                const active = contextFlags.includes(flag.id);
                return (
                  <button
                    key={flag.id}
                    type="button"
                    onClick={() => toggleContextFlag(flag.id)}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#ff4d00] text-black border-[#ff4d00]'
                        : 'bg-zinc-950 text-zinc-300 border-zinc-700 hover:border-amber-400'
                    }`}
                  >
                    {flag.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Row */}
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs font-mono text-zinc-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#e0ff00] shadow-[0_0_6px_#e0ff00]"></span>
              <span className="font-semibold uppercase tracking-wider">Audio Buffer Staged for Forensic DSP Extraction</span>
            </div>

            <button
              onClick={runVoiceAnalysis}
              disabled={isAnalyzing}
              className={`flex items-center justify-center gap-2 px-6 py-3 font-black text-xs font-mono uppercase tracking-wider transition-all cursor-pointer ${
                isAnalyzing
                  ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700'
                  : 'bg-[#e0ff00] hover:bg-white text-black shadow-[0_0_15px_rgba(224,255,0,0.3)]'
              }`}
            >
              {isAnalyzing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-black" />
                  <span>ANALYZING ACOUSTICS...</span>
                </>
              ) : (
                <>
                  <Cpu className="w-4 h-4" />
                  <span>RUN DEEP DSP ANALYSIS</span>
                </>
              )}
            </button>
          </div>

          {/* Pipeline Stage Progress Bar */}
          {isAnalyzing && (
            <div className="mt-4 p-3.5 brutalist-border bg-zinc-900 text-xs font-mono font-bold text-[#e0ff00] flex items-center gap-3 animate-pulse">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>{analysisStep}</span>
            </div>
          )}
        </div>
      )}

      {/* Analysis Results Display */}
      {features && deepfakeResult && speakerResult && riskResult && (
        <div className="space-y-6 animate-in fade-in duration-500">
          {!lastResultIsDemo && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-950/70 border border-emerald-500/60 text-emerald-300 text-xs font-mono font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Raw Audio Purged from RAM · 0 Clips Stored</span>
            </div>
          )}

          {/* 1. Risk Assessment Banner (Overall Composite Threat) */}
          <RiskAssessmentCard result={riskResult} />

          {/* 2. Audio Visualizers: Waveform & 2D Mel-Spectrogram */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <WaveformVisualizer
              waveform={features.waveform}
              duration={audioMetadata?.duration || 4.0}
              audioBuffer={audioBuffer}
            />
            <MelSpectrogramVisualizer
              melSpectrogram={features.melSpectrogram}
              duration={audioMetadata?.duration || 4.0}
              sampleRate={audioMetadata?.sampleRate || 16000}
            />
          </div>

          {/* 3. Extracted DSP Acoustic Telemetry Panel */}
          <AcousticFeaturesPanel features={features} />

          {/* 4. Side-by-Side Deepfake Classification & Speaker Voiceprint Verification */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <DeepfakeDetectionCard result={deepfakeResult} />
            <SpeakerVerificationCard result={speakerResult} />
          </div>

          {/* 5. Explainable AI Breakdown & Recommended Security Protocol */}
          <ExplainableAISecurityCard
            result={riskResult}
            indicators={deepfakeResult.indicators}
          />

          {/* 6. Incident Logging Action Bar */}
          <div className="bg-zinc-950 brutalist-border p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <BookmarkPlus className="w-4 h-4 text-[#e0ff00]" />
                <span>Security Operations Center Incident Registry</span>
              </div>
              <p className="text-xs text-zinc-400 font-mono mt-0.5">
                Persist acoustic telemetry, forensic indicators, and mitigation protocols into the SOC incident database.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleSaveIncident}
                disabled={isSaved}
                className={`flex items-center gap-2 px-6 py-2.5 text-xs font-mono font-black uppercase tracking-wider transition-all cursor-pointer ${
                  isSaved
                    ? 'bg-zinc-900 text-[#e0ff00] brutalist-border border-[#e0ff00]'
                    : 'bg-[#e0ff00] hover:bg-white text-black shadow-[0_0_12px_rgba(224,255,0,0.3)]'
                }`}
              >
                {isSaved ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#e0ff00]" />
                    <span>INCIDENT LOGGED IN DATABASE</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-4 h-4" />
                    <span>SAVE INCIDENT TO SOC DB</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
