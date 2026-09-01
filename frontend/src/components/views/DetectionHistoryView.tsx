import React, { useState } from 'react';
import {
  Search,
  Filter,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Trash2,
  Download,
  ExternalLink,
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import { VoiceAnalysisRecord, RiskLevel, IncidentStatus } from '../../types';

interface DetectionHistoryViewProps {
  incidents: VoiceAnalysisRecord[];
  onViewIncident: (incident: VoiceAnalysisRecord) => void;
  onDeleteIncident: (id: string) => void;
  onUpdateStatus: (id: string, status: IncidentStatus) => void;
}

export const DetectionHistoryView: React.FC<DetectionHistoryViewProps> = ({
  incidents,
  onViewIncident,
  onDeleteIncident,
  onUpdateStatus
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredIncidents = incidents.filter((inc) => {
    const matchesSearch =
      inc.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inc.audioMetadata.filename.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (inc.targetIdentityClaimed && inc.targetIdentityClaimed.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (inc.notes && inc.notes.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesRisk = riskFilter === 'ALL' || inc.riskResult.overallRisk === riskFilter;
    const matchesStatus = statusFilter === 'ALL' || inc.status === statusFilter;

    return matchesSearch && matchesRisk && matchesStatus;
  });

  const exportAllJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(incidents, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `soc_incidents_export_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-[9px] font-mono font-black uppercase tracking-[0.2em] bg-[#e0ff00] text-black">
              SOC REGISTRY
            </span>
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
              Forensic Audit Logs
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase italic tracking-tighter text-white flex items-center gap-2">
            <span>Incident</span>
            <span className="text-[#e0ff00]">Archive</span>
          </h2>
          <p className="text-xs text-zinc-400 font-medium mt-0.5">
            Complete historical registry of voice impersonation detections, acoustic forensics, and response logs.
          </p>
        </div>

        <button
          onClick={exportAllJSON}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-950 hover:bg-[#e0ff00] text-white hover:text-black brutalist-border text-xs font-mono font-black uppercase tracking-wider transition-all self-start md:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#e0ff00] group-hover:text-black" />
          <span>Export All ({incidents.length}) JSON</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-zinc-950 brutalist-border p-4 flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by ID, audio name, target..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-zinc-900 border-2 border-zinc-800 pl-9 pr-3 py-2 text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-[#e0ff00]"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-zinc-400 uppercase">
            <Filter className="w-3.5 h-3.5 text-[#e0ff00]" />
            <span>Risk:</span>
          </div>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-xs font-mono font-bold uppercase text-white focus:outline-none focus:border-[#e0ff00] cursor-pointer"
          >
            <option value="ALL">All Risk Levels</option>
            <option value="HIGH">High Alert</option>
            <option value="MEDIUM">Medium Risk</option>
            <option value="LOW">Low (Benign)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-zinc-900 border-2 border-zinc-800 px-3 py-2 text-xs font-mono font-bold uppercase text-white focus:outline-none focus:border-[#e0ff00] cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="ESCALATED">Escalated</option>
            <option value="UNDER_INVESTIGATION">Under Investigation</option>
            <option value="RESOLVED">Resolved</option>
            <option value="BENIGN">Benign</option>
          </select>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-zinc-950 brutalist-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b-2 border-zinc-800 bg-zinc-900 text-zinc-400">
                <th className="py-3.5 pl-4 font-black uppercase tracking-wider">INCIDENT ID</th>
                <th className="py-3.5 font-black uppercase tracking-wider">TIMESTAMP</th>
                <th className="py-3.5 font-black uppercase tracking-wider">AUDIO SAMPLE</th>
                <th className="py-3.5 font-black uppercase tracking-wider">CLAIMED IDENTITY</th>
                <th className="py-3.5 font-black uppercase tracking-wider">RISK LEVEL</th>
                <th className="py-3.5 font-black uppercase tracking-wider">SYNTHETIC %</th>
                <th className="py-3.5 font-black uppercase tracking-wider">SPEAKER MATCH</th>
                <th className="py-3.5 font-black uppercase tracking-wider">STATUS</th>
                <th className="py-3.5 pr-4 text-right font-black uppercase tracking-wider">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y border-t border-zinc-800 divide-zinc-800/80 text-zinc-300">
              {filteredIncidents.length > 0 ? (
                filteredIncidents.map((inc) => {
                  const isHigh = inc.riskResult.overallRisk === 'HIGH';
                  const isMed = inc.riskResult.overallRisk === 'MEDIUM';

                  return (
                    <tr key={inc.id} className="hover:bg-zinc-900/60 transition-all">
                      <td className="py-3.5 pl-4 font-bold text-white">{inc.id}</td>
                      <td className="py-3.5 text-zinc-400">
                        {new Date(inc.timestamp).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric'
                        })}{' '}
                        {new Date(inc.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="py-3.5 max-w-[160px] truncate text-zinc-100 font-bold" title={inc.audioMetadata.filename}>
                        {inc.audioMetadata.filename}
                      </td>
                      <td className="py-3.5 text-zinc-400">
                        {inc.targetIdentityClaimed || 'Unspecified'}
                      </td>
                      <td className="py-3.5">
                        <span
                          className={`px-2.5 py-1 text-[10px] font-mono font-black uppercase ${
                            isHigh
                              ? 'bg-[#ff4d00] text-black shadow-[0_0_10px_rgba(255,77,0,0.3)]'
                              : isMed
                              ? 'bg-[#e0ff00] text-black'
                              : 'bg-emerald-400 text-black'
                          }`}
                        >
                          {inc.riskResult.overallRisk} ({inc.riskResult.riskScore})
                        </span>
                      </td>
                      <td className="py-3.5 font-bold text-white">
                        {inc.deepfakeResult.syntheticProbability}%
                      </td>
                      <td className="py-3.5 text-zinc-300">
                        {inc.speakerResult.isEnrolledReferenceAvailable
                          ? `${inc.speakerResult.speakerMatchScore}%`
                          : 'N/A'}
                      </td>
                      <td className="py-3.5">
                        <select
                          value={inc.status}
                          onChange={(e) => onUpdateStatus(inc.id, e.target.value as IncidentStatus)}
                          className="bg-zinc-900 border border-zinc-700 px-2 py-1 text-[10px] font-mono font-bold uppercase text-white focus:outline-none focus:border-[#e0ff00] cursor-pointer"
                        >
                          <option value="ESCALATED">ESCALATED</option>
                          <option value="UNDER_INVESTIGATION">UNDER_INVESTIGATION</option>
                          <option value="RESOLVED">RESOLVED</option>
                          <option value="BENIGN">BENIGN</option>
                        </select>
                      </td>
                      <td className="py-3.5 pr-4 text-right space-x-2">
                        <button
                          onClick={() => onViewIncident(inc)}
                          className="inline-flex items-center gap-1 px-3 py-1 bg-zinc-900 hover:bg-[#e0ff00] text-white hover:text-black border border-zinc-700 font-bold uppercase tracking-wider transition-all text-xs cursor-pointer"
                        >
                          <span>Report</span>
                          <ChevronRight className="w-3 h-3 stroke-[2.5]" />
                        </button>
                        <button
                          onClick={() => onDeleteIncident(inc.id)}
                          className="p-1 bg-zinc-900 hover:bg-[#ff4d00] text-zinc-400 hover:text-black border border-zinc-700 transition-all cursor-pointer"
                          title="Delete incident"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-zinc-500 font-mono font-bold uppercase tracking-wider">
                    No voice security incidents found matching your query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
