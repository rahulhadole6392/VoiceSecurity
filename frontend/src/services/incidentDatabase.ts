import { VoiceAnalysisRecord, IncidentStatus, RiskLevel } from '../types';

const STORAGE_KEY = 'vid_incidents_db_v1';

export class IncidentDatabase {
  private static instance: IncidentDatabase;

  static getInstance(): IncidentDatabase {
    if (!IncidentDatabase.instance) {
      IncidentDatabase.instance = new IncidentDatabase();
    }
    return IncidentDatabase.instance;
  }

  static getAll(): VoiceAnalysisRecord[] {
    return IncidentDatabase.getInstance().getAllIncidents();
  }

  static save(record: VoiceAnalysisRecord): VoiceAnalysisRecord[] {
    IncidentDatabase.getInstance().saveIncident(record);
    return IncidentDatabase.getInstance().getAllIncidents();
  }

  static delete(id: string): VoiceAnalysisRecord[] {
    IncidentDatabase.getInstance().deleteIncident(id);
    return IncidentDatabase.getInstance().getAllIncidents();
  }

  static updateStatus(id: string, status: IncidentStatus): VoiceAnalysisRecord[] {
    IncidentDatabase.getInstance().updateIncidentStatus(id, status);
    return IncidentDatabase.getInstance().getAllIncidents();
  }

  static resetToDefaults(): VoiceAnalysisRecord[] {
    IncidentDatabase.getInstance().seedInitialIncidents();
    return IncidentDatabase.getInstance().getAllIncidents();
  }

  private constructor() {
    this.initDatabase();
  }

  private initDatabase() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        this.seedInitialIncidents();
      }
    } catch {
      this.seedInitialIncidents();
    }
  }

  private seedInitialIncidents() {
    const now = Date.now();
    const seeds: VoiceAnalysisRecord[] = [
      {
        id: 'INC-2026-0841',
        timestamp: now - 1000 * 60 * 18, // 18 mins ago
        audioMetadata: {
          filename: 'inbound_call_ceo_wire_request.wav',
          duration: 4.8,
          sampleRate: 16000,
          channels: 1,
          fileSize: 153600,
          format: 'wav',
          timestamp: now - 1000 * 60 * 18
        },
        features: {
          waveform: [-0.1, 0.4, -0.6, 0.8, -0.9, 0.7, -0.4, 0.2, -0.5, 0.8, -0.7, 0.3],
          melSpectrogram: [
            [0.8, 0.7, 0.9, 0.6, 0.8, 0.7, 0.9],
            [0.4, 0.6, 0.5, 0.7, 0.6, 0.5, 0.6]
          ],
          spectralCentroid: 2840,
          spectralBandwidth: 1350,
          zeroCrossingRate: 0.078,
          pitchF0: { mean: 138, min: 134, max: 141, jitter: 0.0021, isVoiced: true },
          energyRMS: 0.22,
          spectralFlatness: 0.018,
          highFreqRolloff: 3820,
          phaseConsistencyScore: 41,
          timelinePoints: [
            { time: 0.0, energy: 0.15, pitch: 138, spectralCentroid: 2800, syntheticRisk: 78 },
            { time: 1.2, energy: 0.24, pitch: 139, spectralCentroid: 2850, syntheticRisk: 86 },
            { time: 2.4, energy: 0.28, pitch: 137, spectralCentroid: 2890, syntheticRisk: 91 },
            { time: 3.6, energy: 0.19, pitch: 138, spectralCentroid: 2820, syntheticRisk: 88 }
          ]
        },
        deepfakeResult: {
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
              id: 'ind-1',
              name: 'Neural Vocoder Phase Artifacts',
              category: 'vocoder',
              detected: true,
              severity: 'high',
              description: 'Characteristic high-frequency phase cancellation patterns found in zero-shot diffusion TTS voice clones.',
              metricValue: '41/100 coherence',
              normalThreshold: '> 70 coherence'
            },
            {
              id: 'ind-2',
              name: 'Prosody & Pitch Micro-Variation',
              category: 'prosody',
              detected: true,
              severity: 'high',
              description: 'Unnatural pitch stability across multi-syllable sentences without organic breath inflections.',
              metricValue: '0.21% jitter (Unnatural)',
              normalThreshold: '0.8% - 3.5% jitter'
            },
            {
              id: 'ind-3',
              name: 'Spectral Frequency Energy Distribution',
              category: 'spectral',
              detected: true,
              severity: 'medium',
              description: 'Abrupt spectrogram frequency cutoff at 3.8kHz typical of 16kHz resampled TTS models.',
              metricValue: '2840 Hz centroid',
              normalThreshold: '1200 - 2400 Hz'
            }
          ],
          modelInfo: {
            engineName: 'VID-DeepfakeClassifier-DemoProfile',
            version: 'v1.4.0-demo',
            inferenceTimeMs: 68,
            isDemoMode: true,
            disclaimer: 'DEMO DATA: High-risk synthetic voice preset calibrated for cybersecurity demonstration.'
          }
        },
        speakerResult: {
          isEnrolledReferenceAvailable: true,
          referenceSpeakerId: 'spk-ceo-01',
          referenceSpeakerName: 'David Sterling (CEO)',
          speakerMatchScore: 41,
          verificationStatus: 'MISMATCH',
          acousticSimilarity: 43,
          pitchConsistency: 52,
          timbreSimilarity: 38,
          disclaimer: 'Prototype Speaker Verification: Acoustic voiceprint comparison vs reference.'
        },
        riskResult: {
          overallRisk: 'HIGH',
          riskScore: 84,
          calculationBreakdown: {
            syntheticWeight: 48,
            speakerMismatchWeight: 15,
            anomalyWeight: 21,
            confidenceFactor: 89
          },
          summaryExplanation:
            'High Risk Alert: Strong synthetic vocoder artifacts detected alongside a 41% speaker match failure against enrolled CEO voiceprint. Urgent impersonation attempt indicated.',
          explainableKeyFactors: [
            'High synthetic voice probability (88%) flagged by acoustic pattern analysis.',
            'Speaker acoustic profile mismatch (41% similarity vs claimed David Sterling (CEO)).',
            '[VOCODER] Neural Vocoder Phase Artifacts: Characteristic phase cancellation in zero-shot TTS.',
            '[PROSODY] Prosody & Pitch Micro-Variation: Unnatural pitch stability with missing glottal jitter.'
          ],
          recommendedAction: {
            level: 'HIGH',
            primaryAction:
              'Do not rely on voice alone. Verify the request using a trusted independent communication channel before performing sensitive actions.',
            urgentWarning:
              'CRITICAL PROTOCOL: Suspend any funds transfer, password reset, or credential issuance requested during this conversation.',
            detailedProtocol: [
              '1. Immediately initiate Out-Of-Band (OOB) verification via a pre-registered direct phone number or corporate chat.',
              '2. Request a shared corporate duress/challenge-response passphrase if authorized in protocol.',
              '3. Escalate the incident to the Security Operations Center (SOC) with recorded telemetry.',
              '4. Log the target identity and caller metadata in the incident database.'
            ]
          }
        },
        isDemoData: true,
        status: 'ESCALATED',
        targetIdentityClaimed: 'David Sterling (CEO)',
        notes: 'Target was requested to approve a $250,000 emergency overseas vendor wire. Blocked by SOC protocol.',
        tags: ['CEO Fraud', 'Vishing', 'Wire Scam', 'Synthetic Voice']
      },
      {
        id: 'INC-2026-0839',
        timestamp: now - 1000 * 60 * 115, // ~2 hours ago
        audioMetadata: {
          filename: 'it_helpdesk_mfa_reset_call.wav',
          duration: 3.6,
          sampleRate: 16000,
          channels: 1,
          fileSize: 115200,
          format: 'wav',
          timestamp: now - 1000 * 60 * 115
        },
        features: {
          waveform: [-0.2, 0.5, -0.7, 0.6, -0.8, 0.5, -0.3, 0.4, -0.6, 0.7],
          melSpectrogram: [[0.7, 0.8, 0.6], [0.5, 0.6, 0.7]],
          spectralCentroid: 2650,
          spectralBandwidth: 1400,
          zeroCrossingRate: 0.082,
          pitchF0: { mean: 148, min: 145, max: 151, jitter: 0.0034, isVoiced: true },
          energyRMS: 0.19,
          spectralFlatness: 0.024,
          highFreqRolloff: 3700,
          phaseConsistencyScore: 48,
          timelinePoints: [
            { time: 0.0, energy: 0.12, pitch: 147, spectralCentroid: 2600, syntheticRisk: 72 },
            { time: 1.8, energy: 0.22, pitch: 149, spectralCentroid: 2700, syntheticRisk: 79 }
          ]
        },
        deepfakeResult: {
          mode: 'DEMO_PRESET',
          syntheticProbability: 79,
          authenticityScore: 21,
          confidence: 84,
          anomalyFlags: ['Neural vocoder phase artifacts detected', 'Robotic pitch quantization'],
          indicators: [
            {
              id: 'ind-1',
              name: 'Neural Vocoder Phase Artifacts',
              category: 'vocoder',
              detected: true,
              severity: 'high',
              description: 'Vocoder phase jitter patterns detected.',
              metricValue: '48/100 coherence',
              normalThreshold: '> 70 coherence'
            }
          ],
          modelInfo: {
            engineName: 'VID-DeepfakeClassifier-DemoProfile',
            version: 'v1.4.0-demo',
            inferenceTimeMs: 62,
            isDemoMode: true,
            disclaimer: 'DEMO DATA: High-risk synthetic voice preset.'
          }
        },
        speakerResult: {
          isEnrolledReferenceAvailable: true,
          referenceSpeakerId: 'spk-it-03',
          referenceSpeakerName: 'Marcus Vance (VP IT)',
          speakerMatchScore: 36,
          verificationStatus: 'MISMATCH',
          acousticSimilarity: 38,
          pitchConsistency: 44,
          timbreSimilarity: 32,
          disclaimer: 'Prototype Speaker Verification'
        },
        riskResult: {
          overallRisk: 'HIGH',
          riskScore: 78,
          calculationBreakdown: {
            syntheticWeight: 43,
            speakerMismatchWeight: 16,
            anomalyWeight: 19,
            confidenceFactor: 84
          },
          summaryExplanation: 'High Risk Alert: Impersonation attempt targeting IT Helpdesk MFA reset.',
          explainableKeyFactors: [
            'High synthetic voice probability (79%).',
            'Speaker match failure (36%) against Marcus Vance (VP IT).'
          ],
          recommendedAction: {
            level: 'HIGH',
            primaryAction: 'Do not reset credentials or register new MFA devices via voice alone.',
            detailedProtocol: [
              '1. Require in-person or verified supervisor video confirmation.',
              '2. Notify SOC of attempted credential takeover.'
            ]
          }
        },
        isDemoData: true,
        status: 'UNDER_INVESTIGATION',
        targetIdentityClaimed: 'Marcus Vance (VP IT)',
        notes: 'Caller requested an emergency MFA device bypass for VPN access.',
        tags: ['Help Desk', 'MFA Bypass', 'Credential Takeover']
      },
      {
        id: 'INC-2026-0834',
        timestamp: now - 1000 * 60 * 320, // ~5 hours ago
        audioMetadata: {
          filename: 'vendor_support_query.mp3',
          duration: 6.2,
          sampleRate: 16000,
          channels: 1,
          fileSize: 198400,
          format: 'mp3',
          timestamp: now - 1000 * 60 * 320
        },
        features: {
          waveform: [-0.3, 0.4, -0.5, 0.6, -0.4, 0.3, -0.2, 0.5],
          melSpectrogram: [[0.5, 0.6], [0.6, 0.5]],
          spectralCentroid: 1950,
          spectralBandwidth: 1100,
          zeroCrossingRate: 0.065,
          pitchF0: { mean: 165, min: 140, max: 190, jitter: 0.012, isVoiced: true },
          energyRMS: 0.16,
          spectralFlatness: 0.08,
          highFreqRolloff: 3400,
          phaseConsistencyScore: 68,
          timelinePoints: [
            { time: 0.0, energy: 0.14, pitch: 162, spectralCentroid: 1900, syntheticRisk: 42 },
            { time: 3.0, energy: 0.18, pitch: 168, spectralCentroid: 2000, syntheticRisk: 48 }
          ]
        },
        deepfakeResult: {
          mode: 'DEMO_PRESET',
          syntheticProbability: 46,
          authenticityScore: 54,
          confidence: 62,
          anomalyFlags: ['Cellular audio compression artifacts'],
          indicators: [
            {
              id: 'ind-1',
              name: 'Compression & Codec Artifacts',
              category: 'compression',
              detected: true,
              severity: 'medium',
              description: 'Cellular network codec degradation detected.',
              metricValue: 'Degraded SNR',
              normalThreshold: '> 18 dB SNR'
            }
          ],
          modelInfo: {
            engineName: 'VID-DeepfakeClassifier-DemoProfile',
            version: 'v1.4.0-demo',
            inferenceTimeMs: 58,
            isDemoMode: true,
            disclaimer: 'DEMO DATA: Inconclusive/degraded audio sample.'
          }
        },
        speakerResult: {
          isEnrolledReferenceAvailable: false,
          speakerMatchScore: 50,
          verificationStatus: 'NO_REFERENCE',
          acousticSimilarity: 50,
          pitchConsistency: 50,
          timbreSimilarity: 50,
          disclaimer: 'No enrolled voiceprint for external vendor.'
        },
        riskResult: {
          overallRisk: 'MEDIUM',
          riskScore: 51,
          calculationBreakdown: {
            syntheticWeight: 25,
            speakerMismatchWeight: 12,
            anomalyWeight: 14,
            confidenceFactor: 62
          },
          summaryExplanation: 'Medium Risk: Inconclusive acoustic quality due to background noise and compression.',
          explainableKeyFactors: [
            'Elevated synthetic speech probability (46%) due to compression artifacts.',
            'No reference voiceprint on file for caller.'
          ],
          recommendedAction: {
            level: 'MEDIUM',
            primaryAction: 'Perform additional identity verification before fulfilling requested actions.',
            detailedProtocol: [
              '1. Prompt for standard vendor authorization token.',
              '2. Verify purchase order number in ERP system.'
            ]
          }
        },
        isDemoData: true,
        status: 'RESOLVED',
        notes: 'Caller authenticated successfully with secondary vendor passphrase.',
        tags: ['Vendor Support', 'Inconclusive', 'Low SNR']
      },
      {
        id: 'INC-2026-0828',
        timestamp: now - 1000 * 60 * 780, // ~13 hours ago
        audioMetadata: {
          filename: 'board_meeting_cfo_voice_check.wav',
          duration: 5.4,
          sampleRate: 16000,
          channels: 1,
          fileSize: 172800,
          format: 'wav',
          timestamp: now - 1000 * 60 * 780
        },
        features: {
          waveform: [-0.4, 0.6, -0.8, 0.7, -0.6, 0.4, -0.5, 0.7, -0.6],
          melSpectrogram: [[0.3, 0.4, 0.3], [0.4, 0.3, 0.4]],
          spectralCentroid: 2120,
          spectralBandwidth: 1180,
          zeroCrossingRate: 0.058,
          pitchF0: { mean: 194, min: 172, max: 218, jitter: 0.0182, isVoiced: true },
          energyRMS: 0.24,
          spectralFlatness: 0.095,
          highFreqRolloff: 3950,
          phaseConsistencyScore: 88,
          timelinePoints: [
            { time: 0.0, energy: 0.22, pitch: 192, spectralCentroid: 2100, syntheticRisk: 14 },
            { time: 2.5, energy: 0.26, pitch: 196, spectralCentroid: 2140, syntheticRisk: 12 }
          ]
        },
        deepfakeResult: {
          mode: 'DEMO_PRESET',
          syntheticProbability: 12,
          authenticityScore: 90,
          confidence: 88,
          anomalyFlags: [],
          indicators: [],
          modelInfo: {
            engineName: 'VID-DeepfakeClassifier-DemoProfile',
            version: 'v1.4.0-demo',
            inferenceTimeMs: 55,
            isDemoMode: true,
            disclaimer: 'DEMO DATA: Verified genuine human voice preset.'
          }
        },
        speakerResult: {
          isEnrolledReferenceAvailable: true,
          referenceSpeakerId: 'spk-cfo-02',
          referenceSpeakerName: 'Elena Rostova (CFO)',
          speakerMatchScore: 92,
          verificationStatus: 'MATCH',
          acousticSimilarity: 94,
          pitchConsistency: 91,
          timbreSimilarity: 91,
          disclaimer: 'Prototype Speaker Verification: High match confidence.'
        },
        riskResult: {
          overallRisk: 'LOW',
          riskScore: 14,
          calculationBreakdown: {
            syntheticWeight: 7,
            speakerMismatchWeight: 2,
            anomalyWeight: 5,
            confidenceFactor: 88
          },
          summaryExplanation: 'Low Risk: Voice matches authentic human biometric baseline and enrolled CFO profile.',
          explainableKeyFactors: [
            'Acoustic harmonics, prosody variation, and phase alignment match authentic human speech baseline.',
            'Speaker verification confirmed match (92%) with Elena Rostova (CFO).'
          ],
          recommendedAction: {
            level: 'LOW',
            primaryAction: 'Continue normal interaction according to standard operating procedures.',
            detailedProtocol: ['1. Standard operational identity verification guidelines apply.']
          }
        },
        isDemoData: true,
        status: 'BENIGN',
        targetIdentityClaimed: 'Elena Rostova (CFO)',
        notes: 'Routine quarterly budget authorization conference call.',
        tags: ['Legitimate', 'Executive Verified', 'Low Risk']
      }
    ];

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeds));
    } catch (e) {
      console.warn('Failed to write seed incidents to localStorage', e);
    }
  }

  getAllIncidents(): VoiceAnalysisRecord[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  getIncidentById(id: string): VoiceAnalysisRecord | undefined {
    return this.getAllIncidents().find((inc) => inc.id === id);
  }

  saveIncident(record: VoiceAnalysisRecord): VoiceAnalysisRecord {
    const list = this.getAllIncidents();
    const existingIdx = list.findIndex((i) => i.id === record.id);
    if (existingIdx >= 0) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('Could not save incident to localStorage', e);
    }
    return record;
  }

  deleteIncident(id: string): boolean {
    const list = this.getAllIncidents().filter((i) => i.id !== id);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  updateIncidentStatus(id: string, status: IncidentStatus, notes?: string): boolean {
    const list = this.getAllIncidents();
    const target = list.find((i) => i.id === id);
    if (target) {
      target.status = status;
      if (notes !== undefined) target.notes = notes;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  /**
   * Generates High-Level SOC Summary Metrics
   */
  getSOCMetrics() {
    const incidents = this.getAllIncidents();
    const totalAnalyses = incidents.length;
    const suspiciousCount = incidents.filter((i) => i.riskResult.overallRisk === 'MEDIUM' || i.riskResult.overallRisk === 'HIGH').length;
    const highRiskCount = incidents.filter((i) => i.riskResult.overallRisk === 'HIGH').length;
    const avgRiskScore = totalAnalyses > 0
      ? Math.round(incidents.reduce((sum, i) => sum + i.riskResult.riskScore, 0) / totalAnalyses)
      : 0;

    let currentMonitoringStatus: 'NORMAL' | 'ELEVATED' | 'HIGH_ALERT' = 'NORMAL';
    if (highRiskCount >= 2) currentMonitoringStatus = 'HIGH_ALERT';
    else if (suspiciousCount >= 1) currentMonitoringStatus = 'ELEVATED';

    return {
      totalAnalyses,
      suspiciousCount,
      highRiskCount,
      avgRiskScore,
      currentMonitoringStatus
    };
  }

  /**
   * Generates time-series risk trend data for Recharts
   */
  getRiskTimeline() {
    const incidents = this.getAllIncidents();
    return incidents
      .slice(0, 10)
      .reverse()
      .map((inc) => ({
        time: new Date(inc.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        riskScore: inc.riskResult.riskScore,
        syntheticProbability: inc.deepfakeResult.syntheticProbability,
        riskLevel: inc.riskResult.overallRisk,
        title: inc.audioMetadata.filename.slice(0, 18)
      }));
  }
}
