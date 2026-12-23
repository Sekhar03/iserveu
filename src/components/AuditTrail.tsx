import React, { useState, useMemo } from 'react';
import {
  ClipboardList, Search, Download, AlertTriangle,
  CheckCircle2, User, ChevronRight,
  X, Copy, FilePlus2, Lock, Layers
} from 'lucide-react';
import { AuditLogEntry, AuditCategory, AuditSeverity, UserSession } from '../types';

interface AuditTrailProps {
  logs: AuditLogEntry[];
  onAddAuditLog: (entry: AuditLogEntry) => void;
  userSession: UserSession;
}

export const AuditTrail: React.FC<AuditTrailProps> = ({ logs, onAddAuditLog, userSession }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('All');
  const [selectedRole, setSelectedRole] = useState<string>('All');

  const [inspectingLog, setInspectingLog] = useState<AuditLogEntry | null>(null);
  const [isAddNoteModalOpen, setIsAddNoteModalOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState<AuditCategory>('Audit & Compliance' as any);
  const [noteSeverity, setNoteSeverity] = useState<AuditSeverity>('INFO');
  const [noteDetails, setNoteDetails] = useState('');
  const [noteTarget, setNoteTarget] = useState('Regulatory Compliance Review');

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const categories: string[] = [
    'All',
    'User & IAM',
    'Privilege & Security',
    'Reconciliation Engine',
    'Discrepancy Handling',
    'Accounting & TTUM',
    'Authentication',
    'Data Export & Reports'
  ];

  const severities: string[] = ['All', 'SUCCESS', 'INFO', 'WARNING', 'CRITICAL'];

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        log.id.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.targetResource.toLowerCase().includes(q) ||
        log.actor.name.toLowerCase().includes(q) ||
        log.actor.email.toLowerCase().includes(q) ||
        (log.actor.ipAddress && log.actor.ipAddress.toLowerCase().includes(q));

      const matchesCat = selectedCategory === 'All' || log.module === selectedCategory;
      const matchesSev = selectedSeverity === 'All' || log.severity === selectedSeverity;
      const matchesRole = selectedRole === 'All' || log.actor.role === selectedRole;

      return matchesSearch && matchesCat && matchesSev && matchesRole;
    });
  }, [logs, searchQuery, selectedCategory, selectedSeverity, selectedRole]);

  const totalEvents = logs.length;
  const securityEvents = logs.filter(
    (l) => l.module === 'User & IAM' || l.module === 'Privilege & Security'
  ).length;
  const reconEvents = logs.filter(
    (l) => l.module === 'Reconciliation Engine' || l.module === 'Discrepancy Handling'
  ).length;
  const warningEvents = logs.filter(
    (l) => l.severity === 'WARNING' || l.severity === 'CRITICAL' || l.status === 'FLAGGED'
  ).length;
  const uniqueActors = new Set(logs.map((l) => l.actor.email)).size;

  const handleExportCSV = () => {
    const headers = [
      'Audit ID',
      'Timestamp',
      'Actor Name',
      'Actor Email',
      'Actor Role',
      'IP Address',
      'Module',
      'Action Code',
      'Severity',
      'Status',
      'Target Resource',
      'Details'
    ];

    const rows = filteredLogs.map((l) => [
      `"${l.id}"`,
      `"${l.timestamp}"`,
      `"${l.actor.name}"`,
      `"${l.actor.email}"`,
      `"${l.actor.role}"`,
      `"${l.actor.ipAddress || 'N/A'}"`,
      `"${l.module}"`,
      `"${l.action}"`,
      `"${l.severity}"`,
      `"${l.status}"`,
      `"${l.targetResource.replace(/"/g, '""')}"`,
      `"${l.details.replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `NSDL_Recon_Audit_Trail_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Exported ${filteredLogs.length} audit records to CSV.`);
  };

  const handleAddComplianceNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteDetails.trim()) return;

    const newEntry: AuditLogEntry = {
      id: `AUD-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      actor: {
        userId: userSession.id || 'user-curr',
        name: userSession.name || 'Admin Operator',
        email: userSession.username || 'admin@iserveu.in',
        role: userSession.role,
        ipAddress: '192.168.1.104'
      },
      module: (noteCategory as any) || 'Privilege & Security',
      action: noteTitle.trim().toUpperCase().replace(/\s+/g, '_'),
      severity: noteSeverity,
      status: 'SUCCESS',
      targetResource: noteTarget.trim(),
      details: noteDetails.trim(),
      metadata: {
        complianceType: 'Manual Compliance Attestation',
        operatorRole: userSession.role,
        digitalSignature: `RBI-ATTEST-${Date.now().toString().slice(-6)}`
      }
    };

    onAddAuditLog(newEntry);
    setIsAddNoteModalOpen(false);
    showToast(`Logged compliance record ${newEntry.id}.`);

    setNoteTitle('');
    setNoteDetails('');
    setNoteTarget('Regulatory Compliance Review');
    setNoteSeverity('INFO');
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    showToast(`Copied ${label}.`);
  };

  const getSeverityDot = (severity: string) => {
    if (severity === 'SUCCESS') return 'bg-[#10b981]';
    if (severity === 'WARNING') return 'bg-[#f59e0b]';
    if (severity === 'CRITICAL') return 'bg-[#ef4444]';
    return 'bg-[#64748b]';
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1b2a3e] tracking-[-0.03em] leading-tight">
            Audit Trail
          </h1>
          <p className="text-[14px] text-[#475569] mt-1">
            Immutable, timestamped history of IAM changes, reconciliation jobs, and exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsAddNoteModalOpen(true)}
            className="px-4 py-2 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5 text-[#475569]" />
            <span>Log Note</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-4 py-2 rounded-full bg-[#119db0] hover:bg-[#0e8696] text-white font-medium text-[13px] transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1b2a3e]/90 backdrop-blur-xl text-white px-4 py-2.5 rounded-full shadow-[0_12px_32px_rgba(0,0,0,0.2)] flex items-center gap-2 text-[13px] font-medium">
          <CheckCircle2 className="w-4 h-4 text-[#23c5da]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Total Events</span>
            <ClipboardList className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{totalEvents}</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Security & IAM</span>
            <Lock className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{securityEvents}</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Reconciliation</span>
            <Layers className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{reconEvents}</p>
        </div>

        <div className="hig-card p-4">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Flagged</span>
            <AlertTriangle className="w-4 h-4 text-[#d97706]" />
          </div>
          <p className="text-[26px] font-semibold text-[#d97706] tracking-[-0.025em] mt-1 tabular-nums">{warningEvents}</p>
        </div>

        <div className="hig-card p-4 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[12px] text-[#475569]">
            <span>Actors</span>
            <User className="w-4 h-4 text-[#64748b]" />
          </div>
          <p className="text-[26px] font-semibold text-[#1b2a3e] tracking-[-0.025em] mt-1 tabular-nums">{uniqueActors}</p>
        </div>
      </div>

      {/* Filters + Table */}
      <div className="hig-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#e2e8f0] space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
              <input
                type="text"
                placeholder="Search ID, actor, action, IP..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="hig-segmented flex items-center gap-0.5">
                {severities.map((sev) => (
                  <button
                    key={sev}
                    onClick={() => setSelectedSeverity(sev)}
                    className={`px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium transition cursor-pointer ${
                      selectedSeverity === sev
                        ? 'hig-segmented-active'
                        : 'text-[#475569] hover:text-[#1b2a3e]'
                    }`}
                  >
                    {sev === 'All' ? 'All' : sev.charAt(0) + sev.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              <div className="hig-segmented flex items-center gap-0.5">
                {(['All', 'Admin', 'Finance', 'System'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setSelectedRole(r)}
                    className={`px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium transition cursor-pointer ${
                      selectedRole === r
                        ? 'hig-segmented-active'
                        : 'text-[#475569] hover:text-[#1b2a3e]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              {(searchQuery || selectedCategory !== 'All' || selectedSeverity !== 'All' || selectedRole !== 'All') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                    setSelectedSeverity('All');
                    setSelectedRole('All');
                  }}
                  className="px-2 py-1 text-[12px] font-medium text-[#119db0] hover:opacity-80 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-medium whitespace-nowrap transition cursor-pointer shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-[#1b2a3e] text-white'
                    : 'bg-[#f0f4f8] text-[#475569] hover:bg-[#e2e8f0] hover:text-[#1b2a3e]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="text-[11.5px] font-semibold text-white bg-[#1b2a3e] border-b border-[#253650]">
                <th className="py-3 px-4 whitespace-nowrap w-[156px]">Timestamp</th>
                <th className="py-3 px-4 whitespace-nowrap w-[180px]">Actor</th>
                <th className="py-3 px-4 whitespace-nowrap w-[168px]">Module</th>
                <th className="py-3 px-4 whitespace-nowrap">Event</th>
                <th className="py-3 px-4 whitespace-nowrap w-[210px]">Target</th>
                <th className="py-3 px-4 whitespace-nowrap w-[100px]">Status</th>
                <th className="py-3 px-3 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0] text-[#1b2a3e]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#64748b]">
                    No audit records match your current filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setInspectingLog(log)}
                    className="hover:bg-[#f0f4f8]/60 transition cursor-pointer group"
                  >
                    <td className="py-3 px-4 whitespace-nowrap align-middle">
                      <div className="text-[12px] text-[#1b2a3e] tabular-nums">
                        {log.timestamp.replace(' IST', '')}
                      </div>
                      <div className="font-mono text-[11px] text-[#64748b] mt-0.5 tabular-nums">
                        {log.id}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap align-middle">
                      <div className="text-[12.5px] font-medium text-[#1b2a3e]">
                        {log.actor.name}
                      </div>
                      <div className="text-[11px] text-[#64748b] tabular-nums mt-0.5">
                        {log.actor.ipAddress || 'Internal'}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap align-middle text-[12.5px] text-[#475569]">
                      {log.module}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap align-middle" title={log.details}>
                      <span className="font-mono text-[12px] font-medium text-[#1b2a3e]">
                        {log.action}
                      </span>
                    </td>

                    <td className="py-3 px-4 align-middle w-[210px]">
                      <div className="text-[12px] text-[#475569] truncate max-w-[210px]" title={log.targetResource}>
                        {log.targetResource}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap align-middle">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569]">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getSeverityDot(log.severity)}`} />
                        <span>{log.severity.charAt(0) + log.severity.slice(1).toLowerCase()}</span>
                      </span>
                    </td>

                    <td className="py-3 px-3 align-middle text-right">
                      <ChevronRight className="w-4 h-4 text-[#94a3b8] group-hover:text-[#119db0] transition inline-block" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Sheet */}
      {inspectingLog && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="hig-sheet max-w-xl w-full p-6 relative space-y-5 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setInspectingLog(null)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center transition cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="pr-6">
              <div className="flex items-center gap-2">
                <h3 className="text-[17px] font-semibold text-[#1b2a3e] tracking-[-0.02em]">Audit Record</h3>
                <span className="font-mono text-[12px] bg-[#f0f4f8] text-[#475569] px-2.5 py-0.5 rounded-full tabular-nums">
                  {inspectingLog.id}
                </span>
              </div>
              <p className="text-[12.5px] text-[#475569] mt-1 tabular-nums">
                Recorded {inspectingLog.timestamp}
              </p>
            </div>

            <div className="rounded-[12px] bg-[#f0f4f8] divide-y divide-[#e2e8f0] text-[13px]">
              <div className="grid grid-cols-2 divide-x divide-[#e2e8f0]">
                <div className="p-3.5">
                  <p className="text-[11px] text-[#64748b]">Action Code</p>
                  <p className="font-mono text-[12px] font-medium text-[#1b2a3e] mt-0.5">{inspectingLog.action}</p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] text-[#64748b]">Module</p>
                  <p className="font-medium text-[#1b2a3e] mt-0.5">{inspectingLog.module}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 divide-x divide-[#e2e8f0]">
                <div className="p-3.5">
                  <p className="text-[11px] text-[#64748b]">Actor</p>
                  <p className="font-medium text-[#1b2a3e] mt-0.5">
                    {inspectingLog.actor.name} ({inspectingLog.actor.role})
                  </p>
                  <p className="text-[11.5px] text-[#475569]">{inspectingLog.actor.email}</p>
                </div>
                <div className="p-3.5">
                  <p className="text-[11px] text-[#64748b]">Client IP</p>
                  <p className="font-mono text-[12px] font-medium text-[#1b2a3e] mt-0.5 tabular-nums">
                    {inspectingLog.actor.ipAddress || 'Internal Loopback'}
                  </p>
                </div>
              </div>

              <div className="p-3.5">
                <p className="text-[11px] text-[#64748b]">Target Resource</p>
                <p className="font-mono text-[12px] font-medium text-[#1b2a3e] mt-0.5">{inspectingLog.targetResource}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-[#475569]">Details</label>
              <div className="p-3.5 rounded-[12px] bg-[#f0f4f8] text-[13px] text-[#1b2a3e] leading-relaxed">
                {inspectingLog.details}
              </div>
            </div>

            {inspectingLog.metadata && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[12px] font-medium text-[#475569]">Metadata</label>
                  <button
                    onClick={() =>
                      handleCopy(JSON.stringify(inspectingLog.metadata, null, 2), 'metadata JSON')
                    }
                    className="text-[12px] text-[#119db0] font-medium hover:opacity-80 flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy JSON</span>
                  </button>
                </div>
                <pre className="p-3.5 rounded-[12px] bg-[#1b2a3e] text-[#f5f5f7] text-[11.5px] font-mono overflow-x-auto max-h-48">
                  {JSON.stringify(inspectingLog.metadata, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setInspectingLog(null)}
                className="px-5 py-2 rounded-full bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[#1b2a3e] font-medium text-[13px] transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Compliance Note Sheet */}
      {isAddNoteModalOpen && (
        <div className="fixed inset-0 bg-[#1b2a3e]/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="hig-sheet max-w-md w-full p-6 relative space-y-5">
            <button
              onClick={() => setIsAddNoteModalOpen(false)}
              className="absolute top-4 right-4 text-[#64748b] hover:text-[#1b2a3e] w-7 h-7 rounded-full hover:bg-[#f0f4f8] flex items-center justify-center transition cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="pr-6">
              <h3 className="text-[17px] font-semibold text-[#1b2a3e] tracking-[-0.02em]">Log Compliance Note</h3>
              <p className="text-[13px] text-[#475569] mt-1">
                Append a manual attestation entry to the audit trail.
              </p>
            </div>

            <form onSubmit={handleAddComplianceNote} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-[12px] font-medium text-[#475569]">Action Code / Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. PERIODIC_SOX_IAM_AUDIT_COMPLETED"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[12px] font-medium text-[#475569]">Category</label>
                  <select
                    value={noteCategory}
                    onChange={(e) => setNoteCategory(e.target.value as AuditCategory)}
                    className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  >
                    <option value="Privilege & Security">Privilege & Security</option>
                    <option value="User & IAM">User & IAM</option>
                    <option value="Reconciliation Engine">Reconciliation Engine</option>
                    <option value="Discrepancy Handling">Discrepancy Handling</option>
                    <option value="Accounting & TTUM">Accounting & TTUM</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[12px] font-medium text-[#475569]">Severity</label>
                  <select
                    value={noteSeverity}
                    onChange={(e) => setNoteSeverity(e.target.value as AuditSeverity)}
                    className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                  >
                    <option value="INFO">Info</option>
                    <option value="SUCCESS">Success</option>
                    <option value="WARNING">Warning</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[12px] font-medium text-[#475569]">Target Resource</label>
                <input
                  type="text"
                  required
                  value={noteTarget}
                  onChange={(e) => setNoteTarget(e.target.value)}
                  className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[12px] font-medium text-[#475569]">Details</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Provide context for this compliance record..."
                  value={noteDetails}
                  onChange={(e) => setNoteDetails(e.target.value)}
                  className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13px] text-[#1b2a3e] focus:outline-none transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddNoteModalOpen(false)}
                  className="py-2 rounded-[9px] bg-[#e2e8f0] hover:bg-[#cbd5e1] text-[13px] font-medium text-[#1b2a3e] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="py-2 rounded-[9px] bg-[#119db0] hover:bg-[#0e8696] text-white text-[13px] font-medium transition cursor-pointer"
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
