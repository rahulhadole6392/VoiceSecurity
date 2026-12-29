import React, { useState, useEffect, useRef } from 'react';
import {
  Radio,
  Mic,
  Square,
  Activity,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Zap,
  Camera,
  Cpu,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { VoiceAnalysisRecord } from '../../types';
import { BackendApiClient } from '../../services/apiClient';
interface LiveDetectionViewProps {
  onSaveIncident: (record: VoiceAnalysisRecord) => void;
}

interface LiveTimelinePoint {
  timeStr: string;
  syntheticRisk: number;
  energyLevel: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  status: string;
}

export const LiveDetectionView: React.FC<LiveDetectionViewProps> = ({ onSaveIncident }) => {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [currentSyntheticProb, setCurrentSyntheticProb] = useState(14);
  const [currentRiskLevel, setCurrentRiskLevel] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('LOW');
  const [energyLevel, setEnergyLevel] = useState(0);
  const [detectedAnomaly, setDetectedAnomaly] = useState<string | null>(null);
  const [snapshotSaved, setSnapshotSaved] = useState(false);

  const [currentSpeaker, setCurrentSpeaker] = useState<string>('Unknown');
  const [speakerSimilarity, setSpeakerSimilarity] = useState<number>(0);
  const [speakerDecision, setSpeakerDecision] = useState<string>('UNKNOWN');
  const [speakerHistory, setSpeakerHistory] = useState<string[]>([]);
  const [speakerChangeCount, setSpeakerChangeCount] = useState<number>(0);
  const [unknownSpeakerEvents, setUnknownSpeakerEvents] = useState<number>(0);

  const [callState, setCallState] = useState<
  'STABLE' | 'UNCERTAIN' | 'SPEAKER_CHANGE' | 'HIGH_RISK'
>('STABLE');
  // Timeline points for real-time Recharts tracking
  const [timelineData, setTimelineData] = useState<LiveTimelinePoint[]>([
    { timeStr: '00:00', syntheticRisk: 12, energyLevel: 0.1, riskLevel: 'LOW', status: 'Nominal' },
    { timeStr: '00:05', syntheticRisk: 15, energyLevel: 0.2, riskLevel: 'LOW', status: 'Nominal' }
  ]);

  // Web Audio Context & Analyser Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const evalIntervalRef = useRef<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingInProgressRef = useRef(false);

  // Simulation switch for demonstration
  const [simulatedAttackMode, setSimulatedAttackMode] = useState<boolean>(false);

  useEffect(() => {
    return () => {
      stopLiveMonitoring();
    };
  }, []);

  const startLiveMonitoring = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: false }
      });
      micStreamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      audioContextRef.current = audioCtx;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      setIsMonitoring(true);
      setElapsedSec(0);
      setSnapshotSaved(false);

      // Start Visualizer Loop
      startCanvasVisualizer();
      evaluateLiveChunk();
      // Start Elapsed Timer
      const startTime = Date.now();
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);

      
    } catch (err) {
      console.error('Microphone stream error:', err);
      alert('Could not initialize microphone stream for live detection.');
    }
  };

  const stopLiveMonitoring = () => {
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    if (evalIntervalRef.current) clearInterval(evalIntervalRef.current);

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }

    setIsMonitoring(false);
  };

  /**
   * Real-time FFT Audio Visualizer Canvas Loop
   */
  const startCanvasVisualizer = () => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationFrameRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      // Compute RMS energy
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        sum += dataArray[i];
      }
      const avgEnergy = sum / bufferLength / 255;
      setEnergyLevel(Number(avgEnergy.toFixed(2)));

      // Render Bar Spectrum
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      // Background grid line
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, width, height);

      const barWidth = (width / bufferLength) * 2.2;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * (height - 10);

        if (simulatedAttackMode) {
          ctx.fillStyle = `rgb(${Math.floor(dataArray[i] * 1.2)}, 30, 80)`;
        } else {
          ctx.fillStyle = `rgb(16, ${Math.floor(140 + dataArray[i] * 0.4)}, ${Math.floor(100 + dataArray[i] * 0.5)})`;
        }

        ctx.fillRect(x, height - barHeight, barWidth - 1, barHeight);
        x += barWidth;
      }
    };

    draw();
  };

  /**
   * Evaluates audio chunk and updates timeline
   */
  const evaluateLiveChunk = async () => {
  if (!micStreamRef.current) {
    console.warn('Microphone stream is not available.');
    return;
  }

  if (recordingInProgressRef.current) {
    console.log('Previous Model 1 analysis is still running.');
    return;
  }

  if (typeof MediaRecorder === 'undefined') {
    console.error('MediaRecorder is not supported.');
    setDetectedAnomaly('MediaRecorder is not supported by this browser.');
    setCurrentRiskLevel('MEDIUM');
    return;
  }

  recordingInProgressRef.current = true;
  audioChunksRef.current = [];

  try {
    const mimeType = MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : '';

    const recorder = mimeType
      ? new MediaRecorder(micStreamRef.current, { mimeType })
      : new MediaRecorder(micStreamRef.current);

    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = async () => {
      try {
        const audioBlob = new Blob(
          audioChunksRef.current,
          { type: recorder.mimeType || 'audio/webm' }
        );

        console.log(
          'Sending live audio to Model 1:',
          audioBlob.size,
          'bytes'
        );

        const result = await BackendApiClient.identifySpeaker(
          audioBlob
        );

        console.log('Model 1 response:', result);
        const speakerName = String(result.speaker || 'Unknown');
        const similarity = Number(result.similarity || 0);
        const decision = String(result.decision || 'UNKNOWN');

const similarityPercent = similarity * 100;

setCurrentSpeaker(speakerName);
setSpeakerSimilarity(similarityPercent);
setSpeakerDecision(decision);

const previousSpeaker =
  speakerHistory.length > 0
    ? speakerHistory[speakerHistory.length - 1]
    : null;

if (
  previousSpeaker &&
  previousSpeaker !== speakerName
) {
  setSpeakerChangeCount(
    (count) => count + 1
  );
}

if (
  speakerName === 'Unknown' ||
  decision.indexOf('UNKNOWN') >= 0 ||
  decision.indexOf('UNCERTAIN') >= 0
) {
  setUnknownSpeakerEvents(
    (count) => count + 1
  );
}

setSpeakerHistory(
  (history) => [
    ...history,
    speakerName
  ].slice(-20)
);

if (
  speakerName === 'Unknown' ||
  decision.indexOf('UNKNOWN') >= 0 ||
  decision.indexOf('UNCERTAIN') >= 0
) {
  setCallState('UNCERTAIN');
} else if (
  previousSpeaker &&
  previousSpeaker !== speakerName
) {
  setCallState('SPEAKER_CHANGE');
} else if (
  currentSyntheticProb >= 70 ||
  unknownSpeakerEvents >= 3
) {
  setCallState('HIGH_RISK');
} else {
  setCallState('STABLE');
}

        if (!result.success) {
          setCurrentRiskLevel('MEDIUM');
          setDetectedAnomaly(
            result.message || 'Speaker could not be verified.'
          );
          return;
        }


        const isIdentified =
          result.decision === 'VERIFIED' ||
          result.decision?.startsWith('VERIFIED') ||
          result.decision === 'IDENTIFIED' ||
          result.decision?.startsWith('IDENTIFIED');

        const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' =
          isIdentified ? 'LOW' : 'MEDIUM';

        setCurrentRiskLevel(riskLevel);

        if (isIdentified) {
          setCurrentSyntheticProb(
            Math.max(
              5,
              Math.round(100 - similarityPercent)
            )
          );

          setDetectedAnomaly(
            `Speaker verified: ${result.speaker} · ` +
            `${similarityPercent.toFixed(2)}% similarity`
          );
        } else {
          setCurrentSyntheticProb(60);

          setDetectedAnomaly(
            `UNKNOWN / UNCERTAIN · Best match: ` +
            `${result.speaker || 'Unknown'} · ` +
            `${similarityPercent.toFixed(2)}% similarity`
          );
        }

        const now = new Date();

        const timeStr =
          `${String(now.getMinutes()).padStart(2, '0')}:` +
          `${String(now.getSeconds()).padStart(2, '0')}`;

        setTimelineData((prev) => {
          const next = [
            ...prev,
            {
              timeStr,
              syntheticRisk: isIdentified
                ? Math.max(
                    5,
                    Math.round(100 - similarityPercent)
                  )
                : 60,
              energyLevel,
              riskLevel,
              status: isIdentified
                ? `Verified: ${result.speaker}`
                : 'Speaker Uncertain'
            }
          ];

          return next.slice(-15);
        });

      } catch (error) {
        console.error(
          'Model 1 request failed:',
          error
        );

        setCurrentRiskLevel('MEDIUM');
        setDetectedAnomaly(
          'Unable to communicate with Model 1.'
        );
      } finally {
        recordingInProgressRef.current = false;
        mediaRecorderRef.current = null;
        audioChunksRef.current = [];
      }
    };

    recorder.onerror = () => {
      console.error('MediaRecorder error.');

      recordingInProgressRef.current = false;
      mediaRecorderRef.current = null;
      audioChunksRef.current = [];

      setCurrentRiskLevel('MEDIUM');
      setDetectedAnomaly(
        'Audio recording failed.'
      );
    };

    recorder.start();

    console.log(
      'Model 1 recording started. Duration: 5 seconds.'
    );

    window.setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.stop();
      }
    }, 5000);

  } catch (error) {
    console.error(
      'Could not start Model 1 recording:',
      error
    );

    recordingInProgressRef.current = false;
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];

    setCurrentRiskLevel('MEDIUM');
    setDetectedAnomaly(
      'Could not start audio recording.'
    );
  }
};

  /**
   * Save Live Snapshot into Incident DB
   */
  const handleSaveLiveSnapshot = () => {
    const record: VoiceAnalysisRecord = {
      id: `INC-LIVE-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: Date.now(),
      audioMetadata: {
        filename: `live_stream_capture_${Date.now()}.webm`,
        duration: Math.max(2.0, elapsedSec),
        sampleRate: 16000,
        channels: 1,
        fileSize: Math.max(1024, elapsedSec * 16000 * 2),
        format: 'webm',
        timestamp: Date.now()
      },
      features: {
        waveform: [-0.3, 0.6, -0.8, 0.7, -0.5, 0.4, -0.6, 0.8],
        melSpectrogram: [[0.8, 0.7], [0.6, 0.8]],
        spectralCentroid: simulatedAttackMode ? 2850 : 1750,
        spectralBandwidth: 1250,
        zeroCrossingRate: 0.075,
        pitchF0: { mean: 155, min: 148, max: 162, jitter: simulatedAttackMode ? 0.0022 : 0.018, isVoiced: true },
        energyRMS: energyLevel,
        spectralFlatness: 0.045,
        highFreqRolloff: 3800,
        phaseConsistencyScore: simulatedAttackMode ? 42 : 86,
        timelinePoints: []
      },
      deepfakeResult: {
        mode: 'PROTOTYPE_DSP',
        syntheticProbability: currentSyntheticProb,
        authenticityScore: Math.max(5, 100 - currentSyntheticProb),
        confidence: 82,
        anomalyFlags: detectedAnomaly ? [detectedAnomaly] : [],
        indicators: [
          {
            id: 'live-ind-1',
            name: 'Live Vocoder Phase Analysis',
            category: 'vocoder',
            detected: simulatedAttackMode,
            severity: simulatedAttackMode ? 'high' : 'low',
            description: simulatedAttackMode
              ? 'High probability neural vocoder phase artifacts detected during live stream.'
              : 'Continuous phase alignment consistent with natural speech.',
            metricValue: simulatedAttackMode ? '42/100 coherence' : '86/100 coherence',
            normalThreshold: '> 70 coherence'
          }
        ],
        modelInfo: {
          engineName: 'VID-RealTimeStream-Engine',
          version: 'v1.4.0-live',
          inferenceTimeMs: 45,
          isDemoMode: true,
          disclaimer: 'Prototype Live Stream Monitoring: Processed in rolling 2.5s window.'
        }
      },
      speakerResult: {
        isEnrolledReferenceAvailable: false,
        speakerMatchScore: 50,
        verificationStatus: 'NO_REFERENCE',
        acousticSimilarity: 50,
        pitchConsistency: 50,
        timbreSimilarity: 50,
        disclaimer: 'Live unauthenticated stream'
      },
      riskResult: {
        overallRisk: currentRiskLevel,
        riskScore: currentRiskLevel === 'HIGH' ? 82 : currentRiskLevel === 'MEDIUM' ? 52 : 16,
        calculationBreakdown: {
          syntheticWeight: Math.round(currentSyntheticProb * 0.55),
          speakerMismatchWeight: 12,
          anomalyWeight: simulatedAttackMode ? 25 : 5,
          confidenceFactor: 82
        },
        summaryExplanation:
          currentRiskLevel === 'HIGH'
            ? 'High Risk Alert: Live stream exhibited strong neural vocoder acoustic signatures.'
            : 'Low Risk: Live microphone stream demonstrates nominal organic acoustic prosody.',
        explainableKeyFactors: [
          `Live Stream Synthetic Probability: ${currentSyntheticProb}%`,
          detectedAnomaly || 'Nominal real-time speech telemetry'
        ],
        recommendedAction: {
          level: currentRiskLevel,
          primaryAction:
            currentRiskLevel === 'HIGH'
              ? 'Do not rely on voice alone. Request out-of-band verification.'
              : 'Continue standard monitoring.',
          detailedProtocol: ['1. Logged snapshot to incident response audit trail.']
        }
      },
      isDemoData: true,
      status: currentRiskLevel === 'HIGH' ? 'ESCALATED' : 'RESOLVED',
      targetIdentityClaimed: 'Live Intercepted Caller',
      notes: 'Captured via Live Stream SOC Monitor.',
      tags: ['Live Monitor', 'Real-Time Intercept', currentRiskLevel]
    };

    onSaveIncident(record);
    setSnapshotSaved(true);
  };

  const isHigh = currentRiskLevel === 'HIGH';
  const isMed = currentRiskLevel === 'MEDIUM';

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[9px] font-mono font-black uppercase tracking-[0.2em] bg-[#ff4d00] text-black">
              LIVE DSP INTERCEPT
            </span>
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
              Continuous Sliding Window
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase italic tracking-tighter text-white flex items-center gap-2">
            <span>Microphone Stream</span>
            <span className="text-[#e0ff00]">Interceptor</span>
          </h2>
          <p className="text-xs text-zinc-400 font-medium mt-0.5">
            Real-time audio chunking, FFT spectrum decomposition, and neural vocoder anomaly detection.
          </p>
        </div>

        {/* Live Attack Simulator Toggle */}
        <div className="flex items-center gap-3 bg-zinc-950 brutalist-border p-3 text-xs font-mono">
          <span className="text-zinc-400 font-bold uppercase tracking-wider text-[11px]">Attack Simulation:</span>
          <button
            onClick={() => setSimulatedAttackMode(!simulatedAttackMode)}
            className={`px-3 py-1.5 font-black uppercase tracking-wider text-xs transition-all cursor-pointer ${
              simulatedAttackMode
                ? 'bg-[#ff4d00] text-black shadow-[0_0_15px_rgba(255,77,0,0.4)] animate-pulse'
                : 'bg-zinc-900 text-white hover:bg-[#e0ff00] hover:text-black border border-zinc-700'
            }`}
          >
            {simulatedAttackMode ? 'ATTACK SIGNAL ACTIVE' : 'INJECT VOICE CLONE ATTACK'}
          </button>
        </div>
      </div>

      {/* Main Live Monitor Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Real-Time Audio Canvas & Controls */}
        <div className="lg:col-span-2 bg-zinc-950 brutalist-border p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
              <div className="flex items-center gap-2">
                <Radio
                  className={`w-4 h-4 ${isMonitoring ? 'text-[#ff4d00] animate-pulse' : 'text-zinc-500'}`}
                />
                <h3 className="font-mono font-black text-xs text-white uppercase tracking-wider">
                  REAL-TIME MICROPHONE SPECTRUM OSCILLOSCOPE
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-400">
                <Clock className="w-3.5 h-3.5 text-[#e0ff00]" />
                <span>Elapsed: {elapsedSec}s</span>
              </div>
            </div>

            {/* FFT Frequency Canvas */}
            <div className="relative bg-zinc-900 overflow-hidden border-2 border-zinc-800 h-44 mb-4">
              <canvas
                ref={canvasRef}
                width={640}
                height={176}
                className="w-full h-full block"
              />

              {!isMonitoring && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 text-zinc-400 text-xs font-mono font-bold uppercase tracking-widest gap-2">
                  <Mic className="w-8 h-8 text-zinc-600 mb-1" />
                  <span>MICROPHONE STREAM STANDBY</span>
                </div>
              )}
            </div>

            {/* Live Telemetry Bar */}
            <div className="grid grid-cols-3 gap-3 text-xs font-mono text-center mb-4">
              <div className="p-3 bg-zinc-900 border border-zinc-800">
                <div className="text-[9px] font-black uppercase text-zinc-400">Input Energy (RMS)</div>
                <div className="font-black text-white text-base mt-0.5">
                  {(energyLevel * 100).toFixed(0)}%
                </div>
              </div>
              <div className="p-3 bg-zinc-900 border border-zinc-800">
                <div className="text-[9px] font-black uppercase text-zinc-400">Sliding Window</div>
                <div className="font-black text-white text-base mt-0.5">2.50s Chunks</div>
              </div>
              <div className="p-3 bg-zinc-900 border border-zinc-800">
                <div className="text-[9px] font-black uppercase text-zinc-400">DSP Status</div>
                <div className="font-black text-[#e0ff00] text-base mt-0.5 uppercase">
                  {isMonitoring ? 'STREAMING' : 'OFFLINE'}
                </div>
              </div>
            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t-2 border-zinc-800">
            {!isMonitoring ? (
              <button
                onClick={startLiveMonitoring}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-[#e0ff00] hover:bg-white text-black font-black text-xs font-mono uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(224,255,0,0.3)] cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>START LIVE MONITORING</span>
              </button>
            ) : (
              <button
                onClick={stopLiveMonitoring}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-zinc-900 hover:bg-black text-[#ff4d00] border-2 border-[#ff4d00] font-black text-xs font-mono uppercase tracking-wider transition-all cursor-pointer animate-pulse"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>STOP MONITORING</span>
              </button>
            )}

            <button
              onClick={handleSaveLiveSnapshot}
              disabled={!isMonitoring || snapshotSaved}
              className={`w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-mono font-black uppercase tracking-wider transition-all cursor-pointer ${
                snapshotSaved
                  ? 'bg-zinc-900 text-[#e0ff00] brutalist-border border-[#e0ff00]'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              {snapshotSaved ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#e0ff00]" />
                  <span>SNAPSHOT LOGGED</span>
                </>
              ) : (
                <>
                  <Camera className="w-3.5 h-3.5" />
                  <span>CAPTURE INCIDENT SNAPSHOT</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Col: Real-Time Threat Assessment Gauge */}
        <div className="bg-zinc-950 brutalist-border p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#e0ff00]" />
                <h3 className="font-mono font-black text-xs text-white uppercase tracking-wider">
                  REAL-TIME RISK GAUGE
                </h3>
              </div>
              <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 bg-zinc-900 text-zinc-300 border border-zinc-700">
                LIVE FUSION
              </span>
            </div>

            {/* Big Risk Display */}
            <div
              className={`p-6 brutalist-border text-center mb-4 transition-all duration-300 ${
                isHigh
                  ? 'bg-zinc-900 border-[#ff4d00] text-[#ff4d00] shadow-[0_0_20px_rgba(255,77,0,0.25)]'
                  : isMed
                  ? 'bg-zinc-900 border-[#e0ff00] text-[#e0ff00] shadow-[0_0_20px_rgba(224,255,0,0.2)]'
                  : 'bg-zinc-900 border-emerald-400 text-emerald-400'
              }`}
            >
              <div className="text-[10px] font-mono font-black uppercase tracking-[0.2em] text-zinc-400 mb-1">
                Current Threat Level
              </div>
              <div className="text-3xl font-black uppercase italic tracking-tighter">
                {currentRiskLevel} RISK
              </div>
              <div className="text-xs font-mono font-bold uppercase mt-2 text-zinc-300">
                Synthetic Probability: <strong className="text-white">{currentSyntheticProb}%</strong>
              </div>
            </div>
{/* Live Call State */}
<div className="p-4 bg-zinc-900 brutalist-border mb-4">

  <div className="flex items-center justify-between mb-3">
    <div className="text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400">
      Live Call State
    </div>

    <div
      className={`px-2 py-1 text-[9px] font-mono font-black uppercase border ${
        callState === 'STABLE'
          ? 'bg-emerald-400 text-black border-emerald-400'
          : callState === 'UNCERTAIN'
          ? 'bg-[#e0ff00] text-black border-[#e0ff00]'
          : 'bg-[#ff4d00] text-black border-[#ff4d00]'
      }`}
    >
      {callState.replace('_', ' ')}
    </div>
  </div>

  <div className="grid grid-cols-2 gap-2">

    <div className="p-3 bg-zinc-950 border border-zinc-800">
      <div className="text-[9px] font-mono font-black uppercase text-zinc-500">
        Current Speaker
      </div>

      <div className="text-sm font-black text-white mt-1 uppercase">
        {currentSpeaker}
      </div>
    </div>

    <div className="p-3 bg-zinc-950 border border-zinc-800">
      <div className="text-[9px] font-mono font-black uppercase text-zinc-500">
        Similarity
      </div>

      <div className="text-sm font-mono font-black text-[#e0ff00] mt-1">
        {speakerSimilarity.toFixed(2)}%
      </div>
    </div>

    <div className="p-3 bg-zinc-950 border border-zinc-800">
      <div className="text-[9px] font-mono font-black uppercase text-zinc-500">
        Speaker Changes
      </div>

      <div className="text-sm font-mono font-black text-white mt-1">
        {speakerChangeCount}
      </div>
    </div>

    <div className="p-3 bg-zinc-950 border border-zinc-800">
      <div className="text-[9px] font-mono font-black uppercase text-zinc-500">
        Unknown Events
      </div>

      <div className="text-sm font-mono font-black text-white mt-1">
        {unknownSpeakerEvents}
      </div>
    </div>

  </div>

  <div className="mt-3 pt-3 border-t border-zinc-800">
    <div className="text-[9px] font-mono font-black uppercase text-zinc-500">
      Verification Decision
    </div>

    <div className="text-[11px] font-mono font-bold text-zinc-200 mt-1 uppercase">
      {speakerDecision}
    </div>
  </div>

</div>
            {/* Real-time flags */}
            <div className="space-y-2 mb-4">
              <div className="text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400">
                Live Acoustic Signal Telemetry
              </div>
              <div
                className={`p-3 brutalist-border text-xs font-mono flex items-start gap-2.5 ${
                  isHigh
                    ? 'bg-zinc-900 border-[#ff4d00] text-zinc-200 shadow-[0_0_10px_rgba(255,77,0,0.15)]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                }`}
              >
                {isHigh ? (
                  <ShieldAlert className="w-4 h-4 text-[#ff4d00] flex-shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                )}
                <span className="font-medium">
                  {detectedAnomaly || 'Continuous harmonic phase alignment matching natural human voice.'}
                </span>
              </div>
            </div>
          </div>

          {/* Prototype Transparency Notice */}
          <div className="p-3.5 bg-zinc-900 border-2 border-zinc-800 text-xs font-mono text-zinc-400 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#e0ff00] flex-shrink-0 mt-0.5" />
            <span>
              <strong className="text-white">Live Prototype Monitor:</strong> Sliding FFT DSP extraction tracks rolling voice chunks. Use the attack simulation toggle to trigger real-time SOC mitigations.
            </span>
          </div>
        </div>
      </div>

      {/* Real-Time Risk Timeline Graph */}
      <div className="bg-zinc-950 brutalist-border p-6">
        <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#e0ff00]" />
            <h3 className="font-mono font-black text-xs text-white uppercase tracking-wider">
              REAL-TIME RISK TIMELINE EVOLUTION (00:00 → CURRENT)
            </h3>
          </div>
          <span className="text-[10px] font-mono font-bold uppercase text-zinc-400">
            Sliding 2.5s Window History
          </span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorLiveRisk" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ff4d00" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#ff4d00" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="timeStr" stroke="#71717a" fontSize={11} fontFamily="monospace" />
              <YAxis domain={[0, 100]} stroke="#71717a" fontSize={11} fontFamily="monospace" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0a0a0a',
                  borderColor: '#27272a',
                  borderWidth: '2px',
                  borderRadius: '0px',
                  fontSize: '12px',
                  fontFamily: 'monospace',
                  color: '#ffffff'
                }}
              />
              <Area
                type="monotone"
                dataKey="syntheticRisk"
                stroke="#ff4d00"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorLiveRisk)"
                name="Synthetic Risk %"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
