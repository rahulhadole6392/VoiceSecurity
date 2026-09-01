/**
 * Audio Preprocessing Pipeline
 * Handles standard sample rate resampling (16kHz), mono conversion,
 * peak normalization, and silence detection.
 */

export interface PreprocessedAudio {
  pcmData: Float32Array; // 16kHz mono audio samples
  sampleRate: number;
  duration: number;
  originalDuration: number;
  silenceRatio: number;
  peakAmplitude: number;
  rmsLevel: number;
}

export class AudioPreprocessor {
  private static readonly TARGET_SAMPLE_RATE = 16000;
  private static readonly SILENCE_THRESHOLD_RMS = 0.008;

  /**
   * Decodes an ArrayBuffer (WAV, MP3, M4A, etc.) into an AudioBuffer using Web Audio API
   */
  static async decodeAudioFile(fileData: ArrayBuffer): Promise<AudioBuffer> {
    const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    try {
      const decoded = await audioCtx.decodeAudioData(fileData);
      return decoded;
    } finally {
      if (audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    }
  }

  /**
   * Preprocesses an AudioBuffer: mono-conversion, resampling to 16kHz, silence gating & normalization
   */
  static async preprocess(
    audioBuffer: AudioBuffer,
    options: { trimSilence?: boolean; normalize?: boolean } = { trimSilence: true, normalize: true }
  ): Promise<PreprocessedAudio> {
    const originalDuration = audioBuffer.duration;
    
    // Step 1: Extract & Convert to Mono Float32Array
    let monoData: Float32Array;
    const numChannels = audioBuffer.numberOfChannels;

    if (numChannels === 1) {
      monoData = new Float32Array(audioBuffer.getChannelData(0));
    } else {
      const left = audioBuffer.getChannelData(0);
      const right = audioBuffer.getChannelData(1);
      monoData = new Float32Array(left.length);
      for (let i = 0; i < left.length; i++) {
        monoData[i] = (left[i] + right[i]) * 0.5;
      }
    }

    // Step 2: Resample to 16000 Hz if different
    let resampledData: Float32Array;
    if (audioBuffer.sampleRate !== this.TARGET_SAMPLE_RATE) {
      resampledData = this.resampleLinear(
        monoData,
        audioBuffer.sampleRate,
        this.TARGET_SAMPLE_RATE
      );
    } else {
      resampledData = monoData;
    }

    // Step 3: Compute Silence Statistics & Trim leading/trailing silence if requested
    let processed = resampledData;
    let silenceCount = 0;
    const frameSize = 320; // 20ms at 16kHz
    const numFrames = Math.floor(processed.length / frameSize);

    for (let f = 0; f < numFrames; f++) {
      let sumSq = 0;
      const start = f * frameSize;
      for (let i = 0; i < frameSize; i++) {
        const val = processed[start + i];
        sumSq += val * val;
      }
      const frameRms = Math.sqrt(sumSq / frameSize);
      if (frameRms < this.SILENCE_THRESHOLD_RMS) {
        silenceCount++;
      }
    }
    const silenceRatio = numFrames > 0 ? silenceCount / numFrames : 0;

    if (options.trimSilence && processed.length > frameSize * 4) {
      processed = this.trimSilence(processed, frameSize, this.SILENCE_THRESHOLD_RMS);
    }

    // Step 4: Peak Normalization
    let peak = 0;
    let totalSq = 0;
    for (let i = 0; i < processed.length; i++) {
      const absVal = Math.abs(processed[i]);
      if (absVal > peak) peak = absVal;
      totalSq += processed[i] * processed[i];
    }
    const rmsLevel = processed.length > 0 ? Math.sqrt(totalSq / processed.length) : 0;

    if (options.normalize && peak > 0.001) {
      const targetPeak = 0.95;
      const scale = targetPeak / peak;
      const normalized = new Float32Array(processed.length);
      for (let i = 0; i < processed.length; i++) {
        normalized[i] = processed[i] * scale;
      }
      processed = normalized;
      peak = targetPeak;
    }

    return {
      pcmData: processed,
      sampleRate: this.TARGET_SAMPLE_RATE,
      duration: processed.length / this.TARGET_SAMPLE_RATE,
      originalDuration,
      silenceRatio,
      peakAmplitude: peak,
      rmsLevel
    };
  }

  /**
   * Fast high-quality linear interpolation resampling
   */
  private static resampleLinear(
    input: Float32Array,
    fromRate: number,
    toRate: number
  ): Float32Array {
    const ratio = fromRate / toRate;
    const outputLength = Math.round(input.length / ratio);
    const output = new Float32Array(outputLength);

    for (let i = 0; i < outputLength; i++) {
      const originalIndex = i * ratio;
      const indexFloor = Math.floor(originalIndex);
      const indexCeil = Math.min(indexFloor + 1, input.length - 1);
      const fraction = originalIndex - indexFloor;

      output[i] = input[indexFloor] * (1 - fraction) + input[indexCeil] * fraction;
    }

    return output;
  }

  /**
   * Trims quiet leading and trailing audio frames
   */
  private static trimSilence(
    samples: Float32Array,
    frameSize: number,
    threshold: number
  ): Float32Array {
    let startFrame = 0;
    let endFrame = Math.floor(samples.length / frameSize) - 1;

    // Find first non-silent frame
    while (startFrame < endFrame) {
      let sumSq = 0;
      const offset = startFrame * frameSize;
      for (let i = 0; i < frameSize; i++) {
        sumSq += samples[offset + i] * samples[offset + i];
      }
      if (Math.sqrt(sumSq / frameSize) >= threshold) break;
      startFrame++;
    }

    // Find last non-silent frame
    while (endFrame > startFrame) {
      let sumSq = 0;
      const offset = endFrame * frameSize;
      for (let i = 0; i < frameSize; i++) {
        sumSq += samples[offset + i] * samples[offset + i];
      }
      if (Math.sqrt(sumSq / frameSize) >= threshold) break;
      endFrame--;
    }

    const startIndex = Math.max(0, (startFrame - 1) * frameSize);
    const endIndex = Math.min(samples.length, (endFrame + 2) * frameSize);
    return samples.slice(startIndex, endIndex);
  }

  /**
   * Downsamples raw PCM data to N points for fast waveform plotting
   */
  static extractWaveformPoints(pcmData: Float32Array, targetPoints = 120): number[] {
    if (pcmData.length === 0) return [];
    const step = Math.floor(pcmData.length / targetPoints);
    const waveform: number[] = [];

    for (let i = 0; i < targetPoints; i++) {
      const start = i * step;
      let maxVal = 0;
      for (let j = 0; j < step && (start + j) < pcmData.length; j++) {
        const val = Math.abs(pcmData[start + j]);
        if (val > maxVal) maxVal = val;
      }
      // Keep values cleanly bounded between -1 and 1
      waveform.push(Number((maxVal * (i % 2 === 0 ? 1 : -1)).toFixed(3)));
    }
    return waveform;
  }
}
