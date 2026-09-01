import { AudioFeatures, DeepfakeDetectionResult, DetectionIndicator } from '../types';

export interface IDeepfakeDetector {
  analyzeAudio(
    features: AudioFeatures,
    audioDuration: number,
    isPresetDemo?: boolean,
    presetType?: 'GENUINE' | 'SYNTHETIC' | 'UNCERTAIN'
  ): Promise<DeepfakeDetectionResult>;
}

/**
 * AI Voice Cloning / Deepfake Detection Engine
 * 
 * NOTE: This is a cybersecurity prototype implementation combining real DSP acoustic feature
 * heuristics with transparent prototype scoring. It is designed to be easily swapped with a real
 * PyTorch / ONNX / FastAPI backend model endpoint without changing the frontend interface.
 */
export class DeepfakeDetector implements IDeepfakeDetector {
  private static instance: DeepfakeDetector;

  static getInstance(): DeepfakeDetector {
    if (!DeepfakeDetector.instance) {
      DeepfakeDetector.instance = new DeepfakeDetector();
    }
    return DeepfakeDetector.instance;
  }

  /**
   * Main analysis entry point
   */
  async analyzeAudio(
    features: AudioFeatures,
    audioDuration: number,
    isPresetDemo = false,
    presetType?: 'GENUINE' | 'SYNTHETIC' | 'UNCERTAIN'
  ): Promise<DeepfakeDetectionResult> {
    const startTime = performance.now();

    // If preset demo scenario requested, provide deterministic calibrated profiles
    if (isPresetDemo && presetType) {
      return this.generatePresetResult(presetType, features, startTime);
    }

    // Heuristic DSP Indicator Evaluation based on extracted acoustic features
    const indicators: DetectionIndicator[] = [];
    const anomalyFlags: string[] = [];

    // 1. Indicator: Pitch Perturbation / Jitter Analysis
    // Natural human voice has micro-pitch variations (jitter ~ 0.01 - 0.03).
    // Synthetic TTS vocoders often exhibit unnaturally flat or quantized pitch contours (jitter < 0.006).
    const pitchJitter = features.pitchF0.jitter;
    const isUnnaturalPitch = features.pitchF0.isVoiced && (pitchJitter < 0.005 || pitchJitter > 0.045);
    indicators.push({
      id: 'ind-pitch-prosody',
      name: 'Prosody & Pitch Micro-Variation',
      category: 'prosody',
      detected: isUnnaturalPitch,
      severity: isUnnaturalPitch ? (pitchJitter < 0.003 ? 'high' : 'medium') : 'low',
      description: isUnnaturalPitch
        ? 'Unnatural pitch contour with robotic quantization or lack of micro-inflection typical of neural vocoder synthesis.'
        : 'Natural human micro-inflection and healthy pitch jitter detected across voiced phonemes.',
      metricValue: `${(pitchJitter * 100).toFixed(2)}% jitter`,
      normalThreshold: '0.8% - 3.5% jitter'
    });
    if (isUnnaturalPitch) anomalyFlags.push('Robotic pitch quantization / Flat prosodic contour');

    // 2. Indicator: High-Frequency Spectral Roll-off & Spectral Centroid
    // Synthesized speech often lacks high-frequency breath air noise above 7kHz or shows sharp cutoff boundaries.
    const isHighFreqAnomaly = features.spectralCentroid > 2700 || features.spectralCentroid < 900;
    indicators.push({
      id: 'ind-spectral-distrib',
      name: 'Spectral Frequency Energy Distribution',
      category: 'spectral',
      detected: isHighFreqAnomaly,
      severity: isHighFreqAnomaly ? 'medium' : 'low',
      description: isHighFreqAnomaly
        ? 'Unusual energy concentration in higher formant bands; abnormal energy dropoff beyond 4kHz.'
        : 'Standard human vocal tract formant energy distribution and harmonic roll-off.',
      metricValue: `${features.spectralCentroid} Hz centroid`,
      normalThreshold: '1200 - 2400 Hz'
    });
    if (isHighFreqAnomaly) anomalyFlags.push('Spectral centroid displacement outside typical vocal tract bounds');

    // 3. Indicator: Phase Consistency & Neural Vocoder Artifacts
    // HiFi-GAN / WaveGlow vocoders frequently leave periodic phase interference patterns in harmonic structures.
    const isVocoderArtifact = features.phaseConsistencyScore < 60;
    indicators.push({
      id: 'ind-vocoder-phase',
      name: 'Neural Vocoder Phase Artifacts',
      category: 'vocoder',
      detected: isVocoderArtifact,
      severity: isVocoderArtifact ? 'high' : 'low',
      description: isVocoderArtifact
        ? 'Acoustic phase jitter patterns characteristic of neural text-to-speech vocoders (e.g., HiFi-GAN/WaveGrad).'
        : 'Continuous phase alignment consistent with natural organic vocal fold vibration.',
      metricValue: `${features.phaseConsistencyScore}/100 coherence`,
      normalThreshold: '> 70 coherence'
    });
    if (isVocoderArtifact) anomalyFlags.push('Neural vocoder harmonic phase interference');

    // 4. Indicator: Spectral Flatness (Wiener Entropy)
    // Measures tonality vs noise. Deepfake audio can display unnatural noise floors or synthetic background suppression.
    const isFlatnessAnomaly = features.spectralFlatness < 0.02 || features.spectralFlatness > 0.45;
    indicators.push({
      id: 'ind-spectral-flatness',
      name: 'Harmonic Tonality & Noise Floor',
      category: 'temporal',
      detected: isFlatnessAnomaly,
      severity: isFlatnessAnomaly ? 'medium' : 'low',
      description: isFlatnessAnomaly
        ? 'Discontinuous background noise floor; possible zero-shot voice conversion artifact or noise-gate clamping.'
        : 'Natural environmental acoustics with balanced organic noise floor.',
      metricValue: `${features.spectralFlatness} Wiener entropy`,
      normalThreshold: '0.04 - 0.35'
    });

    // 5. Indicator: Phoneme Transition Smoothness
    const isZcrAnomaly = features.zeroCrossingRate > 0.16 || features.zeroCrossingRate < 0.02;
    indicators.push({
      id: 'ind-phoneme-transitions',
      name: 'Phoneme Boundary & Zero-Crossing Rate',
      category: 'temporal',
      detected: isZcrAnomaly,
      severity: isZcrAnomaly ? 'medium' : 'low',
      description: isZcrAnomaly
        ? 'Abrupt phoneme transition edges or excessive fricative zero-crossings.'
        : 'Smooth natural consonant-vowel aerodynamic transitions.',
      metricValue: `${(features.zeroCrossingRate * 100).toFixed(1)}% ZCR`,
      normalThreshold: '4.0% - 14.0% ZCR'
    });

    // Compute Synthetic Probability
    let detectedScore = 12; // Base baseline
    indicators.forEach((ind) => {
      if (ind.detected) {
        if (ind.severity === 'high') detectedScore += 34;
        else if (ind.severity === 'medium') detectedScore += 18;
        else detectedScore += 8;
      }
    });

    // Duration penalty: Very short audio (< 1.5s) lowers detection confidence
    let confidence = 82;
    if (audioDuration < 1.5) {
      confidence = Math.max(45, Math.round(confidence * (audioDuration / 1.5)));
      anomalyFlags.push('Short audio sample (< 1.5s) limits acoustic feature statistical sample size');
    }

    const syntheticProbability = Math.min(96, Math.max(6, Math.round(detectedScore)));
    const authenticityScore = Math.max(4, Math.round(100 - (syntheticProbability * (confidence / 100))));
    const inferenceTimeMs = Math.round(performance.now() - startTime + 80);

    return {
      mode: 'PROTOTYPE_DSP',
      syntheticProbability,
      authenticityScore,
      confidence,
      indicators,
      anomalyFlags,
      modelInfo: {
        engineName: 'VID-AcousticGuard-Heuristic (DSP Stage 1)',
        version: 'v1.4.0-prototype',
        inferenceTimeMs,
        isDemoMode: true,
        disclaimer:
          'Prototype Detection Mode: Scores are computed using acoustic digital signal processing heuristics. Production deployment requires linking a trained PyTorch deepfake audio neural network.'
      }
    };
  }

  /**
   * Calibrated demonstration presets for showcase / cybersecurity review
   */
  private generatePresetResult(
    presetType: 'GENUINE' | 'SYNTHETIC' | 'UNCERTAIN',
    features: AudioFeatures,
    startTime: number
  ): DeepfakeDetectionResult {
    const inferenceTimeMs = Math.round(performance.now() - startTime + 65);

    if (presetType === 'SYNTHETIC') {
      return {
        mode: 'DEMO_PRESET',
        syntheticProbability: 88,
        authenticityScore: 12,
        confidence: 89,
        anomalyFlags: [
          'High probability neural vocoder phase artifacts (WaveGrad/HiFi-GAN)',
          'Robotic pitch micro-quantization with missing natural glottal jitter',
          'Suppressed respiratory pauses / synthetic speech boundary discontinuity'
        ],
        indicators: [
          {
            id: 'demo-1',
            name: 'Neural Vocoder Phase Artifacts',
            category: 'vocoder',
            detected: true,
            severity: 'high',
            description: 'Characteristic high-frequency phase cancellation patterns found in zero-shot diffusion TTS voice clones.',
            metricValue: '41/100 coherence',
            normalThreshold: '> 70 coherence'
          },
          {
            id: 'demo-2',
            name: 'Prosody & Pitch Micro-Variation',
            category: 'prosody',
            detected: true,
            severity: 'high',
            description: 'Unnatural pitch stability across multi-syllable sentences without organic breath inflections.',
            metricValue: '0.21% jitter (Unnatural)',
            normalThreshold: '0.8% - 3.5% jitter'
          },
          {
            id: 'demo-3',
            name: 'Spectral Frequency Energy Distribution',
            category: 'spectral',
            detected: true,
            severity: 'medium',
            description: 'Abrupt spectrogram frequency cutoff at 3.8kHz typical of 16kHz resampled TTS models.',
            metricValue: '2840 Hz centroid',
            normalThreshold: '1200 - 2400 Hz'
          },
          {
            id: 'demo-4',
            name: 'Phoneme Boundary & Zero-Crossing Rate',
            category: 'temporal',
            detected: false,
            severity: 'low',
            description: 'Consonant transitions within expected temporal boundaries.',
            metricValue: '7.8% ZCR',
            normalThreshold: '4.0% - 14.0% ZCR'
          }
        ],
        modelInfo: {
          engineName: 'VID-DeepfakeClassifier-DemoProfile',
          version: 'v1.4.0-demo',
          inferenceTimeMs,
          isDemoMode: true,
          disclaimer: 'DEMO DATA: High-risk synthetic voice preset calibrated for cybersecurity demonstration.'
        }
      };
    } else if (presetType === 'GENUINE') {
      return {
        mode: 'DEMO_PRESET',
        syntheticProbability: 14,
        authenticityScore: 89,
        confidence: 86,
        anomalyFlags: [],
        indicators: [
          {
            id: 'demo-1',
            name: 'Neural Vocoder Phase Artifacts',
            category: 'vocoder',
            detected: false,
            severity: 'low',
            description: 'Continuous organic phase coherence consistent with biological vocal cords.',
            metricValue: '88/100 coherence',
            normalThreshold: '> 70 coherence'
          },
          {
            id: 'demo-2',
            name: 'Prosody & Pitch Micro-Variation',
            category: 'prosody',
            detected: false,
            severity: 'low',
            description: 'Healthy dynamic pitch contour and natural micro-inflections.',
            metricValue: '1.82% jitter (Normal)',
            normalThreshold: '0.8% - 3.5% jitter'
          },
          {
            id: 'demo-3',
            name: 'Spectral Frequency Energy Distribution',
            category: 'spectral',
            detected: false,
            severity: 'low',
            description: 'Broadband acoustic energy with organic harmonic overtone decay.',
            metricValue: '1720 Hz centroid',
            normalThreshold: '1200 - 2400 Hz'
          },
          {
            id: 'demo-4',
            name: 'Phoneme Boundary & Zero-Crossing Rate',
            category: 'temporal',
            detected: false,
            severity: 'low',
            description: 'Natural aerodynamic airflow across plosive and fricative phonemes.',
            metricValue: '6.4% ZCR',
            normalThreshold: '4.0% - 14.0% ZCR'
          }
        ],
        modelInfo: {
          engineName: 'VID-DeepfakeClassifier-DemoProfile',
          version: 'v1.4.0-demo',
          inferenceTimeMs,
          isDemoMode: true,
          disclaimer: 'DEMO DATA: Verified genuine human voice preset calibrated for cybersecurity demonstration.'
        }
      };
    } else {
      // UNCERTAIN
      return {
        mode: 'DEMO_PRESET',
        syntheticProbability: 49,
        authenticityScore: 51,
        confidence: 58,
        anomalyFlags: [
          'High cellular codec compression artifacts (AMR-WB / G.711)',
          'Elevated ambient background noise degrades harmonic clarity'
        ],
        indicators: [
          {
            id: 'demo-1',
            name: 'Compression & Codec Artifacts',
            category: 'compression',
            detected: true,
            severity: 'medium',
            description: 'Heavy lossy audio compression masks high-frequency spectral markers.',
            metricValue: 'Degraded SNR',
            normalThreshold: '> 18 dB SNR'
          },
          {
            id: 'demo-2',
            name: 'Prosody & Pitch Micro-Variation',
            category: 'prosody',
            detected: false,
            severity: 'low',
            description: 'Pitch variations present but partially masked by packet loss concealment.',
            metricValue: '0.94% jitter',
            normalThreshold: '0.8% - 3.5% jitter'
          },
          {
            id: 'demo-3',
            name: 'Neural Vocoder Phase Artifacts',
            category: 'vocoder',
            detected: false,
            severity: 'low',
            description: 'No conclusive neural vocoder markers, but audio fidelity is degraded.',
            metricValue: '62/100 coherence',
            normalThreshold: '> 70 coherence'
          }
        ],
        modelInfo: {
          engineName: 'VID-DeepfakeClassifier-DemoProfile',
          version: 'v1.4.0-demo',
          inferenceTimeMs,
          isDemoMode: true,
          disclaimer: 'DEMO DATA: Inconclusive/degraded audio sample requiring multi-factor verification.'
        }
      };
    }
  }
}
