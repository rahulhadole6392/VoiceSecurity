
import {
  VoiceAnalysisRecord,
  EnrolledSpeaker,
  IncidentStatus
} from '../types';

export class BackendApiClient {

  private static baseUrl = import.meta.env.VITE_MODEL1_API_URL || 'http://127.0.0.1:5000';

  static async checkHealth(): Promise<{
    status: string;
    version?: string;
    device?: string;
    models?: {
      model1_ecapa?: boolean;
      model2_rf?: boolean;
      dsp_forensics?: boolean;
    };
    enrolled_speakers?: string[];
  } | null> {

    try {

      const res = await fetch(
        this.baseUrl + '/health'
      );

      if (res.ok) {
        return await res.json();
      }

      const rootRes = await fetch(
        this.baseUrl + '/'
      );

      if (rootRes.ok) {
        return await rootRes.json();
      }

      return null;

    } catch {

      return null;

    }
  }


  static getStreamUrl(): string {
    return this.baseUrl + '/api/stream';
  }

  static async analyzeAudio(
    audioBlobOrFile: Blob | File,
    filename: string,
    referenceSpeakerId?: string,
    claimedIdentity?: string,
    orgProfile?: 'bank' | 'enterprise' | 'consumer',
    contextFlags?: string[]
  ): Promise<VoiceAnalysisRecord> {

    const formData = new FormData();

    const fileToUpload =
      audioBlobOrFile instanceof File
        ? audioBlobOrFile
        : new File(
            [audioBlobOrFile],
            filename,
            {
              type:
                audioBlobOrFile.type ||
                'audio/wav'
            }
          );

    formData.append(
      'audio_file',
      fileToUpload,
      filename
    );

    if (referenceSpeakerId) {

      formData.append(
        'reference_speaker_id',
        referenceSpeakerId
      );

    }

    if (claimedIdentity) {

      formData.append(
        'claimed_identity',
        claimedIdentity
      );

    }

    if (orgProfile) {
      formData.append('org_profile', orgProfile);
    }

    if (contextFlags && contextFlags.length > 0) {
      formData.append('context_flags', JSON.stringify(contextFlags));
    }

    const response = await fetch(
      this.baseUrl + '/api/analyze',
      {
        method: 'POST',
        body: formData,
      }
    );

    if (!response.ok) {

      let errorMsg =
        'Server error ' +
        response.status +
        ': ' +
        response.statusText;

      try {

        const errorJson =
          await response.json();

        if (errorJson.detail) {

          errorMsg =
            typeof errorJson.detail === 'string'
              ? errorJson.detail
              : JSON.stringify(
                  errorJson.detail
                );

        }

      } catch {

        // Use default error message

      }

      throw new Error(errorMsg);
    }

    return await response.json();
  }


  /**
   * Model 1 - Multilingual Speaker Identification
   *
   * POST /model1/identify
   */
  static async identifySpeaker(
    audioBlob: Blob
  ): Promise<any> {

    const formData = new FormData();

    formData.append(
      'audio',
      audioBlob,
      'live_chunk.webm'
    );

    const response = await fetch(
  this.baseUrl + '/model1/identify',
      {
        method: 'POST',
        body: formData,
      }
    );

    if (!response.ok) {

      let errorMessage =
        'Model 1 error ' +
        response.status;

      try {

        const errorJson =
          await response.json();

        if (errorJson.message) {

          errorMessage =
            errorJson.message;

        }

      } catch {

        // Keep default error message

      }

      throw new Error(
        errorMessage
      );
    }

    return await response.json();
  }


  static async getIncidents(): Promise<
    VoiceAnalysisRecord[]
  > {

    const response = await fetch(
      this.baseUrl + '/api/incidents'
    );

    if (!response.ok) {

      throw new Error(
        'Failed to fetch incidents: ' +
        response.statusText
      );

    }

    return await response.json();
  }


  static async saveIncident(
    record: VoiceAnalysisRecord
  ): Promise<VoiceAnalysisRecord> {

    const response = await fetch(
      this.baseUrl + '/api/incidents',
      {
        method: 'POST',

        headers: {
          'Content-Type':
            'application/json',
        },

        body: JSON.stringify(
          record
        ),
      }
    );

    if (!response.ok) {

      throw new Error(
        'Failed to save incident: ' +
        response.statusText
      );

    }

    return await response.json();
  }


  static async updateIncidentStatus(
    id: string,
    status: IncidentStatus
  ): Promise<VoiceAnalysisRecord> {

    const response = await fetch(
      this.baseUrl +
      '/api/incidents/' +
      id,
      {
        method: 'PATCH',

        headers: {
          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
          status
        }),
      }
    );

    if (!response.ok) {

      throw new Error(
        'Failed to update incident: ' +
        response.statusText
      );

    }

    return await response.json();
  }


  static async deleteIncident(
    id: string
  ): Promise<boolean> {

    const response = await fetch(
      this.baseUrl +
      '/api/incidents/' +
      id,
      {
        method: 'DELETE',
      }
    );

    return response.ok;
  }


  static async getSpeakers(): Promise<
    EnrolledSpeaker[]
  > {

    const response = await fetch(
      this.baseUrl + '/api/speakers'
    );

    if (!response.ok) {

      throw new Error(
        'Failed to fetch speakers: ' +
        response.statusText
      );

    }

    return await response.json();
  }


  static async enrollSpeaker(
    speaker: Omit<
      EnrolledSpeaker,
      'id' | 'enrolledAt'
    >
  ): Promise<EnrolledSpeaker> {

    const response = await fetch(
      this.baseUrl + '/api/speakers',
      {
        method: 'POST',

        headers: {
          'Content-Type':
            'application/json',
        },

        body: JSON.stringify(
          speaker
        ),
      }
    );

    if (!response.ok) {

      throw new Error(
        'Failed to enroll speaker: ' +
        response.statusText
      );

    }

    return await response.json();
  }

}
