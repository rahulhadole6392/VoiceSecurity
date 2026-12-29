import {
  DeepfakeDetectionResult,
  RiskAssessmentResult,
  RiskLevel,
  SecurityRecommendation,
  SpeakerVerificationResult
} from '../types';

export class RiskEngine {
  private static instance: RiskEngine;

  static getInstance(): RiskEngine {
    if (!RiskEngine.instance) {
      RiskEngine.instance = new RiskEngine();
    }
    return RiskEngine.instance;
  }

  /**
   * Evaluates overall impersonation attack risk by fusing synthetic speech indicators,
   * speaker verification match, and acoustic anomaly signals.
   */
  evaluateRisk(
    deepfakeResult: DeepfakeDetectionResult,
    speakerResult: SpeakerVerificationResult,
    thresholds: { medium: number; high: number } = { medium: 45, high: 70 }
  ): RiskAssessmentResult {
    const syntheticProb = deepfakeResult.syntheticProbability;
    const confidence = deepfakeResult.confidence / 100;
    
    // Speaker mismatch score: if no reference speaker enrolled, default neutral (50)
    let speakerMismatch = 30; // neutral default
    if (speakerResult.isEnrolledReferenceAvailable) {
      speakerMismatch = 100 - speakerResult.speakerMatchScore;
    }

    // Anomaly count impact
    const activeIndicators = deepfakeResult.indicators.filter((ind) => ind.detected);
    const highSevCount = activeIndicators.filter((ind) => ind.severity === 'high').length;
    const medSevCount = activeIndicators.filter((ind) => ind.severity === 'medium').length;
    const anomalyRaw = Math.min(100, highSevCount * 35 + medSevCount * 18);

    // Weighted mathematical fusion
    // Synthetic Detection: 55%, Speaker Mismatch: 25%, Acoustic Anomalies: 20%
    const syntheticWeight = Math.round(syntheticProb * 0.55);
    const speakerMismatchWeight = Math.round(speakerMismatch * 0.25);
    const anomalyWeight = Math.round(anomalyRaw * 0.20);

    let rawScore = (syntheticWeight + speakerMismatchWeight + anomalyWeight);

    // Adjust by analysis confidence: low confidence tempers extreme scores toward median
    if (confidence < 0.7) {
      const dampener = (0.7 - confidence) * 30;
      rawScore = rawScore > 50 ? rawScore - dampener : rawScore + dampener;
    }

    const riskScore = Math.min(99, Math.max(1, Math.round(rawScore)));

    // Determine Risk Level
    let overallRisk: RiskLevel = 'LOW';
    if (riskScore >= thresholds.high) {
      overallRisk = 'HIGH';
    } else if (riskScore >= thresholds.medium) {
      overallRisk = 'MEDIUM';
    }

    // Generate Explainable Factors
    const explainableKeyFactors: string[] = [];
    if (syntheticProb >= 65) {
      explainableKeyFactors.push(`High synthetic voice probability (${syntheticProb}%) flagged by acoustic pattern analysis.`);
    } else if (syntheticProb >= 35) {
      explainableKeyFactors.push(`Elevated synthetic speech probability (${syntheticProb}%) detected in audio spectrum.`);
    }

    if (speakerResult.isEnrolledReferenceAvailable && speakerResult.speakerMatchScore < 50) {
      explainableKeyFactors.push(
        `Speaker acoustic profile mismatch (${speakerResult.speakerMatchScore}% similarity vs claimed ${speakerResult.referenceSpeakerName}).`
      );
    }

    activeIndicators.forEach((ind) => {
      if (ind.severity === 'high' || ind.severity === 'medium') {
        explainableKeyFactors.push(`[${ind.category.toUpperCase()}] ${ind.name}: ${ind.description}`);
      }
    });

    if (explainableKeyFactors.length === 0) {
      explainableKeyFactors.push('Acoustic harmonics, prosody variation, and phase alignment match authentic human speech baseline.');
    }

    // Generate Summary Explanation
    let summaryExplanation = '';
    if (overallRisk === 'HIGH') {
      summaryExplanation =
        'High Risk Alert: Multiple strong acoustic anomalies and synthetic voice indicators were detected. The voice exhibits markers consistent with AI voice cloning tools or neural vocoders.';
    } else if (overallRisk === 'MEDIUM') {
      summaryExplanation =
        'Medium Risk Warning: Inconclusive acoustic indicators or elevated voice variation detected. The audio exhibits anomalies that warrant secondary confirmation before proceeding with sensitive operations.';
    } else {
      summaryExplanation =
        'Low Risk: Voice sample demonstrates natural acoustic prosody, organic vocal cord jitter, and continuous harmonic phase coherence with no significant deepfake indicators.';
    }

    // Generate Security Recommendations
    const recommendedAction = this.generateRecommendation(overallRisk);

    return {
      overallRisk,
      riskScore,
      calculationBreakdown: {
        syntheticWeight,
        speakerMismatchWeight,
        anomalyWeight,
        confidenceFactor: Math.round(confidence * 100)
      },
      summaryExplanation,
      explainableKeyFactors,
      recommendedAction
    };
  }

  private generateRecommendation(level: RiskLevel): SecurityRecommendation {
    switch (level) {
      case 'HIGH':
        return {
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
        };
      case 'MEDIUM':
        return {
          level: 'MEDIUM',
          primaryAction: 'Perform additional identity verification before fulfilling requested actions.',
          detailedProtocol: [
            '1. Prompt the speaker for secondary authentication (MFA push notification or pre-shared security questions).',
            '2. Ask the speaker an unscripted, context-specific question that an automated voice clone script cannot anticipate.',
            '3. Monitor subsequent audio frames for consistent prosody and natural pauses.',
            '4. Note the interaction for audit logging if sensitive data was requested.'
          ]
        };
      case 'LOW':
      default:
        return {
          level: 'LOW',
          primaryAction: 'Continue normal interaction according to standard operating procedures.',
          detailedProtocol: [
            '1. Maintain standard situational security awareness.',
            '2. Standard identity verification policies apply for high-value transactions.',
            '3. Routine telemetry logged for baseline reference.'
          ]
        };
    }
  }
}
