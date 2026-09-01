import React, { useState } from 'react';
import { Users, UserPlus, UserCheck, Shield, Mic, CheckCircle2, AlertCircle } from 'lucide-react';
import { EnrolledSpeaker } from '../../types';

interface SpeakerProfilesViewProps {
  speakers: EnrolledSpeaker[];
  onEnrollSpeaker: (speaker: Omit<EnrolledSpeaker, 'id' | 'enrolledAt'>) => void;
}

export const SpeakerProfilesView: React.FC<SpeakerProfilesViewProps> = ({
  speakers,
  onEnrollSpeaker
}) => {
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [department, setDepartment] = useState('');
  const [pitch, setPitch] = useState('145');
  const [centroid, setCentroid] = useState('1850');

  const handleSubmitEnroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !role) return;

    onEnrollSpeaker({
      name,
      role,
      department: department || 'General Executive',
      sampleDuration: 15.0,
      features: {
        meanPitch: Number(pitch) || 150,
        spectralCentroid: Number(centroid) || 1800,
        mfccProfile: [0.72, 0.54, -0.22, 0.35, 0.41, -0.05, 0.12, 0.2]
      }
    });

    setName('');
    setRole('');
    setDepartment('');
    setShowEnrollModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[9px] font-mono font-black uppercase tracking-[0.2em] bg-[#e0ff00] text-black">
              BIOMETRIC DIRECTORY
            </span>
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
              Acoustic Baseline Targets
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase italic tracking-tighter text-white flex items-center gap-2">
            <span>Voiceprint</span>
            <span className="text-[#e0ff00]">Profiles</span>
          </h2>
          <p className="text-xs text-zinc-400 font-medium mt-0.5">
            Reference acoustic profiles used to detect vocal impersonation and speaker acoustic mismatches.
          </p>
        </div>

        <button
          onClick={() => setShowEnrollModal(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-[#e0ff00] hover:bg-white text-black text-xs font-mono font-black uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(224,255,0,0.3)] self-start md:self-auto cursor-pointer"
        >
          <UserPlus className="w-4 h-4 stroke-[2.5]" />
          <span>Enroll New Reference Speaker</span>
        </button>
      </div>

      {/* Speaker Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {speakers.map((spk) => (
          <div
            key={spk.id}
            className="bg-zinc-950 brutalist-border p-6 flex flex-col justify-between hover:border-[#e0ff00] transition-all group"
          >
            <div>
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-zinc-900 border-2 border-zinc-700 flex items-center justify-center text-[#e0ff00] font-black font-mono text-base group-hover:border-[#e0ff00] transition-colors">
                    {spk.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-black text-base uppercase text-white tracking-wider">{spk.name}</h3>
                    <div className="text-xs text-[#e0ff00] font-mono font-bold">{spk.role}</div>
                  </div>
                </div>
                <span className="text-[9px] font-mono font-black uppercase px-2 py-0.5 bg-zinc-900 text-zinc-300 border border-zinc-700">
                  {spk.department}
                </span>
              </div>

              <div className="space-y-2 mt-4 pt-3 border-t-2 border-zinc-800 text-xs font-mono text-zinc-300">
                <div className="flex justify-between">
                  <span className="text-zinc-400 uppercase font-bold text-[11px]">Enrolled Pitch (F0):</span>
                  <span className="font-black text-white">{spk.features.meanPitch} Hz</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400 uppercase font-bold text-[11px]">Spectral Formant:</span>
                  <span className="font-black text-white">{spk.features.spectralCentroid} Hz</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400 uppercase font-bold text-[11px]">Reference Sample:</span>
                  <span className="text-zinc-300 font-bold">{spk.sampleDuration.toFixed(1)}s verified</span>
                </div>
              </div>

              {/* MFCC Vector Mini Bar */}
              <div className="mt-4">
                <div className="text-[10px] font-mono font-black uppercase text-zinc-400 mb-1.5">
                  Acoustic MFCC Signature Vector:
                </div>
                <div className="flex items-center gap-1 h-3.5 bg-zinc-900 p-0.5 border border-zinc-800">
                  {spk.features.mfccProfile.map((val, idx) => (
                    <div
                      key={idx}
                      className="flex-1 bg-[#e0ff00] h-full"
                      style={{ opacity: Math.max(0.25, Math.abs(val)) }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-zinc-800 flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span className="uppercase font-bold text-[10px]">Enrollment: Active</span>
              <span className="text-emerald-400 flex items-center gap-1 font-bold">
                <UserCheck className="w-3.5 h-3.5 stroke-[2.5]" /> VERIFIED
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Advisory Notice */}
      <div className="bg-zinc-950 brutalist-border p-4 text-xs font-mono text-zinc-400 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-[#e0ff00] flex-shrink-0 mt-0.5" />
        <span>
          <strong className="text-white">Biometric Limitation Note:</strong> Speaker verification voiceprints in this prototype measure pitch and spectral centroid distance. Voice similarity alone does not equal cryptographic proof of identity.
        </span>
      </div>

      {/* Enrollment Modal */}
      {showEnrollModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
          <div className="bg-zinc-950 brutalist-border max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-black uppercase italic tracking-wider text-white mb-1">
              Enroll Reference Voiceprint
            </h3>
            <p className="text-xs text-zinc-400 font-mono mb-4">
              Add a trusted executive or personnel profile to reference during impersonation checks.
            </p>

            <form onSubmit={handleSubmitEnroll} className="space-y-4 text-xs font-mono">
              <div>
                <label className="text-zinc-300 font-black uppercase block mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Sarah Jenkins"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-[#e0ff00]"
                />
              </div>

              <div>
                <label className="text-zinc-300 font-black uppercase block mb-1">Corporate Role</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Chief Technology Officer"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-[#e0ff00]"
                />
              </div>

              <div>
                <label className="text-zinc-300 font-black uppercase block mb-1">Department</label>
                <input
                  type="text"
                  placeholder="e.g., Executive Leadership"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-white placeholder-zinc-500 focus:outline-none focus:border-[#e0ff00]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-zinc-300 font-black uppercase block mb-1">Baseline Pitch (Hz)</label>
                  <input
                    type="number"
                    value={pitch}
                    onChange={(e) => setPitch(e.target.value)}
                    className="w-full bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-white focus:outline-none focus:border-[#e0ff00]"
                  />
                </div>
                <div>
                  <label className="text-zinc-300 font-black uppercase block mb-1">Spectral Centroid (Hz)</label>
                  <input
                    type="number"
                    value={centroid}
                    onChange={(e) => setCentroid(e.target.value)}
                    className="w-full bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-white focus:outline-none focus:border-[#e0ff00]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t-2 border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowEnrollModal(false)}
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-bold uppercase border border-zinc-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#e0ff00] hover:bg-white text-black font-black uppercase shadow-[0_0_15px_rgba(224,255,0,0.3)] cursor-pointer"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
