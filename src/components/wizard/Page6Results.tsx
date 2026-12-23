import React from 'react';
import {
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  FileSpreadsheet,
  TrendingUp,
  FileText
} from 'lucide-react';
import { SubProduct, ReconRecord, ReconJob, FileState } from '../../types';
import { exportToExcel, exportSettlementToExcel } from '../../utils/excelExporter';
import { EXCEPTION_RULES } from '../../utils/caseBuilder';

const getLegStatusColor = (status: string) => {
  const s = (status || '').toLowerCase();
  if (s === 'success') return 'text-[#10b981]';
  if (s === 'failed') return 'text-[#ef4444]';
  if (s === 'inprogress' || s === 'pending') return 'text-[#d97706]';
  return 'text-[#64748b]';
};

interface Page6ResultsProps {
  subProduct: SubProduct;
  targetDate: string;
  targetCycle: string;
  matchedRecords: ReconRecord[];
  mismatchedRecords: ReconRecord[];
  collectedFiles?: FileState[];
  job: ReconJob;
  onStartNewRecon?: () => void;
}

export const Page6Results: React.FC<Page6ResultsProps> = ({
  subProduct,
  targetDate,
  targetCycle,
  matchedRecords,
  mismatchedRecords,
  collectedFiles = [],
  onStartNewRecon
}) => {
  const totalRecords = matchedRecords.length + mismatchedRecords.length;
  const matchRate = totalRecords > 0 ? ((matchedRecords.length / totalRecords) * 100).toFixed(1) : '0';

  const handleDownloadMatched = () => {
    exportToExcel(matchedRecords, subProduct.name, 'MATCHED', targetDate, targetCycle);
  };

  const handleDownloadMismatched = () => {
    exportToExcel(mismatchedRecords, subProduct.name, 'MISMATCHED', targetDate, targetCycle);
  };

  const handleDownloadSettlement = () => {
    exportSettlementToExcel(matchedRecords, subProduct.name, targetDate, targetCycle);
  };

  const fileBreakdown = (collectedFiles.length > 0 ? collectedFiles : subProduct.requiredFiles.map(rf => ({
    fileId: rf.id,
    name: rf.name,
    type: rf.type,
    channel: rf.channel,
    status: 'success' as const,
    recordCount: rf.defaultRecordCount,
    previewData: []
  }))).map((f, idx) => {
    const varianceOffset = idx === 0 ? 0 : idx === 1 ? -20 : -60;
    const totalInput = Math.max(10, (f.recordCount || subProduct.requiredFiles[0]?.defaultRecordCount || 15800) + varianceOffset);

    return {
      name: f.name,
      channel: f.channel,
      type: f.type,
      totalInputRecords: totalInput
    };
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[14px] font-semibold text-[#1b2a3e]">
            Reconciliation Summary
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10b981] bg-[#10b981]/[0.1] px-2 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3" />
            Complete
          </span>
        </div>

        {onStartNewRecon && (
          <button
            onClick={onStartNewRecon}
            className="px-3.5 py-1.5 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[12px] transition flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#475569]" />
            <span>Start New Run</span>
          </button>
        )}
      </div>

      {/* KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {fileBreakdown.map((file, idx) => (
          <div key={idx} className="rounded-[12px] bg-[#f0f4f8] p-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11.5px] font-medium text-[#475569] truncate" title={file.name}>
                {file.name}
              </div>
              <div className="text-[22px] font-semibold text-[#1b2a3e] tracking-[-0.02em] mt-1 tabular-nums">
                {file.totalInputRecords.toLocaleString()}
              </div>
              <div className="text-[11.5px] text-[#64748b] mt-0.5 truncate">
                {(file.channel || (file.type === 'internal' ? 'Internal GCP' : 'Counterparty Bank')).replace(/\s*\(gs:\/\/[^)]*\)/gi, '').trim()}
              </div>
            </div>
            <FileText className="w-4 h-4 text-[#64748b] shrink-0 mt-0.5" />
          </div>
        ))}

        <div className="rounded-[12px] bg-[#f0f4f8] p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-[11.5px] font-medium text-[#475569]">Matched / Settled</div>
            <div className="text-[22px] font-semibold text-[#10b981] tracking-[-0.02em] mt-1 tabular-nums">
              {matchedRecords.length.toLocaleString()}
            </div>
            <div className="text-[11.5px] text-[#64748b] mt-0.5">Balanced records</div>
          </div>
          <CheckCircle2 className="w-4 h-4 text-[#10b981] shrink-0 mt-0.5" />
        </div>

        <div className="rounded-[12px] bg-[#f0f4f8] p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-[11.5px] font-medium text-[#475569]">Exceptions</div>
            <div className="text-[22px] font-semibold text-[#ef4444] tracking-[-0.02em] mt-1 tabular-nums">
              {mismatchedRecords.length.toLocaleString()}
            </div>
            <div className="text-[11.5px] text-[#64748b] mt-0.5">Requires review</div>
          </div>
          <AlertTriangle className="w-4 h-4 text-[#ef4444] shrink-0 mt-0.5" />
        </div>

        <div className="rounded-[12px] bg-[#f0f4f8] p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-[11.5px] font-medium text-[#475569]">Match Rate</div>
            <div className="text-[22px] font-semibold text-[#1b2a3e] tracking-[-0.02em] mt-1 tabular-nums">
              {matchRate}%
            </div>
            <div className="text-[11.5px] text-[#64748b] mt-0.5">Overall accuracy</div>
          </div>
          <TrendingUp className="w-4 h-4 text-[#119db0] shrink-0 mt-0.5" />
        </div>
      </div>

      {/* Exports */}
      <div className="rounded-[12px] border border-[#e2e8f0] divide-y divide-[#e2e8f0] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#f8fafc] flex items-center gap-2 text-[12px] font-medium text-[#475569]">
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Export Workbooks (.xlsx)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#e2e8f0] bg-white">
          <button
            onClick={handleDownloadMatched}
            className="px-4 py-3.5 hover:bg-[#f8fafc] text-[#1b2a3e] transition flex items-center justify-between cursor-pointer text-left"
          >
            <div>
              <div className="text-[13px] font-medium">Matched Report</div>
              <div className="text-[11.5px] text-[#64748b] tabular-nums">
                {matchedRecords.length.toLocaleString()} records
              </div>
            </div>
            <Download className="w-4 h-4 text-[#10b981] shrink-0" />
          </button>

          <button
            onClick={handleDownloadMismatched}
            className="px-4 py-3.5 hover:bg-[#f8fafc] text-[#1b2a3e] transition flex items-center justify-between cursor-pointer text-left"
          >
            <div>
              <div className="text-[13px] font-medium">Mismatched Report</div>
              <div className="text-[11.5px] text-[#64748b] tabular-nums">
                {mismatchedRecords.length.toLocaleString()} exceptions
              </div>
            </div>
            <Download className="w-4 h-4 text-[#ef4444] shrink-0" />
          </button>

          <button
            onClick={handleDownloadSettlement}
            className="px-4 py-3.5 hover:bg-[#f8fafc] text-[#1b2a3e] transition flex items-center justify-between cursor-pointer text-left"
          >
            <div>
              <div className="text-[13px] font-medium">Settlement File</div>
              <div className="text-[11.5px] text-[#64748b]">
                Fees & net settlement
              </div>
            </div>
            <Download className="w-4 h-4 text-[#119db0] shrink-0" />
          </button>
        </div>
      </div>

      {/* Status Mismatch Exception Handling Matrix */}
      <div className="rounded-[12px] border border-[#e2e8f0] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#f8fafc] border-b border-[#e2e8f0] flex items-center justify-between text-[12px] font-medium text-[#475569]">
          <span>Exception Handling Rules (by Status Mismatch)</span>
          <span className="text-[11px] text-[#64748b] tabular-nums">{EXCEPTION_RULES.length} rules</span>
        </div>
        <div className="overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="text-[11px] font-semibold text-[#64748b] border-b border-[#e2e8f0] bg-[#f8fafc]/60">
                <th className="py-2 px-4">NPCI</th>
                <th className="py-2 px-3">Switch</th>
                <th className="py-2 px-3">Middleware</th>
                <th className="py-2 px-3">Wallet</th>
                <th className="py-2 px-3">Code</th>
                <th className="py-2 px-3 whitespace-nowrap">Case Status</th>
                <th className="py-2 px-4">Action to be taken</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {EXCEPTION_RULES.map((rule, idx) => (
                <tr key={idx} className="hover:bg-[#f0f4f8]/50">
                  <td className={`py-2 px-4 font-medium ${getLegStatusColor(rule.npci)}`}>{rule.npci}</td>
                  <td className={`py-2 px-3 font-medium ${getLegStatusColor(rule.switch)}`}>{rule.switch}</td>
                  <td className={`py-2 px-3 font-medium ${getLegStatusColor(rule.middleware)}`}>{rule.middleware}</td>
                  <td className={`py-2 px-3 font-medium ${getLegStatusColor(rule.wallet)}`}>{rule.wallet}</td>
                  <td className="py-2 px-3 font-mono text-[11px] text-[#1b2a3e]">{rule.code}</td>
                  <td className="py-2 px-3 whitespace-nowrap text-[#1b2a3e] font-medium">{rule.defaultStatus}</td>
                  <td className="py-2 px-4 text-[#475569]">{rule.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
