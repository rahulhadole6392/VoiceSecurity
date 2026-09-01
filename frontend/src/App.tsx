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
import { IncidentDatabase } from './services/incidentDatabase';
import { SpeakerVerificationService } from './services/speakerVerification';
import { DemoPresetCase } from './services/demoPresets';
import { VoiceAnalysisRecord, EnrolledSpeaker, SystemSettings, IncidentStatus } from './types';
import { BackendApiClient } from './services/apiClient';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [incidents, setIncidents] = useState<VoiceAnalysisRecord[]>([]);
  const [enrolledSpeakers, setEnrolledSpeakers] = useState<EnrolledSpeaker[]>([]);
  const [selectedIncidentForModal, setSelectedIncidentForModal] = useState<VoiceAnalysisRecord | null>(null);
  const [presetToLoadInAnalyzer, setPresetToLoadInAnalyzer] = useState<DemoPresetCase | null>(null);
  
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
      mediumRiskThreshold: 40,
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
    </div>
  );
}
