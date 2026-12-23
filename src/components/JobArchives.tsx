import React, { useState, useMemo } from 'react';
import {
  Search,
  Download,
  Calendar,
  CheckCircle2,
  X,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { ReconJob, SubProduct } from '../types';
import { CATEGORIES, SUB_PRODUCTS, BUSINESS_VERTICALS } from '../data/categoriesAndSubProducts';
import { exportToExcel, exportSettlementToExcel } from '../utils/excelExporter';
import { Page6Results } from './wizard/Page6Results';

interface JobArchivesProps {
  jobs: ReconJob[];
  onStartNewRecon?: () => void;
  onOpenCaseManager?: (jobId: string) => void;
}

export const JobArchives: React.FC<JobArchivesProps> = ({ jobs, onOpenCaseManager }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterProduct, setFilterProduct] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterCycle, setFilterCycle] = useState<string>('all');
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  const toggleJobExpand = (jobId: string) => {
    setExpandedJobId((prev) => (prev === jobId ? null : jobId));
  };

  const getSubProductForJob = (job: ReconJob): SubProduct => {
    const found = SUB_PRODUCTS.find((sp) => sp.id === job.subProductId);
    if (found) return found;
    return {
      id: job.subProductId,
      categoryId: job.categoryName.toLowerCase(),
      name: job.subProductName,
      description: 'Historical reconciled product',
      autoClearanceEnabled: true,
      requiredFiles: [
        {
          id: 'npci',
          name: 'NPCI SETTLEMENT FILE',
          type: 'counterparty',
          channel: 'NPCI Clearing Portal / SFTP',
          defaultRecordCount: job.totalRecords
        },
        {
          id: 'middleware',
          name: 'MIDDLEWARE TXN LOG',
          type: 'internal',
          channel: 'GCP Bucket',
          defaultRecordCount: Math.max(10, job.totalRecords - 20)
        },
        {
          id: 'switch',
          name: 'AEPS SWITCH / CBS LOG',
          type: 'internal' as const,
          channel: 'GCP Bucket',
          defaultRecordCount: Math.max(10, job.totalRecords - 60)
        }
      ]
    };
  };

  const availableSubProducts = useMemo(() => {
    if (filterCategory === 'all') return SUB_PRODUCTS;
    return SUB_PRODUCTS.filter((sp) => sp.categoryId === filterCategory);
  }, [filterCategory]);

  const handleCategoryChange = (newCat: string) => {
    setFilterCategory(newCat);
    setFilterProduct('all');
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setFilterCategory('all');
    setFilterProduct('all');
    setFilterDate('');
    setFilterCycle('all');
  };

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesProduct = job.subProductName.toLowerCase().includes(query);
        const matchesCategory = job.categoryName.toLowerCase().includes(query);
        if (!matchesProduct && !matchesCategory) return false;
      }

      if (filterCategory !== 'all') {
        const targetCategoryObj = CATEGORIES.find((c) => c.id === filterCategory);
        if (targetCategoryObj && job.categoryName.toLowerCase() !== targetCategoryObj.name.toLowerCase()) {
          return false;
        }
      }

      if (filterProduct !== 'all') {
        const targetSubProductObj = SUB_PRODUCTS.find((sp) => sp.id === filterProduct);
        if (targetSubProductObj && job.subProductName.toLowerCase() !== targetSubProductObj.name.toLowerCase()) {
          return false;
        }
      }

      if (filterDate && job.date !== filterDate) return false;

      if (filterCycle !== 'all') {
        if (filterCycle === 'daily' && !job.cycle.toLowerCase().includes('daily')) return false;
        if (filterCycle === 'cycle1' && !job.cycle.includes('Cycle 1')) return false;
        if (filterCycle === 'cycle2' && !job.cycle.includes('Cycle 2')) return false;
        if (filterCycle === 'cycle3' && !job.cycle.includes('Cycle 3')) return false;
        if (filterCycle === 'cycle4' && !job.cycle.includes('Cycle 4')) return false;
        if (filterCycle === 'cycle5' && !job.cycle.includes('Cycle 5')) return false;
        if (filterCycle === 'cycle6' && !job.cycle.includes('Cycle 6')) return false;
        if (filterCycle === 'cycle7' && !job.cycle.includes('Cycle 7')) return false;
        if (filterCycle === 'cycle8' && !job.cycle.includes('Cycle 8')) return false;
        if (filterCycle === 'cycle9' && !job.cycle.includes('Cycle 9')) return false;
        if (filterCycle === 'cycle10' && !job.cycle.includes('Cycle 10')) return false;
      }

      return true;
    });
  }, [jobs, searchQuery, filterCategory, filterProduct, filterDate, filterCycle]);

  const handleDownloadMatched = (job: ReconJob) => {
    exportToExcel(job.matchedData, job.subProductName, 'MATCHED', job.date, job.cycle);
  };

  const handleDownloadMismatched = (job: ReconJob) => {
    exportToExcel(job.mismatchedData, job.subProductName, 'MISMATCHED', job.date, job.cycle);
  };

  const handleDownloadSettlement = (job: ReconJob) => {
    exportSettlementToExcel(job.matchedData, job.subProductName, job.date, job.cycle);
  };

  const hasActiveFilters = Boolean(
    searchQuery || filterCategory !== 'all' || filterProduct !== 'all' || filterDate || filterCycle !== 'all'
  );

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1b2a3e] tracking-[-0.03em] leading-tight">
            Reports
          </h1>
          <p className="text-[14px] text-[#475569] mt-1">
            Review past reconciliation runs and export matched, exception, or settlement workbooks.
          </p>
        </div>
        <span className="text-[12.5px] text-[#64748b] tabular-nums">
          {filteredJobs.length} of {jobs.length} runs
        </span>
      </div>

      {/* Filters Card */}
      <div className="hig-card p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="text-[11.5px] font-medium text-[#475569]">Search</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
              <input
                type="text"
                placeholder="Product or category"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11.5px] font-medium text-[#475569]">Category</label>
            <select
              value={filterCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
            >
              <option value="all">All Categories ({CATEGORIES.length})</option>
              {BUSINESS_VERTICALS.map((vert) => {
                const vertCategories = CATEGORIES.filter((c) => c.verticalId === vert.id);
                return (
                  <optgroup key={vert.id} label={vert.name}>
                    {vertCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11.5px] font-medium text-[#475569]">Sub-Product</label>
            <select
              value={filterProduct}
              onChange={(e) => setFilterProduct(e.target.value)}
              className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
            >
              <option value="all">All Sub-Products ({availableSubProducts.length})</option>
              {availableSubProducts.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11.5px] font-medium text-[#475569]">Business Date</label>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] tabular-nums focus:outline-none transition"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11.5px] font-medium text-[#475569]">Cycle</label>
            <select
              value={filterCycle}
              onChange={(e) => setFilterCycle(e.target.value)}
              className="w-full px-3 py-2 rounded-[9px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[12.5px] text-[#1b2a3e] focus:outline-none transition"
            >
              <option value="all">All Cycles</option>
              <option value="daily">Daily Consolidated</option>
              <option value="cycle1">Cycle 1 (00:00 - 03:00)</option>
              <option value="cycle2">Cycle 2 (03:00 - 06:00)</option>
              <option value="cycle3">Cycle 3 (06:00 - 09:00)</option>
              <option value="cycle4">Cycle 4 (09:00 - 12:00)</option>
              <option value="cycle5">Cycle 5 (12:00 - 15:00)</option>
              <option value="cycle6">Cycle 6 (15:00 - 18:00)</option>
              <option value="cycle7">Cycle 7 (18:00 - 21:00)</option>
              <option value="cycle8">Cycle 8 (21:00 - 24:00)</option>
              <option value="cycle9">Cycle 9 (17:00 - 19:00)</option>
              <option value="cycle10">Cycle 10 (19:00 - 21:00)</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-end pt-1">
            <button
              onClick={handleClearFilters}
              className="text-[12px] font-medium text-[#119db0] hover:opacity-80 flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear Filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="hig-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="text-[11.5px] font-semibold text-white border-b border-[#253650] bg-[#1b2a3e]">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Date & Cycle</th>
                <th className="py-3 px-4">Match Rate</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Exports</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0] text-[#1b2a3e]">
              {filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-[#64748b] text-[13px]">
                    No reconciliation runs match your current filters.
                  </td>
                </tr>
              ) : (
                filteredJobs.map((job) => {
                  const isHighMatch = job.matchRate >= 95;
                  const isExpanded = expandedJobId === job.id;
                  const subProductObj = getSubProductForJob(job);

                  return (
                    <React.Fragment key={job.id}>
                      <tr
                        onClick={() => toggleJobExpand(job.id)}
                        className={`cursor-pointer transition-colors ${
                          isExpanded ? 'bg-[#f0f4f8]/70' : 'hover:bg-[#f8fafc]'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-[#119db0] shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#64748b] shrink-0" />
                            )}
                            <span className="font-medium text-[#1b2a3e]">{job.subProductName}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#f0f4f8] text-[11.5px] font-medium text-[#475569]">
                            {job.categoryName}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#1b2a3e] flex items-center gap-1.5 tabular-nums text-[12.5px]">
                            <Calendar className="w-3.5 h-3.5 text-[#64748b]" />
                            <span>{job.date}</span>
                          </div>
                          <div className="text-[11.5px] text-[#64748b] mt-0.5">{job.cycle}</div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5 tabular-nums text-[12.5px]">
                            <span className={`font-semibold ${isHighMatch ? 'text-[#10b981]' : 'text-[#d97706]'}`}>
                              {job.matchRate}%
                            </span>
                            <div className="w-16 bg-black/[0.07] h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${isHighMatch ? 'bg-[#10b981]' : 'bg-[#f59e0b]'}`}
                                style={{ width: `${Math.min(job.matchRate, 100)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-[#10b981]/[0.1] text-[#10b981]">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Completed</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleDownloadMatched(job)}
                              className="px-2.5 py-1 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[11.5px] transition flex items-center gap-1 cursor-pointer"
                              title="Download Matched .xlsx"
                            >
                              <Download className="w-3 h-3 text-[#10b981]" />
                              <span>Matched</span>
                            </button>

                            <button
                              onClick={() => handleDownloadMismatched(job)}
                              className="px-2.5 py-1 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[11.5px] transition flex items-center gap-1 cursor-pointer"
                              title="Download Mismatched .xlsx"
                            >
                              <Download className="w-3 h-3 text-[#ef4444]" />
                              <span>Mismatched</span>
                            </button>

                            <button
                              onClick={() => handleDownloadSettlement(job)}
                              className="px-2.5 py-1 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[11.5px] transition flex items-center gap-1 cursor-pointer"
                              title="Download Settlement .xlsx"
                            >
                              <Download className="w-3 h-3 text-[#119db0]" />
                              <span>Settlement</span>
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#f0f4f8]/60">
                          <td colSpan={6} className="p-4 sm:p-6">
                            <div className="bg-white rounded-[14px] border border-[#e2e8f0] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#e2e8f0]">
                                <div>
                                  <p className="text-[11px] font-medium text-[#64748b]">
                                    Run Detail
                                  </p>
                                  <h4 className="text-[15px] font-semibold text-[#1b2a3e] tracking-[-0.01em]">
                                    {job.subProductName} — {job.date} ({job.cycle})
                                  </h4>
                                </div>
                                <div className="flex items-center gap-2 self-start sm:self-auto">
                                  {onOpenCaseManager && (
                                    <button
                                      onClick={() => onOpenCaseManager(job.id)}
                                      className="px-3 py-1 rounded-full bg-[#119db0] hover:bg-[#0e8696] text-white text-[12px] font-medium transition cursor-pointer"
                                    >
                                      Open in Case Manager
                                    </button>
                                  )}
                                  <button
                                    onClick={() => toggleJobExpand(job.id)}
                                    className="px-3 py-1 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] text-[12px] font-medium transition cursor-pointer flex items-center gap-1"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>Collapse</span>
                                  </button>
                                </div>
                              </div>

                              <Page6Results
                                subProduct={subProductObj}
                                targetDate={job.date}
                                targetCycle={job.cycle}
                                matchedRecords={job.matchedData}
                                mismatchedRecords={job.mismatchedData}
                                job={job}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
