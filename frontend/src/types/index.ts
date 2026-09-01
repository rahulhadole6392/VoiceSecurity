export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type VerificationStatus = 'MATCH' | 'INCONCLUSIVE' | 'MISMATCH' | 'NO_REFERENCE';

export type IncidentStatus = 'RESOLVED' | 'UNDER_INVESTIGATION' | 'ESCALATED' | 'BENIGN';

export interface AudioMetadata {
  filename: string;
  duration: number; // in seconds
  sampleRate: number; // in Hz (e.g., 16000, 44100, 48000)
  channels: number;
  fileSize: number; // in bytes
  format: string; // wav, mp3, m4a, webm, ogg
  timestamp: number;
}

export interface AcousticFeaturePoint {
  time: number; // timestamp in audio (s)
  energy: number;
  pitch: number;
  spectralCentroid: number;
  syntheticRisk: number;
}

export interface AudioFeatures {
  waveform: number[]; // downsampled points for display (-1 to 1)
  melSpectrogram: number[][]; // 2D array [freq_bins][time_frames]
  spectralCentroid: number; // in Hz
  spectralBandwidth: number; // in Hz
  zeroCrossingRate: number; // 0.0 to 1.0
  pitchF0: {
    mean: number; // Hz
    min: number;
    max: number;
    jitter: number; // % pitch perturbation
    isVoiced: boolean;
  };
  energyRMS: number;
  spectralFlatness: number; // 0 (tonal) to 1 (white noise)
  highFreqRolloff: number; // Hz (85% energy point)
  phaseConsistencyScore: number; // 0 to 100
  timelinePoints: AcousticFeaturePoint[];
}

export interface DetectionIndicator {
  id: string;
  name: string;
  category: 'spectral' | 'prosody' | 'temporal' | 'vocoder' | 'compression';
  detected: boolean;
  severity: 'low' | 'medium' | 'high';
  description: string;
  metricValue: string;
  normalThreshold: string;
}

export interface DeepfakeDetectionResult {
  mode: 'PROTOTYPE_DSP' | 'DEMO_PRESET' | 'EXTERNAL_API';
  syntheticProbability: number; // 0 to 100%
  authenticityScore: number; // 0 to 100% (100 - syntheticProbability adjusted by confidence)
  confidence: number; // 0 to 100%
  indicators: DetectionIndicator[];
  anomalyFlags: string[];
  modelInfo: {
    engineName: string;
    version: string;
    inferenceTimeMs: number;
    isDemoMode: boolean;
    disclaimer: string;
  };
}

export interface SpeakerVerificationResult {
  isEnrolledReferenceAvailable: boolean;
  referenceSpeakerId?: string;
  referenceSpeakerName?: string;
  speakerMatchScore: number; // 0 to 100%
  verificationStatus: VerificationStatus;
  acousticSimilarity: number; // 0 to 100%
  pitchConsistency: number; // 0 to 100%
  timbreSimilarity: number; // 0 to 100%
  disclaimer: string;
}

export interface SecurityRecommendation {
  level: RiskLevel;
  primaryAction: string;
  detailedProtocol: string[];
  urgentWarning?: string;
}

export interface RiskAssessmentResult {
  overallRisk: RiskLevel;
  riskScore: number; // 0 to 100
  calculationBreakdown: {
    syntheticWeight: number; // contribution to total
    speakerMismatchWeight: number;
    anomalyWeight: number;
    confidenceFactor: number;
  };
  summaryExplanation: string;
  explainableKeyFactors: string[];
  recommendedAction: SecurityRecommendation;
}

export interface EnrolledSpeaker {
  id: string;
  name: string;
  role: string;
  department: string;
  enrolledAt: number;
  sampleDuration: number;
  features: {
    meanPitch: number;
    spectralCentroid: number;
    mfccProfile: number[];
  };
}

export interface VoiceAnalysisRecord {
  id: string;
  timestamp: number;
  audioMetadata: AudioMetadata;
  features: AudioFeatures;
  deepfakeResult: DeepfakeDetectionResult;
  speakerResult: SpeakerVerificationResult;
  riskResult: RiskAssessmentResult;
  isDemoData: boolean;
  status: IncidentStatus;
  targetIdentityClaimed?: string;
  notes?: string;
  tags: string[];
}

export interface SystemSettings {
  highRiskThreshold: number; // default 70
  mediumRiskThreshold: number; // default 40
  noiseGatingEnabled: boolean;
  autoPurgeAudioBuffers: boolean;
  externalApiEndpoint: string;
  useExternalModelApi: boolean;
  selectedReferenceSpeakerId?: string;
}
