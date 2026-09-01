import React from 'react';
import { SpeakerVerificationResult } from '../../types';
import { Users, UserCheck, UserX, HelpCircle, ShieldCheck, AlertCircle } from 'lucide-react';

interface SpeakerVerificationCardProps {
  result: SpeakerVerificationResult;
  onSelectSpeakerModal?: () => void;
}

export const SpeakerVerificationCard: React.FC<SpeakerVerificationCardProps> = ({
  result,
  onSelectSpeakerModal
}) => {
  const getStatusBadge = () => {
    switch (result.verificationStatus) {
      case 'MATCH':
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-black uppercase bg-emerald-400 text-black border border-emerald-400">
            <UserCheck className="w-3.5 h-3.5 stroke-[2.5]" /> VOICEPRINT MATCH
          </span>
        );
      case 'MISMATCH':
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-black uppercase bg-[#ff4d00] text-black border border-[#ff4d00] shadow-[0_0_10px_rgba(255,77,0,0.3)]">
            <UserX className="w-3.5 h-3.5 stroke-[2.5]" /> SPEAKER MISMATCH
          </span>
        );
      case 'INCONCLUSIVE':
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-black uppercase bg-[#e0ff00] text-black border border-[#e0ff00]">
            <HelpCircle className="w-3.5 h-3.5 stroke-[2.5]" /> INCONCLUSIVE
          </span>
        );
      case 'NO_REFERENCE':
      default:
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-black uppercase bg-zinc-800 text-zinc-400 border border-zinc-700">
            NO REFERENCE
          </span>
        );
    }
  };

  return (
    <div className="bg-zinc-950 brutalist-border p-6 flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-zinc-800">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#e0ff00]" />
            <h3 className="font-black font-mono text-xs uppercase tracking-wider text-white">
              STAGE 04 // BIOMETRIC SPEAKER VERIFICATION
            </h3>
          </div>
          <span className="px-2 py-0.5 text-[9px] font-mono font-black uppercase bg-zinc-900 text-zinc-300 border border-zinc-700">
            EMBEDDING DISTANCE
          </span>
        </div>

        {/* Claimed Speaker Box */}
        <div className="p-4 bg-zinc-900 brutalist-border mb-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-mono font-black uppercase tracking-wider text-zinc-400">Claimed Reference Target</span>
              <div className="text-sm font-black uppercase tracking-wider text-white mt-1">
                {result.referenceSpeakerName || 'No Reference Voiceprint Selected'}
              </div>
            </div>
            {getStatusBadge()}
          </div>

          {/* Biometric Similarity Breakdown */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t-2 border-zinc-800 text-center">
            <div className="p-2.5 bg-zinc-950 border border-zinc-800">
              <div className="text-[9px] font-mono font-black uppercase tracking-wider text-zinc-400">Overall Match</div>
              <div className="text-base font-mono font-black text-white mt-0.5">
                {result.speakerMatchScore}%
              </div>
            </div>
            <div className="p-2.5 bg-zinc-950 border border-zinc-800">
              <div className="text-[9px] font-mono font-black uppercase tracking-wider text-zinc-400">Pitch Alignment</div>
              <div className="text-base font-mono font-black text-white mt-0.5">
                {result.pitchConsistency}%
              </div>
            </div>
            <div className="p-2.5 bg-zinc-950 border border-zinc-800">
              <div className="text-[9px] font-mono font-black uppercase tracking-wider text-zinc-400">Timbre Cosine</div>
              <div className="text-base font-mono font-black text-white mt-0.5">
                {result.timbreSimilarity}%
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-zinc-400 space-y-2 mb-2 font-mono">
          <div className="flex justify-between border-b border-zinc-800/80 pb-1.5">
            <span className="uppercase text-[11px]">Acoustic Distance Measure:</span>
            <span className="text-white font-bold">{100 - result.acousticSimilarity} Δ-MFCC</span>
          </div>
          <div className="flex justify-between">
            <span className="uppercase text-[11px]">Authentication Confidence:</span>
            <span className="text-[#e0ff00] font-bold">
              {result.isEnrolledReferenceAvailable ? 'Calibrated Reference' : 'Unenrolled'}
            </span>
          </div>
        </div>
      </div>

      {/* Biometric Limitation Disclaimer */}
      <div className="mt-3 pt-3 border-t border-zinc-800 text-[10px] font-mono text-zinc-400 flex items-start gap-2">
        <AlertCircle className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0 mt-0.5" />
        <span>{result.disclaimer}</span>
      </div>
    </div>
  );
};
