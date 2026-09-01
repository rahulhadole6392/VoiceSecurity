import { AudioPreprocessor } from './audioPreprocessor';

export interface DemoPresetCase {
  id: string;
  title: string;
  category: 'SYNTHETIC' | 'GENUINE' | 'UNCERTAIN';
  scenarioName: string;
  targetIdentity: string;
  referenceSpeakerId: string;
  description: string;
  simulatedRiskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  audioDuration: number;
  syntheticProbability: number;
  speakerMatchScore: number;
  tags: string[];
}

export const DEMO_PRESET_CASES: DemoPresetCase[] = [
  {
    id: 'preset-case-1',
    title: 'Case #1: Highly Suspicious Executive Voice Clone (Vishing Attack)',
    category: 'SYNTHETIC',
    scenarioName: 'CEO Urgent Wire Transfer Authorization',
    targetIdentity: 'David Sterling (CEO)',
    referenceSpeakerId: 'spk-ceo-01',
    description: 'An inbound voice message impersonating the CEO requesting an emergency $250,000 international supplier wire transfer. Exhibits neural vocoder phase artifacts and unnaturally flat pitch jitter.',
    simulatedRiskLevel: 'HIGH',
    audioDuration: 4.8,
    syntheticProbability: 88,
    speakerMatchScore: 41,
    tags: ['CEO Fraud', 'Vishing', 'Urgent Wire', 'Neural Vocoder']
  },
  {
    id: 'preset-case-2',
    title: 'Case #2: Verified Genuine Executive Voice (Legitimate Authorization)',
    category: 'GENUINE',
    scenarioName: 'CFO Quarterly Budget Sign-off',
    targetIdentity: 'Elena Rostova (CFO)',
    referenceSpeakerId: 'spk-cfo-02',
    description: 'A genuine voice call from the CFO verifying internal audit figures. Exhibits natural glottal jitter, organic formant resonance, and 92% acoustic match with enrolled profile.',
    simulatedRiskLevel: 'LOW',
    audioDuration: 5.4,
    syntheticProbability: 14,
    speakerMatchScore: 92,
    tags: ['Legitimate Call', 'Executive Verified', 'Low Risk']
  },
  {
    id: 'preset-case-3',
    title: 'Case #3: Uncertain / Degraded Audio (Compressed Cellular Call)',
    category: 'UNCERTAIN',
    scenarioName: 'Vendor Support Password Request',
    targetIdentity: 'External Vendor Rep',
    referenceSpeakerId: '',
    description: 'A low-bitrate mobile call with background road noise and heavy AMR codec compression. Inconclusive indicators trigger a medium-risk advisory for secondary out-of-band verification.',
    simulatedRiskLevel: 'MEDIUM',
    audioDuration: 6.2,
    syntheticProbability: 49,
    speakerMatchScore: 50,
    tags: ['Low SNR', 'Cellular Codec', 'Secondary Auth Required']
  }
];

/**
 * Synthesizes a realistic audio buffer (AudioBuffer) in-browser so that the waveform
 * and mel-spectrogram visualizers can render real, live mathematical DSP representations.
 */
export async function generateSyntheticAudioBuffer(
  category: 'SYNTHETIC' | 'GENUINE' | 'UNCERTAIN',
  durationSec = 4.0
): Promise<AudioBuffer> {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * durationSec);
  const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  const buffer = audioCtx.createBuffer(1, numSamples, sampleRate);
  const channelData = buffer.getChannelData(0);

  const baseFreq = category === 'SYNTHETIC' ? 140 : category === 'GENUINE' ? 190 : 160;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    
    // Modulation envelope (speech cadence syllables)
    const cadence = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.5 * t) * Math.sin(2 * Math.PI * 0.4 * t);
    
    // Pitch inflection
    let pitchJitter = 0;
    if (category === 'GENUINE') {
      // Organic natural micro-pitch variations
      pitchJitter = 4 * Math.sin(2 * Math.PI * 6.5 * t) + (Math.random() - 0.5) * 2.5;
    } else if (category === 'SYNTHETIC') {
      // Unnaturally flat with periodic high-frequency vocoder buzz
      pitchJitter = (i % 80 === 0 ? 1.5 : 0);
    } else {
      // Cellular packet loss / jitter
      pitchJitter = (Math.random() - 0.5) * 5;
    }

    const currentF0 = baseFreq + pitchJitter;

    // Harmonic synthesis: F0 + F1 + F2 formants
    let sample = 0.4 * Math.sin(2 * Math.PI * currentF0 * t) +
                 0.25 * Math.sin(2 * Math.PI * (currentF0 * 2.2) * t) +
                 0.15 * Math.sin(2 * Math.PI * (currentF0 * 3.8) * t);

    // Add acoustic characteristics based on category
    if (category === 'SYNTHETIC') {
      // HiFi-GAN / WaveGrad phase buzz artifact in high frequencies
      const vocoderBuzz = 0.08 * Math.sin(2 * Math.PI * 3400 * t) * (i % 20 > 10 ? 1 : -1);
      sample = (sample + vocoderBuzz) * cadence;
    } else if (category === 'GENUINE') {
      // Natural breath air aspiration noise
      const breathNoise = (Math.random() - 0.5) * 0.03 * (sample > 0 ? 1 : 0.5);
      sample = (sample + breathNoise) * cadence;
    } else {
      // Heavy compression + background noise
      const noise = (Math.random() - 0.5) * 0.12;
      sample = Math.floor(sample * 16) / 16; // 4-bit quantization effect
      sample = (sample + noise) * cadence;
    }

    channelData[i] = Math.max(-0.95, Math.min(0.95, sample * 0.8));
  }

  return buffer;
}
