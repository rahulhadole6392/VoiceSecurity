/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { DashboardView } from './components/views/DashboardView';
import { VoiceAnalyzerView } from './components/views/VoiceAnalyzerView';
import { LiveDetectionView } from './components/views/LiveDetectionView';
import { DetectionHistoryView } from './components/views/DetectionHistoryView';
import { SpeakerProfilesView } from './components/views/SpeakerProfilesView';
import { AboutView } from './components/views/AboutView';
import { SettingsView } from './components/views/SettingsView';
import { IncidentDetailsModal } from './components/views/IncidentDetailsModal';
import { PhoneTapQrModal } from './components/layout/PhoneTapQrModal';
import { IncidentDatabase } from './services/incidentDatabase';
import { SpeakerVerificationService } from './services/speakerVerification';
import { DemoPresetCase } from './services/demoPresets';
import { VoiceAnalysisRecord, EnrolledSpeaker, SystemSettings, IncidentStatus } from './types';
import { BackendApiClient } from './services/apiClient';

interface LiveToast {
  id: string;
  kind: 'analysis' | 'enroll';
  message: string;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  record?: VoiceAnalysisRecord;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [incidents, setIncidents] = useState<VoiceAnalysisRecord[]>([]);
  const [enrolledSpeakers, setEnrolledSpeakers] = useState<EnrolledSpeaker[]>([]);
  const [selectedIncidentForModal, setSelectedIncidentForModal] = useState<VoiceAnalysisRecord | null>(null);
  const [presetToLoadInAnalyzer, setPresetToLoadInAnalyzer] = useState<DemoPresetCase | null>(null);
  const [externalRecordForAnalyzer, setExternalRecordForAnalyzer] = useState<VoiceAnalysisRecord | null>(null);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [healthRefreshKey, setHealthRefreshKey] = useState<number>(0);
  const [showPhoneTapModal, setShowPhoneTapModal] = useState<boolean>(false);
  const [liveToast, setLiveToast] = useState<LiveToast | null>(null);
  
  const [settings, setSettings] = useState<SystemSettings>(() => {
    const saved = localStorage.getItem('vid_system_settings');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // use defaults
      }
    }
    return {
      highRiskThreshold: 70,
      mediumRiskThreshold: 45,
      externalApiEndpoint: 'http://localhost:8000/api/analyze',
      useExternalModelApi: true,
      autoPurgeAudioBuffers: true,
      noiseGatingEnabled: true
    };
  });

  // Load Initial Incidents & Enrolled Speakers (Local + Backend sync)
  useEffect(() => {
    // 1. Instant local load
    const loadedIncidents = IncidentDatabase.getAll();
    setIncidents(loadedIncidents);

    const speakerService = SpeakerVerificationService.getInstance();
    setEnrolledSpeakers(speakerService.getEnrolledSpeakers());

    // 2. Background sync with backend
    const syncWithBackend = async () => {
      try {
        const backendIncidents = await BackendApiClient.getIncidents();
        if (backendIncidents && backendIncidents.length > 0) {
          setIncidents(backendIncidents);
          localStorage.setItem('vid_incidents_db', JSON.stringify(backendIncidents));
        }

        const backendSpeakers = await BackendApiClient.getSpeakers();
        if (backendSpeakers && backendSpeakers.length > 0) {
          setEnrolledSpeakers(backendSpeakers);
        }
      } catch (err) {
        console.log('Backend not yet ready or offline; using local database.');
      }
    };

    syncWithBackend();
  }, []);

  // Real-time Server-Sent Events (SSE) subscription for Live Phone-Tap sync
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource(BackendApiClient.getStreamUrl());

      es.onopen = () => {
        setSseConnected(true);
      };

      es.onerror = () => {
        setSseConnected(false);
      };

      es.addEventListener('analysis', (event: MessageEvent) => {
        try {
          const rec: VoiceAnalysisRecord = JSON.parse(event.data);
          setIncidents((prev) => {
            const next = [rec, ...prev.filter((i) => i.id !== rec.id)];
            try {
              localStorage.setItem('vid_incidents_db', JSON.stringify(next));
            } catch {
              // ignore quota issues
            }
            return next;
          });
          const score = rec.riskResult?.riskScore ?? 0;
          const level = rec.riskResult?.overallRisk ?? 'LOW';
          setLiveToast({
            id: `toast-${Date.now()}`,
            kind: 'analysis',
            message: `📱 Live Phone Tap Received — Risk: ${score}/100 (${level})`,
            riskLevel: level,
            record: rec
          });
        } catch (err) {
          console.warn('Failed to parse SSE analysis event:', err);
        }
      });

      es.addEventListener('enroll', (event: MessageEvent) => {
        try {
          const spk = JSON.parse(event.data);
          setLiveToast({
            id: `toast-${Date.now()}`,
            kind: 'enroll',
            message: `🎙️ New Voiceprint Enrolled: ${spk?.name || 'Guest'}`
          });
          setHealthRefreshKey((k) => k + 1);
          BackendApiClient.getSpeakers()
            .then((list) => {
              if (list && list.length > 0) setEnrolledSpeakers(list);
            })
            .catch(() => {});
        } catch (err) {
          console.warn('Failed to parse SSE enroll event:', err);
        }
      });
    } catch {
      setSseConnected(false);
    }

    return () => {
      if (es) {
        es.close();
      }
      setSseConnected(false);
    };
  }, []);

  // Auto-dismiss non-critical enroll toast after 8s
  useEffect(() => {
    if (!liveToast) return;
    const timeoutMs = liveToast.kind === 'analysis' ? 15000 : 8000;
    const t = window.setTimeout(() => setLiveToast(null), timeoutMs);
    return () => clearTimeout(t);
  }, [liveToast]);

  const handleSaveIncident = async (record: VoiceAnalysisRecord) => {
    const updated = IncidentDatabase.save(record);
    setIncidents(updated);
    try {
      await BackendApiClient.saveIncident(record);
    } catch (e) {
      console.warn('Backend save incident failed, stored locally:', e);
    }
  };

  const handleDeleteIncident = async (id: string) => {
    const updated = IncidentDatabase.delete(id);
    setIncidents(updated);
    if (selectedIncidentForModal?.id === id) {
      setSelectedIncidentForModal(null);
    }
    try {
      await BackendApiClient.deleteIncident(id);
    } catch (e) {
      console.warn('Backend delete incident failed:', e);
    }
  };

  const handleUpdateStatus = async (id: string, status: IncidentStatus) => {
    const updated = IncidentDatabase.updateStatus(id, status);
    setIncidents(updated);
    if (selectedIncidentForModal?.id === id) {
      setSelectedIncidentForModal((prev) => (prev ? { ...prev, status } : null));
    }
    try {
      await BackendApiClient.updateIncidentStatus(id, status);
    } catch (e) {
      console.warn('Backend update incident status failed:', e);
    }
  };

  const handleEnrollSpeaker = async (newSpeakerData: Omit<EnrolledSpeaker, 'id' | 'enrolledAt'>) => {
    const speakerService = SpeakerVerificationService.getInstance();
    speakerService.enrollSpeaker(newSpeakerData);
    setEnrolledSpeakers(speakerService.getEnrolledSpeakers());
    try {
      await BackendApiClient.enrollSpeaker(newSpeakerData);
    } catch (e) {
      console.warn('Backend speaker enrollment failed:', e);
    }
  };

  const handleSaveSettings = (newSettings: SystemSettings) => {
    setSettings(newSettings);
    localStorage.setItem('vid_system_settings', JSON.stringify(newSettings));
  };

  const handleResetDatabase = () => {
    const reset = IncidentDatabase.resetToDefaults();
    setIncidents(reset);
  };

  const handleSelectPreset = (preset: DemoPresetCase) => {
    setPresetToLoadInAnalyzer(preset);
    setActiveTab('analyzer');
  };

  // Calculate high risk count for alerts badge
  const highRiskCount = incidents.filter((i) => i.riskResult.overallRisk === 'HIGH').length;

  return (
    <div className="flex h-screen bg-[#0a0a0a] text-zinc-100 overflow-hidden font-sans selection:bg-[#e0ff00] selection:text-black">
      {/* Navigation Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        incidentCount={incidents.length}
        highRiskCount={highRiskCount}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Header */}
        <Header
          activeTab={activeTab}
          onSelectPreset={handleSelectPreset}
          highRiskCount={highRiskCount}
          sseConnected={sseConnected}
          healthRefreshKey={healthRefreshKey}
          onOpenPhoneTap={() => setShowPhoneTapModal(true)}
          onNavigateIncidents={() => setActiveTab('incidents')}
        />

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 bg-[#0a0a0a]">
          <div className="max-w-7xl mx-auto pb-12">
            {activeTab === 'dashboard' && (
              <DashboardView
                incidents={incidents}
                onOpenAnalyzer={() => setActiveTab('analyzer')}
                onOpenLiveDetection={() => setActiveTab('live-detection')}
                onViewIncident={(inc) => setSelectedIncidentForModal(inc)}
              />
            )}

            {activeTab === 'analyzer' && (
              <VoiceAnalyzerView
                onSaveIncident={handleSaveIncident}
                enrolledSpeakers={enrolledSpeakers}
                initialPreset={presetToLoadInAnalyzer}
                onClearInitialPreset={() => setPresetToLoadInAnalyzer(null)}
                externalRecord={externalRecordForAnalyzer}
                onClearExternalRecord={() => setExternalRecordForAnalyzer(null)}
              />
            )}

            {activeTab === 'live-detection' && (
              <LiveDetectionView onSaveIncident={handleSaveIncident} />
            )}

            {activeTab === 'incidents' && (
              <DetectionHistoryView
                incidents={incidents}
                onViewIncident={(inc) => setSelectedIncidentForModal(inc)}
                onDeleteIncident={handleDeleteIncident}
                onUpdateStatus={handleUpdateStatus}
              />
            )}

            {activeTab === 'speakers' && (
              <SpeakerProfilesView
                speakers={enrolledSpeakers}
                onEnrollSpeaker={handleEnrollSpeaker}
              />
            )}

            {activeTab === 'about' && <AboutView />}

            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                onSaveSettings={handleSaveSettings}
                onResetDatabase={handleResetDatabase}
              />
            )}
          </div>
        </main>
      </div>

      {/* Incident Details Modal */}
      {selectedIncidentForModal && (
        <IncidentDetailsModal
          incident={selectedIncidentForModal}
          onClose={() => setSelectedIncidentForModal(null)}
        />
      )}

      {/* Offline Phone-Tap QR Modal */}
      <PhoneTapQrModal
        isOpen={showPhoneTapModal}
        onClose={() => setShowPhoneTapModal(false)}
        sseConnected={sseConnected}
      />

      {/* High-contrast Live SSE Toast */}
      {liveToast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-md w-[calc(100%-2.5rem)] p-4 brutalist-border border-2 shadow-2xl flex flex-col gap-3 ${
            liveToast.kind === 'analysis' && liveToast.riskLevel === 'HIGH'
              ? 'bg-[#1a0a0a] border-[#ff4d00] text-white'
              : liveToast.kind === 'analysis' && liveToast.riskLevel === 'MEDIUM'
              ? 'bg-[#1a1506] border-amber-400 text-white'
              : 'bg-[#0B1120] border-[#38BDF8] text-white'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="text-xs font-mono font-black tracking-wide leading-snug">
              {liveToast.message}
            </div>
            <button
              onClick={() => setLiveToast(null)}
              className="text-xs font-mono text-zinc-400 hover:text-white px-1 cursor-pointer"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
          {liveToast.kind === 'analysis' && liveToast.record && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const target = liveToast.record!;
                  setExternalRecordForAnalyzer(target);
                  setActiveTab('analyzer');
                  setLiveToast(null);
                }}
                className="px-3 py-1.5 bg-[#e0ff00] hover:bg-white text-black text-[11px] font-mono font-black uppercase tracking-wider cursor-pointer"
              >
                Inspect Report
              </button>
              <button
                onClick={() => {
                  const target = liveToast.record!;
                  setSelectedIncidentForModal(target);
                  setLiveToast(null);
                }}
                className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-600 text-zinc-200 text-[11px] font-mono font-bold uppercase tracking-wider cursor-pointer"
              >
                Quick Modal
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
