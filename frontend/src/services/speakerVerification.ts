import { AudioFeatures, EnrolledSpeaker, SpeakerVerificationResult, VerificationStatus } from '../types';

export class SpeakerVerificationService {
  private static instance: SpeakerVerificationService;
  private enrolledSpeakers: Map<string, EnrolledSpeaker> = new Map();

  private constructor() {
    this.seedDefaultSpeakers();
  }

  static getInstance(): SpeakerVerificationService {
    if (!SpeakerVerificationService.instance) {
      SpeakerVerificationService.instance = new SpeakerVerificationService();
    }
    return SpeakerVerificationService.instance;
  }

  private seedDefaultSpeakers() {
    const defaultSpeakers: EnrolledSpeaker[] = [
      {
        id: 'spk-ceo-01',
        name: 'David Sterling',
        role: 'Chief Executive Officer (CEO)',
        department: 'Executive Board',
        enrolledAt: Date.now() - 86400000 * 30,
        sampleDuration: 18.5,
        features: {
          meanPitch: 125, // Deep baritone
          spectralCentroid: 1680,
          mfccProfile: [0.82, 0.45, -0.32, 0.18, 0.54, -0.12, 0.05, 0.22]
        }
      },
      {
        id: 'spk-cfo-02',
        name: 'Elena Rostova',
        role: 'Chief Financial Officer (CFO)',
        department: 'Corporate Treasury',
        enrolledAt: Date.now() - 86400000 * 14,
        sampleDuration: 24.0,
        features: {
          meanPitch: 195, // Mezzo-soprano
          spectralCentroid: 2150,
          mfccProfile: [0.65, 0.72, -0.15, 0.44, 0.28, 0.08, -0.19, 0.31]
        }
      },
      {
        id: 'spk-it-03',
        name: 'Marcus Vance',
        role: 'VP of Infrastructure & Security',
        department: 'Global IT & SOC',
        enrolledAt: Date.now() - 86400000 * 7,
        sampleDuration: 15.2,
        features: {
          meanPitch: 142,
          spectralCentroid: 1890,
          mfccProfile: [0.74, 0.58, -0.22, 0.31, 0.41, -0.04, 0.12, 0.15]
        }
      }
    ];

    defaultSpeakers.forEach((s) => this.enrolledSpeakers.set(s.id, s));
  }

  getEnrolledSpeakers(): EnrolledSpeaker[] {
    return Array.from(this.enrolledSpeakers.values());
  }

  getSpeakerById(id: string): EnrolledSpeaker | undefined {
    return this.enrolledSpeakers.get(id);
  }

  enrollSpeaker(speaker: Omit<EnrolledSpeaker, 'id' | 'enrolledAt'>): EnrolledSpeaker {
    const id = `spk-${Date.now()}`;
    const enrolled: EnrolledSpeaker = {
      ...speaker,
      id,
      enrolledAt: Date.now()
    };
    this.enrolledSpeakers.set(id, enrolled);
    return enrolled;
  }

  /**
   * Verifies target voice against an enrolled reference speaker
   */
  async verifySpeaker(
    features: AudioFeatures,
    referenceSpeakerId?: string,
    forcedMatchScore?: number
  ): Promise<SpeakerVerificationResult> {
    const disclaimer =
      'Prototype Speaker Verification: Compares acoustic timbre and pitch statistics against enrolled reference voiceprints. This prototype does not replace certified biometric multi-factor authentication.';

    if (!referenceSpeakerId) {
      return {
        isEnrolledReferenceAvailable: false,
        speakerMatchScore: 50,
        verificationStatus: 'NO_REFERENCE',
        acousticSimilarity: 50,
        pitchConsistency: 50,
        timbreSimilarity: 50,
        disclaimer
      };
    }

    const speaker = this.enrolledSpeakers.get(referenceSpeakerId);
    if (!speaker) {
      return {
        isEnrolledReferenceAvailable: false,
        speakerMatchScore: 50,
        verificationStatus: 'NO_REFERENCE',
        acousticSimilarity: 50,
        pitchConsistency: 50,
        timbreSimilarity: 50,
        disclaimer
      };
    }

    // If forced match score provided (e.g. from preset simulation)
    if (typeof forcedMatchScore === 'number') {
      const match = forcedMatchScore;
      let status: VerificationStatus = 'INCONCLUSIVE';
      if (match >= 75) status = 'MATCH';
      else if (match < 45) status = 'MISMATCH';

      return {
        isEnrolledReferenceAvailable: true,
        referenceSpeakerId: speaker.id,
        referenceSpeakerName: `${speaker.name} (${speaker.role})`,
        speakerMatchScore: match,
        verificationStatus: status,
        acousticSimilarity: Math.min(100, Math.max(10, match + Math.round((Math.random() - 0.5) * 6))),
        pitchConsistency: Math.min(100, Math.max(10, match + Math.round((Math.random() - 0.5) * 8))),
        timbreSimilarity: Math.min(100, Math.max(10, match - Math.round((Math.random() - 0.5) * 4))),
        disclaimer
      };
    }

    // Calculate Acoustic Similarity
    // 1. Pitch distance
    const targetPitch = features.pitchF0.mean || 150;
    const refPitch = speaker.features.meanPitch;
    const pitchDiffRatio = Math.abs(targetPitch - refPitch) / Math.max(refPitch, 1);
    const pitchConsistency = Math.max(10, Math.min(100, Math.round((1 - pitchDiffRatio) * 100)));

    // 2. Formant / Centroid distance
    const targetCentroid = features.spectralCentroid || 1800;
    const refCentroid = speaker.features.spectralCentroid;
    const centroidDiff = Math.abs(targetCentroid - refCentroid) / Math.max(refCentroid, 1);
    const timbreSimilarity = Math.max(10, Math.min(100, Math.round((1 - centroidDiff * 1.2) * 100)));

    // 3. Combined Acoustic Similarity
    const acousticSimilarity = Math.round(pitchConsistency * 0.45 + timbreSimilarity * 0.55);
    const speakerMatchScore = acousticSimilarity;

    let verificationStatus: VerificationStatus = 'INCONCLUSIVE';
    if (speakerMatchScore >= 75) {
      verificationStatus = 'MATCH';
    } else if (speakerMatchScore <= 45) {
      verificationStatus = 'MISMATCH';
    }

    return {
      isEnrolledReferenceAvailable: true,
      referenceSpeakerId: speaker.id,
      referenceSpeakerName: `${speaker.name} (${speaker.role})`,
      speakerMatchScore,
      verificationStatus,
      acousticSimilarity,
      pitchConsistency,
      timbreSimilarity,
      disclaimer
    };
  }
}
